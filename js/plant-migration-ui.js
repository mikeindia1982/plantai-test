import {inspectLegacyPlants,stageLegacyPlants} from "./services/plant-migration.js";
import {createPlantRepository} from "./repositories/plant-repository.js";

export function mountPlantMigrationCheck(root,{storage=localStorage,repository=createPlantRepository(),confirmCopy=()=>confirm("Anlagenbestand lokal in IndexedDB kopieren und vergleichen? Die bisherige Datenquelle bleibt aktiv. Bitte währenddessen keine Anlage ändern.")}={}){
  if(!root)return;
  root.innerHTML=`<article><h2>Neue Anlagendatenbank</h2><p>Bestand prüfen und eine unveränderte lokale IndexedDB-Kopie vorbereiten. Keine automatische Umstellung, keine Löschung und keine Übertragung ins Internet.</p><div class="form-actions"><button class="button secondary" type="button" data-r44-inspect>Bestand prüfen</button><button class="button secondary" type="button" data-r44-stage disabled>Kopie erstellen und prüfen</button></div><p role="status" data-r44-status>Bereit zur Prüfung.</p></article>`;
  const inspect=root.querySelector("[data-r44-inspect]"),stage=root.querySelector("[data-r44-stage]"),status=root.querySelector("[data-r44-status]");
  const labels={production:"Persönlich",demo:"Demo"};
  const counts=entries=>entries.map(e=>labels[e.scope]+": "+e.count+" Anlagen").join(" · ");
  let busy=false,checked=false;
  async function run(copy){
    if(busy||copy&&(!checked||!confirmCopy()))return;
    busy=true;inspect.disabled=stage.disabled=true;
    status.textContent=copy?"Anlagen werden kopiert und abgeglichen …":"Anlagenbestand wird geprüft …";
    try{
      if(copy){
        const result=await stageLegacyPlants({storage,repository,approved:true});
        if(root.isConnected)status.textContent=counts(result.counts)+" – Kopie vollständig verifiziert. Bisherige Datenquelle bleibt aktiv.";
        checked=false;
      }else{
        const result=await inspectLegacyPlants(storage);
        if(root.isConnected)status.textContent=counts(result.workspaces.map(w=>({scope:w.scope,count:w.plants.length})))+" – Quelle lesbar. Keine Änderung.";
        checked=true;
      }
    }catch(error){
      checked=false;
      if(root.isConnected)status.textContent="Abgebrochen: "+(error.message||"Bestand konnte nicht geprüft werden.")+" Die ursprünglichen Daten bleiben erhalten.";
    }finally{
      busy=false;inspect.disabled=false;stage.disabled=!checked;
    }
  }
  inspect.onclick=()=>run(false);
  stage.onclick=()=>run(true);
}
