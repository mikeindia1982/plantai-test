import {fetchCatalog,planCatalog} from "./plant-catalog.js";
import {GERMAN_STATES,validRegionFilter} from "./plant-region.js";
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const labels={new:"Neu",update:"Aktualisierung",unchanged:"Unverändert",duplicate:"Mögliche Dublette",conflict:"Konflikt"};
export function mountPlantCatalog(root,{getPlants,commit,back,region="all",isDemo}){
  let catalog=null,rows=[],page=0,filter="all",scope=validRegionFilter(region),generation=0;
  root.innerHTML=`<section class="page-header"><div><h1>Zentraler Anlagenkatalog</h1><p class="subtitle">Gemeinsame Stammdaten. Persönliche Anlagenakten bleiben lokal.</p></div><button id="leavePlantCatalog" class="button secondary" type="button">Zur Anlagenliste</button></section>
  <section class="plant-import-panel"><button id="refreshPlantCatalog" class="button secondary" type="button">Katalog laden</button><p id="plantCatalogNotice" role="status">Katalog wird geladen …</p></section><div id="plantCatalogPreview"></div>`;
  const find=id=>root.querySelector("#"+id);
  const notice=find("plantCatalogNotice"),preview=find("plantCatalogPreview"),refresh=find("refreshPlantCatalog");
  find("leavePlantCatalog").onclick=()=>{generation++;back();};
  refresh.onclick=load;
  async function load(){
    const token=++generation;refresh.disabled=true;notice.textContent="Katalog wird geladen …";preview.replaceChildren();catalog=null;
    try{
      const data=await fetchCatalog();
      if(token!==generation||!notice.isConnected)return;
      catalog=data;notice.textContent=`Version ${catalog.version} · ${catalog.entries.length} fiktive Testanlagen · offline verfügbar, sobald die PWA den Katalog zwischengespeichert hat.`;
      render();
    }catch(error){if(token===generation&&notice.isConnected)notice.textContent=error.message||"Katalog konnte nicht geladen werden.";}
    finally{if(token===generation)refresh.disabled=false;}
  }
  function options(items,value){return items.map(([v,l])=>`<option value="${esc(v)}" ${v===value?"selected":""}>${esc(l)}</option>`).join("");}
  function render(){
    rows=planCatalog(catalog,getPlants(),{region:scope});
    const counts=Object.fromEntries(Object.keys(labels).map(s=>[s,rows.filter(r=>r.status===s).length]));
    const relevant=filter==="all"?rows:rows.filter(r=>r.status===filter);
    const ready=counts.new+counts.update;
    page=Math.max(0,Math.min(page,Math.ceil(relevant.length/25)-1));
    const demo=isDemo();
    preview.innerHTML=`<section class="plant-import-panel"><h2>Abgleich mit deinen Anlagenakten</h2><p>${demo?"Nur die ausgewählten geprüften Stammdaten werden übernommen.":"Fiktive Katalogdaten können ausschließlich im Demo-Modus übernommen werden."} Konflikte und mögliche Dubletten bleiben unverändert.</p><div class="form-grid"><label class="field-label">Bundesland<select id="catalogRegion">${options([["all","Alle Bundesländer"],...GERMAN_STATES,["unknown","Nicht zugeordnet / Ausland"]],scope)}</select></label><label class="field-label">Status<select id="catalogStatus">${options([["all","Alle"],...Object.entries(labels)],filter)}</select></label></div>
    <div class="plant-import-counts">${Object.entries(counts).map(([s,n])=>`<div><strong>${n}</strong><small>${labels[s]}</small></div>`).join("")}</div>
    <div class="plant-import-rows">${relevant.slice(page*25,page*25+25).map(r=>`<article><strong>${esc(r.entry.master.name)}</strong><small>${esc(labels[r.status])} · ${esc(r.entry.address.state||"Nicht zugeordnet")}</small><span>${esc([r.entry.address.postalCode,r.entry.address.city,r.entry.operator.name].filter(Boolean).join(" · "))}</span>${r.reason?`<p>${esc(r.reason)}</p>`:""}${(r.changes||[]).map(c=>`<p>${esc(c.key)}: ${esc(c.before||"–")} → ${esc(c.after||"–")}${c.local!==c.before?` (lokal: ${esc(c.local||"–")})`:""}</p>`).join("")}</article>`).join("")||"<p>Keine Anlagen in dieser Auswahl.</p>"}</div>
    <div class="plant-import-pagination"><button id="catalogPrev" class="button secondary" ${page===0?"disabled":""}>Zurück</button><span>${relevant.length?page*25+1:0}–${Math.min((page+1)*25,relevant.length)} / ${relevant.length}</span><button id="catalogNext" class="button secondary" ${(page+1)*25>=relevant.length?"disabled":""}>Weiter</button></div>
    <label class="plant-import-check"><input id="confirmCatalog" type="checkbox" ${demo?"":"disabled"}> Ich habe die neuen und aktualisierbaren Anlagen dieses Bundesland-Filters geprüft.</label><button id="commitCatalog" class="button primary" disabled>${ready} Anlagen übernehmen</button><p id="catalogResult" role="status"></p></section>`;
    find("catalogRegion").onchange=e=>{scope=validRegionFilter(e.target.value);page=0;render();};
    find("catalogStatus").onchange=e=>{filter=e.target.value;page=0;render();};
    find("catalogPrev").onclick=()=>{page--;render();};
    find("catalogNext").onclick=()=>{page++;render();};
    find("confirmCatalog").onchange=e=>{find("commitCatalog").disabled=!e.target.checked||!ready||!demo;};
    find("commitCatalog").onclick=async ()=>{
      const button=find("commitCatalog");button.disabled=true;
      try{if(!isDemo())throw Error("Nur im Demo-Modus verfügbar.");await commit(catalog,rows);render();find("catalogResult").textContent=`${ready} Anlagen sicher übernommen.`;}
      catch(error){find("catalogResult").textContent=error.message;button.disabled=false;}
    };
  }
  load();
}
