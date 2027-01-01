const fields={master:["name","type","capacityPE"],address:["street","postalCode","city","country","state","latitude","longitude"],operator:["name"]};
const normalize=v=>String(v??"").trim().normalize("NFKC").toLowerCase().replace(/\s+/g," ");
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const MASTER_SCHEMA="plantai-local-master-v1";
export const MASTER_DB="plantai-local-master-v1";
export function masterProjection(plant){
  return Object.fromEntries(Object.entries(fields).map(([group,keys])=>[group,Object.fromEntries(keys.map(key=>[key,String(plant?.[group]?.[key]??"").trim()]))]));
}
function identity(p){
  const n=normalize(p.master.name),a=p.address;
  const country=normalize(a.country)||"deutschland",postal=normalize(a.postalCode),city=normalize(a.city);
  const c=["de","germany","deu"].includes(country)?"deutschland":country;
  return n&&postal&&city?JSON.stringify([n,c,postal,city]):null;
}
const refKey=r=>JSON.stringify([r.scope,r.plantId]);
const refId=r=>"master:"+encodeURIComponent(r.scope)+":"+encodeURIComponent(r.plantId);
const catalogId=p=>"master:catalog:"+encodeURIComponent(identity(p));
const scopes=new Set(["production","demo"]);
const validFields=p=>Object.keys(fields).every(group=>fields[group].every(key=>typeof p[group]?.[key]==="string"&&p[group][key].length<=256&&!/[\u0000-\u001f]/.test(p[group][key])));
function validateEntry(e){
  if(!e||typeof e.id!=="string"||!e.id.startsWith("master:")||!Array.isArray(e.refs)||(!e.refs.length&&(!identity(e)||e.id!==catalogId(e)))||e.refs.some(r=>!scopes.has(r.scope)||typeof r.plantId!=="string"||!r.plantId)||!validFields(e)||!equal(masterProjection(e),{master:e.master,address:e.address,operator:e.operator}))throw Error("Ungültiger lokaler Anlagenstamm.");
  return e;
}
export function planLocalMaster(existing,workspaces,selected=["production","demo"]){
  const rows=existing.map(e=>structuredClone(validateEntry(e))),seen=new Map(),sites=new Map(),ids=new Set();
  for(const e of rows){
    if(ids.has(e.id))throw Error("Doppelte Stamm-ID.");
    ids.add(e.id);
    for(const ref of e.refs){const k=refKey(ref);if(seen.has(k))throw Error("Doppelte Aktenreferenz.");seen.set(k,e);}
    const key=identity(e);if(key)sites.set(key,[...(sites.get(key)||[]),e]);
  }
  const counts={new:0,linked:0,unchanged:0,conflict:0,invalid:0};
  const problems=[];
  for(const workspace of workspaces){
    if(!scopes.has(workspace.scope)||!selected.includes(workspace.scope))continue;
    for(const p of workspace.plants){
      const master=masterProjection(p),ref={scope:workspace.scope,plantId:p.id};
      if(typeof p.id!=="string"||!p.id||!master.master.name||!validFields(master)){counts.invalid++;continue;}
      const old=seen.get(refKey(ref));
      if(old){if(equal(master,masterProjection(old)))counts.unchanged++;else{counts.conflict++;problems.push({name:master.master.name,scope:workspace.scope,reason:"Stammdaten der vorhandenen Akte wurden geändert."});}continue;}
      const key=identity(master),possible=key?sites.get(key)||[]:[];
      if(possible.length){
        // No guessed matching, no replacement of non-equal site data.
        if(possible.length===1&&equal(master,masterProjection(possible[0]))){const match=possible[0];match.refs.push(ref);seen.set(refKey(ref),match);counts.linked++;}
        else{counts.conflict++;problems.push({name:master.master.name,scope:workspace.scope,reason:"Gleiche Standortidentität mit abweichenden Stammdaten; nicht übernommen."});}
        continue;
      }
      const e={id:refId(ref),...master,refs:[ref]};
      if(ids.has(e.id))throw Error("Stamm-ID bereits vorhanden.");
      ids.add(e.id);rows.push(e);seen.set(refKey(ref),e);if(key)sites.set(key,[e]);counts.new++;
    }
  }
  return {rows,counts,problems};
}

function openMaster(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(MASTER_DB,1);
    request.onupgradeneeded=()=>{request.result.createObjectStore("entries",{keyPath:"id"});request.result.createObjectStore("meta",{keyPath:"id"});};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error("Anlagenstamm ist in einem anderen Fenster geöffnet."));
  });
}
export async function readLocalMaster(){
  const db=await openMaster();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction(["entries","meta"],"readonly"),a=tx.objectStore("entries").getAll(),m=tx.objectStore("meta").get("revision");
    tx.oncomplete=()=>{try{resolve({revision:m.result?.revision||0,rows:a.result.map(validateEntry).sort((a,b)=>a.id.localeCompare(b.id))});}catch(e){reject(e);}};
    tx.onerror=tx.onabort=()=>reject(tx.error||Error("Anlagenstamm konnte nicht gelesen werden."));
  });}finally{db.close();}
}
export async function commitLocalMaster(snapshot,workspaces,selected,{allowed=()=>true}={}){
  // Re-plan from the approved read snapshot. Never remove or replace legacy records.
  const plan=planLocalMaster(snapshot.rows,workspaces,selected);
  return commitPlan(snapshot,plan,allowed);
}

async function commitPlan(snapshot,plan,allowed){
  if(!allowed())throw Error("Arbeitsbereich gewechselt. Speicherung gesperrt.");
  const before=new Map(snapshot.rows.map(e=>[e.id,e]));
  const changed=plan.rows.filter(e=>!equal(e,before.get(e.id)));
  const db=await openMaster();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction(["entries","meta"],"readwrite"),meta=tx.objectStore("meta"),entries=tx.objectStore("entries");
    let conflict=false,scopeChanged=false;
    const r=meta.get("revision");
    r.onsuccess=()=>{
      if(!allowed()){scopeChanged=true;tx.abort();return;}
      if((r.result?.revision||0)!==snapshot.revision){conflict=true;tx.abort();return;}
      if(changed.length){for(const e of changed)entries.put(e);meta.put({id:"revision",revision:snapshot.revision+1});}
    };
    tx.oncomplete=()=>resolve({...plan,revision:snapshot.revision+(changed.length?1:0)});
    tx.onerror=tx.onabort=()=>reject(Error(scopeChanged?"Arbeitsbereich gewechselt. Speicherung gesperrt.":conflict?"Anlagenstamm wurde in einem anderen Fenster geändert. Erneut prüfen.":"Lokaler Anlagenstamm konnte nicht gespeichert werden."));
  });}finally{db.close();}
}

// Direct import from reviewed spreadsheet rows. Never create workspace references
// or copy CRM fields; incomplete identities and conflicts are not guessed.
export function planDirectMaster(existing,plants){
  const rows=existing.map(e=>structuredClone(validateEntry(e))),sites=new Map(),ids=new Set();
  for(const entry of rows){
    if(ids.has(entry.id))throw Error("Doppelte Stamm-ID.");
    ids.add(entry.id);
    const key=identity(entry);
    if(key)sites.set(key,[...(sites.get(key)||[]),entry]);
  }
  const counts={new:0,unchanged:0,conflict:0,invalid:0};
  for(const plant of plants){
    const master=masterProjection(plant),key=identity(master);
    if(!key||!validFields(master)){counts.invalid++;continue;}
    const matches=sites.get(key)||[];
    if(matches.length){
      if(matches.length===1&&equal(master,masterProjection(matches[0])))counts.unchanged++;
      else counts.conflict++;
      continue;
    }
    const id=catalogId(master);
    if(ids.has(id))throw Error("Doppelte Stamm-ID.");
    const entry={id,...master,refs:[]};
    ids.add(id);rows.push(entry);sites.set(key,[entry]);counts.new++;
  }
  return {rows,counts};
}
export async function commitDirectMaster(snapshot,plants,{allowed=()=>true}={}){
  return commitPlan(snapshot,planDirectMaster(snapshot.rows,plants),allowed);
}
