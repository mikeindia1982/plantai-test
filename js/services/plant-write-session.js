import {applyPlantOperation} from "./plant-operations.js";
import {PlantRepositoryError} from "../repositories/plant-repository.js";

const types=new Set(["municipal","industrial","mixed","other"]);
const object=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const asText=v=>typeof v==="string"?v:typeof v==="number"&&Number.isFinite(v)?String(v):"";
const fail=message=>{throw new PlantRepositoryError("validation",message);};
const allowed=["name","type","capacityPE","operatorName"];
export function plantMasterFields(plant){
  const master=object(plant.master),operator=object(plant.operator);
  return {name:asText(master.name),type:types.has(master.type)?master.type:"other",capacityPE:asText(master.capacityPE),operatorName:asText(operator.name)};
}
export function editPlantMaster(base,input,now=new Date().toISOString()){
  if(!input||Object.keys(input).some(k=>!allowed.includes(k))||allowed.some(k=>typeof input[k]!=="string"))fail("Ungültige Stammdaten.");
  const fields={name:input.name.trim(),type:input.type,capacityPE:input.capacityPE.trim(),operatorName:input.operatorName.trim()};
  const original=plantMasterFields(base);
  if(!fields.name||fields.name.length>240||fields.operatorName.length>240||!types.has(fields.type)||input.capacityPE!==original.capacityPE&&fields.capacityPE&&!/^\d{1,12}$/.test(fields.capacityPE))fail("Anlagenname, Typ, Betreiber oder Ausbaugröße prüfen.");
  // Preserve unchanged original representations and all unedited fields,
  // even when a legacy value is displayed with a normalized label.
  const next=structuredClone(base);
  const changed=allowed.filter(key=>input[key]!==original[key]&&fields[key]!==original[key]);
  if(!changed.length)return next;
  for(const key of changed){
    if(key==="operatorName")next.operator={...object(next.operator),name:fields[key]};
    else next.master={...object(next.master),[key]:fields[key]};
  }
  next.updatedAt=now;
  return next;
}
export async function openPlantMasterEditor({repository,scope,plantId}){
  const entry=await repository.readOne(scope,plantId);
  if(!entry)throw new PlantRepositoryError("missing","Anlagenakte nicht gefunden.");
  if(entry.state!=="active")throw new PlantRepositoryError("inactive","Anlagenakte ist nicht zur Bearbeitung freigegeben.");
  return {scope,plantId,revision:entry.row.revision,base:structuredClone(entry.row.plant),fields:plantMasterFields(entry.row.plant)};
}
export async function commitPlantMasterEditor({repository,session,fields,now}){
  if(session.base.id!==session.plantId)fail("Anlagen-ID stimmt nicht überein.");
  const next=editPlantMaster(session.base,fields,now);
  const [result]=await repository.saveChanges(session.scope,[{plant:next,expectedRevision:session.revision}]);
  return {changed:result.changed,session:{scope:session.scope,plantId:session.plantId,revision:result.row.revision,base:structuredClone(result.row.plant),fields:plantMasterFields(result.row.plant)}};
}

// Same mutations used by the existing legacy screens; CAS prevents stale writes.
export async function commitPlantOperation({repository,session,operation,now}){
  if(session.base.id!==session.plantId)fail("Anlagen-ID stimmt nicht überein.");
  const next=applyPlantOperation(session.base,operation,now);
  const [result]=await repository.saveChanges(session.scope,[{plant:next,expectedRevision:session.revision}]);
  return {changed:result.changed,session:{scope:session.scope,plantId:session.plantId,revision:result.row.revision,base:structuredClone(result.row.plant),fields:plantMasterFields(result.row.plant)}};
}
