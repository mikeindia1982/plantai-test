import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlantRepository,plantKey,plantWorkspaceKey,makePlantRow,PLANT_MARKER_SCHEMA} from '../js/repositories/plant-repository.js';
import {inspectLegacyPlants,stageLegacyPlants,LEGACY_PLANT_KEYS as K} from '../js/services/plant-migration.js';

// Transaction model for Node logic checks only; native IDB is separately
// covered by the isolated Chromium test. No browser-quota claims here.
function memoryDB(){
  const data={plants:new Map(),settings:new Map()},writes=[];
  let failAt=null;
  const keyRange={bound:(lower,upper)=>({lower,upper})};
  const db={transaction(names,mode){
    const working=Object.fromEntries(names.map(n=>[n,new Map(data[n])]));
    const queue=[],changes=[];let aborted=false;
    const tx={error:null,abort(){if(aborted)return;aborted=true;queueMicrotask(()=>tx.onabort?.());},objectStore(name){
      const map=working[name];
      const req=fn=>{const r={};queue.push([r,fn]);return r;};
      const items=range=>[...map].filter(([key])=>key>=range.lower&&key<=range.upper).map(([,value])=>structuredClone(value));
      const write=(op,row)=>req(()=>{if(mode!=='readwrite')throw Error('readonly');if(failAt===row.id)throw Error('synthetic quota');if(op==='add'&&map.has(row.id))throw Error('duplicate');map.set(row.id,structuredClone(row));changes.push([name,row.id]);return row.id;});
      return {get:id=>req(()=>structuredClone(map.get(id))),getAll:range=>req(()=>items(range)),count:range=>req(()=>items(range).length),add:row=>write('add',row),put:row=>write('put',row)};
    }};
    queueMicrotask(()=>{
      try{
        for(let i=0;i<queue.length&&!aborted;i++){const [r,fn]=queue[i];r.result=fn();r.onsuccess?.({target:r});}
        if(!aborted){if(mode==='readwrite'){for(const name of names)data[name]=working[name];writes.push(...changes);}tx.oncomplete?.();}
      }catch(e){tx.error=e;tx.onerror?.();tx.abort();}
    });
    return tx;
  }};
  return {data,writes,repository:createPlantRepository({open:async()=>db,keyRange}),failOn:id=>{failAt=id;}};
}
const plant=(id='a',i=0)=>({id,master:{name:'Fiktive Anlage '+i,notes:'lokal'},address:{state:'Brandenburg'},contacts:[{name:'Fiktiv'}],visits:[{id:'v',notes:'Original'}],actions:[{id:'t'}],parameters:{pOut:'0.3'},unknownLegacy:{nested:[1,null,true]}});
const fakeStorage=entries=>{const map=new Map(Object.entries(entries));return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),map};};
const raw=records=>JSON.stringify(records);
const ws=records=>JSON.stringify({schema:'vta-workspace-snapshot-v01',values:{[K.primary]:raw(records)}});
const digest='a'.repeat(64);

test('namespace and original IDs are distinct, invalid records rejected',()=>{
  assert.notEqual(plantKey('demo','same'),plantKey('production','same'));
  for(const p of [{id:''},{id:'a',n:NaN},{id:'a',x:undefined},{id:'a',v:new Date()}])assert.throws(()=>makePlantRow('demo',p));
  assert.throws(()=>plantKey('foreign','a'));
});
test('migration stages and verifies both workspaces, preserves arbitrary fields and raw sources',async()=>{
  const {repository,data,writes}=memoryDB();
  data.plants.set('foreign',{id:'foreign',keep:true});data.settings.set('foreign',{id:'foreign',keep:true});
  const storage=fakeStorage({[K.mode]:'production',[K.primary]:raw([plant('same'),plant('second')]),[K.backup]:raw([plant('old')]),[K.demo]:ws([plant('same',3)])});
  const before=JSON.stringify([...storage.map]);
  await assert.rejects(stageLegacyPlants({storage,repository}),/Freigabe/);
  const plan=await inspectLegacyPlants(storage);
  assert.deepEqual(plan.workspaces.map(w=>[w.scope,w.plants.length]),[['production',2],['demo',1]]);
  const result=await stageLegacyPlants({storage,repository,approved:true});
  assert.deepEqual(result,{status:'verified-staged',counts:[{scope:'production',count:2},{scope:'demo',count:1}],legacyRetained:true,activation:false});
  assert.equal(JSON.stringify([...storage.map]),before);
  assert.deepEqual((await repository.readWorkspace('production')).rows[0].plant,plant('same'));
  assert.deepEqual((await repository.readWorkspace('demo')).rows[0].plant,plant('same',3));
  assert.deepEqual(data.plants.get('foreign'),{id:'foreign',keep:true});
  const count=writes.length;
  assert.deepEqual(await stageLegacyPlants({storage,repository,approved:true}),result);
  assert.equal(writes.length,count);
  await assert.rejects(repository.save('production',plant('same',4),1),{code:'inactive'});
});
test('active demo selects inactive personal source, malformed or missing sources fail closed',async()=>{
  const personal=ws([plant('p')]),active=raw([plant('d')]);
  const s=fakeStorage({[K.mode]:'demo',[K.primary]:active,[K.production]:personal});
  const plan=await inspectLegacyPlants(s);
  assert.deepEqual(plan.workspaces.map(w=>[w.scope,w.plants[0].id]),[['demo','d'],['production','p']]);
  for(const source of [
    {[K.mode]:'demo',[K.primary]:active},
    {[K.mode]:'production',[K.primary]:'broken'},
    {[K.mode]:'production',[K.primary]:raw([plant(),plant()])},
    {[K.mode]:'production',[K.primary]:active,[K.demo]:'{}'}
  ])await assert.rejects(inspectLegacyPlants(fakeStorage(source)));
});
test('atomic abort cannot leave half a workspace or alter legacy data',async()=>{
  const {repository,failOn,data}=memoryDB();
  const storage=fakeStorage({[K.primary]:raw([plant('a'),plant('b')]),[K.demo]:ws([plant('d')])});
  const before=JSON.stringify([...storage.map]);failOn(plantKey('demo','d'));
  await assert.rejects(stageLegacyPlants({storage,repository,approved:true}),/quota/);
  assert.equal(data.plants.size,0);assert.equal(data.settings.size,0);
  assert.equal(JSON.stringify([...storage.map]),before);
});
test('legacy changes after staging are rejected; original and staged remain',async()=>{
  const {repository}=memoryDB(),storage=fakeStorage({[K.primary]:raw([plant('a')])});
  const proxy={readWorkspace:scope=>repository.readWorkspace(scope),async stageWorkspaces(rows){await repository.stageWorkspaces(rows);storage.setItem(K.primary,raw([plant('a',2)]));}};
  await assert.rejects(stageLegacyPlants({storage,repository:proxy,approved:true}),/Quelle hat sich geändert/);
  assert.equal((await repository.readWorkspace('production')).marker.state,'staged');
  assert.equal(JSON.parse(storage.getItem(K.primary))[0].master.name,'Fiktive Anlage 2');
  await assert.rejects(stageLegacyPlants({storage,repository,approved:true}),/stimmen nicht/);
});
test('one active update writes only that row; stale and missing revisions reject',async()=>{
  const {repository,data,writes}=memoryDB();
  // Synthetic active marker for adapter-only testing; no production activation path.
  const marker={id:plantWorkspaceKey('production'),schema:PLANT_MARKER_SCHEMA,workspace:'production',sourceDigest:digest,state:'active',originalCount:2,nextOrdinal:2};
  data.settings.set(marker.id,marker);
  for(const [i,p] of [plant('a'),plant('b')].entries()){const r=makePlantRow('production',p,1,i);data.plants.set(r.id,r);}
  const updated=await repository.save('production',plant('a',2),1);
  assert.equal(updated.revision,2);
  assert.deepEqual(writes,[['plants',plantKey('production','a')]]);
  assert.deepEqual((await repository.readWorkspace('production')).rows[1].plant,plant('b'));
  await assert.rejects(repository.save('production',plant('a',3),1),{code:'conflict'});
  await assert.rejects(repository.save('production',plant('a',3)),{code:'revision'});
  await repository.save('production',plant('new'),null);
  assert.equal((await repository.readWorkspace('production')).rows.length,3);
  assert.equal(await repository.readWorkspace('demo'),null);
});
test('synthetic scale 1427, 5000 and 10000 records; Node model, not iPhone quota',async()=>{
  for(const n of [1427,5000,10000]){
    const {repository,writes}=memoryDB();
    const records=Array.from({length:n},(_,i)=>plant('synthetic-'+i,i));
    const s=fakeStorage({[K.primary]:raw(records)});
    const result=await stageLegacyPlants({storage:s,repository,approved:true});
    assert.equal(result.counts[0].count,n);
    assert.equal(writes.filter(([store])=>store==='plants').length,n);
  }
});
