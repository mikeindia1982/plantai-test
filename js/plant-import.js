import {GERMAN_STATES,germanStateCode,suggestedStateFromCoordinates} from "./plant-region.js";

const key=value=>String(value??"").trim().toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").replace(/[^a-z0-9]/g,"");
export const IMPORT_FIELDS=[
  ["name","Anlagenname","Kläranlagenname","Kläranlage","Name","plant_name","facility"],
  ["latitude","Breitengrad","Latitude","Lat"],["longitude","Längengrad","Longitude","Lng","Lon"],
  ["type","Anlagentyp","Anlagenart","Plant type"],["capacity","Ausbaugröße","Einwohnerwerte","EW","Capacity PE"],["state","Bundesland","State","Region"],["country","Land","Country"],
  ["street","Straße Anlage","Straße","Street"],["postalCode","PLZ Anlage","PLZ","Postleitzahl","Postal code"],["city","Ort Anlage","Ort","Stadt","City"],
  ["operator","Betreiber","Zweckverband","Operator"],["customerName","Kundenname","Customer"],
  ["customerNumber","Kundennummer","Customer number"],["externalId","Anlagen-ID","Anlagennummer","External ID"],
  ["contact","Ansprechpartner","Kontaktperson","Contact"],["email","Kläranlage Email","Klaeranlage_Email","E-Mail","Email"],
  ["municipalEmail","Kommune Email","Kommune_Email"],["phone","Telefon","Phone"],
  ["representative","Betreuer","Vertriebsmitarbeiter"],["lastOrder","Letzte Bestellung","Letzte_Bestellung"],
  ["notes","Kommentar","Notizen","Bemerkung"],["status","Kundenstatus","Customer status"]
];
const aliases=new Map(IMPORT_FIELDS.flatMap(([field,...names])=>[field,...names].map(name=>[key(name),field])));
const labels=new Map(GERMAN_STATES.map(([code,name])=>[code,name]));
export const IMPORT_STATUSES=[["unclassified","Nicht klassifiziert"],["existing","Bestandskunde"],["target","Zielkunde"]];
export function suggestMapping(headers){
  const used=new Set();
  return headers.map(header=>{const field=aliases.get(key(header))||"";if(used.has(field))return "";used.add(field);return field;});
}
function customerStatus(value){
  const v=key(value);
  if(["existing","bestandskunde","kunde","kunden","ja"].includes(v))return "existing";
  if(["target","zielkunde","keinkunde","keinekunden","interessent","nein","nichtkunde"].includes(v))return "target";
  return "unclassified";
}
export function sheetDefaults(name){
  const normalized=key(name);
  const state=GERMAN_STATES.find(([,label,...variants])=>[label,...variants.filter(v=>v.length>2)].some(v=>normalized.startsWith(key(v))))?.[0]||"";
  return {state,status:normalized.includes("keinekunden")?"target":normalized.endsWith("kunden")?"existing":"unclassified"};
}
function coord(value){
  const s=String(value??"").trim().replace(",",".");
  return /^[-+]?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;
}
function position(address){
  const lat=coord(address?.latitude),lng=coord(address?.longitude);
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?[lat,lng]:null;
}
function distance(a,b){
  const rad=Math.PI/180;
  const h=Math.sin((a[0]-b[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((a[1]-b[1])*rad/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
function dateValue(value,date1904){
  const s=String(value||"").trim();if(!s)return "";
  let iso=s;
  if(/^\d+(\.\d+)?$/.test(s)&&Number(s)>0&&Number(s)<100000){
    const serial=Math.floor(Number(s));
    if(!date1904&&serial===60)return "";
    const base=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,serial<60?31:30);
    iso=new Date(base+Math.floor(Number(s))*86400000).toISOString().slice(0,10);
  }else if(/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(s)){
    const [day,month,year]=s.split(".");iso=year+"-"+month.padStart(2,"0")+"-"+day.padStart(2,"0");
  }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return "";
  const d=new Date(iso+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:"";
}
const isGerman=value=>["","de","deu","deutschland","germany"].includes(key(value));
function duplicate(candidate,other){
  const a=position(candidate.address),b=position(other.address);
  if(a&&b&&distance(a,b)<=100)return true;
  if(candidate.importMeta.externalId&&candidate.importMeta.externalId===other.importMeta?.externalId&&candidate.importMeta.file===other.importMeta?.file)return true;
  if(key(candidate.master.name)!==key(other.master?.name))return false;
  if(a&&b)return false;
  const postcode=key(candidate.address.postalCode),otherPostcode=key(other.address?.postalCode);
  return !postcode||!otherPostcode||postcode===otherPostcode;
}
export function preparePlantImport({sheets,config,plants=[],boundaries,file,decisions={}}){
  const results=[],accepted=[];
  for(const [index,sheet] of sheets.entries()){
    const settings=config[index];if(!settings?.enabled)continue;
    const mapped=settings.mapping.filter(Boolean);
    if(!mapped.includes("name")||new Set(mapped).size!==mapped.length)throw Error("Bitte Spaltenzuordnung prüfen: Anlagenname erforderlich, jedes Feld nur einmal.");
    for(const row of sheet.rows.slice(1)){
      const values=Object.fromEntries(settings.mapping.flatMap((field,col)=>field?[[field,String(row.values[col]??"").trim()]]:[]));
      const id=index+":"+row.number;
      const errors=[],warnings=[];
      if(!values.name)errors.push("Anlagenname fehlt");
      if(Object.values(values).some(v=>v.length>2048))errors.push("Feld länger als 2.048 Zeichen");
      const address={street:values.street||"",postalCode:values.postalCode||"",city:values.city||"",country:values.country||"Deutschland",latitude:values.latitude||"",longitude:values.longitude||"",state:""};
      const gps=position(address);
      if((address.latitude||address.longitude)&&!gps)errors.push("Koordinaten ungültig oder unvollständig");
      if(gps){address.latitude=String(gps[0]);address.longitude=String(gps[1]);}
      const germany=isGerman(address.country);
      if(germany&&/^\d{1,5}$/.test(address.postalCode))address.postalCode=address.postalCode.padStart(5,"0");
      const explicit=values.state?germanStateCode(values.state):settings.state||"";
      const suggested=germany&&gps?suggestedStateFromCoordinates(boundaries,...gps):null;
      let state=germany?(explicit||suggested||"unknown"):"unknown";
      let needsReview=germany&&((explicit==="unknown")||(gps&&explicit&&explicit!==suggested)||(gps&&!explicit&&!suggested));
      if(needsReview&&Object.hasOwn(decisions,id)){state=decisions[id];needsReview=false;}
      if(needsReview)warnings.push("Bundesland prüfen: Quelle "+(labels.get(explicit)||values.state||"offen")+", GPS "+(labels.get(suggested)||"nicht eindeutig"));
      else if(state==="unknown")warnings.push("Bundesland nicht zugeordnet");
      address.state=labels.get(state)||"";
      const lastOrder=dateValue(values.lastOrder,sheet.date1904);
      if(values.lastOrder&&!lastOrder)warnings.push("Bestelldatum nicht erkannt (Original bleibt erhalten)");
      const contacts=[];
      if(values.contact||values.email||values.phone)contacts.push({name:values.contact||"Kläranlage",role:"",email:values.email||"",phone:values.phone||"",mobile:"",department:"",preferred:"",notes:""});
      if(values.municipalEmail&&values.municipalEmail!==values.email)contacts.push({name:"Kommune",role:"",email:values.municipalEmail,phone:"",mobile:"",department:"",preferred:"",notes:""});
      const type=({kommunal:"municipal",municipal:"municipal",industriell:"industrial",industrial:"industrial",mischanlage:"mixed",mixed:"mixed"})[key(values.type)]||"other";
      const capacityText=String(values.capacity||"").replace(/\s/g,"");
      const capacity=/^\d{1,3}(?:\.\d{3})+$/.test(capacityText)?capacityText.replace(/\./g,""):capacityText;
      const plant={master:{name:values.name||"",type,capacityPE:/^\d+$/.test(capacity)?capacity:"",mainProcess:"",notes:values.notes||""},address,operator:{name:values.operator||"",customerNumber:values.customerNumber||""},contacts,
        importMeta:{storage:"compact",file,sheet:sheet.name,row:row.number,customerStatus:values.status?customerStatus(values.status):settings.status||"unclassified",customerName:values.customerName||"",representative:values.representative||"",lastOrderDate:lastOrder,lastOrderOriginal:lastOrder?"":values.lastOrder||"",externalId:values.externalId||"",sourceState:values.state||labels.get(settings.state)||"",gpsState:labels.get(suggested)||""}};
      const match=!errors.length&&[...plants,...accepted].find(other=>duplicate(plant,other));
      const status=errors.length?"invalid":match?"duplicate":needsReview?"review":"ready";
      if(match)warnings.push("Mögliche Dublette: "+match.master.name);
      if(status==="ready")accepted.push(plant);
      results.push({id,plant,status,errors,warnings,explicit,suggested});
    }
  }
  return results;
}
export function compactImportedPlant(plant,id,now){
  const opportunity=id+"-initial";
  const nonempty=object=>Object.fromEntries(Object.entries(object).filter(([,v])=>v!==""));
  return {...plant,master:{...nonempty(plant.master),mainProcess:""},address:nonempty(plant.address),operator:nonempty(plant.operator),contacts:plant.contacts.map(nonempty),importMeta:nonempty(plant.importMeta),id,schemaVersion:7,createdAt:now,updatedAt:now,access:{},parameters:{},visits:[],actions:[],communications:[],dosingSystems:[],tankSystems:[],productRequests:[],salesContracts:[],salesPipeline:{activeOpportunityId:opportunity,opportunities:[{id:opportunity,title:"Hauptchance",createdAt:now,updatedAt:now}]}};

}
