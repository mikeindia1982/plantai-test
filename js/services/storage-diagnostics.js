// R73a: metadata only. Never call the application's creating/upgrading DB helper.
import {DB_NAME,STORES} from '../db/database.js';

export const DIAGNOSTICS_BUILD='0.12.1-r73-storage-diagnostics';
const LEGACY='abwasser-product-documents-v1';
const RECOVERY='request-draft-recovery-v1:production:';
const PDF='plantai:visit-report-pdf:v1:';
const LIMIT=10000;
const TIMEOUT=5000;
const PRIMARY='abwasser-plants-v07';
const EXACT=new Map([
  [PRIMARY,'Anlagen · Hauptbestand'],
  ['abwasser-plants-backup-v087','Anlagen · Sicherungskopie'],
  ['abwasser-plants-backup-v087-import-reserve','Anlagen · Importreserve'],
  ['vta-sales-offers-v01','Vertrieb · Angebote / Bestellungen'],
  ['vta-sales-offers-backup-v01','Vertrieb · Sicherungskopie'],
  ['abwasser-commercial-intelligence-v01','Vertrieb · Versorgung / Kundenstatus'],
  ['vta-sales-next-step-due-v01','Vertrieb · Wiedervorlagen'],
  ['abwasser-products-v092','Produkte'],
  ['abwasser-employee-profile-v087','Mitarbeiterprofil'],
  ['vta-visit-guide-v01','Besuchsleitfäden'],
  ['vta-visit-reports-v01','Besuchsberichte'],
  ['abwasser-documents-v010','Dokumente · Legacy-Metadaten'],
  ['abwasser-marketing-consent-registry-v1','Einwilligungen'],
  ['vta-newsletter-consent-config-v1','Einwilligungen · Konfiguration'],
  ['vta-production-workspace-snapshot-v01','Arbeitsbereich · Produktionskopie'],
  ['vta-demo-workspace-snapshot-v01','Arbeitsbereich · Demokopie'],
  ['vta-workspace-mode-v01','Arbeitsbereich · Modus'],
  ['vta-demo-workspace-version-v01','Arbeitsbereich · Modus'],
  ['vta-demo-organization-active-v01','Arbeitsbereich · Modus'],
  ['abwasser-reverse-geocode-v01','Geocoding · Cache'],
  ['abwasser-favorites-v07','Navigation / Einstellungen'],
  ['abwasser-menu-v07','Navigation / Einstellungen'],
  ['abwasser-active-plant-v07','Navigation / Einstellungen'],
  ['abwasser-recent-v082','Navigation / Einstellungen'],
  ['abwasser-plant-page-v091a','Navigation / Einstellungen'],
  ['abwasser-global-page-v091b','Navigation / Einstellungen'],
  ['abwasser-sales-reminder-notice-v01','Navigation / Einstellungen'],
  ['vta-google-maps-map-id-v01','Navigation / Einstellungen']
]);
const SECRET=/api[-_]?key|token|password|credential|firebase|auth|secret/i;
const FAMILIES=[
  [/^vta-frachtbilanz-v1:/,'Berechnungen · Frachtbilanz'],
  [/^vta-biologie-v1:/,'Berechnungen · Biologie'],
  [/^vta-product-dosing-profiles-/,'Dosierprofile'],
  [/^(?:vta-tender-|abwasser-tender-)/,'Ausschreibungen · Einstellungen / Cache'],
  [/^(?:vta-demo-|vta-production-)/,'Arbeitsbereich · weitere Daten']
];
const arr=v=>Array.isArray(v)?v:[];
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
function safeError(e){return ['QuotaExceededError','SecurityError','InvalidStateError','VersionError','AbortError','NotAllowedError','TimeoutError'].includes(e?.name)?e.name:'Nicht verfügbar';}
function utf8(s){return new TextEncoder().encode(s).byteLength;}
function classify(key){
  if(SECRET.test(key))return {label:'Zugangsdaten / SDK (ausgelassen)',excluded:true};
  if(EXACT.has(key))return {label:EXACT.get(key)};
  for(const [pattern,label] of FAMILIES)if(pattern.test(key))return {label};
  return {label:'Weitere / unbekannte Schlüssel',excluded:true};
}
function primarySummary(raw){
  try{
    const rows=JSON.parse(raw);
    if(!Array.isArray(rows)||rows.some(p=>!p||typeof p!=='object'||Array.isArray(p)))return {status:'Nicht auswertbar'};
    const counts={status:'Gelesen',plants:rows.length,visits:0,actions:0,requests:0,drafts:0,photos:0,photoTextBytes:0,latestDraftTimestamp:null};
    for(const p of rows){
      counts.visits+=arr(p.visits).length;counts.actions+=arr(p.actions).length;
      for(const r of arr(p.productRequests)){
        counts.requests++;
        if(r?.status==='draft'){
          counts.drafts++;
          const timestamp=typeof r.updatedAt==='string'?Date.parse(r.updatedAt):NaN;
          if(Number.isFinite(timestamp)&&(!counts.latestDraftTimestamp||timestamp>counts.latestDraftTimestamp))counts.latestDraftTimestamp=timestamp;
        }
      }
      for(const v of arr(p.visits))for(const photo of arr(v?.photos)){
        counts.photos++;
        if(typeof photo?.dataUrl==='string')counts.photoTextBytes+=utf8(photo.dataUrl);
      }
    }
    return counts;
  }catch{return {status:'Nicht auswertbar'};}
}
async function scanWebStorage(storage,{inspectPrimary=false}={}){
  const result={status:'Gelesen',keys:null,measuredBytes:0,omitted:0,groups:[],primary:{status:'Nicht geprüft'}};
  const groups=new Map();
  try{
    if(!storage)throw Error();
    const length=storage.length;result.keys=length;
    if(inspectPrimary)result.primary={status:'Nicht vorhanden'};
    for(let i=0;i<length;i++){
      const key=storage.key(i);
      if(key===null){result.status='Teilweise gelesen';continue;}
      const {label,excluded}=classify(key);
      const group=groups.get(label)||{label,keys:0,bytes:0,omitted:0};
      groups.set(label,group);group.keys++;
      if(excluded){group.omitted++;result.omitted++;continue;}
      try{
        const raw=storage.getItem(key);
        if(raw===null)throw Error();
        const bytes=utf8(key)+utf8(raw);group.bytes+=bytes;result.measuredBytes+=bytes;
        if(inspectPrimary&&key===PRIMARY)result.primary=primarySummary(raw);
      }catch{group.omitted++;result.omitted++;result.status='Teilweise gelesen';if(inspectPrimary&&key===PRIMARY)result.primary={status:'Lesefehler'};}
    }
    if(storage.length!==length)result.status='Teilweise gelesen';
  }catch(e){result.status=safeError(e);if(inspectPrimary)result.primary={status:'Nicht geprüft'};}
  result.groups=[...groups.values()].sort((a,b)=>b.bytes-a.bytes||a.label.localeCompare(b.label));
  return result;
}
function deadline(p){
  let timer;
  return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error(),{name:'TimeoutError'})),TIMEOUT);})]).finally(()=>clearTimeout(timer));
}
function openEnumerated(idb,name,version){
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(error,db)=>{if(done){db?.close();return;}done=true;clearTimeout(timer);error?reject(error):resolve(db);};
    const timer=setTimeout(()=>finish(Object.assign(Error(),{name:'TimeoutError'})),TIMEOUT);
    try{
      const req=idb.open(name,version);
      // If the DB vanished between enumeration and open, abort creation/upgrade.
      req.onupgradeneeded=()=>{try{req.transaction.abort();}finally{finish(Object.assign(Error(),{name:'AbortError'}));}};
      req.onerror=()=>finish(req.error||Error());
      req.onblocked=()=>finish(Object.assign(Error(),{name:'InvalidStateError'}));
      req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();finish(null,db);};
    }catch(e){finish(e);}
  });
}
function blobSize(value){
  const blob=value instanceof Blob?value:value?.blob;
  return blob instanceof Blob?blob.size:null;
}
function readStore(db,name,{files=false,recovery=false}={}){
  return new Promise((resolve)=>{
    const result={name,status:'Gelesen',count:null};
    if(files)Object.assign(result,{blobBytes:0,blobCount:0,archivePdfCount:0,archivePdfBytes:0,scanned:0});
    if(recovery)Object.assign(result,{recoveryKeys:0,scanned:0});
    let tx,finished=false;
    const finish=(status)=>{if(finished)return;finished=true;clearTimeout(timer);result.status=status;resolve(result);};
    const timer=setTimeout(()=>{try{tx?.abort();}catch{}finish('Zeitlimit');},TIMEOUT);
    try{
      tx=db.transaction(name,'readonly');
      const store=tx.objectStore(name),count=store.count();
      count.onsuccess=()=>{result.count=count.result;};
      tx.oncomplete=()=>finish((files||recovery)&&result.count>result.scanned?'Teilweise gelesen':'Gelesen');
      tx.onabort=()=>finish('Lesefehler');tx.onerror=()=>finish('Lesefehler');
      if(files||recovery){
        const req=files?store.openCursor():store.openKeyCursor();
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!cursor)return;
          result.scanned++;
          if(files){
            const size=blobSize(cursor.value);
            if(size!==null){result.blobBytes+=size;result.blobCount++;}
            if(typeof cursor.primaryKey==='string'&&cursor.primaryKey.startsWith(PDF)){
              result.archivePdfCount++;if(size!==null)result.archivePdfBytes+=size;
            }
          }
          if(recovery&&typeof cursor.primaryKey==='string'&&cursor.primaryKey.startsWith(RECOVERY))result.recoveryKeys++;
          if(result.scanned<LIMIT)cursor.continue();
        };
      }
    }catch{try{tx?.abort();}catch{}finish('Lesefehler');}
  });
}
async function scanIdb(idb,scope){
  const result={status:'Nicht verfügbar',databases:[],unknownDatabases:null};
  // Safari/older browsers may not implement enumeration; no speculative open.
  if(typeof idb?.databases!=='function')return {...result,status:'Datenbankliste nicht unterstützt'};
  try{
    const list=await deadline(idb.databases());
    if(!Array.isArray(list))throw Error();
    result.status='Gelesen';
    result.unknownDatabases=list.filter(d=>d.name!==DB_NAME&&d.name!==LEGACY).length;
    for(const name of [DB_NAME,LEGACY]){
      const info=list.find(d=>d.name===name);
      const row={name,version:number(info?.version),status:info?'Nicht gelesen':'Nicht vorhanden',stores:[],unknownStores:null};
      result.databases.push(row);
      if(!info)continue;
      if(!Number.isSafeInteger(info.version)||info.version<1){row.status='Version unbekannt';continue;}
      let db;
      try{
        db=await openEnumerated(idb,name,info.version);
        const allowed=name===DB_NAME?Object.values(STORES):['files'];
        const names=Array.from(db.objectStoreNames);
        row.unknownStores=names.filter(s=>!allowed.includes(s)).length;
        for(const store of allowed){
          if(!names.includes(store)){row.stores.push({name:store,status:'Nicht vorhanden',count:null});continue;}
          // No value reads for general stores; no recovery key scan outside production.
          row.stores.push(await readStore(db,store,{files:store==='files',recovery:name===DB_NAME&&store==='settings'&&scope==='production'}));
        }
        row.status=row.stores.some(s=>s.status!=='Gelesen'&&s.status!=='Nicht vorhanden')?'Teilweise gelesen':'Gelesen';
      }catch(e){row.status=safeError(e);}
      finally{db?.close();}
    }
  }catch(e){result.status=safeError(e);}
  return result;
}
async function browserEstimate(manager){
  const result={usage:null,quota:null,persisted:null};
  try{const e=await deadline(manager?.estimate?.());result.usage=number(e?.usage);result.quota=number(e?.quota);}catch{}
  try{const p=await deadline(manager?.persisted?.());if(typeof p==='boolean')result.persisted=p;}catch{}
  return result;
}
async function cacheMetadata(cacheStorage){
  try{
    if(typeof cacheStorage?.keys!=='function')throw Error();
    const names=await deadline(cacheStorage.keys());
    return {status:'Gelesen',count:names.length,appCaches:names.filter(n=>typeof n==='string'&&n.startsWith('plantai-test-')).length};
  }catch(e){return {status:safeError(e),count:null,appCaches:null};}
}
export async function collectStorageDiagnostics({storage,session,idb,manager,cacheStorage,scope='unknown',standalone=false}={}){
  const knownScope=['production','demo','demo-organization','r44-test'].includes(scope)?scope:'unknown';
  const [local,sessionData,databases,estimate,cache]=await Promise.all([
    scanWebStorage(storage,{inspectPrimary:knownScope==='production'||knownScope==='demo'}),
    scanWebStorage(session),scanIdb(idb,knownScope),browserEstimate(manager),cacheMetadata(cacheStorage)
  ]);
  return {build:DIAGNOSTICS_BUILD,scope:knownScope,standalone:Boolean(standalone),measuredAt:new Date().toISOString(),local,session:sessionData,idb:databases,estimate,cache};
}
