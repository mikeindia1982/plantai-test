// R26: reporting from confirmed order snapshots, not offers or deliveries.
const clean=v=>String(v??'').trim();
const num=v=>{if(typeof v==='number')return Number.isFinite(v)&&v>=0?v:null;const s=clean(v).replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;};
const positive=v=>{const n=num(v);return n>0?n:null;};
export function dayKey(v){
  const s=clean(v).slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
  const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:'';
}
export function localDay(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
export function weekRange(date=new Date()){
  const d=new Date(date);d.setHours(12,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);
  const from=localDay(d);d.setDate(d.getDate()+4);return {from,to:localDay(d)};
}
// Shared calendar periods for both the cockpit and printable report.
// Friday reporting remains the existing Monday-Friday workweek preset.
export function salesPeriodRange(period,date=new Date()){
  const d=new Date(date);if(!Number.isFinite(d.getTime()))return null;
  d.setHours(12,0,0,0);
  if(period==='week'||period==='workweek'){
    const range=weekRange(d);if(period==='workweek')return range;
    d.setDate(d.getDate()-(d.getDay()+6)%7+6);
    return {from:range.from,to:localDay(d)};
  }
  if(period==='month'){
    const from=localDay(new Date(d.getFullYear(),d.getMonth(),1,12));
    return {from,to:localDay(new Date(d.getFullYear(),d.getMonth()+1,0,12))};
  }
  if(period==='year')return {from:localDay(new Date(d.getFullYear(),0,1,12)),to:localDay(new Date(d.getFullYear(),11,31,12))};
  return null;
}
export function salesReportAllowed(storage,runtimeTest=false){
  if(runtimeTest)return false;
  try{
    const mode=storage.getItem('vta-workspace-mode-v01'),org=storage.getItem('vta-demo-organization-active-v01');
    return (mode===null||mode==='production')&&(org===null||org==='0');
  }catch{return false;}
}
export function employeeKey(profile={}){
  const number=clean(profile.employeeNumber),email=clean(profile.email).toLowerCase(),name=[clean(profile.firstName),clean(profile.lastName)].filter(Boolean).join(' ');
  return {id:number?'employee:'+number:email?'email:'+email:name?'name:'+name:'',name};
}
export function normalizeConfirmedOrder(value){
  if(!value||typeof value!=='object')return null;
  const kg=positive(value.kg),date=dayKey(value.date),id=clean(value.id);
  if(!id||!date||kg===null)return null;
  const tankerCount=num(value.tankerCount);
  return {id,date,kg,tankerCount:tankerCount!==null&&Number.isInteger(tankerCount)?tankerCount:null,pricePerKg:num(value.pricePerKg),reference:clean(value.reference),productId:clean(value.productId),productName:clean(value.productName),employeeId:clean(value.employeeId),employeeName:clean(value.employeeName),contractId:clean(value.contractId),confirmedAt:clean(value.confirmedAt),cancelledAt:clean(value.cancelledAt),cancelledDate:dayKey(value.cancelledDate),cancellationReason:clean(value.cancellationReason)};
}
export function confirmOrder(offer,input,employee={},now=new Date().toISOString()){
  if(!offer?.id||!offer?.plantId||!clean(offer.productName)||offer.confirmedOrder)return null;
  const kg=positive(input.kg),date=dayKey(input.date),price=num(input.pricePerKg);
  const tank=offer.packageType==='tanker'?num(input.tankerCount):0;
  if(kg===null||(![undefined,null,''].includes(input.pricePerKg)&&price===null)||!date||date>localDay(new Date(now))||tank===null||!Number.isInteger(tank)||(offer.packageType==='tanker'&&tank<1)||!clean(input.reference))return null;
  return normalizeConfirmedOrder({id:'order:'+offer.id,date,kg,tankerCount:tank,pricePerKg:price,reference:input.reference,productId:offer.productId,productName:offer.productName,employeeId:employee.id,employeeName:employee.name,contractId:input.contractId,confirmedAt:now});
}
export function cancelOrder(order,reason,now=new Date().toISOString(),date=dayKey(now)){
  const r=normalizeConfirmedOrder(order);
  if(!r||r.cancelledAt||!clean(reason)||!dayKey(date)||date<r.date||date>localDay(new Date(now)))return null;
  return {...r,cancelledAt:now,cancelledDate:date,cancellationReason:clean(reason)};
}
export function normalizeContract(value={}){
  const v=value&&typeof value==='object'?value:{};
  return {id:clean(v.id),plantId:clean(v.plantId),productId:clean(v.productId),productName:clean(v.productName),employeeId:clean(v.employeeId),employeeName:clean(v.employeeName),reference:clean(v.reference),from:dayKey(v.from),to:dayKey(v.to),kg:positive(v.kg),kind:v.kind==='binding'?'binding':'estimate',status:v.status==='closed'?'closed':'active',notes:clean(v.notes),updatedAt:clean(v.updatedAt)};
}
export function validContract(v){return Boolean(v.id&&v.plantId&&v.productName&&v.from&&v.to&&v.from<=v.to&&v.kg>0);}
const inRange=(date,from,to)=>Boolean(date&&date>=from&&date<=to);
export function salesReport({offers=[],plants=[],from,to,employeeId='',plantId='',productId=''}={}){
  from=dayKey(from);to=dayKey(to);
  if(!from||!to||from>to)return null;
  const plantMap=new Map(plants.map(p=>[p.id,p]));
  const rows=[],offerDocuments=new Map(),offerKeys=new Set(),orderKeys=new Set(),unverified=[],seen=new Set(),seenOrders=new Set(),warnings=[];
  const match=(o,emp,prod)=> (!employeeId||emp===employeeId)&&(!plantId||o.plantId===plantId)&&(!productId||prod===productId);
  let kg=0,tankers=0,tankerUnknown=0,pricedKg=0,knownValue=0,grossKg=0,grossTankers=0,cancelledKg=0,cancelledTankers=0,unpricedCount=0,missingEmployee=0;
  for(const o of offers){
    if(!o?.id||seen.has(o.id)){if(o?.id)warnings.push('Doppelte Angebots-ID: '+o.id);continue;}seen.add(o.id);
    const order=normalizeConfirmedOrder(o.confirmedOrder);
    const emp=clean(o.employeeId),prod=clean(o.productId)||'name:'+clean(o.productName);
    // A customer offer is explicitly dated and numbered; multiple positions of one offer count once.
    if(o.kind!=='direct-order'&&(!plantId||o.plantId===plantId)&&inRange(dayKey(o.offerDate),from,to)&&clean(o.offerNumber)){
      const key=JSON.stringify([o.plantId,clean(o.offerNumber)]);
      const doc=offerDocuments.get(key)||{owners:new Map(),products:new Set()};
      doc.owners.set(emp,clean(o.employeeName)||doc.owners.get(emp)||"");doc.products.add(prod);offerDocuments.set(key,doc);
    }
    if(!order){
      if(['ordered','delivered'].includes(o.status)&&match(o,emp,prod)&&inRange(dayKey(o.orderedAt||o.deliveredAt),from,to))unverified.push(o.id);
      continue;
    }
    const orderProd=order.productId||'name:'+order.productName;
    if(seenOrders.has(order.id)){warnings.push('Doppelte Bestell-ID: '+order.id);continue;}seenOrders.add(order.id);
    if(!match(o,order.employeeId,orderProd))continue;
    const base={orderId:order.id,offerId:o.id,plantId:o.plantId,plantName:plantMap.get(o.plantId)?.master?.name||'Anlage nicht im Bestand',productId:orderProd,productName:order.productName,employeeId:order.employeeId,employeeName:order.employeeName||'Nicht zugeordnet',reference:order.reference,pricePerKg:order.pricePerKg,contractId:order.contractId};
    const add=(date,sign)=>{
      const quantity=order.kg*sign,tc=order.tankerCount===null?null:order.tankerCount*sign,value=order.pricePerKg===null?null:quantity*order.pricePerKg;
      rows.push({...base,date,kind:sign===1?'order':'cancellation',kg:quantity,tankerCount:tc,value:Number.isFinite(value)?value:null});
      kg+=quantity;if(tc===null)tankerUnknown++;else tankers+=tc;
      if(value===null||!Number.isFinite(value))unpricedCount++;else{knownValue+=value;pricedKg+=quantity;}
      if(!order.employeeId)missingEmployee++;
    };
    if(inRange(order.date,from,to)){add(order.date,1);grossKg+=order.kg;grossTankers+=order.tankerCount||0;orderKeys.add(JSON.stringify([o.plantId,order.reference||order.id,order.date]));}
    if(order.cancelledAt&&inRange(order.cancelledDate,from,to)){add(order.cancelledDate,-1);cancelledKg+=order.kg;cancelledTankers+=order.tankerCount||0;}
  }
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.orderId.localeCompare(b.orderId)||a.kind.localeCompare(b.kind));
  const groups=new Map(),employees=new Map();
  const employeeGroup=(id,name)=>{
    const g=employees.get(id)||{employeeId:id,employeeName:id?(name||id):'Nicht zugeordnet / uneindeutig',offerCount:0,kg:0,grossKg:0,cancelledKg:0,tankers:0,grossTankers:0,cancelledTankers:0,tankerUnknown:0,knownValue:0,pricedCount:0,missingPrices:0};
    if(id&&g.employeeName===id&&name)g.employeeName=name;
    employees.set(id,g);
    return g;
  };
  // One numbered offer belongs to exactly one employee bucket. Conflicting
  // position owners (including an unknown owner) stay explicitly unassigned.
  let ambiguousOffers=0,unassignedOffers=0;
  for(const [key,doc] of offerDocuments){
    if(productId&&!doc.products.has(productId))continue;
    const owner=doc.owners.size===1?[...doc.owners][0]:['',''];
    if(employeeId&&owner[0]!==employeeId)continue;
    offerKeys.add(key);employeeGroup(...owner).offerCount++;
    if(doc.owners.size>1)ambiguousOffers++;
    else if(!owner[0])unassignedOffers++;
  }
  for(const r of rows){
    const key=JSON.stringify([r.employeeId,r.productId]),g=groups.get(key)||{employeeId:r.employeeId,employeeName:r.employeeId?r.employeeName:'Nicht zugeordnet / uneindeutig',productId:r.productId,productName:r.productName,kg:0,grossKg:0,cancelledKg:0,tankers:0,tankerUnknown:0,knownValue:0,pricedCount:0,missingPrices:0};
    const emp=employeeGroup(r.employeeId,r.employeeName);
    for(const entry of [g,emp]){
      entry.kg+=r.kg;entry.tankers+=r.tankerCount||0;
      if(r.kind==='order')entry.grossKg+=r.kg;else entry.cancelledKg-=r.kg;
      if(r.tankerCount===null)entry.tankerUnknown++;
      if(r.value===null)entry.missingPrices++;else{entry.knownValue+=r.value;entry.pricedCount++;}
    }
    if(r.kind==='order')emp.grossTankers+=r.tankerCount||0;else emp.cancelledTankers-=r.tankerCount||0;
    groups.set(key,g);
  }
  const byEmployee=[...employees.values()].sort((a,b)=>a.employeeName.localeCompare(b.employeeName,'de')||a.employeeId.localeCompare(b.employeeId));
  return {from,to,offerCount:offerKeys.size,orderCount:orderKeys.size,cancellationCount:rows.filter(r=>r.kind==='cancellation').length,kg,grossKg,grossTankers,tankers,tankerUnknown,pricedKg,knownValue,unpricedCount,pricedCount:rows.length-unpricedCount,missingEmployee,ambiguousOffers,unassignedOffers,cancelledKg,cancelledTankers,unverified,rows,groups:[...groups.values()],employees:byEmployee,warnings};
}
export function contractForecast(contracts,offers,{employeeId='',plantId='',productId='',asOf=localDay()}={}){
  const seen=new Set(),result=[];
  for(const raw of contracts){
    const c=normalizeContract(raw);
    if(!validContract(c)||seen.has(c.id)||c.status!=='active'||c.to<asOf||employeeId&&c.employeeId!==employeeId||plantId&&c.plantId!==plantId||productId&&(c.productId||'name:'+c.productName)!==productId)continue;
    seen.add(c.id);let orderedKg=0;const orders=new Set();
    for(const o of offers){
      const r=normalizeConfirmedOrder(o.confirmedOrder);
      if(!r||orders.has(r.id)||r.contractId!==c.id||o.plantId!==c.plantId||!inRange(r.date,c.from,c.to)||r.date>asOf||r.cancelledAt&&r.cancelledDate<=asOf)continue;
      if(c.productId?r.productId!==c.productId:r.productName!==c.productName)continue;
      orders.add(r.id);orderedKg+=r.kg;
    }
    result.push({...c,orderedKg,remainingKg:Math.max(0,c.kg-orderedKg),excessKg:Math.max(0,orderedKg-c.kg)});
  }
  return result;
}

export function createDirectOrder({id,plantId,productId,productName,packageType,input,employee,now=new Date().toISOString()}={}){
  const base={id,plantId,productId,productName,packageType,kind:'direct-order',offerNumber:'',offerDate:'',employeeId:employee?.id||'',employeeName:employee?.name||''};
  const order=confirmOrder(base,input||{},employee,now);
  return order?{...base,confirmedOrder:order,status:'ordered',orderedAt:order.date,createdAt:now,updatedAt:now,packageCount:packageType==='tanker'?order.tankerCount:1,packageSizeKg:packageType==='tanker'?order.kg/order.tankerCount:order.kg,pricePerKg:order.pricePerKg}:null;
}
export function duplicateOrder(offers,plantId,order,excludeId=''){
  return offers.some(o=>o.id!==excludeId&&o.plantId===plantId&&o.confirmedOrder&&!o.confirmedOrder.cancelledAt&&clean(o.confirmedOrder.reference).toLowerCase()===clean(order.reference).toLowerCase()&&((order.productId&&o.confirmedOrder.productId)?order.productId===o.confirmedOrder.productId:clean(order.productName).toLowerCase()===clean(o.confirmedOrder.productName).toLowerCase()));
}
