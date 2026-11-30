import {DatabaseSync,backup} from 'node:sqlite';
import {randomBytes,randomUUID,scrypt as derive,createCipheriv,createDecipheriv} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm,mkdir,link,unlink,access,open,stat} from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {join,resolve,dirname} from 'node:path';
const scrypt=promisify(derive),magic=Buffer.from('SGBAK001');
function requirePassword(password){if(typeof password!=='string'||password.length<20)throw new Error('请使用至少 20 字符的独立备份口令。');}
export async function encryptedBackup(dataDir,destination,password){
  requirePassword(password);const source=join(resolve(dataDir),'shiguang.sqlite');await access(source);
  const work=await mkdtemp(join(resolve(dataDir),'.snapshot-'));
  try{
    const database=new DatabaseSync(source,{readOnly:true});
    try{await backup(database,join(work,'snapshot.sqlite'));}finally{database.close();}
    const salt=randomBytes(16),iv=randomBytes(12),key=await scrypt(password,salt,32);
    const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(magic);
    await mkdir(dirname(resolve(destination)),{recursive:true,mode:0o700});
    const partial=resolve(destination)+'.'+randomUUID()+'.partial';
    await writeFile(partial,Buffer.concat([magic,salt,iv,Buffer.alloc(16)]),{flag:'wx',mode:0o600});
    try{await pipeline(createReadStream(join(work,'snapshot.sqlite')),cipher,createWriteStream(partial,{flags:'r+',start:52}));const file=await open(partial,'r+');try{await file.write(cipher.getAuthTag(),0,16,36);await file.sync();}finally{await file.close();}await link(partial,resolve(destination));}finally{await unlink(partial).catch(()=>{});key.fill(0);}
  }finally{await rm(work,{recursive:true,force:true});}
}
export async function restoreBackup(artifact,targetDir,password){
  requirePassword(password);const destination=join(resolve(targetDir),'shiguang.sqlite');
  // A fresh directory is required: never merge with a live DB or its WAL files.
  try{await access(targetDir);throw new Error('恢复目标必须是尚不存在的新目录。');}catch(e){if(e.code!=='ENOENT')throw e;}
  const header=Buffer.alloc(52),file=await open(artifact,'r');let read;
  try{read=await file.read(header,0,52,0);}finally{await file.close();}
  if(read.bytesRead!==52 || !header.subarray(0,8).equals(magic) || (await stat(artifact)).size<=52)throw new Error('备份格式不正确。');
  const key=await scrypt(password,header.subarray(8,24),32),decipher=createDecipheriv('aes-256-gcm',key,header.subarray(24,36));decipher.setAAD(magic);decipher.setAuthTag(header.subarray(36,52));
  await mkdir(dirname(resolve(targetDir)),{recursive:true,mode:0o700});
  await mkdir(targetDir,{mode:0o700});const stage=join(resolve(targetDir),'restore.tmp');
  try{try{await pipeline(createReadStream(artifact,{start:52}),decipher,createWriteStream(stage,{flags:'wx',mode:0o600}));}catch{throw new Error('备份口令不正确或文件已损坏。');}finally{key.fill(0);}const db=new DatabaseSync(stage);try{const check=db.prepare('PRAGMA quick_check').get();if(Object.values(check)[0]!=='ok')throw new Error('备份数据库校验失败。');if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sessions'").get())db.exec('DELETE FROM sessions');}finally{db.close();}await link(stage,destination);await unlink(stage);}catch(e){await rm(targetDir,{recursive:true,force:true});throw e;}
}
