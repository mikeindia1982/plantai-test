import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBackup} from '../js/services/backup-service.js';
import {LIMITS} from '../js/services/backup-validator.js';
import {inspectBackupFile,describeError,describeWarning,backupReviewMarkup} from '../js/components/backup-review.js';
const snapshot=async()=>{
 const entries=[['abwasser-plants-v07','[{"id":"p1","name":"synthetic-private-marker"}]'],['abwasser-active-plant-v07','p1'],['vta-google-maps-api-key-v01','synthetic-excluded-marker'],['unknown-synthetic-marker','not-exported']];
 return createBackup({storage:{length:entries.length,key:i=>entries[i][0],getItem:k=>entries.find(e=>e[0]===k)[1]},idb:{databases:async()=>[]}});
};
test('archive review returns aggregate counts, warnings and never restore authorization',async()=>{
 const archive=await snapshot(),text=JSON.stringify(archive);
 const r=await inspectBackupFile(new Blob([text]));
 assert.equal(r.valid,true);assert.equal(r.restoreReady,false);
 assert.deepEqual(r.summary,{localKeys:2,databases:0,stores:0,records:0,unknown:1,omitted:1,absent:2});
 assert.ok(r.warnings.includes('INCOMPLETE_INVENTORY'));assert.ok(r.warnings.includes('UNENCRYPTED'));assert.ok(r.warnings.includes('RESTORE_NOT_AUTHORIZED'));
 assert.ok(!JSON.stringify(r).includes('synthetic-'));assert.equal(JSON.stringify(archive),text);
});
test('archive review rejects tampering, malformed JSON and existing partial format',async()=>{
 const archive=await snapshot();archive.payload.local.entries[0][1]='tampered';
 for(const [text,code] of [[JSON.stringify(archive),'PAYLOAD_HASH'],['{','INVALID_JSON'],[JSON.stringify({schema:'abwasser-rechner-backup-v1',plants:[],employeeProfile:{}}),'ARCHIVE_SCHEMA']]){
  const r=await inspectBackupFile(new Blob([text]));assert.equal(r.valid,false);assert.equal(r.restoreReady,false);assert.equal(r.summary,null);assert.ok(r.errors.includes(code));
 }
});
test('archive review enforces size before reading and handles file read failure',async()=>{
 class Large extends Blob{async text(){throw Error('must not read oversized file');}}
 assert.deepEqual((await inspectBackupFile(new Large([new Uint8Array(LIMITS.archiveBytes+1)]))).errors,['ARCHIVE_SIZE']);
 class Broken extends Blob{async text(){throw Error('synthetic read failure');}}
 assert.deepEqual((await inspectBackupFile(new Broken(['x']))).errors,['FILE_READ']);
 assert.deepEqual((await inspectBackupFile(null)).errors,['INPUT_TYPE']);
});
test('archive review uses fixed messages, not untrusted strings or restore controls',()=>{
 assert.ok(!describeError('<script>synthetic</script>').includes('synthetic'));
 assert.ok(!describeWarning('__proto__').includes('__proto__'));
 const markup=backupReviewMarkup();assert.match(markup,/nur lesend/);assert.match(markup,/Wiederherstellung sind noch nicht freigegeben/);assert.match(markup,/role="status"/);assert.match(markup,/<progress/);assert.equal((markup.match(/type="file"/g)||[]).length,1);assert.doesNotMatch(markup,/<button|onclick=|restoreSynthetic/);
});
test('backup page and profile label legacy partial backup and precache the review dependencies',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('js/app.js'),worker=read('service-worker.js'),html=read('index.html');
 assert.match(app,/mountBackupReview\(\$\("#backupArchiveReview"\)\)/);
 assert.match(app,/id="globalExportBackup" type="button">Teilbackup exportieren/);
 assert.match(app,/id="exportFullBackup">Teilbackup exportieren/);
 assert.doesNotMatch(app,/Gesamtsicherung exportieren/);
 const entry=html.match(/src="(js\/app\.js\?[^"]+)"/)[1];
 assert.ok(worker.includes('"./'+entry+'"'));
 for(const p of ['js/components/backup-review.js','js/services/backup-service.js','js/services/backup-validator.js','js/services/backup-limits.js'])assert.ok(worker.includes('"./'+p+'"'),p);
});
const endpoint=process.env.VTA_TEST_CDP;
test('archive review UI validates local synthetic files offline and leaves storage unchanged',{skip:!endpoint,timeout:60000},async()=>{
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname));
 const version=await (await fetch(endpoint+'/json/version')).json();
 const ws=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0,context;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);
  pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
 });
 try{
  context=(await call('Target.createBrowserContext')).browserContextId;
  const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId:context});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const send=(m,p)=>call(m,p,sessionId);
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Page.navigate',{url:'http://127.0.0.1:5501/tests/fixtures/backup-browser.html'});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  let ready=false;
  for(let i=0;i<100;i++){if(await evaluate("document.title==='RP-02 synthetic backup fixture' && document.readyState==='complete'")){ready=true;break;}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  await evaluate("import('../../js/components/backup-review.js').then(m=>{document.body.innerHTML=m.backupReviewMarkup();m.mountBackupReview(document.querySelector('#backupArchiveReview'));localStorage.setItem('synthetic-sentinel','keep');return true;})");
  const archive=JSON.stringify(await snapshot());
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  assert.equal(await evaluate("navigator.onLine"),false);
  const review=async text=>evaluate("(async()=>{const input=document.querySelector('#backupReviewFile'),root=document.querySelector('#backupArchiveReview'),progress=document.querySelector('#backupReviewProgress');const dt=new DataTransfer();dt.items.add(new File(["+JSON.stringify(text)+"],'synthetic-private-filename.json',{type:'application/json'}));input.files=dt.files;input.dispatchEvent(new Event('change'));const busy=input.disabled&&!progress.hidden&&root.getAttribute('aria-busy')==='true';for(let i=0;i<200&&input.disabled;i++)await new Promise(r=>setTimeout(r,25));return {busy,finished:!input.disabled&&progress.hidden&&root.getAttribute('aria-busy')==='false'&&input.value==='',status:document.querySelector('#backupReviewStatus').textContent,details:!document.querySelector('#backupReviewDetails').hidden,counts:document.querySelector('#backupReviewCounts').textContent,messages:document.querySelector('#backupReviewMessages').textContent,body:root.textContent};})()");
  let r=await review(archive);assert.equal(r.busy,true);assert.equal(r.finished,true);assert.match(r.status,/Integritätsprüfung bestanden.*NICHT freigegeben/);assert.equal(r.details,true);assert.match(r.messages,/unverschlüsselt/);assert.doesNotMatch(r.body,/synthetic-private|unknown-synthetic-marker|synthetic-excluded-marker/);
  r=await review('{');assert.equal(r.finished,true);assert.match(r.status,/fehlgeschlagen/);assert.equal(r.details,false);assert.equal(r.counts,'');assert.match(r.messages,/kein gültiges JSON/);
  assert.equal(await evaluate("(async()=>localStorage.length===1&&localStorage.getItem('synthetic-sentinel')==='keep'&&sessionStorage.length===0&&(await indexedDB.databases()).length===0&&(await caches.keys()).length===0)()"),true);
  assert.equal(await evaluate("fetch('/tests/fixtures/backup-browser.html?review-offline=1',{cache:'no-store'}).then(()=>false,()=>true)"),true);
 }finally{try{if(context)await call('Target.disposeBrowserContext',{browserContextId:context});}finally{ws.close();}}
});
