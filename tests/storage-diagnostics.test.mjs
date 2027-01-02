import test from 'node:test';
import assert from 'node:assert/strict';
import {collectStorageDiagnostics} from '../js/services/storage-diagnostics.js';
import {diagnosticText} from '../js/components/storage-diagnostics.js';
const readonlyStorage=entries=>{
  const data=new Map(Object.entries(entries)),reads=[];
  return {reads,get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem(k){reads.push(k);return data.get(k)??null;},setItem(){assert.fail('write');},removeItem(){assert.fail('delete');},clear(){assert.fail('clear');}};
};
test('R73a reports measured key families, draft counts and embedded photo bytes without leaking contents or reading secrets',async()=>{
  const primary=JSON.stringify([{id:'PRIVATE-PLANT-123',master:{name:'PRIVATE-NAME'},visits:[{photos:[{dataUrl:'data:image/png;base64,AAAA'}]}],actions:[{}],productRequests:[{status:'draft',updatedAt:'2026-12-30T12:00:00Z'},{status:'sent'}]}]);
  const storage=readonlyStorage({'abwasser-plants-v07':primary,'abwasser-plants-backup-v087':primary,'vta-biologie-v1:production:PRIVATE-PLANT-123':'{}','vta-google-maps-api-key-v01':'PRIVATE-SECRET','unknown-PRIVATE-ID':'PRIVATE-UNKNOWN'});
  const manager={estimate:async()=>({usage:20000,quota:100000}),persisted:async()=>false,persist(){assert.fail('persistent request');}};
  const idb={open(){assert.fail('must not probe a DB without enumeration');}};
  const cacheStorage={keys:async()=>['plantai-test-version','PRIVATE-CACHE'],open(){assert.fail('must not create a cache');}};
  const r=await collectStorageDiagnostics({storage,manager,idb,cacheStorage,scope:'production',standalone:true});
  assert.equal(r.local.keys,5);assert.equal(r.local.omitted,2);
  assert.equal(r.local.measuredBytes,new TextEncoder().encode('abwasser-plants-v07'+primary+'abwasser-plants-backup-v087'+primary+'vta-biologie-v1:production:PRIVATE-PLANT-123{}').length);
  assert.equal(r.local.primary.plants,1);assert.equal(r.local.primary.drafts,1);assert.equal(r.local.primary.requests,2);
  assert.equal(r.local.primary.photoTextBytes,'data:image/png;base64,AAAA'.length);
  assert.equal(r.local.primary.latestDraftTimestamp,Date.parse('2026-12-30T12:00:00Z'));
  assert.equal(r.estimate.persisted,false);assert.equal(r.cache.count,2);assert.equal(r.cache.appCaches,1);
  assert.equal(r.idb.status,'Datenbankliste nicht unterstützt');
  assert.ok(!storage.reads.includes('vta-google-maps-api-key-v01'));assert.ok(!storage.reads.includes('unknown-PRIVATE-ID'));
  assert.doesNotMatch(JSON.stringify(r)+diagnosticText(r),/PRIVATE-/);
});
test('R73a differentiates empty, missing, corrupt and denied local storage; no primary inspection in organization preview',async()=>{
  for(const [entries,status] of [[{},'Nicht vorhanden'],[{'abwasser-plants-v07':'[]'},'Gelesen'],[{'abwasser-plants-v07':'{'},'Nicht auswertbar']]){
    const r=await collectStorageDiagnostics({storage:readonlyStorage(entries),scope:'production'});
    assert.equal(r.local.primary.status,status);
    if(status==='Gelesen')assert.equal(r.local.primary.plants,0);else assert.equal(r.local.primary.plants,undefined);
  }
  const denied=await collectStorageDiagnostics({storage:{get length(){throw new DOMException('PRIVATE','SecurityError');}},scope:'production',manager:{estimate:async()=>{throw Error('PRIVATE');}}});
  assert.equal(denied.local.status,'SecurityError');assert.equal(denied.local.keys,null);assert.equal(denied.estimate.usage,null);assert.doesNotMatch(diagnosticText(denied),/PRIVATE/);
  const preview=await collectStorageDiagnostics({storage:readonlyStorage({'abwasser-plants-v07':'[{}]'}),scope:'demo-organization'});
  assert.equal(preview.local.primary.status,'Nicht geprüft');
});
test('R73a does not open absent or unknown databases and aborts a hypothetical creation race',async()=>{
  let opened=0,aborted=0;
  const absent=await collectStorageDiagnostics({idb:{databases:async()=>[{name:'PRIVATE-UNKNOWN',version:1}],open(){opened++;assert.fail('unknown database');}}});
  assert.equal(opened,0);assert.equal(absent.idb.unknownDatabases,1);assert.ok(absent.idb.databases.every(x=>x.status==='Nicht vorhanden'));
  const r=await collectStorageDiagnostics({idb:{databases:async()=>[{name:'abwasser-rechner-v011',version:4}],open(name,version){
    assert.equal(name,'abwasser-rechner-v011');assert.equal(version,4);
    const req={transaction:{abort(){aborted++;}}};queueMicrotask(()=>req.onupgradeneeded());return req;
  }}});
  assert.equal(aborted,1);assert.equal(r.idb.databases[0].status,'AbortError');
});
