import {PRECIPITATION_ATOMIC_MASSES as ATOMIC} from './chemistry.js';
import {metalShares} from './frachtbilanz-core.js';

export const MAX_WS=4;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const positive=n=>finite(n)&&n>0;
const text=v=>String(v??'').trim();
const missing=v=>v==null||text(v)==='';
const bounded=(n,min,max=Infinity)=>finite(n)&&n>=min&&n<=max;
export function decimal(v){
  if(typeof v==='number')return finite(v)?v:null;
  const s=text(v).replace(',','.');
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return null;
  const n=Number(s);return finite(n)?n:null;
}
export function activeMolarity(product={}){
  const basis=product.basis||'ws';
  if(basis==='ws'){
    const ws=decimal(product.ws);
    return positive(ws)&&ws<=MAX_WS?{ws,feFraction:null,alFraction:null}:null;
  }
  let shares;
  if(basis==='metal'){
    const fe=missing(product.fe)?0:decimal(product.fe),al=missing(product.al)?0:decimal(product.al);
    if(!bounded(fe,0,100)||!bounded(al,0,100))return null;
    shares=metalShares({chemistry:'Eisen-Aluminium-Mischprodukt',fePercent:fe,alPercent:al});
  }else if(basis==='fecl3'){
    const salt=decimal(product.content);
    if(!positive(salt)||salt>100)return null;
    shares=metalShares({chemistry:'Eisen(III)-chlorid',basis:'salt',saltPercent:salt});
  }else if(basis==='al2o3'){
    const oxide=decimal(product.content);
    if(!positive(oxide)||oxide>100)return null;
    shares={fe:0,al:oxide*2*ATOMIC.Al/(2*ATOMIC.Al+3*ATOMIC.O)};
  }
  if(!shares)return null;
  const feFraction=shares.fe/100,alFraction=shares.al/100;
  const ws=1000*(feFraction/ATOMIC.Fe+alFraction/ATOMIC.Al);
  return positive(ws)&&ws<=MAX_WS?{ws,feFraction,alFraction}:null;
}
export function molarComparison(input={}){
  const current=activeMolarity(input.current),alternative=activeMolarity(input.alternative);
  const oldMass=decimal(input.consumption),oldPrice=decimal(input.current?.price),newPrice=decimal(input.alternative?.price);
  const hasMass=bounded(oldMass,0)&&['kg/d','t/a'].includes(input.unit);
  const hasPrices=positive(oldPrice)&&bounded(newPrice,0)&&!missing(input.alternative?.price);
  const rawRatio=current&&alternative?current.ws/alternative.ws:null;
  const ratio=positive(rawRatio)?rawRatio:null;
  const equivalent=ratio!==null&&hasMass?oldMass*ratio:null;
  const rawCostRatio=ratio!==null&&hasPrices?ratio*newPrice/oldPrice:null;
  const costRatio=bounded(rawCostRatio,0)?rawCostRatio:null;
  const safe=n=>finite(n)?n:null;
  return {current,alternative,ratio,unit:input.unit,oldMass:hasMass?oldMass:null,equivalent:safe(equivalent),massSaving:ratio!==null?safe((1-ratio)*100):null,
    costSaving:costRatio!==null?safe((1-costRatio)*100):null,
    oldCost:hasMass&&positive(oldPrice)?safe(oldMass*oldPrice*(input.unit==='t/a'?1000:1)):null,
    newCost:equivalent!==null&&bounded(newPrice,0)?safe(equivalent*newPrice*(input.unit==='t/a'?1000:1)):null,
    breakEven:ratio!==null&&positive(oldPrice)?safe(oldPrice/ratio):null};
}
export function phosphorusPlan(input={}){
  const p=input.phosphorus||{},comparison=molarComparison(input),errors=[],warnings=[];
  const val=(v,label,{min=0,max=Infinity,required=false}={})=>{
    if(missing(v)){if(required)warnings.push(label+' fehlt.');return null;}
    const n=decimal(v);if(!bounded(n,min,max)){errors.push(label+': ungültiger Wert.');return null;}return n;
  };
  const flow=val(p.inletFlow,'Zulaufmenge'),outFlow=p.equalFlow==='yes'?flow:val(p.outletFlow,'Ablaufmenge');
  const inletConcentration=p.inletMode==='load'?null:val(p.inletConcentration,'Pges Zulauf', {required:true});
  const inletLoad=p.inletMode==='load'?val(p.inletLoad,'Pges Zulauffracht',{required:true}):flow!==null&&inletConcentration!==null?flow*inletConcentration/1000:null;
  const target=val(p.target,'Betriebliches P-Ziel',{required:true}),limit=val(p.limit,'Überwachungswert'),actual=val(p.actual,'Aktueller Pges Ablauf');
  const removal=val(p.nonchemical,'Nichtchemische Netto-P-Elimination',{required:true});
  const beta=val(p.beta,'Beta-Faktor',{min:Number.MIN_VALUE,required:true});
  if(outFlow===null)warnings.push('Ablaufmenge angeben oder gleiche Zu- und Ablaufmenge ausdrücklich bestätigen.');
  if(p.inletMode!=='load'&&flow===null)warnings.push('Zulaufmenge für die Konzentrationsumrechnung fehlt.');
  if(limit!==null&&target!==null&&target>limit)errors.push('Betriebliches Ziel liegt über dem eingegebenen Überwachungswert.');
  if(actual!==null&&limit!==null&&actual>limit)warnings.push('Aktueller Ablaufwert liegt über dem eingegebenen Überwachungswert. Messung und betriebliche Situation prüfen.');
  const targetLoad=outFlow!==null&&target!==null?outFlow*target/1000:null;
  const actualLoad=outFlow!==null&&actual!==null?outFlow*actual/1000:null;
  let chemicalLoad=inletLoad!==null&&targetLoad!==null&&removal!==null?inletLoad-targetLoad-removal:null;
  if(chemicalLoad!==null&&!finite(chemicalLoad)){errors.push('P-Bilanz liegt außerhalb des darstellbaren Zahlenbereichs.');chemicalLoad=null;}
  if(chemicalLoad!==null&&chemicalLoad<0){errors.push('P-Bilanz widersprüchlich: Ziel-Ablauffracht und nichtchemische Elimination überschreiten die Zulauffracht.');chemicalLoad=null;}
  const molPerDay=chemicalLoad!==null&&beta!==null&&!errors.length?chemicalLoad*1000/ATOMIC.P*beta:null;
  const productPlan=(product,molar)=>{
    if(!molar||!finite(molPerDay))return null;
    const kg=molPerDay/molar.ws,density=val(product?.density,'Produktdichte',{min:Number.MIN_VALUE}),hours=val(product?.hours,'Aktive Dosierdauer',{min:Number.MIN_VALUE,max:24});
    const price=val(product?.price,'Produktpreis');
    if(!finite(kg)){errors.push('Produktbedarf liegt außerhalb des darstellbaren Zahlenbereichs.');return null;}
    const safe=n=>finite(n)?n:null;
    const litres=density!==null?safe(kg/density):null;
    return {kg,litres,litresHour:litres!==null&&hours!==null?safe(litres/hours):null,feKg:molar.feFraction!==null?safe(kg*molar.feFraction):null,alKg:molar.alFraction!==null?safe(kg*molar.alFraction):null,cost:price!==null?safe(kg*price):null};
  };
  const current=productPlan(input.current,comparison.current),alternative=productPlan(input.alternative,comparison.alternative);
  if(!comparison.current||!comparison.alternative)warnings.push('Für den vollständigen Produktvergleich beide Wirksubstanzen prüfen (größer 0 bis maximal 4 mol/kg).');
  if(!finite(molPerDay)&&molPerDay!==null)errors.push('Molare Fracht liegt außerhalb des darstellbaren Zahlenbereichs.');
  return {errors,warnings,inletLoad,targetLoad,actualLoad,chemicalLoad:errors.length?null:chemicalLoad,molPerDay:errors.length?null:molPerDay,
    feKgPerKgP:beta!==null?beta*ATOMIC.Fe/ATOMIC.P:null,alKgPerKgP:beta!==null?beta*ATOMIC.Al/ATOMIC.P:null,
    current:errors.length?null:current,alternative:errors.length?null:alternative,comparison};
}
export function argumentation(result,{mass=false,cost=false}={}){
  const parts=[];
  // Floor rather than round upward; percentages only, never prices or absolute savings.
  if(mass&&finite(result.massSaving)&&result.massSaving>=1)parts.push('Bis zu '+Math.floor(result.massSaving)+' % geringerer Handelsproduktbedarf*.');
  if(cost&&finite(result.costSaving)&&result.costSaving>=1)parts.push('Bis zu '+Math.floor(result.costSaving)+' % geringere Fällmittelkosten*.');
  if(!parts.length)return '';
  return parts.join('\n')+'\n* Rechnerisches Potenzial bei gleicher molarer Wirksubstanzfracht. Tatsächliche Wirksamkeit und Wirtschaftlichkeit sind im Betriebsversuch nachzuweisen. Weitere Betriebskosten sind nicht berücksichtigt.';
}
export function initialMolarState(plant){
  const parameters=plant?.parameters||{},dosings=(plant?.dosingSystems||[]).filter(d=>d.purpose==='precipitant'),d=dosings.length===1?dosings[0]:null;
  const match=String(d?.consumption||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg\/d|t\/a)$/i);
  const product={name:'',basis:'ws',ws:'',fe:'',al:'',content:'',density:'',hours:'',price:''};
  return {mode:'quick',current:{...product,name:text(d?.productName),density:text(d?.densityKgL)},alternative:{...product},consumption:match?.[1]||'',unit:match?.[2]||'kg/d',
    phosphorus:{inletMode:'concentration',inletFlow:text(parameters.flow),outletFlow:'',equalFlow:'',inletConcentration:text(parameters.pIn),inletLoad:'',actual:text(parameters.pOut),target:text(parameters.pTarget),limit:'',nonchemical:'',beta:''},massArgument:false,costArgument:false};
}
export function normalizeMolarState(value,plant){
  const base=initialMolarState(plant);
  if(!value||typeof value!=='object')return base;
  return {...base,...value,current:{...base.current,...value.current},alternative:{...base.alternative,...value.alternative},phosphorus:{...base.phosphorus,...value.phosphorus}};
}
