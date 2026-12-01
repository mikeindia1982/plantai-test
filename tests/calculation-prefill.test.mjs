import test from 'node:test';
import assert from 'node:assert/strict';
import {prefillValuesForCalculator} from '../js/calculation-prefill.js';

const plant={parameters:{flow:'2400',pOut:'1,8',pTarget:'0,8',basinVolume:'5000',mlss:'3.5',sludgeFlow:'12',sludgeTs:'28',cakeTs:'25',retention:'95',polymer:'7',disposalPrice:'115',precipitantPrice:'380',operatingDays:'250'}};

test('plant values are mapped to matching calculator fields',()=>{
  assert.deepEqual(prefillValuesForCalculator('loading',plant).map(({fieldId,value})=>({fieldId,value})),[
    {fieldId:'v',value:5000},{fieldId:'ts',value:3.5}
  ]);
  const precipitation=prefillValuesForCalculator('precipitation',plant);
  assert.equal(precipitation.find(item=>item.fieldId==='pCurrent')?.value,1.8);
  assert.equal(precipitation.find(item=>item.fieldId==='pTarget')?.value,0.8);
  assert.equal(precipitation.find(item=>item.fieldId==='price')?.value,0.38,'precipitantPrice converted from €/t to €/kg');
  assert.equal(precipitation.find(item=>item.fieldId==='price')?.note,'€/t → €/kg');
});

test('daily flow is converted for hourly dosing calculator',()=>{
  const [flow]=prefillValuesForCalculator('dose',plant);
  assert.equal(flow.value,100);
  assert.equal(flow.note,'m³/d → m³/h');
});

test('sludge concentration preserves the g/l to kg/m³ equivalence',()=>{
  const [concentration]=prefillValuesForCalculator('dw-retention',{parameters:{sludgeTs:'20'}});
  assert.equal(concentration.fieldId,'feedTs');
  assert.equal(concentration.value,20);
});

test('missing and invalid plant values are ignored',()=>{
  assert.deepEqual(prefillValuesForCalculator('loading',{parameters:{basinVolume:'',mlss:'unknown'}}),[]);
  assert.deepEqual(prefillValuesForCalculator('unknown',plant),[]);
});
