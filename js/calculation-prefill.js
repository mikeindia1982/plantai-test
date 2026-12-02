const hasValue=value=>String(value??'').trim()!=='';
const numberValue=value=>{
  if(!hasValue(value))return null;
  const parsed=Number(String(value).trim().replace(',','.'));
  return Number.isFinite(parsed)?parsed:null;
};

const mappings={
  load:[['q','flow','Volumenstrom']],
  concentration:[['q','flow','Volumenstrom']],
  loading:[['v','basinVolume','Belebungsvolumen'],['ts','mlss','TS Belebung']],
  hrt:[['v','basinVolume','Belebungsvolumen'],['q','flow','Volumenstrom']],
  precipitation:[['q','flow','Volumenstrom'],['pCurrent','pOut','Pges Ablauf'],['pTarget','pTarget','betriebliches P-Ziel'],['price','precipitantPrice','Fällmittelpreis',value=>value/1000,'€/t → €/kg']],
  dose:[['q','flow','Volumenstrom',value=>value/24,'m³/d → m³/h']],
  'dw-throughput':[['flow','sludgeFlow','Schlammstrom'],['ts','sludgeTs','TS Zulauf Entwässerung'],['days','operatingDays','Betriebstage']],
  'dw-cake':[['retention','retention','Feststoffabscheidegrad'],['cakeTs','cakeTs','Trockenrückstand des entwässerten Schlamms'],['days','operatingDays','Betriebstage']],
  'dw-retention':[['feedFlow','sludgeFlow','Schlammstrom'],['feedTs','sludgeTs','TS Zulauf Entwässerung']],
  'dw-polymer':[['dose','polymer','Polymerverbrauch'],['days','operatingDays','Betriebstage']],
  'dw-disposal':[['days','operatingDays','Betriebstage'],['disposalPrice','disposalPrice','Entsorgungspreis']],
  'dw-compare':[['retention','retention','Feststoffabscheidegrad'],['disposal','disposalPrice','Entsorgungspreis'],['cakeBefore','cakeTs','Trockenrückstand des entwässerten Schlamms'],['doseBefore','polymer','Flockungsmittelverbrauch']]
};

export function prefillValuesForCalculator(calculatorId,plant){
  const parameters=plant?.parameters||{};
  return (mappings[calculatorId]||[]).flatMap(([fieldId,key,label,transform,note])=>{
    const raw=numberValue(parameters[key]);
    if(raw===null)return [];
    const value=transform?transform(raw):raw;
    return Number.isFinite(value)?[{fieldId,value,sourceKey:key,sourceLabel:label,note:note||''}]:[];
  });
}
