import {PlantRepositoryError} from "../repositories/plant-repository.js";
const fail=(code,message)=>{throw new PlantRepositoryError(code,message);};
// Compare hydrated UI representations against their own baseline, not against
// raw compact rows. Otherwise normalization would rewrite every imported plant.
export function createPlantRuntime({repository,scope,rows,viewRecords}){
  let revisions=new Map(rows.map(row=>[row.plantId,row.revision]));
  let baseline=new Map(viewRecords.map(p=>[p.id,JSON.stringify(p)]));
  if(revisions.size!==rows.length||baseline.size!==viewRecords.length||revisions.size!==baseline.size||[...baseline.keys()].some(id=>!revisions.has(id)))fail("record","Anlagenbestand stimmt nicht überein.");
  let writing=false;
  return {
    get busy(){return writing;},
    async commit(records,{allowDelete=false}={}){
      if(writing)fail("busy","Eine Speicherung läuft bereits.");
      const next=new Map(),changes=[];
      for(const p of records){
        if(!p||typeof p.id!=="string"||next.has(p.id))fail("record","Ungültige oder doppelte Anlagen-ID.");
        const payload=JSON.stringify(p);next.set(p.id,payload);
        if(baseline.get(p.id)!==payload)changes.push({plant:JSON.parse(payload),expectedRevision:revisions.get(p.id)??null});
      }
      for(const id of baseline.keys())if(!next.has(id)){
        if(!allowDelete)fail("delete","Unerwartet fehlende Anlage. Speicherung abgebrochen.");
        changes.push({plantId:id,delete:true,expectedRevision:revisions.get(id)});
      }
      if(!changes.length)return {changed:0};
      writing=true;
      try{
        const results=await repository.saveChanges(scope,changes);
        for(const result of results){
          if(result.deleted)revisions.delete(result.row.plantId);
          else revisions.set(result.row.plantId,result.row.revision);
        }
        baseline=next;
        return {changed:results.filter(x=>x.changed).length};
      }finally{writing=false;}
    }
  };
}
