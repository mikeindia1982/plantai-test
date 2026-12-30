import test from 'node:test';
import assert from 'node:assert/strict';
import {activeMolarity,molarComparison,phosphorusPlan,argumentation,initialMolarState,normalizeMolarState} from '../js/molar-comparison-core.js';
import {renderMolarComparison,molarResultMarkup} from '../js/molar-comparison-ui.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
const quick={current:{basis:'ws',ws:'2,2'},alternative:{basis:'ws',ws:'3'},consumption:'100',unit:'t/a'};
test('R24 quick comparison preserves equal molar metal load and does not require consumption',()=>{
  const r=molarComparison(quick);
  near(r.massSaving,26.66666666666667);
  near(r.equivalent,73.33333333333333);
  near(r.equivalent*3,100*2.2);
  assert.equal(molarComparison({...quick,consumption:''}).equivalent,null);
  near(molarComparison({...quick,consumption:''}).massSaving,r.massSaving);
  for(const ws of ['','0','-1','4.01','NaN','2 mol','1e2'])assert.equal(activeMolarity({ws}),null);
  assert.equal(activeMolarity({ws:'4'}).ws,4);
  assert.ok(molarComparison({...quick,current:{ws:'3'},alternative:{ws:'2.2'}}).massSaving<0);
});
test('R24 elemental and declared salt/oxide bases distinguish mass from moles',()=>{
  near(activeMolarity({basis:'metal',fe:'10',al:'2'}).ws,100/55.845+20/26.9815385);
  near(activeMolarity({basis:'fecl3',content:'40'}).ws,400/162.204);
  near(activeMolarity({basis:'al2o3',content:'10'}).ws,200/(2*26.9815385+3*15.999));
  assert.equal(activeMolarity({basis:'metal',fe:'0',al:'0'}),null);
  assert.equal(activeMolarity({basis:'metal',fe:'90',al:'20'}),null);
});
test('R24 prices are optional, only positive selected potentials are copied conservatively',()=>{
  assert.equal(molarComparison(quick).costSaving,null);
  const r=molarComparison({...quick,current:{ws:'2.2',price:'0.3'},alternative:{ws:'3',price:'0.35'}});
  near(r.costSaving,(1-(2.2/3)*.35/.3)*100);
  near(r.breakEven,.3*3/2.2);
  near(r.oldCost,30000);
  near(r.newCost,25666.666666666668);
  assert.equal(argumentation(r), '');
  const arg=argumentation(r,{mass:true,cost:true});
  assert.match(arg,/Bis zu 26 % geringerer Handelsproduktbedarf\*/);
  assert.match(arg,/Bis zu 14 % geringere Fällmittelkosten\*/);
  assert.doesNotMatch(arg,/€|kg\/d|30000|25666/);
  assert.match(arg,/Betriebsversuch nachzuweisen/);
  assert.equal(argumentation({massSaving:-4,costSaving:-3},{mass:true,cost:true}),'');
});
const detailed={...quick,phosphorus:{inletMode:'concentration',inletFlow:'1000',outletFlow:'900',equalFlow:'',inletConcentration:'8',actual:'1.4',target:'1',limit:'2',nonchemical:'3.1',beta:'1'}};
test('R24 full P balance uses explicit nonchemical removal and independent flows',()=>{
  const p=phosphorusPlan(detailed);
  assert.deepEqual(p.errors,[]);
  near(p.inletLoad,8);
  near(p.actualLoad,1.26);
  near(p.targetLoad,.9);
  near(p.chemicalLoad,4);
  near(p.molPerDay,4000/30.973762);
  near(p.current.kg,4000/30.973762/2.2);
  near(p.alternative.kg,4000/30.973762/3);
  near(p.feKgPerKgP,55.845/30.973762);
  near(p.alKgPerKgP,26.9815385/30.973762);
  const direct=phosphorusPlan({...detailed,phosphorus:{...detailed.phosphorus,inletMode:'load',inletLoad:'8',inletConcentration:'',inletFlow:''}});
  near(direct.chemicalLoad,4);
  const equal=phosphorusPlan({...detailed,phosphorus:{...detailed.phosphorus,equalFlow:'yes'}});
  near(equal.chemicalLoad,3.9);
});
test('R24 unknown inputs and contradictory balances do not create a theoretical dose',()=>{
  for(const patch of [{nonchemical:''},{outletFlow:''},{beta:''},{target:''},{target:'3'},{nonchemical:'9'},{nonchemical:'-1'}]){
    const p=phosphorusPlan({...detailed,phosphorus:{...detailed.phosphorus,...patch}});
    assert.equal(p.current,null,JSON.stringify(patch));
  }
  const zero=phosphorusPlan({...detailed,phosphorus:{...detailed.phosphorus,nonchemical:'7.1'}});
  assert.equal(zero.current.kg,0);
  const pure=phosphorusPlan({...detailed,current:{basis:'metal',fe:'10',density:'1.2',hours:'12',price:'0.5'}});
  near(pure.current.feKg,4*55.845/30.973762);
  near(pure.current.litres,pure.current.kg/1.2);
  near(pure.current.litresHour,pure.current.litres/12);
  near(pure.current.cost,pure.current.kg*.5);
  assert.equal(pure.alternative.feKg,null);
});
test('R24 existing plant data are reused without assumed beta or nonchemical removal',()=>{
  const plant={parameters:{flow:'1000',pIn:'8',pOut:'1.4',pTarget:'1'},dosingSystems:[{purpose:'precipitant',productName:'PAC',densityKgL:'1.2',consumption:'100 kg/d'}]};
  const s=initialMolarState(plant);
  assert.equal(s.current.name,'PAC');
  assert.equal(s.current.ws,'');
  assert.equal(s.consumption,'100');
  assert.equal(s.phosphorus.equalFlow,'');
  assert.equal(s.phosphorus.beta,'');
  assert.equal(s.phosphorus.nonchemical,'');
  assert.equal(s.massArgument,false);
  assert.equal(normalizeMolarState(undefined,plant).phosphorus.inletFlow,'1000');
  assert.match(renderMolarComparison({...s,current:{...s.current,name:'<Test>'}},plant),/&lt;Test&gt;/);
  assert.match(molarResultMarkup({...detailed,mode:'detail'}),/Chemisch zu eliminierende P-Fracht/);
});
