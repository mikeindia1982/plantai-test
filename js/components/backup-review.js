// RP-02.e: local, read-only review of explicitly selected experimental archives.
// No snapshot creation, storage writes, network requests or restore entrypoint.
import {validateBackup,LIMITS} from '../services/backup-validator.js';
const mib=LIMITS.archiveBytes/1024/1024;
const warningText=Object.freeze({
 INCOMPLETE_INVENTORY:'Der erfasste Speicherbestand ist unvollständig oder enthält unbekannte Bereiche.',
 ORPHAN_DOCUMENT_FILE:'Mindestens eine zentrale Originaldatei hat keinen zugeordneten Dokumentdatensatz.',
 EXPERIMENTAL_FORMAT:'Experimentelles Format; nicht für produktive Vollsicherungen freigegeben.',
 UNENCRYPTED:'Das Archiv ist unverschlüsselt. Vertraulich aufbewahren und nicht weitergeben.',
 NOT_ATOMIC:'Die Sicherung ist kein atomarer Gesamtzustand.',
 DOMAIN_AND_SECRET_POLICY_INCOMPLETE:'Fachliche Vollständigkeit und Schutz verschachtelter sensibler Inhalte sind nicht abschließend geprüft.',
 RESTORE_NOT_AUTHORIZED:'Keine Wiederherstellungsfreigabe.'
});
const errorText=Object.freeze({
 ARCHIVE_SIZE:'Die Datei überschreitet die Prüfgrenze von '+mib+' MiB.',
 INPUT_TYPE:'Bitte eine lokale JSON-Datei auswählen.',
 INVALID_JSON:'Die Datei enthält kein gültiges JSON.',
 NONCANONICAL_JSON:'Die JSON-Darstellung entspricht nicht dem erwarteten Archivformat.',
 ARCHIVE_SCHEMA:'Nicht unterstütztes Archivformat. Ältere Teilbackups werden hier nicht geprüft.',
 FORMAT_VERSION:'Diese Formatversion wird nicht unterstützt.',
 PAYLOAD_HASH:'Die Prüfsumme des Datenbestands stimmt nicht überein.',
 BINARY_HASH:'Die Prüfsumme einer Originaldatei stimmt nicht überein.',
 BINARY_SIZE:'Eine Originaldatei oder die Gesamtmenge der Binärdaten überschreitet die Prüfgrenze.',
 MISSING_DOCUMENT_BINARY:'Mindestens eine zugehörige Originaldatei fehlt.',
 MISSING_FILE_BINARY:'Ein Dateidatensatz enthält keine unterstützten Originaldaten.',
 DATABASE_VERSION:'Eine Datenbankversion wird nicht unterstützt.',
 WORKSPACE_MODE:'Die Arbeitsbereichszuordnung ist unzulässig.',
 FILE_READ:'Die ausgewählte Datei konnte nicht gelesen werden.'
});
const failed=code=>({valid:false,restoreReady:false,summary:null,warnings:[],errors:[code]});
export const describeError=code=>Object.hasOwn(errorText,code)?errorText[code]:'Das Archiv erfüllt mindestens eine Struktur- oder Integritätsanforderung nicht.';
export const describeWarning=code=>Object.hasOwn(warningText,code)?warningText[code]:'Ein zusätzlicher Prüfhinweis liegt vor.';
export async function inspectBackupFile(file){
 if(!(file instanceof Blob))return failed('INPUT_TYPE');
 if(file.size>LIMITS.archiveBytes)return failed('ARCHIVE_SIZE');
 let text;
 try{text=await file.text();}catch{return failed('FILE_READ');}
 const verdict=await validateBackup(text);
 if(!verdict.valid||verdict.restoreReady!==false)return {valid:false,restoreReady:false,summary:null,warnings:[],errors:verdict.errors.length?verdict.errors:['VALIDATION_FAILED']};
 const p=JSON.parse(text).payload;
 const summary={localKeys:p.local.entries.length,databases:p.databases.length,stores:p.databases.reduce((n,d)=>n+d.stores.length,0),records:p.databases.reduce((n,d)=>n+d.stores.reduce((m,s)=>m+s.records.length,0),0),unknown:p.local.unknown.length+p.unknownDatabases.length,omitted:p.local.omitted.length,absent:p.absentDatabases.length};
 return {valid:true,restoreReady:false,summary,warnings:[...new Set(verdict.warnings)],errors:[]};
}
export function backupReviewMarkup(){
 return '<section class="form-section" id="backupArchiveReview" aria-labelledby="backupReviewTitle">'+
 '<h2 id="backupReviewTitle">Backup-Datei prüfen (nur lesend)</h2>'+
 '<p>Prüft lokal eine vorhandene experimentelle JSON-Sicherung auf Format, Grenzen, Prüfsummen und ausgewählte Beziehungen. Kein Upload, kein Import, keine Änderung deiner Anlagendaten.</p>'+
 '<p>Vollständiger Export und Wiederherstellung sind noch nicht freigegeben. Ältere Teilbackups werden mit diesem Prüfverfahren nicht unterstützt.</p>'+
 '<div class="form-actions"><label class="field-label">JSON-Prüfdatei (max. '+mib+' MiB)<input id="backupReviewFile" type="file" accept=".json,application/json"></label></div>'+
 '<progress id="backupReviewProgress" aria-label="Archivprüfung läuft" hidden></progress>'+
 '<p id="backupReviewStatus" role="status" aria-live="polite">Noch keine Datei geprüft.</p>'+
 '<div id="backupReviewDetails" hidden><h3>Erfasster Umfang laut geprüftem Archiv</h3><dl id="backupReviewCounts"></dl></div>'+
 '<ul id="backupReviewMessages"></ul>'+
 '<details><summary>Umgang mit Sicherungen und Recovery</summary><p>Teilbackups und außerhalb der App gespeicherte Originaldateien getrennt und geschützt aufbewahren. Einen Download im gewählten Speicherort kontrollieren; die App kann die externe Aufbewahrung nicht bestätigen. Bei fehlenden Daten den vorhandenen Bestand nicht löschen, nicht importieren und keine Website-Daten zurücksetzen. Die geprüfte Datei unverändert aufbewahren und eine kontrollierte Wiederherstellung erst nach gesonderter Freigabe veranlassen. Eine grüne Integritätsprüfung belegt weder Authentizität noch Vollständigkeit oder Wiederherstellbarkeit.</p></details></section>';
}
export function mountBackupReview(root){
 const input=root.querySelector('#backupReviewFile'),status=root.querySelector('#backupReviewStatus'),progress=root.querySelector('#backupReviewProgress'),details=root.querySelector('#backupReviewDetails'),counts=root.querySelector('#backupReviewCounts'),messages=root.querySelector('#backupReviewMessages');
 if(!input||!status||!progress||!details||!counts||!messages)throw Error('BACKUP_REVIEW_MARKUP');
 const doc=root.ownerDocument;
 let busy=false;
 input.addEventListener('change',async()=>{
  if(busy||!input.files?.[0])return;
  const file=input.files[0];busy=true;input.disabled=true;progress.hidden=false;
  root.setAttribute('aria-busy','true');status.textContent='Datei wird lokal geprüft …';details.hidden=true;counts.replaceChildren();messages.replaceChildren();
  const add=message=>{const li=doc.createElement('li');li.textContent=message;messages.append(li);};
  try{
   const result=await inspectBackupFile(file);
   if(!root.isConnected)return;
   if(result.valid){
    status.textContent='Integritätsprüfung bestanden (experimentell). Wiederherstellung NICHT freigegeben.';
    const labels={localKeys:'Erfasste lokale Schlüssel',databases:'Erfasste Datenbanken',stores:'Erfasste Stores',records:'IndexedDB-Datensätze',unknown:'Unbekannte Schlüssel / Datenbanken',omitted:'Ausgeschlossene lokale Schlüssel',absent:'Fehlende bekannte Datenbanken'};
    for(const [key,label] of Object.entries(labels)){const dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=label;dd.textContent=String(result.summary[key]);counts.append(dt,dd);}
    details.hidden=false;result.warnings.forEach(code=>add(describeWarning(code)));
   }else{
    status.textContent='Prüfung fehlgeschlagen. Keine Daten übernommen.';result.errors.forEach(code=>add(describeError(code)));
   }
  }catch{if(root.isConnected){status.textContent='Prüfung abgebrochen. Keine Daten übernommen.';add(describeError('VALIDATION_FAILED'));}}
  finally{busy=false;input.value='';input.disabled=false;progress.hidden=true;root.setAttribute('aria-busy','false');}
 });
}
