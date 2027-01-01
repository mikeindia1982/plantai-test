import {inspectLegacyPlants} from "./services/plant-migration.js";
import {MASTER_SCHEMA,readLocalMaster,planLocalMaster,commitLocalMaster} from "./central-plant-master.js?v=0.12.1-r60-demo-isolation";
import {GERMAN_STATES,plantRegion} from "./plant-region.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const labels={production:"Persönlich",demo:"Demo"};
const sourceStamp=p=>JSON.stringify(p.workspaces.map(w=>[w.scope,w.sourceDigest]));
// The shared master includes rows with no reliable workspace provenance.
// Presentation mode therefore has no access to this store, even read-only.
const WORKSPACE_MODE_KEY="vta-workspace-mode-v01";
export function sharedMasterAllowed(storage){
  try{const mode=(storage??globalThis.localStorage).getItem(WORKSPACE_MODE_KEY);return mode===null||mode==="production";}catch{return false;}
}
const blockedMessage="Der gemeinsame Anlagenstamm ist im Demo-Modus nicht verfügbar.";
function watchScope(root,storage,blocked){
  let revoked=false,stop=()=>{};
  const allowed=()=>{
    if(revoked)return false;
    if(sharedMasterAllowed(storage))return true;
    revoked=true;blocked();stop();return false;
  };
  if(!allowed())return allowed;
  const win=root.ownerDocument?.defaultView;
  if(win&&typeof win.MutationObserver==="function"){
    const onStorage=event=>{if(event.key===WORKSPACE_MODE_KEY||event.key===null)allowed();};
    const observer=new win.MutationObserver(()=>{if(!root.isConnected)stop();});
    stop=()=>{win.removeEventListener("storage",onStorage);observer.disconnect();};
    observer.observe(root.ownerDocument,{childList:true,subtree:true});
    win.addEventListener("storage",onStorage);
  }
  return allowed;
}

export function mountCentralPlantMaster(root,{back,openRecord,storage=localStorage,download,read=readLocalMaster,commit=commitLocalMaster}){
  const allowed=watchScope(root,storage,()=>{root.textContent=blockedMessage;});
  if(!allowed())return;
  root.innerHTML=`<section class="page-header"><div><h1>Gemeinsamer Anlagenstamm</h1><p class="subtitle">Stammdaten beider Arbeitsbereiche auf diesem Gerät. Persönliche und Demo-Akten bleiben getrennt.</p></div><button id="sharedMasterBack" type="button" class="button secondary">Zur Anlagenübersicht</button></section>
  <section class="plant-import-panel"><h2>Stammdaten übernehmen</h2><p>Nur Anlagenname, Standort, Typ, Ausbaugröße und Betreiber. Keine Besuche, Aufgaben, Angebote, Kontakte oder Fotos. Abweichende Dubletten werden nicht zusammengeführt.</p><div class="form-actions"><label><input type="checkbox" id="sharedProduction" checked> Persönlicher Bestand</label><label><input type="checkbox" id="sharedDemo" checked> Demo-Bestand</label><button id="sharedInspect" class="button secondary" type="button">Quellen prüfen</button><button id="sharedCommit" class="button primary" type="button" disabled>Geprüfte Stammdaten übernehmen</button></div><p id="sharedStatus" role="status">Anlagenstamm wird geladen …</p><div id="sharedConflicts"></div></section>
  <section class="plant-import-panel"><div class="form-grid"><label class="field-label">Suche<input id="sharedSearch" type="search" placeholder="Anlage, Betreiber, PLZ, Ort"></label><label class="field-label">Bundesland<select id="sharedRegion"><option value="all">Alle Bundesländer</option>${GERMAN_STATES.map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join("")}<option value="unknown">Nicht zugeordnet / Ausland</option></select></label></div><button id="sharedExport" class="button secondary" type="button" disabled>Anlagenstamm exportieren</button><p id="sharedCount"></p><div id="sharedRows" class="plant-import-rows"></div><div class="plant-import-pagination"><button id="sharedPrev" class="button secondary" type="button">Zurück</button><span id="sharedPage"></span><button id="sharedNext" class="button secondary" type="button">Weiter</button></div></section>`;
  const f=id=>root.querySelector("#"+id),status=f("sharedStatus"),inspect=f("sharedInspect"),apply=f("sharedCommit");
  let snapshot={rows:[],revision:0},approval=null,busy=false,page=0;
  const selected=()=>[...f("sharedProduction").checked?["production"]:[],...f("sharedDemo").checked?["demo"]:[]];
  const invalidate=()=>{approval=null;apply.disabled=true;f("sharedConflicts").replaceChildren();};
  const current=()=>root.isConnected&&allowed()&&Boolean(f("sharedStatus"));
  function render(){
    if(!current())return;
    const search=f("sharedSearch").value.trim().toLocaleLowerCase("de"),region=f("sharedRegion").value;
    const rows=snapshot.rows.filter(e=>(region==="all"||plantRegion(e)===region)&&[e.master.name,e.operator.name,e.address.postalCode,e.address.city].join(" ").toLocaleLowerCase("de").includes(search)).sort((a,b)=>a.master.name.localeCompare(b.master.name,"de",{numeric:true}));
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/50)-1));
    const scope=storage.getItem("vta-workspace-mode-v01")==="demo"?"demo":"production";
    f("sharedCount").textContent=rows.length+" von "+snapshot.rows.length+" zentralen Anlagen (lokal)";
    f("sharedRows").innerHTML=rows.slice(page*50,page*50+50).map(e=>{
      const ref=e.refs.find(r=>r.scope===scope);
      return `<article><strong>${esc(e.master.name)}</strong><small>${esc([...new Set(e.refs.map(r=>labels[r.scope]))].join(" · "))}</small><span>${esc([e.address.postalCode,e.address.city,e.operator.name].filter(Boolean).join(" · "))}</span><span>${esc(e.master.capacityPE?e.master.capacityPE+" EW":"")}</span>${ref?`<button class="button secondary" type="button" data-shared-open="${esc(ref.plantId)}">Eigene Akte öffnen</button>`:"<small>Keine Akte im aktiven Arbeitsbereich</small>"}</article>`;
    }).join("")||"<p>Noch kein Anlagenstamm in dieser Auswahl.</p>";
    f("sharedRows").querySelectorAll("[data-shared-open]").forEach(b=>b.onclick=()=>{if(current())openRecord(b.dataset.sharedOpen);});
    f("sharedPage").textContent=rows.length?`${page*50+1}–${Math.min(rows.length,(page+1)*50)} / ${rows.length}`:"0";
    f("sharedPrev").disabled=page===0;f("sharedNext").disabled=(page+1)*50>=rows.length;
    f("sharedExport").disabled=!snapshot.rows.length;
  }
  function toggle(value){busy=value;if(!current())return;inspect.disabled=value;f("sharedProduction").disabled=f("sharedDemo").disabled=value;apply.disabled=value||!approval;}
  f("sharedMasterBack").onclick=back;
  f("sharedProduction").onchange=f("sharedDemo").onchange=()=>{if(current())invalidate();};
  f("sharedSearch").oninput=f("sharedRegion").onchange=()=>{page=0;render();};
  f("sharedPrev").onclick=()=>{page--;render();};f("sharedNext").onclick=()=>{page++;render();};
  f("sharedExport").onclick=()=>{if(current())download("plantai-anlagenstamm-"+new Date().toISOString().slice(0,10)+".json",{schema:MASTER_SCHEMA,exportedAt:new Date().toISOString(),entries:snapshot.rows});};
  inspect.onclick=async()=>{
    if(busy||!current())return;invalidate();toggle(true);
    try{
      const pick=selected();if(!pick.length)throw Error("Mindestens einen Arbeitsbereich auswählen.");
      const source=await inspectLegacyPlants(storage);if(!current())return;const fresh=await read();if(!current())return;
      const plan=planLocalMaster(fresh.rows,source.workspaces,pick);
      if(!current())return;
      approval={snapshot:fresh,stamp:sourceStamp(source),pick};
      const c=plan.counts;
      status.textContent=`Prüfung: ${c.new} neue Anlagen · ${c.linked} eindeutige Verknüpfungen · ${c.unchanged} unverändert · ${c.conflict+c.invalid} nicht übernommen.`;
      f("sharedConflicts").innerHTML=plan.problems.length?`<details><summary>${plan.problems.length} Konflikte anzeigen</summary>${plan.problems.slice(0,100).map(p=>`<p>${esc(p.name)} (${labels[p.scope]}): ${esc(p.reason)}</p>`).join("")}</details>`:"";
      if(!c.new&&!c.linked)approval=null;snapshot=fresh;render();
    }catch(error){if(current())status.textContent=error.message||"Quellenprüfung fehlgeschlagen.";}
    finally{toggle(false);}
  };
  apply.onclick=async()=>{
    if(busy||!approval||!current())return;const approved=approval;toggle(true);
    try{
      const source=await inspectLegacyPlants(storage);
      if(!current())return;
      if(sourceStamp(source)!==approved.stamp)throw Error("Anlagenbestand hat sich geändert. Erneut prüfen.");
      await commit(approved.snapshot,source.workspaces,approved.pick,{allowed:current});
      if(!current())return;
      snapshot=await read();
      if(current()){status.textContent=snapshot.rows.length+" zentrale Anlagen gespeichert. Ursprüngliche Anlagenakten unverändert.";render();}
    }catch(error){if(current())status.textContent=error.message||"Übernahme fehlgeschlagen.";}
    finally{approval=null;toggle(false);}
  };
  toggle(true);read().then(v=>{snapshot=v;if(current()){status.textContent="Bereit. Bestehende Quellen können geprüft werden.";render();}}).catch(e=>{if(current())status.textContent=e.message;}).finally(()=>toggle(false));
}

// A paginated catalog immediately on the normal Anlagen page. Existing
// workspace records remain separate; no fake editable accounts are created.
export async function mountMasterOverview(root,{storage=localStorage,openRecord,read=readLocalMaster}){
  const allowed=watchScope(root,storage,()=>{root.replaceChildren();root.hidden=true;});
  if(!allowed())return;
  let snapshot;
  try{snapshot=await read();}catch(e){if(root.isConnected&&allowed()){root.hidden=false;root.textContent="Zentraler Anlagenstamm konnte nicht gelesen werden. Keine Daten wurden geändert.";}return;}
  if(!root.isConnected||!allowed())return;
  if(!snapshot.rows.length){root.remove();return;}
  root.hidden=false;
  root.innerHTML=`<details class="r62-master-disclosure"><summary><span><strong>Zentraler Anlagenstamm</strong><small>Lokaler Katalog · ${snapshot.rows.length.toLocaleString("de-DE")} Anlagen</small></span></summary><div class="r62-master-content"><p>Eigene Suche im gemeinsamen Anlagenstamm. Nicht verknüpfte Anlagen haben noch keine persönliche Akte.</p><div class="form-grid"><label class="field-label">Zentrale Anlagen suchen<input type="search" data-master-search placeholder="Anlage, Betreiber, PLZ, Ort"></label><label class="field-label">Bundesland<select data-master-region><option value="all">Alle Bundesländer</option>${GERMAN_STATES.map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join("")}<option value="unknown">Nicht zugeordnet / Ausland</option></select></label></div><p data-master-count role="status"></p><div data-master-rows class="plant-import-rows"></div><div class="plant-import-pagination"><button data-master-prev type="button" class="button secondary">Zurück</button><span data-master-page></span><button data-master-next type="button" class="button secondary">Weiter</button></div></div></details>`;
  const f=name=>root.querySelector("[data-master-"+name+"]");
  const all=snapshot.rows.sort((a,b)=>a.master.name.localeCompare(b.master.name,"de",{numeric:true})),scope=storage.getItem("vta-workspace-mode-v01")==="demo"?"demo":"production";
  let page=0;
  function render(){
    if(!root.isConnected||!allowed())return;
    const query=f("search").value.trim().toLocaleLowerCase("de"),region=f("region").value;
    const rows=all.filter(p=>(region==="all"||plantRegion(p)===region)&&[p.master.name,p.operator.name,p.address.postalCode,p.address.city].join(" ").toLocaleLowerCase("de").includes(query));
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/50)-1));
    f("count").textContent=rows.length+" von "+all.length+" zentralen Anlagen";
    f("rows").innerHTML=rows.slice(page*50,page*50+50).map(p=>{
      const ref=p.refs.find(r=>r.scope===scope);
      return `<article><details><summary><strong>${esc(p.master.name)}</strong> · ${esc([p.address.postalCode,p.address.city].filter(Boolean).join(" "))}</summary><p>${esc([p.address.street,p.address.postalCode,p.address.city,p.address.state,p.address.country].filter(Boolean).join(" · "))}</p><p>Betreiber: ${esc(p.operator.name||"–")} · Ausbaugröße: ${esc(p.master.capacityPE?p.master.capacityPE+" EW":"–")}</p></details>${ref?`<button data-master-open="${esc(ref.plantId)}" class="button secondary" type="button">Eigene Akte öffnen</button>`:"<small>Nur Stammdaten</small>"}</article>`;
    }).join("")||"<p>Keine passenden zentralen Anlagen.</p>";
    f("rows").querySelectorAll("[data-master-open]").forEach(b=>b.onclick=()=>{if(root.isConnected&&allowed())openRecord(b.dataset.masterOpen);});
    f("page").textContent=rows.length?`${page*50+1}–${Math.min(rows.length,(page+1)*50)} / ${rows.length}`:"0";
    f("prev").disabled=page===0;f("next").disabled=(page+1)*50>=rows.length;
  }
  f("search").oninput=f("region").onchange=()=>{page=0;render();};
  f("prev").onclick=()=>{page--;render();};f("next").onclick=()=>{page++;render();};render();
}
