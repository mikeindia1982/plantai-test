import test from 'node:test';
import assert from 'node:assert/strict';
import {VISIT_REPORT_STORAGE,visitReportScope,readVisitReportMap,reportEntry,saveVisitReport} from '../js/visit-report-core.js';
function memory(initial={}){
  const values=new Map(Object.entries(initial));return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value))};
}
const original={id:'report-shared',plantId:'A',visitId:'V',revision:1,sections:[{id:'findings',title:'Feststellungen',text:'Manuell bearbeitet'}]};
const other={...original,plantId:'B',sections:[{id:'findings',title:'Feststellungen',text:'Andere Anlage'}]};
const storageWithReports=()=>memory({'vta-workspace-mode-v01':'demo',[VISIT_REPORT_STORAGE]:JSON.stringify({'A:V':original,'B:V':other})});

test('R68 report revision writes only its exact plant and visit and rejects stale revisions',()=>{
  const storage=storageWithReports(),base=reportEntry(readVisitReportMap(storage),'A','V').report;
  const next={...base,revision:2,sections:[{...base.sections[0],text:'Geprüfte Fassung'}]};
  assert.deepEqual(saveVisitReport(storage,next,base,{scope:'demo'}),{ok:true});
  assert.deepEqual(reportEntry(readVisitReportMap(storage),'B','V').report,other);
  const bytes=storage.getItem(VISIT_REPORT_STORAGE);
  assert.match(saveVisitReport(storage,{...next,sections:base.sections},base,{scope:'demo'}).error,/zwischenzeitlich/);
  assert.equal(storage.getItem(VISIT_REPORT_STORAGE),bytes);
  assert.match(saveVisitReport(storage,{...next,revision:4},next,{scope:'demo'}).error,/ungültig/);
});

test('R68 report store rejects malformed JSON, inconsistent assignment, scope changes and quota without replacement',()=>{
  for(const raw of ['{','null','[]',JSON.stringify({'A:V':other})]){
    const storage=memory({'vta-workspace-mode-v01':'demo',[VISIT_REPORT_STORAGE]:raw});
    assert.ok(saveVisitReport(storage,{...original,revision:1},null,{scope:'demo'}).error);
    assert.equal(storage.getItem(VISIT_REPORT_STORAGE),raw);
  }
  const storage=storageWithReports(),bytes=storage.getItem(VISIT_REPORT_STORAGE);
  storage.setItem('vta-workspace-mode-v01','production');
  assert.match(saveVisitReport(storage,{...original,revision:2},original,{scope:'demo'}).error,/Arbeitsbereich/);
  storage.setItem('vta-workspace-mode-v01','demo');storage.setItem('vta-demo-organization-active-v01','1');
  assert.equal(visitReportScope(storage),'');
  assert.ok(saveVisitReport(storage,{...original,revision:2},original,{scope:'demo'}).error);
  storage.setItem('vta-demo-organization-active-v01','0');
  assert.equal(visitReportScope(storage,{runtimeTest:true}),'');
  assert.ok(saveVisitReport(storage,{...original,revision:2},original,{scope:'demo',runtimeTest:true}).error);
  storage.setItem=()=>{throw new Error('quota')};
  assert.match(saveVisitReport(storage,{...original,revision:2},original,{scope:'demo'}).error,/Eingaben bleiben erhalten/);
  assert.equal(storage.getItem(VISIT_REPORT_STORAGE),bytes);
});

test('R68 first report can be saved only as a new revision for an empty assignment',()=>{
  const storage=memory({'vta-workspace-mode-v01':'production'});
  assert.equal(visitReportScope(storage),'production');
  assert.deepEqual(reportEntry(readVisitReportMap(storage),'A','V'),{report:null});
  assert.deepEqual(saveVisitReport(storage,original,null,{scope:'production'}),{ok:true});
  assert.deepEqual(reportEntry(readVisitReportMap(storage),'A','V').report,original);
  assert.ok(saveVisitReport(storage,original,null,{scope:'production'}).error);
});
