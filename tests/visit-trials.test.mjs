import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeVisitTrials,decimal,phosphorComparison,trialPlan,trialReportLines,renderVisitTrials} from '../js/visit-trials.js';

test('R23 defaults are not treated as performed tests or measurements',()=>{
  const value=normalizeVisitTrials();
  assert.equal(value.lab.biologyMl,'200');
  assert.equal(value.lab.effluentMl,'200');
  assert.equal(Object.keys(value.lab.samples).length,6);
  assert.equal(value.lab.samples.blank.unit,'');
  assert.equal(value.lab.samples.a.unit,'drops');
  assert.deepEqual(trialReportLines(value),[]);
  assert.equal(trialPlan(value.trial),null);
  assert.equal(phosphorComparison(value.lab),null);
});
test('R23 lab comparison requires named product, same method and comparable valid concentrations',()=>{
  const lab=normalizeVisitTrials({lab:{status:'performed',best:'a',pType:'Pges',pMethod:'Küvette / identisch aufbereitet',pBlank:'2,0',pBest:'1',pComparable:'yes',samples:{a:{product:'Produkt A',dose:'4'}}}}).lab;
  assert.equal(phosphorComparison(lab).percent,50);
  assert.equal(phosphorComparison({...lab,pBest:'3'}).percent,-50);
  assert.equal(phosphorComparison({...lab,pBest:'0'}).percent,100);
  for(const patch of [{pBlank:'0'},{pBlank:''},{pBest:''},{pBest:'-1'},{pComparable:'no'},{pMethod:''},{best:'blank'},{pType:''},{samples:{a:{product:''}}}])assert.equal(phosphorComparison({...lab,...patch}),null);
  const lines=trialReportLines({lab}).flatMap(x=>x.lines).join('\n');
  assert.match(lines,/400 mL/);
  assert.match(lines,/4 Tropfen/);
  assert.doesNotMatch(lines,/kalibriert ca/);
  assert.match(trialReportLines({lab:{...lab,dropsPerMl:'20'}}).flatMap(x=>x.lines).join('\n'),/kalibriert ca\. 0,2 mL/);
  assert.match(lines,/Keine Aussage zum P-Abbau/);
});
test('R23 plan uses three sludge ages, rounds upward and never guesses missing consumption',()=>{
  assert.deepEqual(trialPlan({sludgeAge:'12,5',dailyKg:'10',reservePercent:''}),{days:38,kg:380,reserve:0});
  assert.deepEqual(trialPlan({sludgeAge:'10',dailyKg:'10',reservePercent:'10'}),{days:30,kg:330,reserve:10});
  assert.equal(trialPlan({sludgeAge:'10',dailyKg:'',reservePercent:''}).kg,null);
  assert.equal(trialPlan({sludgeAge:'10',dailyKg:'10',reservePercent:'-1'}).kg,null);
  for(const age of ['','0','-1','NaN','Infinity','1e9','2 Tage'])assert.equal(trialPlan({sludgeAge:age}),null);
  assert.equal(decimal('0'),0);
  assert.equal(decimal(''),null);
});
test('R23 rendering escapes product names and keeps the reference untreated',()=>{
  const html=renderVisitTrials({lab:{samples:{a:{product:'<script>test</script>'}}}},[{name:'<Test>'}]);
  assert.match(html,/&lt;script&gt;test&lt;\/script&gt;/);
  assert.match(html,/&lt;Test&gt;/);
  assert.doesNotMatch(html,/name="vt\.lab\.samples\.blank\.(product|dose|unit)"/);
  assert.match(html,/name="vt\.lab\.samples\.e\.product"/);
});
