import {createBackup,collectSnapshot,verifySnapshot,schemas} from '../../js/services/backup-service.js';
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const complete=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('aborted'));t.onerror=()=>reject(t.error)});
async function open(name,version,upgrade){
 const r=indexedDB.open(name,version);if(upgrade)r.onupgradeneeded=()=>upgrade(r.result);
 return req(r);
}
const pdf=new Uint8Array([37,80,68,70,45,49,46,55,10,0,255,10]);
const legacy=new Uint8Array([0,1,2,254,255]);
const bytes=b=>Array.from(new Uint8Array(b));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const objectField=(encoded,key)=>encoded[1].find(([k])=>k===key)?.[1];
export async function run(){
 assert(localStorage.length===0,'Expected empty isolated storage');
 assert((await indexedDB.databases()).length===0,'Expected empty isolated databases');
 const empty=await createBackup();
 const absentNotCreated=empty.payload.absentDatabases.length===2&&(await indexedDB.databases()).length===0;
 const name='abwasser-rechner-v011';
 let db=await open(name,4,d=>{for(const n of schemas[name].stores){const s=d.createObjectStore(n,{keyPath:'id'});if(n==='documents')s.createIndex('by_plant','plantId');}});
 const t=db.transaction(schemas[name].stores,'readwrite'),done=complete(t);
 for(const n of schemas[name].stores)t.objectStore(n).put({id:'synthetic-'+n,plantId:'plant-1',value:42});
 t.objectStore('documents').put({id:'pdf-1',plantId:'plant-1',fileName:'synthetic.pdf'});
 t.objectStore('files').put({id:'pdf-1',blob:new Blob([pdf],{type:'application/pdf'}),size:pdf.length});
 await done;db.close();
 db=await open('abwasser-product-documents-v1',1,d=>d.createObjectStore('files'));
 const lt=db.transaction('files','readwrite'),ld=complete(lt);lt.objectStore('files').put({blob:new Blob([legacy],{type:'application/octet-stream'})},'legacy-1');await ld;db.close();
 db=await open('unrelated-synthetic-db',1,d=>d.createObjectStore('private'));db.close();
 const local=[['abwasser-plants-v07','[{"id":"plant-1"}]'],['vta-frachtbilanz-v1:production:plant-1','{"flow":42}'],['vta-biologie-v1:demo:plant-1','{"age":12}'],['vta-google-maps-api-key-v01','synthetic-secret-value'],['foreign-key','synthetic-foreign-value']];
 for(const [k,v] of local)localStorage.setItem(k,v);
 const before=await collectSnapshot();
 // Fetches are deliberately blocked during export; no upload or network access.
 const oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('Network forbidden during backup')};
 let backup;
 try{backup=await createBackup();}finally{globalThis.fetch=oldFetch;}
 const after=await collectSnapshot();
 const stores=backup.payload.databases.flatMap(d=>d.stores);
 const main=backup.payload.databases.find(d=>d.name===name);
 const record=main.stores.find(s=>s.name==='files').records.find(([k])=>k[1]==='pdf-1');
 const encoded=objectField(record[1],'blob')[1];
 const leg=backup.payload.databases.find(d=>d.name==='abwasser-product-documents-v1').stores[0].records[0];
 const legacyEncoded=objectField(leg[1],'blob')[1];
 assert(same(Array.from(atob(encoded.base64),c=>c.charCodeAt(0)),Array.from(pdf)),'PDF bytes changed');
 assert(same(Array.from(atob(legacyEncoded.base64),c=>c.charCodeAt(0)),Array.from(legacy)),'Legacy bytes changed');
 const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
 assert(encoded.sha256===await digest(pdf)&&legacyEncoded.sha256===await digest(legacy),'Binary checksum mismatch');
 assert(encoded.type==='application/pdf'&&encoded.kind==='Blob','PDF metadata lost');
 assert(leg[0][1]==='legacy-1','Out-of-line key lost');
 assert(main.stores.find(s=>s.name==='documents').indexes.some(i=>i.name==='by_plant'&&i.keyPath==='plantId'),'Index metadata lost');
 const unchanged=same(before,after)&&local.every(([k,v])=>localStorage.getItem(k)===v);
 const checksum=await verifySnapshot(backup);
 const serialized=JSON.stringify(backup);
 const unknownReported=backup.payload.local.unknown.includes('foreign-key')&&backup.payload.unknownDatabases.some(d=>d.name==='unrelated-synthetic-db');
 const secretsExcluded=!serialized.includes('synthetic-secret-value')&&!serialized.includes('synthetic-foreign-value');
 const calculationKeys=local.slice(1,3).every(([k,v])=>backup.payload.local.entries.some(e=>e[0]===k&&e[1]===v));
 encoded.base64='AAAA';
 const tamperRejected=!(await verifySnapshot(backup));
 return {stores:stores.length,records:stores.reduce((n,s)=>n+s.records.length,0),pdfBytes:pdf.length,legacyBytes:legacy.length,unchanged,checksum,tamperRejected,unknownReported,secretsExcluded,absentNotCreated,calculationKeys,offline:true};
}

 // Independent fresh context for the real schema; no application startup.
export async function runIntegration(){
 assert(location.hostname==='127.0.0.1'||location.hostname==='localhost'||location.hostname==='[::1]','Loopback required');
 assert(localStorage.length===0&&(await indexedDB.databases()).length===0,'Fresh context required');
 const {openDatabase,STORES}=await import('../../js/db/database.js');
 const {validateBackup}=await import('../../js/services/backup-validator.js');
 const {LIMITS}=await import('../../js/services/backup-limits.js');
 const db=await openDatabase();
 const tx=db.transaction(Object.values(STORES),'readwrite'),finished=complete(tx);
 // Valid minimal PDF with byte offsets and cross-reference table.
 let text='%PDF-1.4\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> >>'];
 const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(text.length);text+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=text.length;text+='xref\n0 4\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const pdfBytes=new TextEncoder().encode(text);
 const imageBytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
 const pdfBlob=new Blob([pdfBytes],{type:'application/pdf'}),imageBlob=new Blob([imageBytes],{type:'image/png'});
 const put=(store,row)=>tx.objectStore(store).put(row);
 put('plants',{id:'p1'});put('products',{id:'pr1'});
 put('documents',{id:'d1',plantId:'p1',productIds:['pr1'],fileName:'synthetic.pdf'});
 put('documents',{id:'d2',plantId:'p1',fileName:'synthetic.png'});
 put('files',{id:'d1',blob:pdfBlob,size:pdfBlob.size,mimeType:pdfBlob.type});
 put('files',{id:'d2',blob:imageBlob,size:imageBlob.size,mimeType:imageBlob.type});
 put('knowledgeEntries',{id:'k1'});put('knowledgeTags',{id:'tag1'});
 put('knowledgeEntryTags',{id:'kt1',knowledgeEntryId:'k1',tagId:'tag1'});
 put('knowledgeLinks',{id:'kl1',knowledgeEntryId:'k1',entityId:'p1'});
 put('knowledgeSources',{id:'ks1',knowledgeEntryId:'k1'});
 put('tenderNotices',{id:'n1',uniqueKey:'synthetic-notice',source:'fixture'});
 put('tenderMatches',{id:'m1',tenderNoticeId:'n1',status:'new'});
 put('tenderFeedback',{id:'f1',tenderMatchId:'m1'});
 await finished;
 const old=await open('abwasser-product-documents-v1',1,d=>d.createObjectStore('files'));
 const lt=old.transaction('files','readwrite'),ld=complete(lt);lt.objectStore('files').add({blob:pdfBlob,fileName:'legacy.pdf',size:pdfBlob.size},'legacy-pr1');await ld;old.close();
 const local=[['abwasser-plants-v07','[{"id":"p1"}]'],['abwasser-products-v092','[{"id":"pr1"}]'],['abwasser-active-plant-v07','p1'],['vta-workspace-mode-v01','demo'],['vta-production-workspace-snapshot-v01','{"abwasser-plants-v07":"[]"}'],['vta-demo-workspace-snapshot-v01','{"abwasser-plants-v07":"[]"}'],['vta-google-maps-api-key-v01','synthetic-excluded']];
 for(const [k,v] of local)localStorage.setItem(k,v);
 const before=await collectSnapshot(),archive=await createBackup(),serialized=JSON.stringify(archive);
 const result=await validateBackup(serialized);
 assert(result.valid&&result.restoreReady===false,JSON.stringify(result));
 assert(!result.warnings.includes('INCOMPLETE_INVENTORY'),'Incomplete inventory');
 assert(archive.payload.databases.length===2&&archive.manifest.stores.length===22,'Schema inventory mismatch');
 assert(same(before,await collectSnapshot())&&local.every(([k,v])=>localStorage.getItem(k)===v),'Source changed');
 assert(!serialized.includes('synthetic-excluded'),'Excluded key leaked');
 const main=archive.payload.databases.find(d=>d.name==='abwasser-rechner-v011');
 const files=main.stores.find(s=>s.name==='files').records;
 for(const [id,expected] of [['d1',pdfBytes],['d2',imageBytes]]){
  const value=objectField(files.find(([k])=>k[1]===id)[1],'blob')[1];
  assert(same(Array.from(atob(value.base64),c=>c.charCodeAt(0)),Array.from(expected)),'Binary changed');
 }
 const legacyRow=archive.payload.databases.find(d=>d.name==='abwasser-product-documents-v1').stores[0].records[0];
 assert(legacyRow[0][1]==='legacy-pr1'&&same(Array.from(atob(objectField(legacyRow[1],'blob')[1].base64),c=>c.charCodeAt(0)),Array.from(pdfBytes)),'Legacy mismatch');
 // Deliberately tamper with a file in memory only, then recompute outer hash.
 objectField(files[0][1],'blob')[1].sha256='0'.repeat(64);
 archive.manifest.sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(archive.payload)))),b=>b.toString(16).padStart(2,'0')).join('');
 const invalid=await validateBackup(JSON.stringify(archive));assert(!invalid.valid&&invalid.errors.includes('BINARY_HASH'),'Tamper accepted');
 // Prove early rejection through the actual IndexedDB cursor path.
 const over=db.transaction('files','readwrite'),od=complete(over);over.objectStore('files').add({id:'oversize',blob:new Blob([new Uint8Array(LIMITS.binaryBytes+1)])});await od;
 let rejected=false;try{await createBackup()}catch(e){rejected=e.message==='BINARY_SIZE';}
 assert(rejected,'Oversized IDB blob accepted');
 db.close();return {valid:true,stores:22,legacy:true,unchanged:true,tamperRejected:true,oversizeRejected:true};
}

// Real-schema R73b synthetic pilot. Imported while online; action runs offline.
import {createEncryptedBackup,inspectEncryptedBackup,openEncryptedSnapshot} from '../../js/services/encrypted-backup.js';
import {openDatabase,putOne,STORES} from '../../js/db/database.js';
import {writeRecoveryDraft} from '../../js/services/request-draft-recovery.js';
export async function runEncrypted(){
 const password='fictional device passphrase 1412';
 const raw=JSON.stringify(Array.from({length:1412},(_,i)=>({id:'r73b-'+i,master:{name:'Fictional facility '+i,notes:'x'.repeat(960)},productRequests:[]})));
 localStorage.setItem('abwasser-plants-v07',raw);
 localStorage.setItem('abwasser-plants-backup-v087','[]');
 localStorage.setItem('vta-google-maps-api-key-v01','not-exported-secret');
 localStorage.setItem('unknown-synthetic-r73b','not-exported-unknown');
 const db=await openDatabase();
 for(let i=0;i<3;i++)await writeRecoveryDraft('r73b-'+i,{id:'draft-'+i,status:'draft',snapshot:null,positions:[]});
 await putOne(STORES.settings,{id:'synthetic-setting',value:'fixture'});
 await putOne(STORES.documents,{id:'pdf',plantId:'r73b-0',productIds:[]});
 await putOne(STORES.files,{id:'pdf',blob:new Blob(['%PDF-1'],{type:'application/pdf'})});
 const other=await open('synthetic-unknown-r73b',1,d=>d.createObjectStore('fixture'));other.close();
 const lsBefore=JSON.stringify(Object.entries(localStorage)),before=(await createBackup()).manifest.sha256;
 const writes=[Storage.prototype.setItem,Storage.prototype.removeItem,Storage.prototype.clear],tx=IDBDatabase.prototype.transaction;
 Storage.prototype.setItem=Storage.prototype.removeItem=Storage.prototype.clear=()=>{throw Error('Storage write');};
 IDBDatabase.prototype.transaction=function(stores,mode,...args){if(mode!=='readonly')throw Error('Database write');return tx.call(this,stores,mode,...args);};
 let result,verified,decoded;
 try{
  result=await createEncryptedBackup(password);
  verified=await inspectEncryptedBackup(result.file,password);
  decoded=JSON.parse(await openEncryptedSnapshot(result.file,password));
 }finally{
  [Storage.prototype.setItem,Storage.prototype.removeItem,Storage.prototype.clear]=writes;IDBDatabase.prototype.transaction=tx;
 }
 const current=(await createBackup()).manifest.sha256;
 const r=result.report,p=decoded.payload,files=p.databases.find(d=>d.name==='abwasser-rechner-v011').stores.find(s=>s.name==='files').records;
 const pdf=files[0][1][1].find(([k])=>k==='blob')[1][1];
 db.close();
 return {plants:r.primaryCount,recovery:r.recovery.keys,validRecovery:r.recovery.wellFormed,missingParent:r.recovery.missingParent,valid:r.valid,inventoryOpen:r.inventoryOpen,unknownLocal:r.unknownLocal,unknownDatabases:r.unknownDatabases,sourceUnchanged:before===current&&lsBefore===JSON.stringify(Object.entries(localStorage)),exactPlantBytes:new Map(p.local.entries).get('abwasser-plants-v07')===raw,pdfBytes:pdf.size,secretExcluded:!JSON.stringify(p).includes('not-exported-secret')&&!JSON.stringify(p).includes('not-exported-unknown'),verified:JSON.stringify(verified)===JSON.stringify(r),restoreReady:r.restoreReady};
}
