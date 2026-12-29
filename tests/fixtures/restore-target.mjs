// RP-02.d: test-only restore. No app entrypoint or general import API.
import {validateBackup} from '../../js/services/backup-validator.js';
import {createBackup} from '../../js/services/backup-service.js';
const guard=(ok,message)=>{if(!ok)throw Error(message)};
export const targetOrigin='http://localhost:5501';
export function checkTarget(origin,path){
 guard(origin===targetOrigin&&path==='/tests/fixtures/restore-target.html','WRONG_TARGET');
}
export function decode(v){
 const [tag,x,y]=v;
 switch(tag){
 case 'scalar':return x;
 case 'undefined':return undefined;
 case 'number':return Number(x);
 case 'date':return new Date(Number(x));
 case 'bigint':return BigInt(x);
 case 'array':{const a=new Array(x);for(const [k,val] of y)a[k]=decode(val);return a;}
 case 'object':{const o={};for(const [k,val] of x)Object.defineProperty(o,k,{value:decode(val),enumerable:true,writable:true,configurable:true});return o;}
 case 'binary':{const b=Uint8Array.from(atob(x.base64),c=>c.charCodeAt(0));return x.kind==='ArrayBuffer'?b.buffer:x.kind==='File'?new File([b],x.name,{type:x.type,lastModified:x.lastModified}):new Blob([b],{type:x.type});}
 default:throw Error('UNSUPPORTED_TAG');
 }
}
let used=false;
async function emptyTarget(){
 guard(localStorage.length===0&&sessionStorage.length===0&&(await indexedDB.databases()).length===0&&(await caches.keys()).length===0,'NONEMPTY_TARGET');
}
function newDatabase(schema){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(schema.name,schema.version);
  let created=false;
  r.onupgradeneeded=e=>{
   if(e.oldVersion!==0){r.transaction.abort();return;}
   created=true;
   for(const s of schema.stores){const store=r.result.createObjectStore(s.name,{keyPath:s.keyPath,autoIncrement:s.autoIncrement});for(const i of s.indexes)store.createIndex(i.name,i.keyPath,{unique:i.unique,multiEntry:i.multiEntry});}
  };
  r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('DATABASE_BLOCKED'));
  r.onsuccess=()=>{if(!created){r.result.close();reject(Error('NONEMPTY_TARGET'));}else resolve(r.result);};
 });
}
async function writeDatabase(schema,fault){
 const db=await newDatabase(schema);
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(schema.stores.map(s=>s.name),'readwrite');
   let injected=false,requestError=null,synchronousError=null;
   // Request errors bubble before the transaction's terminal abort event.
   // Preserve the actual error, but settle only after commit/abort.
   tx.onerror=e=>{if(!injected&&!requestError)requestError=e.target?.error||tx.error;};
   tx.oncomplete=()=>{if(injected||synchronousError||requestError)reject(Error('UNEXPECTED_COMMIT'));else resolve();};
   tx.onabort=()=>reject(synchronousError||(injected?Error('IDB_ABORT'):requestError||tx.error||Error('IDB_ABORT')));
   const injectAbort=()=>{injected=true;tx.abort();};
   try{
    for(const s of schema.stores){const store=tx.objectStore(s.name);for(const [key,val] of s.records){const v=decode(val);if(s.keyPath===null)store.add(v,decode(key));else store.add(v);if(fault==='file'&&s.name==='files'){injectAbort();return;}}}
    if(fault==='idb')injectAbort();
   }catch(e){synchronousError=e;try{tx.abort();}catch{reject(e);}}
  });
 }finally{db.close();}
}
// A byte-exact independently supplied synthetic fixture is required, not just
// a valid archive hash. Only the test runner has both inputs; no UI exposes this.
export async function restoreSynthetic(text,expected,fault=''){
 checkTarget(location.origin,location.pathname);
 guard(!used,'ALREADY_USED');
 await emptyTarget();
 guard(typeof text==='string'&&text===expected,'NOT_SYNTHETIC_FIXTURE');
 const verdict=await validateBackup(text);
 guard(verdict.valid&&verdict.restoreReady===false,'INVALID_ARCHIVE');
 const p=JSON.parse(text).payload;
 guard(p.local.unknown.length===0&&p.local.omitted.length===0&&p.unknownDatabases.length===0&&p.absentDatabases.length===0&&verdict.warnings.every(w=>['EXPERIMENTAL_FORMAT','UNENCRYPTED','NOT_ATOMIC','DOMAIN_AND_SECRET_POLICY_INCOMPLETE','RESTORE_NOT_AUTHORIZED'].includes(w)),'INCOMPLETE_FIXTURE');
 // Recheck after asynchronous validation; never clear or overwrite anything.
 await emptyTarget();used=true;
 for(const [k,v] of p.local.entries){guard(localStorage.getItem(k)===null,'NONEMPTY_TARGET');if(fault==='quota')throw new DOMException('Synthetic quota failure','QuotaExceededError');localStorage.setItem(k,v);if(fault==='local')throw Error('LOCAL_ABORT');}
 for(const db of p.databases)await writeDatabase(db,fault);
 const restored=await createBackup();
 guard(JSON.stringify(restored.payload)===JSON.stringify(p),'ROUNDTRIP_MISMATCH');
 return {ok:true,sha256:restored.manifest.sha256};
}

export async function inspectRestoredFiles(){
 checkTarget(location.origin,location.pathname);
 const read=async(name,version,key)=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(name,version);r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{return await new Promise((resolve,reject)=>{const r=db.transaction('files','readonly').objectStore('files').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}
 };
 const pdf=await read('abwasser-rechner-v011',4,'d1'),png=await read('abwasser-rechner-v011',4,'d2'),legacy=await read('abwasser-product-documents-v1',1,'legacy-pr1');
 guard(pdf.blob.type==='application/pdf'&&png.blob.type==='image/png'&&legacy.blob.type==='application/pdf','FILE_MIME');
 const bitmap=await createImageBitmap(png.blob);
 try{
  guard(bitmap.width===1&&bitmap.height===1,'IMAGE_DIMENSIONS');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);
  guard(Array.from(ctx.getImageData(0,0,1,1).data).join(',')==='32,96,160,255','RESTORED_IMAGE_PIXELS');
 }finally{bitmap.close();}
 // Parse the minimal fixture's PDF cross-reference structure, not a general PDF reader.
 const text=await pdf.blob.text(),old=await legacy.blob.text();
 guard(text===old&&text.startsWith('%PDF-1.4\n')&&text.endsWith('%%EOF\n'),'PDF_HEADER');
 const match=/startxref\n(\d+)\n%%EOF\n$/.exec(text);
 guard(match&&text.slice(Number(match[1])).startsWith('xref\n0 4\n'),'PDF_XREF');
 const rows=text.slice(Number(match[1])).split('\n');
 for(let i=1;i<=3;i++){const offset=Number(rows[i+2].slice(0,10));guard(text.slice(offset).startsWith(i+' 0 obj\n'),'PDF_OBJECT_OFFSET');}
 guard(text.includes('/Type /Catalog /Pages 2 0 R')&&text.includes('/Kids [3 0 R] /Count 1'),'PDF_PAGE_TREE');
 return {imageDecoded:true,imagePixels:true,pdfStructure:true,legacyPdfEqual:true};
}
export async function inspectFailedTarget(){
 checkTarget(location.origin,location.pathname);
 const snap=await createBackup();
 return {local:snap.payload.local.entries.length,databases:snap.payload.databases.map(d=>({name:d.name,records:d.stores.reduce((n,s)=>n+s.records.length,0)}))};
}
