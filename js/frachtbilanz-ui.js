import {initialMolarState,normalizeMolarState,molarComparison,phosphorusPlan} from './molar-comparison-core.js';
import {renderMolarComparison,bindMolarComparison} from './molar-comparison-ui.js';
import {parseNumber,number,money,volumeForMass} from './utils.js';
import {prefillValuesForCalculator} from './calculation-prefill.js';
import {SUBSTANCES,CHEMISTRIES,evaluateModule,evaluateHelpers} from './frachtbilanz-core.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const emptyProduct={chemistry:'',name:'',basis:'metal',saltPercent:'',metalPercent:'',fePercent:'',alPercent:'',beta:'1',safety:'0',density:'',price:'',hours:'',tank:'',solidFactor:'',acidFactor:''};
const textFields=new Set(['measurement','start','end','goal','oxidation','separation','mode','chemistry','name','customName','basis','unit','flowBasis','balanceMode','waterUnit']);
const emptyHelpers={balanceMode:'load',flow:'',concentration:'',load:'',water:'',waterUnit:'m³/d',dose:'',stock:'',tankUse:'',costUse:'',price:'',days:''};
const quantity=(label,value,unit,digits=2)=>value===null||value===undefined?'':`<div><dt>${esc(label)}</dt><dd>${number(value,digits)} ${unit}</dd></div>`;
const originBadge=name=>`<small class="fracht-origin"${name?` data-origin="${name}"`:''}>Aus Anlagenakte</small>`;

function dosingValues(dosing){
  const density=parseNumber(dosing?.densityKgL);
  const name=String(dosing?.productName||'').trim();
  const chemistry=Object.keys(CHEMISTRIES).find(item=>item.toLowerCase()===name.toLowerCase())||(['pac','polyaluminiumchlorid (pac)'].includes(name.toLowerCase())?'Polyaluminiumchlorid':'');
  const match=String(dosing?.consumption||'').trim().match(/^([+]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(kg\/d|l\/d|l\/h|ml\/m(?:3|³)|t\/a)$/i);
  const unit=match?match[2].toLowerCase().replace('m3','m³'):'kg/d';
  return {name,chemistry,density:density>0?String(density).replace('.',','):'',consumption:match?match[1].replace('.',','):'',unit};
}

function initialState(plant){
  const entries=prefillValuesForCalculator('precipitation',plant);
  const source=Object.fromEntries(entries.map(entry=>[entry.fieldId,String(entry.value).replace('.',',')]));
  const dosings=(plant?.dosingSystems||[]).filter(item=>item.purpose==='precipitant');
  const data=dosingValues(dosings.length===1?dosings[0]:null);
  const plantProduct=data.name;
  const common={flow:source.q??'',inletFlow:'',outletFlow:'',days:'',measurement:'',start:'',end:''};
  const phosphorus={mode:'concentration',load:'',current:source.pCurrent??'',target:source.pTarget??''};
  const useDefault=!plantProduct&&dosings.length<=1;
  const current={...emptyProduct,chemistry:useDefault?'Eisen(III)-chlorid':data.chemistry,basis:useDefault?'salt':'metal',saltPercent:useDefault?'30':'',metalPercent:useDefault?'10,33':'',name:plantProduct,density:data.density,price:source.price??''};
  const origins={};
  for(const [field,key] of [['common.flow','q'],['phosphorus.current','pCurrent'],['phosphorus.target','pTarget'],['current.price','price']])if(source[key]!==undefined)origins[field]=true;
  if(current.name)origins['current.name']=true;
  if(current.density!=='')origins['current.density']=true;
  if(data.chemistry)origins['current.chemistry']=true;
  if(data.consumption!==''){origins['consumption.value']=true;origins['consumption.unit']=true;}
  return {molarComparison:initialMolarState(plant),common,phosphorus,current,alternative:{...emptyProduct},consumption:{value:data.consumption,unit:data.unit,flowBasis:''},conditions:{goal:'',ph:'',acidCapacity:'',temperature:'',basicity:'',oxidation:'',separation:''},helpers:{...emptyHelpers},parameters:[],origins};
}

function storageKey(plant){
  const mode=localStorage.getItem('vta-workspace-mode-v01')==='demo'?'demo':'production';
  return `vta-frachtbilanz-v1:${mode}:${encodeURIComponent(plant.id)}`;
}

function numericalState(state){
  const errors=[];
  const convert=(object,prefix)=>Object.fromEntries(Object.entries(object).map(([key,value])=>{
    if(textFields.has(key))return [key,value];
    if(String(value??'').trim()==='')return [key,null];
    const parsed=parseNumber(value);
    if(parsed===null)errors.push(`${prefix}: ${key} ist keine gültige Zahl.`);
    return [key,parsed];
  }));
  return {
    input:{
      common:convert(state.common,'Datengrundlage'),
      phosphorus:convert(state.phosphorus,'Phosphor'),
      current:convert(state.current,'Aktuelles Produkt'),
      alternative:convert(state.alternative,'Alternatives Produkt'),
      consumption:convert(state.consumption,'Istverbrauch'),
      conditions:convert(state.conditions,'Bedingungen'),
      helpers:convert(state.helpers,'Rechenhilfen'),
      parameters:state.parameters.map((row,index)=>({...convert(row,`Parameter ${index+1}`),name:row.name,basis:row.basis}))
    },
    errors
  };
}

function field(name,label,value,unit='',origin=false,type='text'){
  return `<label class="field-label">${label}<div class="input-row"><input type="${type}" name="${name}" value="${esc(value)}"${type==='text'?' inputmode="decimal"':''}>${unit?`<span class="unit">${unit}</span>`:''}</div>${origin?originBadge(name):''}</label>`;
}
function select(name,label,value,options,origin=false){
  return `<label class="field-label">${label}<select name="${name}">${options.map(([key,title])=>`<option value="${esc(key)}"${key===value?' selected':''}>${esc(title)}</option>`).join('')}</select>${origin?originBadge(name):''}</label>`;
}
function productFields(prefix,product,origins){
  const f=(key,label,unit='')=>field(`${prefix}.${key}`,label,product[key],unit,origins[`${prefix}.${key}`]);
  return `<div class="fields">
    ${select(`${prefix}.chemistry`,'Fällmittelchemie',product.chemistry,[['','Bitte auswählen'],...Object.keys(CHEMISTRIES).map(name=>[name,name])],origins[`${prefix}.chemistry`])}
    ${f('name','Produktbezeichnung')}
    ${select(`${prefix}.basis`,'Eingabebasis',product.basis,[['salt','Salzkonzentration'],['metal','Elementarer Metallgehalt']])}
    ${f('saltPercent','Salzkonzentration','Gew.-%')}${f('metalPercent','Elementarer Metallgehalt','Gew.-%')}
    ${f('fePercent','Elementarer Fe-Gehalt bei Misch-/Eigenprodukt','Gew.-%')}${f('alPercent','Elementarer Al-Gehalt bei Misch-/Eigenprodukt','Gew.-%')}
    ${f('beta','Beta-Faktor','mol Metall/mol P')}${f('safety','Sicherheitszuschlag','%')}
    ${f('density','Produktdichte','kg/l')}${f('price','Produktpreis','€/kg')}
  </div><details><summary>Erweiterte Produktangaben</summary><div class="fields">
    ${f('hours','Dosierdauer','h/d')}${f('tank','Tankinhalt','l')}
    ${f('solidFactor','Validierte Feststoffkennzahl','kg/kg Produkt')}
    ${f('acidFactor','Validierte Säurekapazitätskennzahl','mol/kg Produkt')}
  </div><p class="form-note">Kennzahlen müssen produktspezifisch validiert sein. Säurekapazitätskennzahl: positiv für Verbrauch, negativ für Zunahme. Keine pH-Prognose.</p></details>`;
}

function helperResults(result,mode){
  const q=(label,value,unit,digits)=>quantity(label,value,unit,digits);
  const costs=[['Kosten pro Tag',result.costDay],['Kosten für 30 Tage',result.cost30],['Kosten für 365 Tage',result.cost365],['Kosten für Betriebstage',result.costDays]]
    .filter(([,value])=>value!==null).map(([label,value])=>`<div><dt>${label}</dt><dd>${money(value)}</dd></div>`).join('');
  const balance=mode==='concentration'?q('Ergebnis Konzentration',result.balance,'mg/l',3):mode==='flow'?q('Ergebnis Volumenstrom',result.balance,'m³/d',3):q('Ergebnis Tagesfracht',result.balance,'kg/d',4);
  return {balance:`${result.errors.length?`<p class="form-note" role="alert">${result.errors.map(esc).join(' ')}</p>`:''}${balance?`<dl>${balance}</dl>`:'<p class="form-note">Die beiden Eingaben für die gewählte Berechnung ergänzen.</p>'}`,
    tools:`${result.errors.length?`<p class="form-note" role="alert">${result.errors.map(esc).join(' ')}</p>`:''}${q('Dosierstrom',result.dosing,'l/h',3)||q('Tankreichweite',result.tank,'d',1)||costs?`<dl>${q('Dosierstrom',result.dosing,'l/h',3)}${q('Tankreichweite',result.tank,'d',1)}${costs}</dl>`:'<p class="form-note">Für ein Ergebnis die zugehörigen Eingaben ergänzen.</p>'}`};
}

function renderResults(result){
  const blocks=[];
  if(result.errors.length)blocks.push(`<div class="hint warning" role="alert"><h4>Eingaben prüfen</h4><p>${result.errors.map(esc).join('<br>')}</p></div>`);
  if(result.warnings.length)blocks.push(`<div class="hint"><h4>Ergänzende Angaben</h4><p>${result.warnings.map(esc).join('<br>')}</p></div>`);
  for(const row of result.rows){
    const values=quantity('Zulauffracht',row.inlet,'kg/d',4)+quantity('Ablauffracht',row.outlet,'kg/d',4)+
      quantity('Eliminierte Fracht',row.eliminated,'kg/d',4)+quantity('Eliminationswirkungsgrad',row.efficiency,'%')+
      quantity('Zulauffracht pro Jahr',row.annualInlet,'kg/a')+quantity('Ablauffracht pro Jahr',row.annualOutlet,'kg/a')+
      quantity('Eliminierte Fracht pro Jahr',row.annualEliminated,'kg/a');
    const missing=row.inlet===null||row.outlet===null?'<p class="form-note">Für weitere Frachten und den Wirkungsgrad zugehörige Konzentrationen und Volumenströme ergänzen.</p>':'';
    blocks.push(`<section><h4>${esc(row.name==='Benutzerdefiniert'?row.customName:row.name)} · ${esc(row.basis)}</h4>${values?`<dl>${values}</dl>`:'<p>Für die Frachtberechnung Konzentration und zugehörigen Volumenstrom eingeben.</p>'}${values?missing:''}</section>`);
  }
  const demand=result.currentDemand;
  const pValues=quantity('ΔP',result.deltaP,'mg P/l',3)+quantity('Chemisch zu eliminierende P-Fracht',result.pLoad,'kg P/d',4)+
    quantity('Theoretischer Sollbedarf',demand?.productKg,'kg/d')+
    quantity('Theoretischer Sollbedarf',result.currentLitres,'l/d')+quantity('Dosierstrom',result.currentLitresHour,'l/h')+quantity('Theoretische Tankreichweite',result.tankDays,'d')+
    quantity('Spezifische Dosierung',result.currentSpecific,'ml/m³')+
    quantity('Fe-Bedarf',demand?.feKg,'kg Fe/d',3)+quantity('Al-Bedarf',demand?.alKg,'kg Al/d',3)+
    quantity('Sollkosten pro Tag',result.currentSollCost,'€/d')+quantity('Sollkosten für 30 Tage',result.currentSollCost30,'€')+
    quantity('Sollkosten für 365 Tage',result.currentSollCost365,'€');
  const ratioNote=result.currentBeta===null?'':result.currentBeta<1.2?'Niedriger Ansatz. Erreichbarkeit des Zielwerts und Konkurrenzreaktionen prüfen.':result.currentBeta>3?'Hoher Ansatz. Dosierstelle, Messpunkt, Phosphorrücklösung und Nebenreaktionen prüfen.':'Orientierender Arbeitsbereich; die optimale Dosierung ist anlagenbezogen zu validieren.';
  if(pValues)blocks.push(`<section><h4>Fällmittel und Sollbedarf</h4><dl>${pValues}</dl><p>Rechnerischer Sollbedarf; anlagenbezogen zu validieren.</p>${ratioNote?`<p>${ratioNote}</p>`:''}${demand&&result.currentPriceMissing?'<p>Die Mengenberechnung ist vollständig. Für die Kostenberechnung ist noch ein Produktpreis erforderlich.</p>':''}</section>`);
  else blocks.push('<section><h4>Fällmittel und Sollbedarf</h4><p>Für die P-Fracht Ablaufwert, Zielwert und Ablaufmenge oder direkt die P-Fracht eingeben.</p></section>');
  const differenceLabel=result.difference===0?'Im gewählten Sollbereich':result.difference<0?'Rechnerischer Minderverbrauch gegenüber Soll':'Rechnerischer Mehrverbrauch gegenüber Soll';
  const assessment=quantity('Istverbrauch',result.actual,'kg/d')+quantity(differenceLabel,result.difference,'kg/d')+
    quantity('Abweichung gegenüber Soll',result.differencePercent,'%')+quantity('Gefahrenes Metall/P-Molverhältnis',result.actualRatio,'mol/mol',3)+
    quantity('Jährliche Mengendifferenz',result.annualDifference,'kg/a')+
    quantity('Chemikalienkosten Ist',result.beforeCost,'€/d')+quantity('Chemikalienkosten Soll',result.currentSollCost,'€/d')+
    quantity(result.currentSavings<0?'Rechnerische Mehrkosten':'Rechnerisches Reduktionspotenzial',result.currentSavings<0?-result.currentSavings:result.currentSavings,'€/d')+
    quantity('Chemikalienkosten Ist pro Jahr',result.annualBeforeCost,'€/a')+quantity('Chemikalienkosten Soll pro Jahr',result.annualSollCost,'€/a');
  if(assessment)blocks.push(`<section><h4>Soll-Ist-Bewertung</h4><dl>${assessment}</dl><p>Rechnerisch; anlagenbezogen zu validieren. Kosten berücksichtigen nur das Fällmittel.</p></section>`);
  if(result.difference===null)blocks.push('<section><h4>Soll-Ist-Vergleich</h4><p>Für die Abweichung einen umrechenbaren Istverbrauch und die Produktdaten für den Sollbedarf ergänzen.</p></section>');
  const comparison=quantity('Verbrauch vorher',result.actual,'kg/d')+quantity('Sollverbrauch alternativ',result.alternativeDemand?.productKg,'kg/d')+
    quantity('Veränderung',result.consumptionChange,'%')+quantity('Jahresmenge vorher',result.annualBefore,'kg/a')+quantity('Jahresmenge alternativ',result.annualAfter,'kg/a')+
    quantity('Chemikalienkosten vorher',result.beforeCost,'€/d')+quantity('Chemikalienkosten alternativ',result.afterCost,'€/d')+
    quantity(result.costDifference<0?'Rechnerische Mehrkosten (Teilergebnis)':'Rechnerische Nettoeinsparung (Teilergebnis)',result.costDifference<0?-result.costDifference:result.costDifference,'€/d')+
    quantity('Chemikalienkosten vorher pro Jahr',result.annualBeforeCost,'€/a')+quantity('Chemikalienkosten alternativ pro Jahr',result.annualAfterCost,'€/a')+
    quantity(result.annualSavings<0?'Mehrkosten pro Jahr (Teilergebnis)':'Nettoeinsparung pro Jahr (Teilergebnis)',result.annualSavings<0?-result.annualSavings:result.annualSavings,'€/a')+
    quantity('Feststoffbildung vorher, theoretisch',result.beforeSolids,'kg/d')+quantity('Feststoffbildung alternativ, theoretisch',result.afterSolids,'kg/d')+
    quantity('Säurekapazitätseinfluss vorher',result.beforeAcid,'mol/d')+quantity('Säurekapazitätseinfluss alternativ',result.afterAcid,'mol/d');
  if(comparison&&result.alternativeDemand)blocks.push(`<section><h4>Produktvergleich</h4><dl>${comparison}</dl><p>Rechnerisches Reduktionspotenzial und Kostendifferenz sind anlagenbezogen zu validieren. Die Kostendifferenz ist nur ein Teilergebnis; weitere Kostenbestandteile sind nicht enthalten.</p></section>`);
  else blocks.push('<section><h4>Produktvergleich</h4><p>Für einen Vergleich P-Fracht und gültige Produktdaten der Alternative ergänzen.</p></section>');
  blocks.push(`<section><h4>Regelbasierte Prüfoptionen</h4>${result.recommendations.length?`<ul>${result.recommendations.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:'<p>Für eine produktbezogene Prüfoption P-Fracht und Produktchemie ergänzen.</p>'}${result.recommendationMissing.length?`<p><strong>Für eine umfassendere Bewertung fehlen:</strong> ${result.recommendationMissing.map(esc).join(', ')}.</p>`:''}</section>`);
  const summary=quantity('P-Fracht',result.pLoad,'kg P/d')+quantity('Sollbedarf aktuell',result.currentDemand?.productKg,'kg/d')+
    quantity('Istverbrauch',result.actual,'kg/d')+quantity('Sollbedarf alternativ',result.alternativeDemand?.productKg,'kg/d');
  if(summary)blocks.push(`<section><h4>Zusammenfassung</h4><dl>${summary}</dl><p>Ergebnisse sind rechnerische Abschätzungen und im Labor- beziehungsweise Betriebsversuch anlagenbezogen zu validieren.</p></section>`);
  return blocks.join('');
}

export function renderFrachtbilanz(workspace,plant,{onBack}={}){
  let state=initialState(plant);
  let latest=null;
  let stopNavigation=()=>{};
  const dosings=(plant?.dosingSystems||[]).filter(item=>item.purpose==='precipitant');
  const message=text=>{workspace.querySelector('[data-module-message]').textContent=text;};
  const update=()=>{
    const converted=numericalState(state);
    latest=evaluateModule(converted.input);
    latest.helpers=evaluateHelpers(converted.input.helpers);
    latest.molarComparison=molarComparison(state.molarComparison);
    latest.phosphorusPlan=state.molarComparison.mode==='detail'?phosphorusPlan(state.molarComparison):null;
    latest.errors.unshift(...converted.errors,...latest.helpers.errors);
    const results=workspace.querySelector('[data-module-results]');
    results.innerHTML=renderResults(latest);
    results.hidden=!results.innerHTML;
    const help=helperResults(latest.helpers,state.helpers.balanceMode);
    workspace.querySelector('[data-balance-result]').innerHTML=help.balance;
    workspace.querySelector('[data-helper-results]').innerHTML=help.tools;
    const molar=latest.molar;
    workspace.querySelector('[data-molar-results]').innerHTML=molar?`${molar.formula?`<p>Summenformel: ${esc(molar.formula)}</p>`:''}<dl>${quantity('Molare Masse des reinen Salzes',molar.molarMass,'kg/kmol',3)}${quantity('Stoffmenge P',molar.pKmol,'kmol P/d',6)}${quantity('Stoffmenge Fe',molar.feKmol,'kmol Fe/d',6)}${quantity('Stoffmenge Al',molar.alKmol,'kmol Al/d',6)}${quantity('Elementarer Fe-Bedarf',molar.feKg,'kg/d',4)}${quantity('Elementarer Al-Bedarf',molar.alKg,'kg/d',4)}${quantity('Stoffmenge reines Salz',molar.saltKmol,'kmol/d',6)}${quantity('Theoretisches reines Salz',molar.pureSaltMass,'kg/d',3)}${quantity('Chlorid',molar.chloride,'kg Cl⁻/d',3)}${quantity('Sulfat',molar.sulfate,'kg SO₄²⁻/d',3)}${quantity('Natrium',molar.sodium,'kg Na/d',3)}</dl><p class="form-note">${esc(molar.note)} Ioneneinträge gelten nur für die angenommene reine Summenformel.</p>`:'<p class="form-note">P-Fracht und gültige Produktdaten für die molaren Details ergänzen.</p>';
  };
  const render=()=>{
    stopNavigation();
    const f=(group,key,label,unit='',type='text')=>field(`${group}.${key}`,label,state[group][key],unit,state.origins[`${group}.${key}`],type);
    workspace.innerHTML=`<div class="fracht-module">
      <header class="fracht-header">
        <button type="button" class="button secondary" data-module-back>← Anderen Rechner wählen</button>
        <div class="fracht-title"><p class="eyebrow">Verfahrenstechnik · Modul 1</p><h2>Frachtbilanz &amp; Fällmitteloptimierung</h2><p>${plant?`Aktive Anlage: ${esc(plant.master?.name||'Unbenannte Anlage')}`:'Keine aktive Anlage ausgewählt'}</p></div>
        <div class="fracht-header-actions"><button type="button" class="button primary" data-header-save>Speichern</button><button type="button" class="button secondary" data-module-print>Drucken</button></div>
        <p class="fracht-message" data-module-message role="status"></p>
      </header>
      ${renderMolarComparison(state.molarComparison,plant)}
      <nav class="fracht-nav" aria-label="Modulabschnitte"><a href="#fracht-datengrundlage" aria-current="step">1. Datengrundlage</a><a href="#fracht-bilanz">2. Frachtbilanz</a><a href="#fracht-faellmittel">3. Fällmittel</a><a href="#fracht-soll-ist">4. Soll–Ist</a><a href="#fracht-vergleich">5. Produktvergleich</a><a href="#fracht-zusammenfassung">6. Zusammenfassung</a></nav>
      <div class="fracht-layout"><form data-module-form novalidate><section id="fracht-datengrundlage"><h3>1. Datengrundlage</h3>
      <p>${plant?`Anlage: ${esc(plant.master?.name||'Unbenannte Anlage')} ${originBadge()}`:'Keine aktive Anlage ausgewählt; Speichern ist nur anlagenbezogen möglich.'}</p>
      ${dosings.length>1?`<label class="field-label">Fällmitteldosierung<select data-dosing-source><option value="">Bitte auswählen</option>${dosings.map((item,index)=>`<option value="${index}">${esc(item.name||item.productName||`Dosierung ${index+1}`)}</option>`).join('')}</select>${originBadge()}</label><button type="button" data-apply-dosing>Produkt- und Dosierangaben ersetzen</button>`:''}
      <div class="fields">${f('common','flow','Volumenstrom','m³/d')}${f('common','measurement','Messpunkt','', 'search')}${f('common','start','Betrachtung von','','date')}${f('common','end','Betrachtung bis','','date')}</div>
      <details><summary>Erweiterte Datengrundlage</summary><div class="fields">${f('common','inletFlow','Zulaufmenge separat','m³/d')}${f('common','outletFlow','Ablaufmenge separat','m³/d')}${f('common','days','Betriebstage pro Jahr','d/a')}</div><p class="form-note">Ohne getrennte Mengen wird der gemeinsame Volumenstrom verwendet. Jahreswerte benötigen Betriebstage.</p></details></section>
      <section id="fracht-bilanz"><h3>2. Frachtbilanz</h3><div data-parameters>${state.parameters.map((row,index)=>`<fieldset><legend>Parameter ${index+1}</legend><div class="fields">
        ${select(`parameters.${index}.name`,'Parameter',row.name,SUBSTANCES.map(([name])=>[name,name]))}
        ${row.name==='Benutzerdefiniert'?field(`parameters.${index}.customName`,'Parametername',row.customName,'',false,'search'):''}
        ${field(`parameters.${index}.basis`,'Analytische Bezugsgröße',row.basis,'',false,'search')}
        ${field(`parameters.${index}.inlet`,'Zulaufkonzentration',row.inlet,'mg/l')}
        ${field(`parameters.${index}.outlet`,'Ablaufkonzentration',row.outlet,'mg/l')}
        ${field(`parameters.${index}.target`,'Zielwert (optional)',row.target,'mg/l')}
      </div><button type="button" data-remove="${index}">Parameter entfernen</button></fieldset>`).join('')}</div>
      <button type="button" class="button secondary" data-add>Parameter hinzufügen</button>
      <details data-balance-help><summary>Fracht, Konzentration oder Volumenstrom berechnen</summary><div class="fields">
      ${select('helpers.balanceMode','Gesuchte Größe',state.helpers.balanceMode,[['load','Tagesfracht'],['concentration','Konzentration'],['flow','Volumenstrom']])}
      ${state.helpers.balanceMode!=='flow'?f('helpers','flow','Eingabe Volumenstrom','m³/d'):''}
      ${state.helpers.balanceMode!=='concentration'?f('helpers','concentration','Eingabe Konzentration','mg/l'):''}
      ${state.helpers.balanceMode!=='load'?f('helpers','load','Eingabe Tagesfracht','kg/d'):''}
      </div><div data-balance-result aria-live="polite"></div></details></section>
      <section id="fracht-faellmittel"><h3>3. Fällmittel und Sollbedarf</h3><div class="fields">
      ${select('phosphorus.mode','P-Datenbasis',state.phosphorus.mode,[['concentration','Ablauf- und Zielwert'],['load','Chemisch zu eliminierende P-Fracht']])}
      ${f('phosphorus','current','Aktueller P-Ablaufwert','mg P/l')}${f('phosphorus','target','P-Zielwert','mg P/l')}${f('phosphorus','load','Chemisch zu eliminierende P-Fracht','kg P/d')}
      </div><h4>Aktuelles Produkt</h4><p class="form-note">Ohne Produkt aus der Anlagenakte: Annahme FeCl₃ mit 30 Gew.-% Salz (etwa 10,33 % Fe). Beta 1,0 und 0 % Zuschlag sind Annahmen. Alle Produktdaten anlagenbezogen prüfen.</p>
      ${productFields('current',state.current,state.origins)}
      <details><summary>Molare Berechnungsdetails und Ioneneintrag</summary><div data-molar-results aria-live="polite"></div></details>
      <details data-general-help><summary>Dosierung, Tank und Kosten</summary>
      <button type="button" class="button secondary" data-copy-helpers>Vorhandene Werte in freie Felder übernehmen</button>
      <h4>Dosierstrom</h4><div class="fields">${f('helpers','water','Wasserstrom')}${select('helpers.waterUnit','Einheit Wasserstrom',state.helpers.waterUnit,[['m³/d','m³/d'],['m³/h','m³/h']])}${f('helpers','dose','Spezifische Dosierung','ml/m³')}</div>
      <h4>Tankreichweite</h4><div class="fields">${f('helpers','stock','Verfügbarer Tankbestand','l')}${f('helpers','tankUse','Tagesverbrauch','l/d')}</div>
      <h4>Chemikalienkosten</h4><div class="fields">${f('helpers','costUse','Verbrauch','kg/d')}${f('helpers','price','Produktpreis','€/kg')}${f('helpers','days','Betriebstage (optional)','d')}</div>
      <div data-helper-results aria-live="polite"></div></details></section>
      <section id="fracht-soll-ist"><h3>4. Soll-Ist-Bewertung</h3><div class="fields">${f('consumption','value','Aktueller Verbrauch')}${select('consumption.unit','Einheit',state.consumption.unit,['kg/d','l/d','l/h','ml/m³','t/a'].map(unit=>[unit,unit]),state.origins['consumption.unit'])}</div>
      <details><summary>Erweiterte Verbrauchsdaten</summary>${select('consumption.flowBasis','Bezugsvolumenstrom für ml/m³',state.consumption.flowBasis||'',[['','Automatisch bei gleicher Zu- und Ablaufmenge'],['common','Gemeinsamer Volumenstrom'],['inlet','Zulaufmenge'],['outlet','Ablaufmenge']])}<p class="form-note">Bei unterschiedlichen Zu- und Ablaufmengen den zur Dosierstelle passenden Volumenstrom auswählen.</p></details></section>
      <section id="fracht-vergleich"><h3>5. Produktvergleich</h3>${productFields('alternative',state.alternative,state.origins)}
      <details><summary>Erweiterte Prozessbedingungen</summary><div class="fields">
      ${f('conditions','goal','Reinigungsziel','','search')}${f('conditions','ph','pH')}${f('conditions','acidCapacity','Säurekapazität','mmol/l')}
      ${f('conditions','temperature','Temperatur','°C')}${f('conditions','basicity','Basizität','%')}
      ${f('conditions','oxidation','Oxidationsbedingungen','','search')}${f('conditions','separation','Flockenbildung / Feststoffabscheidung','','search')}</div></details></section>
      <section id="fracht-zusammenfassung"><h3>6. Zusammenfassung</h3><div class="form-actions"><button type="button" data-save>Stand speichern</button><button type="button" data-load>Gespeicherten Stand laden</button><button type="button" data-reset>Zurücksetzen</button></div></section></form>
      <aside class="fracht-results" data-module-results aria-live="polite"></aside></div></div>`;
    bindMolarComparison(workspace.querySelector('[data-molar-comparison]'),state.molarComparison);
    const nav=workspace.querySelector('.fracht-nav');
    let activate=()=>{};
    if(typeof window!=='undefined'){
      const root=workspace.querySelector('.fracht-module');
      const links=Array.from(nav.querySelectorAll('a'));
      const sections=links.map(link=>workspace.querySelector(link.getAttribute('href')));
      activate=id=>links.forEach(link=>link.getAttribute('href')===`#${id}`?link.setAttribute('aria-current','step'):link.removeAttribute('aria-current'));
      const syncNavigation=()=>{
        if(!root.isConnected||!root.getClientRects().length){stopNavigation();return;}
        const threshold=(document.querySelector('.topbar')?.getBoundingClientRect().bottom||0)+150;
        let current=sections[0];
        for(const section of sections)if(section.getBoundingClientRect().top<=threshold)current=section;
        activate(current.id);
      };
      const view=root.closest('#calculatorView');
      const observer=new MutationObserver(()=>{
        if(!root.isConnected||view?.classList.contains('hidden')||view&&!view.classList.contains('module-focus'))stopNavigation();
      });
      observer.observe(workspace,{childList:true});
      if(view)observer.observe(view,{attributes:true,attributeFilter:['class']});
      window.addEventListener('scroll',syncNavigation,{passive:true});
      stopNavigation=()=>{window.removeEventListener('scroll',syncNavigation);observer.disconnect();};
      syncNavigation();
    }
    nav.addEventListener('click',event=>{
      const link=event.target.closest('a[href^="#fracht-"]');
      if(!link)return;
      event.preventDefault();
      activate(link.getAttribute('href').slice(1));
      workspace.querySelector(link.getAttribute('href'))?.scrollIntoView({behavior:'smooth',block:'start'});
    });
    const form=workspace.querySelector('[data-module-form]');
    form.addEventListener('submit',event=>event.preventDefault());
    form.addEventListener('focusin',event=>{
      const section=event.target.closest('section[id^="fracht-"]');
      if(section)activate(section.id);
    });
    form.addEventListener('input',event=>{
      const input=event.target;
      if(!input.name)return;
      const parts=input.name.split('.');
      const group=parts.shift();
      if(group==='parameters')state.parameters[Number(parts[0])][parts[1]]=input.value;
      else state[group][parts[0]]=input.value;
      if((group==='current'||group==='alternative')&&['saltPercent','metalPercent'].includes(parts[0])&&input.value.trim()){
        const basis=parts[0]==='saltPercent'?'salt':'metal';
        state[group].basis=basis;
        form.querySelector(`[name="${group}.basis"]`).value=basis;
      }
      delete state.origins[input.name];
      workspace.querySelector(`[data-origin="${input.name}"]`)?.remove();
      update();
    });
    form.addEventListener('change',event=>{
      if(event.target.name==='helpers.balanceMode'){render();workspace.querySelector('[data-balance-help]').open=true;return;}
      if(!event.target.name?.startsWith('parameters.')||!event.target.name.endsWith('.name'))return;
      const index=Number(event.target.name.split('.')[1]);
      state.parameters[index].basis=SUBSTANCES.find(([name])=>name===event.target.value)?.[1]||'';
      render();
    });
    workspace.querySelector('[data-add]').onclick=()=>{state.parameters.push({name:'CSB',customName:'',basis:'CSB',inlet:'',outlet:'',target:''});render();};
    workspace.querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>{state.parameters.splice(Number(button.dataset.remove),1);render();});
    workspace.querySelector('[data-copy-helpers]').onclick=()=>{
      const candidates={water:state.common.flow,stock:state.current.tank,price:state.current.price,days:state.common.days,
        costUse:latest.actual===null?'':String(latest.actual),
        tankUse:latest.actual!==null&&parseNumber(state.current.density)>0?String(volumeForMass(latest.actual,parseNumber(state.current.density))):''};
      let copied=0;
      for(const [key,value] of Object.entries(candidates)){
        if(state.helpers[key]===''&&value!==''){
          state.helpers[key]=String(value).replace('.',',');
          if(key==='water')state.helpers.waterUnit='m³/d';
          copied++;
        }
      }
      render();workspace.querySelector('[data-general-help]').open=true;
      message(copied?'Vorhandene Werte in freie Felder übernommen.':'Keine passenden freien Felder oder vorhandenen Werte.');
    };
    const applyDosing=workspace.querySelector('[data-apply-dosing]');
    if(applyDosing)applyDosing.onclick=()=>{
      const selected=workspace.querySelector('[data-dosing-source]').value;
      if(selected===''||!dosings[Number(selected)])return message('Bitte eine Fällmitteldosierung auswählen.');
      if(!confirm('Produkt- und Dosierangaben einschließlich manueller Eingaben ersetzen?'))return;
      const data=dosingValues(dosings[Number(selected)]);
      Object.assign(state.current,{name:data.name,chemistry:data.chemistry,density:data.density,basis:'metal',saltPercent:'',metalPercent:'',fePercent:'',alPercent:''});
      state.consumption={value:data.consumption,unit:data.unit,flowBasis:''};
      for(const key of ['current.name','current.chemistry','current.density','consumption.value','consumption.unit'])delete state.origins[key];
      if(data.name)state.origins['current.name']=true;
      if(data.chemistry)state.origins['current.chemistry']=true;
      if(data.density)state.origins['current.density']=true;
      if(data.consumption!==''){state.origins['consumption.value']=true;state.origins['consumption.unit']=true;}
      render();
      message('Dosierangaben übernommen; Metallgehalte bitte anhand der Produktdaten ergänzen.');
    };
    workspace.querySelector('[data-reset]').onclick=()=>{state=initialState(plant);render();message('Eingaben zurückgesetzt; gespeicherte Modulstände bleiben erhalten.');};
    const save=()=>{
      if(!plant?.id)return message('Bitte zuerst eine Anlage auswählen.');
      update();
      if(latest.errors.length)return message('Bitte ungültige Eingaben vor dem Speichern korrigieren.');
      try{
        const payload=JSON.stringify({schemaVersion:1,plantId:String(plant.id),savedAt:new Date().toISOString(),inputs:state,results:latest});
        const key=storageKey(plant);
        localStorage.setItem(key,payload);
        if(localStorage.getItem(key)!==payload)throw new Error('Speicherprüfung fehlgeschlagen.');
        message('Modulstand lokal gespeichert.');
      }catch(error){console.error(error);message(`Modulstand konnte nicht gespeichert werden: ${error.message}`);}
    };
    workspace.querySelector('[data-save]').onclick=save;
    workspace.querySelector('[data-header-save]').onclick=save;
    workspace.querySelector('[data-module-back]').onclick=()=>{stopNavigation();onBack?.();};
    workspace.querySelector('[data-module-print]').onclick=()=>window.print();
    workspace.querySelector('[data-load]').onclick=()=>{
      if(!plant?.id)return message('Bitte zuerst eine Anlage auswählen.');
      try{
        const raw=localStorage.getItem(storageKey(plant));
        if(!raw)return message('Für diese Anlage ist kein Modulstand gespeichert.');
        const saved=JSON.parse(raw);
        const validGroups=['common','phosphorus','current','alternative','consumption','conditions','origins'].every(key=>saved.inputs?.[key]&&typeof saved.inputs[key]==='object'&&!Array.isArray(saved.inputs[key]))&&
          (saved.inputs?.helpers===undefined||saved.inputs.helpers&&typeof saved.inputs.helpers==='object'&&!Array.isArray(saved.inputs.helpers));
        if(saved.schemaVersion!==1||saved.plantId!==String(plant.id)||!validGroups||!Array.isArray(saved.inputs.parameters)||!Number.isFinite(Date.parse(saved.savedAt)))throw new Error('Unbekannter oder ungültiger Modulstand.');
        state={...saved.inputs,helpers:{...emptyHelpers,...saved.inputs.helpers},molarComparison:normalizeMolarState(saved.inputs.molarComparison,plant)};
        render();
        message(`Modulstand vom ${new Date(saved.savedAt).toLocaleString('de-DE')} geladen.`);
      }catch(error){console.error(error);message(`Modulstand konnte nicht geladen werden: ${error.message}`);}
    };
    update();
  };
  render();
}
