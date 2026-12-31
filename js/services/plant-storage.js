// The localStorage adapter is intentionally synchronous. It is not a cross-tab lock.
export class PlantStorageError extends Error {
  constructor(code,message){super(message);this.name="PlantStorageError";this.code=code;}
}

function invalid(){
  return new PlantStorageError("invalid","Der gespeicherte Anlagenbestand ist ungültig. Bitte keine Browserdaten löschen. Änderungen bleiben gesperrt.");
}

export function parsePlantSnapshot(raw){
  if(raw===null)return [];
  let records;
  try{records=JSON.parse(raw);}catch{throw invalid();}
  if(!Array.isArray(records))throw invalid();
  const ids=new Set();
  for(const record of records){
    if(!record||typeof record!=="object"||Array.isArray(record)||typeof record.id!=="string"||!record.id.trim()||ids.has(record.id))throw invalid();
    ids.add(record.id);
  }
  return records;
}

export function assertPlantRevision(storage,key,expected){
  if(storage.getItem(key)!==expected)throw new PlantStorageError("conflict","Der Anlagenbestand wurde in einem anderen Fenster geändert. Deine Änderung wurde nicht übernommen. Bitte sichere deinen Entwurf und lade die Seite neu.");
}

export function writePlantSnapshot(storage,{primaryKey,backupKey,expected,payload,reserveKey=null}){
  assertPlantRevision(storage,primaryKey,expected);
  parsePlantSnapshot(expected);
  parsePlantSnapshot(payload);
  if(payload===expected)return false;

  const oldBackup=storage.getItem(backupKey);
  let backupWritten=false,primaryWritten=false,reserved=false;
  try{
    if(expected!==null&&oldBackup!==expected){
      storage.setItem(backupKey,expected);
      backupWritten=true;
    }
    if(reserveKey){
      // Check room for a later full backup before writing the new primary.
      storage.setItem(reserveKey," ".repeat(Math.max(0,payload.length-(expected?.length||0))));
      reserved=true;
    }
    assertPlantRevision(storage,primaryKey,expected);
    storage.setItem(primaryKey,payload);
    primaryWritten=true;
    assertPlantRevision(storage,primaryKey,payload);
    return true;
  }catch(error){
    // If the original is still present, try to restore the older backup too.
    // Never roll back a primary or backup changed by another writer.
    if(!primaryWritten&&backupWritten&&storage.getItem(primaryKey)===expected&&storage.getItem(backupKey)===expected){
      if(reserved){storage.removeItem(reserveKey);reserved=false;}
      try{
        if(oldBackup===null)storage.removeItem(backupKey);
        else storage.setItem(backupKey,oldBackup);
      }catch{ /* The current primary still has a matching backup. */ }
    }
    if(error instanceof PlantStorageError)throw error;
    throw new PlantStorageError("write","Die Anlagendaten konnten nicht gespeichert werden. Bitte freien Browserspeicher prüfen und die Seite nicht schließen.");
  }finally{if(reserved)storage.removeItem(reserveKey);}
}
