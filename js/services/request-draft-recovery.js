// Device-local emergency buffer for uncommitted commercial drafts.
// Uses an existing IndexedDB store: no database upgrade or plant migration.
import {openDatabase,STORES} from '../db/database.js';
const SCHEMA='plantai-request-draft-recovery-v1';
const PREFIX='request-draft-recovery-v1:production:';
const plantPrefix=plantId=>PREFIX+encodeURIComponent(plantId)+':';
const key=(plantId,id)=>plantPrefix(plantId)+encodeURIComponent(id);
const valid=(row,plantId)=>row?.schema===SCHEMA&&row.scope==='production'&&row.plantId===plantId&&
  row.record?.status==='draft'&&row.record.snapshot===null&&typeof row.record.id==='string'&&
  row.id===key(plantId,row.record.id)&&Number.isSafeInteger(row.revision)&&row.revision>0;
export async function listRecoveryDrafts(plantId){
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const prefix=plantPrefix(plantId),tx=db.transaction(STORES.settings,'readonly');
    const req=tx.objectStore(STORES.settings).getAll(IDBKeyRange.bound(prefix,prefix+'\uffff'));
    tx.oncomplete=()=>resolve((req.result||[]).filter(row=>valid(row,plantId)));
    tx.onabort=()=>reject(tx.error||Error('Entwurfspuffer konnte nicht gelesen werden.'));
    tx.onerror=()=>reject(tx.error||Error('Entwurfspuffer konnte nicht gelesen werden.'));
  });
}
async function mutate(plantId,id,expectedRevision,work){
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORES.settings,'readwrite'),store=tx.objectStore(STORES.settings);
    let result,error;
    const req=store.get(key(plantId,id));
    req.onsuccess=()=>{
      try{
        const previous=req.result;
        if(previous&&!valid(previous,plantId))throw Error('Unbekannter Datensatz im Entwurfspuffer.');
        if((previous?.revision||0)!==expectedRevision)throw Error('Dieser Entwurf wurde inzwischen geändert. Bitte erneut öffnen.');
        result=work(store,previous);
      }catch(e){error=e;tx.abort();}
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(error||tx.error||Error('Entwurfspuffer konnte nicht gespeichert werden.'));
    tx.onerror=()=>reject(error||tx.error||Error('Entwurfspuffer konnte nicht gespeichert werden.'));
  });
}
export async function writeRecoveryDraft(plantId,record,{expectedRevision=0,baseUpdatedAt=null}={}){
  if(!plantId||!record?.id||record.status!=='draft'||record.snapshot!==null)throw Error('Nur unversendete Entwürfe können gepuffert werden.');
  return mutate(plantId,record.id,expectedRevision,(store,previous)=>{
    const row={id:key(plantId,record.id),schema:SCHEMA,scope:'production',plantId,record,
      baseUpdatedAt:previous?previous.baseUpdatedAt:baseUpdatedAt,revision:expectedRevision+1};
    store.put(row);
    return row;
  });
}
export async function removeRecoveredDraft(row){
  // Remove only the exact buffered revision, after the caller has committed it.
  if(!valid(row,row?.plantId))throw Error('Ungültiger Entwurfspuffer.');
  return mutate(row.plantId,row.record.id,row.revision,store=>store.delete(row.id));
}
