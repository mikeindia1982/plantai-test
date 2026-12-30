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
let used=false,busy=false;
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
    for(const s of schema.stores){const store=tx.objectStore(s.name);for(const [key,val] of s.records){const v=decode(val);if(s.keyPath===null)store.add(v,decode(key));else store.add(v);if(fault==='file'&&schema.name==='abwasser-rechner-v011'&&s.name==='files'){injectAbort();return;}}}
    if(fault==='idb')injectAbort();
   }catch(e){synchronousError=e;try{tx.abort();}catch{reject(e);}}
  });
 }finally{db.close();}
}

async function verifySyntheticPayload(p){
 const local=[['abwasser-active-plant-v07','p1'],['abwasser-plants-v07','[{"id":"p1"}]'],['abwasser-products-v092','[{"id":"pr1"}]'],['vta-demo-workspace-snapshot-v01','{"abwasser-plants-v07":"[]"}'],['vta-production-workspace-snapshot-v01','{"abwasser-plants-v07":"[]"}'],['vta-workspace-mode-v01','demo']];
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 guard(same(p.local.entries,local),'NOT_SYNTHETIC_FIXTURE');
 let pdf='%PDF-1.4\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> /Contents 4 0 R >>','<< /Length 26 >>\nstream\n0 0 0 rg\n20 20 60 60 re f\nendstream'];
 const offsets=[];for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=pdf.length;pdf+='xref\n0 5\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
 const ctx=canvas.getContext('2d');ctx.fillStyle='rgb(32,96,160)';ctx.fillRect(0,0,1,1);
 const png=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG_ENCODE')),'image/png'));
 const bin=async(blob)=>{const bytes=new Uint8Array(await blob.arrayBuffer());return ['binary',{kind:'Blob',type:blob.type,name:null,lastModified:null,size:bytes.length,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join(''),base64:btoa(String.fromCharCode(...bytes))}]};
 const pdfTag=await bin(new Blob([pdf],{type:'application/pdf'})),pngTag=await bin(png);
 const encode=v=>v===undefined?['undefined']:typeof v==='number'?['number',Object.is(v,-0)?'-0':String(v)]:typeof v==='bigint'?['bigint',String(v)]:v instanceof Date?['date',String(v.getTime())]:Array.isArray(v)?['array',v.length,Object.keys(v).map(k=>[k,encode(v[k])])]:v!==null&&typeof v==='object'?['object',Object.keys(v).sort().map(k=>[k,encode(v[k])])]:['scalar',v];
 const row=(id,v)=>[encode(id),encode(v)];
 const file=(id,blob)=>[encode(id),['object',[['blob',blob],['id',encode(id)],['mimeType',encode(blob[1].type)],['size',encode(blob[1].size)]]]];
 const main={
 plants:[row('p1',{id:'p1',name:'Synthetic plant',createdAt:new Date('2026-01-01T00:00:00Z'),sample:[1,,undefined,-0],counter:42n})],
 products:[row('pr1',{id:'pr1'})],
 documents:[row('d1',{id:'d1',plantId:'p1',productIds:['pr1'],fileName:'synthetic.pdf'}),row('d2',{id:'d2',plantId:'p1',fileName:'synthetic.png'})],
 files:[file('d1',pdfTag),file('d2',pngTag)],
 knowledgeEntries:[row('k1',{id:'k1'})],knowledgeTags:[row('tag1',{id:'tag1'})],
 knowledgeEntryTags:[row('kt1',{id:'kt1',knowledgeEntryId:'k1',tagId:'tag1'})],
 knowledgeLinks:[row('kl1',{id:'kl1',knowledgeEntryId:'k1',entityId:'p1'})],
 knowledgeSources:[row('ks1',{id:'ks1',knowledgeEntryId:'k1'})],
 tenderNotices:[row('n1',{id:'n1',uniqueKey:'synthetic-notice',source:'fixture'})],
 tenderMatches:[row('m1',{id:'m1',tenderNoticeId:'n1',status:'new'})],
 tenderFeedback:[row('f1',{id:'f1',tenderMatchId:'m1'})]
 };
 const legacy=[encode('legacy-pr1'),['object',[['blob',pdfTag],['fileName',encode('legacy.pdf')],['size',encode(pdfTag[1].size)]]]];
 for(const db of p.databases)for(const store of db.stores){
  const expected=db.name==='abwasser-product-documents-v1'?[legacy]:(Object.hasOwn(main,store.name)?main[store.name]:[]);
  guard(same(store.records,expected),'NOT_SYNTHETIC_FIXTURE');
 }
}
// Fixed independently reconstructed synthetic content; caller equality is not authorization.
export async function restoreSynthetic(text,expected,fault=''){
 checkTarget(location.origin,location.pathname);
 guard(!used&&!busy,'ALREADY_USED');
 busy=true;
 try{
 await emptyTarget();
 guard(typeof text==='string'&&text===expected,'NOT_SYNTHETIC_FIXTURE');
 const verdict=await validateBackup(text);
 guard(verdict.valid&&verdict.restoreReady===false,'INVALID_ARCHIVE');
 const p=JSON.parse(text).payload;
 guard(p.local.unknown.length===0&&p.local.omitted.length===0&&p.unknownDatabases.length===0&&p.absentDatabases.length===0&&verdict.warnings.every(w=>['EXPERIMENTAL_FORMAT','UNENCRYPTED','NOT_ATOMIC','DOMAIN_AND_SECRET_POLICY_INCOMPLETE','RESTORE_NOT_AUTHORIZED'].includes(w)),'INCOMPLETE_FIXTURE');
 await verifySyntheticPayload(p);
 // Recheck after asynchronous validation; never clear or overwrite anything.
 await emptyTarget();used=true;
 for(const [k,v] of p.local.entries){guard(localStorage.getItem(k)===null,'NONEMPTY_TARGET');if(fault==='quota')throw new DOMException('Synthetic quota failure','QuotaExceededError');localStorage.setItem(k,v);if(fault==='local')throw Error('LOCAL_ABORT');}
 for(const db of p.databases)await writeDatabase(db,fault);
 const restored=await createBackup();
 guard(JSON.stringify(restored.payload)===JSON.stringify(p),'ROUNDTRIP_MISMATCH');
 return {ok:true,sha256:restored.manifest.sha256};
 }finally{busy=false;}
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
 guard(match&&text.slice(Number(match[1])).startsWith('xref\n0 5\n'),'PDF_XREF');
 const rows=text.slice(Number(match[1])).split('\n');
 for(let i=1;i<=4;i++){const offset=Number(rows[i+2].slice(0,10));guard(text.slice(offset).startsWith(i+' 0 obj\n'),'PDF_OBJECT_OFFSET');}
 guard(text.includes('/Type /Catalog /Pages 2 0 R')&&text.includes('/Kids [3 0 R] /Count 1'),'PDF_PAGE_TREE');
 return {imageDecoded:true,imagePixels:true,pdfStructure:true,legacyPdfEqual:true,pdfBase64:btoa(text),legacyBase64:btoa(old)};
}
export async function inspectFailedTarget(){
 checkTarget(location.origin,location.pathname);
 const snap=await createBackup();
 return {local:snap.payload.local.entries.length,databases:snap.payload.databases.map(d=>({name:d.name,records:d.stores.reduce((n,s)=>n+s.records.length,0)}))};
}
