import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,createBackup,verifySnapshot,schemas} from '../js/services/backup-service.js';
const storage=entries=>({length:entries.length,key:i=>entries[i]?.[0]??null,getItem:k=>entries.find(e=>e[0]===k)?.[1]??null});
test('backup registry includes calculation families and excludes secrets',()=>{
 assert.equal(Object.values(schemas).reduce((n,s)=>n+s.stores.length,0),22);
 assert.equal(classify('vta-frachtbilanz-v1:production:a'),'included');
 assert.equal(classify('vta-biologie-v1:demo:a'),'included');
 assert.equal(classify('vta-google-maps-api-key-v01'),'excluded');
 assert.equal(classify('foreign-key'),'unknown');
});
test('read-only snapshot preserves raw strings and reports exclusions',async()=>{
 const entries=[['abwasser-plants-v07','[{"id":"test"}]'],['abwasser-menu-v07',''],['vta-google-maps-api-key-v01','synthetic-secret'],['foreign-key','not-exported']];
 const before=JSON.stringify(entries);
 const idb={databases:async()=>[],open(){throw Error('must not create absent databases')}};
 const backup=await createBackup({storage:storage(entries),idb});
 assert.equal(JSON.stringify(entries),before);
 assert.equal(backup.manifest.status,'experimental-unverified');
 assert.equal(backup.payload.local.entries.length,2);
 assert.ok(!JSON.stringify(backup).includes('synthetic-secret'));
 assert.ok(!JSON.stringify(backup).includes('not-exported'));
 assert.equal(await verifySnapshot(backup),true);
 backup.payload.local.entries[0][1]='tampered';
 assert.equal(await verifySnapshot(backup),false);
});
test('snapshot fails closed on unsupported enumeration and changing storage',async()=>{
 await assert.rejects(createBackup({storage:storage([]),idb:{}}),/enumeration/);
 let n=0;
 const changing={length:1,key:()=> 'abwasser-plants-v07',getItem:()=>String(++n)};
 await assert.rejects(createBackup({storage:changing,idb:{databases:async()=>[]}}),/Concurrent/);
});
