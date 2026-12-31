import test from 'node:test';
import assert from 'node:assert/strict';
import {plantOverviewRow,overviewPage,overviewRegionCounts,OVERVIEW_PAGE_SIZE} from '../js/plant-overview.js';
const now=Date.parse('2026-12-31T12:00Z');
const p=(i,region='Brandenburg')=>({plantId:'s'+i,ordinal:i,plant:{id:'s'+i,master:{name:'Demo Anlage '+i,type:i%2?'industrial':'municipal',capacityPE:i===3?'':String(i*100),notes:'privat'},address:{state:region,postalCode:'12345',city:'Musterort'},operator:{name:'Verband '+i,customerNumber:'KD-'+i},contacts:[{name:'privat'}],visits:[{start:'2026-12-29T10:00',status:'completed'},{start:'2026-12-30T10:00',status:'cancelled'},{start:'2027-01-03T10:00'}],importMeta:{customerStatus:i%2?'target':'existing'},documents:[{text:'privat'}]}});
test('projection has no full plant, notes, contacts or document content; last visit excludes future and cancelled',()=>{
 const row=plantOverviewRow(p(1),now);
 assert.equal(row.plantRegion,'12');assert.equal(row.plantType,'industrial');assert.equal(row.lastVisit,'2026-12-29T10:00');assert.equal(row.capacity,100);assert.equal(row.customerStatus,'target');
 assert.doesNotMatch(JSON.stringify(row),/privat|documents|contacts/);
 assert.equal(plantOverviewRow({plantId:'x',ordinal:0,plant:{master:null,address:null,operator:null,visits:[null]}},now).name,'Unbenannte Anlage');
});
test('combined filter, numeric sorting, missing capacity last and bounded 50-row pagination',()=>{
 const rows=Array.from({length:10000},(_,i)=>plantOverviewRow(p(i,i%3===0?'Bayern':'Brandenburg'),now));
 assert.equal(overviewRegionCounts(rows).get('09'),3334);
 let result=overviewPage(rows,{region:'12',type:'industrial',status:'target',query:'Verband 7'});
 assert.ok(result.total>0);assert.ok(result.items.every(x=>x.plantRegion==='12'&&x.plantType==='industrial'&&x.customerStatus==='target'&&x.search.includes('7')));
 result=overviewPage(rows,{sortKey:'capacity',sortDirection:-1});assert.equal(result.items.length,OVERVIEW_PAGE_SIZE);assert.equal(result.items[0].capacity,999900);
 result=overviewPage(rows,{page:9999});assert.equal(result.page,199);assert.equal(result.items.length,50);
 assert.equal(overviewPage(rows,{query:'kein Treffer'}).total,0);
 const last=overviewPage(rows,{sortKey:'capacity',sortDirection:-1,page:9999});assert.equal(last.items.at(-1).capacity,null);
});
