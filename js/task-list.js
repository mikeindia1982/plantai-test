export function taskBucket(action,today){
  if(action.status==="done")return "done";
  const due=String(action.dueDate||"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due))return "undated";
  if(due<today)return "overdue";
  return due===today?"today":"upcoming";
}

export function taskEntries(plants,today){
  const rank={overdue:0,today:1,upcoming:2,undated:3,done:4};
  return plants.flatMap(plant=>(plant.actions||[]).map(action=>({plant,action,bucket:taskBucket(action,today)})))
    .sort((a,b)=>rank[a.bucket]-rank[b.bucket]
      || (a.bucket==="done"?String(b.action.completedAt||"").localeCompare(String(a.action.completedAt||"")):0)
      || (b.action.priority==="high")-(a.action.priority==="high")
      || String(a.action.dueDate||"").localeCompare(String(b.action.dueDate||""))
      || String(a.action.title||"").localeCompare(String(b.action.title||""),"de"));
}

export function filterTaskEntries(entries,filter,query=""){
  const term=query.trim().toLocaleLowerCase("de");
  return entries.filter(({plant,action,bucket})=>{
    if(filter==="open"?bucket==="done":bucket!==filter)return false;
    return !term||[action.title,plant.master?.name,action.contactName,action.component]
      .some(value=>String(value||"").toLocaleLowerCase("de").includes(term));
  });
}
