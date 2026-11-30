import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
const listed=execFileSync('git',['-c','core.quotepath=false','ls-files','-z','--cached','--others','--exclude-standard'],{encoding:'utf8',windowsHide:true});
const files=[...new Set(listed.split('\0').filter(Boolean))];let bad=false;
for(const file of files){
  const unsafe=/^(?:\.private|data|backups|node_modules|test-results)(?:\/|$)/.test(file) || /(^|\/)\.env(?!\.example$)/.test(file) || /\.(?:sqlite(?:-wal|-shm)?|wav|webm|mp3|sgbak|env)$/i.test(file) || /^reports\/.*\.(jpg|jpeg|png)$/i.test(file);
  if(unsafe){console.error('不可发布的私有文件：'+file);bad=true;continue;}
  if(/\.(mjs|js|json|md|html|css|ya?ml|svg|example)$/.test(file)){
    const text=await readFile(file,'utf8');
    if(/\bsk-[a-zA-Z0-9]{24,}\b|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|\b(?:ghp|gho|github_pat)_[A-Za-z0-9_]{25,}\b/.test(text)){console.error('疑似凭据，需要在本机检查：'+file);bad=true;}
  }
}
if(bad)process.exitCode=1;else console.log(`发布检查通过：${files.length} 个候选文件，不包含私有配置、录音、数据库或本机截图。`);
