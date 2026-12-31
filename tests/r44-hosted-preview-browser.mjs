import assert from 'node:assert/strict';
const endpoint='http://127.0.0.1:9224',origin='https://127.0.0.1:8443',wrong='https://127.0.0.1:8444';
const version=await (await fetch(endpoint+'/json/version')).json();
const ws=new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
let seq=0;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},30000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
const contexts=[];
async function tab(){
  const {browserContextId}=await call('Target.createBrowserContext');contexts.push(browserContextId);
  const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p={})=>call(m,p,sessionId);
  await send('Page.enable');await send('Network.enable');
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const nav=async url=>{await send('Page.navigate',{url});for(let i=0;i<100;i++){if(await ev('location.href')===url&&await ev("document.readyState==='complete'"))return;await new Promise(r=>setTimeout(r,200));}throw Error('Navigation timeout: '+url);};
  return {send,ev,nav};
}
try{
  const a=await tab();await a.nav(origin+'/?r44-scope=production');
  for(let i=0;i<100&&!await a.ev('window.PlantAIPlantView?.ready===true');i++)await new Promise(r=>setTimeout(r,200));
  assert.equal(await a.ev('window.PlantAIPlantView?.ready===true'),true);
  assert.equal(await a.ev('document.body.innerText.includes("storage-test")'),true);
  assert.equal(await a.ev('localStorage.getItem("vta-workspace-mode-v01")'),'demo');
  await a.nav(origin+'/');
  for(let i=0;i<100&&!await a.ev('window.PlantAIPlantView?.ready===true');i++)await new Promise(r=>setTimeout(r,200));
  assert.equal(await a.ev('window.PlantAIPlantView?.ready===true'),true);
  await a.nav(wrong+'/');
  assert.equal(await a.ev('!window.PlantAIPlantView && localStorage.length===0'),true);
  const b=await tab();
  await b.send('Page.addScriptToEvaluateOnNewDocument',{source:'if(location.origin==="'+origin+'")localStorage.setItem("existing","keep");'});
  await b.nav(origin+'/');
  assert.equal(await b.ev('!window.PlantAIPlantView && localStorage.getItem("existing")==="keep" && localStorage.length===1'),true);
  console.log('PASS: HTTPS hosted startup, fixed storage-test scope, reload, wrong-origin block, occupied-storage block.');
}finally{for(const browserContextId of contexts)await call('Target.disposeBrowserContext',{browserContextId});ws.close();}
