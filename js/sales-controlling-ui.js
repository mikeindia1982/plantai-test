import {registerFieldEditor,discardFieldEdits} from './field-edit-guard.js';
import {activityMetrics} from './field-planning-ui.js?v=0.12.1-r67-manual-mail';
import {salesReport,contractForecast,employeeKey,weekRange,localDay,normalizeContract,validContract} from './sales-controlling-core.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>Number.isFinite(n)?new Intl.NumberFormat('de-DE',{maximumFractionDigits:d}).format(n):'–';
const kg=n=>fmt(n/1000,3)+' t';
const money=n=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(n);
const date=v=>v?String(v).split('-').reverse().join('.'):'–';
const option=(id,label,selected='')=>'<option value="'+esc(id)+'"'+(id===selected?' selected':'')+'>'+esc(label)+'</option>';
const readOffers=()=>{try{const v=JSON.parse(localStorage.getItem('vta-sales-offers-v01')||'[]');if(!Array.isArray(v)||v.some(o=>!o||typeof o!=='object'||Array.isArray(o)))throw Error('Ungültiger Angebotsbestand');return v;}catch{return null;}};
const input=(name,label,type='text',value='',attrs='')=>'<label class="field-label">'+esc(label)+'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
export function renderSalesControlling(host,plants,profile,{scopeLabel="",restrictToPlants=false}={}){
  if(localStorage.getItem('vta-workspace-mode-v01')==='demo'){host.innerHTML='<p class="form-note">Vertriebsdaten sind im Demo-Modus nicht verfügbar.</p>';return;}
  const allOffers=readOffers();
  if(!allOffers){host.innerHTML='<p role="alert">Angebotsbestand konnte nicht gelesen werden. Keine Auswertung möglich.</p>';return;}
  const ids=new Set(plants.map(p=>p.id));
  const offers=restrictToPlants?allOffers.filter(o=>ids.has(o.plantId)):allOffers;
  const employee=employeeKey(profile),range=weekRange();
  const contracts=plants.flatMap(p=>(p.salesContracts||[]).map(c=>({...c,plantId:p.id})));
  const employees=new Map(),products=new Map();
  if(employee.id)employees.set(employee.id,employee.name||'Eigenes Profil');
  for(const o of offers){
    for(const entry of [o,o.confirmedOrder])if(entry){if(entry.employeeId)employees.set(entry.employeeId,entry.employeeName||entry.employeeId);if(entry.productName)products.set(entry.productId||'name:'+entry.productName,entry.productName);}
  }
  for(const c of contracts){if(c.employeeId)employees.set(c.employeeId,c.employeeName||c.employeeId);if(c.productName)products.set(c.productId||'name:'+c.productName,c.productName);}
  host.innerHTML='<section class="form-section sales-report-filter"><h2>Freitagsauswertung</h2><p class="form-note">Montag bis Freitag als Voreinstellung. Auswertung aus lokal bestätigten Bestellungen. Kein automatischer Versand.</p><div class="form-grid">'+
    input('from','Von','date',range.from)+input('to','Bis','date',range.to)+
    '<label class="field-label">Mitarbeiter (lokale Daten)<select name="employeeId">'+option('','Alle lokal vorhandenen',employee.id)+[...employees].map(([id,name])=>option(id,name,employee.id)).join('')+'</select></label>'+
    '<label class="field-label">Anlage<select name="plantId">'+option('','Alle Anlagen')+plants.map(p=>option(p.id,p.master?.name||'Kläranlage')).join('')+'</select></label>'+
    '<label class="field-label">Produkt<select name="productId">'+option('','Alle Produkte')+[...products].map(([id,name])=>option(id,name)).join('')+'</select></label></div>'+
    '<div class="section-actions"><button type="button" class="button secondary" data-week="previous">Vorige Arbeitswoche</button><button type="button" class="button secondary" data-week="current">Diese Arbeitswoche</button><button type="button" class="button primary" data-print-report>Bericht drucken / als PDF sichern</button></div><p class="form-note">Mitarbeiterfilter sind keine Zugriffsrechte. Kein zentraler Teamdatenbestand und keine Synchronisierung.</p></section>'+
    '<section class="form-section" data-sales-report-results></section>';
  const get=key=>host.querySelector('[name="'+key+'"]').value;
  const refresh=()=>{
    const filter={from:get('from'),to:get('to'),employeeId:get('employeeId'),plantId:get('plantId'),productId:get('productId')};
    const report=salesReport({offers,plants,...filter}),out=host.querySelector('[data-sales-report-results]');
    if(!report){out.innerHTML='<p role="alert">Bitte gültigen Zeitraum auswählen.</p>';return;}
    const forecast=contractForecast(contracts,offers,{...filter,asOf:localDay()});
    const selectedEmployee=filter.employeeId?employees.get(filter.employeeId):'';
    const activity=filter.employeeId&&!selectedEmployee?null:activityMetrics(plants,{from:report.from,to:report.to,employeeName:selectedEmployee||'',plantId:filter.plantId});
    const metric=(label,value)=>'<article><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></article>';
    const headings=['Datum','Anlage','Mitarbeiter','Produkt','Bestellmenge','Tankwagen','Nachweis'];
    const table=(headers,rows)=>'<div class="sales-report-table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    out.innerHTML='<h2>Vertriebsbericht · '+esc(date(report.from))+' – '+esc(date(report.to))+'</h2><p class="form-note">Erstellt '+esc(new Date().toLocaleString('de-DE'))+(scopeLabel?' · '+esc(scopeLabel):'')+' · '+esc(host.querySelector('[name="employeeId"]').selectedOptions[0]?.textContent||'')+' · '+esc(host.querySelector('[name="plantId"]').selectedOptions[0]?.textContent||'')+' · '+esc(host.querySelector('[name="productId"]').selectedOptions[0]?.textContent||'')+'</p>'+
      '<div class="sales-offer-kpis">'+metric('Erstellte Kundenangebote',report.offerCount)+metric('Bestätigte Nettobestellmenge',kg(report.kg))+metric('Tankwagen netto',fmt(report.tankers,0))+metric('Bestellungen',report.orderCount)+'</div>'+
      '<p class="form-note">Angebote werden nach Angebotsnummer und Anlage dedupliziert. Bestellungen zählen nach tatsächlichem Bestelldatum; Stornierungen werden am Stornodatum abgezogen. Lieferungen zählen nicht erneut.</p>'+
      (report.cancellationCount?'<p>Stornierungen: '+report.cancellationCount+' · '+kg(report.cancelledKg)+' · '+fmt(report.cancelledTankers,0)+' Tankwagen</p>':'')+
      (report.unverified.length?'<p role="status">'+report.unverified.length+' ältere Bestell-/Lieferpositionen ohne bestätigte Bestellmenge sind ausgeschlossen.</p>':'')+
      (report.missingEmployee?'<p>'+report.missingEmployee+' Buchungen ohne Mitarbeiterzuordnung.</p>':'')+
      (report.tankerUnknown?'<p>'+report.tankerUnknown+' Buchungen ohne bekannte Tankwagenanzahl.</p>':'')+
      (report.warnings.length?'<p role="alert">'+esc(report.warnings.join(' · '))+'</p>':'')+
      '<h3>Kommunikationsaktivität</h3>'+(activity?'<div class="sales-offer-kpis">'+metric('Gespräche bestätigt',activity.calls)+metric('E-Mails gesendet',activity.mails)+metric('E-Mails erhalten',activity.receivedMails)+metric('Anfragen bestätigt',activity.requests)+metric('Kontakte ohne Ergebnis',activity.unconfirmed)+'</div><p class="form-note">Lokale manuelle Bestätigungen nach Aktivitätsdatum und gespeichertem Mitarbeiternamen. Produktfilter gilt hier nicht; keine Telefonüberwachung oder Postfachanbindung. Gleichnamige Mitarbeiter sind nicht trennbar.</p>':'<p>Keine eindeutige Mitarbeiterzuordnung für Kommunikationsdaten.</p>')+
      '<h3>Bestellte Produkte</h3>'+(report.rows.length?table(headings,report.rows.map(r=>[date(r.date)+(r.kind==='cancellation'?' (Storno)':''),r.plantName,r.employeeName,r.productName,kg(r.kg),r.tankerCount===null?'Unbekannt':fmt(r.tankerCount,0),r.reference])):'<p>Keine bestätigten Bestellungen im Zeitraum.</p>')+
      '<details><summary>Detaillierte Mengen- und Wertauswertung (optional)</summary><p class="form-note">Interne Auswertung; Bestellwert, kein realisierter Umsatz. Fehlende Preise werden nicht als 0 gewertet.</p><div class="sales-offer-kpis">'+metric(report.unpricedCount?'Bekannter Teilbestellwert':'Nettobestellwert',report.rows.length&&report.unpricedCount===report.rows.length?'Nicht bekannt':money(report.knownValue))+metric('Menge mit bekanntem Preis',kg(report.pricedKg))+metric('Buchungen ohne Preis',report.unpricedCount)+'</div>'+
      (report.groups.length?table(['Mitarbeiter','Produkt','Netto bestellt','Bekannter Wert','Fehlende Preise'],report.groups.map(g=>[g.employeeName,g.productName,kg(g.kg),g.missingPrices&&g.knownValue===0?'Nicht vollständig bekannt':money(g.knownValue),String(g.missingPrices)])):'')+
      (report.rows.length?table(['Datum','Produkt','Menge','Verkaufspreis €/kg','Bestellwert'],report.rows.map(r=>[date(r.date),r.productName,kg(r.kg),r.pricePerKg===null?'Unbekannt':fmt(r.pricePerKg,4),r.value===null?'Unbekannt':money(r.value)])):'')+'</details>'+
      '<details><summary>Liefervertrags-Forecast – getrennt von Bestellungen</summary><p class="form-note">Stand '+esc(date(localDay()))+'. Offene Vertragsmengen sind weder verkauft noch geliefert. Nur verknüpfte, bestätigte und nicht stornierte Abrufe werden abgezogen.</p>'+
      (forecast.length?table(['Anlage','Produkt','Mitarbeiter','Vertragsart','Laufzeit','Vertragsmenge','Abgerufen','Restmenge'],forecast.map(c=>[plants.find(p=>p.id===c.plantId)?.master?.name||'Anlage',c.productName,c.employeeName||'Nicht zugeordnet',c.kind==='binding'?'Verbindlich':'Geschätzt',date(c.from)+' – '+date(c.to),kg(c.kg),kg(c.orderedKg),kg(c.remainingKg)+(c.excessKg?' · Überhang '+kg(c.excessKg):'')])):'<p>Keine passenden laufenden Lieferverträge.</p>')+'</details>';
  };
  host.querySelectorAll('input,select').forEach(el=>el.addEventListener('change',refresh));
  host.querySelectorAll('[data-week]').forEach(b=>b.onclick=()=>{const d=new Date();if(b.dataset.week==='previous')d.setDate(d.getDate()-7);const r=weekRange(d);host.querySelector('[name="from"]').value=r.from;host.querySelector('[name="to"]').value=r.to;refresh();});
  host.querySelector('[data-print-report]').onclick=()=>{if(!salesReport({offers,plants,from:get('from'),to:get('to')}))return;window.print();};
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
