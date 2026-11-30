import '../server/config.mjs';
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {encryptedBackup,restoreBackup} from './backup-lib.mjs';
const password=(await readFile(process.env.BACKUP_PASSWORD_FILE || '.private/backup-password','utf8')).trim();
if(process.argv[2]==='restore'){
  if(!process.argv[3]||!process.argv[4])throw new Error('用法：node scripts/backup.mjs restore 备份文件 新目录');
  await restoreBackup(process.argv[3],process.argv[4],password);console.log('已恢复到新目录，旧登录会话已清除。请复核原声与故事，再切换 DATA_DIR。');
}else{
  const destination=process.argv[2] || join(resolve(process.env.BACKUP_DIR || './backups'),`shiguang-${new Date().toISOString().replace(/[:.]/g,'-')}.sgbak`);
  await encryptedBackup(process.env.DATA_DIR || './data',destination,password);console.log('加密备份完成（不包含 API 凭据）。');
}
