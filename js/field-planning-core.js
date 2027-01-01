// R30: field activity outcomes, visit cadence and offline route proposals.
// No external requests and no automatic appointment creation.
import {dayKey,localDay} from './sales-controlling-core.js';
export const CALL_OUTCOMES={reached:'Gespräch geführt',not_reached:'Nicht erreicht',callback:'Rückruf vereinbart',cancelled:'Abgebrochen'};
export const MAIL_OUTCOMES={sent:'Versand bestätigt',cancelled:'Nicht versendet'};
const RECEIVED_MAIL_OUTCOMES={received:'E-Mail erhalten'};
export function manualCommunicationOutcomes(type,direction){
  if(!['incoming','outgoing'].includes(direction))return {};
  return type==='phone'?CALL_OUTCOMES:type==='mail'?(direction==='incoming'?RECEIVED_MAIL_OUTCOMES:MAIL_OUTCOMES):{};
}
const clean=v=>String(v??'').trim();
const dayIndex=v=>dayKey(v)?Date.parse(dayKey(v)+'T00:00:00Z')/86400000:null;
const plusDays=(day,n)=>new Date((dayIndex(day)+n)*86400000).toISOString().slice(0,10);
const integer=(v,min,max)=>/^\d+$/.test(clean(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
export function normalizeVisitPolicy(raw={}){
  return {intervalDays:integer(raw?.intervalDays,1,730),durationMinutes:integer(raw?.durationMinutes,15,480),priority:['normal','high','strategic'].includes(raw?.priority)?raw.priority:'normal'};
}
export function normalizeCommunication(raw={}){
  const type=raw?.type==='phone'?'phone':'mail',outcomes=raw?.source==='manual'&&type==='mail'?manualCommunicationOutcomes(type,raw.direction):type==='phone'?CALL_OUTCOMES:MAIL_OUTCOMES;
  return {...raw,type,outcome:Object.hasOwn(outcomes,raw?.outcome)?raw.outcome:'',outcomeNote:clean(raw?.outcomeNote),outcomeAt:clean(raw?.outcomeAt),followUpDate:dayKey(raw?.followUpDate)||''};
}
export function communicationLabel(entry){
  const outcomes=entry?.source==='manual'&&entry?.type==='mail'?manualCommunicationOutcomes('mail',entry.direction):entry?.type==='phone'?CALL_OUTCOMES:MAIL_OUTCOMES;
  return outcomes[entry?.outcome]||entry?.title||(entry?.type==='phone'?'Anruf gestartet':'E-Mail geöffnet');
}

// R66/R67: manual records preserve the actual local calendar day separately from
// the capture timestamp. A missing time does not invent a midnight event.
const exactDay=value=>typeof value==='string'&&value===dayKey(value)&&value!==''?value:'';
const exactTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value)?value:'';
export function communicationEventDate(entry){
  const day=entry?.source==='manual'&&['phone','mail'].includes(entry?.type)?exactDay(entry.occurredOn):'';
  if(!day)return entry?.createdAt||'';
  const time=exactTime(entry.occurredTime);
  return day+(time?'T'+time:'');
}
export function communicationChannelLabel(entry){
  const channel=entry?.type==='phone'?'Telefon':'E-Mail';
  if(entry?.source==='manual'){
    if(entry.direction==='incoming')return channel+' · Eingehend';
    if(entry.direction==='outgoing')return channel+' · Ausgehend';
  }
  return channel;
}

// Pure preparation: the caller persists the entry and optional linked task
// together through the existing plant repository. Never open a protocol URL.
export function prepareManualCall(raw,options){
  return prepareManualCommunication({...raw,type:'phone'},options);
}
export function prepareManualCommunication(raw,{plantId,id,followUpId,employee,now=new Date()}={}){
  const error=message=>({error:message});
  if(!raw||!plantId||raw.plantId!==plantId||!id)return error('Bitte eine Anlage auswählen.');
  if(!['phone','mail'].includes(raw.type))return error('Bitte den Kommunikationskanal auswählen.');
  const type=raw.type,isPhone=type==='phone';
  if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return error('Erfassungszeitpunkt ungültig.');
  const today=localDay(now),occurredOn=exactDay(raw.occurredOn),occurredTime=clean(raw.occurredTime),followUpDate=clean(raw.followUpDate);
  const localTime=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  if(!occurredOn||occurredOn>today)return error('Bitte ein gültiges Kontaktdatum bis heute wählen.');
  if(occurredTime&&(!exactTime(occurredTime)||(occurredOn===today&&occurredTime>localTime)))return error('Bitte eine gültige, nicht zukünftige Uhrzeit wählen.');
  if(!['incoming','outgoing'].includes(raw.direction))return error('Bitte die Richtung wählen.');
  if(!Object.hasOwn(manualCommunicationOutcomes(type,raw.direction),raw.outcome))return error('Bitte das tatsächliche Ergebnis bestätigen.');
  if(followUpDate&&(!exactDay(followUpDate)||followUpDate<today||!followUpId||followUpId===id))return error('Bitte ein gültiges Wiedervorlagedatum ab heute wählen.');
  const contactName=clean(raw.contactName),outcomeNote=clean(raw.outcomeNote),subject=isPhone?'':clean(raw.subject);
  if(contactName.length>160||outcomeNote.length>2000||subject.length>240)return error('Ansprechpartner, Betreff oder Notiz ist zu lang.');
  const stamp=now.toISOString(),entry=normalizeCommunication({
    id,type,source:'manual',direction:raw.direction,title:isPhone?(raw.direction==='incoming'?'Eingehender Anruf':'Ausgehender Anruf'):(raw.direction==='incoming'?'Eingehende E-Mail':'Ausgehende E-Mail'),
    recipient:'',subject,contactName,note:contactName,occurredOn,occurredTime,createdAt:stamp,employee:clean(employee),
    outcome:raw.outcome,outcomeNote,outcomeAt:stamp,followUpDate,reviewPending:false
  });
  const task=followUpDate?{id:followUpId,title:'Nachfassen: '+(contactName||subject||(isPhone?'Telefonat':'E-Mail')),status:'open',priority:'normal',dueDate:followUpDate,component:'Vertrieb',createdAt:stamp,taskType:'commercial',contactName,followUpType:'communication',followUpSourceId:id,autoGenerated:false}:null;
  return {entry,task};
}
export function visitRhythm(plant,{today=localDay()}={}){
  const policy=normalizeVisitPolicy(plant?.visitPolicy);
  const completed=(plant?.visits||[]).filter(v=>v&&(v.appointmentType||'visit')==='visit'&&v.status!=='cancelled'&&(v.modeStatus==='completed'||v.status==='done'));
  // Date of the visit, not the later documentation date. Same-day visits count once.
  const actualDay=v=>{if(v.startedAt){const d=new Date(v.startedAt);if(Number.isFinite(d.getTime()))return localDay(d);}return dayKey(v.start||v.completedAt);};
  const dates=[...new Set(completed.map(actualDay).filter(d=>d&&d<=today))].sort();
  const recent=dates.slice(-7),gaps=recent.slice(1).map((d,i)=>dayIndex(d)-dayIndex(recent[i])).filter(d=>d>0).sort((a,b)=>a-b);
  const mid=Math.floor(gaps.length/2);
  // At least three distinct visits; median reduces distortion from unusually short/long intervals.
  const inferred=gaps.length>=2?Math.round(gaps.length%2?gaps[mid]:(gaps[mid-1]+gaps[mid])/2):null;
  const interval=policy.intervalDays||inferred,last=dates.at(-1)||'';
  const due=last&&interval?plusDays(last,interval):'';
  const delta=due?dayIndex(due)-dayIndex(today):null;
  const scheduled=(plant?.visits||[]).filter(v=>v&&(v.appointmentType||'visit')==='visit'&&v.status==='planned'&&v.modeStatus!=='completed'&&dayKey(v.start)>=today).map(v=>dayKey(v.start)).filter(Boolean).sort()[0]||'';
  return {count:dates.length,last,interval,inferred,source:policy.intervalDays?'target':inferred?'history':'unknown',due,daysUntil:delta,scheduled,policy};
}
export function visitPriority(plant,{today=localDay(),asOf=today,supplyAlerts=[],openOffers=[]}={}){
  const rhythm=visitRhythm(plant,{today});
  const reasons=[];let score=0;
  const add=(points,label)=>{score=Math.max(score,points);reasons.push(label);};
  if(rhythm.daysUntil!==null){
    const dueIn=dayIndex(rhythm.due)-dayIndex(asOf);
    if(dueIn<=0)add(60+Math.min(20,Math.abs(dueIn)),dueIn<0?'Besuchsrhythmus überschritten':'Besuch fällig');
    else if(dueIn<=7)add(40,'Besuch in Kürze empfohlen');
  }
  if(rhythm.policy.intervalDays&&!rhythm.last)add(35,'Erstbesuch zum Zielrhythmus fehlt');
  const visits=(plant?.visits||[]).filter(v=>v&&v.status!=='cancelled').slice().sort((a,b)=>String(b.startedAt||b.start||'').localeCompare(String(a.startedAt||a.start||'')));
  const recent=visits.find(v=>(v.appointmentType||'visit')==='visit'&&(v.status==='done'||v.modeStatus==='completed'));
  // Historical findings are only a review prompt, not a live incident.
  if((recent?.findings||[]).some(f=>!f.resolved&&f.severity==='critical'))add(90,'Offener kritischer Befund aus letztem Besuch – Betreiberstatus prüfen');
  else if(recent?.walkthrough?.status==='critical')add(80,'Kritischer Zustand beim letzten Besuch – aktuellen Zustand klären');
  if(visits.some(v=>['agreed','active'].includes(v.trials?.trial?.status)))add(80,'Betriebsversuch begleiten');
  const tasks=(plant?.actions||[]).filter(a=>a&&a.status!=='done'&&dayKey(a.dueDate)&&a.dueDate<=asOf);
  if(tasks.some(a=>a.priority==='high'))add(85,'Dringende fällige Aufgabe');
  else if(tasks.length)add(70,'Fällige Wiedervorlage / Aufgabe');
  for(const a of supplyAlerts.filter(a=>a.plantId===plant.id)){
    if(a.severity==='red')add(88,'Bestand / Bestellpunkt prüfen');
    else if(a.severity==='orange')add(75,'Zeitnahe Nachbestellung prüfen');
    else if(a.severity==='yellow')add(45,'Versorgung prüfen');
  }
  if(openOffers.some(o=>o&&o.plantId===plant.id&&o.kind!=='direct-order'&&['open','sent','followup','negotiation'].includes(o.status)))add(45,'Offenes Angebot nachfassen');
  if(score&&rhythm.policy.priority!=='normal')score+=rhythm.policy.priority==='strategic'?10:5;
  return {rhythm,score,reasons};
}
function coordNumber(v){const s=clean(v).replace(',','.');return /^[+-]?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;}
export function coordinates(value){
  const v=value?.address||value||{},lat=coordNumber(v.latitude),lon=coordNumber(v.longitude);
  return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180?{latitude:lat,longitude:lon}:null;
}
export function airKm(a,b){
  const x=coordinates(a),y=coordinates(b);if(!x||!y)return null;
  const rad=Math.PI/180,dLat=(y.latitude-x.latitude)*rad,dLon=(y.longitude-x.longitude)*rad;
  const q=Math.sin(dLat/2)**2+Math.cos(x.latitude*rad)*Math.cos(y.latitude*rad)*Math.sin(dLon/2)**2;
  return 6371*2*Math.asin(Math.min(1,Math.sqrt(Math.max(0,q))));
}
const minute=v=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clean(v))?Number(v.slice(0,2))*60+Number(v.slice(3,5)):null;
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
export function routeProposal(plants,{date=localDay(),today=localDay(),origin,start='08:00',end='16:00',duration=60,speed=50,buffer=15,nowMinute=null,supplyAlerts=[],openOffers=[],candidatePlantIds=null}={}){
  const from=minute(start),to=minute(end),visitDuration=integer(duration,15,480),velocity=integer(speed,10,120),reserve=integer(buffer,0,120),source=coordinates(origin);
  const errors=[],warnings=[],rows=[];
  if(dayKey(date)!==date||date<today)errors.push('Gültigen heutigen oder zukünftigen Tourentag wählen.');
  if(from===null||to===null||to<=from)errors.push('Arbeitszeit prüfen.');
  if(date===today&&Number.isFinite(nowMinute)&&from!==null&&from<nowMinute)errors.push('Für heute bitte eine noch nicht vergangene Startzeit wählen.');
  if(!source)errors.push('Startpunkt mit gültigen GPS-Koordinaten wählen.');
  if(visitDuration===null||velocity===null||reserve===null)errors.push('Besuchsdauer, Schätzgeschwindigkeit und Puffer prüfen.');
  if(errors.length)return {errors,warnings,rows,airKm:0};
  const fixed=[],blocked=new Set();
  for(const p of plants){
    for(const v of p.visits||[]){
      if(!v||v.status==='cancelled'||v.status==='done'||v.modeStatus==='completed')continue;
      const sd=dayKey(v.start),ed=dayKey(v.end);
      if(!sd||!ed){if(sd===date||ed===date)errors.push('Fixtermin mit unvollständigem Datum: '+(v.title||p.master?.name));continue;}
      if(ed<date||sd>date)continue;
      if(sd!==date||ed!==date){errors.push('Tagesübergreifenden Termin manuell einplanen: '+(v.title||p.master?.name));continue;}
      const a=minute(String(v.start).slice(11,16)),b=minute(String(v.end).slice(11,16)),pos=coordinates(p),onsite=(v.appointmentType||'visit')==='visit';
      if(a===null||b===null||b<=a){errors.push('Terminzeit prüfen: '+(v.title||p.master?.name));continue;}
      blocked.add(p.id);
      if(onsite&&!pos){errors.push('Fixtermin ohne GPS: '+(p.master?.name||'Anlage'));continue;}
      fixed.push({plantId:p.id,plantName:p.master?.name||'Anlage',title:v.title||'Termin',position:onsite?pos:null,start:a,end:b,fixed:true,reasons:['Bereits geplanter Termin']});
    }
  }
  fixed.sort((a,b)=>a.start-b.start);
  if(fixed.some((v,i)=>v.start<from||v.end>to||i&&v.start<fixed[i-1].end))errors.push('Fixtermine liegen außerhalb der Arbeitszeit oder überschneiden sich.');
  if(errors.length)return {errors,warnings,rows,airKm:0};
  const eligibleIds=candidatePlantIds===null?null:new Set(candidatePlantIds);
  const candidates=plants.filter(p=>eligibleIds===null||eligibleIds.has(p.id)).map(p=>({p,position:coordinates(p),...visitPriority(p,{today,asOf:date,supplyAlerts,openOffers})})).filter(c=>c.score>0&&!blocked.has(c.p.id)&&!c.rhythm.scheduled);
  const missing=candidates.filter(c=>!c.position).length;
  if(missing)warnings.push(missing+' fällige Anlage(n) ohne GPS nicht eingeplant.');
  let pool=candidates.filter(c=>c.position),position=source,time=from,total=0;
  // Explicit rough assumptions; never claim road routing. Include a reserve on each leg.
  const travel=(a,b)=>Math.ceil(airKm(a,b)*1.3/velocity*60)+reserve;
  const push=(r)=>{rows.push({...r,startTime:clock(r.start),endTime:clock(r.end)});};
  for(const anchor of [...fixed,null]){
    const limit=anchor?.start??to;
    while(pool.length&&rows.length<50){
      const possible=pool.map(c=>{
        const km=airKm(position,c.position),arrive=time+travel(position,c.position),finish=arrive+(c.rhythm.policy.durationMinutes||visitDuration);
        const onward=anchor?.position?travel(c.position,anchor.position):0;
        return {...c,km,arrive,finish,eligible:finish+onward<=limit,rank:c.score/(1+km/30)};
      }).filter(c=>c.eligible).sort((a,b)=>b.rank-a.rank||a.km-b.km||String(a.p.id).localeCompare(String(b.p.id)));
      const c=possible[0];if(!c)break;
      push({plantId:c.p.id,plantName:c.p.master?.name||'Anlage',title:'Besuchsvorschlag',position:c.position,start:c.arrive,end:c.finish,fixed:false,reasons:c.reasons,legKm:c.km});
      total+=c.km;position=c.position;time=c.finish;pool=pool.filter(x=>x.p.id!==c.p.id);
    }
    if(anchor){
      if(anchor.position){const km=airKm(position,anchor.position);if(time+travel(position,anchor.position)>anchor.start){errors.push('Fixtermin '+anchor.plantName+' ist unter den Schätzannahmen nicht erreichbar.');return {errors,warnings,rows:[],airKm:0};}total+=km;position=anchor.position;push({...anchor,legKm:km});}
      else push({...anchor,legKm:0});
      time=anchor.end;
    }
  }
  if(fixed.some(r=>!r.position))warnings.push('Telefon-/sonstige Fixtermine als Zeitblock am zuletzt eingeplanten Standort; Ort gegebenenfalls manuell prüfen.');
  if(pool.length)warnings.push(pool.length+' weitere fällige Anlage(n) passen nicht in diesen Vorschlag.');
  warnings.push('Luftlinien-Näherung × 1,3; keine Straßenfahrzeit, Verkehrslage oder Öffnungszeiten. Rückfahrt nicht enthalten. Vor Zusage Route und Termine prüfen.');
  return {errors,warnings,rows,airKm:total,remaining:pool.length};
}
export function routeMapsUrl(origin,rows){
  const a=coordinates(origin),stops=(rows||[]).map(r=>coordinates(r.position)).filter(Boolean);
  if(!a||!stops.length||stops.length>4)return '';
  const pair=p=>p.latitude+','+p.longitude;
  const params=new URLSearchParams({api:'1',origin:pair(a),destination:pair(stops.at(-1)),travelmode:'driving'});
  if(stops.length>1)params.set('waypoints',stops.slice(0,-1).map(pair).join('|'));
  return 'https://www.google.com/maps/dir/?'+params;
}

// R63: project existing contacts without modifying the underlying plant.
// Suppress duplicate operator channels independently, never the entire operator.
export function contactDirectoryEntries(plants=[]){
  const phoneKey=value=>{const key=clean(value).replace(/[^\d+]/g,'');return /\d/.test(key)?key:'';};
  const mailKey=value=>{const key=clean(value),at=key.lastIndexOf('@');return at>0?key.slice(0,at+1)+key.slice(at+1).toLowerCase():key;};
  return plants.flatMap(plant=>{
    const rows=(Array.isArray(plant.contacts)?plant.contacts:[]).filter(c=>c&&(c.name||c.phone||c.mobile||c.email));
    const op=plant.operator||{},phone=phoneKey(op.phone),email=mailKey(op.email);
    const missingPhone=phone&&!rows.some(c=>[c.phone,c.mobile].some(n=>phoneKey(n)===phone))?clean(op.phone):'';
    const missingEmail=email&&!rows.some(c=>mailKey(c.email)===email)?clean(op.email):'';
    if(missingPhone||missingEmail)rows.push({name:op.name||'Betreiber',role:'Betreiber / Zentrale',phone:missingPhone,email:missingEmail});
    return rows.map(c=>({plant,c}));
  }).sort((a,b)=>String(a.c.name||a.plant.master?.name||'').localeCompare(String(b.c.name||b.plant.master?.name||''),'de'));
}
