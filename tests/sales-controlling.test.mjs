import test from 'node:test';
import assert from 'node:assert/strict';
import {weekRange,salesPeriodRange,salesReportAllowed,employeeKey,confirmOrder,cancelOrder,createDirectOrder,duplicateOrder,salesReport,contractForecast,normalizeContract,validContract} from '../js/sales-controlling-core.js';
const employee={id:'employee:1',name:'Test'};
const offer={id:'a',plantId:'p',productId:'chem',productName:'Testchemie',packageType:'tanker',offerDate:'2026-12-28',offerNumber:'A1',status:'open',packageCount:1,packageSizeKg:25000,employeeId:employee.id};
const input={date:'2026-12-29',kg:'23000',tankerCount:'1',reference:'B1',pricePerKg:'0.3',contractId:'c'};
const now='2026-12-30T12:00:00Z';
const range={from:'2026-12-28',to:'2027-01-01'};
const confirmed=confirmOrder(offer,input,employee,now);
test('R26 Monday-Friday reporting spans calendar year correctly',()=>{
  assert.deepEqual(weekRange(new Date(2026,11,30,12)),range);
  assert.deepEqual(employeeKey({employeeNumber:'1',firstName:'Test'}),employee);
  assert.equal(salesReport({from:'2026-02-30',to:'2026-03-01'}),null);
});
test('R26 only confirmed quantities count, later delivery does not repeat the order',()=>{
  const legacy={...offer,id:'legacy',status:'delivered',orderedAt:'2026-12-29',actualDeliveredKg:1000,offerNumber:'ALT'};
  const confirmedOffer={...offer,status:'delivered',confirmedOrder:confirmed,actualDeliveredKg:22500,deliveredAt:'2027-01-08'};
  const r=salesReport({offers:[confirmedOffer,{...offer,id:'second-position'},legacy],...range});
  assert.equal(r.offerCount,2);assert.equal(r.orderCount,1);assert.equal(r.kg,23000);assert.equal(r.tankers,1);assert.equal(r.knownValue,6900);assert.deepEqual(r.unverified,['legacy']);
  assert.equal(salesReport({offers:[confirmedOffer],from:'2027-01-04',to:'2027-01-08'}).kg,0);
});
test('R26 direct orders need no offer and missing price is unknown',()=>{
  const d=createDirectOrder({id:'direct',plantId:'p',productId:'chem',productName:'Testchemie',packageType:'ibc',input:{...input,reference:'B2',kg:'1200',pricePerKg:''},employee,now});
  assert.equal(d.kind,'direct-order');assert.equal(d.confirmedOrder.pricePerKg,null);
  const r=salesReport({offers:[d],...range});
  assert.equal(r.offerCount,0);assert.equal(r.kg,1200);assert.equal(r.tankers,0);assert.equal(r.unpricedCount,1);
  assert.equal(duplicateOrder([d],'p',d.confirmedOrder),true);
  assert.equal(duplicateOrder([d],'other',d.confirmedOrder),false);
  assert.equal(confirmOrder(offer,{...input,tankerCount:''},employee,now),null);
  assert.equal(confirmOrder(offer,{...input,kg:'0'},employee,now),null);
  assert.equal(confirmOrder(offer,{...input,date:'2027-02-01'},employee,now),null);
  assert.equal(confirmOrder({...offer,confirmedOrder:confirmed},input,employee,now),null);
});
test('R26 cancellation adjusts cancellation week without rewriting the original week',()=>{
  const cancelled=cancelOrder(confirmed,'Kunde storniert','2027-01-05T12:00:00Z','2027-01-05');
  const o={...offer,status:'lost',confirmedOrder:cancelled};
  assert.equal(salesReport({offers:[o],...range}).kg,23000);
  const r=salesReport({offers:[o],from:'2027-01-04',to:'2027-01-08'});
  assert.equal(r.kg,-23000);assert.equal(r.tankers,-1);assert.equal(r.cancellationCount,1);assert.equal(r.knownValue,-6900);
  assert.equal(cancelOrder(cancelled,'erneut'),null);
});
test('R26 contract forecast subtracts only linked confirmed orders, never offers',()=>{
  const c=normalizeContract({id:'c',plantId:'p',productId:'chem',productName:'Testchemie',from:'2026-12-01',to:'2027-12-31',kg:100000,kind:'binding'});
  assert.ok(validContract(c));
  const o={...offer,confirmedOrder:confirmed};
  const r=contractForecast([c],[o,offer],{asOf:'2026-12-30'})[0];
  assert.equal(r.orderedKg,23000);assert.equal(r.remainingKg,77000);
  const cancelled=cancelOrder(confirmed,'Storno','2027-01-05T12:00:00Z','2027-01-05');
  assert.equal(contractForecast([c],[{...o,confirmedOrder:cancelled}],{asOf:'2027-01-06'})[0].remainingKg,100000);
  assert.equal(salesReport({offers:[],plants:[{id:'p',salesContracts:[c]}],...range}).kg,0);
});
test('R26 employee and product filters and duplicate snapshot IDs',()=>{
  const o={...offer,confirmedOrder:confirmed};
  assert.equal(salesReport({offers:[o,{...o,id:'duplicate'}],...range}).kg,23000);
  assert.equal(salesReport({offers:[o],...range,employeeId:'other'}).kg,0);
  assert.equal(salesReport({offers:[o],...range,productId:'other'}).kg,0);
  assert.equal(salesReport({offers:[o],...range,plantId:'p',employeeId:employee.id}).kg,23000);
});

test('R72 calendar periods preserve Friday workweek and handle leap years and year rollover',()=>{
  const d=new Date(2027,0,1,12);
  assert.deepEqual(salesPeriodRange('workweek',d),{from:'2026-12-28',to:'2027-01-01'});
  assert.deepEqual(salesPeriodRange('week',d),{from:'2026-12-28',to:'2027-01-03'});
  assert.deepEqual(salesPeriodRange('month',new Date(2028,1,15,12)),{from:'2028-02-01',to:'2028-02-29'});
  assert.deepEqual(salesPeriodRange('year',d),{from:'2027-01-01',to:'2027-12-31'});
  assert.equal(salesPeriodRange('unknown',d),null);
  assert.equal(salesPeriodRange('year',new Date(NaN)),null);
});
test('R72 employee summary deduplicates numbered offers, includes offer-only staff and flags conflicting owners',()=>{
  const e2={id:'employee:2',name:'Zweite Person'};
  const a={...offer,employeeName:employee.name,confirmedOrder:confirmed};
  const b={...offer,id:'a2',productId:'chem2',productName:'Chemie 2',employeeName:employee.name};
  const c={...offer,id:'b1',offerNumber:'B2',employeeId:e2.id,employeeName:e2.name};
  const d={...offer,id:'c1',offerNumber:'C3',employeeName:employee.name};
  const e={...d,id:'c2',employeeId:e2.id,employeeName:e2.name,productId:'chem2'};
  const r=salesReport({offers:[a,b,c,d,e],...range});
  assert.equal(r.offerCount,3);
  assert.equal(r.employees.find(x=>x.employeeId===employee.id).offerCount,1);
  assert.equal(r.employees.find(x=>x.employeeId===employee.id).grossKg,23000);
  assert.equal(r.employees.find(x=>x.employeeId===e2.id).offerCount,1);
  assert.equal(r.employees.find(x=>x.employeeId===e2.id).kg,0);
  assert.equal(r.employees.find(x=>x.employeeId==='').offerCount,1);
  assert.equal(r.ambiguousOffers,1);
  assert.equal(r.employees.reduce((sum,g)=>sum+g.offerCount,0),r.offerCount);
  // A product filter must not silently assign a mixed-owner document to one employee.
  assert.equal(salesReport({offers:[a,b,c,d,e],...range,productId:'chem2',employeeId:e2.id}).offerCount,0);
});
test('R72 order volume, stornos and known-value coverage stay consistent across employee/product summaries',()=>{
  const direct=(id,productId,price,kg)=>createDirectOrder({id,plantId:'p',productId,productName:productId,packageType:'ibc',input:{date:'2026-12-29',reference:id,kg,pricePerKg:price},employee,now});
  const open={...offer,id:'open',packageCount:9};
  const delivered={...offer,confirmedOrder:confirmed,status:'delivered',actualDeliveredKg:777};
  const missing=direct('missing','unpriced','',1200);
  const zero=direct('zero','free',0,100);
  const voided=direct('cancelled','chem',0.3,1000);
  voided.confirmedOrder=cancelOrder(voided.confirmedOrder,'Synthetic','2026-12-30T12:00:00Z','2026-12-30');
  const r=salesReport({offers:[open,delivered,missing,zero,voided],...range});
  assert.equal(r.grossKg,25300);assert.equal(r.cancelledKg,1000);assert.equal(r.kg,24300);
  assert.equal(r.grossTankers,1);assert.equal(r.tankers,1);
  assert.equal(r.knownValue,6900);assert.equal(r.pricedCount,4);assert.equal(r.unpricedCount,1);
  assert.equal(r.groups.find(g=>g.productId==='free').knownValue,0);
  assert.equal(r.groups.find(g=>g.productId==='free').pricedCount,1);
  assert.equal(r.groups.find(g=>g.productId==='unpriced').pricedCount,0);
  assert.equal(r.employees[0].kg,r.kg);assert.equal(r.employees[0].knownValue,r.knownValue);
  assert.equal(r.employees[0].missingPrices,1);
});
test('R72 real commercial reporting is restricted to the known personal workspace',()=>{
  const storage=(mode,org)=>({getItem:key=>key==='vta-workspace-mode-v01'?mode:org});
  assert.equal(salesReportAllowed(storage(null,null)),true);
  assert.equal(salesReportAllowed(storage('production','0')),true);
  for(const [mode,org] of [['demo','0'],['production','1'],['unknown',null],['production','unexpected']]){
    assert.equal(salesReportAllowed(storage(mode,org)),false);
  }
  assert.equal(salesReportAllowed(storage('production',null),true),false);
  assert.equal(salesReportAllowed({getItem(){throw Error('Storage blocked')}}),false);
});
