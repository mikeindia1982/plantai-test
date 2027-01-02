import test from 'node:test';
import assert from 'node:assert/strict';

const endpoint=process.env.VTA_TEST_CDP;
const base=process.env.VTA_TEST_URL||'http://127.0.0.1:5501/';
test('backup snapshot reads synthetic IndexedDB and original PDF bytes in a fresh browser context',{skip:!endpoint,timeout:60000},async()=>{
 const url=new URL(base);
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Local origin required');
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname),'Local CDP required');
 const version=await (await fetch(endpoint+'/json/version')).json();
 const ws=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let seq=0,context;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},15000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
 });
 try{
  context=(await call('Target.createBrowserContext')).browserContextId;
  const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId:context});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p)=>call(m,p,sessionId);
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  // Static fixture has no app startup, no cloud code, and no existing user data.
  await send('Page.navigate',{url:new URL('tests/fixtures/backup-browser.html',url).href});
  const evaluate=async expression=>{
   const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
   return r.result.value;
  };
  let ready=false;
  for(let i=0;i<100;i++){if(await evaluate("document.title==='RP-02 synthetic backup fixture' && document.readyState==='complete'")){ready=true;break;}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready,'Fixture did not load');
  const result=await evaluate("(async()=>{const {run}=await import('./backup-browser.mjs');return await run()})()");
  assert.deepEqual(result,{stores:22,records:24,pdfBytes:12,legacyBytes:5,unchanged:true,checksum:true,tamperRejected:true,unknownReported:true,secretsExcluded:true,absentNotCreated:true,calculationKeys:true,offline:true});
 }finally{
  try{if(context)await call('Target.disposeBrowserContext',{browserContextId:context});}finally{ws.close();}
 }
});

test('backup export validates real database schema and rejects oversized IndexedDB blobs in a fresh context',{skip:!endpoint,timeout:60000},async()=>{
 const url=new URL(base);
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Local origin required');
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname),'Local CDP required');
 const version=await (await fetch(endpoint+'/json/version')).json();
 const ws=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let seq=0,context;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},15000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
 });
 try{
  context=(await call('Target.createBrowserContext')).browserContextId;
  const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId:context});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p)=>call(m,p,sessionId);
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  // Static fixture has no app startup, no cloud code, and no existing user data.
  await send('Page.navigate',{url:new URL('tests/fixtures/backup-browser.html',url).href});
  const evaluate=async expression=>{
   const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
   return r.result.value;
  };
  let ready=false;
  for(let i=0;i<100;i++){if(await evaluate("document.title==='RP-02 synthetic backup fixture' && document.readyState==='complete'")){ready=true;break;}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready,'Fixture did not load');
  const result=await evaluate("(async()=>{const {runIntegration}=await import('./backup-browser.mjs');return await runIntegration()})()");
  assert.deepEqual(result,{valid:true,stores:22,legacy:true,unchanged:true,tamperRejected:true,oversizeRejected:true});
 }finally{
  try{if(context)await call('Target.disposeBrowserContext',{browserContextId:context});}finally{ws.close();}
 }
});

test('R73b encrypted backup retains 1412 fictional plants, three recovery drafts and original PDF bytes offline in an isolated context',{skip:!endpoint,timeout:60000},async()=>{
 const url=new URL(base);
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Local origin required');
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname),'Local CDP required');
 const version=await (await fetch(endpoint+'/json/version')).json();
 const ws=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let seq=0,context;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},15000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
 });
 try{
  context=(await call('Target.createBrowserContext')).browserContextId;
  const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId:context});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p)=>call(m,p,sessionId);
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  // Static fixture has no app startup, no cloud code, and no existing user data.
  await send('Page.navigate',{url:new URL('tests/fixtures/backup-browser.html',url).href});
  const evaluate=async expression=>{
   const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
   return r.result.value;
  };
  let ready=false;
  for(let i=0;i<100;i++){if(await evaluate("document.title==='RP-02 synthetic backup fixture' && document.readyState==='complete'")){ready=true;break;}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready,'Fixture did not load');
  await evaluate("import('./backup-browser.mjs').then(m=>{window.runEncrypted=m.runEncrypted;return true})");
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  assert.equal(await evaluate("navigator.onLine"),false);
  const result=await evaluate("runEncrypted()");
  assert.deepEqual(result,{plants:1412,recovery:3,validRecovery:3,missingParent:0,valid:true,inventoryOpen:true,unknownLocal:1,unknownDatabases:1,sourceUnchanged:true,exactPlantBytes:true,pdfBytes:6,secretExcluded:true,verified:true,restoreReady:false});
 }finally{
  try{if(context)await call('Target.disposeBrowserContext',{browserContextId:context});}finally{ws.close();}
 }
});

