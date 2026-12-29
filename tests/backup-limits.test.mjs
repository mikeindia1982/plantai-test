import test from 'node:test';
import assert from 'node:assert/strict';
import {LIMITS,createBudget} from '../js/services/backup-limits.js';
import {LIMITS as validatorLimits,validateBackup} from '../js/services/backup-validator.js';
import {createBackup} from '../js/services/backup-service.js';
const storage=value=>({length:1,key:()=> 'abwasser-menu-v07',getItem:()=>value});
const idb={databases:async()=>[]};
test('shared limits and valid bounded export',async()=>{
 assert.equal(LIMITS,validatorLimits);
 const a=await createBackup({storage:storage('synthetic'),idb});
 const r=await validateBackup(JSON.stringify(a));
 assert.equal(r.valid,true);assert.equal(r.restoreReady,false);
});
test('export rejects oversized raw local value before opening databases',async()=>{
 let enumerated=0;
 await assert.rejects(createBackup({storage:storage('x'.repeat(LIMITS.archiveBytes)),idb:{databases:async()=>{enumerated++;return []}}}),/ARCHIVE_SIZE/);
 assert.equal(enumerated,1);
});
test('shared budget rejects individual and aggregate binary, nodes, records, depth and array limits',()=>{
 assert.throws(()=>createBudget().binary(LIMITS.binaryBytes+1),/BINARY_SIZE/);
 const b=createBudget();b.binary(LIMITS.binaryBytes);assert.throws(()=>b.binary(LIMITS.totalBinaryBytes-LIMITS.binaryBytes+1),/BINARY_SIZE/);
 const r=createBudget();for(let i=0;i<LIMITS.records;i++)r.record();assert.throws(()=>r.record(),/RECORD_LIMIT/);
 const n=createBudget();for(let i=0;i<LIMITS.nodes;i++)n.node(0);assert.throws(()=>n.node(0),/VALUE_LIMIT/);
 assert.throws(()=>createBudget().node(LIMITS.depth+1),/VALUE_LIMIT/);
 assert.throws(()=>createBudget().array(LIMITS.arrayLength+1),/ARRAY_LIMIT/);
});
