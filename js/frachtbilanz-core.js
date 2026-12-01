import {dailyLoad,concentrationForLoad,flowForLoad,doseVolume,costForMass,volumeForMass,volumePerHour,specificDose,tankDays,number} from './utils.js';
import {PRECIPITANTS,PRECIPITATION_ATOMIC_MASSES as ATOMIC,precipitationMetalDemand,precipitationSaltDetails} from './chemistry.js';

export const SUBSTANCES=[
  ['CSB','CSB'],['BSB₅','BSB₅'],['TOC','C'],['Gesamtstickstoff','N'],
  ['NH₄-N','N'],['NO₃-N','N'],['NO₂-N','N'],['Kjeldahl-Stickstoff','N'],
  ['Gesamtphosphor','P'],['PO₄-P','P'],['Abfiltrierbare Stoffe','abfiltrierbare Stoffe'],
  ['Chlorid','Cl⁻'],['Sulfat','SO₄²⁻'],['Sulfid','S²⁻'],['Eisen','Fe'],
  ['Aluminium','Al'],['Fette und Öle','Fette und Öle'],['Benutzerdefiniert','']
];

const ferrousSulfate={formula:'FeSO₄',metal:'Fe',molarMass:151.906,metalAtoms:1,chlorideAtoms:0,sulfateGroups:1,sodiumAtoms:0,
  note:'Wasserfreies FeSO₄; Hydratstufe und Produktdatenblatt prüfen.'};

export const CHEMISTRIES={
  'Eisen(III)-chlorid':{metal:'Fe',saltMass:PRECIPITANTS['Eisen(III)-chlorid'].molarMass},
  'Eisen(II)-chlorid':{metal:'Fe',saltMass:PRECIPITANTS['Eisen(II)-chlorid'].molarMass},
  'Eisen(III)-sulfat':{metal:'Fe',saltMass:PRECIPITANTS['Eisen(III)-sulfat'].molarMass,atoms:2},
  'Eisen(III)-chloridsulfat':{metal:'Fe'},
  'Eisen(II)-sulfat':{metal:'Fe',saltMass:ferrousSulfate.molarMass},
  'Aluminiumsulfat':{metal:'Al',saltMass:PRECIPITANTS['Aluminiumsulfat'].molarMass,atoms:2},
  'Polyaluminiumchlorid':{metal:'Al'},
  'Natriumaluminat':{metal:'Al',saltMass:PRECIPITANTS['Natriumaluminat'].molarMass},
  'Eisen-Aluminium-Mischprodukt':{metal:'mixed'},
  'Benutzerdefiniert':{metal:'custom'}
};

const present=value=>value!==null&&value!==undefined&&value!=='';
const valid=(value,min=0,max=Infinity)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const positive=value=>valid(value,Number.MIN_VALUE);

export function balanceParameter(row,inletFlow,outletFlow,days){
  const inlet=valid(inletFlow)&&valid(row.inlet)?dailyLoad(inletFlow,row.inlet):null;
  const outlet=valid(outletFlow)&&valid(row.outlet)?dailyLoad(outletFlow,row.outlet):null;
  const eliminated=inlet!==null&&outlet!==null?inlet-outlet:null;
  return {
    inlet,outlet,eliminated,
    efficiency:inlet!==null&&inlet>0&&eliminated!==null?eliminated/inlet*100:null,
    annualInlet:inlet!==null&&positive(days)?inlet*days:null,
    annualOutlet:outlet!==null&&positive(days)?outlet*days:null,
    annualEliminated:eliminated!==null&&positive(days)?eliminated*days:null
  };
}

export function metalShares(product){
  const chemistry=CHEMISTRIES[product.chemistry];
  if(!chemistry)return null;
  if(chemistry.metal==='mixed'||chemistry.metal==='custom'){
    if(!valid(product.fePercent,0,100)||!valid(product.alPercent,0,100)||product.fePercent+product.alPercent<=0||product.fePercent+product.alPercent>100)return null;
    return {fe:product.fePercent,al:product.alPercent};
  }
  let share=product.metalPercent;
  if(product.basis==='salt'){
    if(!chemistry.saltMass||!valid(product.saltPercent,0,100))return null;
    share=product.saltPercent*(chemistry.atoms||1)*ATOMIC[chemistry.metal]/chemistry.saltMass;
  }
  if(!positive(share)||share>100)return null;
  return {fe:chemistry.metal==='Fe'?share:0,al:chemistry.metal==='Al'?share:0};
}

export function productDemand(pLoad,product){
  const shares=metalShares(product);
  if(!valid(pLoad)||!shares||!positive(product.beta)||!valid(product.safety,0,300))return null;
  const molesPerKg=shares.fe/100/ATOMIC.Fe+shares.al/100/ATOMIC.Al;
  const representative=shares.fe>0?'Fe':'Al';
  const effectiveShare=shares.fe&&shares.al?molesPerKg*ATOMIC[representative]*100:(shares.fe||shares.al);
  const demand=precipitationMetalDemand(pLoad,product.beta,product.safety,representative,effectiveShare);
  const mixed=shares.fe>0&&shares.al>0;
  const feKg=shares.fe?(mixed?demand.productKg*shares.fe/100:demand.metalMass):0;
  const alKg=shares.al?(mixed?demand.productKg*shares.al/100:demand.metalMass):0;
  return {...demand,metalMass:mixed?feKg+alKg:demand.metalMass,shares,feKg,alKg};
}

export function molarDetails(pLoad,product,demand){
  if(!demand)return null;
  const chemistry=CHEMISTRIES[product.chemistry];
  const name=product.chemistry==='Polyaluminiumchlorid'?'Polyaluminiumchlorid (PAC)':product.chemistry;
  const pure=PRECIPITANTS[name]||(name==='Eisen(II)-sulfat'?ferrousSulfate:null);
  const metal=chemistry?.metal;
  const salt=metal==='Fe'||metal==='Al'?precipitationSaltDetails(demand.metalKmol,metal,pure):null;
  return {
    pKmol:demand.pKmol,feKmol:demand.alKg?demand.feKg/ATOMIC.Fe:demand.metalKmol,
    alKmol:demand.feKg?demand.alKg/ATOMIC.Al:demand.metalKmol,
    feKg:demand.feKg,alKg:demand.alKg,formula:pure?.formula||null,molarMass:pure?.molarMass??null,...salt,
    note:salt?.pureSaltMass!==null&&salt?.pureSaltMass!==undefined?pure.note:
      'Keine eindeutige Summenformel für dieses Produkt beziehungsweise Mischprodukt; Salzmasse und Ioneneinträge nur mit geeigneten Herstellerdaten bestimmen.'
  };
}

export function evaluateHelpers(h={}){
  const errors=[];
  const field=(key,label,min=0)=>{
    const value=h[key];
    if(!present(value))return null;
    if(!valid(value,min)){errors.push(`${label}: Bitte einen gültigen Wert eingeben.`);return null;}
    return value;
  };
  const mode=h.balanceMode||'load';
  const flow=mode!=='flow'?field('flow','Volumenstrom',mode==='concentration'?.000001:0):null;
  const concentration=mode!=='concentration'?field('concentration','Konzentration',mode==='flow'?.000001:0):null;
  const load=mode!=='load'?field('load','Tagesfracht'):null;
  let balance=null;
  if(mode==='load'&&flow!==null&&concentration!==null)balance=dailyLoad(flow,concentration);
  else if(mode==='concentration'&&flow!==null&&load!==null)balance=concentrationForLoad(load,flow);
  else if(mode==='flow'&&concentration!==null&&load!==null)balance=flowForLoad(load,concentration);
  else if(!['load','concentration','flow'].includes(mode))errors.push('Unbekannte Berechnungsart der Frachtbilanz.');
  const water=field('water','Wasserstrom'),dose=field('dose','Spezifische Dosierung');
  const stock=field('stock','Tankbestand'),use=field('tankUse','Tagesverbrauch',.000001);
  const consumption=field('costUse','Verbrauch'),price=field('price','Produktpreis'),days=field('days','Betriebstage');
  let dosing=null;
  if(water!==null&&dose!==null){
    if(h.waterUnit==='m³/h')dosing=doseVolume(water,dose);
    else if(h.waterUnit==='m³/d')dosing=doseVolume(volumePerHour(water,24),dose);
    else errors.push('Bitte eine gültige Einheit für den Wasserstrom wählen.');
  }
  const daily=consumption!==null&&price!==null?costForMass(consumption,price):null;
  const result={errors,balance,dosing,tank:stock!==null&&use!==null?tankDays(stock,use):null,
    costDay:daily,cost30:daily!==null?daily*30:null,cost365:daily!==null?daily*365:null,
    costDays:daily!==null&&days!==null?daily*days:null};
  for(const [key,value] of Object.entries(result)){
    if(typeof value==='number'&&!Number.isFinite(value)){result[key]=null;errors.push('Ein Ergebnis liegt außerhalb des darstellbaren Zahlenbereichs.');}
  }
  return result;
}

export function consumptionKgDay(value,unit,{density,hours,flow,days}){
  if(!valid(value))return null;
  if(unit==='kg/d')return value;
  if(unit==='t/a')return positive(days)?value*1000/days:null;
  if(!positive(density))return null;
  if(unit==='l/d')return value*density;
  if(unit==='l/h')return positive(hours)?value*hours*density:null;
  if(unit==='ml/m³')return valid(flow)?doseVolume(flow,value)*density:null;
  return null;
}

function productRecommendations({pLoad,current,alternative,conditions,actual,beforeCost,afterCost}){
  const recommendations=[],missing=[];
  const currentChemistry=CHEMISTRIES[current.chemistry];
  const alternativeChemistry=CHEMISTRIES[alternative.chemistry];
  const trial='Im Labor- und Betriebsversuch anlagenbezogen prüfen; keine Wirkung ist garantiert.';
  if(!valid(pLoad))missing.push('P-Fracht beziehungsweise Ablaufwert, Zielwert und Ablaufmenge');
  if(!currentChemistry)missing.push('Chemie des aktuellen Produkts');
  else if(!metalShares(current))missing.push('gültige Metall- beziehungsweise Salzgehalte des aktuellen Produkts');
  if(alternative.chemistry&&!alternativeChemistry)missing.push('gültige Chemie des alternativen Produkts');
  else if(alternativeChemistry&&!metalShares(alternative))missing.push('gültige Metall- beziehungsweise Salzgehalte des alternativen Produkts');
  if(!String(conditions.goal||'').trim())missing.push('Reinigungsziel');
  if(!valid(conditions.ph,0,14))missing.push('pH');
  if(!valid(conditions.acidCapacity))missing.push('Säurekapazität');
  if(!String(conditions.oxidation||'').trim())missing.push('Oxidationsbedingungen');
  if(!String(conditions.separation||'').trim())missing.push('Flockenbildung und Feststoffabscheidung');
  if(!valid(conditions.basicity,0,100))missing.push('Basizität und zugehöriges Produkt');
  if(!alternativeChemistry)missing.push('alternatives Produkt und dessen Produktdaten');
  if(actual===null)missing.push('umrechenbarer Istverbrauch');
  if(!valid(current.price))missing.push('Preis des aktuellen Produkts');
  if(!valid(alternative.price))missing.push('Preis des alternativen Produkts');

  if(alternativeChemistry){
    recommendations.push(`Prüfoption: ${alternative.chemistry} mit dem aktuellen Produkt vergleichen. Begründung: Für die gewählte Alternative sind Bedarf und Betriebsverträglichkeit produktspezifisch zu bewerten. ${trial}`);
  }else if(positive(pLoad)&&currentChemistry){
    const option=currentChemistry.metal==='Fe'?'ein Aluminiumprodukt':currentChemistry.metal==='Al'?'ein Eisenprodukt':'ein Eisen- oder Aluminiumprodukt';
    recommendations.push(`Prüfoption: ${option} für die P-Fällung vergleichen. Begründung: Bei vorhandener P-Fracht ermöglicht eine andere Metallbasis einen anlagenbezogenen Vergleich. Produktdaten sind erforderlich. ${trial}`);
  }
  if(pLoad===0)recommendations.push(`Prüfoption: Bei rechnerischer P-Fracht von 0 kg/d ist daraus kein Wechselbedarf ableitbar. Andere Reinigungsziele und Betriebsdaten gesondert bewerten. ${trial}`);
  if(String(conditions.goal||'').trim())recommendations.push(`Prüfoption: Das Reinigungsziel „${conditions.goal.trim()}“ als Vergleichskriterium festlegen. Begründung: Ein Produktvergleich allein anhand der P-Fracht deckt weitere Ziele nicht ab. ${trial}`);
  if(valid(conditions.ph,0,14)||valid(conditions.acidCapacity)){
    const values=[valid(conditions.ph,0,14)?`pH ${number(conditions.ph,2)}`:'',valid(conditions.acidCapacity)?`Säurekapazität ${number(conditions.acidCapacity,2)} mmol/l`:''].filter(Boolean).join(' und ');
    recommendations.push(`Prüfoption: Produktverträglichkeit bei ${values} und anhand produktspezifischer Kennzahlen vergleichen. Begründung: pH und Pufferung beeinflussen die Bewertung; eine exakte pH-Prognose ist daraus nicht möglich. ${trial}`);
    if(valid(conditions.ph,0,14)&&conditions.ph<7&&positive(pLoad)){
      recommendations.push(`Prüfoption: Natriumaluminat als alkalisches Produkt mit dem aktuellen Fällmittel vergleichen. Begründung: Der eingegebene pH liegt im sauren Bereich; Pufferung und tatsächliche Produktzusammensetzung sind gesondert zu prüfen. ${trial}`);
    }
  }
  if(String(conditions.oxidation||'').trim()){
    const fe2=[current.chemistry,alternative.chemistry].some(name=>name==='Eisen(II)-chlorid'||name==='Eisen(II)-sulfat');
    recommendations.push(`Prüfoption: Oxidationsbedingungen „${conditions.oxidation.trim()}“ am Dosierpunkt prüfen. Begründung: ${fe2?'Bei einem gewählten Fe(II)-Produkt ist dessen Oxidation im Prozess zu berücksichtigen.':'Der Zustand am Dosierpunkt ist für einen belastbaren Produktvergleich relevant.'} ${trial}`);
    if(fe2&&['reduzierend','anaerob','sauerstoffarm'].includes(conditions.oxidation.trim().toLowerCase())&&positive(pLoad)){
      recommendations.push(`Prüfoption: Ein Fe(III)-Produkt mit dem Fe(II)-Produkt vergleichen. Begründung: Unter den angegebenen Bedingungen ist die Oxidation von Fe(II) am Dosierpunkt gesondert zu prüfen. ${trial}`);
    }
  }
  if(String(conditions.separation||'').trim()){
    recommendations.push(`Prüfoption: Flockenbildung und Abscheidung „${conditions.separation.trim()}“ mit denselben Messkriterien vergleichen. Begründung: Der Metallbedarf allein beschreibt die Feststoffabscheidung nicht. ${trial}`);
    if(['schlechte flocken','schlechte flockenbildung','schlechte feststoffabscheidung','unzureichend'].includes(conditions.separation.trim().toLowerCase())){
      recommendations.push(`Prüfoption: Polyaluminiumchlorid mit dem aktuellen Produkt hinsichtlich Flockenbildung und Abscheidung vergleichen. Begründung: Die angegebene Abscheidung ist unzureichend; eine Verbesserung ist nicht vorhersagbar. ${trial}`);
    }
  }
  if(valid(conditions.basicity,0,100))recommendations.push(`Prüfoption: Basizität ${number(conditions.basicity,2)} % dem jeweiligen Produkt zuordnen und mit dessen Datenblatt vergleichen. Begründung: Die Basizität ist produktspezifisch und ersetzt keine Messung der Säurekapazität. ${trial}`);
  if(Number.isFinite(beforeCost)&&Number.isFinite(afterCost)){
    const relation=afterCost<beforeCost?'niedriger':afterCost>beforeCost?'höher':'gleich';
    recommendations.push(`Prüfoption: Die alternativen Chemikalienkosten sind rechnerisch ${relation} (${number(afterCost,2)} gegenüber ${number(beforeCost,2)} €/d). Begründung: Verglichen werden Istverbrauch und theoretischer Alternativbedarf; weitere Kosten fehlen. ${trial}`);
  }
  return {recommendations,recommendationMissing:missing};
}

export function evaluateModule(input){
  const errors=[];
  const common=input.common||{},p=input.phosphorus||{},current=input.current||{},alternative=input.alternative||{};
  const optional=(value,label,min=0,max=Infinity)=>{
    if(present(value)&&!valid(value,min,max))errors.push(`${label}: ungültiger Wert.`);
  };
  for(const [key,label] of [['flow','Volumenstrom'],['inletFlow','Zulaufmenge'],['outletFlow','Ablaufmenge']])optional(common[key],label);
  optional(common.days,'Betriebstage',1,366);
  const inletFlow=present(common.inletFlow)?common.inletFlow:common.flow;
  const outletFlow=present(common.outletFlow)?common.outletFlow:common.flow;
  const rows=(input.parameters||[]).map((row,index)=>{
    for(const key of ['inlet','outlet','target'])optional(row[key],`Parameter ${index+1}: ${key}`);
    if(!String(row.name||'').trim()||!String(row.basis||'').trim()||(row.name==='Benutzerdefiniert'&&!String(row.customName||'').trim()))errors.push(`Parameter ${index+1}: Name und analytische Bezugsgröße sind erforderlich.`);
    return {...row,...balanceParameter(row,inletFlow,outletFlow,common.days)};
  });
  let pLoad=null;
  if(p.mode==='load'){
    optional(p.load,'Chemisch zu eliminierende P-Fracht');
    if(valid(p.load))pLoad=p.load;
  }else{
    optional(p.current,'Aktueller P-Ablaufwert');
    optional(p.target,'P-Zielwert');
    if(valid(p.current)&&valid(p.target)){
      if(p.target>p.current)errors.push('Der P-Zielwert darf nicht größer als der aktuelle P-Wert sein.');
      else if(valid(outletFlow))pLoad=dailyLoad(outletFlow,p.current-p.target);
    }
  }
  for(const [product,label] of [[current,'Aktuelles Produkt'],[alternative,'Alternatives Produkt']]){
    if(!product.chemistry)continue;
    if(!CHEMISTRIES[product.chemistry])errors.push(`${label}: unbekannte Chemie.`);
    for(const [key,name,min,max] of [
      ['metalPercent','Metallgehalt',0,100],['fePercent','Fe-Gehalt',0,100],['alPercent','Al-Gehalt',0,100],
      ['saltPercent','Salzkonzentration',0,100],['beta','Beta-Faktor',Number.MIN_VALUE,Infinity],
      ['safety','Sicherheitszuschlag',0,300],['density','Dichte',Number.MIN_VALUE,Infinity],
      ['price','Preis',0,Infinity],['hours','Dosierdauer',Number.MIN_VALUE,24],['tank','Tankinhalt',0,Infinity],
      ['solidFactor','Feststoffkennzahl',0,Infinity],['acidFactor','Säurekapazitätskennzahl',-Infinity,Infinity]
    ])optional(product[key],`${label}: ${name}`,min,max);
  }
  optional(input.consumption?.value,'Istverbrauch');
  for(const [key,label,min,max] of [['ph','pH',0,14],['acidCapacity','Säurekapazität',0,Infinity],['temperature','Temperatur',-273.15,Infinity],['basicity','Basizität',0,100]])optional(input.conditions?.[key],label,min,max);
  const warnings=[];
  if(pLoad!==null&&!current.chemistry)warnings.push('Für den Sollbedarf bitte die Chemie des aktuellen Produkts auswählen.');
  if(pLoad!==null&&current.chemistry&&!metalShares(current))warnings.push('Für das aktuelle Produkt sind passende Metallgehalte beziehungsweise eine gültige Salzkonzentration erforderlich.');
  if(pLoad!==null&&alternative.chemistry&&!metalShares(alternative))warnings.push('Für das alternative Produkt sind passende Metallgehalte beziehungsweise eine gültige Salzkonzentration erforderlich.');
  if(p.mode==='concentration'&&valid(p.current)&&valid(p.target)&&!valid(outletFlow))warnings.push('Für die P-Fracht ist eine Ablaufmenge oder ein gemeinsamer Volumenstrom erforderlich.');
  const currentDemand=productDemand(pLoad,current);
  const alternativeDemand=alternative.chemistry?productDemand(pLoad,alternative):null;
  const molar=molarDetails(pLoad,current,currentDemand);
  const flowBasis=input.consumption?.flowBasis;
  const selectedFlow=flowBasis==='common'?common.flow:flowBasis==='inlet'?inletFlow:flowBasis==='outlet'?outletFlow:
    !flowBasis&&valid(inletFlow)&&valid(outletFlow)&&inletFlow===outletFlow?inletFlow:null;
  const actual=consumptionKgDay(input.consumption?.value,input.consumption?.unit,{
    density:current.density,hours:current.hours,flow:selectedFlow,days:common.days
  });
  if(valid(input.consumption?.value)&&actual===null)warnings.push('Für die Umrechnung des Istverbrauchs fehlen Dichte, Dosierdauer, Volumenstrom oder Betriebstage.');
  if(valid(input.consumption?.value)&&input.consumption?.unit==='ml/m³'&&!valid(selectedFlow))warnings.push('Für ml/m³ den passenden Bezugsvolumenstrom unter den erweiterten Angaben wählen oder gemeinsame Zu- und Ablaufmenge angeben.');
  const difference=actual!==null&&currentDemand?actual-currentDemand.productKg:null;
  const actualMoles=actual!==null&&currentDemand?actual*(currentDemand.shares.fe/100/ATOMIC.Fe+currentDemand.shares.al/100/ATOMIC.Al):null;
  const beforeCost=actual!==null&&valid(current.price)?costForMass(actual,current.price):null;
  const currentSollCost=currentDemand&&(valid(current.price)||currentDemand.productKg===0)?costForMass(currentDemand.productKg,valid(current.price)?current.price:0):null;
  const afterCost=alternativeDemand&&valid(alternative.price)?costForMass(alternativeDemand.productKg,alternative.price):null;
  const {recommendations,recommendationMissing}=productRecommendations({pLoad,current,alternative,conditions:input.conditions||{},actual,beforeCost,afterCost});
  const result={
    errors,warnings,rows,pLoad,currentDemand,alternativeDemand,molar,actual,
    currentPriceMissing:!valid(current.price)||current.price===0,
    currentBeta:positive(current.beta)?current.beta:null,
    difference,differencePercent:difference!==null&&currentDemand.productKg>0?difference/currentDemand.productKg*100:null,
    actualRatio:actualMoles!==null&&pLoad>0?actualMoles/(pLoad/ATOMIC.P):null,
    annualDifference:difference!==null&&positive(common.days)?difference*common.days:null,
    beforeCost,currentSollCost,currentSollCost30:currentSollCost!==null?currentSollCost*30:null,
    currentSollCost365:currentSollCost!==null?currentSollCost*365:null,
    currentSavings:beforeCost!==null&&currentSollCost!==null?beforeCost-currentSollCost:null,
    afterCost,costDifference:beforeCost!==null&&afterCost!==null?beforeCost-afterCost:null,
    annualBeforeCost:beforeCost!==null&&positive(common.days)?beforeCost*common.days:null,
    annualSollCost:currentSollCost!==null&&positive(common.days)?currentSollCost*common.days:null,
    annualAfterCost:afterCost!==null&&positive(common.days)?afterCost*common.days:null,
    annualSavings:beforeCost!==null&&afterCost!==null&&positive(common.days)?(beforeCost-afterCost)*common.days:null,
    currentLitres:currentDemand&&positive(current.density)?volumeForMass(currentDemand.productKg,current.density):null,
    currentLitresHour:currentDemand&&positive(current.density)&&positive(current.hours)?volumePerHour(volumeForMass(currentDemand.productKg,current.density),current.hours):null,
    currentSpecific:currentDemand&&positive(current.density)&&positive(outletFlow)?specificDose(volumeForMass(currentDemand.productKg,current.density),outletFlow):null,
    deltaP:p.mode!=='load'&&valid(p.current)&&valid(p.target)&&p.target<=p.current?p.current-p.target:null,
    tankDays:currentDemand&&currentDemand.productKg>0&&positive(current.density)&&valid(current.tank)?tankDays(current.tank,volumeForMass(currentDemand.productKg,current.density)):null,
    consumptionChange:actual!==null&&actual>0&&alternativeDemand?(alternativeDemand.productKg-actual)/actual*100:null,
    annualBefore:actual!==null&&positive(common.days)?actual*common.days:null,
    annualAfter:alternativeDemand&&positive(common.days)?alternativeDemand.productKg*common.days:null,
    beforeSolids:actual!==null&&valid(current.solidFactor)?actual*current.solidFactor:null,
    afterSolids:alternativeDemand&&valid(alternative.solidFactor)?alternativeDemand.productKg*alternative.solidFactor:null,
    beforeAcid:actual!==null&&valid(current.acidFactor,-Infinity)?actual*current.acidFactor:null,
    afterAcid:alternativeDemand&&valid(alternative.acidFactor,-Infinity)?alternativeDemand.productKg*alternative.acidFactor:null,
    recommendations,recommendationMissing
  };
  let overflow=false;
  const finiteValues=value=>{
    if(typeof value==='number'&&!Number.isFinite(value)){overflow=true;return null;}
    if(Array.isArray(value))return value.map(finiteValues);
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,finiteValues(item)]));
    return value;
  };
  const safe=finiteValues(result);
  if(overflow)safe.errors.push('Ein Ergebnis liegt außerhalb des darstellbaren Zahlenbereichs. Bitte Eingaben prüfen.');
  return safe;
}
