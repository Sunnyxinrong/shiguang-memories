import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve, extname } from 'node:path';
import { config, providerAvailable, volcAvailable } from './config.mjs';
import { createAuth, securityConfig } from './auth.mjs';
import { attachSpeech } from './volc-speech.mjs';
import { evaluateTrials } from './asr-evaluation.mjs';
import { createStore } from './db.mjs';
import { extract, reply, compose, transcribe } from './providers.mjs';
import { ruleExtract } from './extractor.mjs';
import { createHash } from 'node:crypto';

const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.webmanifest': 'application/manifest+json' };
const error = (status, message) => Object.assign(new Error(message), { status });
async function body(req, limit = 100_000) { let size = 0; const chunks = []; for await (const chunk of req) { size += chunk.length; if (size > limit) throw error(413, '内容太长，请分几次保存。'); chunks.push(chunk); } return Buffer.concat(chunks); }
async function json(req) { try { const v = JSON.parse((await body(req)).toString()); if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error(); return v; } catch(e) { if(e.status) throw e; throw error(400, '提交的内容格式不正确。'); } }
function send(res, status, value) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); }
function bool(v) { return typeof v === 'boolean'; }

export function createApp({ dataDir = config.dataDir, security = securityConfig(), speechOptions = {} } = {}) {
  const store = createStore(dataDir); store.cleanOrphanAudio();
  const cleanupTimer=setInterval(()=>store.cleanOrphanAudio(),3600_000);cleanupTimer.unref();
  const auth = createAuth(store,security);
  const activeSubmissions = new Set();
  let expensive=0;
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    if(security.secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      const url = new URL(req.url, 'http://localhost'); const path = url.pathname;
      // Hosting probes use their own Host. This route exposes no account or provider data.
      if (path === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true });
      auth.checkHost(req);
      if (!['GET','HEAD'].includes(req.method)) auth.sameOrigin(req);
      if (path === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true });
      if (path === '/api/session' && req.method === 'GET') { const session=auth.session(req);return send(res,200,{authRequired:security.pilot,authenticated:Boolean(session),csrfToken:session?.csrf || null}); }
      if (path === '/api/login' && req.method === 'POST') return send(res,200,await auth.login(req,res,await json(req)));
      if (path.startsWith('/api/')) auth.protect(req);
      if (path === '/api/logout' && req.method === 'POST') {auth.logout(req,res);return send(res,200,{ok:true});}
      if (path === '/api/state' && req.method === 'GET') return send(res, 200, { settings: store.settings(), stories: store.allStories(), stats: store.stats(), messages: store.messages(), providers: Object.fromEntries(['EXTRACT','CHAT','WRITER','ASR'].map(k => [k.toLowerCase(), providerAvailable(k)])), speech:{shanghaiConfigured:(speechOptions.available || volcAvailable)(),secondPass:true}, pilot:security.pilot });
      if (path === '/api/settings' && req.method === 'PATCH') {
        const data = await json(req); const allowed = ['name','birthYear','dialogue','speakReplies','browserSpeech','cloudConsent','asrCloudConsent','speechMode','includeByDefault','largeText'];
        if (Object.keys(data).some(k => !allowed.includes(k))) throw error(400, '设置项不正确。');
        for (const [key,v] of Object.entries(data)) {
          if (key === 'name' ? typeof v !== 'string' || !v.trim() || v.length > 20 : key === 'birthYear' ? v !== null && (!Number.isInteger(v) || v < 1900 || v > new Date().getFullYear()) : key === 'speechMode' ? !['browser','shanghai'].includes(v) : !bool(v)) throw error(400, '请检查设置内容。');
        }
        return send(res, 200, store.updateSettings(data));
      }
      if (path === '/api/audio' && req.method === 'POST') {
        const mime = req.headers['content-type']?.split(';')[0];
        if (!['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/x-wav'].includes(mime)) throw error(415, '暂不支持这种录音格式。');
        const buffer = await body(req, 12 * 1024 * 1024); if (!buffer.length) throw error(400, '没有收到录音，请再试一次。');
        return send(res, 201, { id: store.addAudio(buffer, mime) });
      }
      const audioMatch = path.match(/^\/api\/audio\/([\w-]+)$/);
      if (audioMatch && req.method === 'GET') { const audio = store.audio(audioMatch[1]); if (!audio) throw error(404, '找不到这段录音。'); res.writeHead(200, { 'Content-Type': audio.mime, 'Content-Length': audio.data.length, 'Cache-Control': 'no-store' }); return res.end(Buffer.from(audio.data)); }
      if (path === '/api/transcribe' && req.method === 'POST') {
        const { audioId } = await json(req); const audio = typeof audioId === 'string' && store.audio(audioId); if (!audio) throw error(404, '找不到录音。');
        try { return send(res, 200, { text: await transcribe(audio.data, audio.mime, store.settings().asrCloudConsent) }); } catch { throw error(503, '转写服务暂不可用。录音仍在，可以手动补充文字后保存。'); }
      }
      if (path === '/api/speech/trials' && req.method === 'GET') return send(res,200,evaluateTrials(store.trials()));
      if (path === '/api/speech/trials' && req.method === 'POST') {
        const data=await json(req),transcript=typeof data.transcriptId==='string' && store.transcript(data.transcriptId);
        if(!transcript || transcript.source_id || !transcript.evidence.audioId || !store.audio(transcript.evidence.audioId))throw error(400,'请先完成一次上海话试录。');
        if(data.consent!==true || typeof data.speaker!=='string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(data.speaker) || typeof data.region!=='string' || data.region.length>80 || typeof data.reference!=='string' || !data.reference.trim() || data.reference.length>4000 || !Array.isArray(data.criticalTerms) || data.criticalTerms.length>30 || data.criticalTerms.some(t=>typeof t!=='string'||!t.trim()||t.length>50))throw error(400,'请填写讲述者代号、参考文字，并确认已获得录音与云端识别授权。');
        if(store.trials().some(t=>t.transcriptId===data.transcriptId))throw error(409,'这段试录已保存。');
        const id=store.addTrial(transcript.evidence.audioId,data.transcriptId,{speaker:data.speaker,region:data.region,reference:data.reference.trim(),criticalTerms:data.criticalTerms,consent:true,consentedAt:new Date().toISOString()});return send(res,201,{id});
      }
      const trialMatch=path.match(/^\/api\/speech\/trials\/([\w-]+)$/);
      if(trialMatch && req.method==='DELETE') {if(!store.deleteTrial(trialMatch[1]))throw error(404,'找不到这段试录。');return send(res,200,{ok:true});}
      if (path === '/api/memories' && req.method === 'POST') {
        if(expensive>=2)throw error(429,'家里已有两段内容正在整理，请稍后保存。录音仍在当前页面。');
        const { text = '', audioId = null, included, dialogue, contextSourceIds = [], submissionId = null,transcriptId=null } = await json(req);
        if (typeof text !== 'string' || text.length > 8000 || (!text.trim() && !audioId) || (included !== undefined && !bool(included)) || (dialogue !== undefined && !bool(dialogue)) || (audioId !== null && (typeof audioId !== 'string' || !store.audio(audioId)))) throw error(400, '请说一句话、写几句，或添加录音再保存。');
        const settings = store.settings();
        if(transcriptId!==null && (typeof transcriptId!=='string' || !store.transcript(transcriptId) || store.trials().some(t=>t.transcriptId===transcriptId)))throw error(400,'转写来源不正确。');
        if (submissionId !== null && (typeof submissionId !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(submissionId))) throw error(400, '提交标识不正确。');
        if (!Array.isArray(contextSourceIds) || contextSourceIds.length > 6 || contextSourceIds.some(id => typeof id !== 'string' || !store.source(id))) throw error(400, '对话上下文不正确，请重新开始这一段。');
        const history = store.messages().filter(m => contextSourceIds.includes(m.sourceId)).slice(-6);
        const fingerprint = createHash('sha256').update(JSON.stringify({text:text.trim(),audioId,included:included??settings.includeByDefault,dialogue:dialogue??settings.dialogue,contextSourceIds,...(transcriptId?{transcriptId}:{})})).digest('hex');
        const prior = submissionId ? store.submission(submissionId) : null;
        if (prior && prior.fingerprint !== fingerprint) throw error(409, '这段讲述的提交内容已改变，请关掉窗口后重新开始。原始讲述已保存。');
        if (prior?.result) return send(res, 200, { ...JSON.parse(prior.result), stories:store.allStories() });
        if (submissionId && activeSubmissions.has(submissionId)) throw error(409, '这段原话已收到，正在整理，请稍后再试。');
        if (submissionId) activeSubmissions.add(submissionId);
        expensive++;
        try {
        // Commit evidence first. Provider outages never discard the user's recording or words.
        const sourceId = prior?.source_id || store.transaction(() => { const id = store.addSource(text.trim(), audioId);if(transcriptId)store.linkTranscript(transcriptId,id);store.addMessage(id, 'user', text.trim() || '保存了一段录音（尚未转写）'); if(submissionId)store.addSubmission(submissionId,id,fingerprint); return id; });
        const extracted = text.trim() ? await extract(text.trim(), settings, settings.cloudConsent) : { stories: [{ title:'一段原声，等你慢慢补充', summary:'录音已保留，可在详情中补充文字。', content:'', year:null, yearEnd:null, timeLabel:'年份待确认', precision:'unknown', people:[], place:null, theme:'生活拾趣', status:'unconfirmed', method:'local' }], mode:'local' };
        const existing = store.allStories().filter(s=>s.sourceId===sourceId);
        const ids = existing.length ? existing.map(s=>s.id) : store.transaction(() => store.addStories(sourceId, extracted.stories, included ?? settings.includeByDefault));
        let response = null;
        if ((dialogue ?? settings.dialogue) && text.trim()) { const priorReply=store.messages().find(m=>m.sourceId===sourceId&&m.role==='assistant');response = priorReply ? {text:priorReply.text,mode:priorReply.mode} : await reply(text.trim(), extracted.stories[0], history, settings.cloudConsent); if(!priorReply)store.addMessage(sourceId, 'assistant', response.text, response.mode); }
        const result = { sourceId, storyIds: ids, response, mode: extracted.mode, warning: extracted.warning };
        if(submissionId)store.completeSubmission(submissionId,result);
        return send(res, 201, { ...result, stories: store.allStories() });
        } finally { expensive--;if(submissionId)activeSubmissions.delete(submissionId); }
      }
      const storyMatch = path.match(/^\/api\/stories\/([\w-]+)$/);
      if (storyMatch && req.method === 'PATCH') {
        const patch = await json(req); const allowed = ['title','content','year','included','favorite','status'];
        if (Object.keys(patch).some(k => !allowed.includes(k))) throw error(400, '不支持修改这个字段。');
        for (const [k,v] of Object.entries(patch)) {
          if (['included','favorite'].includes(k) && !bool(v) || ['title','content'].includes(k) && (typeof v !== 'string' || v.length > (k === 'title' ? 60 : 8000) || (k === 'title' && !v.trim())) || k === 'year' && v !== null && (!Number.isInteger(v) || v < 1800 || v > new Date().getFullYear() + 1) || k === 'status' && !['confirmed','unconfirmed'].includes(v)) throw error(400, '请检查故事内容。');
        }
        if ('year' in patch) { patch.timeLabel = patch.year === null ? '年份待确认' : `${patch.year}年`; patch.precision = patch.year === null ? 'unknown' : 'year'; patch.yearEnd = null; }
        if ('content' in patch) patch.summary = patch.content.slice(0, 180);
        const story = store.updateStory(storyMatch[1], patch); if (!story) throw error(404, '找不到这段故事。');
        return send(res, 200, story);
      }
      const sourceMatch = path.match(/^\/api\/sources\/([\w-]+)$/);
      if (sourceMatch && req.method === 'DELETE') { if (!store.deleteSource(sourceMatch[1])) throw error(404, '找不到这段讲述。'); return send(res, 200, { ok:true }); }
      if (path === '/api/book' && req.method === 'POST') {
        if(expensive>=2)throw error(429,'正在整理其他内容，请稍后重试。');
        const stories = store.allStories().filter(s => s.included);
        expensive++;try {return send(res, 200, { ...(await compose(stories, store.settings().cloudConsent)), title: '把日子说给你听', author: store.settings().name, count: stories.length, createdAt: new Date().toISOString() });}finally{expensive--;}
      }
      if (path === '/api/export' && req.method === 'GET') {
        const stories = store.allStories().filter(s => s.included);
        const book = await compose(stories, false);
        const md = `# 把日子说给你听\n\n${store.settings().name}的口述故事\n\n> 按原文与时间整理，年份及记忆细节由讲述者确认。\n\n` + book.chapters.map(c => `## ${c.period} · ${c.title}\n\n` + c.stories.map(s => `### ${s.title}\n\n${s.timeLabel}\n\n${s.content || '（原声录音，尚未转写）'}\n\n<!-- source: ${s.sourceId} -->`).join('\n\n')).join('\n\n');
        res.writeHead(200, { 'Content-Type':'text/markdown; charset=utf-8', 'Content-Disposition':"attachment; filename*=UTF-8''%E6%88%91%E7%9A%84%E6%95%85%E4%BA%8B%E4%B9%A6.md", 'Cache-Control':'no-store' }); return res.end(md);
      }
      if (path === '/api/demo' && req.method === 'POST') {
        if (store.allStories().length) throw error(409, '已有故事，为避免混入示例，不再添加演示内容。');
        const demos = [
          ['1958年，外婆带我去河边捉鱼。回来的时候，她用蓝花布包着两块米糕。我一直记得那个味道。','外婆的蓝花布包'],
          ['1978年，我在工厂开始了第一份工作。师傅叫陈建国，他把自己的搪瓷杯送给了我，说做事要踏实。','第一份工作，一只搪瓷杯'],
          ['1983年，我和老伴在杭州结婚。那天没有摆酒，就和家人吃了一碗热腾腾的面。简单，也欢喜。','一碗面，就是一辈子'],
          ['1992年，我第一次带女儿坐火车去北京。她靠着车窗，一路问我窗外那些地方叫什么。','开往北京的绿皮火车'],
        ];
        store.transaction(() => { for (const [text,title] of demos) { const id = store.addSource(text, null, true); store.addStories(id, ruleExtract(text).map(s=>({...s,title})), true); } });
        return send(res, 201, { ok:true });
      }
      if (path.startsWith('/api/')) throw error(404, '找不到这个接口。');
      if (!['GET','HEAD'].includes(req.method)) throw error(405, '不支持这个请求。');
      const asset = path === '/' ? 'index.html' : decodeURIComponent(path.slice(1));
      const file = resolve(publicDir, asset); if (!file.startsWith(publicDir + '\\') && !file.startsWith(publicDir + '/')) throw error(403, '无法访问。');
      let content; try { content = await readFile(file); } catch { throw error(404, '找不到这个页面。'); }
      res.writeHead(200, { 'Content-Type':mimeTypes[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-cache' }); res.end(req.method === 'HEAD' ? undefined : content);
    } catch(e) { if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : '暂时没能完成操作，请稍后重试。原有内容不会丢失。' }); else res.end(); }
  });
  const speech=attachSpeech(server,{store,auth,...speechOptions});
  server.on('close',()=>{clearInterval(cleanupTimer);speech.close();});
  server.requestTimeout=30_000;server.headersTimeout=15_000;
  return { server, store, auth, speech };
}
export function startServer() {
  const { server, store, speech } = createApp();
  server.listen(config.port, config.host, () => console.log(`拾光已启动：http://${config.host}:${config.port}`));
  const shutdown = () => {speech.close();server.close(() => { store.close(); process.exit(0); });};
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  return {server,store,speech};
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) startServer();
