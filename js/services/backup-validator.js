// RP-02.c: bounded, read-only validation of the experimental JSON snapshot.
// No storage APIs, restore, migration, or authentication of the archive.
import {classify,schemas,verifySnapshot} from './backup-service.js';
import {LIMITS} from './backup-limits.js';
import {isReportPdfId,validArchiveMetadata,matchesArchive,archiveRefs} from '../visit-report-archive-core.js?v=0.12.1-r70-report-archive';
export {LIMITS} from './backup-limits.js';
const hex=/^[a-f0-9]{64}$/;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=v=>typeof v==='string';
const int=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const indexes={
 tenderNotices:{by_uniqueKey:['uniqueKey',true],by_source:['source',false],by_publishedAt:['publishedAt',false]},
 tenderMatches:{by_tenderNoticeId:['tenderNoticeId',true],by_relevanceLevel:['relevanceLevel',false],by_status:['status',false],by_isRead:['isRead',false]},
 tenderScanRuns:{by_startedAt:['startedAt',false],by_status:['status',false]},
 tenderFeedback:{by_tenderMatchId:['tenderMatchId',false],by_changedAt:['changedAt',false]}
};
const main='abwasser-rechner-v011',legacy='abwasser-product-documents-v1';
const field=(v,k)=>v?.[0]==='object'?v[1].find(e=>e[0]===k)?.[1]:undefined;
const scalar=v=>v?.[0]==='scalar'?v[1]:undefined;
const requireThat=(condition,code)=>{if(!condition)throw Error(code)};
const unique=(items,code)=>requireThat(new Set(items).size===items.length,code);
const stringList=(v)=>Array.isArray(v)&&v.every(str);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const canonicalNumber=s=>str(s)&&(s==='-0'||String(Number(s))===s);
const safeName=s=>str(s)&&s.length>0&&s.length<=512&&!/[\u0000-\u001f]/.test(s);
export async function validateBackup(input){
 const errors=[],warnings=[];
 const result=()=>({valid:errors.length===0,restoreReady:false,errors,warnings});
 try{
  requireThat(typeof input==='string'||input instanceof Blob,'INPUT_TYPE');
  requireThat((typeof input==='string'?input.length:input.size)<=LIMITS.archiveBytes,'ARCHIVE_SIZE');
  const text=typeof input==='string'?input:await input.text();
  requireThat(new TextEncoder().encode(text).length<=LIMITS.archiveBytes,'ARCHIVE_SIZE');
  // JSON.parse alone silently accepts duplicate property names. Require the exact
  // canonical JSON serialization emitted by the prototype, rejecting duplicates,
  // alternative spellings and ambiguous whitespace before trusting the object.
  let a;try{a=JSON.parse(text)}catch{throw Error('INVALID_JSON')}
  let canonical;try{canonical=JSON.stringify(a)}catch{throw Error('JSON_DEPTH')}
  requireThat(canonical===text,'NONCANONICAL_JSON');
  requireThat(exact(a,['manifest','payload']),'ARCHIVE_SCHEMA');
  const m=a.manifest,p=a.payload;
  requireThat(exact(m,['format','createdAt','sha256','localKeys','stores','findings','status','consistency','encrypted']),'MANIFEST_SCHEMA');
  requireThat(m.format==='plantai-readonly-snapshot-v1','FORMAT_VERSION');
  requireThat(str(m.createdAt)&&Number.isFinite(Date.parse(m.createdAt))&&new Date(m.createdAt).toISOString()===m.createdAt,'MANIFEST_DATE');
  requireThat(hex.test(m.sha256)&&str(m.sha256)&&int(m.localKeys)&&Array.isArray(m.stores)&&stringList(m.findings),'MANIFEST_SCHEMA');
  requireThat(m.status==='experimental-unverified'&&m.consistency==='two-matching-reads-not-atomic'&&m.encrypted===false,'MANIFEST_POLICY');
  requireThat(exact(p,['local','databases','unknownDatabases','absentDatabases']),'PAYLOAD_SCHEMA');
  requireThat(exact(p.local,['entries','unknown','omitted'])&&Array.isArray(p.local.entries)&&stringList(p.local.unknown)&&stringList(p.local.omitted),'LOCAL_SCHEMA');
  requireThat(Array.isArray(p.databases)&&Array.isArray(p.unknownDatabases)&&stringList(p.absentDatabases),'DATABASE_SCHEMA');
  requireThat(await verifySnapshot(a),'PAYLOAD_HASH');
  const local=new Map();
  for(const entry of p.local.entries){
   requireThat(Array.isArray(entry)&&entry.length===2&&safeName(entry[0])&&str(entry[1]),'LOCAL_ENTRY');
   const [k,v]=entry;requireThat(classify(k)==='included','LOCAL_POLICY');requireThat(!local.has(k),'DUPLICATE_LOCAL_KEY');local.set(k,v);
  }
  unique([...local.keys(),...p.local.unknown,...p.local.omitted],'DUPLICATE_LOCAL_KEY');
  requireThat(p.local.unknown.every(k=>safeName(k)&&classify(k)==='unknown')&&p.local.omitted.every(k=>safeName(k)&&classify(k)==='excluded'),'LOCAL_POLICY');
  requireThat(m.localKeys===local.size,'MANIFEST_COUNT');
  const dbNames=[],counts=[],byStore=new Map();let totalRecords=0,nodes=0,binaryTotal=0;
  async function tagged(v,depth=0){
   requireThat(++nodes<=LIMITS.nodes&&depth<=LIMITS.depth,'VALUE_LIMIT');
   requireThat(Array.isArray(v)&&str(v[0]),'VALUE_SCHEMA');
   const [tag,x,y]=v;
   if(tag==='scalar'){requireThat(v.length===2&&(x===null||str(x)||typeof x==='boolean'),'VALUE_SCHEMA');return;}
   if(tag==='undefined'){requireThat(v.length===1,'VALUE_SCHEMA');return;}
   if(tag==='number'||tag==='date'){requireThat(v.length===2&&canonicalNumber(x)&&(tag==='number'||x==='NaN'||(Number.isInteger(Number(x))&&Math.abs(Number(x))<=8640000000000000&&x!=='-0')),'VALUE_SCHEMA');return;}
   if(tag==='bigint'){requireThat(v.length===2&&str(x)&&/^(0|-?[1-9]\d*)$/.test(x),'VALUE_SCHEMA');return;}
   if(tag==='binary'){
    requireThat(v.length===2&&exact(x,['kind','type','name','lastModified','size','sha256','base64']),'BINARY_SCHEMA');
    requireThat(['Blob','File','ArrayBuffer'].includes(x.kind)&&str(x.type)&&int(x.size)&&str(x.sha256)&&hex.test(x.sha256)&&str(x.base64),'BINARY_SCHEMA');
    requireThat(x.kind==='File'?str(x.name)&&Number.isSafeInteger(x.lastModified):x.name===null&&x.lastModified===null,'BINARY_METADATA');
    requireThat(x.kind!=='ArrayBuffer'||x.type==='','BINARY_METADATA');
    binaryTotal+=x.size;requireThat(x.size<=LIMITS.binaryBytes&&binaryTotal<=LIMITS.totalBinaryBytes,'BINARY_SIZE');
    requireThat(x.base64.length===4*Math.ceil(x.size/3)&&/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(x.base64),'BINARY_BASE64');
    const raw=atob(x.base64);requireThat(raw.length===x.size&&btoa(raw)===x.base64,'BINARY_SIZE');
    requireThat(await digest(Uint8Array.from(raw,c=>c.charCodeAt(0)))===x.sha256,'BINARY_HASH');return;
   }
   requireThat(tag==='object'||tag==='array','VALUE_TAG');
   const entries=tag==='object'?x:y;
   requireThat(v.length===(tag==='object'?2:3)&&Array.isArray(entries),'VALUE_SCHEMA');
   if(tag==='array')requireThat(int(x)&&x<=LIMITS.arrayLength,'ARRAY_LIMIT');
   const seen=new Set();
   for(const e of entries){
    requireThat(Array.isArray(e)&&e.length===2&&str(e[0]),'VALUE_SCHEMA');
    const k=e[0];requireThat(!seen.has(k),'DUPLICATE_PROPERTY');seen.add(k);
    if(tag==='array')requireThat(/^(0|[1-9]\d*)$/.test(k)&&Number(k)<x,'ARRAY_INDEX');
    else requireThat(!['__proto__','constructor','prototype'].includes(k),'UNSAFE_PROPERTY');
    await tagged(e[1],depth+1);
   }
  }
  // Restrict primary keys to nonempty strings, matching the current application IDs.
  // Non-string historical keys require explicit compatibility work, not silent coercion.
  for(const db of p.databases){
   requireThat(exact(db,['name','version','unknown','missing','stores'])&&Object.hasOwn(schemas,db.name)&&Array.isArray(db.stores)&&stringList(db.unknown)&&stringList(db.missing),'DATABASE_SCHEMA');
   requireThat(db.version===schemas[db.name].version,'DATABASE_VERSION');
   dbNames.push(db.name);unique(dbNames,'DUPLICATE_DATABASE');
   requireThat(db.unknown.length===0&&db.missing.length===0,'INCOMPLETE_DATABASE');
   const names=db.stores.map(s=>s?.name);unique(names,'DUPLICATE_STORE');
   requireThat(same([...names].sort(),[...schemas[db.name].stores].sort()),'STORE_SET');
   for(const s of db.stores){
    requireThat(exact(s,['name','keyPath','autoIncrement','indexes','records'])&&Array.isArray(s.indexes)&&Array.isArray(s.records),'STORE_SCHEMA');
    requireThat(s.keyPath===(db.name===main?'id':null)&&s.autoIncrement===false,'STORE_KEY_SCHEMA');
    const expected=db.name===main?(indexes[s.name]||{}):{};
    requireThat(same(s.indexes.map(i=>i?.name).sort(),Object.keys(expected).sort()),'INDEX_SET');
    for(const i of s.indexes)requireThat(exact(i,['name','keyPath','unique','multiEntry'])&&i.keyPath===expected[i.name][0]&&i.unique===expected[i.name][1]&&i.multiEntry===false,'INDEX_SCHEMA');
    totalRecords+=s.records.length;requireThat(totalRecords<=LIMITS.records,'RECORD_LIMIT');
    const records=new Map();const uniqueIndexes=new Map(s.indexes.filter(i=>i.unique).map(i=>[i.keyPath,new Set()]));
    for(const row of s.records){
     requireThat(Array.isArray(row)&&row.length===2,'RECORD_SCHEMA');
     await tagged(row[0]);await tagged(row[1]);
     const id=scalar(row[0]);requireThat(str(id)&&id.length>0,'PRIMARY_KEY');
     requireThat(!records.has(id),'DUPLICATE_PRIMARY_KEY');records.set(id,row[1]);
     if(db.name===main)requireThat(scalar(field(row[1],'id'))===id,'KEY_PATH_MISMATCH');
     for(const [key,seen] of uniqueIndexes){
      const val=field(row[1],key);
      if(val!==undefined&&val[0]!=='undefined'){
       const v=scalar(val);requireThat(str(v),'UNSUPPORTED_INDEX_KEY');requireThat(!seen.has(v),'DUPLICATE_UNIQUE_INDEX');seen.add(v);
      }
     }
    }
    byStore.set(db.name+'/'+s.name,records);
    counts.push({database:db.name,store:s.name,count:s.records.length});
   }
  }
  unique([...dbNames,...p.absentDatabases],'DUPLICATE_DATABASE');
  requireThat(same([...dbNames,...p.absentDatabases].sort(),Object.keys(schemas).sort()),'DATABASE_INVENTORY');
  for(const db of p.unknownDatabases)requireThat(exact(db,['name','version'])&&safeName(db.name)&&!Object.hasOwn(schemas,db.name)&&int(db.version)&&db.version>0,'UNKNOWN_DATABASE_SCHEMA');
  unique(p.unknownDatabases.map(d=>d.name),'DUPLICATE_DATABASE');
  requireThat(m.stores.every(s=>exact(s,['database','store','count'])&&str(s.database)&&str(s.store)&&int(s.count))&&same(m.stores,counts),'MANIFEST_COUNT');
  const findings=[];if(p.local.unknown.length||p.unknownDatabases.length)findings.push('unknown-or-unexpected-schema');if(p.absentDatabases.length)findings.push('absent-database');
  requireThat(same(m.findings,findings),'MANIFEST_FINDINGS');
  if(findings.length)warnings.push('INCOMPLETE_INVENTORY');
  // Validate selected well-defined relations. Do not normalize or repair anything.
  const readArray=k=>{
   if(!local.has(k))return [];
   let v;try{v=JSON.parse(local.get(k))}catch{throw Error('LOCAL_JSON')}
   requireThat(Array.isArray(v)&&v.every(r=>object(r)&&str(r.id)&&r.id.length>0),'LOCAL_ENTITY_SCHEMA');
   unique(v.map(r=>r.id),'DUPLICATE_ENTITY_ID');return v;
  };
  const plants=readArray('abwasser-plants-v07'),products=readArray('abwasser-products-v092');
  const productIds=new Set(products.map(r=>r.id));
  const mode=local.get('vta-workspace-mode-v01');
  requireThat(mode===undefined||['production','demo'].includes(mode),'WORKSPACE_MODE');
  const get=n=>byStore.get(main+'/'+n)||new Map();
  // R44 namespaced rows. Only an active marker for the archived mode is
  // authoritative. Staged and isolated test rows never satisfy live references.
  const scopes=new Set(['production','demo','storage-test','storage-recovery-test']),markers=new Map(),rowsByScope=new Map();
  const markerPrefix='plantai:plant-workspace:v1:',rowPrefix='plantai:plant:v1:';
  const num=v=>v?.[0]==='number'?Number(v[1]):NaN;
  for(const [id,r] of get('settings')){
   if(!id.startsWith(markerPrefix))continue;
   const scope=scalar(field(r,'workspace')),state=scalar(field(r,'state')),sourceDigest=scalar(field(r,'sourceDigest'));
   const originalCount=num(field(r,'originalCount')),nextOrdinal=num(field(r,'nextOrdinal'));
   requireThat(scopes.has(scope)&&id===markerPrefix+scope&&scalar(field(r,'schema'))==='plantai-plant-workspace-v1'&&['staged','active'].includes(state)&&str(sourceDigest)&&hex.test(sourceDigest)&&int(originalCount)&&int(nextOrdinal)&&nextOrdinal>=originalCount,'PLANT_WORKSPACE_MARKER');
   markers.set(scope,{state,originalCount,nextOrdinal});rowsByScope.set(scope,[]);
  }
  for(const [id,r] of get('plants')){
   if(!id.startsWith(rowPrefix))continue;
   const scope=scalar(field(r,'workspace')),plantId=scalar(field(r,'plantId')),plant=field(r,'plant'),revision=num(field(r,'revision')),ordinal=num(field(r,'ordinal'));
   requireThat(scopes.has(scope)&&str(plantId)&&plantId.trim()&&plantId.length<=2048&&scalar(field(plant,'id'))===plantId&&id===rowPrefix+scope+':'+encodeURIComponent(plantId)&&scalar(field(r,'schema'))==='plantai-plant-record-v1'&&int(revision)&&revision>=1&&int(ordinal)&&markers.has(scope),'PLANT_WORKSPACE_RECORD');
   requireThat(ordinal<markers.get(scope).nextOrdinal,'PLANT_WORKSPACE_RECORD');
   rowsByScope.get(scope).push({plantId,ordinal,revision});
  }
  for(const [scope,marker] of markers){
   const rows=rowsByScope.get(scope);
   unique(rows.map(r=>r.ordinal),'PLANT_WORKSPACE_ORDINAL');
   unique(rows.map(r=>r.plantId),'DUPLICATE_ENTITY_ID');
   if(marker.state==='staged')requireThat(rows.length===marker.originalCount&&rows.every(r=>r.revision===1&&r.ordinal<marker.originalCount),'PLANT_WORKSPACE_COUNT');
  }
  const activeScope=mode||'production',indexedAuthority=markers.get(activeScope)?.state==='active';
  const plantIds=new Set(indexedAuthority?rowsByScope.get(activeScope).map(r=>r.plantId):plants.map(r=>r.id));
  const active=local.get('abwasser-active-plant-v07');requireThat(!active||plantIds.has(active),'ACTIVE_PLANT_REFERENCE');
  const files=get('files'),oldFiles=byStore.get(legacy+'/files')||new Map();
  const blob=v=>v?.[0]==='binary'?v:field(v,'blob');
  for(const [id,r] of get('documents')){
   requireThat(!isReportPdfId(id),'VISIT_REPORT_PDF_NAMESPACE');
   requireThat(blob(files.get(id))?.[0]==='binary'||blob(oldFiles.get(id))?.[0]==='binary','MISSING_DOCUMENT_BINARY');
   const plant=scalar(field(r,'plantId'));requireThat(!plant||plantIds.has(plant)||!indexedAuthority&&get('plants').has(plant),'DOCUMENT_PLANT_REFERENCE');
   const ps=field(r,'productIds');
   if(ps!==undefined){requireThat(ps[0]==='array'&&ps[1]===ps[2].length,'DOCUMENT_PRODUCT_SCHEMA');for(const [,v] of ps[2]){const k=scalar(v);requireThat(str(k)&&(productIds.has(k)||get('products').has(k)),'DOCUMENT_PRODUCT_REFERENCE');}}
  }
  const reportPdfs=new Map();
  for(const [id,r] of files){
   requireThat(blob(r)?.[0]==='binary','MISSING_FILE_BINARY');
   if(isReportPdfId(id)){
    const row={id,...Object.fromEntries(['schema','scope','plantId','visitId','reportId','fileName','sha256','archivedAt','mimeType'].map(key=>[key,scalar(field(r,key))])),revision:num(field(r,'revision')),size:num(field(r,'size'))};
    const binary=blob(r)[1];
    requireThat(validArchiveMetadata(row)&&binary.kind==='Blob'&&binary.type==='application/pdf'&&binary.size===row.size&&binary.sha256===row.sha256,'VISIT_REPORT_PDF_METADATA');
    reportPdfs.set(id,row);
   }else if(!get('documents').has(id))warnings.push('ORPHAN_DOCUMENT_FILE');
  }
  // Archived PDFs have explicit references inside report records, not in the
  // ordinary document center. Check active and inactive snapshot scopes
  // separately; detached files (e.g. demo reset) remain hidden and are reported.
  const parseMap=raw=>{try{const value=JSON.parse(raw);return object(value)?value:null;}catch{return null;}};
  const inactiveScope=activeScope==='demo'?'production':'demo';
  const inactiveSnapshot=parseMap(local.get('vta-'+inactiveScope+'-workspace-snapshot-v01'));
  const scopedReports=[[activeScope,parseMap(local.get('vta-visit-reports-v01'))],[inactiveScope,inactiveSnapshot?.schema==='vta-workspace-snapshot-v01'?parseMap(inactiveSnapshot.values?.['vta-visit-reports-v01']):null]];
  const linked=new Set();
  for(const [scope,map] of scopedReports){
   for(const [key,report] of Object.entries(map||{})){
    if(report?.pdfArchives===undefined)continue;
    const refs=archiveRefs(report);
    requireThat(!refs.error&&str(report.plantId)&&str(report.visitId)&&key===report.plantId+':'+report.visitId,'VISIT_REPORT_PDF_REFERENCE');
    for(const ref of refs.refs){
     requireThat(!linked.has(ref.id)&&matchesArchive(reportPdfs.get(ref.id),report,ref,scope),'VISIT_REPORT_PDF_REFERENCE');
     linked.add(ref.id);
    }
   }
  }
  for(const id of reportPdfs.keys())if(!linked.has(id))warnings.push('ORPHAN_VISIT_REPORT_PDF');
  for(const [,r] of oldFiles)requireThat(blob(r)?.[0]==='binary','MISSING_FILE_BINARY');
  for(const [from,key,to] of [['knowledgeEntryTags','knowledgeEntryId','knowledgeEntries'],['knowledgeEntryTags','tagId','knowledgeTags'],['knowledgeLinks','knowledgeEntryId','knowledgeEntries'],['knowledgeSources','knowledgeEntryId','knowledgeEntries'],['tenderMatches','tenderNoticeId','tenderNotices'],['tenderFeedback','tenderMatchId','tenderMatches']]){
   for(const [,r] of get(from)){const id=scalar(field(r,key));requireThat(str(id)&&get(to).has(id),'BROKEN_RELATION');}
  }
  // Until nested workspace/session/settings policies and all domain relations
  // are audited, no successful validation authorizes a restore.
  warnings.push('EXPERIMENTAL_FORMAT','UNENCRYPTED','NOT_ATOMIC','DOMAIN_AND_SECRET_POLICY_INCOMPLETE','RESTORE_NOT_AUTHORIZED');
 }catch(e){errors.push(typeof e?.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'VALIDATION_FAILED');}
 return result();
}
