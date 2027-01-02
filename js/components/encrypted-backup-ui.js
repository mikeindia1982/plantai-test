import {createEncryptedBackup,inspectEncryptedBackup,validBackupPassword,MAX_ENCRYPTED_BYTES} from '../services/encrypted-backup.js?v=0.12.1-r73-b-encrypted-backup';

const messages={
 PASSWORD_LENGTH:'Bitte ein Sicherungspasswort mit mindestens 12 Zeichen verwenden.',
 WORKSPACE_MODE:'Nur im persönlichen Arbeitsbereich verfügbar. Bitte dorthin wechseln.',
 AUTHENTICATION_FAILED:'Passwort falsch oder Sicherungsdatei verändert/beschädigt. Es wurden keine Daten übernommen.',
 FORMAT_VERSION:'Dateiformat nicht unterstützt.',
 ARCHIVE_SIZE:'Dateigröße überschreitet die Prüfgrenze von 32 MiB Nutzdaten oder ist ungültig.',
 PAYLOAD_HASH:'Die Prüfsumme des erfassten Bestands stimmt nicht überein.',
 INVALID_JSON:'Der entschlüsselte Inhalt ist ungültig.',
 'Concurrent storage changes detected':'Der Bestand hat sich während der Sicherung geändert. Bitte alle anderen PlantAI-Fenster schließen und erneut versuchen.',
 'Database enumeration unavailable; refusing to create databases':'Dieser Browser erlaubt keine sichere Datenbank-Inventarisierung.',
 'Database blocked':'Datenbank belegt. Bitte andere PlantAI-Fenster schließen und erneut versuchen.'
};
const message=e=>Object.hasOwn(messages,e?.message)?messages[e.message]:'Aktion nicht abgeschlossen. Die vorhandenen Daten bleiben unverändert.';
const n=v=>v===null||v===undefined?'Nicht ermittelbar':String(v);
export function encryptedBackupMarkup(){
 return '<section class="form-section encrypted-backup" id="encryptedBackup" aria-labelledby="encryptedBackupTitle">'+
 '<h2 id="encryptedBackupTitle">Verschlüsselte Datensicherung (Pilot)</h2>'+
 '<p>Sichert die bekannten lokalen Anlagen-, Vertriebs- und IndexedDB-Daten einschließlich des Angebotsentwurfspuffers. Die Datei entsteht ausschließlich auf diesem Gerät. Nicht erfasste Speicherbereiche werden angezeigt.</p>'+
 '<p class="form-note">Nur persönlicher Arbeitsbereich. Kein Restore, kein Import, keine Migration. Vor dem Export andere PlantAI-Fenster schließen; während der Erstellung keine Daten bearbeiten.</p>'+
 '<div class="form-grid"><label class="field-label">Sicherungspasswort (mind. 12 Zeichen)<input id="encryptedBackupPassword" type="password" maxlength="1024" autocomplete="off"></label>'+
 '<label class="field-label">Passwort wiederholen<input id="encryptedBackupConfirm" type="password" maxlength="1024" autocomplete="off"></label></div>'+
 '<p class="form-note">Verwende ein starkes, eigenes Passwort und bewahre es getrennt von der Datei auf. Ohne Passwort ist die Sicherung nicht wiederherstellbar.</p>'+
 '<div class="form-actions"><button type="button" class="button primary" id="encryptedBackupCreate">Sicherungsdatei vorbereiten</button>'+
 '<button type="button" class="button secondary" id="encryptedBackupSave" hidden>In Dateien speichern</button>'+
 '<button type="button" class="button secondary" id="encryptedBackupShare" hidden>Teilen / In Dateien sichern</button></div>'+
 '<p id="encryptedBackupStatus" role="status" aria-live="polite"></p><div id="encryptedBackupSummary" hidden></div>'+
 '<h3>Gespeicherte Datei prüfen</h3><p>Wähle die tatsächlich abgelegte Sicherung erneut aus und gib das zugehörige Passwort ein. Nur Prüfung – kein Import.</p>'+
 '<div class="form-grid"><label class="field-label">Sicherungsdatei<input id="encryptedBackupFile" type="file" accept=".plantai-backup,application/octet-stream"></label>'+
 '<label class="field-label">Passwort der Sicherung<input id="encryptedBackupVerifyPassword" type="password" maxlength="1024" autocomplete="off"></label></div>'+
 '<button type="button" class="button secondary" id="encryptedBackupVerify">Datei prüfen</button>'+
 '<p id="encryptedBackupVerifyStatus" role="status" aria-live="polite"></p><div id="encryptedBackupVerifySummary" hidden></div></section>';
}
function showSummary(root,r){
 root.replaceChildren();
 const doc=root.ownerDocument,dl=doc.createElement('dl');
 const rows=[
 ['Bestand (localStorage)',n(r.primaryCount)+' Anlagen'],['Anfragen / Entwürfe im Anlagenbestand',n(r.primaryRequests)+' / '+n(r.primaryDrafts)],
 ['Entwurfspuffer (Schlüssel / formal gültige Einträge)',r.recovery.keys+' / '+r.recovery.wellFormed],
 ['Puffer: ungültig / ohne Anlage / Versionskonflikt',r.recovery.invalid+' / '+r.recovery.missingParent+' / '+r.recovery.baseConflicts],
 ['Puffer: auch im Anlagenbestand vorhanden',r.recovery.alreadyInPrimary],
 ['IndexedDB-Anlagenrecords (alle Scopes)',r.indexedPlants],['Erfasste lokale Schlüssel',r.localKeys],['Erfasste Datenbanken / Datensätze',r.databases+' / '+r.records],
 ['Unbekannte lokale Schlüssel / Datenbanken',r.unknownLocal+' / '+r.unknownDatabases],
 ['Bewusst ausgeschlossene lokale Schlüssel',r.omittedLocal],['Fehlende bekannte Datenbanken',r.absentDatabases],
 ['Unerwartete / fehlende Stores',r.unexpectedStores],['Bestandsprüfung',r.valid?'Bestanden (definierter Prüfumfang)':'Fehlgeschlagen'],
 ['SHA-256 des Nutzdatenbestands',r.checksum]
 ];
 for(const [label,value] of rows){
  const dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=label;dd.textContent=String(value);dl.append(dt,dd);
 }
 root.append(dl);
 const p=doc.createElement('p');p.className='form-note';
 p.textContent=(r.inventoryOpen?'Inventar nicht vollständig. Unbekannte Werte und Datenbanken wurden nicht erfasst. ':'')+
 (r.recovery.invalid||r.recovery.missingParent||r.recovery.baseConflicts?'Entwurfspuffer benötigt weitere Prüfung. ':'')+
 (!r.valid?'Fach-/Strukturprüfung fehlgeschlagen: '+r.errors.join(', ')+'. ':'')+
 'Zwei übereinstimmende Lesevorgänge sind kein atomarer Gesamtzustand. Verschachtelte sensible Daten können enthalten sein. Keine Wiederherstellungs- oder Migrationsfreigabe.';
 root.append(p);root.hidden=false;
}
export function mountEncryptedBackup(root,{getScope=()=>''}={}){
 if(!root)return;
 const $=selector=>root.querySelector(selector);
 const create=$('#encryptedBackupCreate'),save=$('#encryptedBackupSave'),share=$('#encryptedBackupShare'),status=$('#encryptedBackupStatus'),summary=$('#encryptedBackupSummary');
 const pass=$('#encryptedBackupPassword'),confirm=$('#encryptedBackupConfirm'),fileInput=$('#encryptedBackupFile'),verifyPass=$('#encryptedBackupVerifyPassword'),verify=$('#encryptedBackupVerify'),verifyStatus=$('#encryptedBackupVerifyStatus'),verifySummary=$('#encryptedBackupVerifySummary');
 let prepared=null,busy=false;
 const personal=()=>getScope()==='production';
 const dispose=()=>{prepared=null;save.hidden=true;share.hidden=true;};
 const busyState=value=>{
  busy=value;for(const control of [create,save,share,pass,confirm,fileInput,verifyPass,verify])control.disabled=value;
  create.disabled=value||!personal();verify.disabled=value||!personal();
 };
 busyState(false);
 if(!personal())status.textContent=messages.WORKSPACE_MODE;
 create.onclick=async()=>{
  if(busy||!personal())return;
  dispose();summary.hidden=true;summary.replaceChildren();
  const password=pass.value;
  if(!validBackupPassword(password)){status.textContent=messages.PASSWORD_LENGTH;return;}
  if(password!==confirm.value){status.textContent='Die Passwörter stimmen nicht überein.';return;}
  pass.value='';confirm.value='';busyState(true);status.textContent='Bestand wird zweimal gelesen, geprüft und verschlüsselt …';
  try{
   const result=await createEncryptedBackup(password);
   if(!root.isConnected)return;
   if(!personal()){status.textContent=messages.WORKSPACE_MODE;return;}
   const name='PlantAI-Sicherung-'+new Date().toISOString().replace(/[:.]/g,'-')+'.plantai-backup';
   prepared={blob:result.file,name,checksum:result.report.checksum};
   save.hidden=false;
   try{share.hidden=!(typeof navigator.canShare==='function'&&navigator.canShare({files:[new File([prepared.blob],name,{type:'application/octet-stream'})]}));}catch{share.hidden=true;}
   showSummary(summary,result.report);
   status.textContent='Verschlüsselte Datei vorbereitet. '+(result.report.valid?'Bestandsprüfung bestanden. ':'Bestandsprüfung nicht bestanden – nur als Notfallkopie aufbewahren. ')+'Bitte in Dateien speichern und anschließend erneut auswählen und prüfen.';
  }catch(e){if(root.isConnected)status.textContent=message(e);}
  finally{busyState(false);}
 };
 save.onclick=()=>{
  if(busy||!prepared||!personal())return;
  const url=URL.createObjectURL(prepared.blob),a=root.ownerDocument.createElement('a');
  a.href=url;a.download=prepared.name;root.append(a);
  try{a.click();status.textContent='Download angestoßen. Bitte Speicherort prüfen und die abgelegte Datei anschließend erneut prüfen.';}
  catch{status.textContent='Download konnte nicht gestartet werden. Bitte erneut versuchen.';}
  finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);}
 };
 share.onclick=async()=>{
  if(busy||!prepared||!personal())return;
  try{
   await navigator.share({files:[new File([prepared.blob],prepared.name,{type:'application/octet-stream'})],title:'PlantAI Sicherung'});
   if(root.isConnected)status.textContent='Freigabe abgeschlossen. Bitte tatsächliche Ablage in Dateien kontrollieren und die Datei erneut prüfen.';
  }catch(e){if(root.isConnected)status.textContent=e?.name==='AbortError'?'Freigabe abgebrochen.':'Freigabe nicht verfügbar; bitte Download verwenden.';}
 };
 verify.onclick=async()=>{
  if(busy||!personal())return;
  verifySummary.hidden=true;verifySummary.replaceChildren();
  const f=fileInput.files?.[0],password=verifyPass.value;
  if(!f){verifyStatus.textContent='Bitte gespeicherte Datei auswählen.';return;}
  if(f.size>MAX_ENCRYPTED_BYTES){verifyStatus.textContent=messages.ARCHIVE_SIZE;return;}
  if(!validBackupPassword(password)){verifyStatus.textContent=messages.PASSWORD_LENGTH;return;}
  verifyPass.value='';busyState(true);verifyStatus.textContent='Datei wird lokal entschlüsselt und geprüft …';
  try{
   const result=await inspectEncryptedBackup(f,password);
   if(!root.isConnected)return;
   showSummary(verifySummary,result);
   verifyStatus.textContent='Verschlüsselung und Nutzdaten-Prüfsumme verifiziert. '+(result.valid?'Bestandsprüfung bestanden.':'Bestandsprüfung fehlgeschlagen.')+(prepared?(prepared.checksum===result.checksum?' Datei entspricht der vorbereiteten Sicherung.':' Datei gehört zu einem anderen Sicherungsstand.'):'')+' Keine Restore-Freigabe.';
  }catch(e){if(root.isConnected)verifyStatus.textContent=message(e);}
  finally{fileInput.value='';busyState(false);}
 };
}
