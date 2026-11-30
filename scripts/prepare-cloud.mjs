import {mkdir,writeFile,access} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {hashPassword} from '../server/auth.mjs';
await mkdir('.private',{recursive:true,mode:0o700});
try{await access('.private/railway-vars.env');console.log('云端私有配置已存在，未覆盖口令。');}catch(e){if(e.code!=='ENOENT')throw e;const password=randomBytes(24).toString('base64url');await writeFile('.private/railway-vars.env',`AUTH_USERNAME=family\nAUTH_PASSWORD_HASH=${await hashPassword(password)}\nRAILWAY_RUN_UID=0\nPORT=3210\n`,{flag:'wx',mode:0o600});await writeFile('.private/cloud-login.txt',`拾光云端家庭登录\n用户名：family\n口令：${password}\n\n仅在部署成功的拾光 HTTPS 地址使用，不是 GitHub 或 Railway 登录密码。\n云端是新的家庭空间，本机故事和 API 密钥没有上传。\n`,{flag:'wx',mode:0o600});console.log('已生成云端私有环境变量与家庭口令，保存在 .private，不显示口令内容。');}
