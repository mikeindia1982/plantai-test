import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlantRepository,plantKey,plantWorkspaceKey,makePlantRow,PLANT_MARKER_SCHEMA,STORAGE_TEST_SCOPE} from '../js/repositories/plant-repository.js';
import {openPlantMasterEditor,commitPlantMasterEditor,editPlantMaster,plantMasterFields} from '../js/services/plant-write-session.js';
import {inspectLegacyPlants,stageLegacyPlants,LEGACY_PLANT_KEYS as K} from '../js/services/plant-migration.js';

// Transaction model for Node logic checks only; native IDB is separately
// covered by the isolated Chromium test. No browser-quota claims here.
function memoryDB(options={}){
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
      return {get:id=>req(()=>structuredClone(map.get(id))),getAll:range=>req(()=>items(range)),count:range=>req(()=>items(range).length),add:row=>write('add',row),put:row=>write('put',row),delete:id=>req(()=>{if(mode!=='readwrite')throw Error('readonly');if(failAt===id)throw Error('synthetic quota');map.delete(id);changes.push([name,id]);})};
    }};
    queueMicrotask(()=>{
      try{
        for(let i=0;i<queue.length&&!aborted;i++){const [r,fn]=queue[i];r.result=fn();r.onsuccess?.({target:r});}
        if(!aborted){if(mode==='readwrite'){for(const name of names)data[name]=working[name];writes.push(...changes);}tx.oncomplete?.();}
      }catch(e){tx.error=e;tx.onerror?.();tx.abort();}
    });
    return tx;
  }};
  return {data,writes,repository:createPlantRepository({open:async()=>db,keyRange,...options}),failOn:id=>{failAt=id;}};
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
test('isolated write test seeds only synthetic records and refuses migration into test scope',async()=>{
  const {repository,writes}=memoryDB();
  await repository.stageWorkspaces([{scope:'production',sourceDigest:digest,plants:[plant('p')]},{scope:'demo',sourceDigest:digest,plants:[plant('d')]}]);
  const before=await repository.readWorkspace('demo');
  assert.equal(await repository.initializeWriteTest(),true);
  const rows=await repository.readWorkspace(STORAGE_TEST_SCOPE);
  assert.equal(rows.marker.state,'active');assert.equal(rows.rows.length,3);
  assert.ok(rows.rows.every(r=>r.plantId.startsWith('r44-synthetic-')));
  assert.deepEqual(await repository.readWorkspace('demo'),before);
  const n=writes.length;
  assert.equal(await repository.initializeWriteTest(),false);assert.equal(writes.length,n);
  await assert.rejects(repository.stageWorkspaces([{scope:STORAGE_TEST_SCOPE,sourceDigest:digest,plants:[plant('a')]}]),{code:'stage'});
});
test('editor persists one record, preserves unedited fields, rejects stale revision and writes nothing for no-op',async()=>{
  const {repository,writes}=memoryDB();
  await repository.initializeWriteTest();
  const id='r44-synthetic-nord',base=await openPlantMasterEditor({repository,scope:STORAGE_TEST_SCOPE,plantId:id});
  const old=structuredClone(base.base),count=writes.length;
  const draft={...base.fields,name:'Fiktiv geändert',capacityPE:'18000'};
  const applied=await commitPlantMasterEditor({repository,session:base,fields:draft,now:'2027-01-01T00:00:00Z'});
  assert.equal(applied.changed,true);assert.equal(applied.session.revision,2);
  assert.deepEqual(writes.slice(count),[['plants',plantKey(STORAGE_TEST_SCOPE,id)]]);
  const changed=applied.session.base;
  assert.equal(changed.master.name,draft.name);assert.equal(changed.master.capacityPE,'18000');
  for(const field of ['visits','actions','contacts','address','operator','parameters'])assert.deepEqual(changed[field],old[field]);
  assert.equal(changed.master.notes,old.master.notes);
  const n=writes.length;
  assert.equal((await commitPlantMasterEditor({repository,session:applied.session,fields:applied.session.fields})).changed,false);
  assert.equal(writes.length,n);
  await assert.rejects(commitPlantMasterEditor({repository,session:base,fields:draft}),{code:'conflict'});
  await assert.rejects(commitPlantMasterEditor({repository,session:applied.session,fields:{...draft,capacityPE:'-1'}}),{code:'validation'});
  assert.equal(writes.length,n);
});
test('legacy representations and unknown master fields survive unchanged edits',()=>{
  const base={id:'a',master:{name:'A',type:'legacy',capacityPE:'unbekannt',notes:'Original',custom:3},operator:{name:'B',customerNumber:'C'},updatedAt:'original'};
  const fields=plantMasterFields(base);
  assert.deepEqual(editPlantMaster(base,fields),base);
  const changed=editPlantMaster(base,{...fields,name:'Neu'},'now');
  assert.deepEqual(changed.master,{...base.master,name:'Neu'});
  assert.deepEqual(changed.operator,base.operator);
});
test('batch revision conflict or write failure rolls all target changes back; duplicate ID rejected',async()=>{
  const {repository,writes,failOn}=memoryDB();await repository.initializeWriteTest();
  const scope=STORAGE_TEST_SCOPE,rows=(await repository.readWorkspace(scope)).rows;
  const a=rows[0],b=rows[1],changedA={...a.plant,master:{...a.plant.master,name:'A neu'}},changedB={...b.plant,master:{...b.plant.master,name:'B neu'}};
  const n=writes.length;
  await assert.rejects(repository.saveChanges(scope,[{plant:changedA,expectedRevision:1},{plant:changedB,expectedRevision:2}]),{code:'conflict'});
  await assert.rejects(repository.saveChanges(scope,[{plant:changedA,expectedRevision:1},{plant:changedA,expectedRevision:1}]),{code:'changes'});
  failOn(b.id);
  await assert.rejects(repository.saveChanges(scope,[{plant:changedA,expectedRevision:1},{plant:changedB,expectedRevision:1}]),/quota/);
  assert.deepEqual((await repository.readWorkspace(scope)).rows,rows);
  assert.equal(writes.length,n);
  failOn(null);
  const result=await repository.saveChanges(scope,[{plant:changedA,expectedRevision:1},{plant:changedB,expectedRevision:1}]);
  assert.equal(result.length,2);assert.ok(result.every(r=>r.changed&&r.row.revision===2));
  assert.deepEqual(writes.slice(n),[['plants',a.id],['plants',b.id]]);
});

test('shared task and appointment operations preserve unrelated fields and roll back failed legacy saves',async()=>{
  const {applyPlantOperation,commitLegacyPlantOperation}=await import('../js/services/plant-operations.js');
  const now='2026-12-31T12:00:00.000Z',base=plant(),original=structuredClone(base);
  const create={kind:'task.create',entry:{id:'new',title:' Rückruf ',priority:'high',taskType:'commercial',contactName:'Fiktiv'}};
  const added=applyPlantOperation(base,create,now);
  assert.deepEqual(base,original);assert.equal(added.actions[1].title,'Rückruf');assert.equal(added.actions[1].createdAt,now);
  assert.deepEqual(added.visits,original.visits);
  assert.throws(()=>applyPlantOperation(added,create,now),{code:'validation'});
  assert.equal(commitLegacyPlantOperation(base,create,()=>false,now),false);assert.deepEqual(base,original);
  assert.throws(()=>commitLegacyPlantOperation(base,create,()=>{throw Error('quota')},now),/quota/);assert.deepEqual(base,original);
  assert.equal(commitLegacyPlantOperation(base,create,()=>true,now),true);assert.deepEqual(base,added);
  const done=applyPlantOperation(base,{kind:'task.toggle',id:'new'},now);
  assert.equal(done.actions[1].status,'done');assert.equal(done.actions[1].completedAt,now);
  done.actions[1].completionOutcome='followup';
  const reopened=applyPlantOperation(done,{kind:'task.toggle',id:'new'},now);
  assert.equal(reopened.actions[1].completionOutcome,'');assert.equal(reopened.actions[1].completedAt,'');
  assert.deepEqual(applyPlantOperation(reopened,{kind:'task.delete',id:'new'},now).actions,original.actions);
  const entry={id:'n',start:'2027-01-05T10:00',end:'2027-01-05T11:00',title:'Besuch',status:'planned',findings:[{id:'f'}]};
  const visit=applyPlantOperation(base,{kind:'visit.create',entry},now);
  const edited=applyPlantOperation(visit,{kind:'visit.update',entry:{id:'n',start:entry.start,end:entry.end,title:'Geändert'}},now);
  assert.deepEqual(edited.visits.find(v=>v.id==='n').findings,entry.findings);
  const closed=applyPlantOperation(edited,{kind:'visit.complete',id:'n'},now);
  assert.equal(closed.visits.find(v=>v.id==='n').status,'done');
  assert.equal(applyPlantOperation(closed,{kind:'visit.complete',id:'n'},now),closed);
  assert.deepEqual(applyPlantOperation(closed,{kind:'visit.delete',id:'n'},now).visits,original.visits);
  assert.deepEqual(closed.unknownLegacy,original.unknownLegacy);
});

test('indexed operations use expected revision, preserve failed drafts and isolate changes',async()=>{
  const {commitPlantOperation}=await import('../js/services/plant-write-session.js');
  const {repository,writes,failOn}=memoryDB();
  await repository.initializeWriteTest();
  const before=await repository.readWorkspace(STORAGE_TEST_SCOPE),id=before.rows[0].plantId;
  const session=await openPlantMasterEditor({repository,scope:STORAGE_TEST_SCOPE,plantId:id});
  const operation={kind:'task.create',entry:{id:'new',title:'Test'}};
  const count=writes.length;
  const res=await commitPlantOperation({repository,session,operation});
  assert.equal(res.session.revision,session.revision+1);
  assert.equal(writes.length,count+1);
  assert.deepEqual((await repository.readWorkspace(STORAGE_TEST_SCOPE)).rows.filter(r=>r.plantId!==id),before.rows.filter(r=>r.plantId!==id));
  await assert.rejects(commitPlantOperation({repository,session,operation}),{code:'conflict'});
  failOn(plantKey(STORAGE_TEST_SCOPE,id));
  await assert.rejects(commitPlantOperation({repository,session:res.session,operation:{kind:'task.toggle',id:'new'}}));
  assert.deepEqual((await repository.readOne(STORAGE_TEST_SCOPE,id)).row.plant,res.session.base);
});

test('runtime writes only changed hydrated record, explicit delete and conflict gates',async()=>{
  const {createPlantRuntime}=await import('../js/services/plant-runtime.js');
  const {repository,writes}=memoryDB();await repository.initializeWriteTest();
  const {rows}=await repository.readWorkspace(STORAGE_TEST_SCOPE);
  const records=rows.map(r=>({...r.plant,viewDefault:true}));
  const runtime=createPlantRuntime({repository,scope:STORAGE_TEST_SCOPE,rows,viewRecords:records});
  const count=writes.length;
  assert.deepEqual(await runtime.commit(records),{changed:0});assert.equal(writes.length,count);
  records[1].master.name='Geändert';
  assert.deepEqual(await runtime.commit(records),{changed:1});assert.equal(writes.length,count+1);
  assert.deepEqual((await repository.readWorkspace(STORAGE_TEST_SCOPE)).rows[0],rows[0]);
  await assert.rejects(runtime.commit(records.slice(1)),{code:'delete'});
  assert.deepEqual(await runtime.commit(records.slice(1),{allowDelete:true}),{changed:1});
  assert.equal(await repository.readOne(STORAGE_TEST_SCOPE,rows[0].plantId),null);
});

test('verified activation only in explicit test mode, atomic mismatch and archive round trip',async()=>{
  const {repository}=memoryDB({isolatedTestActivation:true});
  const workspaces=[{scope:'production',sourceDigest:'a'.repeat(64),plants:[plant('personal')]},{scope:'demo',sourceDigest:'b'.repeat(64),plants:[plant('demo')]}];
  await repository.stageWorkspaces(workspaces);
  const corrupt=structuredClone(workspaces);corrupt[1].plants[0].master.name='different';
  await assert.rejects(repository.activateVerifiedWorkspaces(corrupt),{code:'stage'});
  assert.equal((await repository.readWorkspace('production')).marker.state,'staged');
  await repository.activateVerifiedWorkspaces(workspaces);
  assert.equal((await repository.readWorkspace('production')).marker.state,'active');
  await repository.initializeWriteTest();
  const {exportPlantTestArchive,restorePlantTestArchive}=await import('../js/services/plant-archive.js');
  const {RECOVERY_TEST_SCOPE}=await import('../js/repositories/plant-repository.js');
  const {rows}=await repository.readWorkspace(STORAGE_TEST_SCOPE);
  const row=rows[0],updated=structuredClone(row.plant);
  updated.visits[0].photos=[{id:'p',dataUrl:'data:image/png;base64,AAECAw=='}];
  await repository.save(STORAGE_TEST_SCOPE,updated,row.revision);
  const archive=await exportPlantTestArchive(repository);
  await assert.rejects(restorePlantTestArchive(repository,archive.replace('Fiktiver Besuch','Verändert')),/Prüfsumme/);
  assert.equal(await restorePlantTestArchive(repository,archive),rows.length);
  const restored=await repository.readWorkspace(RECOVERY_TEST_SCOPE);
  assert.deepEqual(restored.rows.map(r=>[r.plant,r.revision,r.ordinal]),(await repository.readWorkspace(STORAGE_TEST_SCOPE)).rows.map(r=>[r.plant,r.revision,r.ordinal]));
  await assert.rejects(restorePlantTestArchive(repository,archive),{code:'exists'});
  const disabled=memoryDB().repository;
  await assert.rejects(disabled.activateVerifiedWorkspaces(workspaces),{code:'inactive'});
});

test('migration test activation rechecks preserved legacy source and rejects changes before activation',async()=>{
 const {activateLegacyPlantsForTest}=await import('../js/services/plant-migration.js');
 const {repository}=memoryDB({isolatedTestActivation:true});
 const storage=fakeStorage({[K.mode]:'demo',[K.primary]:raw([plant('d')]),[K.production]:ws([plant('p')])});
 const before=JSON.stringify([...storage.map]);
 await stageLegacyPlants({storage,repository,approved:true});
 await assert.rejects(activateLegacyPlantsForTest({storage,repository,approved:true}),/stillgelegte/);
 storage.setItem(K.primary,raw([plant('changed')]));
 await assert.rejects(activateLegacyPlantsForTest({storage,repository,approved:true,quiescent:true}),/Migrationsmarker|Anlagenakte/);
 assert.equal((await repository.readWorkspace('demo')).marker.state,'staged');
 storage.setItem(K.primary,raw([plant('d')]));
 const done=await activateLegacyPlantsForTest({storage,repository,approved:true,quiescent:true});
 assert.equal(done.status,'active-test-only');assert.equal(JSON.stringify([...storage.map]),before);
 assert.equal((await repository.readWorkspace('production')).marker.state,'active');
});
