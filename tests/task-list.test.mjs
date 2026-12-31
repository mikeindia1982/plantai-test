import test from "node:test";
import assert from "node:assert/strict";
import {taskBucket,taskEntries,filterTaskEntries} from "../js/task-list.js";

const today="2026-12-31";

test("task groups distinguish due dates, undated and completed work",()=>{
  assert.equal(taskBucket({dueDate:"2026-12-30"},today),"overdue");
  assert.equal(taskBucket({dueDate:today},today),"today");
  assert.equal(taskBucket({dueDate:"2027-01-01"},today),"upcoming");
  assert.equal(taskBucket({dueDate:""},today),"undated");
  assert.equal(taskBucket({dueDate:"invalid"},today),"undated");
  assert.equal(taskBucket({status:"done",dueDate:"2026-12-30"},today),"done");
});

test("global list keeps all plants and sorts priority within groups",()=>{
  const plants=[{master:{name:"Musterstadt"},actions:[
    {id:"normal",title:"Laborbericht",dueDate:today},
    {id:"high",title:"Rückruf",priority:"high",dueDate:today},
    {id:"none",title:"Kontrolle"},
    {id:"archive",title:"Angebot",status:"done",dueDate:today}]},
    {master:{name:"Nord"},actions:[{id:"old",title:"Tank prüfen",dueDate:"2026-12-30"}]}];
  const before=JSON.stringify(plants);
  const entries=taskEntries(plants,today);
  assert.deepEqual(filterTaskEntries(entries,"open").map(item=>item.action.id),["old","high","normal","none"]);
  assert.deepEqual(filterTaskEntries(entries,"today").map(item=>item.action.id),["high","normal"]);
  assert.deepEqual(filterTaskEntries(entries,"overdue","NORD").map(item=>item.action.id),["old"]);
  assert.equal(filterTaskEntries(entries,"done")[0].action.id,"archive");
  assert.equal(filterTaskEntries(entries,"open","anGeBoT").length,0);
  assert.equal(JSON.stringify(plants),before);
});
