import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {calculators} from '../js/calculators.js';
import {prefillValuesForCalculator} from '../js/calculation-prefill.js';
import {calculateInfluentDose} from '../js/influent-dosing-calculator.js';
import {parsePlantSnapshot,assertPlantRevision,writePlantSnapshot,PlantStorageError} from '../js/services/plant-storage.js';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('procedure engineering is the central calculator entry',async()=>{
  const html=await read('index.html');
  assert.match(html,/data-primary-view="calculators"[^>]*>[\s\S]*?<strong>Verfahrenstechnik<\/strong>/);
});

test('plant record exposes procedure engineering with all calculator groups',async()=>{
  const app=await read('js/app.js');
  assert.match(app,/\["process-engineering","Fachrechner","calculator"\]/);
  assert.match(app,/renderPlantProcessEngineeringPage/);
  for(const id of ['load','loading','precipitation','influent-dosing','dw-throughput','dw-compare']){
    assert.ok(app.includes(`"${id}"`),id);
  }
  assert.match(app,/data-process-calculator/);
  assert.match(app,/group\.ids\.filter\(id=>!replacedCalculators\.has\(id\)\)/);
  assert.match(app,/Datenbasis dieser Anlage/);
});

async function calculatorHarness(t,plant){
  const app=await read('js/app.js');
  const start=app.indexOf('function selectCalculator(id){');
  const end=app.indexOf('function quickCard(',start);
  assert.ok(start>=0&&end>start,'calculator integration functions are present');

  const element=()=>({
    _value:'',get value(){return this._value;},set value(value){this._value=String(value);},
    dataset:{},classList:{add(){},remove(){}},children:[],listeners:new Map(),
    addEventListener(type,listener,options){
      const listeners=this.listeners.get(type)||[];
      listeners.push({listener,once:options?.once});
      this.listeners.set(type,listeners);
    },
    trigger(type){
      const listeners=this.listeners.get(type)||[];
      this.listeners.set(type,listeners.filter(item=>!item.once));
      for(const {listener} of listeners)listener({target:this,preventDefault(){}});
    },
    closest(){return this;},
    querySelector(selector){return this.children.find(child=>`.${child.className}`===selector)||null;},
    append(child){this.children.push(child);child.parentNode=this;},
    remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(child=>child!==this);this.parentNode=null;}
  });
  const ui=new Map();
  const workspace={
    elements:new Map(),
    set innerHTML(html){
      this.html=html;
      this.elements=new Map();
      for(const match of html.matchAll(/id="([^"]+)"/g))this.elements.set(`#${match[1]}`,element());
      for(const match of html.matchAll(/<input id="([^"]+)"[^>]*value="([^"]*)"/g)){
        this.elements.get(`#${match[1]}`).value=match[2];
      }
      for(const match of html.matchAll(/<select id="([^"]+)">([\s\S]*?)<\/select>/g)){
        this.elements.get(`#${match[1]}`).value=match[2].match(/<option (?:selected)?>([^<]*)<\/option>/)?.[1]||'';
      }
      const influentForm=this.elements.get('#influentDosingForm');
      if(influentForm){
        influentForm.elements={};
        for(const match of html.matchAll(/<input name="([^"]+)"([^>]*)>/g)){
          if(influentForm.elements[match[1]])continue;
          const input=element();
          input.value=match[2].match(/value="([^"]*)"/)?.[1]||'';
          input.defaultValue=input.value;
          influentForm.elements[match[1]]=input;
        }
        influentForm.elements.basis=element();
        influentForm.elements.basis.value='product';
        influentForm.elements.basis.defaultValue='product';
        influentForm.elements.productId=element();
        influentForm.elements.productId.defaultValue='';
      }
      this.header={insertAdjacentElement:(_,box)=>{this.box=box;}};
    },
    querySelector(selector){return selector==='h2'?this.header:this.elements.get(selector)||null;}
  };
  const document={
    querySelector(selector){
      if(workspace.elements.has(selector))return workspace.elements.get(selector);
      if(!ui.has(selector))ui.set(selector,element());
      return ui.get(selector);
    },
    createElement(tag){
      if(tag==='small')return element();
      const controls=new Map([
        ['[data-prefill-repeat]',element()],
        ['[data-prefill-open]',element()],
        ['span',element()]
      ]);
      return {querySelector:selector=>controls.get(selector)};
    }
  };
  const originals={document:globalThis.document,localStorage:globalThis.localStorage,sessionStorage:globalThis.sessionStorage,FormData:globalThis.FormData};
  globalThis.document=document;
  const storage=new Map([
    ['abwasser-plants-v07',JSON.stringify(plant?[{...plant,id:'test-plant'}]:[])],
    ['abwasser-active-plant-v07',plant?'test-plant':'']
  ]);
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  globalThis.sessionStorage={getItem:()=>null,removeItem(){}};
  globalThis.FormData=class {
    constructor(form){this.form=form;}
    entries(){return Object.entries(this.form.elements).map(([name,input])=>[name,input.value])[Symbol.iterator]();}
  };
  t.after(()=>{
    for(const [key,value] of Object.entries(originals)){
      if(value===undefined)delete globalThis[key];
      else globalThis[key]=value;
    }
  });
  const context={
    calculators,prefillValuesForCalculator,workspace,document,
    CSS:{escape:value=>value},
    state:{recent:[]},localStorage:{setItem(){}},STORAGE_RECENT:'recent',
    categoryMeta:{},setView(){},setBreadcrumb(){},renderCards(){},renderCategoryMenu(){},
    $:selector=>document.querySelector(selector),activePlant:()=>plant,esc:value=>value,
    showPlantDashboard(){},innerWidth:1200
  };
  runInNewContext(app.slice(start,end),context);
  return {open:id=>context.selectCalculator(id),workspace};
}

test('model assumptions and important units are visible before calculation',async t=>{
  const {open,workspace}=await calculatorHarness(t,null);
  const expected={
    'sludge-age':[/gesamten täglichen Feststoffaustrag/,/kg TS\/d/],
    precipitation:[/Pges-Differenz, Molverhältnis und Produktdaten anlagenbezogen validieren/,/mol\/mol/,/mg P\/l/],
    'influent-dosing':[/Wasserbasis/,/1 ppm = 1 mg\/l = 1 g\/m³/,/„Wirkstoff“ sind dies mg\/l Wirkstoff/,/„Handelsprodukt“ mg\/l Produkt/],
    'dw-throughput':[/Massenkonzentration in kg TS\/m³, numerisch gleich g TS\/l/],
    'dw-retention':[/Zusammengehörige Ströme und Probenahmezeitpunkte verwenden/,/kg\/m³/],
    'dw-polymer':[/kg Wirksubstanz je Mg Trockensubstanz/,/kg WS\/Mg TS/],
    'dw-disposal':[/Tagesmasse und Entsorgungstage müssen dieselbe zeitliche Basis haben/,/d\/a/],
    'dw-compare':[/konstante Feststofffracht und ein konstanter Feststoffabscheidegrad angenommen/,/Mg TS\/a/]
  };
  for(const [id,patterns] of Object.entries(expected)){
    open(id);
    for(const pattern of patterns)assert.match(workspace.html,pattern,id);
  }
});

test('opening a calculator replaces defaults with plant values; manual prefill preserves edits',async t=>{
  const plant={master:{name:'Testanlage'},parameters:{flow:'2400',pOut:'1,8',pTarget:'0,8',precipitantPrice:'380'}};
  const {open,workspace}=await calculatorHarness(t,plant);
  open('precipitation');
  const field=id=>workspace.querySelector(`#field-${id}`);
  assert.equal(field('price').value,'0,38');
  assert.equal(field('price').dataset.plantSource,'precipitantPrice');
  assert.equal(field('pCurrent').value,'1,8');
  assert.match(workspace.box.innerHTML,/€\/t → €\/kg/);
  assert.equal(field('price').querySelector('.plant-price-source').textContent,'Aus Anlagenakte: 380 €/t → 0,38 €/kg');

  field('price').value='0,42';
  field('price').trigger('input');
  assert.equal(field('price').querySelector('.plant-price-source'),null);
  field('pCurrent').value=' ';
  field('pTarget').value='0';
  workspace.box.querySelector('[data-prefill-repeat]').onclick();
  assert.equal(field('price').value,'0,42');
  assert.equal(field('pCurrent').value,'1,8');
  assert.equal(field('pTarget').value,'0');
  field('price').value='';
  field('price').trigger('input');
  workspace.box.querySelector('[data-prefill-repeat]').onclick();
  assert.equal(field('price').value,'0,38');
  assert.equal(field('price').querySelector('.plant-price-source').textContent,'Aus Anlagenakte: 380 €/t → 0,38 €/kg');
});

test('reset restores active plant values and the price conversion after manual edits',async t=>{
  const plant={master:{name:'Testanlage'},parameters:{flow:'2400',pOut:'1.8',pTarget:'0.8',precipitantPrice:'380'}};
  const {open,workspace}=await calculatorHarness(t,plant);
  open('precipitation');
  const field=id=>workspace.querySelector(`#field-${id}`);
  field('price').value='0,75';
  field('price').trigger('input');
  field('q').value='900';
  assert.equal(field('price').value,'0,75');
  workspace.querySelector('#resetForm').onclick();
  assert.equal(field('price').value,'0,38');
  assert.equal(field('q').value,'2400');
  assert.equal(field('price').querySelector('.plant-price-source').textContent,'Aus Anlagenakte: 380 €/t → 0,38 €/kg');
  field('price').value='1';
  workspace.querySelector('#resetForm').onclick();
  assert.equal(field('price').value,'0,38');
});

test('precipitation results name the selected metal and retain amount calculations without a price',async t=>{
  const plant={master:{name:'Testanlage'},parameters:{flow:'2400',pOut:'1.8',pTarget:'0.8',precipitantPrice:'380'}};
  const {open,workspace}=await calculatorHarness(t,plant);
  open('precipitation');
  const field=id=>workspace.querySelector(`#field-${id}`);
  const submit=()=>workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
  const result=()=>workspace.querySelector('#result').innerHTML;
  const warning='Die Mengenberechnung ist vollständig. Für die Kostenberechnung ist noch ein Produktpreis erforderlich.';

  submit();
  assert.match(result(),/<td>Stoffmenge Fe<\/td>/);
  assert.doesNotMatch(result(),/Stoffmenge \$\{v\.metal\}/);
  assert.doesNotMatch(result(),/Für die Kostenberechnung ist noch ein Produktpreis erforderlich/);
  assert.match(result(),/Kosten pro Tag/);
  const amounts=result().match(/<section class="result-hero">[\s\S]*?<\/section>/)[0];
  for(const price of ['0','','   ']){
    field('price').value=price;
    submit();
    assert.ok(result().includes(warning));
    assert.equal(result().match(/<section class="result-hero">[\s\S]*?<\/section>/)[0],amounts);
    assert.doesNotMatch(result(),/Kosten pro Tag/);
  }
  field('price').value='-1';
  workspace.querySelector('#result').innerHTML='';
  submit();
  assert.equal(result(),'');
  assert.equal(workspace.querySelector('#error-price').textContent,'Bitte gültigen Wert eingeben.');

  field('price').value='0,38';
  field('product').value='Aluminiumsulfat';
  field('product').trigger('change');
  submit();
  assert.match(result(),/<td>Stoffmenge Al<\/td>/);
  assert.doesNotMatch(result(),/<td>Stoffmenge Fe<\/td>/);
});

test('a plant without a precipitant price permits the amount calculation',async t=>{
  const plant={master:{name:'Testanlage'},parameters:{flow:'2400',pOut:'1.8',pTarget:'0.8'}};
  const {open,workspace}=await calculatorHarness(t,plant);
  open('precipitation');
  assert.equal(workspace.querySelector('#field-price').value,'0');
  assert.equal(workspace.querySelector('#field-price').querySelector('.plant-price-source'),null);
  workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
  const result=workspace.querySelector('#result').innerHTML;
  assert.match(result,/Erforderlicher Bedarf des Handelsproduktes/);
  assert.ok(result.includes('Die Mengenberechnung ist vollständig. Für die Kostenberechnung ist noch ein Produktpreis erforderlich.'));
});

test('opening dewatering calculators replaces defaults only for available plant values',async t=>{
  const plant={master:{name:'Testanlage'},parameters:{retention:'98',cakeTs:'',operatingDays:'300'}};
  const {open,workspace}=await calculatorHarness(t,plant);
  open('dw-throughput');
  assert.equal(workspace.querySelector('#field-days').value,'300');
  open('dw-cake');
  assert.equal(workspace.querySelector('#field-retention').value,'98');
  assert.equal(workspace.querySelector('#field-days').value,'300');
  assert.equal(workspace.querySelector('#field-cakeTs').value,'25');
});

async function builtInDemoHarness(storedPlants){
  const app=await read('js/app.js');
  assert.match(app,/const BUILT_IN_DEMO_PLANT_ID="vta-demo-plant-001";/);
  const start=app.indexOf('function createBuiltInDemoPlant(){');
  const end=app.indexOf('const defaultEmployeeProfile=',start);
  const guardStart=app.indexOf('function requireWritablePlants(){');
  const guardEnd=app.indexOf('function hydrateStoredPlant(',guardStart);
  const saveStart=app.indexOf('function savePlants(');
  const saveEnd=app.indexOf('function activePlant()',saveStart);
  assert.ok(start>=0&&end>start&&guardStart>=0&&guardEnd>guardStart&&saveStart>=0&&saveEnd>saveStart);
  const storage=new Map([['plants',JSON.stringify(storedPlants)]]);
  let writes=0;
  const context={
    BUILT_IN_DEMO_PLANT_ID:'vta-demo-plant-001',
    STORAGE_PLANTS:'plants',STORAGE_BACKUP:'backup',STORAGE_ACTIVE_PLANT:'active',
    plants:structuredClone(storedPlants),activePlantId:'',
    loadedPlantPayload:storage.get('plants'),plantStorageReadError:null,
    parsePlantSnapshot,assertPlantRevision,writePlantSnapshot,PlantStorageError,
    localStorage:{
      getItem:key=>storage.get(key)??null,
      setItem(key,value){storage.set(key,value);writes++;},
      removeItem:key=>storage.delete(key)
    },
    normalizePlant:value=>value,makeId:()=> 'test-id',isoDateOffset:()=> '2026-01-01',
    pad2:value=>String(value).padStart(2,'0'),renderPlantSelector(){},
    alert:message=>{throw new Error(message);},console
  };
  runInNewContext(app.slice(start,end)+app.slice(guardStart,guardEnd)+app.slice(saveStart,saveEnd),context);
  return {context,storage,get writes(){return writes;}};
}

test('built-in demo plant supplies calculator values without changing saved user plants',async t=>{
  const userPlant={id:'user-plant',parameters:{precipitantPrice:'',flow:'123'},custom:'unchanged'};
  const harness=await builtInDemoHarness([userPlant]);
  harness.context.plants[0].custom='normalized in memory';
  harness.context.ensureBuiltInDemoPlant();
  const [storedUser,demo]=JSON.parse(harness.storage.get('plants'));
  assert.deepEqual(storedUser,userPlant);
  assert.equal(demo.id,'vta-demo-plant-001');
  assert.equal(demo.master.name,'VTA Testanlage Musterstadt');
  assert.deepEqual(demo.parameters,{
    flow:'2400',pOut:'1.8',pTarget:'0.8',basinVolume:'4800',mlss:'3.5',svi:'110',sludgeFlow:'55',sludgeTs:'8',
    bodIn:'180',codIn:'420',biodegradableCod:'280',nitrogenIn:'32',phosphorusIn:'5.2',effluentSolids:'8',cakeTs:'25',polymer:'7',precipitantPrice:'380'
  });
  const {open,workspace}=await calculatorHarness(t,demo);
  open('precipitation');
  assert.equal(workspace.querySelector('#field-price').value,'0,38');
});

test('existing built-in demo price is filled only when empty, preserving other saved plants',async t=>{
  const userPlant={id:'user-plant',parameters:{precipitantPrice:''},custom:'unchanged'};
  const demo={id:'vta-demo-plant-001',master:{name:'VTA Testanlage Musterstadt'},parameters:{flow:'123',precipitantPrice:'  '},custom:'kept'};
  const harness=await builtInDemoHarness([userPlant,demo]);
  harness.context.plants[0].custom='normalized in memory';
  harness.context.ensureBuiltInDemoPlant();
  const [storedUser,storedDemo]=JSON.parse(harness.storage.get('plants'));
  assert.deepEqual(storedUser,userPlant);
  assert.equal(storedDemo.parameters.flow,'123');
  assert.equal(storedDemo.parameters.precipitantPrice,'380');
  assert.equal(storedDemo.parameters.basinVolume,'4800');
  assert.equal(storedDemo.custom,'kept');
  const writes=harness.writes;
  harness.context.ensureBuiltInDemoPlant();
  assert.equal(harness.writes,writes);
  const {open,workspace}=await calculatorHarness(t,harness.context.plants[1]);
  open('precipitation');
  assert.equal(workspace.querySelector('#field-price').value,'0,38');
});

test('missing demo parameters are repaired and existing prices are retained',async()=>{
  for(const parameters of [undefined,{}, {precipitantPrice:null}, {precipitantPrice:''}]){
    const missing=await builtInDemoHarness([{id:'vta-demo-plant-001',parameters}]);
    missing.context.ensureBuiltInDemoPlant();
    assert.equal(JSON.parse(missing.storage.get('plants'))[0].parameters.precipitantPrice,'380');
  }
  for(const price of ['0','0.38','420',0]){
    const stored=[{id:'vta-demo-plant-001',parameters:{precipitantPrice:price}}];
    const harness=await builtInDemoHarness(stored);
    harness.context.ensureBuiltInDemoPlant();
    const repaired=JSON.parse(harness.storage.get('plants'))[0];
    assert.equal(repaired.parameters.precipitantPrice,price);
    assert.equal(repaired.parameters.basinVolume,'4800');
    assert.equal(harness.writes,2);
  }
});

const calculatorCases={
  precipitation:{values:{q:'2400',pCurrent:'1.8',pTarget:'0.8',hours:'24',density:'1.42',metalShare:'13.7',ratio:'1.8',safety:'10',price:'0.38'},unit:/kg\/d|l\/d/},
  'influent-dosing':{values:{q:'2400',ppm:'15',density:'1.25',activeContent:'40',hours:'24'},unit:/kg\/d|L\/d/},
  'dw-throughput':{values:{flow:'12',ts:'28',hours:'8',days:'250'},unit:/kg TS\/h/},
  'dw-cake':{values:{tsLoad:'1000',retention:'95',cakeTs:'25',days:'250'},unit:/t\/d/},
  'dw-retention':{values:{feedFlow:'12',feedTs:'28',liquidFlow:'10',liquidTs:'1'},unit:/%/},
  'dw-polymer':{values:{tsHour:'100',dose:'7',active:'100',density:'1',hours:'8',days:'250',price:'2'},unit:/kg\/h/},
  'dw-disposal':{values:{cakeDay:'10',days:'250',disposalPrice:'115',transportPrice:'25',fixed:'500'},unit:/€|t\/a/},
  'dw-compare':{values:{tsAnnual:'1000',retention:'95',disposal:'115',polyActive:'100',polyPrice:'2',cakeBefore:'25',doseBefore:'7',cakeAfter:'30',doseAfter:'6'},unit:/€|t\/a/},
  load:{values:{q:'2400',c:'10'},unit:/kg\/d/},
  concentration:{values:{b:'24',q:'2400'},unit:/mg\/l/},
  loading:{values:{b:'100',v:'5000',ts:'3.5'},unit:/kg BSB₅\/\(kg TS·d\)/},
  'sludge-age':{values:{inventory:'10000',withdrawal:'500'},unit:/>20 d</},
  svi:{values:{sv:'300',ts:'3'},unit:/ml\/g/},
  hrt:{values:{v:'5000',q:'2400'},unit:/>50 h</},
  dose:{values:{q:'100',d:'15'},unit:/l\/h/},
  tank:{values:{stock:'10000',use:'500'},unit:/>20 d</},
  cost:{values:{use:'500',price:'0.38'},unit:/€/}
};

test('all 17 process calculators render, calculate, reset and validate input',async t=>{
  assert.equal(calculators.length,17);
  assert.deepEqual(new Set(calculators.map(item=>item.id)),new Set(Object.keys(calculatorCases)));
  const plant={master:{name:'Testanlage'},parameters:{
    flow:'2400',pOut:'1.8',pTarget:'0.8',basinVolume:'5000',mlss:'3.5',
    sludgeFlow:'12',sludgeTs:'28',cakeTs:'25',retention:'95',polymer:'7',
    disposalPrice:'115',precipitantPrice:'380',operatingDays:'250'
  }};
  for(const calculator of calculators)await t.test(calculator.name,async t=>{
    const {open,workspace}=await calculatorHarness(t,plant);
    open(calculator.id);
    assert.ok(workspace.html.includes(`<h2>${calculator.name}</h2>`));
    assert.doesNotMatch(workspace.html,/NaN|Infinity|undefined|\$\{/);
    const custom=calculator.id==='influent-dosing';
    const form=workspace.querySelector(custom?'#influentDosingForm':'#calculatorForm');
    const result=()=>workspace.querySelector(custom?'#influentDoseResult':'#result');
    assert.ok(form);
    assert.match(workspace.html,/Zurücksetzen/);
    const inputs=custom?form.elements:Object.fromEntries([...workspace.elements]
      .filter(([selector])=>selector.startsWith('#field-'))
      .map(([selector,input])=>[selector.slice('#field-'.length),input]));
    const testCase=calculatorCases[calculator.id];
    if(!custom){
      const numericFields=[...workspace.html.matchAll(/<input id="field-([^"]+)"/g)].map(match=>match[1]).sort();
      assert.deepEqual(numericFields,Object.keys(testCase.values).sort(),'every numeric input has a test value');
    }else{
      const required=[...workspace.html.matchAll(/<input name="([^"]+)"[^>]*\brequired\b/g)].map(match=>match[1]);
      assert.deepEqual(required.sort(),['hours','ppm','q']);
      for(const field of required)assert.ok(Object.hasOwn(testCase.values,field),`${field} has a test value`);
    }
    const prefill=custom?[{fieldId:'q',value:2400}]:prefillValuesForCalculator(calculator.id,plant);
    for(const entry of prefill){
      assert.equal(inputs[entry.fieldId].value,String(entry.value).replace('.',','),`${entry.fieldId} initially prefilled`);
    }
    const initialValues=Object.fromEntries(Object.keys(testCase.values).map(id=>[id,inputs[id].value]));
    for(const [id,value] of Object.entries(testCase.values)){
      assert.ok(inputs[id],`${id} field is rendered`);
      inputs[id].value=value;
    }
    const submit=()=>{
      if(custom)form.trigger('submit');
      else form.onsubmit({preventDefault(){}});
    };
    submit();
    assert.ok(result().innerHTML,`${calculator.id}: result is rendered`);
    assert.doesNotMatch(result().innerHTML,/NaN|Infinity|∞|undefined|\$\{/);
    assert.match(result().innerHTML,testCase.unit);

    for(const entry of prefill)inputs[entry.fieldId].value='999';
    if(custom){
      form.trigger('reset');
      for(const input of Object.values(form.elements))input.value=input.defaultValue;
      await new Promise(resolve=>setTimeout(resolve,5));
    }else workspace.querySelector('#resetForm').onclick();
    const resetInputs=custom?form.elements:Object.fromEntries([...workspace.elements]
      .filter(([selector])=>selector.startsWith('#field-'))
      .map(([selector,input])=>[selector.slice('#field-'.length),input]));
    for(const entry of prefill){
      assert.equal(resetInputs[entry.fieldId].value,String(entry.value).replace('.',','),`${entry.fieldId} restored`);
    }
    for(const [id,value] of Object.entries(initialValues))assert.equal(resetInputs[id].value,value,`${id} reset`);
    if(!custom)assert.ok(!result().innerHTML,'reset clears the result');
    const invalidId=Object.keys(testCase.values)[0];
    for(const [id,value] of Object.entries(testCase.values))resetInputs[id].value=value;
    resetInputs[invalidId].value='-1';
    result().innerHTML='';
    if(custom)form.trigger('submit');
    else workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
    if(custom)assert.match(result().innerHTML,/Bitte|muss/);
    else assert.match(workspace.querySelector(`#error-${invalidId}`).textContent,/Bitte gültigen Wert/);
  });
});

test('missing optional prices do not prevent quantity calculations',async t=>{
  const plant={master:{name:'Testanlage'},parameters:{}};
  for(const [id,prices] of Object.entries({
    precipitation:['price'],
    'dw-polymer':['price'],
    'dw-disposal':['disposalPrice','transportPrice'],
    'dw-compare':['disposal','polyPrice']
  }))await t.test(id,async t=>{
    const {open,workspace}=await calculatorHarness(t,plant);
    open(id);
    for(const [field,value] of Object.entries(calculatorCases[id].values)){
      workspace.querySelector(`#field-${field}`).value=value;
    }
    for(const missing of [...prices.map(price=>[price]),prices]){
      for(const price of prices)workspace.querySelector(`#field-${price}`).value=calculatorCases[id].values[price];
      for(const price of missing)workspace.querySelector(`#field-${price}`).value='';
      workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
      const result=workspace.querySelector('#result').innerHTML;
      assert.ok(result,'quantity result is present');
      assert.doesNotMatch(result,/NaN|Infinity|∞|undefined|\$\{/);
      assert.match(result,/kg\/h|kg\/d|l\/d|t\/a/);
      assert.match(result,/preis/i);
      assert.match(result,/erforderlich|fehlt|fehlen/);
      assert.doesNotMatch(result,/Gesamtkosten|Nettoveränderung|Kosten pro Stunde/);
    }
    const invalid=prices[0];
    workspace.querySelector(`#field-${invalid}`).value='-1';
    workspace.querySelector('#result').innerHTML='';
    workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
    assert.match(workspace.querySelector(`#error-${invalid}`).textContent,/Bitte gültigen Wert/);
    assert.equal(workspace.querySelector('#result').innerHTML,'');
  });
});

test('zero feed solids cannot produce a non-finite retention result',async t=>{
  const {open,workspace}=await calculatorHarness(t,{master:{name:'Testanlage'},parameters:{}});
  open('dw-retention');
  for(const [field,value] of Object.entries(calculatorCases['dw-retention'].values)){
    workspace.querySelector(`#field-${field}`).value=value;
  }
  workspace.querySelector('#field-feedTs').value='0';
  workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
  assert.match(workspace.querySelector('#error-feedTs').textContent,/Bitte gültigen Wert/);
  assert.ok(!workspace.querySelector('#result').innerHTML);
});

test('comparison describes an increase in dewatered sludge as more, not less',async t=>{
  const {open,workspace}=await calculatorHarness(t,{master:{name:'Testanlage'},parameters:{}});
  open('dw-compare');
  for(const [field,value] of Object.entries(calculatorCases['dw-compare'].values)){
    workspace.querySelector(`#field-${field}`).value=value;
  }
  workspace.querySelector('#field-cakeAfter').value='20';
  workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
  assert.match(workspace.querySelector('#result').innerHTML,/t\/a mehr entwässerter Schlamm/);
});

const referenceCases={
  load:{values:{q:1000,c:50},result:[50,0.00005]},
  concentration:{values:{b:50,q:1000},result:[50,0.0005]},
  loading:{values:{b:100,v:1000,ts:4},result:[0.025,0.00005]},
  'sludge-age':{values:{inventory:10000,withdrawal:500},result:[20,0.005]},
  svi:{values:{sv:300,ts:3},result:[100,0.05]},
  hrt:{values:{v:500,q:1000},result:[12,0.005]},
  dose:{values:{q:100,d:15},result:[1.5,0.0005]},
  tank:{values:{stock:10000,use:500},result:[20,0.05]},
  cost:{values:{use:100,price:0.4,period:'365 Tage'},result:[14600,0.005]},
  precipitation:{
    values:{q:1000,pCurrent:4,pTarget:1,hours:24,density:1.2,metalShare:10,ratio:2,safety:0,price:0.4},
    result:[90.1488815,0.0051],
    metrics:{'P-Fracht':[3,0.0005],'Metallbedarf':[10.8178658,0.00051],
      'Theoretisches Salz':[31.4209168,0.0051],'Kosten pro Tag':[43.2714631,0.0051],
      'Kosten pro Monat':[1298.1438935,0.0051],'Kosten pro Jahr':[15794.084038,0.0051]}
  },
  'influent-dosing':{
    values:{q:1000,ppm:10,density:1.25,activeContent:20,hours:10,basis:'active'},
    cards:{Produktbedarf:[50,0.0051],Produktvolumen:[40,0.0051],Dosierleistung:[4,0.00051],Massenstrom:[5,0.0051]}
  },
  'dw-throughput':{
    values:{flow:10,ts:20,hours:8,days:250},result:[200,0.0051],
    metrics:{'Feststofffracht pro Tag':[1600,0.0051],'Feststofffracht pro Jahr':[400,0.0051]}
  },
  'dw-cake':{
    values:{tsLoad:1000,retention:90,cakeTs:30,days:300},result:[3,0.00051],
    metrics:{'Abgeschiedene Trockensubstanz':[900,0.0051],'Feststoffverlust':[100,0.0051],
      'Wasser im entwässerten Schlamm':[2.1,0.00051],'Entwässerter Schlamm pro Jahr':[900,0.05]}
  },
  'dw-retention':{
    values:{feedFlow:10,feedTs:20,liquidFlow:9,liquidTs:1},result:[95.5,0.0051],
    metrics:{'Feststofffracht Zulauf':[200,0.00051],'Abgeschiedene Trockensubstanz':[191,0.00051],
      'Feststoffverlust':[4.5,0.0051]}
  },
  'dw-polymer':{
    values:{tsHour:1000,dose:5,active:50,density:1.25,hours:8,days:250,price:2},result:[10,0.00051],
    metrics:{Wirksubstanz:[5,0.00051],Produktvolumen:[8,0.00051],'Produkt pro Jahr':[20,0.0051],
      'Kosten je Mg TS':[20,0.0051],'Kosten pro Stunde':[20,0.0051],'Kosten pro Jahr':[40000,0.0051]}
  },
  'dw-disposal':{
    values:{cakeDay:2,days:250,disposalPrice:100,transportPrice:20,fixed:1000},result:[61000,0.0051],
    metrics:{Entsorgung:[50000,0.0051],Transport:[10000,0.0051],
      'Kosten pro Tonne':[122,0.0051],'Kosten pro Betriebstag':[244,0.0051],Jahresmasse:[500,0.05]}
  },
  'dw-compare':{
    values:{tsAnnual:1000,retention:90,disposal:100,polyActive:50,polyPrice:2,cakeBefore:30,doseBefore:5,cakeAfter:40,doseAfter:3},
    result:[83000,0.0051],metrics:{'Entwässerter Schlamm vorher':[3000,0.05],'Entwässerter Schlamm nachher':[2250,0.05],
      'Flockungsmittel vorher':[20000,0.0051],'Flockungsmittel nachher':[12000,0.0051],
      'Gesamtkosten vorher':[320000,0.0051],'Gesamtkosten nachher':[237000,0.0051]}
  }
};

function displayedNumber(text){
  const raw=text.match(/-?\d[\d.,\s\u00a0]*/)?.[0];
  assert.ok(raw,`numeric result is present: ${text}`);
  return Number(raw.trim().replace(/\s/g,'').replace(/\./g,'').replace(',','.'));
}
function assertReference(text,[expected,tolerance],label){
  const actual=displayedNumber(text);
  assert.ok(Math.abs(actual-expected)<=tolerance,`${label}: ${actual} vs ${expected} ± ${tolerance}`);
}
function metricValue(html,label){
  const marker=`<small>${label}</small><strong>`;
  const start=html.indexOf(marker);
  assert.notEqual(start,-1,`${label} metric exists`);
  return html.slice(start+marker.length).split('</strong>')[0];
}
function detailValue(html,label){
  const marker=`<td>${label}</td><td>`;
  const start=html.indexOf(marker);
  assert.notEqual(start,-1,`${label} detail exists`);
  return html.slice(start+marker.length).split('</td>')[0];
}

test('all 17 calculators match independently calculated dimensional reference cases',async t=>{
  assert.deepEqual(new Set(Object.keys(referenceCases)),new Set(calculators.map(item=>item.id)));
  for(const [id,reference] of Object.entries(referenceCases))await t.test(id,async t=>{
    const {open,workspace}=await calculatorHarness(t,{master:{name:'Referenz'},parameters:{}});
    open(id);
    const custom=id==='influent-dosing';
    const form=workspace.querySelector(custom?'#influentDosingForm':'#calculatorForm');
    for(const [field,value] of Object.entries(reference.values)){
      const input=custom?form.elements[field]:workspace.querySelector(`#field-${field}`);
      assert.ok(input,field);
      input.value=value;
    }
    if(custom)form.trigger('submit');
    else form.onsubmit({preventDefault(){}});
    const html=workspace.querySelector(custom?'#influentDoseResult':'#result').innerHTML;
    if(reference.result){
      const hero=html.match(/<section class="result-hero">[\s\S]*?<strong>([^<]+)<\/strong>/);
      assert.ok(hero,`${id} result exists`);
      assertReference(hero[1],reference.result,`${id} result`);
    }
    for(const [label,expected] of Object.entries(reference.metrics||{})){
      assertReference(metricValue(html,label),expected,`${id}: ${label}`);
    }
    for(const [label,expected] of Object.entries(reference.cards||{})){
      const marker=`<span>${label}</span><strong>`;
      const start=html.indexOf(marker);
      assert.notEqual(start,-1,`${label} card exists`);
      assertReference(html.slice(start+marker.length).split('</strong>')[0],expected,`${id}: ${label}`);
    }
  });
});

test('iron and aluminium precipitation references cover kmol, salt, ions and safety factor',async t=>{
  const {open,workspace}=await calculatorHarness(t,{master:{name:'Referenz'},parameters:{}});
  open('precipitation');
  const field=id=>workspace.querySelector(`#field-${id}`);
  for(const [id,value] of Object.entries(referenceCases.precipitation.values))field(id).value=value;
  const submit=()=>{
    workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
    return workspace.querySelector('#result').innerHTML;
  };
  let html=submit();
  assertReference(detailValue(html,'Stoffmenge P'),[0.0968561714,0.00000051],'kmol P/d');
  assertReference(detailValue(html,'Stoffmenge Fe'),[0.193712343,0.00000051],'kmol Fe/d');
  assertReference(detailValue(html,'Stoffmenge reines Salz'),[0.193712343,0.00000051],'kmol FeCl3/d');
  assertReference(html.match(/Chlorid: ([\d.,]+) kg Cl/)[1],[20.6013076,0.00051],'kg chloride/d');
  field('safety').value=50;
  html=submit();
  assertReference(detailValue(html,'Elementarer Fe-Bedarf'),[16.2267987,0.000051],'Fe with 50% safety');
  field('safety').value=100;
  field('metalShare').value=100;
  html=submit();
  assertReference(detailValue(html,'Elementarer Fe-Bedarf'),[21.6357316,0.000051],'Fe with 100% safety');
  assertReference(html.match(/<section class="result-hero">[\s\S]*?<strong>([^<]+)<\/strong>/)[1],[18.0297763,0.0051],'100% metal product volume');

  field('product').value='Aluminiumsulfat';
  field('product').trigger('change');
  for(const [id,value] of Object.entries({density:1.2,metalShare:10,ratio:2,safety:0}))field(id).value=value;
  html=submit();
  assertReference(detailValue(html,'Stoffmenge Al'),[0.193712343,0.00000051],'kmol Al/d');
  assertReference(detailValue(html,'Stoffmenge reines Salz'),[0.0968561714,0.00000051],'kmol Al2(SO4)3/d');
  assertReference(detailValue(html,'Elementarer Al-Bedarf'),[5.226657,0.000051],'kg Al/d');
  assertReference(detailValue(html,'Theoretisches reines Salz'),[33.1394359,0.00051],'kg Al2(SO4)3/d');
  assertReference(html.match(/Sulfat: ([\d.,]+) kg SO/)[1],[27.912302,0.00051],'kg sulfate/d');
  assertReference(metricValue(html,'Kosten pro Jahr'),[7630.919268,0.0051],'Al product annual costs');

  field('product').value='Natriumaluminat';
  field('product').trigger('change');
  for(const [id,value] of Object.entries({density:1.2,metalShare:10,ratio:2,safety:0}))field(id).value=value;
  html=submit();
  assertReference(detailValue(html,'Theoretisches reines Salz'),[15.8786007,0.00051],'kg NaAlO2/d');
  assertReference(html.match(/Natrium: ([\d.,]+) kg Na/)[1],[4.453402,0.00051],'kg sodium/d');
});

test('influent reference distinguishes product, active substance, density and time',()=>{
  const active=calculateInfluentDose({q:1000,ppm:10,basis:'active',activeContent:20,density:1.25,hours:10});
  assert.deepEqual(
    [active.basisKgDay,active.activeKgDay,active.productKgDay,active.productLDay,active.productKgHour,active.productLHour,active.monthKg,active.yearKg],
    [10,10,50,40,5,4,1500,18250]
  );
  const product=calculateInfluentDose({q:1000,ppm:10,basis:'product',activeContent:20,density:1.25,hours:10});
  assert.deepEqual([product.productKgDay,product.activeKgDay,product.productLDay],[10,2,8]);
  const full=calculateInfluentDose({q:1000,ppm:10,basis:'active',activeContent:100,density:1,hours:24});
  assert.equal(full.productKgDay,10);
  for(const values of [
    {q:0,ppm:10,hours:24}, {q:1000,ppm:-1,hours:24},
    {q:1000,ppm:10,hours:0}, {q:1000,ppm:10,hours:24,density:0},
    {q:1000,ppm:10,hours:24,activeContent:101},
    {q:1000,ppm:10,hours:24,basis:'active',activeContent:0}
  ])assert.ok(calculateInfluentDose(values).error);
});

test('chemical costs use the selected day, 30-day and 365-day periods',async t=>{
  const {open,workspace}=await calculatorHarness(t,{master:{name:'Referenz'},parameters:{}});
  open('cost');
  workspace.querySelector('#field-use').value='100';
  workspace.querySelector('#field-price').value='0,4';
  for(const [period,expected] of [['Tag',40],['30 Tage',1200],['365 Tage',14600]]){
    workspace.querySelector('#field-period').value=period;
    workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
    const hero=workspace.querySelector('#result').innerHTML.match(/<strong>([^<]+)<\/strong>/);
    assertReference(hero[1],[expected,0.0051],period);
  }
});

test('zero denominators are rejected without non-finite results',async t=>{
  const denominators={
    precipitation:['q','hours','density','metalShare','ratio'],
    concentration:['q'],loading:['v','ts'],'sludge-age':['withdrawal'],svi:['ts'],hrt:['q'],tank:['use'],
    'dw-cake':['cakeTs'],'dw-retention':['feedFlow','feedTs'],
    'dw-polymer':['active','density','hours'],'dw-compare':['polyActive','cakeBefore','cakeAfter']
  };
  for(const [id,fields] of Object.entries(denominators))await t.test(id,async t=>{
    const {open,workspace}=await calculatorHarness(t,{master:{name:'Grenzfall'},parameters:{}});
    open(id);
    for(const [field,value] of Object.entries(referenceCases[id].values)){
      workspace.querySelector(`#field-${field}`).value=value;
    }
    for(const field of fields){
      const input=workspace.querySelector(`#field-${field}`);
      const previous=input.value;
      input.value='0';
      workspace.querySelector('#result').innerHTML='';
      workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
      assert.match(workspace.querySelector(`#error-${field}`).textContent,/Bitte gültigen Wert/);
      assert.equal(workspace.querySelector('#result').innerHTML,'');
      input.value=previous;
    }
  });
});

test('zero loads and 100 percent boundaries',async t=>{
  const {open,workspace}=await calculatorHarness(t,{master:{name:'Grenzfall'},parameters:{}});
  const run=(id,values)=>{
    open(id);
    for(const [field,value] of Object.entries(values))workspace.querySelector(`#field-${field}`).value=value;
    workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
    return workspace.querySelector('#result').innerHTML;
  };
  let html=run('load',{q:1000,c:0});
  assertReference(html.match(/<strong>([^<]+)<\/strong>/)[1],[0,0],'zero load');
  html=run('dw-cake',{...referenceCases['dw-cake'].values,retention:100,cakeTs:100});
  assertReference(html.match(/<strong>([^<]+)<\/strong>/)[1],[1,0],'100% retention and cake TS');
  html=run('dw-retention',{...referenceCases['dw-retention'].values,liquidTs:0});
  assertReference(html.match(/<strong>([^<]+)<\/strong>/)[1],[100,0],'100% retention');
  html=run('dw-polymer',{...referenceCases['dw-polymer'].values,active:100});
  assertReference(html.match(/<strong>([^<]+)<\/strong>/)[1],[5,0],'100% polymer active content');
});

test('precipitation accepts an equal target as zero demand and rejects a higher target',async t=>{
  const {open,workspace}=await calculatorHarness(t,{master:{name:'Grenzfall'},parameters:{}});
  open('precipitation');
  const field=id=>workspace.querySelector(`#field-${id}`);
  for(const [id,value] of Object.entries(referenceCases.precipitation.values))field(id).value=value;
  const submit=()=>{
    workspace.querySelector('#calculatorForm').onsubmit({preventDefault(){}});
    return workspace.querySelector('#result').innerHTML;
  };
  let html=submit();
  assertReference(metricValue(html,'ΔP'),[3,0],'target below current');
  assertReference(metricValue(html,'P-Fracht'),[3,0],'normal P load');
  assertReference(metricValue(html,'Kosten pro Tag'),[43.2714631,0.0051],'normal daily cost');
  assertReference(html.match(/<section class="result-hero">[\s\S]*?<strong>([^<]+)<\/strong>/)[1],[90.1488815,0.0051],'normal product demand');
  for(const [current,price] of [[4,0.4],[4,0],[4,''],[0,0.4]]){
    field('pCurrent').value=current;
    field('pTarget').value=current;
    field('price').value=price;
    html=submit();
    assert.doesNotMatch(html,/NaN|Infinity|∞|undefined|\$\{/);
    for(const label of ['ΔP','P-Fracht','Metallbedarf','Spezifische Dosierung','Kosten pro Tag','Kosten pro Monat','Kosten pro Jahr']){
      assertReference(metricValue(html,label),[0,0],`${label} at zero demand`);
    }
    for(const label of ['Zu entfernende P-Fracht','Stoffmenge P','Stoffmenge Fe','Elementarer Fe-Bedarf']){
      assertReference(detailValue(html,label),[0,0],`${label} at zero demand`);
    }
    assertReference(html.match(/<section class="result-hero">[\s\S]*?<strong>([^<]+)<\/strong>/)[1],[0,0],'zero product volume');
    assert.match(html,/<p>0 kg\/d · 0 l\/h/);
    if(!price)assert.match(html,/Für die Kostenberechnung ist noch ein Produktpreis erforderlich/);
  }
  for(const id of ['q','hours','density','metalShare']){
    const previous=field(id).value;
    field(id).value='0';
    workspace.querySelector('#result').innerHTML='';
    submit();
    assert.match(workspace.querySelector(`#error-${id}`).textContent,/Bitte gültigen Wert/);
    assert.equal(workspace.querySelector('#result').innerHTML,'');
    field(id).value=previous;
  }
  field('pCurrent').value=4;
  field('pTarget').value=5;
  html=submit();
  assert.match(html,/Der Zielwert darf nicht größer als der aktuelle P-Wert sein/);
  assert.doesNotMatch(html,/result-hero|NaN|Infinity|∞|undefined|\$\{/);
});
