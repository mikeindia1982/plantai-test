import {molarComparison,argumentation} from './molar-comparison-core.js';
import {trialPlan} from './visit-trials.js';
// Deprecated placeholder retained for compatibility; never used as a mail destination.
const INTERNAL_REQUEST_EMAIL = "einkauf@firma.local";
export const REQUEST_STATUSES={draft:'Entwurf',prepared:'E-Mail-Vorlage vorbereitet',requested:'Versand manuell bestätigt',cancelled:'Zurückgezogen'};
const clean=value=>String(value??'').trim();
const sameName=(a,b)=>Boolean(clean(a)&&clean(a).toLocaleLowerCase('de-DE')===clean(b).toLocaleLowerCase('de-DE'));
export function validRequestEmail(value){const email=clean(value);return email.length<=254&&/^[a-zA-Z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(email)&&!/[?&#%]/.test(email)&&!/(?:\.local|\.invalid|\.example|\.test)$/i.test(email);}
export function requestRecipient(profile,type){const email=clean(type==='offer'?profile?.offerRequestEmail:profile?.orderRequestEmail);return validRequestEmail(email)?email:'';}
const REQUEST_TYPES = {
  offer: { key: "offer", label: "Angebot anfordern", intro: "bitte bearbeitet folgende interne Angebotsanfrage." },
  order: { key: "order", label: "Bestellung anfordern", intro: "bitte bearbeitet folgende interne Bestellanforderung." }
};
const URGENCIES = ["Standard", "Dringend", "Sofort"];

function makeId(){
  return typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():`id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
}

function normalizeRequestPosition(position={}){
  return {
    id: position.id||makeId(),
    productId: String(position.productId||"").trim(),
    productName: String(position.productName||"").trim(),
    productType: position.productType==="technical"?"technical":"chemical",
    packageSize: position.productType==="technical"?"":String(position.packageSize||"").trim(),
    productImageUrl: String(position.productImageUrl||"").trim(),
    quantity: Number(position.quantity)||0
  };
}

function validateRequestPosition(position={}){
  const errors=[];
  if(!position.productId)errors.push("Produkt fehlt.");
  if(!position.productName)errors.push("Produktname fehlt.");
  if(!Number.isFinite(Number(position.quantity))||Number(position.quantity)<1||!Number.isInteger(Number(position.quantity)))errors.push("Die Anzahl muss eine ganze Zahl ab 1 sein.");
  if(position.productType==="chemical"&&!String(position.packageSize).trim())errors.push("Gebindegröße ist bei chemischen Produkten erforderlich.");
  if(position.productType==="technical"&&String(position.packageSize).trim())errors.push("Gebindegröße darf bei technischen Produkten nicht angegeben werden.");
  return {valid:errors.length===0,errors};
}

function formatRequestSubject(type, plantName="Kläranlage"){
  const request = REQUEST_TYPES[type]||REQUEST_TYPES.order;
  return `${request.label} – ${plantName}`;
}

function formatRequestBody({type,plant={},urgency="Standard",desiredDate="",remark="",positions=[],requestId="",purpose="regular",trial=null,argument=""}={}){
  const request = REQUEST_TYPES[type]||REQUEST_TYPES.order;
  const plantName = plant.master?.name||"Kläranlage";
  const operator = plant.operator?.name||"nicht hinterlegt";
  const location = [plant.address?.postalCode, plant.address?.city].filter(Boolean).join(" ")||"nicht hinterlegt";
  const plantId = plant.master?.internalNumber||"nicht hinterlegt";
  const lines = [];
  lines.push("Hallo,");
  lines.push("");
  lines.push(request.intro.charAt(0).toUpperCase()+request.intro.slice(1));
  if(requestId)lines.push("Anfrage-ID: "+requestId);
  if(type==="offer")lines.push("Anfrageart: "+(purpose==="trial"?"Betriebsversuch":"Reguläres Angebot"));
  lines.push("");
  lines.push("Anlage: " + plantName);
  lines.push("Betreiber: " + operator);
  lines.push("Standort: " + location);
  lines.push("Anlagen-ID: " + plantId);
  lines.push("Dringlichkeit: " + (urgency||"Standard"));
  if(desiredDate) lines.push("Gewünschter Termin: " + desiredDate);
  lines.push("");
  lines.push("Positionen:");
  lines.push("");
  positions.forEach((position,index)=>{
    lines.push(`${index+1}. ${position.productName}`);
    if(position.productType==="chemical"){
      lines.push(`Gebindegröße: ${position.packageSize}`);
    }
    lines.push(`Anzahl: ${position.quantity}${position.productType==="technical"?" Stück":""}`);
    if(position.productType==="technical"){
      lines.push(" ");
    }
    if(position.productType==="chemical"){
      lines.push(" ");
    }
  });
  if(type==="offer"&&purpose==="trial"&&trial){
    lines.push("Betriebsversuch (rechnerische Planung):",`Produkt: ${trial.product}`,`Mindestdauer: ${trial.days} Tage`, `Anzufragende Planmenge: ${new Intl.NumberFormat("de-DE",{maximumFractionDigits:2}).format(trial.kg)} kg Handelsprodukt`, "Gebinde / Liefermenge bitte abstimmen.","");
  }
  if(type==="offer"&&argument){lines.push("Optionale Verkaufsargumentation zur Prüfung:",argument,"");}
  if(remark) {
    lines.push("Bemerkung:");
    lines.push(remark);
    lines.push("");
  }
  lines.push("Viele Grüße");
  return lines.join("\r\n");
}

function buildRequestMail(options={}){
  const {type,plant={},recipient='',profile={}}=options;
  return {
    to:validRequestEmail(recipient)?clean(recipient):requestRecipient(profile,type),
    subject:formatRequestSubject(type,plant.master?.name||"Kläranlage"),
    body:formatRequestBody(options)
  };
}
export function normalizeRequestRecord(value={}){
  const source=value&&typeof value==='object'?value:{};
  return {id:clean(source.id)||makeId(),type:source.type==='order'?'order':'offer',purpose:source.type==='order'?'regular':source.purpose==='trial'?'trial':'regular',
    status:Object.hasOwn(REQUEST_STATUSES,source.status)?source.status:'draft',
    positions:Array.isArray(source.positions)?source.positions.map(normalizeRequestPosition):[],
    urgency:URGENCIES.includes(source.urgency)?source.urgency:'Standard',desiredDate:clean(source.desiredDate),remark:clean(source.remark),
    trialVisitId:clean(source.trialVisitId),massArgument:source.massArgument===true,costArgument:source.costArgument===true,
    followUpDate:clean(source.followUpDate),employee:clean(source.employee),createdAt:clean(source.createdAt),updatedAt:clean(source.updatedAt),preparedAt:clean(source.preparedAt),requestedAt:clean(source.requestedAt),cancelledAt:clean(source.cancelledAt),
    snapshot:source.snapshot&&typeof source.snapshot==='object'?source.snapshot:null,
    history:Array.isArray(source.history)?source.history.filter(x=>x&&Object.hasOwn(REQUEST_STATUSES,x.status)).map(x=>({status:x.status,at:clean(x.at),employee:clean(x.employee)})):[]
  };
}
export function normalizeRequestRecords(value){return Array.isArray(value)?value.filter(x=>x&&typeof x==='object').map(normalizeRequestRecord):[];}
export function requestTrial(plant,visitId,positions){
  const visit=(plant?.visits||[]).find(v=>v.id===visitId),trial=visit?.trials?.trial;
  const plan=trial?trialPlan(trial):null;
  if(!trial||!clean(trial.product)||!plan||!Number.isFinite(plan.kg)||plan.kg<=0||!['planned','agreed','active'].includes(trial.status))return null;
  if(positions&&!positions.some(p=>p.productType==='chemical'&&sameName(p.productName,trial.product)))return null;
  return {visitId:visit.id,product:clean(trial.product),days:plan.days,kg:plan.kg};
}
export function eligibleArgument(record,comparison){
  if(record.type!=='offer'||!comparison||!clean(comparison.alternative?.name)||!record.positions?.some(p=>p.productType==='chemical'&&sameName(p.productName,comparison.alternative.name)))return '';
  const argument=argumentation(molarComparison(comparison),{mass:record.massArgument===true,cost:record.costArgument===true});
  return argument?'Für das Alternativprodukt '+clean(comparison.alternative.name)+':\n'+argument:'';
}
export function prepareRequest(record,{plant,profile,comparison,employee='',now=new Date().toISOString()}={}){
  const r=normalizeRequestRecord(record),errors=[];
  if(r.status!=='draft')errors.push('Nur ein Entwurf kann neu vorbereitet werden.');
  const recipient=requestRecipient(profile,r.type);
  if(!recipient)errors.push('Bitte eine gültige interne Empfängeradresse im Mitarbeiterprofil hinterlegen.');
  if(!r.positions.length||r.positions.some(p=>!validateRequestPosition(p).valid))errors.push('Mindestens eine vollständige Produktposition ist erforderlich.');
  const trial=r.type==='offer'&&r.purpose==='trial'?requestTrial(plant,r.trialVisitId,r.positions):null;
  if(r.purpose==='trial'&&!trial)errors.push('Bitte einen gültigen Betriebsversuch mit passendem Produkt und berechneter Planmenge wählen.');
  const argument=eligibleArgument(r,comparison);
  if(r.type==='offer'&&r.massArgument&&!eligibleArgument({...r,costArgument:false},comparison))errors.push('Kein passendes positives Mengenpotenzial. Vergleich prüfen oder Auswahl abwählen.');
  if(r.type==='offer'&&r.costArgument&&!eligibleArgument({...r,massArgument:false},comparison))errors.push('Kein passendes positives Kostenpotenzial. Vergleich prüfen oder Auswahl abwählen.');
  if(errors.length)return {errors,record:null};
  const mail=buildRequestMail({...r,plant,recipient,requestId:r.id,purpose:r.purpose,trial,argument});
  const next={...r,employee:r.employee||employee,createdAt:r.createdAt||now,updatedAt:now,preparedAt:now,status:'prepared',snapshot:{mail,trial,argument,calculatedAt:comparison?.savedAt||'',plantName:clean(plant?.master?.name)},history:[...r.history,{status:'prepared',at:now,employee}]};
  return {errors:[],record:next};
}
export function transitionRequest(record,status,{employee='',now=new Date().toISOString()}={}){
  const r=normalizeRequestRecord(record);
  const allowed={draft:['cancelled'],prepared:['requested','cancelled'],requested:['cancelled'],cancelled:[]};
  if(!allowed[r.status].includes(status))return null;
  return {...r,status,updatedAt:now,requestedAt:status==='requested'?now:r.requestedAt,cancelledAt:status==='cancelled'?now:r.cancelledAt,history:[...r.history,{status,at:now,employee}]};
}

export {INTERNAL_REQUEST_EMAIL, REQUEST_TYPES, URGENCIES, normalizeRequestPosition, validateRequestPosition, formatRequestSubject, formatRequestBody, buildRequestMail};
