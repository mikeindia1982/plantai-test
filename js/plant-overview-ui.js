import {GERMAN_STATES,validRegionFilter} from "./plant-region.js";
import {overviewPage,overviewRegionCounts,OVERVIEW_PAGE_SIZE,OVERVIEW_TYPES,OVERVIEW_STATUSES} from "./plant-overview.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const option=(v,l,selected)=>`<option value="${esc(v)}" ${v===selected?"selected":""}>${esc(l)}</option>`;
const options=(items,selected)=>items.map(([v,l])=>option(v,l,selected)).join("");
const typeLabels=new Map(OVERVIEW_TYPES),statusLabels=new Map(OVERVIEW_STATUSES);
const number=new Intl.NumberFormat("de-DE");
const date=new Intl.DateTimeFormat("de-DE");
export function mountPlantOverviewPreview(root,{repository,scope,region="all",isCurrent,back,openWriteTest}){
  let rows=[],generation=0;
  const state={region:validRegionFilter(region),type:"all",status:"all",query:"",sortKey:"name",sortDirection:1,page:0};
  root.innerHTML=`<section class="page-header"><div><h1>Anlagenübersicht – Datenbankvorschau</h1><p class="subtitle">Schreibgeschützte Vorschau aus IndexedDB. Keine Änderung der bestehenden Anlagenakten.</p></div><button id="r44OverviewBack" class="button secondary" type="button">Zur Anlagenliste</button></section>
  <section class="plant-import-panel"><button id="r44OverviewRefresh" class="button secondary" type="button">Datenbank lesen</button> ${openWriteTest?'<button id="r44OverviewWriteTest" class="button secondary" type="button">Schreibtest mit fiktiven Anlagen</button>':""}<p id="r44OverviewNotice" role="status">Anlagen werden geladen …</p></section><div id="r44OverviewFilters"></div><div id="r44OverviewResults"></div>`;
  const find=id=>root.querySelector("#"+id),notice=find("r44OverviewNotice"),refresh=find("r44OverviewRefresh"),filters=find("r44OverviewFilters"),results=find("r44OverviewResults");
  const current=()=>root.isConnected&&isCurrent();
  find("r44OverviewBack").onclick=()=>{generation++;back();};
  refresh.onclick=load;
  const writeTest=find("r44OverviewWriteTest");if(writeTest)writeTest.onclick=()=>{if(current()){generation++;openWriteTest();}};
  async function load(){
    const token=++generation;refresh.disabled=true;notice.textContent="Anlagen werden geladen …";filters.replaceChildren();results.replaceChildren();rows=[];
    try{
      if(!current())return;
      const data=await repository.readOverview(scope);
      if(token!==generation||!current())return;
      if(!data){notice.textContent="Kein vorbereiteter Datenbankbestand vorhanden. Es wurde keine Migration gestartet.";return;}
      rows=data.rows;
      notice.textContent=`${number.format(rows.length)} Anlagen · IndexedDB · schreibgeschützt. Kundenstatus aus dem Anlagenbestand; separate CRM-Daten sind noch nicht angebunden.`;
      renderFilters();render();
    }catch(error){if(token===generation&&current())notice.textContent="Datenbankvorschau konnte nicht geladen werden: "+(error.message||"Unbekannter Fehler");}
    finally{if(token===generation&&current())refresh.disabled=false;}
  }
  function renderFilters(){
    const counts=overviewRegionCounts(rows);
    filters.innerHTML=`<section class="plant-import-panel"><div class="form-grid">
    <label class="field-label">Bundesland<select id="r44OverviewRegion">${options([["all",`Alle Bundesländer (${number.format(rows.length)})`],...GERMAN_STATES.map(([v,l])=>[v,`${l} (${number.format(counts.get(v)||0)})`]),["unknown",`Nicht zugeordnet / Ausland (${number.format(counts.get("unknown")||0)})`]],state.region)}</select></label>
    <label class="field-label">Anlagentyp<select id="r44OverviewType">${options(OVERVIEW_TYPES,state.type)}</select></label>
    <label class="field-label">Kundenstatus<select id="r44OverviewStatus">${options(OVERVIEW_STATUSES,state.status)}</select></label>
    <label class="field-label">Sortieren<select id="r44OverviewSort">${options([["name:1","Anlage aufsteigend"],["name:-1","Anlage absteigend"],["operator:1","Betreiber aufsteigend"],["operator:-1","Betreiber absteigend"],["capacity:1","Ausbaugröße aufsteigend"],["capacity:-1","Ausbaugröße absteigend"],["lastVisit:-1","Letzter Besuch zuerst"]],state.sortKey+":"+state.sortDirection)}</select></label>
    <label class="field-label">Anlage, Betreiber, PLZ, Kundennummer<input id="r44OverviewSearch" type="search" value="${esc(state.query)}" placeholder="Suchen …"></label></div><button id="r44OverviewReset" type="button" class="button secondary">Filter zurücksetzen</button></section>`;
    for(const [id,key] of [["r44OverviewRegion","region"],["r44OverviewType","type"],["r44OverviewStatus","status"]])find(id).onchange=e=>{state[key]=e.target.value;state.page=0;render();};
    find("r44OverviewSort").onchange=e=>{const [key,direction]=e.target.value.split(":");state.sortKey=key;state.sortDirection=Number(direction);state.page=0;render();};
    find("r44OverviewSearch").oninput=e=>{state.query=e.target.value;state.page=0;render();};
    find("r44OverviewReset").onclick=()=>{Object.assign(state,{region:"all",type:"all",status:"all",query:"",sortKey:"name",sortDirection:1,page:0});renderFilters();render();};
  }
  function render(){
    if(!current())return;
    const {items,total,page,pageCount}=overviewPage(rows,state);state.page=page;
    results.innerHTML=`<section class="plant-import-panel"><p id="r44OverviewCount" role="status">${number.format(total)} von ${number.format(rows.length)} Anlagen</p>
    <div class="plant-table-wrap"><table class="plant-table"><thead><tr><th scope="col">Anlage</th><th scope="col">Betreiber</th><th scope="col">Ausbaugröße (EW)</th><th scope="col">Letzter Besuch</th><th scope="col">Kundenstatus</th></tr></thead><tbody>${items.map(row=>`<tr data-r44-plant-row><td data-label="Anlage"><div class="plant-name"><strong>${esc(row.name)}</strong><small>${esc([row.locality,row.state,typeLabels.get(row.plantType)].filter(Boolean).join(" · "))}</small></div></td><td data-label="Betreiber">${esc(row.operator||"–")}</td><td data-label="Ausbaugröße">${row.capacity===null?"–":number.format(row.capacity)}</td><td data-label="Letzter Besuch">${row.lastVisit?esc(date.format(new Date(row.lastVisit))):"–"}</td><td data-label="Kundenstatus">${esc(statusLabels.get(row.customerStatus))}</td></tr>`).join("")}</tbody></table></div>
    ${items.length?"":"<p>Keine Anlagen in dieser Auswahl.</p>"}<div class="plant-import-pagination"><button id="r44OverviewPrev" type="button" class="button secondary" ${page===0?"disabled":""}>Zurück</button><span>${total?page*OVERVIEW_PAGE_SIZE+1:0}–${Math.min((page+1)*OVERVIEW_PAGE_SIZE,total)} / ${number.format(total)}</span><button id="r44OverviewNext" type="button" class="button secondary" ${page+1>=pageCount?"disabled":""}>Weiter</button></div></section>`;
    find("r44OverviewPrev").onclick=()=>{state.page--;render();};
    find("r44OverviewNext").onclick=()=>{state.page++;render();};
  }
  load();
}
