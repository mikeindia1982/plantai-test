// R27: conservative, day-resolution inventory forecast. No live telemetry.
export const SUPPLY_DEFAULTS={schemaVersion:2,confirmed:false,productName:'',consumptionMode:'',doseUnit:'lh',currentDose:'',doseDate:'',operatingHoursPerDay:'',flowM3Day:'',currentStock:'',stockUnit:'l',stockDate:'',stockBasis:'amount',capacity:'',tankId:'',minimumStock:'',leadDays:'',safetyDays:'',typicalOrderQuantity:'',densityOverrideKgL:'',operationDaysPerYear:'',deliveryIds:[],updatedAt:''};
const clean=v=>String(v??'').trim();
export function decimal(v){const s=clean(v).replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null;}
const positive=v=>{const n=decimal(v);return n>0?n:null;};
export function localDay(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function day(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(clean(v)))return null;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n/86400000:null;}
function plusDays(v,n){const d=day(v);if(d===null||!Number.isFinite(n)||Math.abs(n)>365000)return null;return new Date((d+Math.max(0,Math.floor(n)))*86400000).toISOString().slice(0,10);}
const productKey=v=>clean(v).toLocaleLowerCase('de-DE');
export function normalizeSupply(raw={}){
  const r=raw&&typeof raw==='object'?raw:{};
  // Legacy defaults (24 h, 5+3 days) were not confirmed. Retain observations,
  // but make the calculation contingent on an explicit new confirmation.
  return {...SUPPLY_DEFAULTS,...r,schemaVersion:2,confirmed:r.schemaVersion===2&&r.confirmed===true,deliveryIds:Array.isArray(r.deliveryIds)?[...new Set(r.deliveryIds.filter(v=>typeof v==='string'&&v))]:[]};
}
export function eligibleDeliveries(plant,dosing,offers=[]){
  const name=productKey(dosing?.productName);if(!name)return [];
  return offers.filter(o=>o&&o.plantId===plant.id&&o.status==='delivered'&&o.confirmedOrder&&!o.confirmedOrder.cancelledAt&&productKey(o.confirmedOrder.productName)===name&&positive(o.actualDeliveredKg)!==null&&day(o.deliveredAt)!==null).map(o=>({id:o.id,date:o.deliveredAt,kg:positive(o.actualDeliveredKg),reference:clean(o.confirmedOrder.reference)})).filter(o=>o.id);
}
export function calculateSupply(plant,dosing,raw,{today=localDay(),deliveries=[],conflict=false}={}){
  const s=normalizeSupply(raw),errors=[],warnings=[],unit=s.stockUnit==='kg'?'kg':'l',now=day(today),stockDay=day(s.stockDate),doseDay=day(s.doseDate);
  const density=positive(s.densityOverrideKgL)||(!clean(s.densityOverrideKgL)?positive(dosing?.densityKgL):null);
  const tank=s.tankId?(plant?.tankSystems||[]).find(t=>String(t.id)===s.tankId):null;
  const capacity=positive(s.capacity),nominalLitres=tank?positive(tank.volume):positive(dosing?.tankVolume);
  const nominal=nominalLitres===null?null:unit==='l'?nominalLitres:density===null?null:nominalLitres*density;
  let litres=null,kg=null;
  const dose=decimal(s.currentDose),hours=decimal(s.operatingHoursPerDay);
  if(!s.confirmed)errors.push('Eingaben prüfen und ausdrücklich bestätigen.');
  if(!productKey(dosing?.productName)||productKey(s.productName)!==productKey(dosing?.productName))errors.push('Produktbezug bestätigen; bei Produktwechsel Bestand und Verbrauch neu erfassen.');
  if(dosing?.status&&dosing.status!=='active')errors.push('Dosierstation nicht in Betrieb.');
  if(conflict)errors.push('Lager oder Lieferung mehrfach zugeordnet. Gemeinsamen Gesamtverbrauch einmal erfassen.');
  if(s.tankId&&(!tank||tank.status&&tank.status!=='active'))errors.push('Zugeordnetes Lager fehlt oder ist nicht in Betrieb.');
  if(s.tankId&&tank?.medium&&productKey(tank.medium)!==productKey(dosing?.productName))warnings.push('Tankmedium und Produktbezeichnung abgleichen.');
  if(clean(s.densityOverrideKgL)&&density===null)errors.push('Ungültige Produktdichte.');
  if(dose===null)errors.push('Tatsächlicher Verbrauch fehlt.');
  else if(s.consumptionMode==='measured'){
    if(s.doseUnit==='ld')litres=dose;else if(s.doseUnit==='kgd')kg=dose;else errors.push('Gemessenen Tagesverbrauch in L/d oder kg/d angeben.');
  }else if(s.consumptionMode==='continuous'||s.consumptionMode==='demand'){
    if(s.doseUnit==='lh'){
      if(s.consumptionMode==='continuous')litres=dose*24;
      else if(hours!==null&&hours<=24)litres=dose*hours;else errors.push('Mittlere aktive Dosierzeit 0–24 h/d angeben.');
    }else if(s.doseUnit==='mlm3'){
      const flow=positive(s.flowM3Day);if(flow!==null)litres=dose*flow/1000;else errors.push('Tatsächlichen mittleren Tagesdurchfluss bestätigen.');
    }else if(s.doseUnit==='kgd')kg=dose;else if(s.doseUnit==='ld')litres=dose;else errors.push('Dosiseinheit prüfen.');
  }else errors.push('Verbrauchsbasis wählen.');
  if(litres!==null&&density!==null)kg=litres*density;
  if(kg!==null&&litres===null&&density!==null)litres=kg/density;
  let value=unit==='kg'?kg:litres;
  if(!Number.isFinite(value)){value=null;errors.push('Verbrauch nicht in Bestandseinheit umrechenbar; Dichte oder Einheit prüfen.');}
  if(doseDay===null||now===null||doseDay>now)errors.push('Gültigen Verbrauchsstichtag angeben.');
  if(stockDay===null||now===null||stockDay>now)errors.push('Gültigen Bestandsstichtag angeben.');
  if(doseDay!==null&&stockDay!==null&&doseDay>stockDay)errors.push('Bestand bei neuer Verbrauchsbasis erneut erfassen.');
  if(now!==null&&doseDay!==null&&now-doseDay>30)warnings.push('Verbrauchsdaten älter als 30 Tage.');
  if(now!==null&&stockDay!==null&&now-stockDay>30)warnings.push('Bestandsdaten älter als 30 Tage; vor Bestellung aktualisieren.');
  if(capacity===null)errors.push('Nutzbares Lagervolumen / Lagermenge ausdrücklich angeben.');
  if(capacity!==null&&nominal!==null&&capacity>nominal)errors.push('Nutzbare Kapazität überschreitet dokumentierte Nennkapazität.');
  const rawStock=decimal(s.currentStock);
  let stock=s.stockBasis==='percent'?(rawStock!==null&&rawStock<=100&&capacity!==null?rawStock/100*capacity:null):rawStock;
  if(stock===null)errors.push('Bestand oder Füllstand (0–100 %) fehlt / ungültig.');
  if(s.stockBasis==='percent'&&capacity===null)stock=null;
  if(stock!==null&&capacity!==null&&stock>capacity)errors.push('Bestand überschreitet nutzbare Kapazität.');
  const minimum=decimal(s.minimumStock),lead=decimal(s.leadDays),safety=decimal(s.safetyDays);
  if(minimum===null||lead===null||safety===null)errors.push('Mindestbestand, Lieferzeit und zusätzliche Sicherheitszeit ausdrücklich angeben (0 zulässig).');
  if(minimum!==null&&capacity!==null&&minimum>capacity)errors.push('Mindestbestand überschreitet Lagerkapazität.');
  const selected=new Set(s.deliveryIds),available=new Map(deliveries.map(d=>[d.id,d]));
  if(stockDay!==null&&deliveries.some(d=>day(d.date)>stockDay&&day(d.date)<=now&&!selected.has(d.id)))errors.push('Neue passende Lieferung nach Bestandsstichtag: bitte Lagerzuordnung bestätigen oder aktuellen Bestand erfassen.');
  const movements=[];
  for(const id of selected){
    const d=available.get(id);
    if(!d){errors.push('Zugeordnete Lieferung fehlt oder wurde geändert. Bestand abgleichen.');continue;}
    const at=day(d.date);
    if(at===null||at>now){errors.push('Ungültiges Lieferdatum.');continue;}
    if(stockDay!==null&&at<=stockDay){warnings.push('Lieferung am/vor Bestandsstichtag nicht addiert.');continue;}
    const amount=unit==='kg'?positive(d.kg):density!==null&&positive(d.kg)!==null?d.kg/density:null;
    if(amount===null||!Number.isFinite(amount)){errors.push('Liefermenge nicht in Bestandseinheit umrechenbar.');continue;}
    movements.push({at,amount});
  }
  movements.sort((a,b)=>a.at-b.at);
  let estimatedStock=null,deliveryTotal=0,daysToReorder=null,daysToEmpty=null,orderDate=null,emptyDate=null,freeOnArrival=null,arrivalDate=null,reorderLevel=null,orderFits=null,level='gray',label='Prognose unvollständig';
  const typical=clean(s.typicalOrderQuantity)?positive(s.typicalOrderQuantity):null;
  if(clean(s.typicalOrderQuantity)&&typical===null)errors.push('Typische Bestellmenge muss positiv sein.');
  if(value!==null&&value>=0&&minimum!==null&&lead!==null&&safety!==null){
    const v=minimum+value*(lead+safety);if(Number.isFinite(v))reorderLevel=v;else errors.push('Bestellpunkt außerhalb Zahlenbereich.');
  }
  if(reorderLevel!==null&&capacity!==null&&reorderLevel>capacity)warnings.push('Bestellpunkt liegt über Lagerkapazität. Lieferzeit/Reserve und Versorgungskonzept prüfen.');
  if(!errors.length&&stock!==null&&value!==null){
    let balance=stock,at=stockDay;
    for(const move of movements){
      balance-=value*(move.at-at);
      if(balance<0){errors.push('Rechnerischer Leerstand vor dokumentierter Lieferung; Bestand neu erfassen.');break;}
      balance+=move.amount;deliveryTotal+=move.amount;at=move.at;
      if(balance>capacity){errors.push('Rechnerische Überfüllung bei Lieferung; Bestand neu erfassen.');break;}
    }
    if(!errors.length){
      balance-=value*(now-at);
      estimatedStock=Math.max(0,balance);
      if(balance<0)warnings.push('Rechnerischer Leerstand seit dem letzten Bestandsstichtag; tatsächlichen Bestand sofort prüfen.');
      if(value===0){label='Kein aktueller Verbrauch';level='gray';}
      else{
        daysToReorder=(estimatedStock-reorderLevel)/value;daysToEmpty=estimatedStock/value;
        orderDate=plusDays(today,daysToReorder);emptyDate=plusDays(today,daysToEmpty);
        // Use the earlier displayed calendar day for conservative free-capacity checks.
        const arrivalOffset=Math.max(0,Math.floor(daysToReorder))+Math.floor(lead);
        arrivalDate=plusDays(today,arrivalOffset);
        const projected=Math.max(0,estimatedStock-value*arrivalOffset);
        freeOnArrival=capacity-projected;
        orderFits=typical===null?null:typical<=freeOnArrival;
        if(!orderFits&&typical!==null)warnings.push('Typische Bestellmenge passt rechnerisch nicht in das Lager zum Liefertermin.');
        if(daysToEmpty<lead)warnings.push('Rechnerische Reichweite kürzer als Lieferzeit. Betreiber kontaktieren.');
        level=estimatedStock<=0||daysToReorder<=0?'red':daysToReorder<=3?'orange':daysToReorder<=10?'yellow':'green';
        label=estimatedStock<=0?'Rechnerisch leer':daysToReorder<=0?'Bestellpunkt erreicht':daysToReorder<=3?'Sehr zeitnah bestellen':daysToReorder<=10?'Bestellung vorbereiten':'Versorgung im Plan';
      }
    }
  }
  const annualDays=decimal(s.operationDaysPerYear),annual=annualDays!==null&&annualDays<=366&&value!==null?value*annualDays:null;
  if(clean(s.operationDaysPerYear)&&(annualDays===null||annualDays>366))warnings.push('Betriebstage pro Jahr prüfen.');
  return {value,unit,liters:litres,kg,density,stock,capacity,nominal,estimatedStock,minimum,lead,safety,reorderLevel:errors.length?null:reorderLevel,daysToReorder,daysToEmpty,orderDate,emptyDate,arrivalDate,freeOnArrival,orderFits,deliveryTotal,annual,errors,warnings,level,label,reason:errors.join(' · ')};
}
