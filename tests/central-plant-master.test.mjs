import test from 'node:test';
import assert from 'node:assert/strict';
import {masterProjection,planLocalMaster} from '../js/central-plant-master.js';
const p=(id,name="SKA Test",capacityPE="1000")=>({id,master:{name,type:"municipal",capacityPE,notes:"private"},address:{city:"Musterort",postalCode:"12345",country:"Deutschland"},operator:{name:"Verband",customerNumber:"SECRET"},visits:[{notes:"private"}],contacts:[{name:"private"}]});
test("shared master only contains allowlisted data and joins identical site references without merging files",()=>{
  const workspaces=[{scope:"production",plants:[p("p")]},{scope:"demo",plants:[p("d"),p("d2","SKA Andere")]}];
  const before=JSON.stringify(workspaces);
  const plan=planLocalMaster([],workspaces);
  assert.deepEqual(plan.counts,{new:2,linked:1,unchanged:0,conflict:0,invalid:0});
  assert.equal(plan.rows.length,2);
  assert.equal(plan.rows[0].refs.length,2);
  assert.deepEqual(Object.keys(plan.rows[0]).sort(),["address","id","master","operator","refs"]);
  assert.ok(!JSON.stringify(plan.rows).includes("SECRET"));
  assert.ok(!JSON.stringify(plan.rows).includes("private"));
  assert.equal(JSON.stringify(workspaces),before);
  assert.equal(planLocalMaster(plan.rows,workspaces).counts.unchanged,3);
});
test("conflicting sites and changed linked records are not overwritten or joined",()=>{
  const base=planLocalMaster([],[{scope:"production",plants:[p("p")]}]);
  const result=planLocalMaster(base.rows,[{scope:"production",plants:[p("p","SKA Test","2000")]},{scope:"demo",plants:[p("d","SKA Test","3000")]}]);
  assert.equal(result.counts.conflict,2);assert.deepEqual(result.rows,base.rows);
});
test("missing identity does not cause guessed merge; source selection is respected",()=>{
  const a=p("same"),b=p("same");a.address.postalCode=b.address.postalCode="";
  assert.equal(planLocalMaster([],[{scope:"production",plants:[a]},{scope:"demo",plants:[b]}]).rows.length,2);
  assert.equal(planLocalMaster([],[{scope:"production",plants:[a]},{scope:"demo",plants:[b]}],["demo"]).rows[0].refs[0].scope,"demo");
});

test("direct master imports only allowlisted fields, skips ambiguous identities, and is idempotent",async()=>{
  const {planDirectMaster}=await import('../js/central-plant-master.js');
  const a=p("a"),b=p("b","SKA Test","2000"),c=p("c","Ohne Ort");c.address.city="";
  const result=planDirectMaster([], [a,a,b,c]);
  assert.deepEqual(result.counts,{new:1,unchanged:1,conflict:1,invalid:1});
  assert.deepEqual(result.rows[0].refs,[]);
  assert.ok(!JSON.stringify(result.rows).includes("SECRET"));
  assert.ok(!JSON.stringify(result.rows).includes("private"));
  assert.equal(planDirectMaster(result.rows,[a]).counts.unchanged,1);
  const linked=planLocalMaster(result.rows,[{scope:"production",plants:[a]}]);
  assert.equal(linked.counts.linked,1);
  assert.equal(linked.rows[0].id,result.rows[0].id);
});

test('shared master presentation gate denies demo, unknown mode and inaccessible storage',async()=>{
  const {sharedMasterAllowed,mountCentralPlantMaster,mountMasterOverview}=await import('../js/central-plant-master-ui.js');
  const storage=value=>({getItem:key=>{assert.equal(key,'vta-workspace-mode-v01');return value;}});
  for(const mode of [null,'production'])assert.equal(sharedMasterAllowed(storage(mode)),true);
  for(const mode of ['demo','unknown',''])assert.equal(sharedMasterAllowed(storage(mode)),false);
  assert.equal(sharedMasterAllowed({getItem(){throw Error('Storage unavailable');}}),false);
  let reads=0,exports=0,commits=0,opens=0;
  const options={storage:storage('demo'),read:async()=>{reads++;throw Error('must not read');},download(){exports++;},commit(){commits++;},openRecord(){opens++;}};
  const root={textContent:'PRIVATE',hidden:false,replaceChildren(){this.textContent='';}};
  mountCentralPlantMaster(root,options);
  assert.match(root.textContent,/Demo-Modus nicht verfügbar/);
  await mountMasterOverview(root,options);
  assert.equal(root.textContent,'');
  assert.equal(root.hidden,true);
  assert.deepEqual([reads,exports,commits,opens],[0,0,0,0]);
});

test('shared master writes are rejected before opening IndexedDB if presentation scope is denied',async()=>{
  const {commitLocalMaster,commitDirectMaster}=await import('../js/central-plant-master.js');
  const snapshot={rows:[],revision:0},allowed=()=>false;
  await assert.rejects(commitLocalMaster(snapshot,[{scope:'production',plants:[p('personal')]}],['production'],{allowed}),/Speicherung gesperrt/);
  await assert.rejects(commitDirectMaster(snapshot,[p('direct')],{allowed}),/Speicherung gesperrt/);
  assert.deepEqual(snapshot,{rows:[],revision:0});
});

test('shared overview drops late read results when workspace changes during loading',async()=>{
  const {mountMasterOverview}=await import('../js/central-plant-master-ui.js');
  let mode='production',resolveRead,shown=false;
  const root={isConnected:true,hidden:true,textContent:'',set innerHTML(value){shown=true;},replaceChildren(){this.textContent='';}};
  const pending=mountMasterOverview(root,{storage:{getItem:()=>mode},read:()=>new Promise(resolve=>{resolveRead=resolve;}),openRecord(){throw Error('must not open');}});
  mode='demo';
  resolveRead({rows:[{master:{name:'PRIVATE CANARY'}}],revision:4});
  await pending;
  assert.equal(shown,false);
  assert.equal(root.hidden,true);
});
