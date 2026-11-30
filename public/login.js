import {session} from './api-client.js';
const target=new URLSearchParams(location.search).get('return') || '/';
const safeTarget=/^(\/|\/speech-lab\.html)(#[a-z-]+)?$/.test(target)?target:'/';
try{if((await session()).authenticated)location.replace(safeTarget);}catch(e){document.querySelector('#login-error').textContent=e.message;}
document.querySelector('#login-form').onsubmit=async event=>{
  event.preventDefault();const button=document.querySelector('#login-submit');button.disabled=true;
  try{const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:document.querySelector('#username').value,password:document.querySelector('#password').value})});const data=await response.json();if(!response.ok)throw new Error(data.error);document.querySelector('#password').value='';location.replace(safeTarget);}catch(e){document.querySelector('#login-error').textContent=e.message;}finally{button.disabled=false;}
};
