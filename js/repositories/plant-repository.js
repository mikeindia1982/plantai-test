import {openDatabase,STORES} from "../db/database.js";
import {plantOverviewRow} from "../plant-overview.js";

// R44.1 — candidate only. No app startup or localStorage side effects.
export const PLANT_ROW_SCHEMA="plantai-plant-record-v1";
export const PLANT_MARKER_SCHEMA="plantai-plant-workspace-v1";
export const STORAGE_TEST_SCOPE="storage-test";
export const RECOVERY_TEST_SCOPE="storage-recovery-test";
const legacyScopes=new Set(["production","demo"]);
const scopes=new Set([...legacyScopes,STORAGE_TEST_SCOPE,RECOVERY_TEST_SCOPE]);
const prefix="plantai:plant:v1:";
const markerPrefix="plantai:plant-workspace:v1:";
export class PlantRepositoryError extends Error{
  constructor(code,message){super(message);this.name="PlantRepositoryError";this.code=code;}
}
const error=(code,message)=>new PlantRepositoryError(code,message);
export function assertPlantScope(scope){
  if(!scopes.has(scope))throw error("scope","Unbekannter Anlagen-Arbeitsbereich.");
  return scope;
}
export function plantKey(scope,id){
  assertPlantScope(scope);
  if(typeof id!=="string"||!id.trim()||id.length>2048)throw error("id","Ungültige Anlagen-ID.");
  try{return prefix+scope+":"+encodeURIComponent(id);}catch{throw error("id","Ungültige Anlagen-ID.");}
}
export const plantWorkspaceKey=scope=>markerPrefix+assertPlantScope(scope);
const rangeFor=(scope,range)=>range.bound(prefix+assertPlantScope(scope)+":",prefix+scope+":\uffff");
const TEST_DIGEST="f".repeat(64);
const TEST_IDS=["r44-synthetic-nord","r44-synthetic-ost","r44-synthetic-sued"];
function syntheticPlants(){
  return TEST_IDS.map((id,i)=>({id,master:{name:["Demo Schreibtest Nord","Demo Schreibtest Ost","Demo Schreibtest Süd"][i],type:"municipal",capacityPE:String((i+1)*5000),notes:"Fiktive Notiz bleibt erhalten."},address:{city:["Musterort Nord","Musterort Ost","Musterort Süd"][i],state:["Mecklenburg-Vorpommern","Brandenburg","Bayern"][i],country:"Deutschland"},operator:{name:"Demo Wasserverband",customerNumber:"DEMO-"+i},visits:[{id:id+"-visit",notes:"Fiktiver Besuch"}],actions:[{id:id+"-task",title:"Fiktive Aufgabe"}],contacts:[],parameters:{},updatedAt:"2026-12-31T00:00:00Z"}));
}

function checkJson(value,seen=new WeakSet()){
  if(value===null||typeof value==="string"||typeof value==="boolean"||typeof value==="number"&&Number.isFinite(value))return;
  if(typeof value!=="object"||seen.has(value))throw error("record","Anlagenakte enthält nicht unterstützte JSON-Daten.");
  seen.add(value);
  if(Array.isArray(value)){
    for(let i=0;i<value.length;i++){if(!Object.hasOwn(value,i))throw error("record","Anlagenakte enthält eine unvollständige Liste.");checkJson(value[i],seen);}
  }else{
    if(Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)throw error("record","Anlagenakte enthält nicht unterstützte Datentypen.");
    for(const entry of Object.values(value))checkJson(entry,seen);
  }
  seen.delete(value);
}
export function makePlantRow(scope,plant,revision=1,ordinal=0){
  if(!plant||typeof plant!=="object"||Array.isArray(plant)||!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(ordinal)||ordinal<0)throw error("record","Anlagenakte bzw. Revision ungültig.");
  const id=plantKey(scope,plant.id);
  checkJson(plant);
  return {id,schema:PLANT_ROW_SCHEMA,workspace:scope,plantId:plant.id,revision,ordinal,plant:structuredClone(plant)};
}
function validateRow(scope,row){
  if(!row||row.schema!==PLANT_ROW_SCHEMA||row.workspace!==scope||row.plantId!==row.plant?.id||row.id!==plantKey(scope,row.plantId)||!Number.isSafeInteger(row.revision)||row.revision<1||!Number.isSafeInteger(row.ordinal)||row.ordinal<0)throw error("corrupt","Anlagen-Datensatz ist ungültig.");
  checkJson(row.plant);return row;
}
function validateMarker(scope,marker){
  if(!marker||marker.id!==plantWorkspaceKey(scope)||marker.schema!==PLANT_MARKER_SCHEMA||marker.workspace!==scope||!["staged","active"].includes(marker.state)||typeof marker.sourceDigest!=="string"||!(/^[a-f0-9]{64}$/).test(marker.sourceDigest)||!Number.isSafeInteger(marker.originalCount)||marker.originalCount<0||!Number.isSafeInteger(marker.nextOrdinal)||marker.nextOrdinal<marker.originalCount)throw error("corrupt","Anlagen-Arbeitsbereich ist ungültig.");
  return marker;
}

// Schedule all IDB requests within native request callbacks. This avoids
// keeping Safari transactions alive across unrelated asynchronous work.
function runTransaction(db,names,mode,body){
  return new Promise((resolve,reject)=>{
    let tx,result,failure;
    try{tx=db.transaction(names,mode);}catch(e){reject(e);return;}
    const fail=e=>{if(failure)return;failure=e;try{tx.abort();}catch{reject(e);}};
    const guard=fn=>event=>{try{fn(event.target.result);}catch(e){fail(e);}};
    tx.oncomplete=()=>failure?reject(failure):resolve(result);
    tx.onabort=()=>reject(failure||tx.error||error("abort","Anlagen-Transaktion abgebrochen."));
    tx.onerror=()=>{failure=failure||tx.error||error("write","Anlagen-Transaktion fehlgeschlagen.");};
    try{body(Object.fromEntries(names.map(name=>[name,tx.objectStore(name)])),guard,value=>{result=value;});}catch(e){fail(e);}
  });
}

export function createPlantRepository({open=openDatabase,keyRange=globalThis.IDBKeyRange,isolatedTestActivation=false}={}){
  const stores=[STORES.plants,STORES.settings];
  const transact=async(mode,body)=>runTransaction(await open(),stores,mode,body);
  return {
    async readWorkspace(scope){
      const id=plantWorkspaceKey(scope),range=rangeFor(scope,keyRange);
      return transact("readonly",(s,guard,done)=>{
        s.settings.get(id).onsuccess=guard(marker=>{
          s.plants.getAll(range).onsuccess=guard(rows=>{
            if(!marker&&rows.length)throw error("corrupt","Anlagendaten ohne Arbeitsbereichsmarker.");
            if(!marker){done(null);return;}
            validateMarker(scope,marker);
            const checked=rows.map(row=>validateRow(scope,row)).sort((a,b)=>a.ordinal-b.ordinal);
            if(new Set(checked.map(row=>row.ordinal)).size!==checked.length||checked.some(row=>row.ordinal>=marker.nextOrdinal)||marker.state==="staged"&&checked.length!==marker.originalCount)throw error("corrupt","Anlagen-Reihenfolge oder Anzahl ist ungültig.");
            done({marker,rows:checked});
          });
        });
      });
    },
    // A single scoped cursor scans records without retaining full plant objects.
    // The result contains only small list projections; the UI paginates them.
    async readOverview(scope){
      const id=plantWorkspaceKey(scope),range=rangeFor(scope,keyRange);
      return transact("readonly",(s,guard,done)=>{
        s.settings.get(id).onsuccess=guard(marker=>{
          if(marker)validateMarker(scope,marker);
          const rows=[],ordinals=new Set(),now=Date.now();
          s.plants.openCursor(range).onsuccess=guard(cursor=>{
            if(!cursor){
              if(!marker){done(null);return;}
              if(marker.state==="staged"&&rows.length!==marker.originalCount)throw error("corrupt","Anlagenanzahl stimmt nicht.");
              done({marker,rows});return;
            }
            if(!marker)throw error("corrupt","Anlagendaten ohne Arbeitsbereichsmarker.");
            const row=validateRow(scope,cursor.value);
            if(ordinals.has(row.ordinal)||row.ordinal>=marker.nextOrdinal)throw error("corrupt","Anlagen-Reihenfolge ist ungültig.");
            ordinals.add(row.ordinal);rows.push(plantOverviewRow(row,now));
            cursor.continue();
          });
        });
      });
    },
    // Stage both workspaces in one transaction. Existing records/markers
    // are never replaced, and foreign records in the same stores stay intact.
    async stageWorkspaces(workspaces){
      if(!Array.isArray(workspaces)||!workspaces.length||new Set(workspaces.map(w=>w.scope)).size!==workspaces.length)throw error("stage","Ungültiger Migrationsumfang.");
      const batches=workspaces.map(w=>{
        const scope=assertPlantScope(w.scope);
        if(!legacyScopes.has(scope))throw error("stage","Testbereich darf keine Legacy-Quelldaten aufnehmen.");
        if(!Array.isArray(w.plants)||typeof w.sourceDigest!=="string"||!(/^[a-f0-9]{64}$/).test(w.sourceDigest))throw error("stage","Ungültige Migrationsquelle.");
        const rows=w.plants.map((p,i)=>makePlantRow(scope,p,1,i));
        if(new Set(rows.map(r=>r.id)).size!==rows.length)throw error("stage","Doppelte Anlagen-ID.");
        return {scope,rows,marker:{id:plantWorkspaceKey(scope),schema:PLANT_MARKER_SCHEMA,workspace:scope,state:"staged",sourceDigest:w.sourceDigest,originalCount:rows.length,nextOrdinal:rows.length}};
      });
      return transact("readwrite",(s,guard,done)=>{
        const inspect=i=>{
          if(i===batches.length){
            for(const batch of batches){
              for(const row of batch.rows)s.plants.add(row);
              s.settings.add(batch.marker);
            }
            done(batches.map(b=>({scope:b.scope,count:b.rows.length})));
            return;
          }
          const b=batches[i];
          s.settings.get(b.marker.id).onsuccess=guard(marker=>{
            if(marker)throw error("exists","Arbeitsbereich ist bereits vorhanden. Keine Überschreibung.");
            s.plants.count(rangeFor(b.scope,keyRange)).onsuccess=guard(count=>{
              if(count)throw error("exists","Anlagen-Datensätze sind bereits vorhanden. Keine Überschreibung.");
              inspect(i+1);
            });
          });
        };
        inspect(0);
      });
    },
    // Deliberately opt-in test capability. The app never enables this option.
    // Verify the exact staged contents in the same transaction that activates.
    async activateVerifiedWorkspaces(workspaces,{assertSource=()=>{}}={}){
      if(!isolatedTestActivation)throw error("inactive","Aktivierung ist im normalen App-Betrieb gesperrt.");
      if(!Array.isArray(workspaces)||!workspaces.length||new Set(workspaces.map(w=>w.scope)).size!==workspaces.length||workspaces.some(w=>!legacyScopes.has(w.scope)))throw error("stage","Ungültiger Aktivierungsumfang.");
      const batches=structuredClone(workspaces);
      return transact("readwrite",(s,guard,done)=>{
        const markers=[];
        const inspect=i=>{
          if(i===batches.length){
            assertSource();
            for(const marker of markers)s.settings.put({...marker,state:"active"});
            done(true);return;
          }
          const w=batches[i];
          s.settings.get(plantWorkspaceKey(w.scope)).onsuccess=guard(marker=>{
            if(!marker||validateMarker(w.scope,marker).state!=="staged"||marker.sourceDigest!==w.sourceDigest||marker.originalCount!==w.plants.length)throw error("stage","Staging stimmt nicht mit der freigegebenen Quelle überein.");
            s.plants.getAll(rangeFor(w.scope,keyRange)).onsuccess=guard(rows=>{
              const sorted=rows.map(r=>validateRow(w.scope,r)).sort((a,b)=>a.ordinal-b.ordinal);
              if(sorted.length!==w.plants.length||sorted.some((r,i)=>r.revision!==1||r.ordinal!==i||JSON.stringify(r.plant)!==JSON.stringify(w.plants[i])))throw error("stage","Staging-Inhalt wurde verändert.");
              markers.push(marker);inspect(i+1);
            });
          });
        };
        inspect(0);
      });
    },
    // Restore only into an empty, isolated recovery namespace. No replacement.
    async restoreTestArchive({marker,rows}){
      if(!isolatedTestActivation)throw error("inactive","Restore ist im normalen App-Betrieb gesperrt.");
      const source=STORAGE_TEST_SCOPE,scope=RECOVERY_TEST_SCOPE;
      validateMarker(source,marker);
      if(marker.state!=="active"||!Array.isArray(rows))throw error("record","Ungültiges Testarchiv.");
      const validated=rows.map(r=>validateRow(source,r));
      if(new Set(validated.map(r=>r.id)).size!==rows.length||new Set(validated.map(r=>r.ordinal)).size!==rows.length||validated.some(r=>r.ordinal>=marker.nextOrdinal))throw error("record","Doppelte oder ungültige Wiederherstellungsdaten.");
      const restored=validated.map(r=>makePlantRow(scope,r.plant,r.revision,r.ordinal));
      const target={...marker,id:plantWorkspaceKey(scope),workspace:scope};
      return transact("readwrite",(s,guard,done)=>{
        s.settings.get(target.id).onsuccess=guard(existing=>{
          if(existing)throw error("exists","Wiederherstellungsbereich ist nicht leer.");
          s.plants.count(rangeFor(scope,keyRange)).onsuccess=guard(count=>{
            if(count)throw error("exists","Wiederherstellungsbereich ist nicht leer.");
            for(const row of restored)s.plants.add(row);
            s.settings.add(target);done(restored.length);
          });
        });
      });
    },
    // Explicit, isolated seed; no legacy or demo data is copied into it.
    // Called only by the gated write-test UI. Reopening never overwrites rows.
    async initializeWriteTest(){
      const scope=STORAGE_TEST_SCOPE;
      const rows=syntheticPlants().map((p,i)=>makePlantRow(scope,p,1,i));
      const marker={id:plantWorkspaceKey(scope),schema:PLANT_MARKER_SCHEMA,workspace:scope,state:"active",sourceDigest:TEST_DIGEST,originalCount:rows.length,nextOrdinal:rows.length};
      return transact("readwrite",(s,guard,done)=>{
        s.settings.get(marker.id).onsuccess=guard(existing=>{
          if(existing){
            if(validateMarker(scope,existing).sourceDigest!==TEST_DIGEST||existing.state!=="active")throw error("exists","Unbekannter Testbereich. Keine Überschreibung.");
            done(false);return;
          }
          s.plants.count(rangeFor(scope,keyRange)).onsuccess=guard(count=>{
            if(count)throw error("exists","Testdaten ohne Marker vorhanden. Keine Überschreibung.");
            for(const row of rows)s.plants.add(row);
            s.settings.add(marker);done(true);
          });
        });
      });
    },
    // One scoped lookup, including metadata and revision, with no writes.
    async readOne(scope,plantId){
      const id=plantKey(scope,plantId);
      return transact("readonly",(s,guard,done)=>{
        s.settings.get(plantWorkspaceKey(scope)).onsuccess=guard(marker=>{
          if(marker)validateMarker(scope,marker);
          s.plants.get(id).onsuccess=guard(row=>{
            if(!marker&&row)throw error("corrupt","Anlagendaten ohne Arbeitsbereichsmarker.");
            if(!marker||!row){done(null);return;}
            validateRow(scope,row);
            if(row.ordinal>=marker.nextOrdinal)throw error("corrupt","Anlagen-Reihenfolge ungültig.");
            done({state:marker.state,row});
          });
        });
      });
    },
    // Atomic change set, scoped to explicit IDs only. All revisions are
    // checked in the same readwrite transaction before any writes occur.
    // Deletion is explicit and revision-checked; no bulk mirror or activation.
    async saveChanges(scope,changes){
      assertPlantScope(scope);
      if(!Array.isArray(changes)||changes.length<1||changes.length>10000)throw error("changes","Ungültiger Anlagen-Änderungsumfang.");
      const prepared=changes.map(change=>{
        if(!change||!Object.hasOwn(change,"expectedRevision"))throw error("revision","Erwartete Revision fehlt.");
        const {plant,expectedRevision}=change;
        if(expectedRevision!==null&&(!Number.isSafeInteger(expectedRevision)||expectedRevision<1))throw error("revision","Erwartete Revision fehlt.");
        if(change.delete===true){
          if(expectedRevision===null||plant!==undefined)throw error("revision","Löschung benötigt eine bestehende Revision.");
          return {preliminary:{id:plantKey(scope,change.plantId)},expectedRevision,deleting:true};
        }
        return {preliminary:makePlantRow(scope,plant),expectedRevision};
      });
      if(new Set(prepared.map(c=>c.preliminary.id)).size!==prepared.length)throw error("changes","Anlage mehrfach im Änderungssatz.");
      return transact("readwrite",(s,guard,done)=>{
        s.settings.get(plantWorkspaceKey(scope)).onsuccess=guard(marker=>{
          if(!marker||validateMarker(scope,marker).state!=="active")throw error("inactive","Anlagen-Arbeitsbereich ist nicht zur Bearbeitung freigegeben.");
          const pending=[];let ordinal=marker.nextOrdinal;
          const inspect=i=>{
            if(i===prepared.length){
              for(const item of pending)if(item.changed){if(item.deleting)s.plants.delete(item.row.id);else if(item.isNew)s.plants.add(item.row);else s.plants.put(item.row);}
              if(ordinal!==marker.nextOrdinal)s.settings.put({...marker,nextOrdinal:ordinal});
              done(pending.map(({row,changed,deleting})=>({row,changed,...(deleting?{deleted:true}:{})})));return;
            }
            const {preliminary,expectedRevision,deleting}=prepared[i];
            s.plants.get(preliminary.id).onsuccess=guard(old=>{
              if(old){validateRow(scope,old);if(old.ordinal>=marker.nextOrdinal)throw error("corrupt","Anlagen-Reihenfolge ungültig.");}
              if((old?.revision??null)!==expectedRevision)throw error("conflict","Anlagenakte wurde zwischenzeitlich geändert. Bitte Entwurf prüfen.");
              if(deleting){pending.push({row:old,changed:true,deleting:true});inspect(i+1);return;}
              if(old&&JSON.stringify(old.plant)===JSON.stringify(preliminary.plant)){pending.push({row:old,changed:false,isNew:false});inspect(i+1);return;}
              if(old&&old.revision>=Number.MAX_SAFE_INTEGER||!old&&ordinal>=Number.MAX_SAFE_INTEGER)throw error("revision","Anlagenrevision ist ausgeschöpft.");
              const row=makePlantRow(scope,preliminary.plant,old?old.revision+1:1,old?old.ordinal:ordinal++);
              pending.push({row,changed:true,isNew:!old});inspect(i+1);
            });
          };
          inspect(0);
        });
      });
    },
    async save(scope,plant,expectedRevision){
      const [result]=await this.saveChanges(scope,[{plant,expectedRevision}]);
      return result.row;
    }
  };
}
