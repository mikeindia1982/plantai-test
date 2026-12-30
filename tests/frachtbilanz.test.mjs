import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {balanceParameter,consumptionKgDay,evaluateModule,evaluateHelpers,molarDetails,metalShares,productDemand,CHEMISTRIES} from '../js/frachtbilanz-core.js';
import {calculators} from '../js/calculators.js';
import {PRECIPITANTS,precipitationMetalDemand,precipitationSaltDetails} from '../js/chemistry.js';
import {number,money} from '../js/utils.js';
import {renderFrachtbilanz} from '../js/frachtbilanz-ui.js';

const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} ≠ ${expected}`);
const product={chemistry:'Eisen(III)-chlorid',basis:'salt',saltPercent:30,beta:1,safety:0,price:.4,density:1.2,hours:10};
const input=()=>({common:{flow:1000,days:365},phosphorus:{mode:'concentration',current:4,target:1},current:{...product},alternative:{},consumption:{value:40,unit:'kg/d'},conditions:{},parameters:[]});

test('independent balances use separate flows and preserve partial values',()=>{
  assert.deepEqual(balanceParameter({inlet:100,outlet:20},1000,800,365),{
    inlet:100,outlet:16,eliminated:84,efficiency:84,annualInlet:36500,annualOutlet:5840,annualEliminated:30660
  });
  const data=input();
  data.common.inletFlow=1000;data.common.outletFlow=800;
  data.parameters=[{name:'CSB',basis:'CSB',inlet:100,outlet:20},{name:'NH₄-N',basis:'N',inlet:25,outlet:null},{name:'Gesamtphosphor',basis:'P',inlet:0,outlet:0}];
  const result=evaluateModule(data);
  assert.equal(result.errors.length,0);
  assert.deepEqual(result.rows.map(row=>[row.inlet,row.outlet,row.eliminated,row.efficiency]),[[100,16,84,84],[25,null,null,null],[0,0,0,null]]);
  near(result.pLoad,2.4);
});

test('all supported chemistries calculate on explicit metal or salt bases',()=>{
  const expected=['Eisen(III)-chlorid','Eisen(II)-chlorid','Eisen(III)-sulfat','Eisen(III)-chloridsulfat','Eisen(II)-sulfat','Aluminiumsulfat','Polyaluminiumchlorid','Natriumaluminat','Eisen-Aluminium-Mischprodukt','Benutzerdefiniert'];
  assert.deepEqual(Object.keys(CHEMISTRIES),expected);
  for(const chemistry of expected){
    const mixture=chemistry==='Eisen-Aluminium-Mischprodukt'||chemistry==='Benutzerdefiniert';
    const result=productDemand(3,{chemistry,basis:'metal',metalPercent:10,fePercent:mixture?5:null,alPercent:mixture?5:null,beta:2,safety:0});
    assert.ok(result&&Number.isFinite(result.productKg),chemistry);
    const moles=result.feKg/55.845+result.alKg/26.9815385;
    near(moles,6/30.973762);
  }
  near(metalShares(product).fe,30*55.845/162.204);
  near(productDemand(3,product).productKg,(3/30.973762*162.204)/.3);
  for(const [chemistry,metalMass,saltMass,atoms] of [
    ['Eisen(III)-chlorid',55.845,162.204,1],['Eisen(II)-chlorid',55.845,126.751,1],
    ['Eisen(III)-sulfat',55.845,399.877,2],['Eisen(II)-sulfat',55.845,151.906,1],
    ['Aluminiumsulfat',26.9815385,342.151,2],['Natriumaluminat',26.9815385,81.970,1]
  ])near(productDemand(3,{...product,chemistry}).productKg,3/30.973762*saltMass/atoms/.3);
  const mixed=productDemand(3,{...product,chemistry:'Eisen-Aluminium-Mischprodukt',fePercent:5,alPercent:5});
  near(mixed.metalMass,mixed.feKg+mixed.alKg);
  const mixedDetails=molarDetails(3,{chemistry:'Eisen-Aluminium-Mischprodukt'},mixed);
  near(mixedDetails.feKmol+mixedDetails.alKmol,mixed.metalKmol);
  assert.match(mixedDetails.note,/keine eindeutige summenformel/i);
  assert.equal(productDemand(3,{...product,chemistry:'Eisen-Aluminium-Mischprodukt',fePercent:5,alPercent:null}),null);
  assert.equal(productDemand(3,{...product,chemistry:'Polyaluminiumchlorid'}),null);
});

test('consumption conversions require actual reference data',()=>{
  const context={density:1.25,hours:10,flow:1000,days:250};
  for(const [unit,value] of [['kg/d',100],['l/d',80],['l/h',8],['ml/m³',80],['t/a',25]])near(consumptionKgDay(value,unit,context),100);
  assert.equal(consumptionKgDay(80,'l/d',{}),null);
  assert.equal(consumptionKgDay(8,'l/h',{density:1.25}),null);
  assert.equal(consumptionKgDay(25,'t/a',{}),null);
  assert.equal(consumptionKgDay(0,'kg/d',{}),0);
});

test('specific consumption requires the correct flow basis when inlet and outlet differ',()=>{
  const data=input();
  data.common.inletFlow=1000;data.common.outletFlow=800;
  data.current.density=1.25;
  data.consumption={value:80,unit:'ml/m³'};
  let result=evaluateModule(data);
  assert.equal(result.actual,null);
  assert.match(result.warnings.join(' '),/Bezugsvolumenstrom/);
  for(const [flowBasis,expected] of [['inlet',100],['outlet',80],['common',100]]){
    data.consumption.flowBasis=flowBasis;
    near(evaluateModule(data).actual,expected);
  }
  delete data.consumption.flowBasis;
  data.common.inletFlow=800;
  near(evaluateModule(data).actual,80);
});

test('zero demand, invalid targets, comparison and missing prices are explicit',()=>{
  const data=input();
  data.alternative={chemistry:'Aluminiumsulfat',basis:'metal',metalPercent:5,beta:1,safety:0,price:.6,solidFactor:.1,acidFactor:2};
  data.current.solidFactor=.2;data.current.acidFactor=3;
  let r=evaluateModule(data);
  near(r.pLoad,3);
  near(r.currentDemand.productKg,3/30.973762*162.204/.3);
  near(r.alternativeDemand.productKg,3/30.973762*26.9815385/.05);
  near(r.difference,40-r.currentDemand.productKg);
  near(r.actualRatio,(40*(30*55.845/162.204)/100/55.845)/(3/30.973762));
  near(r.annualDifference,r.difference*365);
  near(r.beforeCost,16);
  near(r.afterCost,r.alternativeDemand.productKg*.6);
  near(r.annualSavings,(r.beforeCost-r.afterCost)*365);
  near(r.beforeSolids,8);near(r.afterAcid,r.alternativeDemand.productKg*2);
  data.alternative.price=null;
  r=evaluateModule(data);assert.equal(r.afterCost,null);assert.equal(r.costDifference,null);
  data.phosphorus.target=4;
  r=evaluateModule(data);assert.equal(r.pLoad,0);assert.equal(r.currentDemand.productKg,0);assert.equal(r.actualRatio,null);assert.equal(r.differencePercent,null);
  data.current.price=null;
  r=evaluateModule(data);assert.equal(r.currentSollCost,0);assert.equal(r.currentSollCost30,0);assert.equal(r.currentSollCost365,0);
  data.phosphorus.target=5;
  r=evaluateModule(data);assert.match(r.errors.join(' '),/Zielwert/);assert.equal(r.pLoad,null);
  data.phosphorus={mode:'load',load:0};
  r=evaluateModule(data);assert.equal(r.pLoad,0);assert.equal(r.currentDemand.productKg,0);
});

test('known plant product does not inherit incompatible default iron chemistry',t=>{
  const old=globalThis.localStorage;
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  const w=fakeWorkspace();
  renderFrachtbilanz(w,{id:'p',master:{name:'A'},parameters:{flow:'1000',pOut:'4',pTarget:'1'},dosingSystems:[{purpose:'precipitant',productName:'PAC'}]});
  assert.match(w.html,/value="Polyaluminiumchlorid" selected/);
  assert.match(w.html,/data-origin="current.chemistry"/);
  assert.doesNotMatch(w.querySelector('[data-module-results]').innerHTML,/Theoretischer Sollbedarf/);
  assert.match(w.querySelector('[data-module-results]').innerHTML,/Metallgehalte/);
});

test('only unambiguous dosing records and explicitly unit-labelled consumption are prefilled',t=>{
  const old=globalThis.localStorage;
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  const w=fakeWorkspace();
  const plant={id:'p',master:{name:'A'},parameters:{},dosingSystems:[{purpose:'precipitant',productName:'PAC',densityKgL:'1,2',consumption:'12,5 l/d'}]};
  renderFrachtbilanz(w,plant);
  assert.match(w.html,/name="consumption.value" value="12,5"/);
  assert.match(w.html,/value="l\/d" selected/);
  assert.match(w.html,/data-origin="consumption.value"/);
  plant.dosingSystems[0].consumption='12 pro Woche';
  renderFrachtbilanz(w,plant);
  assert.match(w.html,/name="consumption.value" value=""/);
  plant.dosingSystems.push({purpose:'precipitant',productName:'Eisen(III)-chlorid'});
  renderFrachtbilanz(w,plant);
  assert.match(w.html,/data-dosing-source/);
  assert.match(w.html,/value="" selected/);
  assert.doesNotMatch(w.html,/value="Eisen\(III\)-chlorid" selected/);
});

test('recommendations select defensible options, expose missing data and require trials',()=>{
  const data=input();
  data.conditions={goal:'P-Ablauf',ph:7,acidCapacity:3,oxidation:'oxidierend',separation:'Flocken',basicity:50};
  const a=evaluateModule(data),b=evaluateModule(data);
  assert.deepEqual(a.recommendations,b.recommendations);
  assert.match(a.recommendations.join(' '),/Aluminiumprodukt/);
  assert.match(a.recommendationMissing.join(' '),/alternatives Produkt/);
  assert.ok(a.recommendationMissing.includes('Preis des alternativen Produkts'));
  assert.ok(!a.recommendationMissing.includes('Preis des aktuellen Produkts'));
  for(const recommendation of a.recommendations)assert.match(recommendation,/Prüfoption:.*Labor- und Betriebsversuch/);
  assert.match(a.recommendations.join(' '),/Begründung.*pH.*Pufferung/);
  assert.match(a.recommendations.join(' '),/exakte pH-Prognose ist daraus nicht möglich/);
  data.current.chemistry='Eisen(II)-chlorid';
  data.alternative={chemistry:'Aluminiumsulfat',basis:'metal',metalPercent:5,beta:1,safety:0,price:.01};
  const comparison=evaluateModule(data);
  assert.match(comparison.recommendations.join(' '),/Aluminiumsulfat.*Begründung/);
  assert.match(comparison.recommendations.join(' '),/Fe\(II\).*Oxidation/);
  assert.match(comparison.recommendations.join(' '),/rechnerisch niedriger/);
  data.conditions.ph=6.5;data.conditions.oxidation='sauerstoffarm';data.conditions.separation='schlechte Flocken';
  const stressed=evaluateModule(data).recommendations.join(' ');
  assert.match(stressed,/Natriumaluminat.*sauren Bereich/);
  assert.match(stressed,/Fe\(III\)-Produkt.*Fe\(II\)-Produkt/);
  assert.match(stressed,/Polyaluminiumchlorid.*Abscheidung ist unzureichend/);
  data.conditions.ph=7;
  assert.doesNotMatch(evaluateModule(data).recommendations.join(' '),/sauren Bereich/);
  data.alternative.price=100;
  assert.match(evaluateModule(data).recommendations.join(' '),/rechnerisch höher/);
  data.phosphorus.target=data.phosphorus.current;
  data.alternative={};
  const zero=evaluateModule(data);
  assert.match(zero.recommendations.join(' '),/kein Wechselbedarf/);
  assert.doesNotMatch(zero.recommendations.join(' '),/andere Metallbasis/);
  data.phosphorus.target=null;data.conditions={};
  const incomplete=evaluateModule(data);
  assert.match(incomplete.recommendationMissing.join(' '),/P-Fracht/);
  assert.match(incomplete.recommendationMissing.join(' '),/pH/);
  assert.match(incomplete.recommendationMissing.join(' '),/Oxidationsbedingungen/);
  assert.doesNotMatch(JSON.stringify(evaluateModule({...data,common:{flow:1e308,days:365},phosphorus:{mode:'concentration',current:1e308,target:0}})),/NaN|Infinity|undefined|\$\{/);
});

function fakeWorkspace(){
  const workspace={};
  Object.defineProperty(workspace,'innerHTML',{set(html){
    this.html=html;
    const element=()=>({innerHTML:'',textContent:'',hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},querySelector(){return {value:''};}});
    this.nodes=new Map(['.fracht-nav','[data-module-form]','[data-module-results]','[data-module-message]','[data-balance-result]','[data-helper-results]','[data-molar-results]','[data-balance-help]','[data-general-help]','[data-copy-helpers]','[data-add]','[data-reset]','[data-save]','[data-load]','[data-header-save]','[data-module-back]','[data-module-print]'].map(key=>[key,element()]));
    this.removeButtons=Array.from(html.matchAll(/data-remove="(\d+)"/g),match=>({dataset:{remove:match[1]}}));
  }});
  workspace.querySelector=selector=>workspace.nodes.get(selector)||null;
  workspace.querySelectorAll=selector=>selector==='[data-remove]'?workspace.removeButtons:[];
  workspace.edit=(name,value)=>workspace.querySelector('[data-module-form]').listeners.input({target:{name,value}});
  return workspace;
}

test('module saves per plant and workspace, restores edits, and resets without deleting stored data',t=>{
  const old=globalThis.localStorage;
  const values=new Map();
  values.set('abwasser-plants-v07','existing plant data');
  globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  const plant={id:'demo-test',master:{name:'Test'},parameters:{flow:'1000',pOut:'4',pTarget:'1',precipitantPrice:'380'}};
  const w=fakeWorkspace();
  renderFrachtbilanz(w,plant);
  assert.match(w.html,/Aus Anlagenakte/);
  assert.match(w.html,/value="0,38"/);
  w.edit('common.flow','1200');
  w.querySelector('[data-add]').onclick();
  w.edit('parameters.0.inlet','100');
  w.edit('parameters.0.outlet','20');
  w.edit('common.days','365');
  w.edit('consumption.value','40');
  w.edit('alternative.chemistry','Aluminiumsulfat');
  w.edit('alternative.metalPercent','5');
  w.edit('alternative.price','0,60');
  w.edit('helpers.water','2400');
  w.edit('helpers.dose','250');
  w.edit('helpers.costUse','40');
  w.edit('helpers.price','0,38');
  assert.match(w.querySelector('[data-module-results]').innerHTML,/120 kg\/d/);
  w.querySelector('[data-header-save]').onclick();
  assert.match(w.querySelector('[data-module-message]').textContent,/gespeichert/);
  const key='vta-frachtbilanz-v1:production:demo-test';
  const saved=JSON.parse(values.get(key));
  assert.equal(saved.schemaVersion,1);
  assert.equal(saved.inputs.common.flow,'1200');
  assert.equal(saved.results.rows[0].inlet,120);
  assert.equal(saved.inputs.alternative.chemistry,'Aluminiumsulfat');
  assert.equal(saved.inputs.helpers.water,'2400');
  assert.equal(saved.results.helpers.dosing,25);
  near(saved.results.beforeCost,15.2);
  near(saved.results.afterCost,3.6/30.973762*26.9815385/.05*.6);
  near(saved.results.annualSavings,(saved.results.beforeCost-saved.results.afterCost)*365);
  assert.equal(values.get('abwasser-plants-v07'),'existing plant data');
  w.querySelector('[data-reset]').onclick();
  assert.match(w.html,/name="common.flow" value="1000"/);
  assert.equal(values.has(key),true);
  w.querySelector('[data-load]').onclick();
  assert.match(w.html,/name="common.flow" value="1200"/);
  assert.match(w.html,/name="helpers.water" value="2400"/);
  assert.match(w.querySelector('[data-helper-results]').innerHTML,/25 l\/h/);
  assert.match(w.querySelector('[data-helper-results]').innerHTML,/15,20/);
  assert.doesNotMatch(w.html,/data-origin="common.flow"/);
  assert.doesNotMatch(w.querySelector('[data-module-results]').innerHTML,/NaN|Infinity|undefined|\$\{/);
  values.set('vta-workspace-mode-v01','demo');
  w.querySelector('[data-load]').onclick();
  assert.match(w.querySelector('[data-module-message]').textContent,/kein Modulstand/);
});

test('helper prefill only fills empty fields and old saved module stands remain readable',t=>{
  const old=globalThis.localStorage,values=new Map();
  globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  const w=fakeWorkspace();
  renderFrachtbilanz(w,{id:'p',master:{name:'A'},parameters:{flow:'1200',precipitantPrice:'380'}});
  w.edit('helpers.water','999');
  w.querySelector('[data-copy-helpers]').onclick();
  assert.match(w.html,/name="helpers.water" value="999"/);
  assert.match(w.html,/name="helpers.price" value="0,38"/);
  w.querySelector('[data-save]').onclick();
  const key='vta-frachtbilanz-v1:production:p',saved=JSON.parse(values.get(key));
  delete saved.inputs.helpers;
  values.set(key,JSON.stringify(saved));
  w.querySelector('[data-load]').onclick();
  assert.match(w.html,/name="helpers.water" value=""/);
  assert.match(w.querySelector('[data-module-message]').textContent,/geladen/);
});

test('module header actions and section navigation remain available after rerender',t=>{
  const old=globalThis.localStorage;
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  let back=0;
  const w=fakeWorkspace();
  renderFrachtbilanz(w,{id:'p',master:{name:'Testanlage'},parameters:{}},{onBack:()=>back++});
  for(const id of ['datengrundlage','bilanz','faellmittel','soll-ist','vergleich','zusammenfassung']){
    assert.ok(w.html.includes(`href="#fracht-${id}"`));
    assert.ok(w.html.includes(`id="fracht-${id}"`));
  }
  assert.match(w.html,/Aktive Anlage: Testanlage/);
  w.querySelector('[data-reset]').onclick();
  w.querySelector('[data-module-back]').onclick();
  assert.equal(back,1);
});

test('incomplete module results explain what is needed and origins use the same badge',t=>{
  const old=globalThis.localStorage;
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  const w=fakeWorkspace();
  renderFrachtbilanz(w,{id:'p',master:{name:'A'},parameters:{flow:'1000'}});
  const results=w.querySelector('[data-module-results]').innerHTML;
  assert.match(results,/Ablaufwert, Zielwert und Ablaufmenge/);
  assert.match(results,/Für die Abweichung/);
  assert.match(results,/Für einen Vergleich/);
  assert.match(results,/Für eine umfassendere Bewertung fehlen/);
  assert.match(w.html,/class="button secondary" data-add/);
  assert.match(w.html,/class="fracht-origin" data-origin="common.flow"/);
  assert.match(w.html,/class="fracht-origin">Aus Anlagenakte/);
});

test('daily load retains the four decimal places of the replaced calculator',t=>{
  const old=globalThis.localStorage;
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});
  const w=fakeWorkspace();
  renderFrachtbilanz(w,{id:'p',master:{name:'A'},parameters:{flow:'1'}});
  w.querySelector('[data-add]').onclick();
  w.edit('parameters.0.inlet','0,1');
  assert.match(w.querySelector('[data-module-results]').innerHTML,/0,0001 kg\/d/);
});

test('offline cache and responsive module layout are present',async()=>{
  const [worker,css]=await Promise.all(['service-worker.js','styles.css'].map(path=>readFile(new URL(`../${path}`,import.meta.url),'utf8')));
  for(const path of ['js/frachtbilanz-ui.js?v=0.12.1-r24-molar-comparison','js/frachtbilanz-core.js'])assert.ok(worker.includes(`"./${path}"`));
  assert.match(css,/@container \(min-width:820px\)/);
});

test('compact helpers match the previous calculators including zero and invalid denominators',()=>{
  const old=id=>calculators.find(item=>item.id===id);
  let r=evaluateHelpers({balanceMode:'load',flow:1200,concentration:75,water:2400,waterUnit:'m³/d',dose:250,stock:1000,tankUse:40,costUse:40,price:.38,days:250});
  near(r.balance,old('load').calculate({q:1200,c:75}));
  near(r.dosing,old('dose').calculate({q:100,d:250}));
  near(r.tank,old('tank').calculate({stock:1000,use:40}));
  for(const [key,period] of [['costDay','Tag'],['cost30','30 Tage'],['cost365','365 Tage']])near(r[key],old('cost').calculate({use:40,price:.38,period}));
  assert.equal(number(r.dosing,3),number(old('dose').calculate({q:100,d:250}),3));
  assert.equal(number(r.tank,1),number(old('tank').calculate({stock:1000,use:40}),1));
  assert.equal(money(r.cost365),money(old('cost').calculate({use:40,price:.38,period:'365 Tage'})));
  near(r.costDays,3800);
  r=evaluateHelpers({balanceMode:'concentration',flow:1200,load:90,water:100,waterUnit:'m³/h',dose:250});
  near(r.balance,old('concentration').calculate({b:90,q:1200}));near(r.dosing,25);
  assert.equal(number(r.balance,3),number(old('concentration').calculate({b:90,q:1200}),3));
  near(evaluateHelpers({balanceMode:'flow',concentration:75,load:90}).balance,1200);
  assert.equal(evaluateHelpers({balanceMode:'load',flow:0,concentration:75}).balance,0);
  for(const h of [{balanceMode:'concentration',flow:0,load:0},{balanceMode:'flow',concentration:0,load:0},{stock:1,tankUse:0}]){
    const invalid=evaluateHelpers(h);assert.ok(invalid.errors.length);assert.doesNotMatch(JSON.stringify(invalid),/NaN|Infinity|undefined/);
  }
});

test('molar details match legacy chemistry for every legacy product',()=>{
  for(const [name,old] of Object.entries(PRECIPITANTS)){
    const chemistry=name==='Polyaluminiumchlorid (PAC)'?'Polyaluminiumchlorid':name;
    const p={chemistry,basis:'metal',metalPercent:old.metalShare,fePercent:old.metal==='Fe'?old.metalShare:0,alPercent:old.metal==='Al'?old.metalShare:0,beta:1.8,safety:10};
    const demand=productDemand(3,p),legacy=precipitationMetalDemand(3,p.beta,p.safety,old.metal,old.metalShare);
    assert.equal(demand.productKg,legacy.productKg);
    const details=molarDetails(3,p,demand),salt=precipitationSaltDetails(legacy.metalKmol,old.metal,old);
    assert.equal(details.formula,old.formula);
    assert.equal(details.molarMass,old.molarMass);
    near(details.pKmol,legacy.pKmol);
    assert.equal(old.metal==='Fe'?details.feKmol:details.alKmol,legacy.metalKmol);
    for(const key of ['saltKmol','pureSaltMass','chloride','sulfate','sodium']){
      if(salt[key]===null)assert.equal(details[key]??null,null,`${name} ${key}`);
      else near(details[key],salt[key]);
    }
    if(salt.pureSaltMass===null)assert.match(details.note,/keine eindeutige summenformel/i);
  }
});
