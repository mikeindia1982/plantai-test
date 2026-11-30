import test from 'node:test';
import assert from 'node:assert/strict';

test('audit records have distinct IDs for the existing IndexedDB key path',async()=>{
  const saved=[];
  globalThis.indexedDB={
    open(){
      const request={};
      const db={
        transaction(){
          const tx={
            objectStore(){return {put(value){saved.push(value);queueMicrotask(()=>tx.oncomplete());return {};}}},
            abort(){},
          };
          return tx;
        },
      };
      queueMicrotask(()=>{request.result=db;request.onsuccess()});
      return request;
    },
  };
  const {audit}=await import('../js/services/audit-service.js');
  await audit('file.stored','document','one',{size:1});
  await audit('document.saved','document','one');
  assert.equal(saved.length,2);
  assert.ok(saved.every(entry=>typeof entry.id==='string'&&entry.id.length>0));
  assert.notEqual(saved[0].id,saved[1].id);
  assert.equal(saved[0].entityId,'one');
});
