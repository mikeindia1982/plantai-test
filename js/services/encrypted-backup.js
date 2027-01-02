// R73b: explicit, encrypted, read-only snapshot of the existing RP-02 allowlist.
// The encrypted envelope authenticates its header and payload. No restore API.
import {createBackup,verifySnapshot} from './backup-service.js';
import {validateBackup} from './backup-validator.js';
import {LIMITS} from './backup-limits.js';
import {parsePlantSnapshot} from './plant-storage.js';

const encoder=new TextEncoder();
const MAGIC=encoder.encode('PLANTAI-BACKUP-1\n');
const SALT=16,IV=12,TAG=16,HEADER=MAGIC.length+SALT+IV;
export const MAX_ENCRYPTED_BYTES=LIMITS.archiveBytes+HEADER+TAG;
export const BACKUP_ITERATIONS=600000;
const PREFIX='request-draft-recovery-v1:production:';
const DB='abwasser-rechner-v011';
const check=(condition,code)=>{if(!condition)throw Error(code);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const field=(v,k)=>v?.[0]==='object'&&Array.isArray(v[1])?v[1].find(e=>Array.isArray(e)&&e[0]===k)?.[1]:undefined;
const scalar=v=>v?.[0]==='scalar'?v[1]:undefined;
const num=v=>v?.[0]==='number'?Number(v[1]):NaN;
const arr=v=>Array.isArray(v)?v:[];
export function validBackupPassword(password){
 return typeof password==='string'&&[...password].length>=12&&password.length<=1024;
}
async function keyFor(password,salt,usage){
 check(validBackupPassword(password),'PASSWORD_LENGTH');
 const secret=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:BACKUP_ITERATIONS},secret,{name:'AES-GCM',length:256},false,[usage]);
}
export async function sealSnapshot(text,password){
 check(typeof text==='string','ARCHIVE_SCHEMA');
 check(validBackupPassword(password),'PASSWORD_LENGTH');
 const bytes=encoder.encode(text);
 check(bytes.length>0&&bytes.length<=LIMITS.archiveBytes,'ARCHIVE_SIZE');
 const salt=crypto.getRandomValues(new Uint8Array(SALT)),iv=crypto.getRandomValues(new Uint8Array(IV));
 const header=new Uint8Array(HEADER);header.set(MAGIC);header.set(salt,MAGIC.length);header.set(iv,MAGIC.length+SALT);
 const key=await keyFor(password,salt,'encrypt');
 try{
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header,tagLength:128},key,bytes);
  return new Blob([header,encrypted],{type:'application/octet-stream'});
 }finally{bytes.fill(0);}
}
export async function openEncryptedSnapshot(file,password){
 check(file instanceof Blob,'INPUT_TYPE');
 check(file.size>HEADER+TAG&&file.size<=MAX_ENCRYPTED_BYTES,'ARCHIVE_SIZE');
 check(validBackupPassword(password),'PASSWORD_LENGTH');
 const bytes=new Uint8Array(await file.arrayBuffer());
 check(MAGIC.every((byte,i)=>bytes[i]===byte),'FORMAT_VERSION');
 const header=bytes.subarray(0,HEADER),salt=header.subarray(MAGIC.length,MAGIC.length+SALT),iv=header.subarray(MAGIC.length+SALT);
 const key=await keyFor(password,salt,'decrypt');
 let plain;
 try{plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:header,tagLength:128},key,bytes.subarray(HEADER)));}
 catch{throw Error('AUTHENTICATION_FAILED');}
 try{return new TextDecoder('utf-8',{fatal:true}).decode(plain);}finally{plain.fill(0);}
}
function parsePrimary(local){
 try{
  if(!local.has('abwasser-plants-v07'))return {status:'missing',rows:[]};
  return {status:'read',rows:parsePlantSnapshot(local.get('abwasser-plants-v07'))};
 }catch{return {status:'invalid',rows:[]};}
}
function recoverySummary(settings,primary){
 // Prefix count, syntactic/identity validation and parent references are separate.
 // Duplicate recovery/ordinary drafts are not counted as independent requests.
 const plants=new Map(primary.rows.map(p=>[p.id,p]));
 const result={keys:0,wellFormed:0,invalid:0,missingParent:0,alreadyInPrimary:0,baseConflicts:0};
 for(const row of arr(settings)){
  const id=scalar(row?.[0]),record=row?.[1];
  if(typeof id!=='string'||!id.startsWith(PREFIX))continue;
  result.keys++;
  const plantId=scalar(field(record,'plantId')),draft=field(record,'record'),requestId=scalar(field(draft,'id'));
  const base=scalar(field(record,'baseUpdatedAt'));
  let expected=null;
  try{if(typeof plantId==='string'&&plantId&&typeof requestId==='string'&&requestId)expected=PREFIX+encodeURIComponent(plantId)+':'+encodeURIComponent(requestId);}catch{}
  const valid=expected===id&&scalar(field(record,'id'))===id&&scalar(field(record,'schema'))==='plantai-request-draft-recovery-v1'&&scalar(field(record,'scope'))==='production'&&scalar(field(draft,'status'))==='draft'&&scalar(field(draft,'snapshot'))===null&&Number.isSafeInteger(num(field(record,'revision')))&&num(field(record,'revision'))>0&&(base===null||typeof base==='string');
  if(!valid){result.invalid++;continue;}
  result.wellFormed++;
  const parent=plants.get(plantId);
  if(!parent){result.missingParent++;continue;}
  const existing=arr(parent.productRequests).find(r=>r?.id===requestId);
  if(existing)result.alreadyInPrimary++;
  if((existing?existing.updatedAt??null:null)!==base)result.baseConflicts++;
 }
 return result;
}
async function checkArchive(text){
 let archive;
 try{archive=JSON.parse(text);}catch{throw Error('INVALID_JSON');}
 check(object(archive)&&object(archive.payload)&&object(archive.manifest)&&Array.isArray(archive.payload.local?.entries)&&Array.isArray(archive.payload.databases),'ARCHIVE_SCHEMA');
 check(await verifySnapshot(archive),'PAYLOAD_HASH');
 const p=archive.payload,m=archive.manifest;
 const local=new Map(p.local.entries),primary=parsePrimary(local);
 const core=p.databases.find(d=>d?.name===DB),stores=arr(core?.stores),settings=stores.find(s=>s?.name==='settings')?.records;
 const recovery=recoverySummary(settings,primary);
 const verdict=await validateBackup(text);
 const report={
  createdAt:typeof m.createdAt==='string'&&Number.isFinite(Date.parse(m.createdAt))?new Date(m.createdAt).toISOString():null,
  checksum:m.sha256,localKeys:p.local.entries.length,databases:p.databases.length,
  records:p.databases.reduce((n,d)=>n+arr(d?.stores).reduce((a,s)=>a+arr(s?.records).length,0),0),
  unknownLocal:arr(p.local.unknown).length,omittedLocal:arr(p.local.omitted).length,unknownDatabases:arr(p.unknownDatabases).length,absentDatabases:arr(p.absentDatabases).length,
  missingCore:!core,unexpectedStores:p.databases.reduce((n,d)=>n+arr(d?.unknown).length+arr(d?.missing).length,0),
  primaryStatus:primary.status,primaryCount:primary.status==='read'?primary.rows.length:null,
  indexedPlants:arr(stores.find(s=>s?.name==='plants')?.records).length,
  primaryRequests:primary.status==='read'?primary.rows.reduce((n,p)=>n+arr(p.productRequests).length,0):null,
  primaryDrafts:primary.status==='read'?primary.rows.reduce((n,p)=>n+arr(p.productRequests).filter(r=>r?.status==='draft').length,0):null,
  recovery,valid:verdict.valid,errors:verdict.errors,restoreReady:false
 };
 report.inventoryOpen=Boolean(report.unknownLocal||report.unknownDatabases||report.unexpectedStores||report.missingCore||report.primaryStatus!=='read');
 return {archive,report};
}
export async function inspectEncryptedBackup(file,password){
 const text=await openEncryptedSnapshot(file,password);
 return (await checkArchive(text)).report;
}
export async function createEncryptedBackup(password,{storage=globalThis.localStorage,idb=globalThis.indexedDB}={}){
 check(validBackupPassword(password),'PASSWORD_LENGTH');
 // Personal workspace only; the archive includes allowlisted inactive snapshots.
 const mode=storage.getItem('vta-workspace-mode-v01'),org=storage.getItem('vta-demo-organization-active-v01');
 check((mode===null||mode==='production')&&(org===null||org==='0'),'WORKSPACE_MODE');
 const archive=await createBackup({storage,idb});
 const local=new Map(archive.payload.local.entries);
 check((!local.has('vta-workspace-mode-v01')||local.get('vta-workspace-mode-v01')==='production')&&(!local.has('vta-demo-organization-active-v01')||local.get('vta-demo-organization-active-v01')==='0'),'WORKSPACE_MODE');
 const text=JSON.stringify(archive);
 // A domain validation failure must not discard an otherwise intact recovery
 // copy. The UI distinguishes the encrypted copy from a validated migration input.
 const {report}=await checkArchive(text);
 const file=await sealSnapshot(text,password);
 return {file,report};
}
