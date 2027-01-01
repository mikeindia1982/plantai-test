// R68: local report revision checks. No external I/O or migration.
// Compare the exact opened report with the current stored revision before writing.
export const VISIT_REPORT_STORAGE='vta-visit-reports-v01';
export function visitReportScope(storage,{runtimeTest=false}={}){
  if(runtimeTest)return '';
  try{
    const mode=storage.getItem('vta-workspace-mode-v01');
    const org=storage.getItem('vta-demo-organization-active-v01');
    if((mode!==null&&mode!=='production'&&mode!=='demo')||(org!==null&&org!=='0'))return '';
    return mode||'production';
  }catch{return '';}
}
export function readVisitReportMap(storage){
  try{
    const raw=storage.getItem(VISIT_REPORT_STORAGE);
    const all=raw===null?{}:JSON.parse(raw);
    return all&&typeof all==='object'&&!Array.isArray(all)?all:null;
  }catch{return null;}
}
export function reportEntry(all,plantId,visitId){
  if(!all||!plantId||!visitId)return {error:'Berichtsspeicher nicht lesbar. Keine Änderung gespeichert.'};
  const key=plantId+':'+visitId;
  if(!Object.hasOwn(all,key))return {report:null};
  const report=all[key];
  if(!report||report.plantId!==plantId||report.visitId!==visitId||!Array.isArray(report.sections))return {error:'Berichtszuordnung ungültig. Keine Änderung gespeichert.'};
  return {report};
}
export function sameReport(a,b){return JSON.stringify(a)===JSON.stringify(b);}
export function saveVisitReport(storage,report,expected,{scope,runtimeTest=false}={}){
  if(!scope||visitReportScope(storage,{runtimeTest})!==scope)return {error:'Arbeitsbereich geändert. Bitte Seite neu öffnen.'};
  const all=readVisitReportMap(storage),entry=reportEntry(all,report?.plantId,report?.visitId);
  if(entry.error)return entry;
  if(!sameReport(entry.report,expected))return {error:'Der Bericht wurde zwischenzeitlich geändert. Bitte erneut öffnen und Änderungen abgleichen.'};
  if(!Array.isArray(report.sections)||report.revision!==Number(expected?.revision||0)+1||!Number.isSafeInteger(report.revision)||report.revision<1)return {error:'Berichtsfassung ungültig. Keine Änderung gespeichert.'};
  const key=report.plantId+':'+report.visitId;
  try{storage.setItem(VISIT_REPORT_STORAGE,JSON.stringify({...all,[key]:report}));return {ok:true};}
  catch{return {error:'Der Besuchsbericht konnte nicht gespeichert werden. Eingaben bleiben erhalten.'};}
}
