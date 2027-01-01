import test from 'node:test';
import assert from 'node:assert/strict';
import {VISIT_REPORT_STORAGE} from '../js/visit-report-core.js';
import {REPORT_PDF_PREFIX,archiveRefs,prepareArchiveRecord,linkArchiveRef,matchesArchive,sha256,MAX_REPORT_PDF_BYTES} from '../js/visit-report-archive-core.js';
const stamp=new Date('2027-01-01T10:00:00Z'),id=REPORT_PDF_PREFIX+'12345678-1234-4234-8234-123456789abc';
const report={id:'report-shared',plantId:'A',visitId:'V',revision:2,status:'approved',sections:[{title:'Bericht',text:'Fassung 2'}]};
const other={...report,plantId:'B'};
const file=new File(['%PDF-1.4\nSynthetische Formatprobe\n%%EOF\n'],'Bericht.pdf',{type:'application/pdf'});
const opts={scope:'demo',id,now:stamp};
function memory(){
 const values=new Map([['vta-workspace-mode-v01','demo'],[VISIT_REPORT_STORAGE,JSON.stringify({'A:V':report,'B:V':other})]]);
 return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))};
}
test('R70 prepares immutable original PDF bytes, checksum, revision and scope',async()=>{
 const {ref,row,error}=await prepareArchiveRecord(file,report,opts);
 assert.equal(error,undefined);
 assert.deepEqual([ref.id,ref.revision,ref.fileName,ref.size,ref.archivedAt],[id,2,'Bericht.pdf',file.size,stamp.toISOString()]);
 assert.deepEqual(new Uint8Array(await row.blob.arrayBuffer()),new Uint8Array(await file.arrayBuffer()));
 assert.equal(ref.sha256,await sha256(await file.arrayBuffer()));
 assert.ok(matchesArchive(row,report,ref,'demo'));
 for(const [r,scope] of [[other,'demo'],[report,'production'],[{...report,id:'foreign'},'demo']])assert.equal(matchesArchive(row,r,ref,scope),false);
});
test('R70 links only the exact report without changing its revision and rejects replacement or stale state',async()=>{
 const storage=memory(),{ref}=await prepareArchiveRecord(file,report,opts);
 const saved=linkArchiveRef(storage,report,ref,{scope:'demo'});
 assert.equal(saved.ok,true);assert.equal(saved.report.revision,report.revision);assert.deepEqual(saved.report.sections,report.sections);
 assert.deepEqual(archiveRefs(saved.report).refs,[ref]);
 assert.deepEqual(JSON.parse(storage.getItem(VISIT_REPORT_STORAGE))['B:V'],other);
 const bytes=storage.getItem(VISIT_REPORT_STORAGE);
 assert.match(linkArchiveRef(storage,report,ref,{scope:'demo'}).error,/zwischenzeitlich/);
 assert.ok(linkArchiveRef(storage,saved.report,ref,{scope:'demo'}).error);
 assert.ok((await prepareArchiveRecord(file,saved.report,opts)).error);
 const next={...saved.report,revision:3};
 assert.deepEqual(archiveRefs(next).refs,[ref]);
 assert.equal(storage.getItem(VISIT_REPORT_STORAGE),bytes);
});
test('R70 refuses unsuitable files, unsupported workspace, unapproved report and link quota error',async()=>{
 for(const bad of [new File(['abc'],'x.pdf',{type:'application/pdf'}),new File(['%PDF-1.4\n%%EOF'],'x.txt',{type:'application/pdf'}),new File(['%PDF-1.4\n%%EOF'],'x.pdf',{type:'text/plain'}),new File([new Uint8Array(MAX_REPORT_PDF_BYTES+1)],'x.pdf',{type:'application/pdf'})])assert.ok((await prepareArchiveRecord(bad,report,opts)).error);
 assert.ok((await prepareArchiveRecord(file,{...report,status:'draft'},opts)).error);
 assert.ok((await prepareArchiveRecord(file,report,{...opts,scope:'storage-test'})).error);
 const storage=memory(),{ref}=await prepareArchiveRecord(file,report,opts),before=storage.getItem(VISIT_REPORT_STORAGE);
 storage.setItem('vta-workspace-mode-v01','production');
 assert.ok(linkArchiveRef(storage,report,ref,{scope:'demo'}).error);
 storage.setItem('vta-workspace-mode-v01','demo');storage.setItem=()=>{throw Error('quota')};
 assert.match(linkArchiveRef(storage,report,ref,{scope:'demo'}).error,/unverändert/);
 assert.equal(storage.getItem(VISIT_REPORT_STORAGE),before);
});
