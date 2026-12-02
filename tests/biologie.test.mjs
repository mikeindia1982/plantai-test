import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {evaluateBiology,UREA_N_FRACTION,PHOSPHORIC_ACID_P_FRACTION} from '../js/biologie-core.js';

const near=(actual,expected,tolerance=1e-9)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);
const complete=()=>({flow:2400,basinVolume:4800,bod:180,cod:420,biodegradableCod:280,mlss:3.5,sv30:110,wasteFlow:55,wasteTs:8,effluentSolids:8,nitrogen:20,phosphorus:1.5,targetCod:100,targetN:10,targetP:1});

test('process indicators reproduce hydraulic and solids balances',()=>{
  const r=evaluateBiology(complete());
  assert.deepEqual(r.errors,[]);
  near(r.bodLoad,432);near(r.retentionHours,48);near(r.volumetricLoading,.09);
  near(r.inventory,16800);near(r.sludgeLoading,432/16800);near(r.wasteSolids,440);
  near(r.effluentSolidsLoad,19.2);near(r.sludgeAge,16800/459.2);near(r.svi,110/3.5);
});

test('nutrient ratio uses biodegradable COD and calculates deficits and products',()=>{
  const input={...complete(),ureaPercent:40,ureaDensity:1.1,ureaHours:12,ureaPrice:.5,acidPercent:75,acidDensity:1.58,acidHours:12,acidPrice:.8};
  const r=evaluateBiology(input);
  near(r.nutrientCodLoad,672);near(r.requiredN,67.2);near(r.nitrogenLoad,48);near(r.nDeficit,19.2);
  near(r.requiredP,6.72);near(r.phosphorusLoad,3.6);near(r.pDeficit,3.12);
  near(r.actualRatio.n,48/672*100);near(r.actualRatio.p,3.6/672*100);
  near(r.urea.kg,19.2/(UREA_N_FRACTION*.4));near(r.urea.liters,r.urea.kg/1.1);
  near(r.phosphoricAcid.kg,3.12/(PHOSPHORIC_ACID_P_FRACTION*.75));near(r.phosphoricAcid.costDay,r.phosphoricAcid.kg*.8);
});

test('total COD fallback is explicit and optional values only suppress dependent results',()=>{
  const input=complete();delete input.biodegradableCod;delete input.sv30;delete input.wasteFlow;delete input.wasteTs;
  const r=evaluateBiology(input);
  near(r.nutrientCodLoad,1008);assert.match(r.warnings.join(' '),/Gesamt-CSB/);
  assert.equal(r.svi,null);assert.equal(r.sludgeAge,null);assert.notEqual(r.retentionHours,null);
});

test('acid-capacity and oxygen factors remain transparent optional balances',()=>{
  const r=evaluateBiology({...complete(),nh4Oxidized:20,no3Denitrified:10,acidCapacity:4,precipitantAcid:.2,alkalineAddition:.1,organicOxygen:50});
  near(r.acidBalance.initialKmol,9.6);near(r.acidBalance.nitrificationKmol,2.86);near(r.acidBalance.denitrificationKmol,.714);
  near(r.acidBalance.remainingKmol,9.6-2.86+.714-.2+.1);near(r.oxygenBalance.net,4.57*20+50-2.86*10);
});

test('invalid required values do not produce NaN or Infinity',()=>{
  const r=evaluateBiology({flow:0,basinVolume:-1});
  assert.ok(r.errors.length>=2);assert.doesNotMatch(JSON.stringify(r),/NaN|Infinity|undefined/);
});

test('module is registered, replaces legacy biology calculators and is offline',async()=>{
  const [app,worker,ui]=await Promise.all(['../js/app.js','../service-worker.js','../js/biologie-ui.js'].map(path=>readFile(new URL(path,import.meta.url),'utf8')));
  assert.match(app,/id:"biologie"/);for(const id of ['hrt','loading','sludge-age','svi'])assert.match(app,new RegExp(`replacedCalculators[^\\n]+${id}`));
  assert.match(worker,/\.\/js\/biologie-core\.js/);assert.match(worker,/\.\/js\/biologie-ui\.js/);
  assert.match(ui,/CSB:N:P = 100:10:1/);assert.match(ui,/Schlammvolumenindex \(ISV\)/);assert.match(ui,/data-save/);assert.match(ui,/data-reset/);
});
