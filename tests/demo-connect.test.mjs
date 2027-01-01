import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../js/demo-organization.js',import.meta.url),'utf8');
const sandbox={document:{documentElement:{dataset:{}},addEventListener(){}},window:{addEventListener(){}},MutationObserver:class{observe(){}},localStorage:{getItem:()=>null,setItem(){assert.fail('read-only view must not write storage')}},console};
runInNewContext(source.replace(/\}\)\(\);\s*$/,'\nglobalThis.connectTest={WORKSPACES,CONNECT_SEED,USERS,signalFor,workspaceTickets,demoEpoch,renderConnect,pageHeader,defaultState,showUserSwitcher};\n})();'),sandbox);
const {WORKSPACES,CONNECT_SEED,USERS,signalFor,workspaceTickets,demoEpoch,renderConnect,pageHeader,defaultState,showUserSwitcher}=sandbox.connectTest;
test('all requested departments plus executive and hierarchy previews, unique stable IDs',()=>{
  for(const id of ['executive','saleslead','regional','sales','cs','controlling','accounting','hr','fleet','engineering','production','logistics','dispatch','labs','service','it'])assert.ok(WORKSPACES.some(x=>x.id===id),id);
  assert.equal(new Set(WORKSPACES.map(x=>x.id)).size,WORKSPACES.length);
  assert.equal(new Set(CONNECT_SEED.map(x=>x.id)).size,CONNECT_SEED.length);
  assert.ok(CONNECT_SEED.every(t=>WORKSPACES.some(w=>w.id===t.department)&&USERS.some(u=>u.id===t.requester)));
  assert.equal(typeof showUserSwitcher,'function');
});
test('signal precedences keep status separate from deadlines',()=>{
  const t=(status,hours)=>signalFor({status,hours},demoEpoch);
  assert.equal(t('done',-10),'gray');
  assert.equal(t('waiting',-1),'red');
  assert.equal(t('waiting',24),'yellow');
  assert.equal(t('working',25),'green');
  assert.equal(t('waiting',25),'blue');
  assert.equal(t('open',0),'red');
});
test('executive, country, region, department and personal scopes derive from common records',()=>{
  const user=USERS.find(u=>u.id==='lukas');
  assert.equal(workspaceTickets('executive').length,CONNECT_SEED.length);
  assert.ok(workspaceTickets('executive','Deutschland').every(t=>t.country==='Deutschland'));
  assert.ok(workspaceTickets('regional','Deutschland','Region Süd').every(t=>t.country==='Deutschland'&&t.region==='Region Süd'&&t.department!=='accounting'));
  assert.equal(workspaceTickets('labs','Deutschland').length,1);
  assert.equal(workspaceTickets('invalid').length,0);
  assert.ok(workspaceTickets('', '', '',user).every(t=>t.requester==='lukas'));
  assert.ok(workspaceTickets('sales','','',user).every(t=>t.requester==='lukas'));
});
test('read-only personal Connect retains original admin dashboard tabs',()=>{
  const user=USERS.find(u=>u.id==='julia');
  assert.match(renderConnect(user),/nur lesende Vorschau/);
  assert.match(renderConnect(user),/Keine Vorgänge/);
  const html=pageHeader(user,defaultState(),'dashboard');
  for(const tab of ['dashboard','employees','roles','assignments','activity','connect'])assert.ok(html.includes('data-demo-org-tab="'+tab+'"'));
});
