import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackup,schemas} from '../js/services/backup-service.js';
import {validateBackup,LIMITS} from '../js/services/backup-validator.js';
const make=async()=>{
 const entries=[['abwasser-plants-v07','[{"id":"p1"}]'],['abwasser-active-plant-v07','p1']];
 return createBackup({storage:{length:entries.length,key:i=>entries[i][0],getItem:k=>entries.find(e=>e[0]===k)[1]},idb:{databases:async()=>[]}});
};
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,'0')).join('');
const rehash=async a=>{a.manifest.sha256=await digest(a.payload);return JSON.stringify(a)};
const check=async (a,code)=>{const r=await validateBackup(await rehash(a));assert.equal(r.valid,false);assert.equal(r.restoreReady,false);assert.ok(r.errors.includes(code),JSON.stringify(r));};
const scalar=v=>['scalar',v];
const row=(id,fields={})=>[scalar(id),['object',Object.entries({id:scalar(id),...fields}).map(([k,v])=>[k,v])]];
async function withDb(){
 const a=await make(),name='abwasser-rechner-v011';
 const idx={tenderNotices:[['by_uniqueKey','uniqueKey',true],['by_source','source',false],['by_publishedAt','publishedAt',false]],tenderMatches:[['by_tenderNoticeId','tenderNoticeId',true],['by_relevanceLevel','relevanceLevel',false],['by_status','status',false],['by_isRead','isRead',false]],tenderScanRuns:[['by_startedAt','startedAt',false],['by_status','status',false]],tenderFeedback:[['by_tenderMatchId','tenderMatchId',false],['by_changedAt','changedAt',false]]};
 const stores=schemas[name].stores.map(name=>({name,keyPath:'id',autoIncrement:false,indexes:(idx[name]||[]).map(([name,keyPath,unique])=>({name,keyPath,unique,multiEntry:false})),records:[]}));
 a.payload.databases=[{name,version:4,unknown:[],missing:[],stores}];
 a.payload.absentDatabases=['abwasser-product-documents-v1'];
 const sync=()=>{a.manifest.stores=stores.map(s=>({database:name,store:s.name,count:s.records.length}));};
 sync();return {a,store:n=>stores.find(s=>s.name===n),sync};
}
test('validator accepts canonical experimental snapshot without authorizing restore',async()=>{
 const a=await make(),text=JSON.stringify(a),r=await validateBackup(text);
 assert.equal(r.valid,true);assert.equal(r.restoreReady,false);assert.ok(r.warnings.includes('INCOMPLETE_INVENTORY'));assert.equal(JSON.stringify(a),text);
});
test('rejects malformed, ambiguous and oversized input',async()=>{
 for(const [text,code] of [['{','INVALID_JSON'],['{"x":1,"x":2}','NONCANONICAL_JSON'],[' '+JSON.stringify(await make()),'NONCANONICAL_JSON'],['x'.repeat(LIMITS.archiveBytes+1),'ARCHIVE_SIZE']]){
  assert.ok((await validateBackup(text)).errors.includes(code));
 }
});
test('rejects version, manifest count and payload tampering',async()=>{
 let a=await make();a.manifest.format='future';await check(a,'FORMAT_VERSION');
 a=await make();a.manifest.localKeys++;await check(a,'MANIFEST_COUNT');
 a=await make();a.payload.local.entries[0][1]='tamper';assert.ok((await validateBackup(JSON.stringify(a))).errors.includes('PAYLOAD_HASH'));
});
test('rejects duplicate keys, excluded secrets, invalid active plant and duplicate plant IDs',async()=>{
 let a=await make();a.payload.local.entries.push(a.payload.local.entries[0]);await check(a,'DUPLICATE_LOCAL_KEY');
 a=await make();a.payload.local.entries.push(['vta-google-maps-api-key-v01','synthetic']);await check(a,'LOCAL_POLICY');
 a=await make();a.payload.local.entries.find(e=>e[0]==='abwasser-active-plant-v07')[1]='missing';await check(a,'ACTIVE_PLANT_REFERENCE');
 a=await make();a.payload.local.entries.find(e=>e[0]==='abwasser-plants-v07')[1]='[{"id":"p1"},{"id":"p1"}]';await check(a,'DUPLICATE_ENTITY_ID');
});
test('checks current database schema, duplicate record keys, and missing relations',async()=>{
 let f=await withDb();assert.equal((await validateBackup(await rehash(f.a))).valid,true);
 f.a.payload.databases[0].version=5;await check(f.a,'DATABASE_VERSION');
 f=await withDb();f.store('plants').records.push(row('p1'),row('p1'));f.sync();await check(f.a,'DUPLICATE_PRIMARY_KEY');
 f=await withDb();f.store('knowledgeEntryTags').records.push(row('j1',{knowledgeEntryId:scalar('missing'),tagId:scalar('missing')}));f.sync();await check(f.a,'BROKEN_RELATION');
 f=await withDb();f.store('documents').records.push(row('d1'));f.sync();await check(f.a,'MISSING_DOCUMENT_BINARY');
});
test('validates binary bytes independently of outer payload hash',async()=>{
 const f=await withDb(),raw=new Uint8Array([0,255,42]),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 const binary={kind:'Blob',type:'application/pdf',name:null,lastModified:null,size:3,sha256,base64:'AP8q'};
 f.store('documents').records.push(row('d1',{plantId:scalar('p1')}));
 f.store('files').records.push(row('d1',{blob:['binary',binary]}));f.sync();
 assert.equal((await validateBackup(await rehash(f.a))).valid,true);
 binary.base64='AAAA';await check(f.a,'BINARY_HASH');
 binary.base64='AP8q';binary.size=LIMITS.binaryBytes+1;await check(f.a,'BINARY_SIZE');
});

test('R44 active workspace is authoritative; staged or synthetic IDs never satisfy live references',async()=>{
 const number=v=>['number',String(v)];
 const marker=(scope,state,count)=>row('plantai:plant-workspace:v1:'+scope,{schema:scalar('plantai-plant-workspace-v1'),workspace:scalar(scope),state:scalar(state),sourceDigest:scalar('a'.repeat(64)),originalCount:number(count),nextOrdinal:number(count)});
 const plantRow=(scope,id,ordinal=0)=>row('plantai:plant:v1:'+scope+':'+encodeURIComponent(id),{schema:scalar('plantai-plant-record-v1'),workspace:scalar(scope),plantId:scalar(id),revision:number(1),ordinal:number(ordinal),plant:['object',[['id',scalar(id)]]]});
 const f=await withDb();
 f.store('settings').records.push(marker('production','active',1),marker('demo','staged',1),marker('storage-test','active',1));
 f.store('plants').records.push(plantRow('production','new'),plantRow('demo','demo1'),plantRow('storage-test','test1'));
 const active=f.a.payload.local.entries.find(e=>e[0]==='abwasser-active-plant-v07');
 active[1]='new';f.sync();
 const accepted=await validateBackup(await rehash(f.a));assert.equal(accepted.valid,true);assert.equal(accepted.restoreReady,false);
 for(const id of ['p1','demo1','test1']){active[1]=id;await check(f.a,'ACTIVE_PLANT_REFERENCE');}
 active[1]='new';f.store('settings').records.shift();f.sync();await check(f.a,'PLANT_WORKSPACE_RECORD');
});

test('R70 backup recognizes linked report PDFs in the inactive workspace, reports detached rows and rejects wrong scope or missing binary',async()=>{
 const f=await withDb(),raw=new TextEncoder().encode('%PDF-1.4\n%%EOF\n'),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 const ref={id:'plantai:visit-report-pdf:v1:12345678-1234-4234-8234-123456789abc',revision:1,fileName:'Bericht.pdf',size:raw.length,sha256,archivedAt:'2027-01-01T10:00:00.000Z'};
 const report={id:'report-V',plantId:'demo-plant',visitId:'V',revision:2,pdfArchives:[ref]};
 const snapshot={schema:'vta-workspace-snapshot-v01',values:{'vta-visit-reports-v01':JSON.stringify({'demo-plant:V':report})}};
 const binary={kind:'Blob',type:'application/pdf',name:null,lastModified:null,size:raw.length,sha256,base64:Buffer.from(raw).toString('base64')};
 const metadata={...ref,schema:'plantai-visit-report-pdf-v1',scope:'demo',plantId:report.plantId,visitId:report.visitId,reportId:report.id,mimeType:'application/pdf'};
 const tagged=Object.fromEntries(Object.entries(metadata).filter(([k])=>k!=='id').map(([k,v])=>[k,typeof v==='number'?['number',String(v)]:scalar(v)]));
 f.store('files').records.push(row(ref.id,{...tagged,blob:['binary',binary]}));f.sync();
 const local=f.a.payload.local.entries;local.push(['vta-demo-workspace-snapshot-v01',JSON.stringify(snapshot)]);f.a.manifest.localKeys=local.length;
 const initial=await validateBackup(await rehash(f.a));assert.equal(initial.valid,true,JSON.stringify(initial));assert.ok(!initial.warnings.includes('ORPHAN_DOCUMENT_FILE'));assert.ok(!initial.warnings.includes('ORPHAN_VISIT_REPORT_PDF'));assert.equal(initial.restoreReady,false);
 const tag=f.store('files').records[0][1][1].find(([k])=>k==='scope')[1];tag[1]='production';await check(f.a,'VISIT_REPORT_PDF_REFERENCE');tag[1]='demo';
 const binaryRow=f.store('files').records.shift();f.sync();await check(f.a,'VISIT_REPORT_PDF_REFERENCE');f.store('files').records.push(binaryRow);f.sync();
 local.pop();f.a.manifest.localKeys=local.length;const detached=await validateBackup(await rehash(f.a));assert.equal(detached.valid,true);assert.ok(detached.warnings.includes('ORPHAN_VISIT_REPORT_PDF'));
});
