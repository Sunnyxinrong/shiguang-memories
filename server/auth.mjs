import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
const digest = value => createHash('sha256').update(value).digest('hex');
export async function hashPassword(password) {
  if (password.length < 16 || password.length > 256) throw new Error('家庭口令需要 16 至 256 个字符。');
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
export function securityConfig(env = process.env) {
  const pilot = env.APP_MODE === 'pilot';
  if (env.APP_MODE && !['local','pilot'].includes(env.APP_MODE)) throw new Error('APP_MODE 不正确。');
  const host = env.HOST || '127.0.0.1';
  if (!pilot && !['127.0.0.1','localhost','::1'].includes(host)) throw new Error('对外监听必须启用 pilot 登录保护。');
  if (!pilot) return { pilot:false, host };
  let origin;
  try { origin = new URL(env.PUBLIC_ORIGIN); } catch { throw new Error('试用部署需要 PUBLIC_ORIGIN。'); }
  const loopback = ['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
  if (origin.origin !== env.PUBLIC_ORIGIN || (origin.protocol !== 'https:' && !(loopback && ['127.0.0.1','localhost','::1'].includes(host) && origin.protocol === 'http:'))) throw new Error('对外部署必须配置完整的 HTTPS 来源地址。');
  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(env.AUTH_USERNAME || '') || !/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(env.AUTH_PASSWORD_HASH || '')) throw new Error('请先运行试用部署初始化，生成家庭登录口令。');
  return { pilot:true, host, origin:origin.origin, username:env.AUTH_USERNAME, passwordHash:env.AUTH_PASSWORD_HASH, secure:origin.protocol === 'https:' };
}
export function createAuth(store, options) {
  store.db.exec('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, csrf TEXT NOT NULL, expires INTEGER NOT NULL, version TEXT NOT NULL)');
  const attempts = new Map();
  const cookieName = options.secure ? '__Host-shiguang_session' : 'shiguang_local_session';
  const version = digest(`${options.username}:${options.passwordHash}`);
  const fail = (status, message) => Object.assign(new Error(message), {status});
  function checkHost(req) {
    if (options.pilot) {
      if (req.headers.host !== new URL(options.origin).host) throw fail(403,'访问地址不正确。');
    } else {
      const name = (req.headers.host || '').replace(/:\d+$/,'').replace(/^\[|\]$/g,'');
      if (!['localhost','127.0.0.1','::1'].includes(name)) throw fail(403,'请通过本机地址打开拾光。');
    }
  }
  function sameOrigin(req, required = options.pilot) {
    const expected = options.pilot ? options.origin : `http://${req.headers.host}`;
    if ((required || req.headers.origin) && req.headers.origin !== expected) throw fail(403,'不允许跨站提交，请从拾光页面操作。');
  }
  function session(req) {
    if (!options.pilot) return {csrf:null};
    const token = (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    return store.db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires>? AND version=?').get(digest(token),Date.now(),version) || null;
  }
  function protect(req) {
    const current = session(req);
    if (!current) throw fail(401,'请先登录家庭空间。');
    if (!['GET','HEAD'].includes(req.method)) {
      sameOrigin(req);
      if (options.pilot && req.headers['x-csrf-token'] !== current.csrf) throw fail(403,'登录凭证已更新，请刷新页面后重试。');
    }
    return current;
  }
  function cookie(value, age) { return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${options.secure ? '; Secure' : ''}`; }
  return { options, checkHost, sameOrigin, session, protect,
    async login(req, res, input) {
      sameOrigin(req);
      if (!options.pilot) return {authenticated:true,authRequired:false,csrfToken:null};
      const peer = req.socket.remoteAddress || 'unknown'; // Never trust a client-supplied forwarding header.
      const now = Date.now();
      for (const [key,value] of attempts) if (value.until < now) attempts.delete(key);
      const prior = attempts.get(peer);
      if (prior?.count >= 5) throw fail(429,'登录尝试较多，请 15 分钟后再试。');
      if (attempts.size > 1000 && !prior) throw fail(429,'请稍后再试。');
      attempts.set(peer,{count:(prior?.count || 0)+1,until:prior?.until || now+900_000});
      const password = typeof input.password === 'string' && input.password.length <= 256 ? input.password : '';
      const [,salt,expected] = options.passwordHash.split(':');
      const actual = await scrypt(password,salt,64);
      if (input.username !== options.username || !timingSafeEqual(actual,Buffer.from(expected,'hex'))) {
        throw fail(401,'用户名或家庭口令不正确。');
      }
      attempts.delete(peer);
      store.db.prepare('DELETE FROM sessions WHERE expires<=? OR version<>?').run(now,version);
      // A family has a bounded number of devices; evict the oldest session at the cap.
      store.db.exec('DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions ORDER BY expires DESC LIMIT -1 OFFSET 19)');
      const token = randomBytes(32).toString('hex'), csrf = randomBytes(24).toString('hex');
      store.db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(digest(token),csrf,now+8*3600_000,version);
      res.setHeader('Set-Cookie',cookie(token,8*3600));
      return {authenticated:true,authRequired:true,csrfToken:csrf};
    },
    logout(req,res) { const current=protect(req);if(current.token_hash)store.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(current.token_hash);res.setHeader('Set-Cookie',cookie('',0)); }
  };
}
