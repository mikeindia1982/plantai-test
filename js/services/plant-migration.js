import {parsePlantSnapshot} from "./plant-storage.js";
import {plantKey} from "../repositories/plant-repository.js";

export const LEGACY_PLANT_KEYS=Object.freeze({
  mode:"vta-workspace-mode-v01",primary:"abwasser-plants-v07",backup:"abwasser-plants-backup-v087",
  demo:"vta-demo-workspace-snapshot-v01",production:"vta-production-workspace-snapshot-v01"
});
const fail=message=>{throw Error(message);};
const snapshot=storage=>Object.fromEntries(Object.entries(LEGACY_PLANT_KEYS).map(([label,key])=>[label,storage.getItem(key)]));
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(raw)))),b=>b.toString(16).padStart(2,"0")).join("");
function inactivePrimary(raw){
  if(raw===null)return null;
  let data;
  try{data=JSON.parse(raw);}catch{fail("Inaktiver Arbeitsbereich ist beschädigt.");}
  if(!data||data.schema!=="vta-workspace-snapshot-v01"||!data.values||typeof data.values!=="object"||!Object.hasOwn(data.values,LEGACY_PLANT_KEYS.primary))fail("Inaktiver Arbeitsbereich ist unvollständig.");
  const value=data.values[LEGACY_PLANT_KEYS.primary];
  if(value===null&&data.values[LEGACY_PLANT_KEYS.backup]!=null)fail("Inaktiver Primärbestand fehlt, Sicherung vorhanden. Manuelle Prüfung erforderlich.");
  if(value!==null&&typeof value!=="string")fail("Anlagenbestand im inaktiven Arbeitsbereich ist ungültig.");
  return value;
}
export async function inspectLegacyPlants(storage){
  const source=snapshot(storage);
  if(source.mode!==null&&!["demo","production"].includes(source.mode))fail("Unbekannter Arbeitsbereich.");
  const active=source.mode||"production",inactive=active==="demo"?"production":"demo";
  if(active==="demo"&&source.production===null)fail("Produktiv-Arbeitsbereich fehlt. Migration bleibt gesperrt.");
  if(source.primary===null&&source.backup!==null)fail("Primärbestand fehlt, Sicherung vorhanden. Manuelle Prüfung erforderlich.");
  const candidates=[[active,source.primary]];
  if(source[inactive]!==null)candidates.push([inactive,inactivePrimary(source[inactive])]);
  const workspaces=[];
  for(const [scope,raw] of candidates){
    const plants=parsePlantSnapshot(raw);
    for(const plant of plants)plantKey(scope,plant.id);
    workspaces.push({scope,sourceDigest:await digest(raw),plants});
  }
  if(!exact(source,snapshot(storage)))fail("Lokaler Bestand hat sich während der Prüfung geändert.");
  // Raw strings remain in memory only. Do not log or publish this object.
  return {source,workspaces};
}
export async function verifyStagedPlants({storage,repository,plan}){
  if(!exact(plan.source,snapshot(storage)))fail("Lokale Quelle hat sich geändert. Staging bleibt inaktiv.");
  const counts=[];
  for(const scope of ["production","demo"])if(!plan.workspaces.some(w=>w.scope===scope)&&await repository.readWorkspace(scope))fail("Unerwarteter gestagter Arbeitsbereich. Keine Aktivierung.");
  for(const workspace of plan.workspaces){
    const read=await repository.readWorkspace(workspace.scope);
    if(!read||read.marker.state!=="staged"||read.marker.sourceDigest!==workspace.sourceDigest||read.marker.originalCount!==workspace.plants.length||read.rows.length!==workspace.plants.length)fail("Migrationsmarker oder Anzahl stimmen nicht überein.");
    if(read.rows.some((row,i)=>row.revision!==1||row.ordinal!==i||!exact(row.plant,workspace.plants[i])))fail("Anlagenakte stimmt nicht mit der Altquelle überein.");
    counts.push({scope:workspace.scope,count:read.rows.length});
  }
  if(!exact(plan.source,snapshot(storage)))fail("Lokale Quelle hat sich geändert. Staging bleibt inaktiv.");
  return {status:"verified-staged",counts,legacyRetained:true,activation:false};
}
export async function stageLegacyPlants({storage,repository,approved=false}){
  if(!approved)fail("Ausdrückliche Staging-Freigabe erforderlich.");
  const plan=await inspectLegacyPlants(storage);
  if(!exact(plan.source,snapshot(storage)))fail("Lokaler Bestand hat sich geändert.");
  const all=await Promise.all(["production","demo"].map(scope=>repository.readWorkspace(scope)));
  if(all.some(w=>w&&!plan.workspaces.some(p=>p.scope===w.marker.workspace)))fail("Unerwarteter gestagter Arbeitsbereich. Keine Überschreibung.");
  const already=plan.workspaces.map(w=>all[w.scope==="production"?0:1]);
  if(already.some(Boolean)){
    if(!already.every(Boolean))fail("Unvollständiges Staging vorhanden. Keine Überschreibung.");
    return verifyStagedPlants({storage,repository,plan});
  }
  if(!exact(plan.source,snapshot(storage)))fail("Lokaler Bestand hat sich geändert.");
  await repository.stageWorkspaces(plan.workspaces);
  // A concurrent legacy write cannot be locked atomically across APIs.
  // Never activate; retain both copies and reject verification if changed.
  return verifyStagedPlants({storage,repository,plan});
}

// Run only in a disposable origin under the repository's isolated test
// capability. A production release still needs a real all-tab writer fence.
export async function activateLegacyPlantsForTest({storage,repository,approved=false,quiescent=false}){
  if(!approved||!quiescent)fail("Aktivierung erfordert Freigabe und stillgelegte Alt-Schreiber.");
  const plan=await inspectLegacyPlants(storage);
  await verifyStagedPlants({storage,repository,plan});
  const assertSource=()=>{if(!exact(plan.source,snapshot(storage)))fail("Lokaler Bestand hat sich seit der Prüfung geändert.");};
  assertSource();
  await repository.activateVerifiedWorkspaces(plan.workspaces,{assertSource});
  assertSource();
  return {status:"active-test-only",counts:plan.workspaces.map(w=>({scope:w.scope,count:w.plants.length})),legacyRetained:true};
}
