// R23: visit-linked jar test, sample tracking and full-scale trial planning.
const text=value=>String(value??"");
const clean=value=>text(value).trim();
const object=value=>value&&typeof value==="object"?value:{};
const readKeys=(value,keys)=>Object.fromEntries(keys.map(key=>[key,text(object(value)[key])]));
export const SAMPLE_IDS=["blank","a","b","c","d","e"];
export const sampleLabel=id=>id==="blank"?"Nullprobe":"Produktprobe "+String(id).toUpperCase();
export const sampleKeys=["product","dose","unit","ph","floc","size","stability","settling","clarity","notes"];
export const labKeys=["status","biologyMl","effluentMl","sampleLocation","dropsPerMl","best","pType","pMethod","pBlank","pBest","pComparable","notes"];
export const shipmentKeys=["status","sampleId","sampledAt","shippedAt","receivedAt","reference","notes"];
export const trialKeys=["status","product","sludgeAge","dailyKg","reservePercent","startDate","notes"];
export function normalizeVisitTrials(value={}){
  const source=object(value),lab=object(source.lab);
  return {
    lab:{...readKeys(lab,labKeys),biologyMl:text(lab.biologyMl??"200"),effluentMl:text(lab.effluentMl??"200"),
      samples:Object.fromEntries(SAMPLE_IDS.map(id=>[id,{...readKeys(lab.samples?.[id],sampleKeys),unit:id==="blank"?"":text(lab.samples?.[id]?.unit??"drops")}]))},
    shipment:readKeys(source.shipment,shipmentKeys),
    trial:readKeys(source.trial,trialKeys)
  };
}
export function decimal(value){
  const s=clean(value).replace(",",".");
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return null;
  const n=Number(s);return Number.isFinite(n)?n:null;
}
export function phosphorComparison(lab){
  if(!["Pges","PO4-P"].includes(lab.pType)||!clean(lab.pMethod)||lab.pComparable!=="yes"||!SAMPLE_IDS.slice(1).includes(lab.best)||!clean(lab.samples?.[lab.best]?.product))return null;
  const before=decimal(lab.pBlank),after=decimal(lab.pBest);
  if(before===null||before<=0||after===null)return null;
  const percent=(before-after)/before*100;
  return Number.isFinite(percent)?{before,after,percent}:null;
}
export function trialPlan(trial){
  const age=decimal(trial.sludgeAge);
  if(age===null||age<=0)return null;
  const days=Math.ceil(age*3);
  if(!Number.isSafeInteger(days)||days<=0)return null;
  const daily=decimal(trial.dailyKg),reserve=clean(trial.reservePercent)===""?0:decimal(trial.reservePercent);
  const kg=daily!==null&&daily>0&&reserve!==null?daily*days*(1+reserve/100):null;
  return {days,kg:Number.isFinite(kg)&&kg!==null?kg:null,reserve};
}
const esc=value=>text(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const fmt=value=>new Intl.NumberFormat("de-DE",{maximumFractionDigits:2}).format(value);
const statuses={lab:[["","Nicht dokumentiert"],["planned","Geplant"],["performed","Durchgeführt"],["skipped","Nicht durchgeführt"]],shipment:[["","Nicht dokumentiert"],["planned","Geplant"],["sampled","Probe entnommen"],["shipped","Versandt (bestätigt)"],["received","Im Labor eingegangen (bestätigt)"],["evaluated","Ausgewertet"]],trial:[["","Nicht dokumentiert"],["planned","In Vorbereitung"],["agreed","Vereinbart"],["active","Läuft"],["completed","Abgeschlossen"],["cancelled","Abgebrochen"]]};
const statusLabel=(key,id)=>statuses[key].find(x=>x[0]===id)?.[1]||id;
const field=(name,label,value,attrs="")=>'<label class="field-label">'+esc(label)+'<input name="'+esc(name)+'" value="'+esc(value)+'" '+attrs+'></label>';
const num=(name,label,value)=>field(name,label,value,'inputmode="decimal"');
const select=(name,label,value,options)=>'<label class="field-label">'+esc(label)+'<select name="'+esc(name)+'">'+options.map(([id,label])=>'<option value="'+esc(id)+'"'+(value===id?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select></label>';
const area=(name,label,value)=>'<label class="field-label span-2">'+esc(label)+'<textarea name="'+esc(name)+'" rows="2">'+esc(value)+'</textarea></label>';
const visualChoices=[["","Nicht beurteilt"],["poor","Schwach"],["medium","Mittel"],["good","Gut"],["very-good","Sehr gut"]];
const sizeChoices=[["","Nicht beurteilt"],["small","Klein"],["medium","Mittel"],["large","Groß"]];
const speedChoices=[["","Nicht beurteilt"],["slow","Langsam"],["medium","Mittel"],["fast","Schnell"]];
const descriptors={floc:visualChoices,size:sizeChoices,stability:visualChoices,settling:speedChoices,clarity:visualChoices};
const labels={floc:"Flockenbildung",size:"Flockengröße",stability:"Flockenstabilität",settling:"Absetzgeschwindigkeit",clarity:"Klarheit Überstand"};
const optionLabel=(options,value)=>options.find(x=>x[0]===value)?.[1]||value;
function sampleMarkup(id,row){
  const base="vt.lab.samples."+id+".";
  const expanded=id==="blank"||id==="a"||clean(row.product)||clean(row.dose)||sampleKeys.some(k=>!["product","dose","unit"].includes(k)&&clean(row[k]));
  return '<details class="technical-disclosure trial-sample"'+(expanded?' open':'')+'><summary>'+esc(sampleLabel(id)+(row.product&&id!=="blank"?" – "+row.product:""))+'</summary><div class="form-grid">'+
    (id==="blank"?'<p class="form-note span-2">Unbehandelte Referenzprobe. Kein Produkt zusetzen.</p>':field(base+"product","Produkt",row.product,'list="visitTrialProducts"')+num(base+"dose","Tatsächlich dosierte Menge",row.dose)+select(base+"unit","Einheit",row.unit,[["drops","Tropfen"],["ml","mL"]]))+
    num(base+"ph","pH (optional)",row.ph)+Object.entries(labels).map(([key,label])=>select(base+key,label,row[key],descriptors[key])).join("")+area(base+"notes","Beobachtungen",row.notes)+'</div></details>';
}
export function renderVisitTrials(value,products=[],plantAge=""){
  const {lab,shipment,trial}=normalizeVisitTrials(value);
  const names=[...new Set(products.map(p=>clean(p?.name)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"de"));
  const section=(title,body)=>'<details class="technical-disclosure" open><summary>'+esc(title)+'</summary>'+body+'</details>';
  return '<section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Optionale Versuche</p><h2>Labor- und Betriebsversuche</h2><p class="form-note">Nur tatsächlich durchgeführte Versuche dokumentieren. Alle Angaben bleiben mit diesem Besuch verknüpft.</p></div></div>'+
    '<datalist id="visitTrialProducts">'+names.map(name=>'<option value="'+esc(name)+'"></option>').join("")+'</datalist>'+
    section("Vor-Ort-Laborversuch",'<div class="form-grid">'+select("vt.lab.status","Status",lab.status,statuses.lab)+field("vt.lab.sampleLocation","Probenahmestelle / Abweichung vom Standard",lab.sampleLocation)+num("vt.lab.biologyMl","Biologie je Becher [mL]",lab.biologyMl)+num("vt.lab.effluentMl","Ablauf je Becher [mL]",lab.effluentMl)+num("vt.lab.dropsPerMl","Tropfen pro mL (nur bei tatsächlicher Kalibrierung)",lab.dropsPerMl)+'</div><p class="form-note">Standard: 200 mL Biologie + 200 mL Ablauf je Becher; Nullprobe und 3–5 Produktproben, 1-mL-Spritze, tropfenweise Dosierung, manuelles Rühren. Abweichungen dokumentieren. Ohne Kalibrierung keine Umrechnung von Tropfen in mL.</p>'+
      SAMPLE_IDS.map(id=>sampleMarkup(id,lab.samples[id])).join("")+
      '<div class="form-grid">'+select("vt.lab.best","Visuell bevorzugte Probe",lab.best,[["","Nicht ausgewählt"],...SAMPLE_IDS.slice(1).map(id=>[id,sampleLabel(id)])])+area("vt.lab.notes","Versuchsdurchführung / Abweichungen / Fazit",lab.notes)+'</div><details class="technical-disclosure"><summary>Phosphormessung (optional)</summary><div class="form-grid">'+select("vt.lab.pType","Messgröße",lab.pType,[["","Nicht gemessen"],["Pges","Pges"],["PO4-P","PO₄-P"]])+field("vt.lab.pMethod","Messmethode / Probenaufbereitung",lab.pMethod)+num("vt.lab.pBlank","Nullprobe [mg P/L]",lab.pBlank)+num("vt.lab.pBest","Bevorzugte Probe [mg P/L]",lab.pBest)+select("vt.lab.pComparable","Gleiche Messmethode und Probenaufbereitung?",lab.pComparable,[["","Nicht bestätigt"],["yes","Ja"],["no","Nein"]])+'</div><p id="trialPhosphorResult" role="status" class="form-note"></p></details>')+
    section("Probenversand – Labor Österreich",'<div class="form-grid">'+select("vt.shipment.status","Bearbeitungsstatus (manuell bestätigen)",shipment.status,statuses.shipment)+field("vt.shipment.sampleId","Probenkennzeichnung",shipment.sampleId)+field("vt.shipment.sampledAt","Probenahme",shipment.sampledAt,'type="datetime-local"')+field("vt.shipment.shippedAt","Tatsächlicher Versand",shipment.shippedAt,'type="datetime-local"')+field("vt.shipment.receivedAt","Bestätigter Eingang",shipment.receivedAt,'type="datetime-local"')+field("vt.shipment.reference","Kurier / Sendungs- oder Laborreferenz",shipment.reference)+area("vt.shipment.notes","Untersuchungsauftrag / Ergebnis / Hinweise",shipment.notes)+'</div><p class="form-note">Lokale Dokumentation; kein automatischer Versandauftrag und keine automatische Laborübertragung.</p>')+
    section("Betriebsversuch vorbereiten",'<div class="form-grid">'+select("vt.trial.status","Status",trial.status,statuses.trial)+field("vt.trial.product","Vorgesehenes Produkt",trial.product,'list="visitTrialProducts"')+num("vt.trial.sludgeAge","Aktuell bestätigtes Schlammalter [d]",trial.sludgeAge)+num("vt.trial.dailyKg","Geplanter Verbrauch Handelsprodukt [kg/d]",trial.dailyKg)+num("vt.trial.reservePercent","Zusätzliche Reserve [%] (optional)",trial.reservePercent)+field("vt.trial.startDate","Geplanter Start",trial.startDate,'type="date"')+area("vt.trial.notes","Vereinbarungen / Prüfkriterien / Abweichungen",trial.notes)+'</div>'+
    (decimal(plantAge)>0?'<p class="form-note">In der Anlagenakte hinterlegtes Schlammalter: '+esc(plantAge)+' d. Aktualität vor Übernahme prüfen.</p>':"")+
    '<p id="trialPlanResult" role="status" class="form-note"></p><p class="form-note">Planungsgrundlage: mindestens drei aktuelle Schlammalter, auf volle Tage aufgerundet. Keine automatische Dosierfreigabe; Tagesverbrauch und Reserve ausdrücklich bestätigen.</p>')+'</section>';
}
export function readVisitTrials(root,previous){
  const out=normalizeVisitTrials(previous);
  for(const [group,keys] of [["lab",labKeys],["shipment",shipmentKeys],["trial",trialKeys]])for(const key of keys){
    const el=root.querySelector('[name="vt.'+group+'.'+key+'"]');if(el)out[group][key]=el.value;
  }
  for(const id of SAMPLE_IDS)for(const key of sampleKeys){
    const el=root.querySelector('[name="vt.lab.samples.'+id+'.'+key+'"]');if(el)out.lab.samples[id][key]=el.value;
  }
  return out;
}
export function updateTrialResults(root,value){
  const {lab,trial}=normalizeVisitTrials(value);
  const p=phosphorComparison(lab),plan=trialPlan(trial);
  const pResult=root.querySelector("#trialPhosphorResult"),tResult=root.querySelector("#trialPlanResult");
  if(pResult)pResult.textContent=p?"Relative Konzentrationsänderung gegenüber der Nullprobe: "+fmt(-p.percent)+" %. Keine Aussage zum P-Abbau oder zur Anlagenwirkung.":"Vergleich erst bei zwei gültigen Werten, gewählter Produktprobe und bestätigter gleicher Methode / Aufbereitung.";
  if(tResult)tResult.textContent=plan?"Mindestdauer: "+plan.days+" Tage"+(plan.kg!==null?" · Planmenge: "+fmt(plan.kg)+" kg Handelsprodukt"+(clean(trial.reservePercent)===""?" (ohne Reserve)":" inkl. "+fmt(plan.reserve)+" % Reserve"):""):"Mindestdauer erst nach Eingabe eines positiven, aktuellen Schlammalters.";
}
export function trialReportLines(value){
  const {lab,shipment,trial}=normalizeVisitTrials(value);
  const sections=[];
  const hasSample=id=>sampleKeys.some(key=>key!=="unit"&&(id!=="blank"||!["product","dose"].includes(key))&&clean(lab.samples[id][key]));
  if(lab.status||lab.notes||lab.best||lab.pType||SAMPLE_IDS.some(hasSample)){
    const lines=[];
    if(lab.status)lines.push("Status: "+statusLabel("lab",lab.status));
    if(lab.status==="performed"||SAMPLE_IDS.some(hasSample)){
      const bio=decimal(lab.biologyMl),eff=decimal(lab.effluentMl);
      if(bio!==null&&eff!==null&&bio+eff>0)lines.push("Probenansatz je Becher: "+fmt(bio)+" mL Biologie + "+fmt(eff)+" mL Ablauf = "+fmt(bio+eff)+" mL.");
      else lines.push("Probenvolumen nicht vollständig / nicht plausibel dokumentiert.");
      if(lab.sampleLocation)lines.push("Probenahme / Abweichung: "+lab.sampleLocation);
      for(const id of SAMPLE_IDS.filter(hasSample)){
        const row=lab.samples[id],parts=[sampleLabel(id)];
        if(id!=="blank"){
          if(row.product)parts.push(row.product);
          const dose=decimal(row.dose),cal=decimal(lab.dropsPerMl);
          if(dose!==null&&["drops","ml"].includes(row.unit)){
            parts.push(fmt(dose)+(row.unit==="drops"?" Tropfen":" mL"));
            if(row.unit==="drops"&&cal>0)parts.push("kalibriert ca. "+fmt(dose/cal)+" mL");
          }else if(clean(row.dose))parts.push("Dosierangabe prüfen");
        }
        if(row.ph)parts.push("pH "+row.ph);
        for(const [key,label] of Object.entries(labels))if(row[key])parts.push(label+": "+optionLabel(descriptors[key],row[key]));
        if(row.notes)parts.push(row.notes);
        lines.push(parts.join(" · "));
      }
    }
    if(lab.best)lines.push("Visuell bevorzugt: "+sampleLabel(lab.best)+(lab.samples[lab.best]?.product?" – "+lab.samples[lab.best].product:""));
    if(lab.pType){
      lines.push(lab.pType+" [mg P/L], Nullprobe: "+(clean(lab.pBlank)||"nicht erfasst")+"; bevorzugte Probe: "+(clean(lab.pBest)||"nicht erfasst")+(lab.pMethod?" · "+lab.pMethod:""));
      const p=phosphorComparison(lab);
      if(p)lines.push("Relative Konzentrationsänderung: "+fmt(-p.percent)+" %. Keine Aussage zum P-Abbau oder zur Anlagenwirkung.");
      else lines.push("Kein belastbarer relativer Vergleich (Angaben / Vergleichbarkeit nicht vollständig bestätigt).");
    }
    if(lab.notes)lines.push(lab.notes);
    sections.push({id:"lab-trial",title:"Vor-Ort-Laborversuch",lines});
  }
  if(shipmentKeys.some(key=>clean(shipment[key])))sections.push({id:"lab-shipment",title:"Probenversand / Labor Österreich",lines:[shipment.status?"Status: "+statusLabel("shipment",shipment.status):"",shipment.sampleId?"Probenkennzeichnung: "+shipment.sampleId:"",shipment.sampledAt?"Entnahme: "+shipment.sampledAt:"",shipment.shippedAt?"Versand: "+shipment.shippedAt:"",shipment.receivedAt?"Eingang: "+shipment.receivedAt:"",shipment.reference?"Referenz: "+shipment.reference:"",shipment.notes].filter(Boolean)});
  if(trialKeys.some(key=>clean(trial[key]))){
    const plan=trialPlan(trial);
    sections.push({id:"field-trial",title:"Betriebsversuch – Planung / Status",lines:[trial.status?"Status: "+statusLabel("trial",trial.status):"",trial.product?"Produkt: "+trial.product:"",trial.sludgeAge?"Bestätigtes Schlammalter: "+trial.sludgeAge+" d":"",plan?"Rechnerische Mindestdauer: "+plan.days+" Tage (3 Schlammalter)":"",plan?.kg!==null&&plan?.kg!==undefined?"Planmenge: "+fmt(plan.kg)+" kg Handelsprodukt"+(clean(trial.reservePercent)===""?" ohne Reserve":" inkl. "+fmt(plan.reserve)+" % Reserve"):"",trial.startDate?"Geplanter Start: "+trial.startDate:"",trial.notes].filter(Boolean)});
  }
  return sections;
}
