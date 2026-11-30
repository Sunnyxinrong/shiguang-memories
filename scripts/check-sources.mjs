import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
let scanned=0,found=false;
async function scan(dir){for(const item of await readdir(dir,{withFileTypes:true})){const path=join(dir,item.name);if(item.isDirectory())await scan(path);else if(/\.(mjs|js|json|md|html|css|yaml|svg)$/.test(item.name)){scanned++;if(/\bsk-[a-zA-Z0-9]{24,}\b/.test(await readFile(path,'utf8'))){console.error('疑似凭据内容，需要在本机检查文件：'+path);found=true;}}}}
for(const dir of ['server','public','scripts','tests','deploy','reports'])await scan(dir);
if(found)process.exitCode=1;else console.log(`已扫描 ${scanned} 个源码、页面与报告文件，未发现 sk- 形式的凭据。私有配置不参与扫描，也不输出内容。`);
