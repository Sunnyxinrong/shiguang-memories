import { test } from 'node:test';
import assert from 'node:assert/strict';
import { providerConfig,providerAvailable } from '../server/config.mjs';
import { createApp } from '../server/index.mjs';
import { mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
test('DeepSeek 共用密钥只供文字 Provider，部分自定义配置不继承密钥',()=>{
  const saved={...process.env};try{
    for(const kind of ['EXTRACT','CHAT','WRITER','ASR'])for(const key of ['BASE_URL','API_KEY','MODEL'])delete process.env[`${kind}_${key}`];
    process.env.DEEPSEEK_API_KEY='test-private-credential';process.env.DEEPSEEK_BASE_URL='https://api.deepseek.com';process.env.DEEPSEEK_MODEL='deepseek-flash';
    assert.equal(providerConfig('EXTRACT').key,'test-private-credential');assert.equal(providerConfig('WRITER').model,'deepseek-flash');assert.equal(providerAvailable('ASR'),false);
    process.env.CHAT_BASE_URL='https://another-vendor.invalid';assert.equal(providerConfig('CHAT').key,undefined);assert.equal(providerAvailable('CHAT'),false);
  }finally{for(const key of Object.keys(process.env))if(!(key in saved))delete process.env[key];Object.assign(process.env,saved);}
});
test('前端状态、静态路由与错误响应均不公开服务端密钥',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'shiguang-secrets-'));const {server,store}=createApp({dataDir:dir});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
  try{
    for(const path of ['/api/state','/.env','/.env.example','/server/config.mjs','/.git/config']){
      const r=await fetch(base+path);const text=await r.text();
      assert.ok(!process.env.DEEPSEEK_API_KEY||!text.includes(process.env.DEEPSEEK_API_KEY),'服务端凭据不应出现在响应中');
      if(path!=='/api/state')assert.notEqual(r.status,200);
    }
  }finally{await new Promise(r=>server.close(r));store.close();rmSync(dir,{recursive:true,force:true});}
});
