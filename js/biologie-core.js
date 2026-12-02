const present=value=>value!==null&&value!==undefined&&value!=='';
const valid=(value,min=0,max=Infinity)=>Number.isFinite(value)&&value>=min&&value<=max;
const positive=value=>valid(value,Number.MIN_VALUE);

export const UREA_N_FRACTION=28.014/60.056;
export const PHOSPHORIC_ACID_P_FRACTION=30.973762/97.994;

export function dailyLoad(flow,concentration){
  return valid(flow)&&valid(concentration)?flow*concentration/1000:null;
}

export function evaluateBiology(input={}){
  const errors=[],warnings=[];
  const value=(key,label,{required=false,min=0,max=Infinity}={})=>{
    const raw=input[key];
    if(!present(raw)){
      if(required)errors.push(`${label}: Wert erforderlich.`);
      return null;
    }
    if(!valid(raw,min,max)){
      errors.push(`${label}: Bitte einen gültigen Wert eingeben.`);
      return null;
    }
    return raw;
  };
  const flow=value('flow','Volumenstrom',{required:true,min:Number.MIN_VALUE});
  const volume=value('basinVolume','Belebungsbeckenvolumen',{required:true,min:Number.MIN_VALUE});
  const bod=value('bod','BSB₅ im Biologiezulauf');
  const cod=value('cod','CSB im Biologiezulauf');
  const biodegradableCod=value('biodegradableCod','Biologisch abbaubarer CSB');
  const mlss=value('mlss','Trockensubstanzkonzentration im Belebungsbecken');
  const sv30=value('sv30','Schlammvolumen nach 30 Minuten');
  const wasteFlow=value('wasteFlow','Überschussschlammmenge');
  const wasteTs=value('wasteTs','Trockensubstanzkonzentration im Überschussschlamm');
  const effluentSolids=value('effluentSolids','Abfiltrierbare Stoffe im Ablauf');
  const nitrogen=value('nitrogen','Verfügbarer Stickstoff');
  const phosphorus=value('phosphorus','Verfügbarer Phosphor');
  const targetCod=present(input.targetCod)?value('targetCod','Bezugswert CSB',{min:Number.MIN_VALUE}):100;
  const targetN=present(input.targetN)?value('targetN','Richtwert Stickstoff'):10;
  const targetP=present(input.targetP)?value('targetP','Richtwert Phosphor'):1;

  const bodLoad=flow!==null&&bod!==null?dailyLoad(flow,bod):null;
  const codLoad=flow!==null&&cod!==null?dailyLoad(flow,cod):null;
  const biodegradableCodLoad=flow!==null&&biodegradableCod!==null?dailyLoad(flow,biodegradableCod):null;
  const nutrientCodLoad=biodegradableCodLoad??codLoad;
  if(codLoad!==null&&biodegradableCodLoad===null)warnings.push('Für die Nährstoffbilanz wird mangels biologisch abbaubarem CSB der Gesamt-CSB verwendet. Die Bioverfügbarkeit ist zu prüfen.');
  const nitrogenLoad=flow!==null&&nitrogen!==null?dailyLoad(flow,nitrogen):null;
  const phosphorusLoad=flow!==null&&phosphorus!==null?dailyLoad(flow,phosphorus):null;
  const inventory=volume!==null&&mlss!==null?volume*mlss:null;
  const wasteSolids=wasteFlow!==null&&wasteTs!==null?wasteFlow*wasteTs:null;
  const effluentSolidsLoad=flow!==null&&effluentSolids!==null?dailyLoad(flow,effluentSolids):null;
  const solidsWithdrawal=wasteSolids!==null?wasteSolids+(effluentSolidsLoad??0):null;
  const requiredN=nutrientCodLoad!==null&&targetCod!==null&&targetN!==null?nutrientCodLoad*targetN/targetCod:null;
  const requiredP=nutrientCodLoad!==null&&targetCod!==null&&targetP!==null?nutrientCodLoad*targetP/targetCod:null;
  const nDeficit=requiredN!==null&&nitrogenLoad!==null?Math.max(requiredN-nitrogenLoad,0):null;
  const pDeficit=requiredP!==null&&phosphorusLoad!==null?Math.max(requiredP-phosphorusLoad,0):null;
  const nSurplus=requiredN!==null&&nitrogenLoad!==null?Math.max(nitrogenLoad-requiredN,0):null;
  const pSurplus=requiredP!==null&&phosphorusLoad!==null?Math.max(phosphorusLoad-requiredP,0):null;

  const product=(deficit,keyPrefix,pureFraction)=>{
    const concentration=value(`${keyPrefix}Percent`,`${keyPrefix==='urea'?'Harnstoff':'Phosphorsäure'}-Konzentration`,{min:Number.MIN_VALUE,max:100});
    const density=value(`${keyPrefix}Density`,`${keyPrefix==='urea'?'Harnstoff':'Phosphorsäure'}-Dichte`,{min:Number.MIN_VALUE});
    const hours=value(`${keyPrefix}Hours`,`${keyPrefix==='urea'?'Harnstoff':'Phosphorsäure'}-Dosierdauer`,{min:Number.MIN_VALUE,max:24});
    const price=value(`${keyPrefix}Price`,`${keyPrefix==='urea'?'Harnstoff':'Phosphorsäure'}-Preis`);
    const kg=deficit===0?0:deficit!==null&&concentration!==null?deficit/(pureFraction*concentration/100):null;
    return {kg,liters:kg!==null&&density!==null?kg/density:null,litersHour:kg!==null&&density!==null&&hours!==null?kg/density/hours:null,costDay:kg!==null&&price!==null?kg*price:null};
  };
  const urea=product(nDeficit,'urea',UREA_N_FRACTION);
  const phosphoricAcid=product(pDeficit,'acid',PHOSPHORIC_ACID_P_FRACTION);

  const nh4Oxidized=value('nh4Oxidized','Oxidiertes NH₄-N');
  const no3Denitrified=value('no3Denitrified','Denitrifiziertes NO₃-N');
  const acidCapacity=value('acidCapacity','Säurekapazität');
  const precipitantAcid=value('precipitantAcid','Säurekapazitätsverbrauch Fällmittel');
  const alkalineAddition=value('alkalineAddition','Alkalische Zugabe');
  const organicOxygen=value('organicOxygen','Organischer Sauerstoffbedarf');
  const initialAcidKmol=flow!==null&&acidCapacity!==null?flow*acidCapacity/1000:null;
  const nitrificationAcid=nh4Oxidized!==null?.143*nh4Oxidized:null;
  const denitrificationRecovery=no3Denitrified!==null?.0714*no3Denitrified:null;
  const remainingAcidKmol=initialAcidKmol!==null?initialAcidKmol-(nitrificationAcid??0)+(denitrificationRecovery??0)-(precipitantAcid??0)+(alkalineAddition??0):null;
  const nitrificationOxygen=nh4Oxidized!==null?4.57*nh4Oxidized:null;
  const denitrificationCredit=no3Denitrified!==null?2.86*no3Denitrified:null;
  const netOxygen=nitrificationOxygen!==null||denitrificationCredit!==null||organicOxygen!==null?(nitrificationOxygen??0)+(organicOxygen??0)-(denitrificationCredit??0):null;

  const result={errors,warnings,flow,volume,bodLoad,codLoad,biodegradableCodLoad,nutrientCodLoad,nitrogenLoad,phosphorusLoad,
    retentionHours:flow!==null&&volume!==null?volume/flow*24:null,volumetricLoading:bodLoad!==null&&volume!==null?bodLoad/volume:null,
    inventory,sludgeLoading:bodLoad!==null&&inventory!==null&&inventory>0?bodLoad/inventory:null,
    wasteSolids,effluentSolidsLoad,solidsWithdrawal,sludgeAge:inventory!==null&&positive(solidsWithdrawal)?inventory/solidsWithdrawal:null,
    svi:sv30!==null&&positive(mlss)?sv30/mlss:null,targetRatio:{cod:targetCod,n:targetN,p:targetP},
    actualRatio:{cod:nutrientCodLoad!==null?100:null,n:nutrientCodLoad>0&&nitrogenLoad!==null?nitrogenLoad/nutrientCodLoad*100:null,p:nutrientCodLoad>0&&phosphorusLoad!==null?phosphorusLoad/nutrientCodLoad*100:null},
    requiredN,requiredP,nDeficit,pDeficit,nSurplus,pSurplus,urea,phosphoricAcid,
    acidBalance:{initialKmol:initialAcidKmol,nitrificationKmol:nitrificationAcid,denitrificationKmol:denitrificationRecovery,remainingKmol:remainingAcidKmol,remainingMmolL:remainingAcidKmol!==null&&flow!==null?remainingAcidKmol*1000/flow:null},
    oxygenBalance:{nitrification:nitrificationOxygen,denitrificationCredit,organic:organicOxygen,net:netOxygen}
  };
  const clean=object=>{for(const [key,val] of Object.entries(object)){if(val&&typeof val==='object'&&!Array.isArray(val))clean(val);else if(typeof val==='number'&&!Number.isFinite(val))object[key]=null;}};
  clean(result);
  return result;
}
