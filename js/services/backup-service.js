// RP-02: experimental read-only snapshot, not a restore or production backup.
const allowed=new Set(("abwasser-plants-v07 abwasser-plants-backup-v087 abwasser-products-v092 abwasser-employee-profile-v087 abwasser-active-plant-v07 abwasser-documents-v010 vta-visit-guide-v01 vta-visit-reports-v01 vta-sales-offers-v01 vta-sales-offers-backup-v01 abwasser-commercial-intelligence-v01 vta-sales-next-step-due-v01 abwasser-marketing-consent-registry-v1 vta-newsletter-consent-config-v1 vta-workspace-mode-v01 vta-production-workspace-snapshot-v01 vta-demo-workspace-snapshot-v01 vta-demo-workspace-version-v01 vta-demo-organization-active-v01 vta-demo-active-user-v01 vta-demo-organization-previous-context-v01 vta-demo-organization-state-v01 vta-demo-organization-version-v01 vta-demo-language-v01 vta-demo-management-filters-v01 abwasser-favorites-v07 abwasser-menu-v07 abwasser-recent-v082 abwasser-plant-page-v091a abwasser-global-page-v091b abwasser-sales-reminder-notice-v01 abwasser-customer-status-filter-v01 vta-field-sales-period-v01 abwasser-overview-map-mode-v01 abwasser-sales-territories-visible-v01 abwasser-plant-imagery-mode-v01 vta-google-maps-map-id-v01 abwasser-google-maps-map-id-v01 abwasser-tender-radar-filters-v01 abwasser-tender-radar-last-sync-at-v01 vta-cloud-task-filter-v01 vta-plant-cloud-migration-backup-v01 abwasser-reverse-geocode-v01 abwasser-operator-lookup-v01").split(" "));
const excluded=new Set(("vta-google-maps-api-key-v01 abwasser-google-maps-api-key-v01 vta-firebase-session-cache-v01 vta-firebase-last-email-v01 abwasser-tender-radar-import-lock-v01 vta-plant-cloud-migration-state-v01 vta-native-calendar-links-v1 vta-native-notification-ids-v1 vta-native-photo-archive-v1").split(" "));
const families=[/^vta-(frachtbilanz|biologie)-v1:(production|demo):.+$/,/^vta-product-dosing-profiles-(production|demo)-v1$/,/^vta-navigation-state-(production|demo)-v01$/];
export const schemas=Object.freeze({
'abwasser-rechner-v011':{version:4,stores:'documents files products plants customers projects relations auditLog settings tenderNotices tenderMatches tenderScanRuns tenderRawNotices tenderFeedback tenderNotifications knowledgeEntries knowledgeTags knowledgeEntryTags knowledgeLinks knowledgeSources knowledgeSuggestions'.split(' ')},
'abwasser-product-documents-v1':{version:1,stores:['files']}
});
export function classify(key){return excluded.has(key)?'excluded':allowed.has(key)||families.some(r=>r.test(key))?'included':'unknown'}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async value=>digest(new TextEncoder().encode(JSON.stringify(value)));
function readStorage(storage){
 const entries=[],unknown=[],omitted=[];
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);if(key===null)throw Error('Storage changed');
  const policy=classify(key);
  if(policy==='included'){const value=storage.getItem(key);if(value===null)throw Error('Storage changed');entries.push([key,value]);}
  else if(policy==='unknown')unknown.push(key);else omitted.push(key);
 }
 entries.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 return {entries,unknown:unknown.sort(),omitted:omitted.sort()};
}
// Explicit tagged encoding: unsupported clone types fail rather than lose bytes.
async function encode(value,seen=new WeakSet()){
 if(value===null||typeof value==='string'||typeof value==='boolean')return ['scalar',value];
 if(typeof value==='number')return ['number',Object.is(value,-0)?'-0':String(value)];
 if(typeof value==='undefined')return ['undefined'];
 if(typeof value==='bigint')return ['bigint',String(value)];
 if(typeof value!=='object')throw Error('Unsupported value');
 if(seen.has(value))throw Error('Repeated/cyclic object not supported');
 seen.add(value);
 if(value instanceof Date)return ['date',String(value.getTime())];
 if(value instanceof Blob||value instanceof ArrayBuffer){
  const bytes=new Uint8Array(value instanceof Blob?await value.arrayBuffer():value);
  let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return ['binary',{kind:value instanceof ArrayBuffer?'ArrayBuffer':typeof File!=='undefined'&&value instanceof File?'File':'Blob',type:value.type??'',name:value.name??null,lastModified:value.lastModified??null,size:bytes.length,sha256:await digest(bytes),base64:btoa(raw)}];
 }
 if(Array.isArray(value)){
  if(Object.keys(value).some(k=>!/^(0|[1-9]\d*)$/.test(k)||Number(k)>=value.length))throw Error('Unsupported array properties');
  return ['array',value.length,await Promise.all(Object.keys(value).map(async k=>[k,await encode(value[k],seen)]))];
 }
 if(Object.getPrototypeOf(value)!==Object.prototype)throw Error('Unsupported object type');
 return ['object',await Promise.all(Object.keys(value).sort().map(async k=>[k,await encode(value[k],seen)]))];
}
function openExisting(idb,name,version){
 return new Promise((resolve,reject)=>{
  const req=idb.open(name,version);
  req.onupgradeneeded=()=>{req.transaction.abort();reject(Error('Database changed or absent'));};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Database blocked'));
  req.onsuccess=()=>resolve(req.result);
 });
}
async function readDatabase(idb,info){
 const db=await openExisting(idb,info.name,info.version);
 try{
  const names=Array.from(db.objectStoreNames).sort();
  const expected=schemas[info.name];
  const unknown=names.filter(n=>!expected.stores.includes(n));
  const missing=expected.stores.filter(n=>!names.includes(n));
  const selected=names.filter(n=>expected.stores.includes(n));
  const stores=await new Promise((resolve,reject)=>{
   if(!selected.length){resolve([]);return;}
   const tx=db.transaction(selected,'readonly');
   const result=selected.map(name=>{
    const s=tx.objectStore(name);
    const row={name,keyPath:s.keyPath,autoIncrement:s.autoIncrement,indexes:Array.from(s.indexNames).map(n=>{const i=s.index(n);return {name:n,keyPath:i.keyPath,unique:i.unique,multiEntry:i.multiEntry}}),records:[]};
    const req=s.openCursor();
    req.onsuccess=()=>{const c=req.result;if(c){row.records.push([c.primaryKey,c.value]);c.continue();}};
    return row;
   });
   tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('Read aborted'));tx.onerror=()=>reject(tx.error||Error('Read failed'));
  });
  for(const s of stores)s.records=await Promise.all(s.records.map(async ([k,v])=>[await encode(k),await encode(v)]));
  return {name:info.name,version:db.version,unknown,missing,stores};
 }finally{db.close();}
}
export async function collectSnapshot({storage=globalThis.localStorage,idb=globalThis.indexedDB}={}){
 if(typeof idb?.databases!=='function')throw Error('Database enumeration unavailable; refusing to create databases');
 const listing=(await idb.databases()).map(x=>({name:x.name,version:x.version})).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 const databases=[];
 for(const info of listing)if(Object.hasOwn(schemas,info.name))databases.push(await readDatabase(idb,info));
 return {local:readStorage(storage),databases,unknownDatabases:listing.filter(x=>!Object.hasOwn(schemas,x.name)),absentDatabases:Object.keys(schemas).filter(n=>!listing.some(x=>x.name===n))};
}
export async function createBackup(options={}){
 const first=await collectSnapshot(options),second=await collectSnapshot(options);
 const sha256=await hash(first);
 if(sha256!==await hash(second))throw Error('Concurrent storage changes detected');
 const findings=[];
 if(first.local.unknown.length||first.unknownDatabases.length||first.databases.some(d=>d.unknown.length||d.missing.length||d.version!==schemas[d.name].version))findings.push('unknown-or-unexpected-schema');
 if(first.absentDatabases.length)findings.push('absent-database');
 return {manifest:{format:'plantai-readonly-snapshot-v1',createdAt:new Date().toISOString(),sha256,localKeys:first.local.entries.length,stores:first.databases.flatMap(d=>d.stores.map(s=>({database:d.name,store:s.name,count:s.records.length}))),findings,status:'experimental-unverified',consistency:'two-matching-reads-not-atomic',encrypted:false},payload:first};
}
export async function verifySnapshot(archive){return archive?.manifest?.format==='plantai-readonly-snapshot-v1'&&archive.manifest.sha256===await hash(archive.payload);}
