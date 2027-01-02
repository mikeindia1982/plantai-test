import {registerFieldEditor,discardFieldEdits} from './field-edit-guard.js';
import {activityMetrics} from './field-planning-ui.js?v=0.12.1-r67-manual-mail';
import {salesReport,contractForecast,employeeKey,weekRange,salesPeriodRange,localDay,normalizeContract,validContract,salesReportAllowed} from './sales-controlling-core.js?v=0.12.1-r72-sales-report';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>Number.isFinite(n)?new Intl.NumberFormat('de-DE',{maximumFractionDigits:d}).format(n):'–';
const kg=n=>fmt(n/1000,3)+' t';
const money=n=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(n);
const date=v=>v?String(v).split('-').reverse().join('.'):'–';
const option=(id,label,selected='')=>'<option value="'+esc(id)+'"'+(id===selected?' selected':'')+'>'+esc(label)+'</option>';
const readOffers=()=>{try{const v=JSON.parse(localStorage.getItem('vta-sales-offers-v01')||'[]');if(!Array.isArray(v)||v.some(o=>!o||typeof o!=='object'||Array.isArray(o)))throw Error('Ungültiger Angebotsbestand');return v;}catch{return null;}};
const input=(name,label,type='text',value='',attrs='')=>'<label class="field-label">'+esc(label)+'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
const metric=(label,value)=>'<article><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></article>';
const table=(headers,rows,kind='')=>'<div class="sales-report-table"'+(kind?' data-sales-table="'+esc(kind)+'"':'')+'><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const valueText=(known,priced,missing)=>priced?(missing?'Teilwert ':'')+money(known):missing?'Unbekannt':'–';
const tankerText=(known,missing)=>fmt(known,0)+(missing?' + unbekannt':'');
function salesSummaryMarkup(report){
  const employeeRows=report.employees.map(g=>[g.employeeName,g.offerCount,kg(g.grossKg),kg(g.cancelledKg),kg(g.kg),tankerText(g.tankers,g.tankerUnknown),valueText(g.knownValue,g.pricedCount,g.missingPrices),g.missingPrices]);
  const productRows=report.groups.map(g=>[g.employeeName,g.productName,kg(g.grossKg),kg(g.cancelledKg),kg(g.kg),valueText(g.knownValue,g.pricedCount,g.missingPrices),g.missingPrices]);
  return '<div data-sales-summary><div class="sales-main-kpis">'+metric('Bestellt nach Storno',kg(report.kg))+metric('Tankwagen nach Storno',tankerText(report.tankers,report.tankerUnknown))+metric('Erstellte Kundenangebote',report.offerCount)+metric('Bestellwert nach Storno',valueText(report.knownValue,report.pricedCount,report.unpricedCount))+'</div><div class="sales-volume-breakdown">'+metric('Bestellt vor Storno',kg(report.grossKg))+metric('Storniert',kg(report.cancelledKg))+'</div></div>'+
    '<p class="form-note">Bestellwert aus gespeicherten Preisen je kg, kein fakturierter Umsatz. Fehlende Preise sind unbekannt. Bestellmengen und Stornos werden am jeweiligen Buchungsdatum gezählt; Lieferungen zählen nicht erneut. Angebote werden nach Anlage und Angebotsnummer dedupliziert.</p>'+
    (report.unpricedCount?'<p role="status">'+report.unpricedCount+' Buchungen ohne Preis; bekannte Mengen mit Preis: '+kg(report.pricedKg)+'.</p>':'')+
    (report.unverified.length?'<p role="status">'+report.unverified.length+' ältere Bestell-/Lieferpositionen ohne bestätigte Bestellmenge sind ausgeschlossen.</p>':'')+
    (report.missingEmployee?'<p>'+report.missingEmployee+' Bestellbuchungen ohne Mitarbeiterzuordnung.</p>':'')+
    (report.ambiguousOffers||report.unassignedOffers?'<p>'+report.ambiguousOffers+' Angebote mit widersprüchlicher und '+report.unassignedOffers+' ohne Mitarbeiterzuordnung sind nicht einem Mitarbeiter zugerechnet.</p>':'')+
    (report.warnings.length?'<p role="alert">'+esc(report.warnings.join(' · '))+'</p>':'')+
    '<h3>Vertriebsleistung je Mitarbeiter</h3>'+(employeeRows.length?table(['Mitarbeiter','Angebote','Bestellt','Storniert','Netto bestellt','Tankwagen netto','Bestellwert','Ohne Preis'],employeeRows,'employees'):'<p>Keine passenden Kundenangebote oder bestätigten Bestellungen.</p>')+
    '<h3>Bestellte Produkte je Mitarbeiter</h3>'+(productRows.length?table(['Mitarbeiter','Produkt','Bestellt','Storniert','Netto bestellt','Bestellwert','Ohne Preis'],productRows,'products'):'<p>Keine bestätigten Produkte im Zeitraum.</p>');
}
// A4 overview, generated only from the same filtered aggregate as the screen.
// No customer references, line-level prices, network assets or automatic send.
export function buildSalesReportPrintHtml(report,metadata,createdAt=new Date()){
  if(!report)return '';
  return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><title>PlantAI Vertriebsbericht</title><style>'+
    '@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font:12px/1.45 Arial,sans-serif;color:#142d40;margin:20px auto;max-width:1100px;padding:12px}h1{font-size:23px;margin:0}h3{margin:18px 0 7px;font-size:15px}.meta,.form-note{color:#415267}.sales-main-kpis,.sales-volume-breakdown{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}.sales-volume-breakdown{grid-template-columns:repeat(2,1fr)}[data-sales-summary] article{padding:9px;border:1px solid #d5e0e6;border-radius:4px;break-inside:avoid}[data-sales-summary] span,[data-sales-summary] strong{display:block}[data-sales-summary] strong{font-size:19px;color:#0b5475}table{width:100%;border-collapse:collapse;font-size:11px}thead{display:table-header-group}th,td{text-align:left;padding:7px;border-bottom:1px solid #d5e0e6;overflow-wrap:anywhere;vertical-align:top}th{background:#e8eff3}tr{break-inside:avoid}button{padding:10px 18px;font:inherit;cursor:pointer;margin-bottom:12px}@media print{body{margin:0;padding:0;max-width:none}button{display:none}h3{break-after:avoid}}'+
    '</style></head><body><button type="button" id="printSalesReport" onclick="window.print()">Drucken / als PDF speichern</button><main data-sales-print><h1>PlantAI · Vertriebsbericht</h1><p class="meta">'+esc(date(report.from))+' – '+esc(date(report.to))+' · '+esc(metadata)+'<br>Lokaler Datenbestand · erstellt '+esc(createdAt.toLocaleString('de-DE'))+'</p>'+salesSummaryMarkup(report)+'</main></body></html>';
}
export function renderSalesControlling(host,plants,profile,{scopeLabel="",restrictToPlants=false}={}){
  host.salesReportCleanup?.();
  const allowed=()=>salesReportAllowed(localStorage,document.documentElement.dataset.r44StorageTest==='true');
  if(!allowed()){host.innerHTML='<p class="form-note">Vertriebsdaten sind nur im persönlichen lokalen Arbeitsbereich verfügbar. Keine echten Vertriebsdaten in der Demo oder im Speichertest.</p>';return;}
  const allOffers=readOffers();
  if(!allOffers){host.innerHTML='<p role="alert">Angebotsbestand konnte nicht gelesen werden. Keine Auswertung möglich.</p>';return;}
  const ids=new Set(plants.map(p=>p.id));
  const selectOffers=list=>restrictToPlants?list.filter(o=>ids.has(o.plantId)):list;
  const offers=selectOffers(allOffers);
  const employee=employeeKey(profile),range=weekRange();
  const contracts=plants.flatMap(p=>(p.salesContracts||[]).map(c=>({...c,plantId:p.id})));
  const employees=new Map(),products=new Map();
  if(employee.id)employees.set(employee.id,employee.name||'Eigenes Profil');
  for(const o of offers){
    for(const entry of [o,o.confirmedOrder])if(entry){if(entry.employeeId)employees.set(entry.employeeId,entry.employeeName||entry.employeeId);if(entry.productName)products.set(entry.productId||'name:'+entry.productName,entry.productName);}
  }
  for(const c of contracts){if(c.employeeId)employees.set(c.employeeId,c.employeeName||c.employeeId);if(c.productName)products.set(c.productId||'name:'+c.productName,c.productName);}
  host.innerHTML='<section class="form-section sales-report-filter"><div class="sales-report-heading"><div><h2>Vertriebscontrolling</h2><p class="form-note">Lokale bestätigte Bestellungen und nummerierte Kundenangebote.</p></div><button type="button" class="button primary" data-print-report>Vertriebsbericht drucken / PDF</button></div>'+
    '<div class="sales-report-periods" aria-label="Berichtszeitraum"><button type="button" class="button secondary" data-period="previous">Vorige Arbeitswoche</button><button type="button" class="button secondary" data-period="workweek">Diese Arbeitswoche (Mo–Fr)</button><button type="button" class="button secondary" data-period="week">Kalenderwoche</button><button type="button" class="button secondary" data-period="month">Monat</button><button type="button" class="button secondary" data-period="year">Jahr</button></div>'+
    '<div class="form-grid sales-date-range">'+input('from','Von','date',range.from)+input('to','Bis','date',range.to)+'</div>'+
    '<details class="commercial-details sales-report-filters"><summary>Mitarbeiter, Anlage und Produkt filtern</summary><div class="commercial-details-body form-grid">'+
    '<label class="field-label">Mitarbeiter (lokale Daten)<select name="employeeId">'+option('','Alle lokal vorhandenen',employee.id)+[...employees].map(([id,name])=>option(id,name,employee.id)).join('')+'</select></label>'+
    '<label class="field-label">Anlage<select name="plantId">'+option('','Alle Anlagen')+plants.map(p=>option(p.id,p.master?.name||'Kläranlage')).join('')+'</select></label>'+
    '<label class="field-label">Produkt<select name="productId">'+option('','Alle Produkte')+[...products].map(([id,name])=>option(id,name)).join('')+'</select></label></div><p class="form-note">Mitarbeiterfilter sind keine Zugriffsrechte. Kein zentraler Teamdatenbestand und keine Synchronisierung.</p></details><p role="status" data-sales-report-message></p></section>'+
    '<section class="form-section sales-report-results" data-sales-report-results></section>';
  const get=key=>host.querySelector('[name="'+key+'"]').value;
  const filterLabel=()=>[scopeLabel,...['employeeId','plantId','productId'].map(key=>host.querySelector('[name="'+key+'"]').selectedOptions[0]?.textContent||'')].filter(Boolean).join(' · ');
  const refresh=()=>{
    const out=host.querySelector('[data-sales-report-results]'),message=host.querySelector('[data-sales-report-message]');
    if(!allowed()){out.textContent='Arbeitsbereich geändert. Bitte Auswertung erneut öffnen.';return null;}
    const latest=readOffers();
    if(!latest){out.innerHTML='<p role="alert">Angebotsbestand konnte nicht gelesen werden.</p>';return null;}
    const visibleOffers=selectOffers(latest);
    const filter={from:get('from'),to:get('to'),employeeId:get('employeeId'),plantId:get('plantId'),productId:get('productId')};
    host.querySelectorAll('[data-period]').forEach(button=>{
      const d=new Date();let period=button.dataset.period;
      if(period==='previous'){d.setDate(d.getDate()-7);period='workweek';}
      const preset=salesPeriodRange(period,d);
      button.setAttribute('aria-pressed',String(Boolean(preset&&preset.from===filter.from&&preset.to===filter.to)));
    });
    const report=salesReport({offers:visibleOffers,plants,...filter});
    if(!report){out.innerHTML='<p role="alert">Bitte gültigen Zeitraum auswählen.</p>';return null;}
    message.textContent='';
    const forecast=contractForecast(contracts,visibleOffers,{...filter,asOf:localDay()});
    const selectedEmployee=filter.employeeId?employees.get(filter.employeeId):'';
    const activity=filter.employeeId&&!selectedEmployee?null:activityMetrics(plants,{from:report.from,to:report.to,employeeName:selectedEmployee||'',plantId:filter.plantId});
    out.innerHTML='<h2>Vertriebsbericht</h2><p class="sales-report-range">'+esc(date(report.from))+' – '+esc(date(report.to))+'</p><p class="form-note">'+esc(filterLabel())+' · Erstellt '+esc(new Date().toLocaleString('de-DE'))+'</p>'+
      salesSummaryMarkup(report)+
      '<details><summary>Einzelne Bestellungen und Stornos ('+report.orderCount+' Bestellungen)</summary>'+
      (report.rows.length?table(['Datum','Anlage','Mitarbeiter','Produkt','Bestellmenge','Tankwagen','Nachweis','Preis €/kg','Bestellwert'],report.rows.map(r=>[date(r.date)+(r.kind==='cancellation'?' (Storno)':''),r.plantName,r.employeeName,r.productName,kg(r.kg),r.tankerCount===null?'Unbekannt':fmt(r.tankerCount,0),r.reference,r.pricePerKg===null?'Unbekannt':fmt(r.pricePerKg,4),r.value===null?'Unbekannt':money(r.value)]),'orders'):'<p>Keine bestätigten Bestellungen im Zeitraum.</p>')+'</details>'+
      '<details><summary>Kommunikationsaktivität</summary>'+(activity?'<div class="sales-offer-kpis">'+metric('Gespräche bestätigt',activity.calls)+metric('E-Mails gesendet',activity.mails)+metric('E-Mails erhalten',activity.receivedMails)+metric('Anfragen bestätigt',activity.requests)+metric('Kontakte ohne Ergebnis',activity.unconfirmed)+'</div><p class="form-note">Lokale manuelle Bestätigungen nach Aktivitätsdatum und gespeichertem Mitarbeiternamen. Produktfilter gilt hier nicht; keine Telefonüberwachung oder Postfachanbindung. Gleichnamige Mitarbeiter sind nicht trennbar.</p>':'<p>Keine eindeutige Mitarbeiterzuordnung für Kommunikationsdaten.</p>')+'</details>'+
      '<details><summary>Liefervertrags-Forecast – getrennt von Bestellungen</summary><p class="form-note">Stand '+esc(date(localDay()))+'. Offene Vertragsmengen sind weder verkauft noch geliefert. Nur verknüpfte, bestätigte und nicht stornierte Abrufe werden abgezogen.</p>'+
      (forecast.length?table(['Anlage','Produkt','Mitarbeiter','Vertragsart','Laufzeit','Vertragsmenge','Abgerufen','Restmenge'],forecast.map(c=>[plants.find(p=>p.id===c.plantId)?.master?.name||'Anlage',c.productName,c.employeeName||'Nicht zugeordnet',c.kind==='binding'?'Verbindlich':'Geschätzt',date(c.from)+' – '+date(c.to),kg(c.kg),kg(c.orderedKg),kg(c.remainingKg)+(c.excessKg?' · Überhang '+kg(c.excessKg):'')])):'<p>Keine passenden laufenden Lieferverträge.</p>')+'</details>';
    return report;
  };
  host.querySelectorAll('input,select').forEach(el=>el.addEventListener('change',refresh));
  host.querySelectorAll('[data-period]').forEach(button=>button.onclick=()=>{
    const d=new Date();let period=button.dataset.period;
    if(period==='previous'){d.setDate(d.getDate()-7);period='workweek';}
    const r=salesPeriodRange(period,d);if(!r)return;
    host.querySelector('[name="from"]').value=r.from;host.querySelector('[name="to"]').value=r.to;refresh();
  });
  host.querySelector('[data-print-report]').onclick=()=>{
    const report=refresh();if(!report)return;
    const message=host.querySelector('[data-sales-report-message]');
    const html=buildSalesReportPrintHtml(report,filterLabel());
    const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
    let tab;
    try{tab=window.open('about:blank','_blank');if(!tab)throw Error('blockiert');tab.opener=null;tab.location.replace(url);setTimeout(()=>URL.revokeObjectURL(url),300000);}
    catch{URL.revokeObjectURL(url);try{tab?.close()}catch{}message.textContent='Druckansicht konnte nicht geöffnet werden. Bitte neue Tabs erlauben.';}
  };
  // Scope switches ordinarily reload the app; do not retain real output if
  // another tab changes that workspace while this report is still mounted.
  const scopeListener=event=>{
    if(!host.isConnected){window.removeEventListener('storage',scopeListener);return;}
    if(event.key==='vta-workspace-mode-v01'||event.key==='vta-demo-organization-active-v01'||event.key===null)refresh();
  };
  window.addEventListener('storage',scopeListener);
  host.salesReportCleanup=()=>window.removeEventListener('storage',scopeListener);
  refresh();
}
export function contractSection(plant,products,profile){
  const employee=employeeKey(profile);
  const rows=(plant.salesContracts||[]).filter(validContract);
  const chemical=products.filter(p=>p.productType==='chemical'&&p.isActive!==false);
  return '<section class="dashboard-section" data-contract-section><div class="section-heading"><div><h2>Lieferverträge (Forecast)</h2><p class="form-note">Nur erwartete oder vereinbarte Mengen. Erst bestätigte Einzelabrufe sind Bestellungen.</p></div></div>'+
    (rows.length?'<div class="request-position-list">'+rows.map(c=>'<article><div><strong>'+esc(c.productName)+'</strong><p>'+esc(c.reference||'Ohne Referenz')+' · '+esc(date(c.from))+' – '+esc(date(c.to))+' · '+esc(kg(c.kg))+'</p><small>'+esc(c.kind==='binding'?'Verbindlich':'Geschätzt')+' · '+esc(c.employeeName||'Nicht zugeordnet')+' · '+(c.status==='closed'?'Beendet':'Aktiv')+'</small></div>'+(c.status==='active'?'<button type="button" class="button secondary compact" data-close-contract="'+esc(c.id)+'">Vertrag beenden</button>':'')+'</article>').join('')+'</div>':'<p class="form-note">Noch keine Lieferverträge erfasst.</p>')+
    '<details><summary>Liefervertrag hinzufügen</summary><form data-contract-form><div class="form-grid"><label class="field-label">Produkt<select name="productId" required>'+option('','Bitte auswählen')+chemical.map(p=>option(p.id,p.name)).join('')+'</select></label>'+
    input('reference','Vertragsreferenz / Bezeichnung')+input('from','Beginn','date',localDay(),'required')+input('to','Ende','date','','required')+input('kg','Vertrags- oder Prognosemenge [kg]','number','','min="0.001" step="0.001" required')+
    '<label class="field-label">Mengenart<select name="kind">'+option('estimate','Geschätzt')+option('binding','Verbindlich vereinbart')+'</select></label>'+input('notes','Hinweise')+'</div><p class="form-note">Zuordnung: '+esc(employee.name||'Nicht zugeordnet')+'</p><div class="section-actions"><button class="button secondary" type="button" data-contract-cancel>Abbrechen</button><button class="button primary" type="submit">Vertrag speichern</button></div><p role="status" data-contract-message></p></form></details></section>';
}
export function bindContractSection(root,plant,products,profile,{save,onChange,makeId}){
  if(!root)return;
  const form=root.querySelector('[data-contract-form]'),guard=registerFieldEditor(form);form.querySelector('[data-contract-cancel]').onclick=()=>{if(discardFieldEdits(form))form.closest('details').open=false;};
  const persist=async list=>{const before=plant.salesContracts;plant.salesContracts=list;if(!await save()){plant.salesContracts=before;return false;}guard.clean();onChange();return true;};
  root.querySelector('[data-contract-form]').onsubmit=async e=>{
    e.preventDefault();const data=Object.fromEntries(new FormData(e.target)),product=products.find(p=>p.id===data.productId&&p.productType==='chemical'&&p.isActive!==false),employee=employeeKey(profile);
    const c=normalizeContract({...data,id:makeId(),plantId:plant.id,productName:product?.name||'',employeeId:employee.id,employeeName:employee.name,updatedAt:new Date().toISOString()});
    if(!validContract(c)){root.querySelector('[data-contract-message]').textContent='Bitte Produkt, Zeitraum und positive Menge angeben.';return;}
    if(!await persist([...(plant.salesContracts||[]),c]))root.querySelector('[data-contract-message]').textContent='Speicherung fehlgeschlagen.';
  };
  root.querySelectorAll('[data-close-contract]').forEach(b=>b.onclick=async ()=>{if(confirm('Vertrag beenden? Bestätigte Abrufe bleiben erhalten.'))await persist((plant.salesContracts||[]).map(c=>c.id===b.dataset.closeContract?{...c,status:'closed',updatedAt:new Date().toISOString()}:c));});
}
