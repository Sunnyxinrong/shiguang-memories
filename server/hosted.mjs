import {isAbsolute,join,resolve} from 'node:path';
import {mkdir,stat,readFile,writeFile,chmod,chown,lstat} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';

// Railway injects these volume variables only after attaching persistent storage.
export async function prepareHosted(env,{uid=null}={}) {
  const mount=env.RAILWAY_VOLUME_MOUNT_PATH;
  if(!env.RAILWAY_VOLUME_NAME || !mount || !isAbsolute(mount) || resolve(mount)===resolve('/'))throw new Error('请先为服务添加持久化 Volume 并挂载到 /data。');
  if(!(await stat(mount)).isDirectory())throw new Error('持久化挂载不可用。');
  const origin=env.PUBLIC_ORIGIN || (env.RAILWAY_PUBLIC_DOMAIN?`https://${env.RAILWAY_PUBLIC_DOMAIN}`:'');
  if(!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(origin))throw new Error('请先为服务生成 HTTPS 域名。');
  const root=join(resolve(mount),'shiguang');
  await mkdir(root,{recursive:true,mode:0o700});
  if((await lstat(root)).isSymbolicLink())throw new Error('数据目录不允许符号链接。');
  const dataDir=join(root,'data'),backupDir=join(root,'backups'),passwordFile=join(root,'.backup-password');
  for(const folder of [root,dataDir,backupDir]){await mkdir(folder,{recursive:true,mode:0o700});if((await lstat(folder)).isSymbolicLink())throw new Error('数据目录不允许符号链接。');if(uid===0){await chown(folder,1000,1000);await chmod(folder,0o700);}}
  try{await writeFile(passwordFile,randomBytes(32).toString('base64url')+'\n',{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
  if((await lstat(passwordFile)).isSymbolicLink())throw new Error('备份口令不允许符号链接。');
  if((await readFile(passwordFile,'utf8')).trim().length<20)throw new Error('备份口令文件需要检查。');
  if(uid===0){await chown(passwordFile,1000,1000);await chmod(passwordFile,0o600);}
  return {APP_MODE:'pilot',HOST:'0.0.0.0',PORT:env.PORT || '3210',PUBLIC_ORIGIN:origin,DATA_DIR:dataDir,BACKUP_DIR:backupDir,BACKUP_PASSWORD_FILE:passwordFile};
}
