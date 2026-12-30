import test from 'node:test';
import assert from 'node:assert/strict';
import {weekRange,employeeKey,confirmOrder,cancelOrder,createDirectOrder,duplicateOrder,salesReport,contractForecast,normalizeContract,validContract} from '../js/sales-controlling-core.js';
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
