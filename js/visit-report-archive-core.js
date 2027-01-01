// R70: immutable, explicitly associated local PDF attachments.
import {visitReportScope,readVisitReportMap,reportEntry,sameReport,VISIT_REPORT_STORAGE} from './visit-report-core.js?v=0.12.1-r68-report-revision';
export const REPORT_PDF_PREFIX='plantai:visit-report-pdf:v1:';
export const REPORT_PDF_SCHEMA='plantai-visit-report-pdf-v1';
export const MAX_REPORT_PDF_BYTES=8*1024*1024;
const hashPattern=/^[a-f0-9]{64}$/;
export const isReportPdfId=id=>typeof id==='string'&&id.startsWith(REPORT_PDF_PREFIX);
const validId=id=>isReportPdfId(id)&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id.slice(REPORT_PDF_PREFIX.length));
const validRevision=n=>Number.isSafeInteger(n)&&n>=1;
const validSize=n=>Number.isSafeInteger(n)&&n>0&&n<=MAX_REPORT_PDF_BYTES;
const validName=name=>typeof name==='string'&&name.length>4&&name.length<=240&&/\.pdf$/i.test(name)&&!/[\u0000-\u001f/\\]/.test(name);
const validDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const validKey=value=>typeof value==='string'&&value.length>0&&value.length<=2048;
export function validArchiveRef(ref){
  return Boolean(ref&&validId(ref.id)&&validRevision(ref.revision)&&validName(ref.fileName)&&validSize(ref.size)&&typeof ref.sha256==='string'&&hashPattern.test(ref.sha256)&&validDate(ref.archivedAt));
}
export function archiveRefs(report){
  if(report?.pdfArchives===undefined)return {refs:[]};
  const refs=report.pdfArchives;
  if(!Array.isArray(refs)||!validRevision(report.revision)||!refs.every(ref=>validArchiveRef(ref)&&ref.revision<=report.revision)||new Set(refs.map(ref=>ref.id)).size!==refs.length||new Set(refs.map(ref=>ref.revision)).size!==refs.length)return {error:'PDF-Archivzuordnung ungültig. Keine Änderung möglich.'};
  return {refs};
}
export function validArchiveMetadata(row){
  return Boolean(validArchiveRef(row)&&row.schema===REPORT_PDF_SCHEMA&&['production','demo'].includes(row.scope)&&validKey(row.plantId)&&validKey(row.visitId)&&validKey(row.reportId)&&row.mimeType==='application/pdf');
}
export function matchesArchive(row,report,ref,scope){
  return Boolean(validArchiveMetadata(row)&&validArchiveRef(ref)&&row.scope===scope&&row.plantId===report?.plantId&&row.visitId===report?.visitId&&row.reportId===report?.id&&['id','revision','fileName','size','sha256','archivedAt'].every(key=>row[key]===ref[key]));
}
export async function sha256(bytes){
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function prepareArchiveRecord(file,report,{scope,id,now=new Date()}={}){
  if(!['production','demo'].includes(scope)||report?.status!=='approved'||!validRevision(report.revision)||!validKey(report.id)||!validKey(report.plantId)||!validKey(report.visitId))return {error:'Keine passende freigegebene Berichtsfassung verfügbar.'};
  const current=archiveRefs(report);
  if(current.error)return current;
  if(current.refs.some(ref=>ref.revision===report.revision))return {error:'Diese Revision ist bereits archiviert. Eine gespeicherte PDF wird nicht überschrieben.'};
  if(!(file instanceof Blob)||!validName(file.name)||!validSize(file.size)||file.type&&file.type!=='application/pdf')return {error:'Bitte eine PDF-Datei mit maximal 8 MiB auswählen.'};
  try{
    const bytes=await file.arrayBuffer(),u=new Uint8Array(bytes),decoder=new TextDecoder('ascii');
    if(!/^%PDF-[12]\.\d/.test(decoder.decode(u.subarray(0,8)))||!/%%EOF\s*$/.test(decoder.decode(u.subarray(Math.max(0,u.length-2048)))))return {error:'Die Datei besitzt keinen plausiblen PDF-Dateikopf bzw. kein PDF-Dateiende.'};
    const ref={id:id||REPORT_PDF_PREFIX+crypto.randomUUID(),revision:report.revision,fileName:file.name,size:u.length,sha256:await sha256(bytes),archivedAt:now.toISOString()};
    const row={...ref,schema:REPORT_PDF_SCHEMA,scope,plantId:report.plantId,visitId:report.visitId,reportId:report.id,mimeType:'application/pdf',blob:new Blob([bytes],{type:'application/pdf'})};
    if(!validArchiveMetadata(row))return {error:'PDF-Archivmetadaten ungültig.'};
    return {ref,row};
  }catch{return {error:'PDF konnte nicht gelesen oder mit Prüfsumme versehen werden.'};}
}
// Add only a reference, never replace report content or increment its revision.
export function linkArchiveRef(storage,expected,ref,{scope,runtimeTest=false}={}){
  if(!scope||visitReportScope(storage,{runtimeTest})!==scope)return {error:'Arbeitsbereich geändert. Bitte erneut öffnen.'};
  const all=readVisitReportMap(storage),entry=reportEntry(all,expected?.plantId,expected?.visitId);
  if(entry.error)return entry;
  if(!sameReport(entry.report,expected))return {error:'Bericht zwischenzeitlich geändert. Bitte erneut öffnen.'};
  const current=archiveRefs(expected);
  if(current.error)return current;
  if(expected?.status!=='approved'||!validArchiveRef(ref)||ref.revision!==expected.revision||current.refs.some(row=>row.revision===ref.revision||row.id===ref.id))return {error:'PDF-Archivzuordnung ungültig oder Revision bereits archiviert.'};
  const report={...expected,pdfArchives:[...current.refs,ref]};
  try{storage.setItem(VISIT_REPORT_STORAGE,JSON.stringify({...all,[report.plantId+':'+report.visitId]:report}));return {ok:true,report};}
  catch{return {error:'PDF konnte nicht verknüpft werden. Bericht bleibt unverändert.'};}
}
