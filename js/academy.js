import {PHASES,TASKS,TEMPLATE_VERSION,STATUS_LABELS,progress,transition,dueDate} from "./academy-onboarding.js";
export const ACADEMY_ROLES = Object.freeze(['employee','mentor','manager']);
export const ACADEMY_PATHS = Object.freeze([
  {id:'onboarding',title:'Onboarding',icon:'user',description:'Dein Weg vom ersten Arbeitstag zum selbstständigen Außendienst.',topics:['Preboarding','Woche 1 · Unternehmen und Systeme','Woche 2–4 · Fachwissen','Woche 5–8 · Praxis','Woche 9–12 · Eigenständiger Vertrieb','Monat 6 · Entwicklungsgespräch']},
  {id:'technical',title:'Fachakademie',icon:'calculator',description:'Verfahrenstechnik und Grundlagen der Abwasserbehandlung.',topics:['Mechanische Reinigung und Belebtschlamm','Nitrifikation und Denitrifikation','Phosphatfällung','Schlammalter und Schlammindex','Schlammentwässerung und Polymere'],links:[['Wissensdatenbank öffnen','knowledge'],['Verfahrenstechnik öffnen','calculators']]},
  {id:'products',title:'Produktakademie',icon:'box',description:'Wirkungsweisen, Anwendungsgebiete und Produktwissen.',topics:['Fällmittel','Polymere und Flockungshilfen','Schlammkonditionierung','Produktunterlagen und Anwendung'],links:[['Produktwissen öffnen','products']]},
  {id:'sales',title:'Vertriebsakademie',icon:'calendar',description:'Kundenkommunikation, Besuchsvorbereitung und Vertriebsprozesse.',topics:['Kundengespräch vorbereiten','Besuchsbericht und Nachbereitung','Anfragen, Angebote und Bestellungen']},
  {id:'assessment',title:'Wissenstests & Qualifikationen',icon:'tasks',description:'Lernkontrollen, Schulungsnachweise und Kompetenzentwicklung.',topics:['Wissenstests','Kompetenzmatrix','Schulungsnachweise']},
  {id:'simulation',title:'Praxis-Simulator',icon:'plant',description:'Anonymisierte Fallbeispiele und simulierte Anlagenstörungen.',topics:['Messwerte interpretieren','Ursachen eingrenzen','Lösungsansätze vergleichen']}
].map(path=>Object.freeze({...path,topics:Object.freeze(path.topics),links:Object.freeze((path.links||[]).map(Object.freeze))})));
const demo={states:{},role:'employee',start:'2027-01-04',history:[]};
const selectors={knowledge:'[data-knowledge-view="knowledge"]',calculators:'[data-primary-view="calculators"]',products:'[data-global-view="products"]'};
const icon=id=>`<svg aria-hidden="true"><use href="#icon-${id}"/></svg>`;
export function academyPath(id){return ACADEMY_PATHS.find(path=>path.id===id)||null;}
export function mountAcademy(root,{navigate=target=>document.querySelector(selectors[target])?.click()}={}){
  const showOverview=()=>{
    root.innerHTML=`<section class="academy-page"><div class="page-header"><div><h1>PlantAI Academy</h1><p class="subtitle">Onboarding, Fachwissen und berufliche Entwicklung.</p></div></div>
      <section class="academy-hero"><div><p class="academy-kicker">Deine Academy</p><h2>Wissen für die Praxis.</h2><p>Deine persönliche Einarbeitung: fünf Phasen, 32 Aufgaben und nachvollziehbare Freigaben.</p><button class="button academy-hero-button" type="button" data-academy-path="onboarding">Onboarding öffnen</button></div><div class="academy-hero-symbol">${icon('book')}</div></section>
      <section aria-labelledby="academy-paths"><h2 id="academy-paths">Lernbereiche</h2><div class="academy-grid">${ACADEMY_PATHS.map(path=>`<button class="academy-card" type="button" data-academy-path="${path.id}"><span class="academy-icon">${icon(path.icon)}</span><strong>${path.title}</strong><span>${path.description}</span><small>Lernpfad ansehen ›</small></button>`).join('')}</div></section>
      <section class="academy-status"><h2>Mein Lernfortschritt (Demo)</h2><p><strong>${progress(demo.states).confirmed} von 32</strong> Aufgaben bestätigt. Keine echten Mitarbeiterdaten; der Testfortschritt bleibt nur bis zum Neuladen erhalten.</p></section></section>`;
    root.querySelectorAll('[data-academy-path]').forEach(button=>button.addEventListener('click',()=>showPath(button.dataset.academyPath)));
  };
  const showPath=id=>{
    const path=academyPath(id);if(!path)return showOverview();
    if(id==='onboarding')return showOnboarding();
    root.innerHTML=`<section class="academy-page"><button class="button secondary" type="button" data-academy-back>‹ Academy</button><div class="page-header"><div><h1>${path.title}</h1><p class="subtitle">${path.description}</p></div></div><section class="academy-status"><h2>Geplanter Lernpfad</h2><p>Die Inhalte sind in Vorbereitung und noch nicht als Schulung freigegeben.</p><ol class="academy-topics">${path.topics.map(topic=>`<li>${topic}</li>`).join('')}</ol></section>${path.links.length?`<section class="academy-status"><h2>Bereits verfügbare Werkzeuge</h2><div class="academy-links">${path.links.map(([label,target])=>`<button type="button" class="button secondary" data-academy-link="${target}">${label}</button>`).join('')}</div></section>`:''}</section>`;
    root.querySelector('[data-academy-back]').addEventListener('click',()=>{showOverview();root.querySelector('[data-academy-path]')?.focus();});
    root.querySelectorAll('[data-academy-link]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.academyLink)));
    root.querySelector('h1')?.setAttribute('tabindex','-1');root.querySelector('h1')?.focus();
  };
  const displayDate=value=>value?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'–';
  const showOnboarding=(expanded)=>{
    const stats=progress(demo.states);
    const next=TASKS.find(t=>!demo.states[t.id]||['open','returned'].includes(demo.states[t.id]));
    const reviewer=demo.role==='reviewer';
    const chosen=expanded||PHASES.find(p=>p.tasks.some(t=>t.id===next?.id))?.id||PHASES[0].id;
    const action=(id,key,label)=>`<button class="button secondary" type="button" data-academy-task="${id}" data-academy-action="${key}">${label}</button>`;
    const taskRow=t=>{
      const state=demo.states[t.id]||'open';
      const actions=reviewer?(state==='submitted'?action(t.id,'confirm','Bestätigen')+action(t.id,'return','Rückfrage'):''):(['open','returned'].includes(state)?action(t.id,'submit','Zur Freigabe einreichen')+action(t.id,'block','Blockiert melden'):state==='blocked'?action(t.id,'reopen','Wieder öffnen'):'');
      return `<article class="academy-task"><div class="academy-task-main"><span class="academy-task-number">${String(t.id).padStart(2,'0')}</span><div><strong>${t.title}</strong><p>${t.owner}</p><span class="academy-task-status" data-status="${state}">${STATUS_LABELS[state]}</span></div></div>${actions?`<div class="academy-links">${actions}</div>`:''}</article>`;
    };
    root.innerHTML=`<section class="academy-page"><button class="button secondary" type="button" data-academy-back>‹ Academy</button>
      <div class="page-header"><div><h1>${reviewer?'Freigabe-Cockpit':'Meine Einarbeitung'}</h1><p class="subtitle">Demo-Mitarbeiter · Außendienst · Vorlage ${TEMPLATE_VERSION}</p></div></div>
      <p class="academy-demo-note">Isolierte Funktionsdemo. Rollenwechsel simuliert, keine Personalakte, keine echten Nachweise oder Nachrichten. Änderungen gelten nur bis zum Neuladen.</p>
      <div class="academy-role" role="group" aria-label="Demo-Ansicht"><button class="button secondary" type="button" data-academy-role="employee" aria-pressed="${!reviewer}">Mitarbeiter</button><button class="button secondary" type="button" data-academy-role="reviewer" aria-pressed="${reviewer}">Mentor / Fachstelle (Demo)</button></div>
      <section class="academy-hero academy-roadmap-hero"><div><p class="academy-kicker">90-Tage-Roadmap</p><h2>${stats.confirmed} / ${stats.total} Aufgaben bestätigt</h2><progress max="${stats.total}" value="${stats.confirmed}" aria-label="Bestätigte Aufgaben"></progress><p>${stats.percent} % abgeschlossen · ${stats.pending} warten auf Freigabe</p></div><div><label class="academy-start-label">Beispiel-Eintritt<input type="date" data-academy-start value="${demo.start}"></label></div></section>
      ${!reviewer&&next?`<section class="academy-status"><h2>Nächster Schritt</h2><strong>${next.title}</strong><p>Zuständig: ${next.owner}</p><button class="button primary" type="button" data-academy-next="${next.id}">Aufgabe ansehen</button></section>`:''}
      ${reviewer?`<section class="academy-status"><h2>Offene Freigaben</h2><p>${stats.pending} Aufgabe(n) zur Demo-Prüfung eingereicht.</p>${TASKS.filter(t=>demo.states[t.id]==='submitted').map(taskRow).join('')}</section>`:''}
      <section aria-label="Einarbeitungsphasen" class="academy-phases">${PHASES.map(p=>{const n=progress(demo.states,p.tasks);return `<details class="academy-phase" data-academy-phase="${p.id}" ${p.id===chosen?'open':''}><summary><span><strong>${p.title}</strong><small>${p.period} · Ziel: ${displayDate(dueDate(demo.start,p.due))}</small></span><strong>${n.confirmed}/${n.total}</strong></summary><div>${p.tasks.map(taskRow).join('')}</div></details>`;}).join('')}</section>
      <section class="academy-status"><h2>Verlauf (Demo)</h2>${demo.history.length?`<ul class="academy-history">${demo.history.slice(-8).reverse().map(e=>`<li>Aufgabe ${e.id}: ${STATUS_LABELS[e.state]} · ${e.role==='employee'?'Mitarbeiter':'Mentor / Fachstelle'} · ${e.time}</li>`).join('')}</ul>`:'<p>Keine Statusänderungen.</p>'}</section></section>`;
    root.querySelector('[data-academy-back]').addEventListener('click',showOverview);
    root.querySelectorAll('[data-academy-role]').forEach(b=>b.addEventListener('click',()=>{demo.role=b.dataset.academyRole;showOnboarding(chosen);}));
    root.querySelector('[data-academy-start]').addEventListener('change',e=>{if(dueDate(e.target.value,0)){demo.start=e.target.value;showOnboarding(chosen);}});
    root.querySelector('[data-academy-next]')?.addEventListener('click',e=>{const phase=PHASES.find(p=>p.tasks.some(t=>t.id===Number(e.currentTarget.dataset.academyNext)));const panel=root.querySelector('[data-academy-phase="'+phase.id+'"]');panel.open=true;panel.querySelector('summary')?.focus();panel.scrollIntoView({block:'start'});});
    root.querySelectorAll('[data-academy-action]').forEach(b=>b.addEventListener('click',()=>{const id=Number(b.dataset.academyTask),updated=transition(demo.states,id,b.dataset.academyAction,demo.role);if(updated===demo.states)return;demo.states=updated;demo.history.push({id,state:updated[id],role:demo.role,time:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})});showOnboarding(PHASES.find(p=>p.tasks.some(t=>t.id===id))?.id);}));
  };
  showOverview();
}
