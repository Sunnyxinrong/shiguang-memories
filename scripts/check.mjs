import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
let count=0;
async function check(folder){for(const entry of await readdir(folder,{withFileTypes:true})){const path=join(folder,entry.name);if(entry.isDirectory())await check(path);else if(/\.(mjs|js)$/.test(path)){const result=spawnSync(process.execPath,['--check',path],{encoding:'utf8',windowsHide:true});if(result.status!==0){console.error(result.stderr || '语法检查未完成');process.exit(1);}count++;}}}
for(const folder of ['server','public','scripts','tests'])await check(folder);
console.log(`${count} 个 JavaScript 模块通过语法检查。`);
