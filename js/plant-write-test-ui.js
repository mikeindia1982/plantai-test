import {STORAGE_TEST_SCOPE} from "./repositories/plant-repository.js";
import {openPlantMasterEditor,commitPlantMasterEditor} from "./services/plant-write-session.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const types=[["municipal","Kommunal"],["industrial","Industriell"],["mixed","Mischanlage"],["other","Sonstige"]];
export function mountPlantWriteTest(root,{repository,isCurrent,back}){
  let session=null,token=0,dirty=false,busy=false;
  root.innerHTML=`<section class="page-header"><div><h1>IndexedDB-Schreibtest</h1><p class="subtitle">Separater Testbereich mit fiktiven Anlagen. Persönliche und Demo-Anlagen bleiben unverändert.</p></div><button id="r44WriteBack" class="button secondary" type="button">Zur Datenbankvorschau</button></section>
  <section class="plant-import-panel"><label class="field-label">Fiktive Testanlage<select id="r44WriteSelect" disabled></select></label><p id="r44WriteNotice" role="status">Testbereich wird vorbereitet …</p></section><div id="r44WriteEditor"></div>`;
  const find=id=>root.querySelector("#"+id),select=find("r44WriteSelect"),notice=find("r44WriteNotice"),editor=find("r44WriteEditor");
  const current=()=>root.isConnected&&isCurrent();
  const discard=()=>!dirty||confirm("Ungespeicherte Test-Eingaben verwerfen?");
  find("r44WriteBack").onclick=()=>{if(busy||!discard())return;token++;back();};
  select.onchange=()=>{if(busy||!discard()){if(session)select.value=session.plantId;return;}load(select.value);};
  async function initialize(){
    try{
      if(!current())return;
      await repository.initializeWriteTest();
      const overview=await repository.readOverview(STORAGE_TEST_SCOPE);
      if(!current())return;
      if(!overview?.rows.length)throw Error("Keine fiktiven Anlagen vorhanden.");
      select.innerHTML=overview.rows.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join("");
      await load(select.value);
    }catch(error){if(current())notice.textContent=error.message||"Schreibtest konnte nicht geöffnet werden.";}
  }
  async function load(id){
    const generation=++token;dirty=false;session=null;busy=true;select.disabled=true;editor.replaceChildren();notice.textContent="Anlagenakte wird gelesen …";
    try{
      const data=await openPlantMasterEditor({repository,scope:STORAGE_TEST_SCOPE,plantId:id});
      if(generation!==token||!current())return;
      session=data;notice.textContent="Aktuelle Revision: "+session.revision;render();
    }catch(error){if(generation===token&&current())notice.textContent=error.message||"Anlagenakte nicht lesbar.";}
    finally{if(generation===token&&current()){busy=false;select.disabled=false;}}
  }
  function render(){
    const f=session.fields;
    editor.innerHTML=`<form id="r44WriteForm" class="record-form"><section class="plant-import-panel"><h2>Stammdaten bearbeiten</h2><div class="form-grid">
    <label class="field-label">Anlagenname<input name="name" required maxlength="240" value="${esc(f.name)}"></label>
    <label class="field-label">Anlagentyp<select name="type">${types.map(([v,l])=>`<option value="${v}" ${v===f.type?"selected":""}>${l}</option>`).join("")}</select></label>
    <label class="field-label">Ausbaugröße (EW)<input name="capacityPE" inputmode="numeric" maxlength="12" value="${esc(f.capacityPE)}"></label>
    <label class="field-label">Betreiber<input name="operatorName" maxlength="240" value="${esc(f.operatorName)}"></label></div>
    <div class="section-actions"><button class="button primary" id="r44WriteSave" type="submit">Anlage speichern</button><button class="button secondary" id="r44WriteReload" type="button">Aktuellen Stand laden</button></div><p id="r44WriteResult" role="status"></p></section></form>`;
    const form=find("r44WriteForm");
    form.oninput=()=>{dirty=true;};
    form.onchange=()=>{dirty=true;};
    find("r44WriteReload").onclick=()=>{if(!busy&&discard())load(session.plantId);};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy||!session||!current())return;
      const fields=Object.fromEntries(new FormData(form)),generation=token;
      const save=find("r44WriteSave"),result=find("r44WriteResult"),reload=find("r44WriteReload");
      busy=true;select.disabled=true;save.disabled=true;reload.disabled=true;
      for(const field of form.querySelectorAll("input,select"))field.disabled=true;
      result.textContent="Anlagenakte wird gespeichert …";
      try{
        const committed=await commitPlantMasterEditor({repository,session,fields});
        if(generation!==token||!current())return;
        session=committed.session;dirty=false;
        notice.textContent="Aktuelle Revision: "+session.revision;
        const option=[...select.options].find(o=>o.value===session.plantId);
        if(option)option.textContent=session.fields.name;
        render();find("r44WriteResult").textContent=committed.changed?"Genau eine Anlagenakte gespeichert.":"Keine Änderung – kein Schreibzugriff.";
      }catch(error){
        if(generation===token&&current())result.textContent=error.message||"Speicherung fehlgeschlagen. Eingaben bleiben erhalten.";
      }finally{
        if(generation===token&&current()){
          busy=false;select.disabled=false;
          if(save.isConnected){save.disabled=false;reload.disabled=false;for(const field of form.querySelectorAll("input,select"))field.disabled=false;}
        }
      }
    };
  }
  initialize();
}
