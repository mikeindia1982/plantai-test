import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateSupply,normalizeSupply,eligibleDeliveries} from '../js/supply-forecast-core.js';
const plant={id:'p',parameters:{flow:'2000'},tankSystems:[{id:'tank',volume:'10000',status:'active',medium:'Chemie'}]};
const dosing={id:'d',productName:'Chemie',status:'active',densityKgL:'1.2'};
const s={schemaVersion:2,confirmed:true,productName:'Chemie',consumptionMode:'measured',doseUnit:'kgd',currentDose:'600',doseDate:'2026-12-20',stockDate:'2026-12-20',stockBasis:'amount',currentStock:'10000',stockUnit:'kg',capacity:'12000',tankId:'tank',minimumStock:'1000',leadDays:'3',safetyDays:'2',typicalOrderQuantity:'8000',deliveryIds:[]};
const forecast=(patch={},opts={})=>calculateSupply(plant,dosing,{...s,...patch},{today:'2026-12-25',...opts});
test('R27 measured consumption uses dated inventory, order point and usable capacity',()=>{
  const f=forecast();
  assert.deepEqual(f.errors,[]);
  assert.equal(f.value,600);assert.equal(f.estimatedStock,7000);
  assert.equal(f.reorderLevel,4000);assert.equal(f.daysToReorder,5);
  assert.equal(f.orderDate,'2026-12-30');assert.equal(f.freeOnArrival,9800);
  assert.equal(f.orderFits,true);assert.equal(f.level,'yellow');
});
test('R27 demand-driven dosing never defaults to 24 h; continuous explicitly does',()=>{
  const patch={consumptionMode:'demand',doseUnit:'lh',currentDose:'10',operatingHoursPerDay:'6'};
  assert.equal(forecast(patch).value,72);
  assert.equal(forecast({...patch,operatingHoursPerDay:''}).orderDate,null);
  assert.equal(forecast({...patch,consumptionMode:'continuous'}).value,288);
  assert.equal(forecast({...patch,doseUnit:'mlm3',flowM3Day:''}).orderDate,null);
  assert.equal(forecast({...patch,doseUnit:'mlm3',flowM3Day:'2000'}).value,24);
});
test('R27 unknown data, old defaults and product change cannot yield a date',()=>{
  assert.equal(normalizeSupply({operatingHoursPerDay:'24',leadDays:'5'}).confirmed,false);
  for(const patch of [{confirmed:false},{stockDate:''},{leadDays:''},{minimumStock:''},{capacity:''},{currentStock:'12001'},{capacity:'13000'},{productName:'Altchemie'},{doseDate:'2026-12-21'},{stockDate:'2026-12-26'}]){
    assert.equal(forecast(patch).orderDate,null,JSON.stringify(patch));
  }
  assert.equal(forecast({},{conflict:true}).orderDate,null);
  assert.equal(forecast({currentDose:'0'}).label,'Kein aktueller Verbrauch');
});
test('R27 percentage inventory and free capacity use explicitly confirmed storage limit',()=>{
  const f=forecast({stockBasis:'percent',currentStock:'50',typicalOrderQuantity:'12000'});
  assert.equal(f.stock,6000);assert.equal(f.estimatedStock,3000);assert.equal(f.daysToReorder,-5/3);
  assert.equal(f.orderDate,'2026-12-25');assert.equal(f.orderFits,false);
  assert.equal(forecast({stockBasis:'percent',currentStock:'101'}).orderDate,null);
});
test('R27 only selected actual post-baseline deliveries increase stock once',()=>{
  const offers=[{id:'a',plantId:'p',status:'delivered',confirmedOrder:{productName:'Chemie',reference:'B1'},actualDeliveredKg:2000,deliveredAt:'2026-12-23'},{id:'b',plantId:'p',status:'ordered',confirmedOrder:{productName:'Chemie'},actualDeliveredKg:9000,deliveredAt:'2026-12-23'},{id:'c',plantId:'other',status:'delivered',confirmedOrder:{productName:'Chemie'},actualDeliveredKg:9000,deliveredAt:'2026-12-23'}];
  const deliveries=eligibleDeliveries(plant,dosing,offers);
  assert.deepEqual(deliveries.map(d=>d.id),['a']);
  assert.equal(forecast({},{deliveries}).orderDate,null);
  const f=forecast({deliveryIds:['a','a']},{deliveries});
  assert.equal(f.deliveryTotal,2000);assert.equal(f.estimatedStock,9000);
  assert.equal(forecast({deliveryIds:['missing']},{deliveries}).orderDate,null);
  assert.equal(forecast({deliveryIds:['a']},{deliveries:[{...deliveries[0],kg:10000}]}).orderDate,null);
  const before=forecast({deliveryIds:['a']},{deliveries:[{...deliveries[0],date:'2026-12-20'}]});
  assert.equal(before.deliveryTotal,0);assert.equal(before.estimatedStock,7000);
});
test('R27 no speculative annual demand or guessed density conversion',()=>{
  assert.equal(forecast().annual,null);
  assert.equal(forecast({operationDaysPerYear:'300'}).annual,180000);
  const f=calculateSupply(plant,{...dosing,densityKgL:''},{...s,stockUnit:'l',capacity:'10000',currentStock:'9000'},{today:'2026-12-25'});
  assert.equal(f.orderDate,null);
});
