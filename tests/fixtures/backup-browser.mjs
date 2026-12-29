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
