import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function readEnv(file = resolve('.env')) {
  try {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*?)\s*$/);
      if (m && !Object.hasOwn(process.env, m[1])) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
}
readEnv(resolve(process.env.ENV_FILE || '.env'));
readEnv(resolve('.env.speech.local'));
export const config = {
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3210),
  dataDir: resolve(process.env.DATA_DIR || './data'),
};
export function providerConfig(kind) {
  const explicit = { base: process.env[`${kind}_BASE_URL`]?.replace(/\/$/, ''), key: process.env[`${kind}_API_KEY`], model: process.env[`${kind}_MODEL`] };
  // Never send a shared credential to a partially configured, different provider.
  if (explicit.base || explicit.key || explicit.model || kind === 'ASR') return explicit;
  if (['EXTRACT','CHAT','WRITER'].includes(kind) && process.env.DEEPSEEK_API_KEY) {
    return { base: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, ''), key: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL || 'deepseek-flash' };
  }
  return explicit;
}
export function providerAvailable(kind) {
  if (kind === 'ASR' && process.env.ASR_PROVIDER === 'volcengine') return volcAvailable();
  const p = providerConfig(kind);
  return Boolean(p.base && p.key && p.model);
}
export function volcConfig() {
  const endpoint = process.env.VOLC_ASR_ENDPOINT || 'wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async';
  if (!/^wss:\/\/openspeech\.bytedance\.com\/api\/v3\/sauc\/bigmodel_async$/.test(endpoint)) throw new Error('语音地址必须使用官方 bigmodel_async 接口。');
  return { endpoint, key: process.env.VOLC_ASR_API_KEY || '', appId: process.env.VOLC_ASR_APP_ID || '', accessKey: process.env.VOLC_ASR_ACCESS_KEY || '', resource: process.env.VOLC_ASR_RESOURCE_ID || 'volc.seedasr.sauc.duration' };
}
export function volcAvailable() { const v = volcConfig(); return Boolean(v.key || (v.appId && v.accessKey)); }
