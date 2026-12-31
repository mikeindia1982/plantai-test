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
