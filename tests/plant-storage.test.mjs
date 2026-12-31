import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlantSnapshot,assertPlantRevision,writePlantSnapshot} from '../js/services/plant-storage.js';

const primaryKey='plants',backupKey='backup',reserveKey='reserve';
const snapshot=(count=1)=>JSON.stringify(Array.from({length:count},(_,i)=>({id:'test-'+i,master:{name:'Musteranlage '+i},address:{state:'Bayern',latitude:'48.1',longitude:'11.5'},visits:[]})));
function memoryStorage(initial={},hook=()=>{}){
  const values=new Map(Object.entries(initial)),writes=[];
  return {values,writes,getItem:key=>values.get(key)??null,setItem(key,value){hook(key,value,values);writes.push(key);values.set(key,String(value));},removeItem:key=>values.delete(key)};
}
function commit(storage,expected,payload,extra={}){
  return writePlantSnapshot(storage,{primaryKey,backupKey,expected,payload,...extra});
}
test('missing storage is distinct from malformed, duplicate or unidentifiable records',()=>{
  assert.deepEqual(parsePlantSnapshot(null),[]);
  assert.deepEqual(parsePlantSnapshot('[]'),[]);
  for(const raw of ['', 'null', '{}','[null]','[{}]','[{"id":" "}]','[{"id":"x"},{"id":"x"}]','broken']){
    assert.throws(()=>parsePlantSnapshot(raw),{code:'invalid'});
  }
  for(const raw of ['broken','[{}]','[{"id":"x"},{"id":"x"}]']){
    const storage=memoryStorage({plants:raw,backup:'old'});
    assert.throws(()=>commit(storage,raw,snapshot()),{code:'invalid'});
    assert.equal(storage.getItem(primaryKey),raw);
    assert.deepEqual(storage.writes,[]);
  }
});
test('unchanged snapshots do not write either primary or backup',()=>{
  const base=snapshot(),storage=memoryStorage({plants:base,backup:'old'},()=>{throw Error('quota')});
  assert.equal(commit(storage,base,base),false);
  assert.deepEqual(storage.writes,[]);
});
test('stale tab stops without touching newer data or backup',()=>{
  const base=snapshot(),newer=snapshot(2),storage=memoryStorage({plants:newer,backup:'old'});
  assert.throws(()=>assertPlantRevision(storage,primaryKey,base),{code:'conflict'});
  assert.throws(()=>commit(storage,base,snapshot(3)),{code:'conflict'});
  assert.equal(storage.getItem(primaryKey),newer);assert.equal(storage.getItem(backupKey),'old');
  assert.deepEqual(storage.writes,[]);
});
test('a concurrent write detected during backup creation is not overwritten',()=>{
  const base=snapshot(),newer=snapshot(2),storage=memoryStorage({plants:base,backup:'old'},(key,value,values)=>{
    if(key===backupKey)values.set(primaryKey,newer);
  });
  assert.throws(()=>commit(storage,base,snapshot(3)),{code:'conflict'});
  assert.equal(storage.getItem(primaryKey),newer);
  assert.ok(!storage.writes.includes(primaryKey));
});
test('quota at backup or primary retains previous primary and backup',()=>{
  const base=snapshot();
  for(const failedKey of [backupKey,primaryKey]){
    const storage=memoryStorage({plants:base,backup:'old'},(key,value)=>{if(key===failedKey&&value!=='old')throw Error('quota');});
    assert.throws(()=>commit(storage,base,snapshot(2)),{code:'write'});
    assert.equal(storage.getItem(primaryKey),base);assert.equal(storage.getItem(backupKey),'old');
  }
});
test('import reservation failure does not alter primary or leave temporary storage',()=>{
  const base=snapshot(),storage=memoryStorage({plants:base,backup:'old'},key=>{if(key===reserveKey)throw Error('quota');});
  assert.throws(()=>commit(storage,base,snapshot(2),{reserveKey}),{code:'write'});
  assert.equal(storage.getItem(primaryKey),base);assert.equal(storage.getItem(backupKey),'old');
  assert.equal(storage.getItem(reserveKey),null);
});
test('successful import and later edit keep the previous primary as backup',()=>{
  const base=snapshot(),more=snapshot(1427),storage=memoryStorage({plants:base,backup:'old'});
  assert.equal(commit(storage,base,more,{reserveKey}),true);
  assert.equal(storage.getItem(reserveKey),null);
  assert.equal(storage.getItem(backupKey),base);
  const updated=JSON.parse(more);updated[0].master.name='Bearbeitet';
  assert.equal(commit(storage,more,JSON.stringify(updated)),true);
  assert.equal(storage.getItem(backupKey),more);
  assert.equal(JSON.parse(storage.getItem(primaryKey))[0].master.name,'Bearbeitet');
});
test('synthetic snapshots round-trip at 100, 1000, 5000 and 10000 records (not a browser quota test)',()=>{
  for(const count of [100,1000,5000,10000]){
    const next=snapshot(count),storage=memoryStorage();
    assert.equal(commit(storage,null,next),true);
    assert.equal(parsePlantSnapshot(storage.getItem(primaryKey)).length,count);
    assert.equal(commit(storage,next,next),false);
    assert.equal(storage.writes.length,1);
  }
});
