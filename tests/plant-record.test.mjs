import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderPlantRecordSections} from '../js/plant-record.js';

const transforms={processLabel:value=>`Verfahren ${value}`,processStageLabels:values=>values.map(value=>`Stufe ${value}`)};

test('record provides read-only sections, complete values, and safe contact links',()=>{
  const html=renderPlantRecordSections({
    master:{name:'<Anlage>',capacityPE:'100',mainProcess:'A',processStages:['B']},
    address:{street:'Teststraße'},access:{ppe:'Schutzbrille'},
    operator:{name:'Betreiber',phone:'+49 123',email:'test@example.com'},
    contacts:[{name:'Person 1',notes:'Notiz 1'},{name:'Person 2',email:'second@example.com'}],
    sludgeDewatering:{enabled:true,filtrateRouting:'Ablauf'},
    dosingSystems:[{name:'Dosierung',calibrationDevice:true,notes:'Dosiernotiz'}],
    tankSystems:[{name:'Tank',volume:'42'}],parameters:{flow:'0'}
  },transforms);
  for(const text of ['&lt;Anlage&gt;','Verfahren A','Stufe B','Teststraße','Schutzbrille','Betreiber','Person 1','Person 2','Ablauf','Kalibriereinrichtung','Dosiernotiz','42','Abwasserzufluss [m³/d]']){
    assert.ok(html.includes(text),text);
  }
  assert.match(html,/href="tel:\+49123"/);
  assert.match(html,/href="mailto:second@example\.com"/);
  assert.doesNotMatch(html,/<(?:input|textarea|select)\b/);
  assert.doesNotMatch(html,/<details[^>]*\bopen\b/);
  assert.match(html,/record-summary-label/);
  for(const key of ['master','address','access','operator','contacts','sludgeDewatering','dosingSystems','tankSystems','parameters'])assert.ok(html.includes(`data-edit-record="${key}"`),key);
});

test('editing guards cover all technical forms and record module is precached',async()=>{
  const app=await readFile(new URL('../js/app.js',import.meta.url),'utf8');
  const worker=await readFile(new URL('../service-worker.js',import.meta.url),'utf8');
  for(const id of ['dewateringForm','dosingForm','tankForm'])assert.match(app,new RegExp(`(?:guardPlantForm\\(\\$\\("#${id}"\\)\\)|const form=\\$\\("#${id}"\\),editor=)`));
  assert.match(app,/guardPlantForm\(form\)/);
  assert.match(app,/key!==section/);
  assert.match(app,/#cancelPlant, #cancelTechnical/);
  assert.match(worker,/"\.\/js\/plant-record\.js\?v=0\.12\.1-r65-communication"/);
  assert.doesNotMatch(worker,/client\.navigate\(/);
});

// The factory runs during startup, including on an empty browser profile.
test('default plant limits are initialized before the plant factory',async()=>{
  const app=await readFile(new URL('../js/app.js',import.meta.url),'utf8');
  const limits=app.match(/const defaultLimits=\[([\s\S]*?)\n\];/);
  assert.ok(limits,'Plant limit declaration missing');
  assert.ok(limits.index<app.indexOf('const emptyPlant='),'Limits must be initialized before the plant factory');
  assert.match(app,/limits:structuredClone\(defaultLimits\)/);
  assert.deepEqual([...limits[1].matchAll(/key:"([^"]+)"/g)].map(match=>match[1]),
    ['pOut','nh4Out','svi','sludgeAge','cakeTs','retention','polymer']);
});

test('R65 presentation record shows contact channels as escaped text without protocol links',()=>{
  const html=renderPlantRecordSections({operator:{name:'Demo & Co',phone:'+49 000',email:'demo@example.invalid'},contacts:[{name:'Person <Demo>',mobile:'+49 001',email:'person@example.invalid'}]}, {...transforms,allowExternalContact:false});
  assert.match(html,/Demo &amp; Co/);
  assert.match(html,/Person &lt;Demo&gt;/);
  for(const text of ['+49 000','+49 001','demo@example.invalid','person@example.invalid'])assert.ok(html.includes(text),text);
  assert.doesNotMatch(html,/href="(?:tel|mailto):/i);
});
