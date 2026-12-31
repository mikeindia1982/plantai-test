import {STORAGE_TEST_SCOPE} from "../repositories/plant-repository.js";
const schema="plantai-plant-test-archive-v1";
const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(data)))),b=>b.toString(16).padStart(2,"0")).join("");
const maxChars=32*1024*1024;
// A plant-only archive; PDF blobs, external reports and other stores are not
// included. This is intentionally not an RP-02 full recovery archive.
export async function exportPlantTestArchive(repository){
  const payload=await repository.readWorkspace(STORAGE_TEST_SCOPE);
  if(!payload||payload.marker.state!=="active")throw Error("Testbestand fehlt.");
  if(JSON.stringify(payload).length>maxChars)throw Error("Testarchiv überschreitet die Prüfgrenze.");
  return JSON.stringify({schema,payload,digest:await hash(payload)});
}
export async function restorePlantTestArchive(repository,text){
  if(typeof text!=="string"||text.length>maxChars+1024)throw Error("Archiv zu groß oder ungültig.");
  const archive=JSON.parse(text);
  if(archive?.schema!==schema||typeof archive.digest!=="string"||await hash(archive.payload)!==archive.digest)throw Error("Archiv-Prüfsumme stimmt nicht.");
  return repository.restoreTestArchive(archive.payload);
}
