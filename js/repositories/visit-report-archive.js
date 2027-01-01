// R70: use the existing binary store. Archive rows are not ordinary document
// center files; the report's explicit reference and scope authorize the UI.
import {STORES,transaction,getOne,deleteOne} from '../db/database.js';
import {visitReportScope,readVisitReportMap,reportEntry,sameReport} from '../visit-report-core.js?v=0.12.1-r68-report-revision';
import {archiveRefs,prepareArchiveRecord,linkArchiveRef,matchesArchive,sha256} from '../visit-report-archive-core.js?v=0.12.1-r70-report-archive';

export async function archiveVisitReportPdf(file,expected,{storage,scope,runtimeTest=false,canAccess=()=>false}={}){
  const allowed=()=>{try{return canAccess()&&visitReportScope(storage,{runtimeTest})===scope&&sameReport(reportEntry(readVisitReportMap(storage),expected?.plantId,expected?.visitId).report,expected);}catch{return false;}};
  if(!allowed())return {error:'Arbeitsbereich oder Bericht geändert. Bitte erneut öffnen.'};
  const result=await prepareArchiveRecord(file,expected,{scope});
  if(result.error)return result;
  if(!allowed())return {error:'Arbeitsbereich oder Bericht geändert. Bitte erneut öffnen.'};
  try{await transaction([STORES.files],'readwrite',stores=>stores[STORES.files].add(result.row));}
  catch{return {error:'PDF konnte nicht lokal gespeichert werden. Die Auswahl bleibt erhalten.'};}
  const link=allowed()?linkArchiveRef(storage,expected,result.ref,{scope,runtimeTest}):{error:'Arbeitsbereich oder Bericht geändert. PDF wurde nicht verknüpft.'};
  if(link.ok)return link;
  // The new binary is unique and not referenced by any report. Roll back only
  // this write; a failed rollback can leave a hidden orphan, never a live link.
  try{await deleteOne(STORES.files,result.ref.id);return link;}
  catch{return {error:link.error+' Nicht verknüpfte Archivdatei konnte nicht bereinigt werden.'};}
}
export async function readArchivedVisitReportPdf(expected,ref,{storage,scope,runtimeTest=false,canAccess=()=>false}={}){
  const allowed=()=>{try{return canAccess()&&visitReportScope(storage,{runtimeTest})===scope&&sameReport(reportEntry(readVisitReportMap(storage),expected?.plantId,expected?.visitId).report,expected);}catch{return false;}};
  const links=archiveRefs(expected);
  if(!allowed()||links.error||!links.refs.some(link=>sameReport(link,ref)))return {error:'Arbeitsbereich oder Archivzuordnung geändert. Bitte erneut öffnen.'};
  try{
    const row=await getOne(STORES.files,ref.id);
    if(!allowed()||!matchesArchive(row,expected,ref,scope)||!(row.blob instanceof Blob)||row.blob.type!=='application/pdf'||row.blob.size!==ref.size||await sha256(await row.blob.arrayBuffer())!==ref.sha256||!allowed())return {error:'Archiv-PDF fehlt, ist verändert oder gehört nicht zur geöffneten Fassung.'};
    return {blob:row.blob};
  }catch{return {error:'Archiv-PDF konnte nicht lokal gelesen werden.'};}
}
