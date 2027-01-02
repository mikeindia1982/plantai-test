import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkTarget,decode} from './fixtures/restore-target.mjs';
test('restore target guard and tagged decoder preserve supported values',()=>{
 assert.throws(()=>checkTarget('https://example.test','/tests/fixtures/restore-target.html'),/WRONG_TARGET/);
 assert.throws(()=>checkTarget('http://localhost:5501','/'),/WRONG_TARGET/);
 checkTarget('http://localhost:5501','/tests/fixtures/restore-target.html');
 const a=decode(['array',3,[['0',['number','-0']],['2',['undefined']]]]);
 assert.ok(Object.is(a[0],-0));assert.equal(1 in a,false);assert.equal(2 in a,true);
 assert.equal(decode(['bigint','42']),42n);
});
const endpoint=process.env.VTA_TEST_CDP;
test('isolated synthetic restore roundtrip and fault rejection',{skip:!endpoint,timeout:120000},async()=>{
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname));
 const version=await (await fetch(endpoint+'/json/version')).json();
 const ws=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let seq=0;const pending=new Map(),contexts=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},20000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
 });
 async function page(context,origin,name){
  const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId:context});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p)=>call(m,p,sessionId);
  await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Network.setBlockedURLs',{urls:['https://*','http://*','ws://*','wss://*'].filter(x=>x!=='http://*')});
  // Enforce an allowlist for every HTTP request, including redirects.
  await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  const handler=e=>{const m=JSON.parse(e.data);if(m.method==='Fetch.requestPaused'&&m.sessionId===sessionId){const u=m.params.request.url;let allowed=false;try{const x=new URL(u);allowed=x.origin===origin||['data:','blob:','about:'].includes(x.protocol)}catch{};void send(allowed?'Fetch.continueRequest':'Fetch.failRequest',allowed?{requestId:m.params.requestId}:{requestId:m.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});}};
  ws.addEventListener('message',handler);
  await send('Page.enable');await send('Page.navigate',{url:origin+'/tests/fixtures/restore-'+name+'.html'});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  let ready=false;for(let i=0;i<100;i++){if(await evaluate("document.title==='RP-02 synthetic restore "+name+"' && document.readyState==='complete'")){ready=true;break;}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
  return {evaluate,offline:()=>send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0}),close:async()=>{ws.removeEventListener('message',handler);await call('Target.closeTarget',{targetId});}};
 }
 async function context(){const c=(await call('Target.createBrowserContext')).browserContextId;contexts.push(c);return c;}
 try{
  const source=await page(await context(),'http://127.0.0.1:5501','source');
  await assert.rejects(source.evaluate("import('./restore-target.mjs').then(m=>m.restoreSynthetic('{}','{}'))"),/WRONG_TARGET/);
  assert.equal(await source.evaluate("(async()=>localStorage.length===0&&(await indexedDB.databases()).length===0)()"),true);
  const archive=await source.evaluate("import('./restore-source.mjs').then(m=>m.seedRestoreSource())");
  const expected=JSON.parse(archive).manifest.sha256;
  const target=await context(),p=await page(target,'http://localhost:5501','target');
  const sealed=await source.evaluate("import('../../js/services/encrypted-backup.js').then(async m=>Array.from(new Uint8Array(await (await m.sealSnapshot("+JSON.stringify(archive)+",'synthetic restore passphrase')).arrayBuffer())))");
  const restoredPlain=await p.evaluate("import('../../js/services/encrypted-backup.js').then(m=>m.openEncryptedSnapshot(new Blob([Uint8Array.from("+JSON.stringify(sealed)+")]),'synthetic restore passphrase'))");
  assert.equal(restoredPlain,archive);
  const args=JSON.stringify(restoredPlain);
  const restore=(p,fault='',input=args)=>p.evaluate("import('./restore-target.mjs').then(m=>m.restoreSynthetic("+input+","+args+","+JSON.stringify(fault)+"))");
  // Two simultaneous calls in the same fixture module: exactly one may write.
  const concurrent=await p.evaluate("import('./restore-target.mjs').then(async m=>{const a="+args+";return (await Promise.allSettled([m.restoreSynthetic(a,a),m.restoreSynthetic(a,a)])).map(r=>r.status==='fulfilled'?{status:r.status,value:r.value}:{status:r.status,error:r.reason.message})})");
  assert.deepEqual(concurrent,[{status:'fulfilled',value:{ok:true,sha256:expected}},{status:'rejected',error:'ALREADY_USED'}]);
  await assert.rejects(restore(p),/ALREADY_USED/);
  await p.close();
  const reopened=await page(target,'http://localhost:5501','target');
  assert.equal(await reopened.evaluate("import('../../js/services/backup-service.js').then(async m=>(await m.createBackup()).manifest.sha256)"),expected);
  await assert.rejects(restore(reopened),/NONEMPTY_TARGET/);
  // Keep the cross-origin probe distinct from the subsequent all-network-off test.
  assert.equal(await reopened.evaluate("fetch('http://127.0.0.1:5501/tests/fixtures/restore-source.html',{mode:'no-cors'}).then(()=>false,()=>true)"),true);
  // Load only the static fixture modules, then disable networking in Chromium.
  await reopened.evaluate("Promise.all([import('./restore-target.mjs'),import('../../js/services/backup-service.js')]).then(([r,b])=>{globalThis.readRestoredFiles=r.inspectRestoredFiles;globalThis.readRestoredHash=async()=> (await b.createBackup()).manifest.sha256;return true})");
  await reopened.offline();
  assert.equal(await reopened.evaluate("navigator.onLine"),false);
  assert.equal(await reopened.evaluate("fetch('/tests/fixtures/restore-target.html?offline-probe=1',{cache:'no-store'}).then(()=>false,()=>true)"),true);
  assert.equal(await reopened.evaluate("readRestoredHash()"),expected);
  const {pdfBase64,legacyBase64,...checks}=await reopened.evaluate("readRestoredFiles()");
  assert.deepEqual(checks,{imageDecoded:true,imagePixels:true,pdfStructure:true,legacyPdfEqual:true});
  // Poppler renders bytes read from the reopened target, not the source fixture.
  const dir=mkdtempSync(join(tmpdir(),'plantai-synthetic-pdf-'));
  try{
   for(const [name,base64] of [['central',pdfBase64],['legacy',legacyBase64]]){
    const input=join(dir,name+'.pdf'),output=join(dir,name);
    writeFileSync(input,Buffer.from(base64,'base64'));
    const render=spawnSync('pdftoppm',['-f','1','-l','1','-r','72','-singlefile',input,output],{encoding:'utf8',timeout:15000});
    assert.ifError(render.error);assert.equal(render.status,0,render.stderr);
    const ppm=readFileSync(output+'.ppm'),header=Buffer.from('P6\n100 100\n255\n');
    assert.deepEqual(ppm.subarray(0,header.length),header);
    assert.equal(ppm.length,header.length+30000);
    const pixel=(x,y)=>Array.from(ppm.subarray(header.length+(y*100+x)*3,header.length+(y*100+x)*3+3));
    assert.deepEqual(pixel(50,50),[0,0,0]);assert.deepEqual(pixel(5,5),[255,255,255]);
   }
   assert.deepEqual(readFileSync(join(dir,'central.ppm')),readFileSync(join(dir,'legacy.ppm')));
  }finally{rmSync(dir,{recursive:true,force:true});}
  await reopened.close();
  for(const [fault,error] of [['quota','QuotaExceededError'],['local','LOCAL_ABORT'],['idb','IDB_ABORT'],['file','IDB_ABORT']]){
   const q=await page(await context(),'http://localhost:5501','target');
   await assert.rejects(restore(q,fault),new RegExp(error));
   const state=await q.evaluate("import('./restore-target.mjs').then(m=>m.inspectFailedTarget())");
   const localCount=JSON.parse(archive).payload.local.entries.length;
   if(fault==='quota')assert.deepEqual(state,{local:0,databases:[]});
   else if(fault==='local')assert.deepEqual(state,{local:1,databases:[]});
   else if(fault==='idb')assert.deepEqual(state,{local:localCount,databases:[{name:'abwasser-product-documents-v1',records:0}]});
   else assert.deepEqual(state,{local:localCount,databases:[{name:'abwasser-product-documents-v1',records:1},{name:'abwasser-rechner-v011',records:0}]});
   await assert.rejects(restore(q),/ALREADY_USED/);
   await q.close();
  }
  const q=await page(await context(),'http://localhost:5501','target');
  await assert.rejects(restore(q,'',JSON.stringify('{}')),/NOT_SYNTHETIC_FIXTURE/);
  assert.equal(await q.evaluate("(async()=>localStorage.length===0 && (await indexedDB.databases()).length===0)()"),true);
  // Rehash deliberately modified synthetic archives; matching caller arguments must not authorize them.
  for(const kind of ['unknown','omitted','missing','nested-secret','workspace','missing-file','duplicate-id','bad-reference','db-version','bad-hash','missing-db']){
   const forged=JSON.parse(archive);
   if(kind==='unknown')forged.payload.local.unknown.push('synthetic-unknown');
   if(kind==='omitted')forged.payload.local.omitted.push('vta-google-maps-api-key-v01');
   if(kind==='missing'){forged.payload.local.entries.pop();forged.manifest.localKeys--;}
   if(kind==='nested-secret'){
    const plant=forged.payload.databases.find(d=>d.name==='abwasser-rechner-v011').stores.find(s=>s.name==='plants').records[0][1];
    plant[1].push(['syntheticSecret',['scalar','fixture-only']]);
   }
   const main=forged.payload.databases.find(d=>d.name==='abwasser-rechner-v011');
   if(kind==='workspace')forged.payload.local.entries.find(([k])=>k==='vta-workspace-mode-v01')[1]='synthetic-foreign-workspace';
   if(kind==='missing-file'){
    main.stores.find(s=>s.name==='files').records.pop();
    forged.manifest.stores.find(s=>s.database===main.name&&s.store==='files').count--;
   }
   if(kind==='duplicate-id'){
    const rows=main.stores.find(s=>s.name==='plants').records;rows.push(structuredClone(rows[0]));
    forged.manifest.stores.find(s=>s.database===main.name&&s.store==='plants').count++;
   }
   if(kind==='bad-reference')main.stores.find(s=>s.name==='documents').records[0][1][1].find(([k])=>k==='plantId')[1]=['scalar','missing-plant'];
   if(kind==='db-version')main.version++;
   if(kind==='missing-db'){
    forged.payload.databases=forged.payload.databases.filter(d=>d.name===main.name);
    forged.payload.absentDatabases.push('abwasser-product-documents-v1');
    forged.manifest.stores=forged.manifest.stores.filter(s=>s.database===main.name);
   }
   if(kind==='bad-hash')forged.manifest.sha256='0'.repeat(64);
   else forged.manifest.sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(forged.payload)))),x=>x.toString(16).padStart(2,'0')).join('');
   const input=JSON.stringify(JSON.stringify(forged));
   await assert.rejects(q.evaluate("import('./restore-target.mjs').then(m=>m.restoreSynthetic("+input+","+input+"))"),/INCOMPLETE_FIXTURE|NOT_SYNTHETIC_FIXTURE|INVALID_ARCHIVE/);
   assert.equal(await q.evaluate("(async()=>localStorage.length===0 && (await indexedDB.databases()).length===0)()"),true);
  }
  // A pre-existing unrelated value must be preserved, not cleared.
  await q.evaluate("localStorage.setItem('synthetic-sentinel','keep');true");
  await assert.rejects(restore(q),/NONEMPTY_TARGET/);
  assert.equal(await q.evaluate("localStorage.length===1&&localStorage.getItem('synthetic-sentinel')==='keep'"),true);
  assert.equal(await q.evaluate("(async()=> (await indexedDB.databases()).length===0)()"),true);
  await q.close();
  assert.equal(await source.evaluate("import('../../js/services/backup-service.js').then(async m=>(await m.createBackup()).manifest.sha256)"),expected);
  await source.close();
 }finally{for(const browserContextId of contexts)await call('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});ws.close();}
});
