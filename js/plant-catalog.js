import {compactImportedPlant} from "./plant-import.js";
import {plantRegion} from "./plant-region.js";

export const CATALOG_SCHEMA="plantai-plant-catalog-v1";
export const CATALOG_URL="./assets/data/plant-catalog.json";
const MAX_ROWS=10000,MAX_BYTES=4000000;
const fields={master:["name","type","capacityPE"],address:["street","postalCode","city","country","state","latitude","longitude"],operator:["name"]};
const normalize=v=>String(v??"").trim().normalize("NFKC").toLowerCase().replace(/\s+/g," ");
const types=new Set(["municipal","industrial","mixed","other"]);
const idPattern=/^ka-[0-9a-f]{24}$/;
const fail=message=>{throw Error(message);};
function project(plant){
  return Object.fromEntries(Object.entries(fields).map(([group,keys])=>[group,Object.fromEntries(keys.map(key=>[key,String(plant?.[group]?.[key]??"").trim()]))]));
}
function same(a,b){return JSON.stringify(project(a))===JSON.stringify(project(b));}
function validateFields(entry){
  for(const [group,keys] of Object.entries(fields)){
    const value=entry[group];
    if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>typeof value[k]!=="string"||value[k].length>256||/[\u0000-\u001f]/.test(value[k])))fail("Ungültige Katalogfelder.");
  }
  if(!entry.master.name.trim()||!types.has(entry.master.type)||entry.master.capacityPE&&!/^\d+$/.test(entry.master.capacityPE))fail("Ungültige Anlagenstammdaten.");
  const {latitude:lat,longitude:lng}=entry.address;
  const coordinate=(v,max)=>/^[-+]?\d+(?:\.\d+)?$/.test(v)&&Math.abs(Number(v))<=max;
  if((lat||lng)&&(!coordinate(lat,90)||!coordinate(lng,180)))fail("Ungültige Katalogkoordinaten.");
}
function gps(plant){
  const a=plant.address||{};
  return a.latitude!==""&&a.longitude!==""&&a.latitude!=null&&a.longitude!=null&&Number.isFinite(Number(a.latitude))&&Number.isFinite(Number(a.longitude))?[Number(a.latitude),Number(a.longitude)]:null;
}
function near(a,b){
  const x=gps(a),y=gps(b);
  if(x&&y){
    const r=Math.PI/180;
    const h=Math.sin((x[0]-y[0])*r/2)**2+Math.cos(x[0]*r)*Math.cos(y[0]*r)*Math.sin((x[1]-y[1])*r/2)**2;
    if(12742000*Math.asin(Math.sqrt(Math.min(1,h)))<=100)return true;
  }
  const n=normalize(a.master?.name),m=normalize(b.master?.name);
  if(!n||n!==m)return false;
  const p=normalize(a.address?.postalCode),q=normalize(b.address?.postalCode);
  return !p||!q||p===q||normalize(a.address?.city)===normalize(b.address?.city);
}
export function validateCatalog(data,{allowDraft=false}={}){
  if(!data||typeof data!=="object"||Object.keys(data).sort().join(",")!=="entries,kind,schema,version"||data.schema!==CATALOG_SCHEMA||!Number.isSafeInteger(data.version)||data.version<1||!(data.kind==="synthetic"||allowDraft&&data.kind==="draft")||!Array.isArray(data.entries)||data.entries.length>MAX_ROWS)fail("Katalogformat, Version oder Datenfreigabe ungültig.");
  const seen=new Set(),rows=[];
  for(const e of data.entries){
    if(!e||Object.keys(e).sort().join(",")!=="address,id,master,operator"||!idPattern.test(e.id)||seen.has(e.id))fail("Katalog-ID fehlt oder ist doppelt.");
    validateFields(e);
    if(rows.some(row=>near(row,e)))fail("Mögliche Dublette im zentralen Katalog.");
    seen.add(e.id);rows.push(e);
  }
  if(JSON.stringify(data).length>MAX_BYTES)fail("Katalog zu groß.");
  return data;
}
async function catalogId(plant){
  const p=project(plant),external=normalize(plant.importMeta?.externalId);
  // A nonempty source ID is preferred; otherwise a conservative site identity.
  const identity=external?["source-id",normalize(p.address.country),external]:["site",normalize(p.master.name),normalize(p.address.country),normalize(p.address.postalCode),normalize(p.address.city),normalize(p.address.postalCode||p.address.city?"":p.address.latitude),normalize(p.address.postalCode||p.address.city?"":p.address.longitude)];
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(identity)));
  return "ka-"+Array.from(new Uint8Array(digest).slice(0,12),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function buildCatalog(records,version,{kind="draft"}={}){
  const entries=await Promise.all(records.map(async record=>({id:await catalogId(record),...project(record)})));
  entries.sort((a,b)=>a.id.localeCompare(b.id));
  return validateCatalog({schema:CATALOG_SCHEMA,kind,version,entries},{allowDraft:true});
}
export async function fetchCatalog(fetcher=fetch){
  const response=await fetcher(CATALOG_URL,{cache:"no-cache",credentials:"same-origin",redirect:"error"});
  if(!response.ok)fail("Zentraler Katalog ist momentan nicht verfügbar.");
  const text=await response.text();
  if(text.length>MAX_BYTES)fail("Katalog zu groß.");
  const data=validateCatalog(JSON.parse(text));
  // Store only fully validated synthetic catalog content; never local plant data.
  if(typeof caches!=="undefined"&&typeof location!=="undefined"){
    try{
      const cache=await caches.open("plantai-validated-catalog-v1");
      const url=new URL(CATALOG_URL,location.href);
      const old=await cache.match(url);
      if(old){
        const previous=validateCatalog(await old.json());
        if(previous.version>data.version)return previous;
        if(previous.version===data.version&&JSON.stringify(previous)!==JSON.stringify(data))fail("Katalogversion wurde ohne Versionswechsel geändert.");
      }
      await cache.put(url,new Response(text,{headers:{"Content-Type":"application/json"}}));
    }catch(error){
      if(error.message==="Katalogversion wurde ohne Versionswechsel geändert.")throw error;
      // The packaged service worker catalog remains the offline fallback.
      console.warn("Katalog konnte nicht offline zwischengespeichert werden.");
    }
  }
  return data;
}
export function planCatalog(catalog,plants,{region="all"}={}){
  validateCatalog(catalog);
  const links=new Map();
  for(const p of plants){
    const id=p.catalogMeta?.id;
    if(id)links.set(id,[...(links.get(id)||[]),p]);
  }
  const rows=[];
  for(const e of catalog.entries){
    if(region!=="all"&&plantRegion(e)!==region)continue;
    const matches=links.get(e.id)||[];
    if(matches.length>1){rows.push({entry:e,status:"conflict",reason:"Mehrere lokale Akten mit derselben Katalog-ID"});continue;}
    const p=matches[0];
    if(!p){
      const duplicate=plants.find(p=>near(e,p)||p.id===e.id);
      rows.push({entry:e,status:duplicate?"duplicate":"new",reason:duplicate?"Mögliche vorhandene Anlage: "+(duplicate.master?.name||""):"",localId:duplicate?.id});
      continue;
    }
    const meta=p.catalogMeta;
    const base=meta.base;
    try{validateFields(base);}catch{rows.push({entry:e,status:"conflict",reason:"Lokale Katalogreferenz nicht vollständig",localId:p.id});continue;}
    if(!Number.isSafeInteger(meta.version)||meta.version<1||meta.version>catalog.version){rows.push({entry:e,status:"conflict",reason:"Älterer Katalog oder ungültiger Versionsstand",localId:p.id});continue;}
    if(same(base,e)){rows.push({entry:e,status:"unchanged",localId:p.id});continue;}
    if(meta.version===catalog.version){rows.push({entry:e,status:"conflict",reason:"Kataloginhalt änderte sich ohne neue Version",localId:p.id});continue;}
    const current=project(p),changes=[];
    for(const [group,keys] of Object.entries(fields))for(const key of keys){
      if(base[group][key]!==e[group][key])changes.push({group,key,before:base[group][key],after:e[group][key],local:current[group][key]});
    }
    const conflicting=changes.some(c=>(c.local!==c.before&&c.local!==c.after)||!c.after);
    const duplicate=plants.some(other=>other.id!==p.id&&near(e,other));
    rows.push({entry:e,status:conflicting||duplicate?"conflict":"update",localId:p.id,changes,reason:conflicting?"Lokale Änderung oder leeres Katalogfeld – keine Überschreibung":duplicate?"Mögliche Dublette nach Aktualisierung":""});
  }
  return rows;
}
export function applyCatalogPlan(catalog,plants,rows,now){
  // Re-evaluate the exact approved IDs against the current snapshot before writing.
  const original=planCatalog(catalog,plants);
  const approved=new Map(rows.filter(r=>r.status==="new"||r.status==="update").map(r=>[r.entry.id,r]));
  const actions=original.filter(r=>approved.has(r.entry.id));
  if(actions.length!==approved.size||actions.some(r=>JSON.stringify(r)!==JSON.stringify(approved.get(r.entry.id))))fail("Anlagenbestand hat sich geändert. Bitte nochmals prüfen.");
  const next=plants.slice(),index=new Map(next.map((p,i)=>[p.id,i]));
  for(const row of actions){
    if(!["new","update"].includes(row.status))fail("Katalogänderung nicht sicher übernehmbar.");
    const e=row.entry,meta={id:e.id,version:catalog.version,base:project(e)};
    if(row.status==="new"){
      next.push({...compactImportedPlant({...project(e),contacts:[],importMeta:{storage:"compact",customerStatus:"unclassified"}},e.id,now),catalogMeta:meta});
    }else{
      const i=index.get(row.localId),old=next[i],updated={...old,catalogMeta:meta,updatedAt:now};
      for(const group of Object.keys(fields))updated[group]={...old[group]};
      for(const change of row.changes)updated[change.group][change.key]=change.after;
      next[i]=updated;
    }
  }
  return next;
}
