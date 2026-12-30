// Test-only synthetic source, never included in the PWA.
import {createBackup} from '../../js/services/backup-service.js';
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const complete=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('aborted'));t.onerror=()=>reject(t.error)});
function open(name,version,upgrade){return new Promise((resolve,reject)=>{const r=indexedDB.open(name,version);r.onupgradeneeded=()=>upgrade(r.result);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function seedRestoreSource(){
 assert(location.origin==='http://127.0.0.1:5501'&&location.pathname==='/tests/fixtures/restore-source.html','WRONG_SOURCE');
 assert(localStorage.length===0&&(await indexedDB.databases()).length===0,'Fresh context required');
 const {openDatabase,STORES}=await import('../../js/db/database.js');
 
 

 // Valid minimal PDF with byte offsets and cross-reference table.
 let text='%PDF-1.4\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> /Contents 4 0 R >>','<< /Length 26 >>\nstream\n0 0 0 rg\n20 20 60 60 re f\nendstream'];
 const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(text.length);text+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=text.length;text+='xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const pdfBytes=new TextEncoder().encode(text);
 // Generate valid PNG bytes in Chromium and verify the source pixels before any DB writes.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
 const ctx=canvas.getContext('2d');ctx.fillStyle='rgb(32,96,160)';ctx.fillRect(0,0,1,1);
 const imageBlob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG_ENCODE')),'image/png'));
 const bitmap=await createImageBitmap(imageBlob);
 try{
  assert(bitmap.width===1&&bitmap.height===1,'SOURCE_IMAGE_DIMENSIONS');
  ctx.clearRect(0,0,1,1);ctx.drawImage(bitmap,0,0);
  assert(Array.from(ctx.getImageData(0,0,1,1).data).join(',')==='32,96,160,255','SOURCE_IMAGE_PIXELS');
 }finally{bitmap.close();}
 const pdfBlob=new Blob([pdfBytes],{type:'application/pdf'});
 const db=await openDatabase();
 const tx=db.transaction(Object.values(STORES),'readwrite'),finished=complete(tx);
 const put=(store,row)=>tx.objectStore(store).put(row);
 put('plants',{id:'p1',name:'Synthetic plant',createdAt:new Date('2026-01-01T00:00:00Z'),sample:[1,,undefined,-0],counter:42n});put('products',{id:'pr1'});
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
 const local=[['abwasser-plants-v07','[{"id":"p1"}]'],['abwasser-products-v092','[{"id":"pr1"}]'],['abwasser-active-plant-v07','p1'],['vta-workspace-mode-v01','demo'],['vta-production-workspace-snapshot-v01','{"abwasser-plants-v07":"[]"}'],['vta-demo-workspace-snapshot-v01','{"abwasser-plants-v07":"[]"}']];
 for(const [k,v] of local)localStorage.setItem(k,v);
 db.close();return JSON.stringify(await createBackup());
}
