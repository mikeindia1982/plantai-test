import test from 'node:test';
import assert from 'node:assert/strict';
import {createEncryptedBackup,inspectEncryptedBackup,sealSnapshot,openEncryptedSnapshot,validBackupPassword,MAX_ENCRYPTED_BYTES} from '../js/services/encrypted-backup.js';

const PASSWORD='synthetic long backup passphrase';
const storage=entries=>{
 const map=new Map(entries);
 return {get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem(k){
  if(k==='vta-google-maps-api-key-v01'||k==='unknown-private-key')assert.fail('Omitted values must not be read');
  return map.get(k)??null;
 },setItem(){assert.fail('Storage write');},removeItem(){assert.fail('Storage delete');},clear(){assert.fail('Storage clear');}};
};
const noDb={databases:async()=>[],open(){assert.fail('Speculative database open');}};
test('R73b authenticated encryption uses fresh random salt/IV and rejects wrong passwords, header and payload modifications',async()=>{
 const text='synthetic confidential payload';
 assert.equal(validBackupPassword('short'),false);
 await assert.rejects(sealSnapshot(text,'short'),/PASSWORD_LENGTH/);
 const [a,b]=await Promise.all([sealSnapshot(text,PASSWORD),sealSnapshot(text,PASSWORD)]);
 const bytes=new Uint8Array(await a.arrayBuffer());
 assert.notDeepEqual(bytes,new Uint8Array(await b.arrayBuffer()));
 assert.ok(!(await a.text()).includes(text));
 assert.equal(await openEncryptedSnapshot(a,PASSWORD),text);
 await assert.rejects(openEncryptedSnapshot(a,'incorrect synthetic password'),/AUTHENTICATION_FAILED/);
 const altered=bytes.slice();altered[18]^=1;
 await assert.rejects(openEncryptedSnapshot(new Blob([altered]),PASSWORD),/AUTHENTICATION_FAILED/);
 const alteredPayload=bytes.slice();alteredPayload[alteredPayload.length-1]^=1;
 await assert.rejects(openEncryptedSnapshot(new Blob([alteredPayload]),PASSWORD),/AUTHENTICATION_FAILED/);
 const wrongFormat=bytes.slice();wrongFormat[0]^=1;
 await assert.rejects(openEncryptedSnapshot(new Blob([wrongFormat]),PASSWORD),/FORMAT_VERSION/);
 class Large extends Blob{async arrayBuffer(){assert.fail('Oversized file read');}}
 await assert.rejects(openEncryptedSnapshot(new Large([new Uint8Array(MAX_ENCRYPTED_BYTES+1)]),PASSWORD),/ARCHIVE_SIZE/);
});
test('R73b encrypted export retains exact allowlisted plant data and discloses excluded or unknown sections without leaking values',async()=>{
 const primary='[{"id":"p1","master":{"name":"SYNTHETIC-PRIVATE"},"productRequests":[{"id":"d1","status":"draft"}]}]';
 const entries=[['abwasser-plants-v07',primary],['abwasser-plants-backup-v087','[]'],['vta-google-maps-api-key-v01','SYNTHETIC-SECRET'],['unknown-private-key','SYNTHETIC-UNKNOWN']];
 const {file,report}=await createEncryptedBackup(PASSWORD,{storage:storage(entries),idb:noDb});
 assert.equal(report.primaryCount,1);assert.equal(report.primaryDrafts,1);
 assert.equal(report.unknownLocal,1);assert.equal(report.omittedLocal,1);assert.equal(report.inventoryOpen,true);
 assert.equal(report.valid,true);assert.equal(report.restoreReady,false);assert.equal(report.missingCore,true);
 assert.doesNotMatch(JSON.stringify(report),/SYNTHETIC-|unknown-private-key/);
 const clear=await openEncryptedSnapshot(file,PASSWORD),data=JSON.parse(clear);
 assert.equal(new Map(data.payload.local.entries).get('abwasser-plants-v07'),primary);
 assert.doesNotMatch(clear,/SYNTHETIC-SECRET|SYNTHETIC-UNKNOWN/);
 assert.deepEqual(await inspectEncryptedBackup(file,PASSWORD),report);
});
test('R73b preserves a readable encrypted emergency copy when the known application data does not pass validation',async()=>{
 const {file,report}=await createEncryptedBackup(PASSWORD,{storage:storage([['abwasser-plants-v07','broken-json']]),idb:noDb});
 assert.equal(report.primaryStatus,'invalid');assert.equal(report.valid,false);assert.equal(report.restoreReady,false);
 assert.equal(new Map(JSON.parse(await openEncryptedSnapshot(file,PASSWORD)).payload.local.entries).get('abwasser-plants-v07'),'broken-json');
 assert.deepEqual(await inspectEncryptedBackup(file,PASSWORD),report);
});
test('R73b blocks personal export from demo or organization workspace before database enumeration',async()=>{
 for(const entries of [[['vta-workspace-mode-v01','demo']],[['vta-demo-organization-active-v01','1']]]){
  await assert.rejects(createEncryptedBackup(PASSWORD,{storage:storage(entries),idb:{databases(){assert.fail('must not enumerate');}}}),/WORKSPACE_MODE/);
 }
});
