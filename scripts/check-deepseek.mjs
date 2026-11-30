// Minimal smoke check. Never print credentials, request headers, or raw provider error bodies.
import { providerConfig } from '../server/config.mjs';
const provider = providerConfig('CHAT');
if (!provider.key) { console.log('未配置 DeepSeek 密钥。'); process.exitCode=1; }
else if (provider.base !== 'https://api.deepseek.com' && provider.base !== 'https://api.deepseek.com/v1') { console.log('配置不是 DeepSeek 官方地址，已停止连接检查。'); process.exitCode=1; }
else {
  try {
    const response = await fetch(`${provider.base}/chat/completions`,{method:'POST',signal:AbortSignal.timeout(30_000),headers:{'Content-Type':'application/json',Authorization:`Bearer ${provider.key}`},body:JSON.stringify({model:provider.model,messages:[{role:'user',content:'这是连接检查，请只回复：连接成功。'}],max_tokens:32,thinking:{type:'disabled'}})});
    if(!response.ok) { console.log(`DeepSeek 连接未通过（HTTP ${response.status}${response.status===402?'：账户余额不足':''}）。密钥未输出。`);process.exitCode=1; }
    else { const data=await response.json();const valid=typeof data.choices?.[0]?.message?.content==='string'&&data.choices[0].message.content.trim();console.log(valid?'DeepSeek 实际调用成功；凭据与回复内容均未输出。':'DeepSeek 未返回有效回复。');if(!valid)process.exitCode=1; }
  } catch { console.log('暂时无法连接 DeepSeek 官方服务（网络或超时）。密钥未输出。');process.exitCode=1; }
}
