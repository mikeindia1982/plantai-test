const typeLabels={
  municipal:"Kommunal",
  industrial:"Industriell",
  mixed:"Mischanlagen Kommunal mit Industrieanteil",
  other:"Sonstige offen"
};

export function plantListType(type){
  return Object.hasOwn(typeLabels,type)?type:"other";
}

export function plantSearchText({master={},operator={},address={},importMeta={}}){
  return [
    master.name,master.internalNumber,master.industry,
    operator.name,operator.customerNumber,importMeta.customerName,importMeta.representative,
    address.street,address.city,address.postalCode,address.state,
    typeLabels[plantListType(master.type)]
  ].filter(Boolean).join(" ").toLowerCase();
}

export function plantSearchTerms(query){
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function matchesPlantListFilter(row,{status,type,terms,region="all"}){
  if(status!=="all"&&row.customerStatus!==status)return false;
  if(region!=="all"&&row.plantRegion!==region)return false;
  if(row.plantType===undefined)return true;
  return (type==="all"||row.plantType===type)
    &&terms.every(term=>(row.search||"").includes(term));
}
