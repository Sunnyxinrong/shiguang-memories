import {mkdir,writeFile,access} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {hashPassword} from '../server/auth.mjs';
const file='.env.pilot';
try{await access(file);throw new Error('已有 .env.pilot，为保护现有口令没有覆盖。');}catch(e){if(e.code!=='ENOENT')throw e;}
await mkdir('.private',{recursive:true,mode:0o700});
const password=randomBytes(20).toString('base64url'),hash=await hashPassword(password);
await writeFile('.private/pilot-login.txt',`拾光家庭试用登录\n本机地址：http://127.0.0.1:3212\n用户名：family\n家庭口令：${password}\n\n家庭共用全部录音和故事。只把此口令交给获得授权的家人。\n部署到公网后通过 HTTPS 登录。修改口令散列会使旧会话失效。\n`,{flag:'wx',mode:0o600});
await writeFile('.private/backup-password',randomBytes(32).toString('base64url')+'\n',{flag:'wx',mode:0o600});
await writeFile(file,`# 本机受保护试用；公网部署由 Compose 强制改为 HTTPS 和容器内监听。\nENV_FILE=.env.pilot\nAPP_MODE=pilot\nHOST=127.0.0.1\nPORT=3212\nPUBLIC_ORIGIN=http://127.0.0.1:3212\nDOMAIN=example.invalid\nAUTH_USERNAME=family\nAUTH_PASSWORD_HASH=${hash}\nDATA_DIR=./data/pilot\nBACKUP_DIR=./backups\nBACKUP_PASSWORD_FILE=./.private/backup-password\n# 需要云端文字整理时在本机填写，不继承本机体验库的密钥。\nDEEPSEEK_API_KEY=\nDEEPSEEK_BASE_URL=https://api.deepseek.com\nDEEPSEEK_MODEL=deepseek-flash\n`,{flag:'wx',mode:0o600});
console.log('已生成 .env.pilot。家庭口令仅写入 .private/pilot-login.txt，备份口令写入独立私有文件。请妥善离线保管。');
