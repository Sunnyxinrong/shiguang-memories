export async function session() {const response=await fetch('/api/session',{cache:'no-store'});if(!response.ok)throw new Error('访问地址或服务配置不正确。');return response.json();}
export async function ensureSession() {const current=await session();if(!current.authenticated){location.replace('/login.html?return='+encodeURIComponent(location.pathname+location.hash));return false;}return true;}
export async function apiFetch(path,options={}) {
  const headers={...(options.body && !(options.body instanceof Blob)?{'Content-Type':'application/json'}:{}),...options.headers};
  if(options.method && !['GET','HEAD'].includes(options.method)) {const current=await session();if(current.csrfToken)headers['X-CSRF-Token']=current.csrfToken;}
  const response=await fetch('/api'+path,{...options,headers});
  const value=await response.json();
  if(!response.ok){const error=new Error(response.status===401?'登录已过期。请在新标签页打开首页登录，再回到这里重试；本页录音仍在。':value.error || '暂时无法完成，请重试。');error.status=response.status;throw error;}
  return value;
}
