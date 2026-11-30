import '../server/config.mjs';
import {readFile,readdir,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {encryptedBackup} from './backup-lib.mjs';
const folder=resolve(process.env.BACKUP_DIR || './backups');
async function run(){try{const password=(await readFile(process.env.BACKUP_PASSWORD_FILE,'utf8')).trim();await encryptedBackup(process.env.DATA_DIR,join(folder,`shiguang-${new Date().toISOString().replace(/[:.]/g,'-')}.sgbak`),password);const names=(await readdir(folder)).filter(name=>/^shiguang-\d{4}-\d{2}-\d{2}T[\dTZ-]+\.sgbak$/.test(name)).sort().reverse();for(const name of names.slice(7))await unlink(join(folder,name));console.log('每日加密备份完成，保留最近 7 份。');}catch{console.error('每日备份未完成，请检查数据卷、磁盘空间和备份口令文件。');}}
// Give the web process time to initialize the database on a new volume.
setTimeout(run,30_000);setInterval(run,24*3600_000);
