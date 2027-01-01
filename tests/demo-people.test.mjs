import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../js/demo-organization.js',import.meta.url),'utf8');
// Execute the real IIFE with a harmless non-demo context, exposing internal pure functions only in this test.
const storage=new Map();
const sandbox={document:{documentElement:{dataset:{}},addEventListener(){}},window:{addEventListener(){}},MutationObserver:class{observe(){}},localStorage:{getItem:key=>storage.get(key)||null,setItem(){assert.fail('People read-only test must not write storage');}},console};
const hook='globalThis.peopleTest={USERS,ROLES,matchesPeopleFilter,renderEmployees,renderEmployeeRecord,canViewDemoEmployee,defaultState};';
assert.ok(source.trimEnd().endsWith('})();'));
runInNewContext(source.replace(/\}\)\(\);\s*$/,'\n'+hook+'\n})();'),sandbox);
const {USERS,ROLES,matchesPeopleFilter,renderEmployees,renderEmployeeRecord,canViewDemoEmployee,defaultState}=sandbox.peopleTest;
const user=id=>USERS.find(u=>u.id===id);
test('People reuses all 36 existing IDs and six countries with no duplicate staff registry',()=>{
  assert.equal(USERS.length,36);
  assert.equal(new Set(USERS.map(u=>u.id)).size,36);
  assert.equal(new Set(USERS.map(u=>u.employeeNumber)).size,36);
  assert.equal(new Set(USERS.map(u=>u.country||'Deutschland')).size,6);
  assert.equal(Object.keys(ROLES).length,6);
  const html=renderEmployees(defaultState());
  assert.equal((html.match(/data-people-member=/g)||[]).length,36);
  assert.match(html,/data-people-query/);
});
test('directory matches search across name, country, department, effective status and accents',()=>{
  const state=defaultState();
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{query:'  Lukas   Beispiel  '})).length,1);
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{query:'DEMO-4711'}))[0].id,'lukas');
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{query:'camille exemple',country:'Frankreich'})).length,1);
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{query:'eliska'}))[0].id,'cz-01');
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{status:'disabled'})).length,1);
  state.statusOverrides.lukas='disabled';
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{status:'disabled'})).length,2);
  assert.equal(USERS.filter(u=>matchesPeopleFilter(u,state,{country:'Frankreich',department:'Administration'})).length,0);
});
test('demo record shows existing profile data, actual direct ownership, and explicit unavailable integrations',()=>{
  const state=defaultState();
  storage.set('abwasser-plants-v07',JSON.stringify([{id:'vta-present-plant-001'},{id:'vta-present-plant-002'},{id:'vta-present-plant-004'}]));
  const html=renderEmployeeRecord(user('lukas'),state,user('julia'));
  assert.match(html,/data-people-record="lukas"/);
  assert.match(html,/DEMO-4711/);
  assert.match(html,/lukas\.beispiel@example\.com/);
  assert.match(html,/Direkt zugewiesene Anlagen<\/span><strong>2<\/strong>/);
  assert.match(html,/Sichtbarer Anlagenbereich<\/span><strong>2<\/strong>/);
  assert.match(html,/Eintrittsdatum<\/span><strong>Nicht hinterlegt/);
  assert.match(html,/noch nicht mit dieser Akte verknüpft/);
  assert.match(html,/Keine Personaldokumente im Demo-Modul/);
  assert.match(html,/data-demo-save-user/);
  const team=renderEmployeeRecord(user('lukas'),state,user('thomas'));
  assert.doesNotMatch(team,/data-demo-save-user/);
  const admin=renderEmployeeRecord(user('julia'),state,user('julia'));
  assert.match(admin,/Direkt zugewiesene Anlagen<\/span><strong>0<\/strong>/);
  assert.match(admin,/Sichtbarer Anlagenbereich<\/span><strong>3<\/strong>/);
  storage.clear();
});
test('simulated employee record scope rejects unknown, disabled and unassigned viewers',()=>{
  const state=defaultState();
  assert.equal(canViewDemoEmployee(user('julia'),user('lukas'),state),true);
  assert.equal(canViewDemoEmployee(user('thomas'),user('lukas'),state),true);
  assert.equal(canViewDemoEmployee(user('thomas'),user('anna'),state),false);
  assert.equal(canViewDemoEmployee(user('anna'),user('lukas'),state),false);
  assert.equal(canViewDemoEmployee(user('peter'),user('peter'),state),false);
  assert.equal(canViewDemoEmployee(user('julia'),undefined,state),false);
});
test('People assets are versioned in the existing demo runtime and precache',async()=>{
  const [html,sw,loader]=await Promise.all(['index.html','service-worker.js','js/demo-organization-loader.js'].map(path=>readFile(new URL('../'+path,import.meta.url),'utf8')));
  for(const name of ['js/demo-organization.js','demo-organization.css']){
    assert.ok(loader.includes(name+'?v=0.12.1-r59-connect'));
    assert.ok(sw.includes(name+'?v=0.12.1-r59-connect'));
  }
  assert.ok(html.includes('js/demo-organization-loader.js?v=0.12.1-r59-connect'));
  assert.ok(sw.includes('js/demo-organization-loader.js?v=0.12.1-r59-connect'));
});
