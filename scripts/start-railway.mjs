import {prepareHosted} from '../server/hosted.mjs';
import {readFile,readdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {encryptedBackup} from './backup-lib.mjs';
try {
  Object.assign(process.env,await prepareHosted(process.env,{uid:process.getuid?.()}));
  // Railway mounts volumes as root. Prepare our own child directory then run the app as node.
  if(process.getuid?.()===0){process.setgid(1000);process.setuid(1000);}
  const {createApp}=await import('../server/index.mjs');
  const {config}=await import('../server/config.mjs');
  const {server,store,speech}=createApp();
  server.listen(config.port,config.host,()=>console.log('拾光云端服务已启动，使用家庭登录和持久化数据。'));
  let backingUp=false;
  async function backup(){if(backingUp)return;backingUp=true;try{const password=(await readFile(configured('BACKUP_PASSWORD_FILE'),'utf8')).trim(),folder=configured('BACKUP_DIR');await encryptedBackup(config.dataDir,join(folder,`shiguang-${new Date().toISOString().replace(/[:.]/g,'-')}.sgbak`),password);const files=(await readdir(folder)).filter(name=>/^shiguang-\d{4}-\d{2}-\d{2}T[\dTZ-]+\.sgbak$/.test(name)).sort().reverse();for(const name of files.slice(7))await unlink(join(folder,name));console.log('云端加密备份完成。');}catch{console.error('云端备份未完成，请检查持久化空间。');}finally{backingUp=false;}}
  const configured=key=>process.env[key];
  const first=setTimeout(backup,60_000),daily=setInterval(backup,24*3600_000);first.unref();daily.unref();
  let closing=false;
  function close(){if(closing)return;closing=true;clearTimeout(first);clearInterval(daily);speech.close();server.close(()=>{store.close();if(!backingUp)process.exit(0);else process.exitCode=0;});}
  process.on('SIGINT',close);process.on('SIGTERM',close);
}catch{console.error('云端启动未完成：请检查持久化 Volume、HTTPS 域名和家庭登录环境变量。未输出私有配置。');process.exitCode=1;}
