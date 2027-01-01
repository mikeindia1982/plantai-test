import {trialReportLines} from "./visit-trials.js?v=0.12.1-r23-visit-trials";
import {registerFieldEditor,discardFieldEdits,hasFieldEdits} from "./field-edit-guard.js";
import {visitReportScope,readVisitReportMap,reportEntry,sameReport,saveVisitReport} from "./visit-report-core.js?v=0.12.1-r68-report-revision";
import {buildVisitReportPrintHtml} from "./visit-report-print.js?v=0.12.1-r69-report-print";
import {archiveRefs} from "./visit-report-archive-core.js?v=0.12.1-r70-report-archive";
import {archiveVisitReportPdf,readArchivedVisitReportPdf} from "./repositories/visit-report-archive.js?v=0.12.1-r70-report-archive";
(()=>{
  const STORAGE_PLANTS='abwasser-plants-v07';
  const STORAGE_ACTIVE_PLANT='abwasser-active-plant-v07';
  const STORAGE_PROFILE='abwasser-employee-profile-v087';
  const GUIDE_STORAGE='vta-visit-guide-v01';
  const CURRENT_VISIT_KEY='vta-current-visit-id-v01';

  const REASONS={
    routine:'Routinebesuch',problem:'Betriebsproblem',dosing:'Dosierungsoptimierung',technical:'Technikproblem',trial:'Versuch / Produkttest',complaint:'Reklamation',other:'Sonstiges'
  };
  const ANSWERS={
    operationalState:{normal:'Unauffällig',attention:'Auffällig',critical:'Kritisch'},
    problemArea:{biology:'Biologie',outlet:'Ablauf',sludge:'Schlamm',dosing:'Dosierung',dewatering:'Entwässerung',technology:'Technik',other:'Sonstiges'},
    severity:{low:'Beobachten',medium:'Handlungsbedarf',high:'Kritisch'},
    dosingTarget:{phosphorus:'Phosphatfällung',polymer:'Polymer',product:'Produktwechsel',consumption:'Verbrauch',fault:'Störung / Dosiertechnik'},
    dosingFinding:{no:'Keine weitere Auffälligkeit',yes:'Auffälligkeit dokumentiert'},
    technicalArea:{dosing:'Dosierstation',dewatering:'Entwässerung',tank:'Tankanlage',pump:'Pumpe',measurement:'Messtechnik',other:'Sonstiges'},
    trialPhase:{start:'Versuchsstart',check:'Zwischenkontrolle',finish:'Versuchsabschluss',evaluation:'Auswertung'},
    complaintArea:{product:'Produkt',delivery:'Lieferung',technical:'Technik',process:'Prozesswirkung',other:'Sonstiges'}
  };
  const ANSWER_LABELS={
    operationalState:'Anlagenzustand',problemArea:'Bereich',severity:'Dringlichkeit',dosingTarget:'Schwerpunkt',dosingFinding:'Zusätzliche Auffälligkeit',technicalArea:'Technikbereich',trialPhase:'Versuchsphase',complaintArea:'Reklamationsbereich'
  };
  const PROCESS_LABELS={
    'activated-sludge':'Belebtschlammverfahren',sbr:'Sequencing Batch Reactor (SBR)',mbr:'Membranbelebungsverfahren (MBR)','trickling-filter':'Tropfkörper','rotating-biological-contactor':'Scheibentauchkörper',mbbr:'Moving Bed Biofilm Reactor (MBBR)','fixed-bed':'Festbettverfahren',biofilter:'Biofilter','constructed-wetland':'Pflanzenkläranlage',lagoon:'Abwasserteich / Lagune',anaerobic:'Anaerobes Verfahren','physico-chemical':'Physikalisch-chemisches Verfahren',other:'Sonstiges'
  };
  const DOSING_PURPOSES={precipitant:'Fällmittel',polymer:'Polymer',carbon:'Kohlenstoffquelle',neutralization:'Neutralisationsmittel',defoamer:'Entschäumer',other:'Sonstiges'};
  const DEWATERING_PROCESSES={'screw-press':'Schneckenpresse','belt-press':'Siebbandpresse','filter-press':'Kammerfilterpresse',centrifuge:'Zentrifuge',mobile:'Mobile Entwässerung',dryingBed:'Trockenbeet',other:'Sonstiges'};
  const FINDING_LABELS={info:'Hinweis',warning:'Beobachten',critical:'Handlungsbedarf',task:'Aufgabe'};

  let finishBypassKey='';
  let scheduled=false;
  const runtimeTest=()=>document.documentElement.dataset.r44StorageTest==='true';
  const scopeNow=()=>visitReportScope(localStorage,{runtimeTest:runtimeTest()});
  const bootScope=scopeNow();
  const currentScope=()=>bootScope&&scopeNow()===bootScope?bootScope:'';

  function readJson(storage,key,fallback){
    try{const value=JSON.parse(storage.getItem(key)||'null');return value??fallback}catch{return fallback}
  }
  function esc(value=''){
    return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[char]));
  }
  function clean(value=''){return String(value??'').trim()}
  function readPlants(){const value=(globalThis.PlantAIPlantView?globalThis.PlantAIPlantView.read():readJson(localStorage,STORAGE_PLANTS,[]));return Array.isArray(value)?value:[]}
  function activePlantId(){return localStorage.getItem(STORAGE_ACTIVE_PLANT)||''}
  function activePlant(){const id=activePlantId();return readPlants().find(plant=>plant?.id===id)||null}
  function reportKey(plantId,visitId){return `${plantId}:${visitId}`}
  function readReport(plantId,visitId){return reportEntry(readVisitReportMap(localStorage),plantId,visitId)}
  function getReport(plantId,visitId){return currentScope()?readReport(plantId,visitId).report||null:null}
  function matchingVisit(plantId,visitId){
    if(!currentScope()||activePlantId()!==plantId)return null;
    const plant=activePlant(),visit=plant?.visits?.find(item=>item?.id===visitId);
    return visit?{plant,visit}:null;
  }
  function guideState(plantId,visitId){
    const all=readJson(localStorage,GUIDE_STORAGE,{});
    return all?.[`${plantId}:${visitId}`]||null;
  }
  function employeeName(){
    const profile=readJson(localStorage,STORAGE_PROFILE,{});
    return [profile?.firstName,profile?.lastName].map(clean).filter(Boolean).join(' ')||clean(profile?.jobTitle)||'';
  }
  function formatDate(value){
    if(!value)return '–';
    const date=new Date(value);
    if(Number.isNaN(date.getTime()))return clean(value)||'–';
    return new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(date);
  }
  function currentVisitContext(){
    const plant=activePlant();
    if(!plant)return null;
    const displayed=document.querySelector('.visit-workspace')?.dataset.visitId;
    const remembered=displayed||sessionStorage.getItem(CURRENT_VISIT_KEY)||'';
    let visit=(plant.visits||[]).find(item=>item?.id===remembered)||null;
    if(!visit&&!displayed){
      visit=[...(plant.visits||[])].filter(item=>item?.modeStatus==='active').sort((a,b)=>String(b.startedAt||b.start||'').localeCompare(String(a.startedAt||a.start||'')))[0]||null;
    }
    return visit?{plant,visit}:null;
  }
  function rememberVisitFromElement(target){
    if(target.closest?.('#startVisitMain, #startVisit, #startVisitCockpit')){sessionStorage.removeItem(CURRENT_VISIT_KEY);return}
    const open=target.closest?.('[data-open-visit]');
    if(open?.dataset.openVisit){sessionStorage.setItem(CURRENT_VISIT_KEY,open.dataset.openVisit);return}
    const appointment=target.closest?.('[data-appointment-action]');
    if(appointment?.dataset.visitId&&target.closest?.('[data-appt-action="start-visit"]'))sessionStorage.setItem(CURRENT_VISIT_KEY,appointment.dataset.visitId);
  }
  function liveValue(selector,fallback=''){
    const element=document.querySelector(selector);
    return element?clean(element.value):clean(fallback);
  }
  function snapshotVisit(visit){
    const workspace=document.querySelector('.visit-workspace');
    if(workspace?.dataset.visitId!==visit.id)return {...visit};
    const value=(selector,fallback='')=>{
      const element=workspace.querySelector(selector);
      return element?clean(element.value):clean(fallback);
    };
    const measurements={...(visit.measurements||{})};
    const comparison={...(visit.comparison||{})};
    const walkthrough={...(visit.walkthrough||{})};
    for(const key of ['flow','pOut','nh4Out','cakeTs','polymer','custom'])measurements[key]=value(`[name="vm.${key}"]`,measurements[key]);
    for(const key of ['beforeProduct','afterProduct','beforeDose','afterDose','beforeCost','afterCost','beforeQuality','afterQuality'])comparison[key]=value(`[name="vc.${key}"]`,comparison[key]);
    for(const key of ['status','since','measures','notes'])walkthrough[key]=value(`[name="vw.${key}"]`,walkthrough[key]);
    const symptomFields=[...workspace.querySelectorAll('[name^="vw.symptom."]')];
    if(symptomFields.length)walkthrough.symptoms=symptomFields.filter(el=>el.checked).map(el=>el.name.slice('vw.symptom.'.length));
    return {
      ...visit,
      initialSituation:value('[name="vr.initialSituation"]',visit.initialSituation),
      workPerformed:value('[name="vr.workPerformed"]',visit.workPerformed),
      chemistryChanges:value('[name="vr.chemistryChanges"]',visit.chemistryChanges),
      settingChanges:value('[name="vr.settingChanges"]',visit.settingChanges),
      result:value('[name="vr.result"]',visit.result),
      recommendation:value('[name="vr.recommendation"]',visit.recommendation),
      nextSteps:value('[name="vr.nextSteps"]',visit.nextSteps),
      summary:value('#visitSummary',visit.summary||visit.notes),
      measurements,comparison,walkthrough
    };
  }
  function addSection(sections,id,title,parts){
    const text=(Array.isArray(parts)?parts:[parts]).map(clean).filter(Boolean).join('\n');
    if(text)sections.push({id,title,text});
  }
  function guideContextLines(state){
    const lines=[];
    if(state?.reason)lines.push(`Anlass: ${REASONS[state.reason]||state.reason}`);
    for(const [id,value] of Object.entries(state?.answers||{})){
      if(!value||!ANSWER_LABELS[id])continue;
      lines.push(`${ANSWER_LABELS[id]}: ${ANSWERS[id]?.[value]||value}`);
    }
    return lines;
  }
  function intakeLines(state,plant){
    const x=state?.intake||{};
    const lines=[];
    const process=x.mainProcess||plant?.master?.mainProcess||'';
    if(process)lines.push(`Hauptverfahren: ${PROCESS_LABELS[process]||process}`);
    if(x.capacityPE||plant?.master?.capacityPE)lines.push(`Ausbaugröße: ${x.capacityPE||plant.master.capacityPE} EW`);
    if(x.actualPE||plant?.master?.actualPE)lines.push(`Tatsächliche Belastung: ${x.actualPE||plant.master.actualPE} EW`);
    if(x.dosingPresent==='yes'){
      const details=[DOSING_PURPOSES[x.dosingPurpose]||x.dosingPurpose,x.dosingProduct,x.dosingManufacturer].map(clean).filter(Boolean).join(' · ');
      lines.push(`Dosierung: ${details||'vorhanden'}`);
    }else if(x.dosingPresent==='no')lines.push('Dosierung: nicht vorhanden');
    if(x.dewateringPresent==='yes'){
      const details=[DEWATERING_PROCESSES[x.dewateringProcess]||x.dewateringProcess,x.dewateringManufacturer,x.dewateringModel,x.dewateringYear?`Baujahr ${x.dewateringYear}`:''].map(clean).filter(Boolean).join(' · ');
      lines.push(`Schlammentwässerung: ${details||'vorhanden'}`);
    }else if(x.dewateringPresent==='no')lines.push('Schlammentwässerung: nicht vorhanden');
    if(x.parking)lines.push(`Parkmöglichkeit: ${x.parking}`);
    if(x.gate)lines.push(`Tor / Zufahrt: ${x.gate}`);
    if(x.registration)lines.push(`Anmeldung: ${x.registration}`);
    if(x.ppe)lines.push(`PSA: ${x.ppe}`);
    return lines;
  }
  function measurementLines(visit){
    const m=visit.measurements||{};
    const rows=[['Volumenstrom',m.flow,'m³/d'],['Pges Ablauf',m.pOut,'mg/l'],['NH₄-N Ablauf',m.nh4Out,'mg/l'],['Kuchen-TS',m.cakeTs,'%'],['Polymer',m.polymer,'kg WS/t TS']];
    const lines=rows.filter(([,value])=>clean(value)).map(([label,value,unit])=>`${label}: ${clean(value)} ${unit}`);
    if(clean(m.custom))lines.push(clean(m.custom));
    return lines;
  }
  function comparisonLines(visit){
    const c=visit.comparison||{};
    const rows=[
      ['Produkt',c.beforeProduct,c.afterProduct],['Dosierung',c.beforeDose,c.afterDose],['Kosten',c.beforeCost,c.afterCost],['Ergebnisqualität',c.beforeQuality,c.afterQuality]
    ];
    return rows.filter(([,before,after])=>clean(before)||clean(after)).map(([label,before,after])=>`${label}: vorher ${clean(before)||'–'} · nachher ${clean(after)||'–'}`);
  }
  function findingLines(visit){
    return (visit.findings||[]).map(item=>clean(item?.text)?`${FINDING_LABELS[item.severity]||'Hinweis'}: ${clean(item.text)}`:'').filter(Boolean);
  }
  function taskLines(plant,visit){
    return (plant.actions||[]).filter(action=>action?.sourceVisitId===visit.id&&action.status!=='done').map(action=>{
      const due=clean(action.dueDate);
      return due?`${clean(action.title)} (fällig ${due})`:clean(action.title);
    }).filter(Boolean);
  }
  function walkthroughLines(visit){
    const w=visit.walkthrough||{};
    const states={normal:'Unauffällig',attention:'Auffälligkeiten',critical:'Akute Störung / Havarie',limited:'Nicht oder nur teilweise möglich'};
    const symptoms={'floating-sludge':'Schwimmschlamm',bulking:'Blähschlamm / Absetzprobleme',foam:'Schaum','rising-sludge':'Aufsteigender Schlamm / Gasbildung',solids:'Feststoffaustrag',nitrification:'Nitrifikation auffällig',denitrification:'Denitrifikation auffällig',floc:'Schwache Flockenbildung',phosphorus:'Phosphorablauf auffällig',dewatering:'Entwässerung auffällig',odor:'Geruch',other:'Sonstiges'};
    return [w.status?('Gesamteindruck: '+(states[w.status]||w.status)):'',Array.isArray(w.symptoms)&&w.symptoms.length?('Beobachtete Auffälligkeiten: '+w.symptoms.map(id=>symptoms[id]||id).join(', ')):'',w.since?('Seit: '+w.since):'',w.measures?('Bisherige Maßnahmen / Wirkung: '+w.measures):'',w.notes].filter(Boolean);
  }
  function buildDraft(plant,rawVisit){
    const visit=snapshotVisit(rawVisit);
    const state=guideState(plant.id,visit.id);
    const firstIntake=state?.mode==='first-intake';
    const sections=[];
    const purpose=[];
    if(firstIntake)purpose.push('Erstaufnahme einer neu angelegten Anlage vor Ort.');
    purpose.push(...guideContextLines(state));
    if(clean(visit.purpose))purpose.push(`Termin-Anlass: ${clean(visit.purpose)}`);
    if(clean(visit.objective))purpose.push(`Ziel: ${clean(visit.objective)}`);
    addSection(sections,'purpose',firstIntake?'Anlass der Erstaufnahme':'Anlass und Ziel',purpose);
    if(firstIntake)addSection(sections,'intake','Anlagen-Erstaufnahme',intakeLines(state,plant));
    addSection(sections,'walkthrough','Anlagenrundgang und Bedarfsermittlung',walkthroughLines(visit));
    for(const trialSection of trialReportLines(visit.trials))addSection(sections,trialSection.id,trialSection.title,trialSection.lines);
    addSection(sections,'findings','Feststellungen',[clean(visit.initialSituation),...findingLines(visit)]);
    addSection(sections,'measurements','Betriebs- und Messwerte',measurementLines(visit));
    addSection(sections,'work','Durchgeführte Tätigkeiten',visit.workPerformed);
    addSection(sections,'changes','Änderungen / Optimierung',[clean(visit.chemistryChanges)?`Chemie / Produkt: ${clean(visit.chemistryChanges)}`:'',clean(visit.settingChanges)?`Einstellungen / Maschine: ${clean(visit.settingChanges)}`:'',...comparisonLines(visit)]);
    addSection(sections,'result','Ergebnis',visit.result);
    addSection(sections,'recommendation','Empfehlung',visit.recommendation);
    addSection(sections,'next','Offene Punkte / nächste Schritte',[clean(visit.nextSteps),...taskLines(plant,visit)]);
    addSection(sections,'summary','Besuchsnotiz',visit.summary);
    if(!sections.length)addSection(sections,'note','Dokumentation','Es wurden keine zusätzlichen Berichtsinhalte erfasst.');
    return {
      type:firstIntake?'first-intake':'visit-report',
      title:firstIntake?'Bericht zur Anlagen-Erstaufnahme':'Besuchsbericht',
      sections,
      photoIds:(visit.photos||[]).map(photo=>photo.id).filter(Boolean),
      guideSnapshot:state?{mode:state.mode||'standard',reason:state.reason||'',answers:{...(state.answers||{})},intake:{...(state.intake||{})}}:null
    };
  }
  function reportFromDialog(dialog,plant,visit,draft,existing){
    const now=new Date().toISOString();
    const sections=[...dialog.querySelectorAll('[data-report-section]')].map(block=>({
      id:block.dataset.reportSection,
      title:clean(block.querySelector('[data-report-section-title]')?.value)||'Abschnitt',
      text:clean(block.querySelector('[data-report-section-text]')?.value)
    })).filter(section=>section.text);
    const profile=readJson(localStorage,STORAGE_PROFILE,{});
    return {
      id:existing?.id||`visit-report-${visit.id}`,
      plantId:plant.id,
      visitId:visit.id,
      type:draft.type,
      title:clean(dialog.querySelector('[data-report-title]')?.value)||draft.title,
      status:'approved',
      revision:Number(existing?.revision||0)+1,
      createdAt:existing?.createdAt||now,
      updatedAt:now,
      approvedAt:now,
      visitDate:visit.start||visit.startedAt||now,
      completedAt:visit.completedAt||'',
      plantName:clean(plant.master?.name)||'Unbenannte Anlage',
      plantNumber:clean(plant.master?.internalNumber),
      operator:clean(plant.operator?.name),
      contact:clean(visit.contact),
      employee:[profile?.firstName,profile?.lastName].map(clean).filter(Boolean).join(' ')||clean(profile?.jobTitle),
      sections,
      photoIds:draft.photoIds,
      guideSnapshot:draft.guideSnapshot,
      ...(existing?.pdfArchives!==undefined?{pdfArchives:existing.pdfArchives}:{})
    };
  }
  function reportPhotosHtml(visit,report){
    const ids=new Set(report?.photoIds||[]);
    const photos=(visit.photos||[]).filter(photo=>!Array.isArray(report?.photoIds)||ids.has(photo.id));
    if(!photos.length)return '';
    return `<section class="visit-report-photos"><h3>Fotodokumentation</h3><div class="visit-report-photo-grid">${photos.map(photo=>`<figure><img src="${photo.dataUrl}" alt="${esc(photo.name||'Besuchsfoto')}"><figcaption>${esc(photo.name||'Besuchsfoto')}</figcaption></figure>`).join('')}</div></section>`;
  }
  function reportText(report){
    const meta=[report.plantName,report.plantNumber?`Anlagennummer: ${report.plantNumber}`:'',`Datum: ${formatDate(report.visitDate)}`,report.contact?`Ansprechpartner: ${report.contact}`:'',report.employee?`Mitarbeiter: ${report.employee}`:''].filter(Boolean).join('\n');
    const sections=(report.sections||[]).map(section=>`${section.title}\n${section.text}`).join('\n\n');
    return `${report.title}\n${meta}\n\n${sections}`.trim();
  }
  function showReportDialog({plant,visit,finishAfter=false,regenerate=false}){
    const old=document.querySelector('#visitReportDialog');
    if(old){if(!discardFieldEdits(old))return;try{old.close()}catch{}old.remove();}
    const scope=currentScope(),context=matchingVisit(plant.id,visit.id);
    if(!scope||!context)return alert('Arbeitsbereich oder Besuch geändert. Bitte erneut öffnen.');
    const {report:existing,error}=readReport(plant.id,visit.id);
    if(error)return alert(error);
    const finishControl=finishAfter?document.querySelector('#finishVisit'):null;
    const finishWorkspace=finishAfter?document.querySelector('.visit-workspace'):null;
    if(finishAfter&&(!finishControl||finishWorkspace?.dataset.visitId!==visit.id))return alert('Besuch nicht mehr geöffnet.');
    // Preserve the approved, user-edited version even when finishing the visit.
    const useSaved=Boolean(existing&&!regenerate);
    // Reuse the native plant workflow, not a second task storage path.
    const followUpControl=()=>document.querySelector(`[data-visit-followup="${CSS.escape(visit.id)}"]`);
    const showFollowUps=useSaved&&existing.status==='approved'&&!finishAfter&&context.visit.status==='done'&&Boolean(followUpControl());
    const draft=useSaved?{type:existing.type,title:existing.title,sections:existing.sections||[],photoIds:existing.photoIds||[],guideSnapshot:existing.guideSnapshot||null}:buildDraft(context.plant,context.visit);
    const archived=useSaved&&existing.status==='approved'?archiveRefs(existing):{refs:[]};
    const archiveMarkup=useSaved&&existing.status==='approved'?`<section class="visit-report-archive" data-report-archive><h3>PDF-Archiv</h3>${archived.error?'<p class="form-note">'+esc(archived.error)+'</p>':(archived.refs.length?'<div class="visit-report-archive-list">'+archived.refs.map((ref,index)=>'<article><div><strong>Revision '+ref.revision+' · '+esc(ref.fileName)+'</strong><small>Archiviert '+esc(formatDate(ref.archivedAt))+' · '+Math.ceil(ref.size/1024)+' KB</small></div><button type="button" class="button secondary" data-report-archive-open="'+index+'">PDF öffnen</button></article>').join('')+'</div>':'<p class="form-note">Noch keine PDF archiviert.</p>')+(archived.refs.some(ref=>ref.revision===existing.revision)?'':'<p class="form-note">Über „PDF / Drucken“ erzeugte Datei auswählen und Revision '+existing.revision+' zuordnen. Dateiinhalte werden nicht automatisch abgeglichen. Maximal 8 MiB.</p><div class="visit-report-archive-controls"><label class="field-label">PDF-Datei<input type="file" data-report-archive-file accept="application/pdf,.pdf"></label><button type="button" class="button secondary" data-report-archive-save disabled>PDF archivieren</button></div>')}</section>`:'';
    const dialog=document.createElement('dialog');
    dialog.id='visitReportDialog';
    dialog.className='visit-report-dialog';
    dialog.innerHTML=`<div class="visit-report-shell">
      <div class="visit-report-head"><div><p class="eyebrow">${useSaved?'Gespeicherter Bericht · Revision '+Number(existing.revision||1):'Automatisch vorbereitet'}</p><input class="visit-report-title-input" data-report-title value="${esc(draft.title)}" aria-label="Berichtstitel"><p>${esc(plant.master?.name||'Unbenannte Anlage')} · ${esc(formatDate(visit.start||visit.startedAt))}</p></div><span class="visit-report-status">${useSaved?'Freigegeben':'Entwurf'}</span></div>
      <div class="visit-report-meta"><span><small>Anlage</small><strong>${esc(plant.master?.name||'Unbenannte Anlage')}</strong></span>${plant.master?.internalNumber?`<span><small>Anlagennummer</small><strong>${esc(plant.master.internalNumber)}</strong></span>`:''}${visit.contact?`<span><small>Ansprechpartner</small><strong>${esc(visit.contact)}</strong></span>`:''}${employeeName()?`<span><small>Mitarbeiter</small><strong>${esc(employeeName())}</strong></span>`:''}</div>
      <p class="visit-report-note">${useSaved?'Die gespeicherte Fassung bleibt Grundlage. Nur auf ausdrücklichen Wunsch wird sie aus aktuellen Besuchsdaten neu erstellt.':'Der Entwurf wird aus erfassten Besuchsdaten und festen Textbausteinen erzeugt. Nicht ausgefüllte Bereiche erscheinen nicht.'}</p>
      <div class="visit-report-sections">${(draft.sections||[]).map(section=>`<section data-report-section="${esc(section.id)}"><input data-report-section-title value="${esc(section.title)}" aria-label="Abschnittstitel"><textarea data-report-section-text rows="${Math.max(3,Math.min(8,clean(section.text).split('\n').length+1))}">${esc(section.text)}</textarea></section>`).join('')}</div>
      ${reportPhotosHtml(visit,{photoIds:draft.photoIds})}
      ${archiveMarkup}
      <p role="status" class="form-note" data-report-message></p><div class="visit-report-actions">${existing?'<button type="button" class="button secondary" data-report-regenerate>Aus Besuchsdaten neu erstellen</button>':''}<button type="button" class="button secondary" data-report-close>${finishAfter?'Zurück zum Besuch':'Schließen'}</button><button type="button" class="button secondary" data-report-copy>Text kopieren</button>${showFollowUps?'<button type="button" class="button secondary" data-report-followups>Folgeaufgaben</button>':''}${useSaved&&existing.status==='approved'&&Number.isSafeInteger(existing.revision)&&existing.revision>0?'<button type="button" class="button secondary" data-report-print>PDF / Drucken</button>':''}<button type="button" class="button primary" data-report-approve>${finishAfter?'Bericht freigeben & Besuch beenden':'Änderungen speichern'}</button></div>
    </div>`;
    document.body.appendChild(dialog);
    const close=()=>{try{dialog.close()}catch{}dialog.remove()};
    const guard=registerFieldEditor(dialog,{onDiscard:close,watch:false});
    // File selection is an independent explicit attachment, not a report edit.
    for(const event of ['input','change'])dialog.addEventListener(event,e=>{if(e.target.matches('[data-report-title],[data-report-section-title],[data-report-section-text]'))guard.mark();});
    let archiveBusy=false;
    const message=dialog.querySelector('[data-report-message]');
    const requestClose=()=>{if(discardFieldEdits(dialog)){guard.clean();close();}};
    const validateContext=()=>{
      if(!dialog.isConnected||currentScope()!==scope||!matchingVisit(plant.id,visit.id))return 'Arbeitsbereich oder Besuch geändert. Bitte erneut öffnen.';
      if(finishAfter&&(!finishControl.isConnected||!finishWorkspace.isConnected||document.querySelector('#finishVisit')!==finishControl||finishWorkspace.dataset.visitId!==visit.id))return 'Besuch nicht mehr geöffnet. Bitte erneut öffnen.';
      return '';
    };
    dialog.querySelector('[data-report-close]').onclick=requestClose;
    dialog.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
    const archiveOptions={storage:localStorage,scope,runtimeTest:runtimeTest(),canAccess:()=>!validateContext()&&!hasFieldEdits(dialog)};
    const fileInput=dialog.querySelector('[data-report-archive-file]'),archiveSave=dialog.querySelector('[data-report-archive-save]');
    if(fileInput&&archiveSave){
      fileInput.onchange=()=>{archiveSave.disabled=archiveBusy||!fileInput.files?.length;};
      archiveSave.onclick=async()=>{
        const failure=validateContext();
        if(failure||hasFieldEdits(dialog)){message.textContent=failure||'Bitte Änderungen zuerst speichern und die freigegebene Fassung erneut öffnen.';return;}
        if(archiveBusy||!fileInput.files?.length)return;
        if(!confirm('Diese Datei als PDF zu Revision '+existing.revision+' archivieren? Bitte bestätige, dass sie genau zu dieser Berichtsfassung gehört. Eine Inhaltsprüfung findet nicht statt.'))return;
        archiveBusy=true;archiveSave.disabled=true;fileInput.disabled=true;message.textContent='';
        let result;
        try{result=await archiveVisitReportPdf(fileInput.files[0],existing,archiveOptions);}
        catch{result={error:'PDF konnte nicht lokal archiviert werden.'};}
        archiveBusy=false;
        if(!dialog.isConnected)return;
        if(!result.ok){fileInput.disabled=false;archiveSave.disabled=false;message.textContent=result.error;return;}
        guard.clean();close();showReportDialog({plant,visit,finishAfter});
      };
    }
    dialog.querySelectorAll('[data-report-archive-open]').forEach(button=>button.onclick=async()=>{
      const failure=validateContext();
      if(failure||hasFieldEdits(dialog)){message.textContent=failure||'Bitte Änderungen zuerst speichern und die freigegebene Fassung erneut öffnen.';return;}
      if(archiveBusy)return;
      const ref=archived.refs?.[Number(button.dataset.reportArchiveOpen)];
      if(!ref)return;
      let tab;
      try{tab=window.open('about:blank','_blank');if(!tab)throw Error('blockiert');tab.opener=null;}
      catch{message.textContent='PDF-Ansicht konnte nicht geöffnet werden. Bitte neue Tabs erlauben.';return;}
      archiveBusy=true;button.disabled=true;
      let result;
      try{result=await readArchivedVisitReportPdf(existing,ref,archiveOptions);}
      catch{result={error:'PDF konnte nicht lokal gelesen werden.'};}
      archiveBusy=false;button.disabled=false;
      if(!result.blob||validateContext()){
        try{tab.close()}catch{}
        if(dialog.isConnected)message.textContent=result.error||'Arbeitsbereich oder Besuch geändert. Bitte erneut öffnen.';
        return;
      }
      const blobUrl=URL.createObjectURL(result.blob);
      try{tab.location.replace(blobUrl);message.textContent='';setTimeout(()=>URL.revokeObjectURL(blobUrl),300000);}
      catch{URL.revokeObjectURL(blobUrl);try{tab.close()}catch{}message.textContent='PDF konnte nicht angezeigt werden.';}
    });
    const followUpsButton=dialog.querySelector('[data-report-followups]');
    if(followUpsButton)followUpsButton.onclick=()=>{
      const failure=validateContext(),latest=readReport(plant.id,visit.id),current=matchingVisit(plant.id,visit.id),control=followUpControl();
      if(failure||latest.error||!sameReport(latest.report,existing)||current?.visit.status!=='done'||!control?.isConnected){message.textContent=failure||latest.error||'Bericht oder Besuch wurde geändert. Bitte erneut öffnen.';return;}
      if(archiveBusy||hasFieldEdits(dialog)){message.textContent='Bitte Änderungen zuerst speichern und die freigegebene Fassung erneut öffnen.';return;}
      guard.clean();close();control.click();
    };
    const regenerateButton=dialog.querySelector('[data-report-regenerate]');
    if(regenerateButton)regenerateButton.onclick=()=>{
      const failure=validateContext(),latest=readReport(plant.id,visit.id);
      if(failure||latest.error||!sameReport(latest.report,existing)){message.textContent=failure||latest.error||'Der Bericht wurde zwischenzeitlich geändert. Bitte erneut öffnen.';return;}
      if(!confirm('Bericht aus Besuchsdaten neu erstellen? Manuell bearbeitete Texte werden im Entwurf ersetzt. Die gespeicherte Fassung bleibt bis zum Speichern unverändert.'))return;
      guard.clean();close();showReportDialog({plant,visit,finishAfter,regenerate:true});
    };
    const printButton=dialog.querySelector('[data-report-print]');
    if(printButton)printButton.onclick=()=>{
      const failure=validateContext();
      if(failure){message.textContent=failure;return;}
      if(hasFieldEdits(dialog)){message.textContent='Bitte Änderungen zuerst speichern und die freigegebene Fassung erneut öffnen.';return;}
      const latest=readReport(plant.id,visit.id),current=matchingVisit(plant.id,visit.id);
      if(!current||latest.error||!sameReport(latest.report,existing)){message.textContent=latest.error||'Der Bericht wurde zwischenzeitlich geändert. Bitte erneut öffnen.';return;}
      const result=buildVisitReportPrintHtml(latest.report,current.visit,{plantId:current.plant.id,scope});
      if(result.error){message.textContent=result.error;return;}
      const blobUrl=URL.createObjectURL(new Blob([result.html],{type:'text/html;charset=utf-8'}));
      let tab;
      try{
        tab=window.open('about:blank','_blank');
        if(!tab)throw Error('Druckansicht blockiert');
        tab.opener=null;
        tab.location.replace(blobUrl);
        message.textContent='';
        setTimeout(()=>URL.revokeObjectURL(blobUrl),300000);
      }catch{
        URL.revokeObjectURL(blobUrl);
        try{tab?.close()}catch{}
        message.textContent='Druckansicht konnte nicht geöffnet werden. Bitte neue Tabs für diese Seite erlauben und erneut versuchen.';
      }
    };
    dialog.querySelector('[data-report-copy]').onclick=async()=>{
      const failure=validateContext();if(failure){message.textContent=failure;return;}
      const preview=reportFromDialog(dialog,plant,visit,draft,existing);
      try{await navigator.clipboard.writeText(reportText(preview));const button=dialog.querySelector('[data-report-copy]');button.textContent='Kopiert';setTimeout(()=>{if(button)button.textContent='Text kopieren'},1200)}catch{alert('Der Berichtstext konnte nicht in die Zwischenablage kopiert werden.')}
    };
    dialog.querySelector('[data-report-approve]').onclick=()=>{
      if(archiveBusy){message.textContent='Bitte warten, bis der PDF-Archivvorgang abgeschlossen ist.';return;}
      const failure=validateContext();
      if(failure){message.textContent=failure;return;}
      if(finishAfter){
        const draftStatus=document.querySelector('#visitDraftStatus')?.textContent||'';
        if(draftStatus.startsWith('Wird gespeichert')||draftStatus.startsWith('Nicht gespeichert')){message.textContent='Besuchsdaten noch nicht gespeichert. Bitte zuerst die Besuchseingaben sichern.';return;}
      }
      const report=reportFromDialog(dialog,plant,visit,draft,existing);
      const result=saveVisitReport(localStorage,report,existing,{scope,runtimeTest:runtimeTest()});
      if(!result.ok){message.textContent=result.error;return;}
      guard.clean();close();
      if(finishAfter){
        finishBypassKey=reportKey(plant.id,visit.id);
        try{finishControl.click();}finally{finishBypassKey='';}
      }else{
        enhanceVisitReports();
      }
    };
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  }
  function addVisitModeReportButton(){
    const workspace=document.querySelector('.visit-workspace');
    const finish=document.querySelector('#finishVisit');
    if(!currentScope()||!workspace||!finish)return;
    const context=currentVisitContext();
    if(!context)return;
    const {plant,visit}=context;
    sessionStorage.setItem(CURRENT_VISIT_KEY,visit.id);
    const existing=getReport(plant.id,visit.id);
    const oldButton=document.querySelector('[data-visit-report-open]');
    const button=oldButton||document.createElement('button');
    button.type='button';
    button.className='button secondary';
    button.dataset.visitReportOpen='true';
    const label=existing?'Besuchsbericht ansehen':'Berichtsvorschau';
    if(button.textContent!==label)button.textContent=label;
    button.onclick=()=>{
      const current=currentVisitContext();
      if(!current||current.plant.id!==plant.id||current.visit.id!==visit.id)return;
      showReportDialog({...current,finishAfter:false});
    };
    if(!oldButton)finish.insertAdjacentElement('beforebegin',button);
    if(existing){
      const oldBadge=workspace.previousElementSibling?.classList.contains('visit-report-inline-status')?workspace.previousElementSibling:null;
      const badge=oldBadge||document.createElement('div');
      badge.className='visit-report-inline-status';
      const markup=`<span>✓ Bericht freigegeben</span><small>Revision ${Number(existing.revision||1)} · ${esc(formatDate(existing.updatedAt))}</small>`;
      if(badge.dataset.reportMarkup!==markup){badge.innerHTML=markup;badge.dataset.reportMarkup=markup;}
      if(!oldBadge)workspace.insertAdjacentElement('beforebegin',badge);
    }
  }
  function addHistoryReportButtons(){
    if(!currentScope())return;
    const plant=activePlant();
    if(!plant)return;
    document.querySelectorAll('[data-open-visit]').forEach(open=>{
      const visitId=open.dataset.openVisit;
      if(!visitId||open.parentElement?.querySelector(`[data-history-report="${CSS.escape(visitId)}"]`))return;
      const report=getReport(plant.id,visitId);
      if(!report)return;
      const visit=(plant.visits||[]).find(item=>item.id===visitId);
      if(!visit)return;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.historyReport=visitId;
      button.textContent='Besuchsbericht';
      button.onclick=event=>{event.stopPropagation();showReportDialog({plant,visit,finishAfter:false})};
      open.insertAdjacentElement('afterend',button);
    });
  }
  function enhanceVisitReports(){
    addVisitModeReportButton();
    addHistoryReportButtons();
  }
  function scheduleEnhancement(){
    if(scheduled)return;
    scheduled=true;
    queueMicrotask(()=>{scheduled=false;try{enhanceVisitReports()}catch(error){console.warn('Besuchsbericht-Erweiterung konnte nicht aktualisiert werden.',error)}});
  }

  document.addEventListener('click',event=>{
    rememberVisitFromElement(event.target);
    const finish=event.target.closest?.('#finishVisit');
    if(!finish||!currentScope())return;
    const context=currentVisitContext();
    if(!context)return;
    const {plant,visit}=context;
    if(finishBypassKey===reportKey(plant.id,visit.id)){finishBypassKey='';return}
    if(visit.modeStatus==='completed'||/wieder öffnen/i.test(finish.textContent||''))return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    showReportDialog({plant,visit,finishAfter:true});
  },true);

  const observer=new MutationObserver(scheduleEnhancement);
  observer.observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('pageshow',scheduleEnhancement);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleEnhancement()});
  document.addEventListener('DOMContentLoaded',scheduleEnhancement,{once:true});
  scheduleEnhancement();
})();