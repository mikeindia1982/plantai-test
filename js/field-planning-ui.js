// R30: field-facing views. The caller owns all plant persistence.
import {registerFieldEditor,discardFieldEdits} from './field-edit-guard.js';
import {dayKey,localDay} from './sales-controlling-core.js';
import {CALL_OUTCOMES,MAIL_OUTCOMES,communicationLabel,communicationEventDate,communicationChannelLabel,prepareManualCommunication,manualCommunicationOutcomes,normalizeVisitPolicy,visitRhythm,visitPriority,coordinates,routeProposal,routeMapsUrl} from './field-planning-core.js?v=0.12.1-r67-manual-mail';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>dayKey(v)?dayKey(v).split('-').reverse().join('.'):'–';
const time=v=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):'–';};
const option=(v,label,selected='')=>'<option value="'+esc(v)+'"'+(String(v)===String(selected)?' selected':'')+'>'+esc(label)+'</option>';
const input=(name,label,type,value,attrs='')=>'<label class="field-label">'+esc(label)+'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value??'')+'" '+attrs+'></label>';
export function fieldSources(){
  let openOffers=[],supplyAlerts=[];
  if(localStorage.getItem('vta-workspace-mode-v01')!=='demo'){
    try{const rows=JSON.parse(localStorage.getItem('vta-sales-offers-v01')||'[]');if(Array.isArray(rows))openOffers=rows;}catch{}
    try{const rows=globalThis.AbwasserCommercialIntelligence?.alerts?.();if(Array.isArray(rows))supplyAlerts=rows.filter(a=>a.kind==='supply');}catch{}
  }
  return {openOffers,supplyAlerts};
}
export function pendingActivities(plants){return plants.flatMap(p=>(p.communications||[]).filter(c=>c.reviewPending===true&&!c.outcome).map(c=>({p,c}))).sort((a,b)=>String(b.c.createdAt).localeCompare(String(a.c.createdAt)));}
export function rhythmMarkup(plant){
  const r=visitPriority(plant,fieldSources()),h=r.rhythm;
  const interval=h.interval?h.interval+' Tage':'Noch keine belastbare Schätzung';
  const next=h.due?date(h.due):'–',level=h.daysUntil!==null&&h.daysUntil<=0?'due':'neutral';
  return '<section class="r30-rhythm-card"><div class="r30-section-head"><div><p class="eyebrow">Kundenbetreuung</p><h2>Besuchsrhythmus</h2></div><span class="r30-rhythm-status '+level+'">'+esc(h.scheduled?'Termin geplant':h.daysUntil!==null&&h.daysUntil<=0?'Besuch empfohlen':'Planung')+'</span></div>'+
    '<div class="r30-rhythm-metrics"><article><span>Letzter Besuch</span><strong>'+esc(date(h.last))+'</strong></article><article><span>'+esc(h.source==='target'?'Zielrhythmus':'Typischer Abstand')+'</span><strong>'+esc(interval)+'</strong></article><article><span>Nächster empfohlener Besuch</span><strong>'+esc(next)+'</strong></article></div>'+
    '<p class="form-note">'+esc(h.count+' dokumentierte Besuchstage. '+(h.source==='history'?'Median der letzten bis zu sechs Abstände.':h.source==='target'?'Manueller Zielrhythmus hat Vorrang.':'Mindestens drei abgeschlossene Besuchstage für die automatische Schätzung erforderlich.')+(h.scheduled?' Nächster geplanter Besuch: '+date(h.scheduled)+'.':''))+'</p>'+
    (r.reasons.length?'<p class="r30-reason">'+esc(r.reasons.join(' · '))+'</p>':'')+
    '<details><summary>Besuchsplanung anpassen</summary><form data-visit-policy-form><div class="form-grid">'+input('intervalDays','Zielintervall in Tagen (optional)','number',h.policy.intervalDays,'min="1" max="730" step="1"')+input('durationMinutes','Typische Besuchsdauer (Minuten, optional)','number',h.policy.durationMinutes,'min="15" max="480" step="1"')+'<label class="field-label">Betreuungspriorität<select name="priority">'+[['normal','Normal'],['high','Hoch'],['strategic','Strategisch']].map(([v,l])=>option(v,l,h.policy.priority)).join('')+'</select></label></div><div class="section-actions"><button type="button" class="button secondary" data-policy-cancel>Abbrechen</button><button type="submit" class="button primary">Planung speichern</button></div><p role="status" data-policy-message></p></form></details><div class="section-actions"><button type="button" class="button secondary" data-r30-tour>Tourenplanung öffnen</button></div></section>';
}
export function bindRhythm(root,plant,{save,onChange,openTour}){
  const form=root?.querySelector('[data-visit-policy-form]');
  if(form){
    const guard=registerFieldEditor(form);
    form.querySelector('[data-policy-cancel]').onclick=()=>{if(discardFieldEdits(form))form.closest('details').open=false;};
    form.onsubmit=async e=>{
      e.preventDefault();const raw=Object.fromEntries(new FormData(form)),next=normalizeVisitPolicy(raw);
      if(raw.intervalDays&&next.intervalDays===null||raw.durationMinutes&&next.durationMinutes===null){form.querySelector('[data-policy-message]').textContent='Bitte gültige ganze Tage bzw. Minuten eingeben.';return;}
      const before=plant.visitPolicy;plant.visitPolicy=next;
      if(!await save()){plant.visitPolicy=before;return;}
      guard.clean();onChange();
    };
  }
  root?.querySelector('[data-r30-tour]')?.addEventListener('click',openTour);
}
// R66: the selected plant is explicit, and the optional contact is only a
// display/name snapshot (no duplicate contact records or external handoffs).
export function mountManualCall(root,{plants,save,makeId,employee,prefill=null,canSave=()=>false,onSaved,successMessage=''}) {
  const available=[...plants].sort((a,b)=>String(a.master?.name||'').localeCompare(String(b.master?.name||''),'de'));
  const selected=available.find(p=>p.id===prefill?.plantId);
  const enabled=available.some(p=>canSave(p));
  const recent=available.flatMap(p=>(p.communications||[]).filter(c=>c.source==='manual'&&['phone','mail'].includes(c.type)).map(c=>({p,c}))).sort((a,b)=>String(b.c.createdAt).localeCompare(String(a.c.createdAt))).slice(0,5);
  const eventTime=c=>{const value=communicationEventDate(c);return /^\d{4}-\d{2}-\d{2}$/.test(value)?date(value):time(value);};
  root.innerHTML='<section class="r30-review r66-manual-call"><div class="r30-section-head"><div><h2>Kommunikation erfassen</h2><p class="form-note">Telefonate und außerhalb der App empfangene oder versendete E-Mails dokumentieren.</p></div><button type="button" class="button primary" data-manual-call-open '+(!enabled?'disabled':'')+(selected&&enabled?' hidden':'')+'>+ Kontakt</button></div>'+
    '<p role="status" data-manual-call-status>'+esc(successMessage||(!enabled?'Manuelle Kommunikation ist in diesem Arbeitsbereich nicht verfügbar.':''))+'</p>'+
    '<form data-manual-call-form '+(selected&&enabled?'':'hidden')+'><div class="form-grid">'+
    '<label class="field-label">Anlage<select name="plantId" required>'+option('','Anlage auswählen',selected?.id||'')+available.map(p=>option(p.id,[p.master?.name||'Anlage',p.address?.city].filter(Boolean).join(' · '),selected?.id||'')).join('')+'</select></label>'+
    '<label class="field-label">Ansprechpartner (optional)<input name="contactName" list="r66ContactNames" maxlength="160" placeholder="Name oder Zentrale" value="'+esc(selected?prefill?.contactName||'':'')+'"><datalist id="r66ContactNames"></datalist></label>'+
    '<label class="field-label">Kanal<select name="type" required>'+option('phone','Telefon','phone')+option('mail','E-Mail')+'</select></label>'+
    '<label class="field-label">Richtung<select name="direction" required>'+option('incoming','Eingehend','incoming')+option('outgoing','Ausgehend')+'</select></label>'+
    '<label class="field-label span-2" data-manual-mail-subject hidden>Betreff (optional)<input name="subject" maxlength="240" disabled></label>'+
    '<label class="field-label">Ergebnis<select name="outcome" required>'+option('','Bitte bestätigen')+Object.entries(CALL_OUTCOMES).map(([v,l])=>option(v,v==='not_reached'?'Nicht erreicht / verpasst':l)).join('')+'</select></label>'+
    input('occurredOn','Kontaktdatum','date',localDay(),'required max="'+localDay()+'"')+
    input('occurredTime','Uhrzeit (optional)','time','')+
    '<label class="field-label span-2">Notiz (optional)<textarea name="outcomeNote" rows="3" maxlength="2000" placeholder="Anliegen, Vereinbarung, nächster Schritt"></textarea></label>'+
    input('followUpDate','Wiedervorlage (optional)','date','','min="'+localDay()+'"')+
    '</div><p class="form-note">Mit Wiedervorlagedatum wird eine verknüpfte offene Aufgabe angelegt. Es wird kein Anruf oder Versand ausgelöst.</p>'+
    '<div class="section-actions"><button type="button" class="button secondary" data-manual-call-cancel>Abbrechen</button><button type="submit" class="button primary" data-manual-call-save>Kontakt speichern</button></div><p role="status" data-manual-call-error></p></form>'+
    (recent.length?'<div class="r66-manual-recent" data-manual-call-history><h3>Zuletzt manuell erfasst</h3>'+recent.map(({p,c})=>'<article><div><strong>'+esc(p.master?.name||'Anlage')+'</strong><small>'+esc(eventTime(c)+' · '+communicationChannelLabel(c)+' · '+communicationLabel(c))+'</small></div><p>'+esc([c.contactName,c.subject,c.outcomeNote,c.followUpDate?'Wiedervorlage '+date(c.followUpDate):''].filter(Boolean).join(' · '))+'</p></article>').join('')+'</div>':'')+'</section>';
  const form=root.querySelector('[data-manual-call-form]'),open=root.querySelector('[data-manual-call-open]'),msg=form.querySelector('[data-manual-call-error]'),status=root.querySelector('[data-manual-call-status]'),submit=form.querySelector('[data-manual-call-save]'),plantSelect=form.elements.namedItem('plantId'),contact=form.elements.namedItem('contactName');
  const channel=form.elements.namedItem('type'),direction=form.elements.namedItem('direction'),outcome=form.elements.namedItem('outcome'),subject=form.elements.namedItem('subject'),subjectLabel=form.querySelector('[data-manual-mail-subject]');
  const syncChannel=()=>{
    const mail=channel.value==='mail';
    subjectLabel.hidden=!mail;subject.disabled=!mail;
    if(!mail)subject.value='';
    outcome.innerHTML=option('','Bitte bestätigen')+Object.entries(manualCommunicationOutcomes(channel.value,direction.value)).map(([v,l])=>option(v,v==='not_reached'?'Nicht erreicht / verpasst':l)).join('');
    outcome.value='';
  };
  let busy=false;
  const syncContacts=clear=>{
    if(clear)contact.value='';
    const plant=available.find(p=>p.id===plantSelect.value);
    const names=[...new Set([...(plant?.contacts||[]).map(c=>c?.name),plant?.operator?.name].filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'de'));
    form.querySelector('#r66ContactNames').replaceChildren(...names.map(name=>{const option=document.createElement('option');option.value=String(name);return option;}));
  };
  const reset=()=>{form.reset();plantSelect.value='';contact.value='';syncContacts(false);syncChannel();msg.textContent='';};
  const hide=()=>{reset();form.hidden=true;open.hidden=false;};
  const guard=registerFieldEditor(form,{onDiscard:hide});
  syncContacts(false);syncChannel();
  channel.onchange=syncChannel;direction.onchange=syncChannel;
  plantSelect.onchange=()=>syncContacts(true);
  open.onclick=()=>{if(!available.some(p=>canSave(p))){status.textContent='Arbeitsbereich geändert. Bitte Seite neu öffnen.';return;}status.textContent='';form.hidden=false;open.hidden=true;plantSelect.focus();};
  form.querySelector('[data-manual-call-cancel]').onclick=()=>{if(!busy&&discardFieldEdits(form)){guard.clean();hide();open.focus();}};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy)return;
    const raw=Object.fromEntries(new FormData(form)),plant=available.find(p=>p.id===raw.plantId);
    if(!plant||!canSave(plant)){msg.textContent='Arbeitsbereich oder Anlage geändert. Bitte Seite neu öffnen.';return;}
    const result=prepareManualCommunication(raw,{plantId:plant.id,id:makeId(),followUpId:raw.followUpDate?makeId():null,employee});
    if(result.error){msg.textContent=result.error;return;}
    const before=plant.communications,actions=plant.actions;
    if((before||[]).some(c=>c.id===result.entry.id)||(result.task&&(actions||[]).some(a=>a.id===result.task.id||a.followUpType==='communication'&&a.followUpSourceId===result.entry.id))){msg.textContent='Eintrag bereits vorhanden. Bitte erneut öffnen.';return;}
    busy=true;submit.disabled=true;
    plant.communications=[...(before||[]),result.entry];
    if(result.task)plant.actions=[...(actions||[]),result.task];
    let saved=false;
    try{saved=Boolean(await save());}catch{}
    if(!saved){busy=false;submit.disabled=false;plant.communications=before;plant.actions=actions;msg.textContent='Speicherung fehlgeschlagen. Eingaben bleiben erhalten.';return;}
    guard.clean();form.hidden=true;status.textContent=(result.entry.type==='mail'?'E-Mail':'Gespräch')+' gespeichert.'+(result.task?' Wiedervorlage angelegt.':'');
    onSaved(result,plant);
  };
}
export function mountActivityReview(root,{plants,save,makeId,openPlant,onChange}){
  const pending=pendingActivities(plants);
  root.innerHTML='<section class="r30-review"><h2>Kommunikation nachtragen</h2><p class="form-note">Nur von dir bestätigte Ergebnisse zählen als geführtes Gespräch oder versendete E-Mail. Keine Aufzeichnung oder Auswertung außerhalb der App.</p>'+
    (pending.length?pending.map(({p,c},i)=>'<details class="r30-review-row"'+(i===0?' open':'')+'><summary><span><strong>'+esc(p.master?.name||'Anlage')+' · '+esc(c.type==='phone'?'Telefon':'E-Mail')+'</strong><small>'+esc(time(c.createdAt))+' · '+esc(c.note||c.recipient)+'</small></span></summary><form data-activity-review="'+i+'"><div class="form-grid"><label class="field-label">Ergebnis<select name="outcome" required>'+option('','Bitte bestätigen')+Object.entries(c.type==='phone'?CALL_OUTCOMES:MAIL_OUTCOMES).map(([v,l])=>option(v,l)).join('')+'</select></label>'+input('followUpDate','Wiedervorlage (optional)','date','','min="'+localDay()+'"')+'<label class="field-label span-2">Notiz (optional)<textarea name="outcomeNote" rows="2"></textarea></label></div><div class="section-actions"><button type="button" class="button secondary" data-review-later>Später</button><button class="button primary" type="submit">Ergebnis speichern</button></div><p role="status" data-review-message></p></form></details>').join(''):'<div class="empty-panel compact"><p>Keine offenen Kommunikationsbestätigungen.</p></div>')+'</section>';
  root.querySelectorAll('[data-activity-review]').forEach(form=>{
    const row=pending[Number(form.dataset.activityReview)],guard=registerFieldEditor(form);
    form.querySelector('[data-review-later]').onclick=()=>{if(discardFieldEdits(form))form.closest('details').open=false;};
    form.onsubmit=async e=>{
      e.preventDefault();
      const p=plants.find(x=>x.id===row.p.id),entry=p?.communications?.find(x=>x.id===row.c.id),data=Object.fromEntries(new FormData(form)),outcomes=entry?.type==='phone'?CALL_OUTCOMES:MAIL_OUTCOMES,msg=form.querySelector('[data-review-message]');
      if(!entry||!entry.reviewPending||entry.outcome||!Object.hasOwn(outcomes,data.outcome)){msg.textContent='Eintrag oder Ergebnis prüfen.';return;}
      if(data.followUpDate&&(!dayKey(data.followUpDate)||data.followUpDate<localDay())){msg.textContent='Bitte ein gültiges zukünftiges oder heutiges Datum wählen.';return;}
      const before=p.communications,actions=p.actions,stamp=new Date().toISOString();
      p.communications=before.map(c=>c.id===entry.id?{...c,outcome:data.outcome,outcomeNote:String(data.outcomeNote||'').trim(),outcomeAt:stamp,followUpDate:data.followUpDate||'',reviewPending:false}:c);
      if(data.followUpDate&&!(actions||[]).some(a=>a.followUpType==='communication'&&a.followUpSourceId===entry.id)){
        p.actions=[...(actions||[]),{id:makeId(),title:'Nachfassen: '+(entry.note||entry.recipient||communicationLabel(entry)),status:'open',priority:'normal',dueDate:data.followUpDate,component:'Vertrieb',createdAt:stamp,taskType:'commercial',followUpType:'communication',followUpSourceId:entry.id,autoGenerated:false}];
      }
      if(!await save()){p.communications=before;p.actions=actions;msg.textContent='Speicherung fehlgeschlagen.';return;}
      guard.clean();onChange();
    };
  });
}
export function mountRoutePlanner(root,{plants,candidatePlantIds=null,save,makeVisit,openPlant,refresh}){
  const available=plants.filter(p=>coordinates(p));
  root.innerHTML='<section class="r30-route-panel"><h2>Tourenvorschlag erstellen</h2><p class="form-note">Vorschläge aus Besuchsrhythmus, Aufgaben, Versorgungsbedarf und bekannten Standorten. Offline-Schätzung, kein Navigationsdienst.</p>'+
    '<form data-route-form><div class="form-grid">'+input('date','Tourentag','date',localDay(),'required min="'+localDay()+'"')+'<label class="field-label">Startpunkt<select name="origin" required>'+option('','Anlage als Startpunkt wählen')+option('gps','Aktueller GPS-Standort')+available.map(p=>option(p.id,p.master?.name||'Anlage')).join('')+'</select></label>'+input('start','Arbeitsbeginn','time','08:00','required')+input('end','Arbeitsende','time','16:00','required')+'</div><button type="button" class="button secondary" data-route-gps hidden>GPS-Standort einmalig übernehmen</button><p role="status" data-route-gps-status></p>'+
    '<details><summary>Planungsannahmen anpassen</summary><div class="form-grid">'+input('duration','Standard-Besuchsdauer (min)','number',60,'min="15" max="480" step="1" required')+input('speed','Geschätzte Durchschnittsgeschwindigkeit (km/h)','number',50,'min="10" max="120" step="1" required')+input('buffer','Puffer je Fahrt (min)','number',15,'min="0" max="120" step="1" required')+'</div><p class="form-note">Fahrzeit grob aus Luftlinie × 1,3 / Geschwindigkeit plus Puffer. Kein Rückweg eingeplant.</p></details><div class="section-actions"><button class="button primary" type="submit">Tour vorschlagen</button></div></form><section data-route-result aria-live="polite"></section></section>';
  const form=root.querySelector('[data-route-form]'),out=root.querySelector('[data-route-result]'),gpsButton=form.querySelector('[data-route-gps]'),gpsStatus=form.querySelector('[data-route-gps-status]');
  let gps=null,proposal=null,signature='';
  const values=()=>Object.fromEntries(new FormData(form));
  const invalidate=()=>{proposal=null;signature='';out.replaceChildren();};
  const source=()=>{const v=values();return v.origin==='gps'?gps:plants.find(p=>p.id===v.origin);};
  form.elements.namedItem('origin').onchange=()=>{gpsButton.hidden=values().origin!=='gps';gpsStatus.textContent=gps&&values().origin==='gps'?'GPS übernommen.':'';};
  form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
  gpsButton.onclick=()=>{
    if(!navigator.geolocation){gpsStatus.textContent='GPS ist auf diesem Gerät nicht verfügbar.';return;}
    gpsButton.disabled=true;gpsStatus.textContent='Standort wird ermittelt …';
    navigator.geolocation.getCurrentPosition(p=>{gpsButton.disabled=false;gps=coordinates({latitude:p.coords.latitude,longitude:p.coords.longitude});gpsStatus.textContent=gps?'GPS übernommen. Keine laufende Ortung.':'Ungültiger Standort.';invalidate();},()=>{gpsButton.disabled=false;gpsStatus.textContent='Standort nicht verfügbar. Bitte eine Anlage als Startpunkt wählen.';},{enableHighAccuracy:false,timeout:10000,maximumAge:0});
  };
  const calculate=()=>{const now=new Date();return routeProposal(plants,{...values(),origin:source(),nowMinute:now.getHours()*60+now.getMinutes(),candidatePlantIds:typeof candidatePlantIds==="function"?candidatePlantIds():candidatePlantIds,...fieldSources()});};
  const snapshot=p=>JSON.stringify(p.rows.map(r=>[r.plantId,r.start,r.end,r.fixed,r.position]));
  form.onsubmit=e=>{
    e.preventDefault();proposal=calculate();signature=snapshot(proposal);
    const p=proposal;
    if(p.errors.length){out.innerHTML='<div class="info-box warning" role="alert">'+p.errors.map(esc).join('<br>')+'</div>';return;}
    const url=routeMapsUrl(source(),p.rows);
    out.innerHTML='<h2>Tourenvorschlag · '+esc(date(values().date))+'</h2><p class="form-note">'+esc(p.rows.filter(r=>!r.fixed).length+' zusätzliche Besuchsvorschläge · '+Math.round(p.airKm)+' km Luftlinie (ohne Rückweg)')+'</p>'+
      (p.rows.length?'<ol class="r30-route-list">'+p.rows.map((r,i)=>'<li><span class="r30-route-number">'+(i+1)+'</span><div><strong>'+esc(r.startTime+' – '+r.endTime+' · '+r.plantName)+'</strong><span>'+esc(r.fixed?'Fixtermin · '+r.title:r.reasons.join(' · '))+'</span>'+(r.fixed?'':'<label class="check-field"><input type="checkbox" data-route-select="'+i+'" checked>Als geplanten Termin übernehmen</label>')+'</div></li>').join('')+'</ol>':'<p>Keine fälligen Anlagen mit passenden Koordinaten und Zeitfenstern.</p>')+
      '<p class="form-note">'+p.warnings.map(esc).join(' · ')+'</p>'+
      (p.rows.some(r=>!r.fixed)?'<button class="button primary" type="button" data-route-commit>Ausgewählte Besuchsvorschläge speichern</button>':'')+
      (url?'<p><a class="button secondary" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Straßenroute extern in Google Maps prüfen</a></p><p class="form-note">Nur beim Öffnen werden die geografischen Punkte des gesamten Vorschlags an Google Maps übergeben. Die Zeitfenster sind weiterhin nicht geprüft.</p>':p.rows.some(r=>r.position)?'<p class="form-note">Bei mehr als vier geografischen Stopps bitte Teilstrecken separat prüfen.</p>':'')+'<p role="status" data-route-message></p>';
    out.querySelector('[data-route-commit]')?.addEventListener('click',async ()=>{
      const msg=out.querySelector('[data-route-message]'),fresh=calculate();
      if(!proposal||fresh.errors.length||snapshot(fresh)!==signature){msg.textContent='Planungsdaten haben sich geändert. Bitte neu berechnen.';return;}
      const chosen=[...out.querySelectorAll('[data-route-select]:checked')].map(e=>fresh.rows[Number(e.dataset.routeSelect)]).filter(r=>r&&!r.fixed);
      if(!chosen.length){msg.textContent='Bitte mindestens einen Besuchsvorschlag auswählen.';return;}
      if(!confirm(chosen.length+' Besuchsvorschläge als geplante, noch nicht mit Kunden vereinbarte Termine speichern?'))return;
      const backups=[];
      for(const row of chosen){
        const plant=plants.find(p=>p.id===row.plantId);if(!plant)continue;
        backups.push({plant,visits:plant.visits,updatedAt:plant.updatedAt});
        plant.visits=[...(plant.visits||[]),makeVisit({title:'Tourenvorschlag – '+row.plantName,start:values().date+'T'+row.startTime,end:values().date+'T'+row.endTime,appointmentType:'visit',status:'planned',purpose:'Tourenvorschlag; Kundenbestätigung und Straßenfahrzeit noch offen.',notes:row.reasons.join(' · ')})];plant.updatedAt=new Date().toISOString();
      }
      if(!await save()){for(const b of backups){b.plant.visits=b.visits;b.plant.updatedAt=b.updatedAt;}msg.textContent='Speicherung fehlgeschlagen.';return;}
      proposal=null;signature='';out.innerHTML='<p role="status">'+backups.length+' Besuchsvorschläge als geplante Termine gespeichert. Noch keine Zusage gegenüber dem Kunden.</p><button class="button secondary" type="button" data-route-open-calendar>Termine öffnen</button>';
      out.querySelector('[data-route-open-calendar]').onclick=refresh;
    });
  };
  return invalidate;
}
export function activityMetrics(plants,{from,to,employeeName='',plantId=''}={}){
  const inRange=v=>{const d=dayKey(v);return Boolean(d&&d>=from&&d<=to);};
  let calls=0,mails=0,receivedMails=0,unconfirmed=0,requests=0;
  for(const p of plants){
    if(plantId&&p.id!==plantId)continue;
    for(const c of p.communications||[]){
      if(employeeName&&c.employee!==employeeName)continue;
      const eventDate=communicationEventDate(c);
      if(c.type==='phone'&&['reached','callback'].includes(c.outcome)&&inRange(eventDate))calls++;
      else if(c.type==='mail'&&c.source==='manual'&&c.direction==='incoming'&&c.outcome==='received'&&inRange(eventDate))receivedMails++;
      else if(c.type==='mail'&&c.outcome==='sent'&&(c.source!=='manual'||c.direction==='outgoing')&&inRange(eventDate))mails++;
      else if(!c.outcome&&inRange(eventDate))unconfirmed++;
    }
    for(const r of p.productRequests||[])if(r.type==='offer'&&r.requestedAt&&inRange(r.requestedAt)&&(!employeeName||r.employee===employeeName))requests++;
  }
  return {calls,mails,receivedMails,unconfirmed,requests};
}
