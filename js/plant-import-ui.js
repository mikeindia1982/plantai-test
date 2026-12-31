import {buildCatalog} from "./plant-catalog.js";
import {readPlantImportFile} from "./plant-import-file.js";
import {IMPORT_FIELDS,IMPORT_STATUSES,suggestMapping,sheetDefaults,preparePlantImport} from "./plant-import.js";
import {GERMAN_STATES} from "./plant-region.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const option=(value,label,current)=>`<option value="${esc(value)}" ${value===current?"selected":""}>${esc(label)}</option>`;
const states=(current,emptyLabel)=>option("",emptyLabel,current)+GERMAN_STATES.map(([code,label])=>option(code,label,current)).join("");

export function mountPlantImport(root,{getPlants,commit,back,openCatalog,downloadCatalog,commitMaster}){
  root.innerHTML=`<section class="page-header"><div><h1>Anlagen importieren</h1><p class="subtitle">Excel oder CSV lokal einlesen und vor der Übernahme prüfen.</p></div><button id="leavePlantImport" class="button secondary" type="button">Zur Anlagenliste</button></section>
  <section class="plant-import-panel"><button id="openPlantCatalog" class="button secondary" type="button">Zentraler Anlagenkatalog</button></section><section class="plant-import-panel"><label class="field-label">Datei auswählen<input id="plantImportFile" type="file" aria-describedby="plantImportFormats"></label><p id="plantImportFormats" class="muted-small">Excel (.xlsx) oder CSV (.csv), max. 10 MB. Kein Upload.</p><p id="plantImportNotice" role="status"></p></section><div id="plantImportMapping"></div><div id="plantImportPreview"></div>`;
  const find=id=>root.querySelector("#"+id);
  const input=find("plantImportFile"),notice=find("plantImportNotice"),mapping=find("plantImportMapping"),preview=find("plantImportPreview");
  let file,sheets=[],config=[],boundaries,decisions={},results=[],page=0,filter="all",generation=0;
  find("leavePlantImport").onclick=back;
  find("openPlantCatalog").onclick=openCatalog;
  input.onchange=async()=>{
    const version=++generation;file=input.files[0];mapping.replaceChildren();preview.replaceChildren();if(!file)return;
    notice.textContent="Datei wird gelesen …";input.disabled=true;
    try{
      const data=await readPlantImportFile(file);
      if(!boundaries){const response=await fetch("./assets/data/bundeslaender-vg250.geojson");if(!response.ok)throw Error("Bundeslandgrenzen konnten nicht geladen werden.");boundaries=await response.json();}
      if(version!==generation||!input.isConnected)return;
      sheets=data;decisions={};config=sheets.map(sheet=>({enabled:true,mapping:suggestMapping(Array.from(sheet.rows[0].values)),...sheetDefaults(sheet.name)}));
      notice.textContent=`${sheets.length} Tabellenblätter · ${sheets.reduce((n,s)=>n+s.rows.length-1,0)} Datenzeilen`;
      renderMapping();
    }catch(error){notice.textContent=error.message||"Datei konnte nicht gelesen werden.";input.value="";}finally{input.disabled=false;}
  };
  function renderMapping(){
    mapping.innerHTML=`<section class="plant-import-panel"><h2>Spalten zuordnen</h2><p>Erste befüllte Zeile = Spaltenüberschrift. Nicht benötigte Spalten bleiben unberücksichtigt.</p>${sheets.map((sheet,i)=>`<details class="plant-import-sheet" ${sheets.length===1?"open":""}><summary>${esc(sheet.name)} · ${sheet.rows.length-1} Zeilen</summary><label class="plant-import-check"><input type="checkbox" data-sheet="${i}" data-setting="enabled" checked> Tabellenblatt übernehmen</label><div class="form-grid"><label class="field-label">Bundesland<select data-sheet="${i}" data-setting="state">${states(config[i].state,"Automatisch aus GPS")}</select></label><label class="field-label">Kundenstatus<select data-sheet="${i}" data-setting="status">${IMPORT_STATUSES.map(([v,l])=>option(v,l,config[i].status)).join("")}</select></label></div>${sheet.formulas?`<p class="muted-small">${sheet.formulas} Formelzellen werden nicht übernommen.</p>`:""}<div class="plant-import-columns">${Array.from(sheet.rows[0].values,(header,j)=>`<label class="field-label">${esc(header||"Spalte "+(j+1))}<select data-sheet="${i}" data-column="${j}">${option("","Nicht importieren",config[i].mapping[j])}${IMPORT_FIELDS.map(([v,l])=>option(v,l,config[i].mapping[j])).join("")}</select></label>`).join("")}</div></details>`).join("")}<button id="preparePlantImport" class="button primary" type="button">Import prüfen</button></section>`;
    mapping.onchange=event=>{
      const el=event.target,i=Number(el.dataset.sheet);if(!config[i])return;
      if(el.dataset.column!==undefined)config[i].mapping[Number(el.dataset.column)]=el.value;
      else if(el.dataset.setting)config[i][el.dataset.setting]=el.type==="checkbox"?el.checked:el.value;
      decisions={};results=[];preview.replaceChildren();
    };
    find("preparePlantImport").onclick=()=>{page=0;filter="all";recalculate();};
  }
  function recalculate(){
    try{results=preparePlantImport({sheets,config,plants:getPlants(),boundaries,file:file.name,decisions});renderPreview();}
    catch(error){preview.textContent=error.message;}
  }
  function renderPreview(){
    const counts=Object.fromEntries(["ready","review","duplicate","invalid"].map(s=>[s,results.filter(r=>r.status===s).length]));
    const relevant=filter==="all"?results:results.filter(r=>r.status===filter);
    page=Math.max(0,Math.min(page,Math.ceil(relevant.length/25)-1));
    const statusLabels={ready:"Bereit",review:"Prüfen",duplicate:"Dublette",invalid:"Ungültig"};
    preview.innerHTML=`<section class="plant-import-panel"><h2>Importvorschau</h2><div class="plant-import-counts">${Object.entries(counts).map(([s,n])=>`<div><strong>${n}</strong><small>${statusLabels[s]}</small></div>`).join("")}</div><label class="field-label">Datensätze anzeigen<select id="plantImportFilter">${option("all","Alle",filter)}${Object.entries(statusLabels).map(([v,l])=>option(v,l,filter)).join("")}</select></label><div class="plant-import-rows">${relevant.slice(page*25,page*25+25).map(r=>`<article><strong>${esc(r.plant.master.name||"Ohne Anlagenname")}</strong><small>${esc(r.plant.importMeta.sheet)} · Zeile ${r.plant.importMeta.row} · ${statusLabels[r.status]}</small><span>${esc([r.plant.address.state,r.plant.address.postalCode,r.plant.address.city].filter(Boolean).join(" · "))}</span>${[...r.errors,...r.warnings].map(w=>`<p>${esc(w)}</p>`).join("")}${r.status==="review"?`<label class="field-label">Bundesland bestätigen<select data-review="${esc(r.id)}">${option("","Bitte auswählen","")}${GERMAN_STATES.map(([v,l])=>option(v,l,"")).join("")}${option("unknown","Nicht zugeordnet","")}</select></label>`:""}</article>`).join("")||"<p>Keine Datensätze in dieser Auswahl.</p>"}</div><div class="plant-import-pagination"><button id="importPrev" class="button secondary" ${page===0?"disabled":""}>Zurück</button><span>${relevant.length?page*25+1:0}–${Math.min((page+1)*25,relevant.length)} / ${relevant.length}</span><button id="importNext" class="button secondary" ${(page+1)*25>=relevant.length?"disabled":""}>Weiter</button></div><label class="plant-import-check"><input type="checkbox" id="confirmPlantImport"> Ich habe die Zuordnung geprüft. Nur bereite Datensätze übernehmen.</label><button id="commitPlantImport" class="button primary" disabled>${counts.ready} Anlagen importieren</button><p id="plantImportResult" role="status"></p><details class="plant-import-sheet"><summary>Zentralen Katalog vorbereiten</summary><p>Erstellt lokal einen JSON-Entwurf aus den ausgewählten Tabellenblättern. Nur allgemeine Anlagenstammdaten; keine Kundenstatus, Kontakte, Bestellungen oder Notizen. Kein Upload und keine Veröffentlichung. Alle Katalogzeilen müssen gültig und eindeutig sein.</p><label class="field-label">Katalogversion<input id="catalogExportVersion" type="number" min="1" step="1" value="1"></label><button id="exportPlantCatalog" class="button secondary" type="button">Katalogentwurf erstellen</button><p id="catalogExportResult" role="status"></p></details></section>`;
    find("plantImportFilter").onchange=e=>{filter=e.target.value;page=0;renderPreview();};
    find("importPrev").onclick=()=>{page--;renderPreview();};
    find("importNext").onclick=()=>{page++;renderPreview();};
    preview.querySelectorAll("[data-review]").forEach(el=>el.onchange=()=>{if(el.value){decisions[el.dataset.review]=el.value;recalculate();}});
    if(commitMaster){
      const legacy=find("commitPlantImport");
      legacy.className="button secondary";
      const central=document.createElement("button");
      central.id="commitDirectMaster";central.type="button";central.className="button primary";central.disabled=true;
      central.textContent=counts.ready+" Anlagen in den zentralen Stamm importieren";
      const description=document.createElement("p");
      description.textContent="Empfohlen für große Listen: Nur Anlagenname, Standort, Typ, Ausbaugröße und Betreiber lokal in IndexedDB speichern. Kundenstatus, Kontakte, Bestellungen und Notizen werden dabei nicht übernommen. Bestehende Anlagenakten bleiben unverändert.";
      const legacyNote=document.createElement("p");
      legacyNote.textContent="Bisheriger Import in persönliche Anlagenakten (begrenzter Browserspeicher):";
      legacy.before(description,central,legacyNote);
      central.onclick=async()=>{
        if(central.disabled)return;
        central.disabled=true;legacy.disabled=true;find("confirmPlantImport").disabled=true;
        const message=find("plantImportResult");
        try{
          const latest=preparePlantImport({sheets,config,plants:getPlants(),boundaries,file:file.name,decisions});
          const ready=latest.filter(r=>r.status==="ready");
          if(JSON.stringify(ready.map(r=>r.id))!==JSON.stringify(results.filter(r=>r.status==="ready").map(r=>r.id)))throw Error("Anlagenbestand hat sich geändert. Bitte nochmals prüfen.");
          const result=await commitMaster(ready.map(r=>r.plant));
          if(!message.isConnected)return;
          const c=result.counts;
          message.textContent=c.new+" zentral gespeichert · "+c.unchanged+" bereits vorhanden · "+c.conflict+" Konflikte · "+c.invalid+" ohne vollständige Standortidentität oder mit ungültigen Feldern. "+(latest.length-ready.length)+" nicht freigegebene Zeilen übersprungen.";
          const view=document.createElement("button");view.type="button";view.className="button secondary";view.textContent="Zur Anlagenübersicht";view.onclick=back;message.after(view);
        }catch(error){if(message.isConnected){message.textContent=error.message||"Zentraler Import fehlgeschlagen.";central.disabled=false;legacy.disabled=false;find("confirmPlantImport").disabled=false;}}
      };
    }
    find("confirmPlantImport").onchange=e=>{find("commitPlantImport").disabled=!e.target.checked||!counts.ready;const central=find("commitDirectMaster");if(central)central.disabled=!e.target.checked||!counts.ready;};
    find("exportPlantCatalog").onclick=async()=>{
      const button=find("exportPlantCatalog"),message=find("catalogExportResult");button.disabled=true;
      try{
        const version=Number(find("catalogExportVersion").value);
        const candidate=preparePlantImport({sheets,config,plants:[],boundaries,file:file.name,decisions});
        if(!candidate.length||candidate.some(r=>r.status!=="ready"))throw Error("Bitte alle Katalogzeilen auflösen: ungültige Zeilen, Bundeslandkonflikte oder doppelte Anlagen.");
        const data=await buildCatalog(candidate.map(r=>r.plant),version);
        if(!button.isConnected)return;
        downloadCatalog(`plantai-anlagenkatalog-v${version}-entwurf.json`,data);
        message.textContent=`${data.entries.length} Anlagen als lokaler Katalogentwurf erstellt.`;
      }catch(error){message.textContent=error.message;}finally{button.disabled=false;}
    };
    find("commitPlantImport").onclick=async ()=>{
      const button=find("commitPlantImport");button.disabled=true;
      try{
        const latest=preparePlantImport({sheets,config,plants:getPlants(),boundaries,file:file.name,decisions});
        const ready=latest.filter(r=>r.status==="ready");
        if(JSON.stringify(ready.map(r=>r.id))!==JSON.stringify(results.filter(r=>r.status==="ready").map(r=>r.id)))throw Error("Anlagenbestand hat sich geändert. Bitte nochmals prüfen.");
        await commit(ready.map(r=>r.plant));
        mapping.replaceChildren();preview.replaceChildren();input.value="";notice.textContent=`${ready.length} Anlagen lokal importiert. ${latest.length-ready.length} nicht übernommen.`;
      }catch(error){find("plantImportResult").textContent=error.message||"Import fehlgeschlagen.";button.disabled=false;}
    };
  }
}
