import {collectStorageDiagnostics,DIAGNOSTICS_BUILD} from '../services/storage-diagnostics.js?v=0.12.1-r73-storage-diagnostics';

const count=n=>Number.isFinite(n)?n.toLocaleString('de-DE'):'–';
const bytes=n=>!Number.isFinite(n)?'–':n>=1048576?(n/1048576).toLocaleString('de-DE',{maximumFractionDigits:2})+' MiB':n>=1024?(n/1024).toLocaleString('de-DE',{maximumFractionDigits:1})+' KiB':count(n)+' B';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scopes={production:'Persönlicher Arbeitsbereich',demo:'Demo', 'demo-organization':'Demo-Organisation','r44-test':'Isolierter IDB-Test','unknown':'Nicht bestätigt'};
const date=t=>t?new Date(t).toLocaleString('de-DE'):'–';
const yesNo=v=>v===true?'Ja':v===false?'Nein':'Nicht verfügbar';
const STATUS_NOTE='Nur Bestandsmetadaten. Keine Speicherprüfung durch Schreibversuch. Größen sind Näherungen und kein Nachweis einer freien localStorage-Quote.';
const LIMIT_NOTE='Browserquote gilt für den gesamten Origin, nicht speziell für localStorage. IndexedDB: Datensatzanzahl und bekannte Blob-Größen, keine tatsächliche Datenbankgröße; Cache: nur Anzahl. Bei nicht unterstützter DB-Liste werden keine Datenbanken geöffnet. Nicht gelesene Schlüssel und begrenzte Scans werden separat ausgewiesen.';
function localMarkup(data,title){
  const rows=data.groups.map(g=>'<tr><th scope="row">'+esc(g.label)+'</th><td>'+count(g.keys)+'</td><td>'+(g.omitted&&g.keys===g.omitted?'–':bytes(g.bytes))+'</td><td>'+count(g.omitted)+'</td></tr>').join('');
  return '<details open><summary>'+esc(title)+' · '+bytes(data.measuredBytes)+' gemessen</summary><p class="form-note">'+esc(data.status)+' · '+count(data.keys)+' Schlüssel · '+count(data.omitted)+' Werte nicht gelesen. UTF-8-Bytes von Schlüsseln und Werten, keine Browser-Quota-Messung.</p><div class="storage-diag-table"><table><thead><tr><th>Bereich</th><th>Keys</th><th>Bytes</th><th>Ausgelassen</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>';
}
function dbMarkup(data){
  return '<details open><summary>IndexedDB · '+esc(data.status)+'</summary><p class="form-note">Unbekannte Datenbanken: '+count(data.unknownDatabases)+' (nicht geöffnet). Store-Zahlen sind originweit, nicht nach Arbeitsbereich gefiltert.</p>'+data.databases.map(db=>'<div class="storage-diag-db"><h3>'+esc(db.name)+' · v'+count(db.version)+'</h3><p class="form-note">'+esc(db.status)+' · unbekannte Stores: '+count(db.unknownStores)+'</p><div class="storage-diag-table"><table><thead><tr><th>Store</th><th>Einträge</th><th>Messung</th></tr></thead><tbody>'+db.stores.map(s=>'<tr><th scope="row">'+esc(s.name)+'</th><td>'+count(s.count)+'</td><td>'+esc(s.status)+(s.blobBytes!==undefined?'<small>'+bytes(s.blobBytes)+' · '+count(s.blobCount)+' Blobs · '+count(s.scanned)+' geprüft'+(s.archivePdfCount?'<br>Berichtsarchiv: '+count(s.archivePdfCount)+' · '+bytes(s.archivePdfBytes):'')+'</small>':'')+(s.recoveryKeys!==undefined?'<small>Entwurfspuffer: '+count(s.recoveryKeys)+' Schlüssel · '+count(s.scanned)+' geprüft</small>':'')+'</td></tr>').join('')+'</tbody></table></div></div>').join('')+'</details>';
}
function primaryMarkup(p){
  if(p.status!=='Gelesen')return '<p>Aktiver Anlagenbestand: '+esc(p.status)+'</p>';
  return '<div class="storage-diag-primary"><h3>Aktiver Anlagenbestand (localStorage)</h3><dl><div><dt>Anlagen</dt><dd>'+count(p.plants)+'</dd></div><div><dt>Besuche / Termine</dt><dd>'+count(p.visits)+'</dd></div><div><dt>Aufgaben</dt><dd>'+count(p.actions)+'</dd></div><div><dt>Anfragen / Entwürfe</dt><dd>'+count(p.requests)+' / '+count(p.drafts)+'</dd></div><div><dt>Besuchsfotos</dt><dd>'+count(p.photos)+'</dd></div><div><dt>Foto-Data-URL (Teil des Hauptbestands)</dt><dd>'+bytes(p.photoTextBytes)+'</dd></div><div><dt>Neuester gespeicherter Entwurf-Zeitstempel</dt><dd>'+esc(date(p.latestDraftTimestamp))+'</dd></div></dl><p class="form-note">Zeitstempel aus dem gespeicherten Datensatz, kein separater Transaktionsnachweis. Entwurfspuffer kann Kopien derselben Entwürfe enthalten.</p></div>';
}
export function diagnosticText(r){
  const lines=[r.build, 'Messung: '+date(r.measuredAt), 'Arbeitsbereich: '+scopes[r.scope], 'Installierte PWA: '+yesNo(r.standalone), 'Origin: '+bytes(r.estimate.usage)+' / '+bytes(r.estimate.quota), 'Persistenter Browserstatus: '+yesNo(r.estimate.persisted),STATUS_NOTE];
  for(const [label,s] of [['localStorage',r.local],['sessionStorage',r.session]]){
    lines.push(label+': '+s.status+' · '+count(s.keys)+' Schlüssel; '+bytes(s.measuredBytes)+' gemessen; '+count(s.omitted)+' Werte ausgelassen');
    for(const g of s.groups)lines.push('  '+g.label+': '+count(g.keys)+' / '+(g.keys===g.omitted?'–':bytes(g.bytes))+' / '+count(g.omitted)+' ausgelassen');
  }
  const p=r.local.primary;lines.push('Aktiver Anlagenbestand: '+p.status);
  if(p.status==='Gelesen')lines.push('  Anlagen '+p.plants+'; Besuche '+p.visits+'; Aufgaben '+p.actions+'; Anfragen '+p.requests+'; Entwürfe '+p.drafts+'; Fotos '+p.photos+'; Foto-Data-URL '+bytes(p.photoTextBytes)+'; letzter gespeicherter Entwurf-Zeitstempel '+date(p.latestDraftTimestamp));
  lines.push('IndexedDB: '+r.idb.status+'; unbekannte DBs '+count(r.idb.unknownDatabases));
  for(const db of r.idb.databases){
    lines.push('  '+db.name+' v'+count(db.version)+': '+db.status+'; unbekannte Stores '+count(db.unknownStores));
    for(const s of db.stores)lines.push('    '+s.name+': '+count(s.count)+' · '+s.status+(s.blobBytes!==undefined?' · '+bytes(s.blobBytes)+' Blob-Summe; '+count(s.blobCount)+' Blobs; '+count(s.scanned)+' geprüft; Berichtsarchiv '+count(s.archivePdfCount)+' / '+bytes(s.archivePdfBytes):'')+(s.recoveryKeys!==undefined?' · Entwurfspuffer '+count(s.recoveryKeys)+' Schlüssel; '+count(s.scanned)+' geprüft':''));
  }
  lines.push('Cache Storage: '+r.cache.status+'; '+count(r.cache.count)+' Caches, '+count(r.cache.appCaches)+' PlantAI-Test-Caches',LIMIT_NOTE);
  return lines.join('\n');
}
function render(result){
  return '<div class="storage-diag-metrics"><article><span>localStorage · gemessen</span><strong>'+bytes(result.local.measuredBytes)+'</strong><small>'+count(result.local.omitted)+' Werte ausgelassen</small></article><article><span>Browser · Origin gesamt</span><strong>'+bytes(result.estimate.usage)+'</strong><small>Quote: '+bytes(result.estimate.quota)+'</small></article><article><span>Browser-Persistenz</span><strong>'+yesNo(result.estimate.persisted)+'</strong><small>Keine Sicherungsgarantie</small></article></div><p class="form-note">'+esc(scopes[result.scope])+' · '+(result.standalone?'Installierte PWA':'Browser / nicht als PWA erkannt')+' · '+esc(date(result.measuredAt))+'</p>'+primaryMarkup(result.local.primary)+localMarkup(result.local,'localStorage')+localMarkup(result.session,'sessionStorage')+dbMarkup(result.idb)+'<details><summary>Cache Storage · '+count(result.cache.count)+' Caches</summary><p>'+esc(result.cache.status)+' · '+count(result.cache.appCaches)+' PlantAI-Test-Caches. Keine Cache-Größe verfügbar.</p></details><p class="form-note">'+LIMIT_NOTE+'</p><details class="storage-diag-report"><summary>Diagnosebericht (ohne Namen, Inhalte oder Zugangsdaten)</summary><label>Bericht zum Kopieren<textarea readonly rows="10" aria-label="Speicherdiagnose-Bericht"></textarea></label><button type="button" class="button secondary" data-select-report>Text auswählen</button></details>';
}
function tryRead(fn){try{return fn();}catch{return undefined;}}
export function mountStorageDiagnostics(root,{getScope=()=> 'unknown'}={}){
  if(!root)return;
  root.classList.add('storage-diagnostics');
  root.innerHTML='<h2>Speicherdiagnose</h2><p>Belegung auf diesem Gerät nach Speicherart und Fachbereich. Die Analyse ändert keine Daten.</p><p class="form-note">Build '+DIAGNOSTICS_BUILD+' · '+STATUS_NOTE+'</p><button type="button" class="button primary" data-diagnose>Speicher analysieren</button><p role="status" aria-live="polite" class="form-note" data-diagnose-status></p><div data-diagnose-result></div>';
  const button=root.querySelector('[data-diagnose]'),status=root.querySelector('[data-diagnose-status]'),host=root.querySelector('[data-diagnose-result]');
  button.onclick=async()=>{
    button.disabled=true;status.textContent='Speicher wird gelesen …';host.replaceChildren();
    const scope=getScope();
    try{
      const result=await collectStorageDiagnostics({
        storage:tryRead(()=>window.localStorage),session:tryRead(()=>window.sessionStorage),
        idb:tryRead(()=>window.indexedDB),manager:tryRead(()=>navigator.storage),cacheStorage:tryRead(()=>window.caches),
        scope,standalone:tryRead(()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches)
      });
      if(!root.isConnected)return;
      if(scope!==getScope()){status.textContent='Arbeitsbereich geändert. Bitte erneut analysieren.';return;}
      host.innerHTML=render(result);
      const textarea=host.querySelector('textarea');textarea.value=diagnosticText(result);
      host.querySelector('[data-select-report]').onclick=()=>{textarea.focus();textarea.select();textarea.setSelectionRange(0,textarea.value.length);};
      status.textContent='Analyse abgeschlossen. Teilmessungen und nicht verfügbare Angaben sind gekennzeichnet.';
      button.textContent='Erneut analysieren';
    }catch{status.textContent='Analyse nicht verfügbar. Daten wurden nicht verändert.';}
    finally{button.disabled=false;}
  };
}
