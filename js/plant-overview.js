import {plantListType,plantSearchText,plantSearchTerms,matchesPlantListFilter} from "./plant-list.js";
import {plantRegion,validRegionFilter} from "./plant-region.js";

const object=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const value=v=>typeof v==="string"||typeof v==="number"?String(v):"";
const clean=(o,fields)=>Object.fromEntries(fields.map(key=>[key,value(o[key])]));
export const OVERVIEW_PAGE_SIZE=50;
export const OVERVIEW_TYPES=[["all","Alle Anlagentypen"],["municipal","Kommunal"],["industrial","Industriell"],["mixed","Mischanlagen"],["other","Sonstige / offen"]];
export const OVERVIEW_STATUSES=[["all","Alle Status"],["existing","Bestandskunde"],["target","Zielkunde"],["unclassified","Nicht klassifiziert"]];

export function plantOverviewRow(row,now=Date.now()){
  const p=object(row.plant),master=clean(object(p.master),["name","type","capacityPE","internalNumber","industry"]),
    operator=clean(object(p.operator),["name","customerNumber"]),
    address=clean(object(p.address),["street","city","postalCode","state","country"]),
    importMeta=clean(object(p.importMeta),["customerName","representative","customerStatus"]);
  let visit="";
  for(const entry of Array.isArray(p.visits)?p.visits:[]){
    const start=value(entry?.start),date=Date.parse(start);
    if(start&&entry?.status!=="cancelled"&&Number.isFinite(date)&&date<=now&&(!visit||date>Date.parse(visit)))visit=start;
  }
  const capacity=master.capacityPE.trim();
  const status=["existing","target"].includes(importMeta.customerStatus)?importMeta.customerStatus:"unclassified";
  return {id:row.plantId,ordinal:row.ordinal,name:master.name||"Unbenannte Anlage",operator:operator.name,
    locality:[address.postalCode,address.city].filter(Boolean).join(" "),state:address.state,
    plantRegion:plantRegion({address}),plantType:plantListType(master.type),customerStatus:status,
    capacity:capacity&&/^\d+(?:\.\d+)?$/.test(capacity)&&Number.isFinite(Number(capacity))?Number(capacity):null,
    lastVisit:visit,search:plantSearchText({master,operator,address,importMeta})};
}
const collator=new Intl.Collator("de",{numeric:true,sensitivity:"base"});
const sortFields=new Set(["name","operator","capacity","lastVisit"]);
export function overviewPage(rows,{region="all",type="all",status="all",query="",sortKey="name",sortDirection=1,page=0}={}){
  region=validRegionFilter(region);
  if(!OVERVIEW_TYPES.some(([v])=>v===type))type="all";
  if(!OVERVIEW_STATUSES.some(([v])=>v===status))status="all";
  if(!sortFields.has(sortKey))sortKey="name";
  const terms=plantSearchTerms(value(query));
  const result=rows.filter(row=>matchesPlantListFilter(row,{region,type,status,terms}));
  result.sort((a,b)=>{
    const x=a[sortKey],y=b[sortKey],missing=v=>v===null||v==="";
    if(missing(x)||missing(y))return missing(x)===missing(y)?a.ordinal-b.ordinal:missing(x)?1:-1;
    const comparison=sortKey==="capacity"?x-y:sortKey==="lastVisit"?Date.parse(x)-Date.parse(y):collator.compare(x,y);
    return comparison*(sortDirection===-1?-1:1)||a.ordinal-b.ordinal;
  });
  const pageCount=Math.max(1,Math.ceil(result.length/OVERVIEW_PAGE_SIZE));
  page=Math.max(0,Math.min(Number.isSafeInteger(page)?page:0,pageCount-1));
  return {items:result.slice(page*OVERVIEW_PAGE_SIZE,(page+1)*OVERVIEW_PAGE_SIZE),total:result.length,page,pageCount};
}
export function overviewRegionCounts(rows){
  const counts=new Map();
  for(const row of rows)counts.set(row.plantRegion,(counts.get(row.plantRegion)||0)+1);
  return counts;
}
