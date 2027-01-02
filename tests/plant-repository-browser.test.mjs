import test from 'node:test';
import assert from 'node:assert/strict';
const endpoint=process.env.VTA_TEST_CDP;
const base=process.env.VTA_TEST_URL||'http://127.0.0.1:5501/';
async function isolatedBrowser(run){
  const url=new URL(base);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Local test origin required');
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname),'Local CDP required');
  const version=await (await fetch(endpoint+'/json/version')).json();
  const ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let seq=0,context;const pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},60000);
    pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });
  try{
    context=(await call('Target.createBrowserContext')).browserContextId;
    const {targetId}=await call('Target.createTarget',{url:'about:blank',browserContextId:context});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(m,p={})=>call(m,p,sessionId);
    await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
    const navigate=async()=>{
      await send('Page.navigate',{url:new URL('tests/fixtures/backup-browser.html',url).href});
      for(let i=0;i<100;i++){if(await evaluate("document.title==='RP-02 synthetic backup fixture' && document.readyState==='complete'"))return;await new Promise(r=>setTimeout(r,100));}
      throw Error('Fixture did not load');
    };
    const evaluate=async expression=>{
      const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    await navigate();
    await run(evaluate,navigate,send,url);
  }finally{try{if(context)await call('Target.disposeBrowserContext',{browserContextId:context});}finally{ws.close();}}
}
test('real IndexedDB stages 1427 legacy plants, isolates demo, survives reload and rejects stale writes',{skip:!endpoint,timeout:120000},async()=>{
  await isolatedBrowser(async(evaluate,navigate)=>{
    const result=await evaluate(`(async()=>{
      const {createPlantRepository,plantWorkspaceKey}=await import('../../js/repositories/plant-repository.js');
      const {stageLegacyPlants,LEGACY_PLANT_KEYS:K}=await import('../../js/services/plant-migration.js');
      const {STORES,putOne,getOne}=await import('../../js/db/database.js');
      const p=Array.from({length:1427},(_,i)=>({id:'s'+i,master:{name:'Demo '+i,notes:'Original'},visits:[{id:'v'+i,notes:'Notiz'}]}));
      const d=[{id:'s0',master:{name:'Nur Demo'}}];
      localStorage.setItem(K.mode,'production');localStorage.setItem(K.primary,JSON.stringify(p));
      localStorage.setItem(K.backup,JSON.stringify(p.slice(0,1)));
      localStorage.setItem(K.demo,JSON.stringify({schema:'vta-workspace-snapshot-v01',values:{[K.primary]:JSON.stringify(d)}}));
      const before=Object.values(K).map(k=>localStorage.getItem(k));
      await putOne(STORES.plants,{id:'foreign',keep:true});
      const repo=createPlantRepository();
      await stageLegacyPlants({storage:localStorage,repository:repo,approved:true});
      await stageLegacyPlants({storage:localStorage,repository:repo,approved:true});
      const current=await repo.readWorkspace('production'),demo=await repo.readWorkspace('demo');
      let blocked=false,stale=false;
      try{await repo.save('production',p[0],1)}catch(e){blocked=e.code==='inactive'}
      // Only in this disposable synthetic browser context: prepare an active marker to test CAS.
      await putOne(STORES.settings,{...current.marker,state:'active'});
      await repo.save('production',{...p[0],master:{...p[0].master,name:'Bearbeitet'}},1);
      try{await repo.save('production',p[0],1)}catch(e){stale=e.code==='conflict'}
      return {count:current.rows.length,demo:demo.rows[0].plant.master.name,blocked,stale,foreign:(await getOne(STORES.plants,'foreign')).keep,legacy:JSON.stringify(before)===JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)))};
    })()`);
    assert.deepEqual(result,{count:1427,demo:'Nur Demo',blocked:true,stale:true,foreign:true,legacy:true});
    await navigate();
    assert.deepEqual(await evaluate(`(async()=>{const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');const r=await createPlantRepository().readWorkspace('production');return {count:r.rows.length,name:r.rows[0].plant.master.name,revision:r.rows[0].revision}})()`),{count:1427,name:'Bearbeitet',revision:2});
  });
});
test('real IndexedDB stages 5000 and 10000 independent synthetic plant rows',{skip:!endpoint,timeout:120000},async()=>{
  await isolatedBrowser(async evaluate=>{
    const counts=await evaluate(`(async()=>{
      const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
      const repo=createPlantRepository(),rows=n=>Array.from({length:n},(_,i)=>({id:'s'+i,master:{name:'Demo '+i},visits:[]}));
      await repo.stageWorkspaces([{scope:'production',sourceDigest:'a'.repeat(64),plants:rows(10000)},{scope:'demo',sourceDigest:'b'.repeat(64),plants:rows(5000)}]);
      return [(await repo.readWorkspace('production')).rows.length,(await repo.readWorkspace('demo')).rows.length];
    })()`);
    assert.deepEqual(counts,[10000,5000]);
    const single=await evaluate(`(async()=>{
      const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
      const {STORES,putOne}=await import('../../js/db/database.js');
      const repo=createPlantRepository(),initial=await repo.readWorkspace('production');
      await putOne(STORES.settings,{...initial.marker,state:'active'}); // synthetic context only
      const a=await repo.readOne('production','s0'),b=await repo.readOne('production','s9999');
      const updated={...a.row.plant,master:{name:'Demo geändert'}};
      const [first]=await repo.saveChanges('production',[{plant:updated,expectedRevision:1}]);
      const [noop]=await repo.saveChanges('production',[{plant:updated,expectedRevision:2}]);
      let conflict=false;
      try{await repo.saveChanges('production',[{plant:{...b.row.plant,master:{name:'Nicht übernehmen'}},expectedRevision:1},{plant:updated,expectedRevision:1}]);}catch(e){conflict=e.code==='conflict'}
      const after=await repo.readWorkspace('production');
      return {first:first.changed,revision:first.row.revision,noop:noop.changed,conflict,unchanged:after.rows.filter((row,i)=>JSON.stringify(row)===JSON.stringify(initial.rows[i])).length,demo:(await repo.readOverview('demo')).rows.length};
    })()`);
    assert.deepEqual(single,{first:true,revision:2,noop:false,conflict:true,unchanged:9999,demo:5000});

  });
});
test('R44 demo overview reads 10000 scoped IndexedDB summaries, filters and paginates without legacy writes',{skip:!endpoint,timeout:120000},async()=>{
  await isolatedBrowser(async(evaluate,navigate,send,url)=>{
    const setup=await evaluate(`(async()=>{
      const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
      const repo=createPlantRepository();
      const demo=Array.from({length:10000},(_,i)=>({id:'s'+i,master:{name:'Demo Datenbankanlage '+i,type:i%2?'industrial':'municipal',capacityPE:String(i*100),notes:'Notiz bleibt in Akte'},address:{state:i%2?'Brandenburg':'Bayern',city:'Musterort'},operator:{name:'Verband '+i,customerNumber:'K-'+i},importMeta:{customerStatus:i%2?'target':'existing'},visits:[]}));
      await repo.stageWorkspaces([{scope:'demo',sourceDigest:'b'.repeat(64),plants:demo},{scope:'production',sourceDigest:'a'.repeat(64),plants:[{id:'p1',master:{name:'Nur persönlicher Bestand'}}]}]);
      const overview=await repo.readOverview('demo');
      localStorage.setItem('vta-workspace-mode-v01','demo');
      localStorage.setItem('vta-demo-workspace-version-v01','3');
      localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'legacy',master:{name:'Altbestand Demo'},address:{state:'Bayern'}}]));
      localStorage.setItem('plantai-bundesland-filter-v1','all');
      return {count:overview.rows.length,projection:!('plant' in overview.rows[0]),readonly:overview.marker.state==='staged'};
    })()`);
    assert.deepEqual(setup,{count:10000,projection:true,readonly:true});
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await send('Page.navigate',{url:url.href});
    const until=async expression=>{for(let i=0;i<120;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI: '+expression);};
    await until("!!document.querySelector('[data-primary-view=plants]') && !!document.querySelector('#activePlantSelect option')");
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await until("!!document.querySelector('#r44OverviewOpen')");
    const legacy=await evaluate("JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','abwasser-active-plant-v07'].map(k=>localStorage.getItem(k)))");
    await evaluate("document.querySelector('#r44OverviewOpen').click()");
    await until("!!document.querySelector('#r44OverviewCount')");
    assert.equal(await evaluate("document.querySelectorAll('[data-r44-plant-row]').length"),50);
    assert.match(await evaluate("document.querySelector('#r44OverviewCount').textContent"),/10\.000 von 10\.000/);
    assert.equal(await evaluate("document.documentElement.scrollWidth>innerWidth"),false);
    assert.equal(await evaluate("document.querySelector('#r44OverviewRoot').textContent.includes('Nur persönlicher Bestand')"),false);
    await evaluate("(()=>{const e=document.querySelector('#r44OverviewRegion');e.value='12';e.dispatchEvent(new Event('change'))})()");
    assert.match(await evaluate("document.querySelector('#r44OverviewCount').textContent"),/5\.000 von 10\.000/);
    await evaluate("(()=>{const e=document.querySelector('#r44OverviewSearch');e.value='K-9999';e.dispatchEvent(new Event('input'))})()");
    assert.match(await evaluate("document.querySelector('#r44OverviewCount').textContent"),/1 von 10\.000/);
    assert.match(await evaluate("document.querySelector('[data-r44-plant-row]').textContent"),/Demo Datenbankanlage 9999/);
    await evaluate("document.querySelector('#r44OverviewReset').click();document.querySelector('#r44OverviewNext').click()");
    assert.equal(await evaluate("document.querySelectorAll('[data-r44-plant-row]').length"),50);
    assert.match(await evaluate("document.querySelector('#r44OverviewResults').textContent"),/51–100/);
    assert.equal(await evaluate("JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','abwasser-active-plant-v07'].map(k=>localStorage.getItem(k)))"),legacy);
    await evaluate("document.querySelector('#r44OverviewBack').click()");
    await until("!!document.querySelector('#r44OverviewOpen')");
    assert.equal(await evaluate("document.querySelector('#r44OverviewRoot')===null"),true);
    assert.equal(await evaluate(`(async()=>{const {createPlantRepository}=await import('./js/repositories/plant-repository.js');const overview=await createPlantRepository().readOverview('demo');return overview.marker.state==='staged'&&overview.rows.length===10000})()`),true);
  });
});
test('R44 write-test editor commits one fictional plant, leaves legacy and demo untouched and retains stale draft',{skip:!endpoint,timeout:120000},async()=>{
  await isolatedBrowser(async(evaluate,navigate,send,url)=>{
    await evaluate(`(async()=>{
      const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
      await createPlantRepository().stageWorkspaces([{scope:'demo',sourceDigest:'b'.repeat(64),plants:[{id:'d1',master:{name:'Demo unberührt'}}]},{scope:'production',sourceDigest:'a'.repeat(64),plants:[{id:'p1',master:{name:'Persönlich unberührt'}}]}]);
      localStorage.setItem('vta-workspace-mode-v01','demo');localStorage.setItem('vta-demo-workspace-version-v01','3');
      localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'legacy',master:{name:'Altbestand Demo'},address:{state:'Bayern'}}]));
    })()`);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await send('Page.navigate',{url:url.href});
    const until=async expression=>{for(let i=0;i<120;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI: '+expression);};
    await until("!!document.querySelector('[data-primary-view=plants]') && !!document.querySelector('#activePlantSelect option')");
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await until("!!document.querySelector('#r44OverviewOpen')");
    const legacy=await evaluate("JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','abwasser-active-plant-v07'].map(k=>localStorage.getItem(k)))");
    await evaluate("document.querySelector('#r44OverviewOpen').click()");
    await until("!!document.querySelector('#r44OverviewWriteTest')");
    await evaluate("document.querySelector('#r44OverviewWriteTest').click()");
    await until("!!document.querySelector('#r44WriteForm')&& !document.querySelector('#r44WriteSelect').disabled");
    const before=await evaluate(`(async()=>{const {createPlantRepository}=await import('./js/repositories/plant-repository.js');const r=createPlantRepository();return {test:await r.readWorkspace('storage-test'),demo:await r.readWorkspace('demo'),production:await r.readWorkspace('production')}})()`);
    const id=await evaluate("document.querySelector('#r44WriteSelect').value");
    assert.equal(await evaluate("document.documentElement.scrollWidth>innerWidth"),false);
    await evaluate(`(()=>{const form=document.querySelector('#r44WriteForm');form.elements.name.value='Demo Einzelakte geändert';form.elements.capacityPE.value='18000';form.dispatchEvent(new Event('input',{bubbles:true}));form.requestSubmit()})()`);
    await until("document.querySelector('#r44WriteResult')?.textContent.includes('Genau eine Anlagenakte gespeichert')");
    const after=await evaluate(`(async()=>{const {createPlantRepository}=await import('./js/repositories/plant-repository.js');const r=createPlantRepository();return {test:await r.readWorkspace('storage-test'),demo:await r.readWorkspace('demo'),production:await r.readWorkspace('production')}})()`);
    assert.deepEqual(after.demo,before.demo);assert.deepEqual(after.production,before.production);
    const old=before.test.rows.find(row=>row.plantId===id),changed=after.test.rows.find(row=>row.plantId===id);
    assert.deepEqual(after.test.rows.filter(row=>row.plantId!==id),before.test.rows.filter(row=>row.plantId!==id));
    assert.deepEqual(changed.plant.visits,old.plant.visits);assert.deepEqual(changed.plant.actions,old.plant.actions);assert.equal(changed.plant.master.notes,old.plant.master.notes);
    assert.equal(changed.revision,2);assert.equal(changed.plant.master.capacityPE,'18000');
    await evaluate("document.querySelector('#r44WriteForm').requestSubmit()");
    await until("document.querySelector('#r44WriteResult')?.textContent.includes('kein Schreibzugriff')");
    assert.equal(await evaluate(`(async()=>{const {createPlantRepository}=await import('./js/repositories/plant-repository.js');return (await createPlantRepository().readOne('storage-test',${JSON.stringify(id)})).row.revision})()`),2);
    await evaluate(`(async()=>{const {createPlantRepository}=await import('./js/repositories/plant-repository.js');const r=createPlantRepository(),e=await r.readOne('storage-test',${JSON.stringify(id)});await r.save('storage-test',{...e.row.plant,master:{...e.row.plant.master,name:'Andere Revision'}},2);const f=document.querySelector('#r44WriteForm');f.elements.name.value='Mein Entwurf';f.dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit()})()`);
    await until("document.querySelector('#r44WriteResult')?.textContent.includes('zwischenzeitlich')");
    assert.equal(await evaluate("document.querySelector('#r44WriteForm').elements.name.value"),'Mein Entwurf');
    const operations=await evaluate(`(async()=>{
      const {createPlantRepository}=await import('./js/repositories/plant-repository.js');
      const {openPlantMasterEditor,commitPlantOperation}=await import('./js/services/plant-write-session.js');
      const repository=createPlantRepository(),scope='storage-test',plantId=${JSON.stringify(id)};
      const base=await openPlantMasterEditor({repository,scope,plantId});
      let session=base;
      const run=async operation=>{const result=await commitPlantOperation({repository,session,operation});session=result.session;return result.changed;};
      await run({kind:'task.create',entry:{id:'r44b-task',title:'Fiktive Aufgabe'}});
      await run({kind:'task.toggle',id:'r44b-task'});
      const task=session.base.actions.find(a=>a.id==='r44b-task');
      await run({kind:'visit.create',entry:{id:'r44b-visit',title:'Fiktiver Termin',start:'2027-01-05T10:00',end:'2027-01-05T11:00',status:'planned'}});
      await run({kind:'visit.complete',id:'r44b-visit'});
      const visit=session.base.visits.find(v=>v.id==='r44b-visit');
      const noop=await run({kind:'visit.complete',id:'r44b-visit'});
      let stale=false;try{await commitPlantOperation({repository,session:base,operation:{kind:'task.create',entry:{id:'stale-task',title:'Veraltet'}}});}catch(e){stale=e.code==='conflict';}
      const persisted=(await repository.readOne(scope,plantId)).row;
      return {task,visit,noop,stale,revision:persisted.revision,baseRevision:base.revision,unchangedFields:JSON.stringify(persisted.plant.master)===JSON.stringify(base.base.master),others:(await repository.readWorkspace(scope)).rows.filter(r=>r.plantId!==plantId),demo:await repository.readWorkspace('demo'),production:await repository.readWorkspace('production')};
    })()`);
    assert.equal(operations.task.status,'done');assert.ok(operations.task.completedAt);
    assert.equal(operations.visit.status,'done');assert.ok(operations.visit.completedAt);
    assert.equal(operations.noop,false);assert.equal(operations.stale,true);
    assert.equal(operations.revision,operations.baseRevision+4);assert.equal(operations.unchangedFields,true);
    assert.deepEqual(operations.others,before.test.rows.filter(row=>row.plantId!==id));assert.deepEqual(operations.demo,before.demo);assert.deepEqual(operations.production,before.production);

    assert.equal(await evaluate("JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','abwasser-active-plant-v07'].map(k=>localStorage.getItem(k)))"),legacy);
  });
});

test('full isolated application edits one plant through real task, visit, master and sales forms and survives restart',{skip:!endpoint,timeout:120000},async()=>{
  await isolatedBrowser(async(evaluate,navigate,send,url)=>{
    const legacy=await evaluate(`(async()=>{
      const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
      await createPlantRepository().stageWorkspaces([{scope:'production',sourceDigest:'a'.repeat(64),plants:[{id:'p1',master:{name:'Legacy personal'}}]},{scope:'demo',sourceDigest:'b'.repeat(64),plants:[{id:'d1',master:{name:'Legacy demo'}}]}]);
      localStorage.setItem('vta-workspace-mode-v01','demo');localStorage.setItem('vta-demo-workspace-version-v01','3');
      localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'legacy',master:{name:'Altbestand Demo'}}]));
      localStorage.setItem('abwasser-plants-backup-v087','[]');
      sessionStorage.setItem('r44-isolated-test','yes');
      return JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','vta-production-workspace-snapshot-v01','vta-demo-workspace-snapshot-v01'].map(k=>localStorage.getItem(k)));
    })()`);
    const appUrl=new URL(url.href);appUrl.searchParams.set('r44-storage-test','1');
    await send('Page.navigate',{url:appUrl.href});
    const until=async expression=>{for(let i=0;i<120;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI: '+expression);};
    await until("window.PlantAIPlantView?.ready && document.querySelectorAll('#activePlantSelect option').length>=3");
    const id='r44-synthetic-nord';
    const read=()=>evaluate(`(async()=>{const {createPlantRepository}=await import('./js/repositories/plant-repository.js');const r=createPlantRepository();return {test:await r.readWorkspace('storage-test'),demo:await r.readWorkspace('demo'),production:await r.readWorkspace('production')}})()`);
    const before=await read();
    await evaluate("document.querySelector('[data-global-view=tasks-global]').click()");
    await until("!!document.querySelector('#globalTaskEditor')");
    await evaluate(`(()=>{document.querySelector('#newGlobalTask').click();const f=document.querySelector('#globalTaskEditor');f.elements.plantId.value='${id}';f.elements.title.value='R44 echte Aufgabe';f.requestSubmit()})()`);
    await until("window.PlantAIPlantView.read().some(p=>p.actions?.some(a=>a.title==='R44 echte Aufgabe'))");
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await until(`!!document.querySelector('[data-open-plant="${id}"]')`);
    await evaluate(`document.querySelector('[data-open-plant="${id}"]').click()`);
    await until("!!document.querySelector('#startVisit')");
    await evaluate("document.querySelector('#startVisit').click()");
    await until("!!document.querySelector('#visitSummary')");
    await evaluate("(()=>{const e=document.querySelector('#visitSummary');e.value='R44 echte Besuchsnotiz';e.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await until("document.querySelector('#visitDraftStatus')?.textContent==='Lokal gespeichert'");
    await evaluate("(()=>{const f=document.querySelector('#findingForm');f.elements.severity.value='task';f.elements.text.value='R44 Befund-Aufgabe';f.requestSubmit()})()");
    await until("window.PlantAIPlantView.read().some(p=>p.actions?.some(a=>a.title==='R44 Befund-Aufgabe'))");

    await evaluate("(()=>{const e=document.querySelector('[name=\"vm.flow\"]');e.value='1250';e.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await until("document.querySelector('#visitDraftStatus')?.textContent==='Lokal gespeichert'");
    await evaluate(`(()=>{const e=document.querySelector('#visitPhotoInput'),dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0ioAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],'test.png',{type:'image/png'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await until("window.PlantAIPlantView.read().some(p=>p.visits.some(v=>v.photos?.some(ph=>ph.name==='test.png')))");
    await evaluate("document.querySelector('#leaveVisit').click()");
    await until("!!document.querySelector('#editPlant')");
    await evaluate("document.querySelector('#editPlant').click()");
    await until("!!document.querySelector('#plantForm')");
    await evaluate("(()=>{const f=document.querySelector('#plantForm');f.elements.namedItem('master.name').value='R44 Nord Stammdaten';f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))})()");
    await until("window.PlantAIPlantView.read().some(p=>p.master.name==='R44 Nord Stammdaten')");
    await until("!!document.querySelector('[data-plant-page=sales]')");
    await evaluate("document.querySelector('[data-plant-page=sales]').click()");
    await until("!!document.querySelector('#openRequestModal')");
    await evaluate("document.querySelector('#openRequestModal').click()");
    await until("!!document.querySelector('#saveRequestDraft')");
    await evaluate("document.querySelector('#saveRequestDraft').click()");
    await until("window.PlantAIPlantView.read().some(p=>p.productRequests?.length)");
    const after=await read(),changed=after.test.rows.find(r=>r.plantId===id);
    assert.deepEqual(after.demo,before.demo);assert.deepEqual(after.production,before.production);
    assert.deepEqual(after.test.rows.filter(r=>r.plantId!==id),before.test.rows.filter(r=>r.plantId!==id));
    assert.equal(changed.plant.master.name,'R44 Nord Stammdaten');assert.ok(changed.plant.visits.some(v=>v.summary==='R44 echte Besuchsnotiz'&&v.measurements.flow==='1250'&&v.photos.some(ph=>ph.name==='test.png')));
    assert.ok(changed.plant.actions.some(a=>a.title==='R44 Befund-Aufgabe'&&a.sourceVisitId));assert.ok(changed.plant.productRequests.some(r=>r.status==='draft'));
    assert.equal(await evaluate("JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','vta-production-workspace-snapshot-v01','vta-demo-workspace-snapshot-v01'].map(k=>localStorage.getItem(k)))"),legacy);
    await send('Page.navigate',{url:appUrl.href});
    await until("window.PlantAIPlantView?.ready");
    assert.ok(await evaluate("window.PlantAIPlantView.read().some(p=>p.master.name==='R44 Nord Stammdaten'&&p.visits.some(v=>v.summary==='R44 echte Besuchsnotiz'))"));
    const recovery=await evaluate(`(async()=>{
      const {createPlantRepository}=await import('./js/repositories/plant-repository.js');
      const {exportPlantTestArchive,restorePlantTestArchive}=await import('./js/services/plant-archive.js');
      const r=createPlantRepository({isolatedTestActivation:true}),archive=await exportPlantTestArchive(r);
      await restorePlantTestArchive(r,archive);
      return (await r.readWorkspace('storage-recovery-test')).rows.map(row=>[row.plant,row.revision,row.ordinal]);
    })()`);
    assert.deepEqual(recovery,after.test.rows.map(row=>[row.plant,row.revision,row.ordinal]));
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await until("!!document.querySelector('#importPlantTop')");
    await evaluate("document.querySelector('#importPlantTop').click()");
    await until("!!document.querySelector('#openPlantCatalog')");
    await evaluate("document.querySelector('#openPlantCatalog').click()");
    await until("!!document.querySelector('#confirmCatalog')");
    await evaluate("(()=>{const s=document.querySelector('#catalogRegion');s.value='all';s.dispatchEvent(new Event('change'));const c=document.querySelector('#confirmCatalog');c.checked=true;c.dispatchEvent(new Event('change'));document.querySelector('#commitCatalog').click()})()");
    await until("document.querySelector('#catalogResult')?.textContent.includes('sicher übernommen')");
    const catalog=await read();
    assert.ok(catalog.test.rows.length>after.test.rows.length);
    for(const row of after.test.rows)assert.deepEqual(catalog.test.rows.find(r=>r.plantId===row.plantId),row);
    assert.deepEqual(catalog.demo,before.demo);assert.deepEqual(catalog.production,before.production);
    assert.equal(await evaluate("JSON.stringify(['abwasser-plants-v07','abwasser-plants-backup-v087','vta-production-workspace-snapshot-v01','vta-demo-workspace-snapshot-v01'].map(k=>localStorage.getItem(k)))"),legacy);
    await send('Network.setBypassServiceWorker',{bypass:false});
    // Initial CDP navigations deliberately bypass service workers. Register
    // explicitly, await activation, then navigate normally to acquire control.
    await evaluate("(async()=>{await navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'});return true})()");
    await until("(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active))()");
    await send('Page.navigate',{url:appUrl.href});
    await until("!!navigator.serviceWorker.controller && window.PlantAIPlantView?.ready");
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    try{
      await send('Page.navigate',{url:appUrl.href});
      await until("window.PlantAIPlantView?.ready && navigator.onLine===false");
      assert.ok(await evaluate("window.PlantAIPlantView.read().some(p=>p.master.name==='R44 Nord Stammdaten'&&p.visits.some(v=>v.photos?.some(ph=>ph.name==='test.png')))"));
    }finally{await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});}


  });
});

test('native IndexedDB accepts a 1,427-record explicit batch and preserves existing rows, legacy and isolated scope',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate)=>{
   const outcome=await evaluate(`(async()=>{
    const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
    const {createPlantRuntime}=await import('../../js/services/plant-runtime.js');
    const repository=createPlantRepository();await repository.initializeWriteTest();
    const before=await repository.readWorkspace('storage-test'),records=before.rows.map(r=>r.plant);
    const runtime=createPlantRuntime({repository,scope:'storage-test',rows:before.rows,viewRecords:records});
    const legacy=localStorage.getItem('abwasser-plants-v07');
    const additions=Array.from({length:1427},(_,i)=>({id:'catalog-batch-'+i,master:{name:'Fiktiv '+i},address:{state:'Brandenburg'}}));
    const result=await runtime.commit([...records,...additions]);
    const after=await repository.readWorkspace('storage-test');
    return {changed:result.changed,count:after.rows.length,unchanged:JSON.stringify(after.rows.filter(row=>records.some(p=>p.id===row.plantId)))===JSON.stringify(before.rows),legacy:legacy===localStorage.getItem('abwasser-plants-v07'),production:await repository.readWorkspace('production')};
   })()`);
   assert.deepEqual(outcome,{changed:1427,count:1430,unchanged:true,legacy:true,production:null});
 });
});

test('actual application boots two verified synthetic migration scopes separately without swapping legacy arrays',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
   const legacy=await evaluate(`(async()=>{
    const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
    const {stageLegacyPlants,activateLegacyPlantsForTest,LEGACY_PLANT_KEYS:K}=await import('../../js/services/plant-migration.js');
    const repository=createPlantRepository({isolatedTestActivation:true});
    const p={id:'same',master:{name:'Fiktiv persönlich'}},d={id:'same',master:{name:'Fiktiv Demo'}};
    localStorage.setItem(K.mode,'demo');localStorage.setItem(K.primary,JSON.stringify([d]));
    localStorage.setItem(K.production,JSON.stringify({schema:'vta-workspace-snapshot-v01',values:{[K.primary]:JSON.stringify([p])}}));
    localStorage.setItem('vta-demo-workspace-version-v01','3');sessionStorage.setItem('r44-isolated-test','yes');
    await stageLegacyPlants({storage:localStorage,repository,approved:true});
    await activateLegacyPlantsForTest({storage:localStorage,repository,approved:true,quiescent:true});
    return JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)));
   })()`);
   const open=async(scope,name)=>{
    const app=new URL(url.href);app.searchParams.set('r44-storage-test','1');app.searchParams.set('r44-scope',scope);
    await send('Page.navigate',{url:app.href});
    for(let i=0;i<120;i++){try{if(await evaluate(`window.PlantAIPlantView?.ready && window.PlantAIPlantView.read()[0]?.master.name===${JSON.stringify(name)} && document.querySelectorAll('#activePlantSelect option').length===1`))return;}catch{}await new Promise(r=>setTimeout(r,150));}
    throw Error('Scope UI missing: '+scope);
   };
   await open('production','Fiktiv persönlich');
   await evaluate("document.querySelector('[data-global-view=tasks-global]').click()");
   await evaluate("(()=>{document.querySelector('#newGlobalTask').click();const f=document.querySelector('#globalTaskEditor');f.elements.title.value='Nur persönlich';f.requestSubmit()})()");
   for(let i=0;i<100;i++){if(await evaluate("window.PlantAIPlantView.read()[0].actions.some(a=>a.title==='Nur persönlich')"))break;await new Promise(r=>setTimeout(r,100));}
   assert.equal(await evaluate("window.PlantAIPlantView.read()[0].actions.some(a=>a.title==='Nur persönlich')"),true);
   await open('demo','Fiktiv Demo');
   assert.equal(await evaluate("window.PlantAIPlantView.read()[0].actions.some(a=>a.title==='Nur persönlich')"),false);
   await open('production','Fiktiv persönlich');
   assert.equal(await evaluate("window.PlantAIPlantView.read()[0].actions.some(a=>a.title==='Nur persönlich')"),true);
   assert.equal(await evaluate("(async()=>{const {LEGACY_PLANT_KEYS:K}=await import('./js/services/plant-migration.js');return JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)))})()"),legacy);
 });
});

test('existing PWA migration panel verifies 584 copied records without activation or legacy writes',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate)=>{
   const outcome=await evaluate(`(async()=>{
    const {mountPlantMigrationCheck}=await import('../../js/plant-migration-ui.js');
    const {createPlantRepository}=await import('../../js/repositories/plant-repository.js');
    const {LEGACY_PLANT_KEYS:K}=await import('../../js/services/plant-migration.js');
    const p=Array.from({length:584},(_,i)=>({id:'s'+i,master:{name:'Fiktive Anlage '+i},visits:[{id:'v'+i,notes:'Notiz'}]}));
    localStorage.setItem(K.mode,'production');localStorage.setItem(K.primary,JSON.stringify(p));
    const before=JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)));
    const root=document.createElement('section');document.body.append(root);
    const repository=createPlantRepository();
    let approve=false;
    mountPlantMigrationCheck(root,{repository,confirmCopy:()=>approve});
    const inspect=root.querySelector('[data-r44-inspect]'),stage=root.querySelector('[data-r44-stage]'),status=root.querySelector('[data-r44-status]');
    const until=async f=>{for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,25));if(!f())throw Error(status.textContent);};
    if(!stage.disabled)throw Error('Stage enabled before check');
    inspect.click();await until(()=>!stage.disabled);
    if(await repository.readWorkspace('production'))throw Error('Inspection wrote records');
    stage.click();if(await repository.readWorkspace('production'))throw Error('Confirmation bypassed');
    approve=true;stage.click();await until(()=>status.textContent.includes('vollständig verifiziert'));
    const read=await repository.readWorkspace('production');
    return {count:read.rows.length,staged:read.marker.state,match:JSON.stringify(read.rows.map(r=>r.plant))===JSON.stringify(p),legacy:before===JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)))};
   })()`);
   assert.deepEqual(outcome,{count:584,staged:'staged',match:true,legacy:true});
 });
});

test('shared local master persists both scopes with no private fields, rejects stale revision and leaves legacy intact',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate)=>{
   const result=await evaluate(`(async()=>{
     const {readLocalMaster,commitLocalMaster}=await import('../../js/central-plant-master.js');
     const {inspectLegacyPlants,LEGACY_PLANT_KEYS:K}=await import('../../js/services/plant-migration.js');
     const rows=(n,prefix)=>Array.from({length:n},(_,i)=>({id:prefix+i,master:{name:'Fiktiv '+i+prefix,type:'municipal',notes:'privat'},address:{postalCode:'12345',city:'Musterort'},visits:[{notes:'privat'}]}));
     const p=rows(2,'p'),d=rows(187,'d');localStorage.setItem(K.mode,'production');localStorage.setItem(K.primary,JSON.stringify(p));
     localStorage.setItem(K.demo,JSON.stringify({schema:'vta-workspace-snapshot-v01',values:{[K.primary]:JSON.stringify(d)}}));
     const before=JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)));
     const empty=await readLocalMaster(),source=await inspectLegacyPlants(localStorage);
     await commitLocalMaster(empty,source.workspaces,['production','demo']);
     const after=await readLocalMaster();
     let blocked=false;try{await commitLocalMaster(empty,source.workspaces,['production','demo']);}catch{blocked=true;}
     return {count:after.rows.length,revision:after.revision,private:JSON.stringify(after.rows).includes('privat'),legacy:before===JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k))),blocked};
   })()`);
   assert.deepEqual(result,{count:189,revision:1,private:false,legacy:true,blocked:true});
   await navigate();
   assert.equal(await evaluate("(async()=>{const {readLocalMaster}=await import('../../js/central-plant-master.js');return (await readLocalMaster()).rows.length})()"),189);
 });
});

test('shared master UI displays both workspaces but opens only an active-workspace record',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate)=>{
   const result=await evaluate(`(async()=>{
    const {mountCentralPlantMaster}=await import('../../js/central-plant-master-ui.js');
    const {LEGACY_PLANT_KEYS:K}=await import('../../js/services/plant-migration.js');
    localStorage.setItem(K.mode,'production');localStorage.setItem(K.primary,JSON.stringify([{id:'p',master:{name:'Fiktiv Persönlich'}}]));
    localStorage.setItem(K.demo,JSON.stringify({schema:'vta-workspace-snapshot-v01',values:{[K.primary]:JSON.stringify([{id:'d',master:{name:'Fiktiv Demo'}}])}}));
    const before=JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)));
    const root=document.createElement('section');document.body.append(root);let opened='',exported=null;
    mountCentralPlantMaster(root,{back:()=>{},openRecord:id=>opened=id,download:(name,data)=>exported=data});
    const f=id=>root.querySelector('#'+id),until=async fn=>{for(let i=0;i<100&&!fn();i++)await new Promise(r=>setTimeout(r,25));if(!fn())throw Error(f('sharedStatus').textContent);};
    await until(()=>!f('sharedInspect').disabled);f('sharedInspect').click();
    await until(()=>!f('sharedCommit').disabled);f('sharedCommit').click();
    await until(()=>f('sharedCount').textContent.startsWith('2 von 2'));
    const buttons=[...root.querySelectorAll('[data-shared-open]')];
    buttons[0].click();f('sharedExport').click();
    return {visible:root.querySelector('#sharedRows').textContent.includes('Fiktiv Demo'),ids:buttons.map(b=>b.dataset.sharedOpen),opened,exported:exported.entries.length,legacy:before===JSON.stringify(Object.values(K).map(k=>localStorage.getItem(k)))};
   })()`);
   assert.deepEqual(result,{visible:true,ids:['p'],opened:'p',exported:2,legacy:true});
 });
});

test('direct master stores 10000 spreadsheet rows under localStorage quota, persists after reload, and paginates ordinary overview',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  const result=await evaluate(`(async()=>{
    const {readLocalMaster,commitDirectMaster}=await import('../../js/central-plant-master.js');
    const {readPlantImportFile}=await import('../../js/plant-import-file.js');
    const rows=Array.from({length:10000},(_,i)=>'Fiktive Anlage '+i+';12345;Musterort;Brandenburg');
    const [sheet]=await readPlantImportFile(new File(['Name;PLZ;Ort;Bundesland\\n'+rows.join('\\n')],'synthetisch.csv'));
    const plants=sheet.rows.slice(1).map(r=>({master:{name:r.values[0],type:'municipal',notes:'privat'},address:{postalCode:r.values[1],city:r.values[2],state:r.values[3],country:'Deutschland'},operator:{customerNumber:'privat'},contacts:[{name:'privat'}]}));
    const key='abwasser-plants-v07',backup='abwasser-plants-backup-v087';
    localStorage.setItem(key,JSON.stringify([{id:'original',master:{name:'Fiktive Originalakte'}}]));localStorage.setItem(backup,'[]');
    const before=[localStorage.getItem(key),localStorage.getItem(backup)],original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k===key||k===backup)throw new DOMException('Synthetic quota','QuotaExceededError');return original.call(this,k,v);};
    try{
      const snapshot=await readLocalMaster(),saved=await commitDirectMaster(snapshot,plants);
      const after=await readLocalMaster(),again=await commitDirectMaster(after,plants);
      let stale=false;try{await commitDirectMaster(snapshot,plants);}catch{stale=true;}
      return {added:saved.counts.new,count:after.rows.length,unchanged:again.counts.unchanged,private:JSON.stringify(after.rows).includes('privat'),legacy:JSON.stringify(before)===JSON.stringify([localStorage.getItem(key),localStorage.getItem(backup)]),stale};
    }finally{Storage.prototype.setItem=original;}
  })()`);
  assert.deepEqual(result,{added:10000,count:10000,unchanged:10000,private:false,legacy:true,stale:true});
  await navigate();
  assert.equal(await evaluate("(async()=>{const {readLocalMaster}=await import('../../js/central-plant-master.js');return (await readLocalMaster()).rows.length})()"),10000);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<120;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  // The built-in demo plant may populate the selector before async bootstrap
  // completes. Wait for the final startup navigation, not just for an option.
  await wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function' && typeof globalThis.AbwasserCommercialIntelligence?.applyPlantFilter==='function' && !!document.querySelector('#activePlantSelect option[value=original]')");
  await evaluate("document.querySelector('[data-primary-view=plants]').click()");
  await wait("history.state?.view==='plants' && !document.querySelector('#applicationView')?.classList.contains('hidden') && document.querySelector('#centralMasterOverview [data-master-count]')?.textContent.includes('10000 von 10000')");
  assert.equal(await evaluate("document.querySelectorAll('#centralMasterOverview [data-master-rows] article').length"),50);
  assert.equal(await evaluate("document.querySelector('.r62-master-disclosure').open"),false);
  assert.equal(await evaluate("document.querySelector('[data-master-search]').getClientRects().length"),0);
  assert.match(await evaluate("document.querySelector('.r62-master-disclosure summary').textContent"),/10[. ]000 Anlagen/);
  const originalRow=await evaluate(`(()=>{
    const row=document.querySelector('[data-open-plant="original"]')?.closest('[data-plant-row]');
    return {present:!!row,visible:!!row?.getClientRects().length,hidden:row?.hidden??null,view:history.state?.view,applicationHidden:document.querySelector('#applicationView')?.classList.contains('hidden')};
  })()`);
  assert.ok(originalRow.visible&&!originalRow.hidden&&!originalRow.applicationHidden,`Original plant row must remain visible with the catalog collapsed: ${JSON.stringify(originalRow)}`);
  await evaluate("document.querySelector('.r62-master-disclosure summary').click()");
  assert.equal(await evaluate("document.querySelector('.r62-master-disclosure').open"),true);
  assert.ok(await evaluate("document.querySelector('[data-master-search]').getClientRects().length>0"));
  for(const width of [1363,768,390,320]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    assert.ok(await evaluate("(()=>{const e=document.querySelector('#centralMasterOverview');return e.scrollWidth<=e.clientWidth+2&&document.querySelector('[data-master-search]').getBoundingClientRect().height>=44})()"),`catalog fit ${width}px`);
  }
  await evaluate("(()=>{const el=document.querySelector('[data-master-search]');el.value='Fiktive Anlage 9999';el.dispatchEvent(new Event('input',{bubbles:true}))})()");
  assert.match(await evaluate("document.querySelector('[data-master-count]').textContent"),/^1 von 10000/);
  assert.equal(await evaluate("document.querySelector('[data-master-rows] article').textContent.includes('Fiktive Anlage 9999')"),true);
  await evaluate("(()=>{const el=document.querySelector('#plantListSearch');el.value='R62-absent-fixture';el.dispatchEvent(new Event('input',{bubbles:true}))})()");
  assert.equal(await evaluate("document.querySelectorAll('[data-plant-row]:not([hidden])').length"),0);
  assert.match(await evaluate("document.querySelector('[data-master-count]').textContent"),/^1 von 10000/);
  await evaluate("document.querySelector('.r62-master-disclosure summary').click()");
  assert.equal(await evaluate("document.querySelector('.r62-master-disclosure').open"),false);
  assert.equal(await evaluate("document.querySelector('[data-master-search]').getClientRects().length"),0);
 });
});

test('normal spreadsheet import button saves 1411 central plants without legacy writes',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<200;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  await wait("!!document.querySelector('[data-primary-view=plants]') && !!document.querySelector('#activePlantSelect option')");
  await evaluate("document.querySelector('[data-primary-view=plants]').click();document.querySelector('#importPlantTop').click()");
  await evaluate(`(()=>{
    const key='abwasser-plants-v07',backup='abwasser-plants-backup-v087';
    window.beforeMasterImport=[localStorage.getItem(key),localStorage.getItem(backup)];
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k===key||k===backup)throw new DOMException('Synthetic quota','QuotaExceededError');return original.call(this,k,v);};
    const lines=Array.from({length:1411},(_,i)=>'Fiktive CSV Anlage '+i+';12345;Musterort;Brandenburg');
    const input=document.querySelector('#plantImportFile'),transfer=new DataTransfer();
    transfer.items.add(new File(['Name;PLZ;Ort;Bundesland\\n'+lines.join('\\n')],'synthetisch.csv'));
    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await wait("!!document.querySelector('#preparePlantImport')");
  await evaluate("document.querySelector('#preparePlantImport').click()");
  assert.match(await evaluate("document.querySelector('#commitDirectMaster')?.textContent"),/^1411 Anlagen/);
  assert.equal(await evaluate("document.querySelector('#commitDirectMaster').disabled"),true);
  await evaluate("document.querySelector('#confirmPlantImport').click();document.querySelector('#commitDirectMaster').click()");
  await wait("document.querySelector('#plantImportResult')?.textContent.includes('1411 zentral gespeichert')");
  assert.equal(await evaluate("JSON.stringify(window.beforeMasterImport)===JSON.stringify([localStorage.getItem('abwasser-plants-v07'),localStorage.getItem('abwasser-plants-backup-v087')])"),true);
  await evaluate("document.querySelector('#leavePlantImport').click()");
  await wait("document.querySelector('#centralMasterOverview [data-master-count]')?.textContent.includes('1411 von 1411')");
  // CDP Page.reload acknowledges before the old document necessarily disappears.
  // Wait for a new JS realm and app startup, then independently verify persisted rows.
  await evaluate("window.r54BeforeReload=true");
  await send('Page.reload',{ignoreCache:false});
  await wait("document.readyState==='complete' && !window.r54BeforeReload && typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function' && !!document.querySelector('#activePlantSelect option')");
  assert.equal(await evaluate("(async()=>{const {readLocalMaster}=await import('./js/central-plant-master.js');return (await readLocalMaster()).rows.length})()"),1411);
  // A reload can already restore the Anlagen page; navigate only when needed.
  if(!await evaluate("!!document.querySelector('#centralMasterOverview')")){
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
  }
  await wait("document.querySelector('#centralMasterOverview [data-master-count]')?.textContent.includes('1411 von 1411')");
 });
});

test('R60 demo excludes shared master, stale exports and direct imports without changing stored master',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  const fixture=await evaluate(`(async()=>{
    const {readLocalMaster,commitLocalMaster,commitDirectMaster}=await import('../../js/central-plant-master.js');
    const {mountCentralPlantMaster,mountMasterOverview}=await import('../../js/central-plant-master-ui.js');
    const key='vta-workspace-mode-v01';
    const plant=(id,name,city)=>({id,master:{name,type:'municipal',capacityPE:'1000'},address:{city,postalCode:'12345',country:'Deutschland'},operator:{name:'Fiktiver Betreiber'}});
    const personal=plant('p-r60','R60 PERSONAL CANARY','Musterort A'),demo=plant('d-r60','R60 DEMO CANARY','Musterort B'),direct=plant('x-r60','R60 UNKNOWN CANARY','Musterort C');
    localStorage.setItem(key,'production');
    await commitLocalMaster(await readLocalMaster(),[{scope:'production',plants:[personal]},{scope:'demo',plants:[demo]}],['production','demo']);
    await commitDirectMaster(await readLocalMaster(),[direct]);
    const original=JSON.stringify(await readLocalMaster());
    const root=document.createElement('section'),overview=document.createElement('section');
    document.body.append(root,overview);
    let exports=0,opens=0,reads=0;
    mountCentralPlantMaster(root,{back(){},openRecord(){opens++;},download(){exports++;}});
    await mountMasterOverview(overview,{openRecord(){opens++;}});
    for(let i=0;i<100&&!root.querySelector('#sharedRows')?.textContent.includes('R60 PERSONAL CANARY');i++)await new Promise(r=>setTimeout(r,25));
    if(!root.querySelector('#sharedRows')?.textContent.includes('R60 PERSONAL CANARY'))throw Error('personal master not shown');
    const staleExport=root.querySelector('#sharedExport').onclick;
    const staleOpen=overview.querySelector('[data-master-open]').onclick;
    localStorage.setItem(key,'demo');
    window.dispatchEvent(new StorageEvent('storage',{key,newValue:'demo',oldValue:'production'}));
    staleExport();staleOpen();
    const hidden=overview.hidden&&!overview.textContent&&/Demo-Modus/.test(root.textContent);
    mountCentralPlantMaster(root,{back(){},read:async()=>{reads++;return JSON.parse(original);},download(){exports++;},openRecord(){opens++;}});
    await mountMasterOverview(overview,{read:async()=>{reads++;return JSON.parse(original);},openRecord(){opens++;}});
    let denied=false;try{await commitDirectMaster(await readLocalMaster(),[plant('blocked','R60 BLOCKED','Musterort D')],{allowed:()=>false});}catch{denied=true;}
    let guards=0,transactionDenied=false;try{await commitDirectMaster(await readLocalMaster(),[plant('race','R60 RACE','Musterort E')],{allowed:()=>++guards===1});}catch{transactionDenied=true;}
    if(!transactionDenied||guards!==2)throw Error('transaction scope guard did not abort');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([demo]));
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    return {hidden,exports,opens,reads,denied,unchanged:JSON.stringify(await readLocalMaster())===original,original};
  })()`);
  assert.deepEqual({...fixture,original:undefined},{hidden:true,exports:0,opens:0,reads:0,denied:true,unchanged:true,original:undefined});
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  await wait("typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function' && !!document.querySelector('#activePlantSelect option')");
  await evaluate("document.querySelector('[data-primary-view=plants]').click()");
  await wait("!!document.querySelector('#plantListSearch')");
  assert.equal(await evaluate("!!document.querySelector('#sharedMasterOpen,#centralMasterOverview')"),false);
  assert.equal(await evaluate("document.querySelector('#applicationView').textContent.includes('R60 DEMO CANARY')"),true);
  assert.equal(await evaluate("document.querySelector('#applicationView').textContent.includes('R60 PERSONAL CANARY') || document.querySelector('#applicationView').textContent.includes('R60 UNKNOWN CANARY')"),false);
  await evaluate("document.querySelector('#plantListSearch').value='R60 PERSONAL CANARY';document.querySelector('#plantListSearch').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#applicationView').textContent.includes('R60 PERSONAL CANARY')"),false);
  await evaluate("document.querySelector('#importPlantTop').click()");
  await evaluate(`(()=>{const input=document.querySelector('#plantImportFile'),transfer=new DataTransfer();transfer.items.add(new File(['Name;PLZ;Ort;Bundesland\\nR60 Synthetic CSV;12345;Musterort;Brandenburg'],'synthetisch.csv'));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await wait("!!document.querySelector('#preparePlantImport')");
  await evaluate("document.querySelector('#preparePlantImport').click()");
  await wait("!!document.querySelector('#commitPlantImport')");
  assert.equal(await evaluate("!!document.querySelector('#commitDirectMaster')"),false);
  assert.equal(await evaluate("(async()=>{const {readLocalMaster}=await import('./js/central-plant-master.js');return JSON.stringify(await readLocalMaster());})()"),fixture.original);
 });
});

test('R63 demo phonebook retains distinct operator channels without external protocol links',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    localStorage.setItem('vta-workspace-mode-v01','demo');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'r63-demo',master:{name:'R63 Demoanlage',type:'municipal'},address:{state:'Brandenburg'},operator:{name:'R63 Zentrale',phone:'+49 30 00000',email:'r63-zentrale@example.invalid'},contacts:[{name:'R63 Person',phone:'+493000000',email:'r63-person@example.invalid'}]}]));
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  await wait("typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function' && !!document.querySelector('#activePlantSelect option')");
  await evaluate("document.querySelector('#breadcrumbHome').click()");
  await wait("!!document.querySelector('[data-home-quick=contacts]')");
  await evaluate("document.querySelector('[data-home-quick=contacts]').click()");
  await wait("!!document.querySelector('#contactDirectorySearch')");
  // Startup deliberately adds the built-in synthetic plant, which contributes
  // its own contacts. Check protocol isolation for the entire directory first.
  assert.equal(await evaluate("document.querySelector('#contactDirectoryDemoNotice').hidden"),false);
  assert.equal(await evaluate("document.querySelectorAll('#contactDirectoryList a[href^=tel],#contactDirectoryList a[href^=mailto]').length"),0);
  // Only the R63 fixture should yield exactly two contact channels/rows.
  await evaluate("document.querySelector('#contactDirectorySearch').value='R63 Demoanlage';document.querySelector('#contactDirectorySearch').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelectorAll('#contactDirectoryList .r30-contact-card').length"),2);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#contactDirectoryList .r30-contact-main strong')].map(e=>e.textContent).sort()"),['R63 Person','R63 Zentrale']);
  assert.equal(await evaluate("document.querySelector('#contactDirectoryList').textContent.includes('r63-zentrale@example.invalid')"),true);
  await evaluate("document.querySelector('#contactDirectorySearch').value='r63-zentrale@example.invalid';document.querySelector('#contactDirectorySearch').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelectorAll('#contactDirectoryList .r30-contact-card').length"),1);
  assert.equal(await evaluate("document.querySelector('#contactDirectoryList').textContent.includes('R63 Zentrale')"),true);
 });
});

test('R65 personal contact actions remain available while presentation actions and stale handoffs are blocked',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    localStorage.setItem('vta-workspace-mode-v01','production');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'r65-probe',master:{name:'R65 Fiktive Anlage',type:'municipal'},address:{state:'Brandenburg'},operator:{name:'R65 Zentrale',phone:'00000000',email:'r65-zentrale@example.invalid'},contacts:[{name:'R65 Person',phone:'00000001',email:'r65-person@example.invalid'}],actions:[{id:'r65-task',title:'R65 Fiktive Wiedervorlage',taskType:'followup',status:'open',priority:'normal',dueDate:day}],visits:[{id:'r65-appointment',title:'R65 Fiktiver Termin',appointmentType:'followup',status:'planned',start:day+'T10:00',end:day+'T10:30'}],communications:[]}]));
    localStorage.setItem('abwasser-active-plant-v07','r65-probe');
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  await wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-global-view=contacts]')?.onclick==='function'");
  const go=async view=>{await evaluate("document.querySelector('[data-global-view="+view+"]').click()");await wait("history.state?.view==='global-"+view+"' && !document.querySelector('#applicationView')?.classList.contains('hidden')");};
  const phonebook=async()=>{await go('contacts');await wait("!!document.querySelector('#contactDirectorySearch')");await evaluate("document.querySelector('#contactDirectorySearch').value='R65 Fiktive Anlage';document.querySelector('#contactDirectorySearch').dispatchEvent(new Event('input',{bubbles:true}))");};
  const record=async()=>{await evaluate("document.querySelector('[data-directory-plant=r65-probe]').click()");await wait("!!document.querySelector('[data-plant-page=record]')");await evaluate("document.querySelector('[data-plant-page=record]').click()");await wait("!!document.querySelector('.plant-page[data-current-page=record]')");};
  const protocols="document.querySelectorAll('#applicationView a[href^=tel],#applicationView a[href^=mailto]').length";
  const taskButtons="document.querySelectorAll('[data-action-id=r65-task] [data-task-action=call],[data-action-id=r65-task] [data-task-action=email]').length";
  const apptButtons="document.querySelectorAll('[data-visit-id=r65-appointment] [data-appt-action=call],[data-visit-id=r65-appointment] [data-appt-action=email]').length";
  const log="JSON.stringify(JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r65-probe').communications)";
  await phonebook();
  assert.ok(await evaluate(protocols)>=2,'Personal phonebook keeps contact links');
  await record();
  assert.ok(await evaluate(protocols)>=4,'Personal contact links remain available in the record');
  await go('appointments');
  await wait("!!document.querySelector('[data-visit-id=r65-appointment]')");
  assert.ok(await evaluate(apptButtons)>=2);
  await go('tasks-global');
  await wait("!!document.querySelector('[data-action-id=r65-task]')");
  assert.ok(await evaluate(taskButtons)>=2);
  const original=await evaluate(log);
  // Same synthetic document, change only workspace state to simulate stale UI.
  // Never invoke personal-mode protocols; the stale demo actions must be inert.
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','demo');document.querySelector('[data-action-id=r65-task] [data-task-action=call]').click();document.querySelector('[data-action-id=r65-task] [data-task-action=email]').click()");
  assert.equal(await evaluate(log),original,'Blocked handoffs must not create communication attempts');
  await phonebook();
  assert.equal(await evaluate(protocols),0);
  await record();
  assert.equal(await evaluate(protocols),0);
  assert.ok(await evaluate("document.querySelector('.plant-record').textContent.includes('r65-person@example.invalid')"));
  await go('appointments');
  await wait("!!document.querySelector('[data-visit-id=r65-appointment]')");
  assert.equal(await evaluate(apptButtons),0);
  assert.ok(await evaluate("!!document.querySelector('[data-visit-id=r65-appointment] [data-appt-action=edit]')"));
  await go('tasks-global');
  await wait("!!document.querySelector('[data-action-id=r65-task]')");
  assert.equal(await evaluate(taskButtons),0);
  assert.ok(await evaluate("!!document.querySelector('[data-action-id=r65-task] [data-toggle-action]')"));
  await phonebook();
  await evaluate("document.querySelector('#contactActivity').click()");
  await wait("!!document.querySelector('#fieldActivityReview')");
  assert.equal(await evaluate(log),original);
 });
});

test('R66 manual demo call from phonebook persists once with linked task, keeps other records untouched and blocks stale scope',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  const dates=await evaluate(`(()=>{
    const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    const before=new Date();before.setDate(before.getDate()-1);
    const after=new Date();after.setDate(after.getDate()+1);
    localStorage.setItem('vta-workspace-mode-v01','demo');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'r66-probe',master:{name:'R66 Demoanlage',type:'municipal'},address:{state:'Brandenburg'},contacts:[{name:'R66 Ansprechpartner',phone:'00000000'}],communications:[],actions:[]},{id:'r66-other',master:{name:'R66 Andere Anlage'},importMeta:{storage:'compact'},communications:[],actions:[]}]));
    localStorage.setItem('abwasser-active-plant-v07','r66-probe');
    return {occurred:day(before),followUp:day(after)};
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  const ready=()=>wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-global-view=contacts]')?.onclick==='function'");
  const goContacts=async()=>{await evaluate("document.querySelector('[data-global-view=contacts]').click()");await wait("!!document.querySelector('#contactDirectorySearch') && !document.querySelector('#applicationView').classList.contains('hidden')");await evaluate("document.querySelector('#contactDirectorySearch').value='R66 Ansprechpartner';document.querySelector('#contactDirectorySearch').dispatchEvent(new Event('input',{bubbles:true}))");};
  const fixture="JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r66-probe')";
  const other="JSON.stringify(JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r66-other'))";
  await ready();
  const otherBefore=await evaluate(other);
  await goContacts();
  assert.equal(await evaluate("document.querySelectorAll('#contactDirectoryList a[href^=tel],#contactDirectoryList a[href^=mailto]').length"),0);
  await evaluate("document.querySelector('#contactDirectoryList [data-directory-log]').click()");
  await wait("!!document.querySelector('[data-manual-call-form]:not([hidden])')");
  assert.deepEqual(await evaluate("(()=>{const f=document.querySelector('[data-manual-call-form]');return [f.elements.namedItem('plantId').value,f.elements.namedItem('contactName').value]})()"),['r66-probe','R66 Ansprechpartner']);
  const primaryBefore=await evaluate("localStorage.getItem('abwasser-plants-v07')");
  await evaluate(`(()=>{const f=document.querySelector('[data-manual-call-form]');f.elements.namedItem('direction').value='incoming';f.elements.namedItem('outcome').value='reached';f.elements.namedItem('occurredOn').value=${JSON.stringify(dates.occurred)};f.elements.namedItem('outcomeNote').value='R66 Fiktives Gespräch <Probe>';f.elements.namedItem('followUpDate').value=${JSON.stringify(dates.followUp)};
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k==='abwasser-plants-v07')throw new DOMException('Synthetic quota','QuotaExceededError');return original.call(this,k,v)};
    try{f.requestSubmit()}finally{Storage.prototype.setItem=original;}
  })()`);
  await wait("document.querySelector('[data-manual-call-error]')?.textContent.includes('Speicherung fehlgeschlagen')");
  assert.equal(await evaluate("localStorage.getItem('abwasser-plants-v07')"),primaryBefore);
  assert.equal(await evaluate("document.querySelector('[data-manual-call-form]').elements.namedItem('outcomeNote').value"),'R66 Fiktives Gespräch <Probe>');
  // Retry the same draft twice in one event loop: only one entry and task.
  await evaluate("(()=>{const f=document.querySelector('[data-manual-call-form]');f.requestSubmit();f.requestSubmit()})()");
  await wait("document.querySelector('[data-manual-call-status]')?.textContent.includes('Wiedervorlage angelegt')");
  const saved=await evaluate(fixture);
  assert.equal(saved.communications.length,1);
  assert.equal(saved.actions.length,1);
  const entry=saved.communications[0],task=saved.actions[0];
  assert.deepEqual({source:entry.source,direction:entry.direction,outcome:entry.outcome,contactName:entry.contactName,occurredOn:entry.occurredOn,occurredTime:entry.occurredTime,outcomeNote:entry.outcomeNote,reviewPending:entry.reviewPending},{source:'manual',direction:'incoming',outcome:'reached',contactName:'R66 Ansprechpartner',occurredOn:dates.occurred,occurredTime:'',outcomeNote:'R66 Fiktives Gespräch <Probe>',reviewPending:false});
  assert.equal(task.followUpSourceId,entry.id);
  assert.equal(task.dueDate,dates.followUp);
  assert.equal(task.status,'open');
  assert.equal(task.contactName,'R66 Ansprechpartner');
  assert.equal(await evaluate(other),otherBefore);
  assert.ok(await evaluate("document.querySelector('[data-manual-call-history]').textContent.includes('R66 Fiktives Gespräch <Probe>')"));
  assert.equal(await evaluate("document.querySelectorAll('#fieldActivityReview [data-activity-review]').length"),0);
  // A stale form may not write into a newly selected workspace.
  await evaluate("document.querySelector('[data-manual-call-open]').click()");
  await evaluate("(()=>{const f=document.querySelector('[data-manual-call-form]');f.elements.namedItem('plantId').value='r66-probe';f.elements.namedItem('outcome').value='reached';localStorage.setItem('vta-workspace-mode-v01','production');f.requestSubmit()})()");
  assert.match(await evaluate("document.querySelector('[data-manual-call-error]').textContent"),/Arbeitsbereich oder Anlage geändert/);
  assert.deepEqual(await evaluate(fixture),saved);
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','demo');document.querySelector('[data-manual-call-cancel]').click()");
  // A fresh boot must still contain the note and linked task. Do not accept
  // the old document's readiness marker while the reload is in flight.
  await evaluate("window.__r66BeforeReload=true");
  await send('Page.reload',{ignoreCache:true});
  await wait("window.__r66BeforeReload!==true && document.documentElement.dataset.plantaiReady==='true'");
  await ready();
  await goContacts();
  await evaluate("document.querySelector('#contactDirectoryList [data-directory-plant=r66-probe]').click()");
  await wait("!!document.querySelector('[data-plant-page=visits]')");
  await evaluate("document.querySelector('[data-plant-page=visits]').click()");
  await wait("!!document.querySelector('.plant-timeline')");
  assert.ok(await evaluate("document.querySelector('.plant-timeline').textContent.includes('Telefon · Eingehend · Gespräch geführt')"));
  assert.ok(await evaluate("document.querySelector('.plant-timeline').textContent.includes('R66 Fiktives Gespräch <Probe>')"));
  assert.ok(await evaluate("document.querySelector('.plant-timeline').textContent.includes('"+dates.occurred.split('-').reverse().join('.')+"')"));
  assert.ok(await evaluate("!!document.querySelector('#logPlantCall')"));
  assert.equal(await evaluate(fixture+".communications.length"),1);
  assert.equal(await evaluate(fixture+".actions.filter(a=>a.followUpSourceId==="+JSON.stringify(entry.id)+").length"),1);
 });
});

test('R67 manual received and sent emails share the contact form and survive a reload with linked follow-up',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  const dates=await evaluate(`(()=>{
    const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    const before=new Date();before.setDate(before.getDate()-1);
    const after=new Date();after.setDate(after.getDate()+1);
    localStorage.setItem('vta-workspace-mode-v01','demo');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'r67-probe',master:{name:'R67 Demoanlage',type:'municipal'},address:{state:'Brandenburg'},contacts:[{name:'R67 Ansprechpartner',email:'probe@example.invalid'}],communications:[],actions:[]}]));
    localStorage.setItem('abwasser-active-plant-v07','r67-probe');
    return {occurred:day(before),followUp:day(after)};
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  const ready=()=>wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-global-view=contacts]')?.onclick==='function'");
  const goContacts=async()=>{await evaluate("document.querySelector('[data-global-view=contacts]').click()");await wait("!!document.querySelector('#contactDirectorySearch') && !document.querySelector('#applicationView').classList.contains('hidden')");await evaluate("document.querySelector('#contactDirectorySearch').value='R67 Ansprechpartner';document.querySelector('#contactDirectorySearch').dispatchEvent(new Event('input',{bubbles:true}))");};
  const fixture="JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r67-probe')";
  const field="document.querySelector('[data-manual-call-form]')";
  await ready();await goContacts();
  assert.equal(await evaluate("document.querySelectorAll('#contactDirectoryList a[href^=tel],#contactDirectoryList a[href^=mailto]').length"),0);
  await evaluate("document.querySelector('#contactDirectoryList [data-directory-log]').click()");
  await wait("!!document.querySelector('[data-manual-call-form]:not([hidden])')");
  assert.deepEqual(await evaluate(`(()=>{const f=${field};return [f.elements.namedItem('type').value,f.elements.namedItem('subject').disabled,f.elements.namedItem('contactName').value]})()`),['phone',true,'R67 Ansprechpartner']);
  await evaluate(`(()=>{const f=${field},c=f.elements.namedItem('type');c.value='mail';c.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  assert.deepEqual(await evaluate(`(()=>{const f=${field};return [Array.from(f.elements.namedItem('outcome').options,o=>o.value),f.elements.namedItem('subject').disabled,f.querySelector('[data-manual-mail-subject]').hidden]})()`),[['','received'],false,false]);
  await evaluate(`(()=>{const f=${field};f.elements.namedItem('outcome').value='received';f.elements.namedItem('subject').value='R67 Rückfrage <Probe>';f.elements.namedItem('occurredOn').value=${JSON.stringify(dates.occurred)};f.elements.namedItem('outcomeNote').value='Angebot prüfen';f.elements.namedItem('followUpDate').value=${JSON.stringify(dates.followUp)};f.requestSubmit()})()`);
  await wait("document.querySelector('[data-manual-call-status]')?.textContent.includes('E-Mail gespeichert. Wiedervorlage angelegt.')");
  const saved=await evaluate(fixture);
  assert.equal(saved.communications.length,1);assert.equal(saved.actions.length,1);
  const entry=saved.communications[0];
  assert.deepEqual([entry.type,entry.direction,entry.outcome,entry.subject,entry.occurredOn,entry.source],['mail','incoming','received','R67 Rückfrage <Probe>',dates.occurred,'manual']);
  assert.equal(saved.actions[0].followUpSourceId,entry.id);
  assert.ok(await evaluate("document.querySelector('[data-manual-call-history]').textContent.includes('R67 Rückfrage <Probe>')"));
  await evaluate("document.querySelector('[data-manual-call-open]').click()");
  await evaluate(`(()=>{const f=${field};f.elements.namedItem('plantId').value='r67-probe';const c=f.elements.namedItem('type'),d=f.elements.namedItem('direction');c.value='mail';c.dispatchEvent(new Event('change',{bubbles:true}));f.elements.namedItem('outcome').value='received';d.value='outgoing';d.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  assert.deepEqual(await evaluate(`(()=>{const o=${field}.elements.namedItem('outcome');return [o.value,Array.from(o.options,e=>e.value)]})()`),['',['','sent','cancelled']]);
  await evaluate(`(()=>{const f=${field};f.elements.namedItem('outcome').value='sent';f.elements.namedItem('subject').value='R67 Versand';f.requestSubmit()})()`);
  await wait("document.querySelector('[data-manual-call-status]')?.textContent==='E-Mail gespeichert.'");
  assert.deepEqual(await evaluate(fixture+".communications.map(c=>[c.direction,c.outcome,c.subject])"),[['incoming','received','R67 Rückfrage <Probe>'],['outgoing','sent','R67 Versand']]);
  assert.equal(await evaluate(fixture+".actions.length"),1);
  assert.equal(await evaluate("document.querySelectorAll('#fieldActivityReview [data-activity-review]').length"),0);
  await evaluate("window.__r67BeforeReload=true");
  await send('Page.reload',{ignoreCache:true});
  await wait("window.__r67BeforeReload!==true && document.documentElement.dataset.plantaiReady==='true'");
  await ready();await goContacts();
  await evaluate("document.querySelector('#contactDirectoryList [data-directory-plant=r67-probe]').click()");
  await wait("!!document.querySelector('[data-plant-page=visits]')");
  await evaluate("document.querySelector('[data-plant-page=visits]').click()");
  await wait("!!document.querySelector('.plant-timeline')");
  for(const label of ['E-Mail · Eingehend · E-Mail erhalten','E-Mail · Ausgehend · Versand bestätigt','R67 Rückfrage <Probe>','R67 Versand',dates.occurred.split('-').reverse().join('.')]){
    assert.ok(await evaluate("document.querySelector('.plant-timeline').textContent.includes("+JSON.stringify(label)+")"),label);
  }
  assert.equal(await evaluate(fixture+".communications.length"),2);
  assert.equal(await evaluate(fixture+".actions.filter(a=>a.followUpSourceId==="+JSON.stringify(entry.id)+").length"),1);
 });
});

test('R68 saved report survives visit completion, discard refusal, revision conflict and reload without changing another plant',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const visit={id:'r68-visit',title:'R68 Besuch',appointmentType:'visit',start:'2026-12-30T09:00',end:'2026-12-30T10:00',status:'planned',modeStatus:'active',startedAt:'2026-12-30T08:00:00Z',initialSituation:'R68 Originale Besuchsdaten'};
    const plant=(id,name)=>({id,master:{name,type:'municipal'},address:{state:'Brandenburg'},contacts:[{name:'R68 Kontakt'}],visits:[visit],actions:[]});
    const report=(plantId,text)=>({id:'report-r68-visit',plantId,visitId:'r68-visit',type:'visit-report',title:'R68 Freigegebener Bericht',status:'approved',revision:1,sections:[{id:'findings',title:'Feststellungen',text}],photoIds:[],createdAt:'2026-12-30T10:00:00Z',updatedAt:'2026-12-30T10:00:00Z'});
    localStorage.setItem('vta-workspace-mode-v01','demo');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([plant('r68-a','R68 Anlage A'),plant('r68-b','R68 Anlage B')]));
    localStorage.setItem('abwasser-active-plant-v07','r68-a');
    localStorage.setItem('vta-visit-reports-v01',JSON.stringify({'r68-a:r68-visit':report('r68-a','R68 Manuell freigegeben'),'r68-b:r68-visit':report('r68-b','R68 Fremdbericht unverändert')}));
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  const ready=()=>wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function'");
  const goPlant=async()=>{await evaluate("document.querySelector('[data-primary-view=plants]').click()");await wait("!!document.querySelector('[data-open-plant=r68-a]')");await evaluate("document.querySelector('[data-open-plant=r68-a]').click()");await wait("!!document.querySelector('#startVisit')");};
  const all="JSON.parse(localStorage.getItem('vta-visit-reports-v01'))",report=all+"['r68-a:r68-visit']",other=all+"['r68-b:r68-visit']",vis="JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r68-a').visits.find(v=>v.id==='r68-visit')";
  const field="document.querySelector('#visitReportDialog [data-report-section-text]')";
  const edit=async value=>evaluate(`(()=>{const e=${field};e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const open=async()=>{await evaluate("document.querySelector('[data-visit-report-open]').click()");await wait("!!document.querySelector('#visitReportDialog[open]')");};
  await ready();await goPlant();await evaluate("document.querySelector('#startVisit').click()");
  await wait("!!document.querySelector('[data-visit-report-open]') && document.querySelector('.visit-workspace')?.dataset.visitId==='r68-visit'");
  const original=await evaluate(report),otherBefore=await evaluate(other);
  await open();assert.equal(await evaluate(field+".value"),'R68 Manuell freigegeben');
  await edit('R68 Überarbeiteter Text');
  await evaluate("window.confirm=()=>false;document.querySelector('[data-report-close]').click()");
  assert.ok(await evaluate("!!document.querySelector('#visitReportDialog[open]')"));assert.deepEqual(await evaluate(report),original);
  await evaluate("document.querySelector('[data-report-approve]').click()");
  await wait("!document.querySelector('#visitReportDialog')");
  assert.equal(await evaluate(report+".revision"),2);assert.equal(await evaluate(report+".sections[0].text"),'R68 Überarbeiteter Text');
  assert.deepEqual(await evaluate(other),otherBefore);
  await open();await edit('R68 Veralteter Entwurf');
  await evaluate(`(()=>{const data=${all};data['r68-a:r68-visit'].revision=3;data['r68-a:r68-visit'].sections[0].text='R68 Neuerer Bericht';localStorage.setItem('vta-visit-reports-v01',JSON.stringify(data))})()`);
  const newest=await evaluate(report);
  await evaluate("document.querySelector('[data-report-approve]').click()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/zwischenzeitlich/);
  assert.equal(await evaluate(field+".value"),'R68 Veralteter Entwurf');
  assert.deepEqual(await evaluate(report),newest);
  await evaluate("window.confirm=()=>true;document.querySelector('[data-report-close]').click()");
  await open();await edit('R68 Falscher Arbeitsbereich');
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','production');document.querySelector('[data-report-approve]').click()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/Arbeitsbereich/);
  assert.deepEqual(await evaluate(report),newest);
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','demo');document.querySelector('[data-report-close]').click()");
  await open();await evaluate("window.confirm=()=>false;document.querySelector('[data-report-regenerate]').click()");
  assert.equal(await evaluate(field+".value"),'R68 Neuerer Bericht');
  await evaluate("window.confirm=()=>true;document.querySelector('[data-report-regenerate]').click()");
  await wait("!!document.querySelector('#visitReportDialog[open]')");
  assert.ok(await evaluate("Array.from(document.querySelectorAll('#visitReportDialog [data-report-section-text]')).some(e=>e.value.includes('R68 Originale Besuchsdaten'))"));
  assert.deepEqual(await evaluate(report),newest);
  await evaluate("document.querySelector('[data-report-close]').click()");
  // Completion must reopen the saved report instead of replacing its edited text.
  await evaluate("document.querySelector('#finishVisit').click()");
  await wait("!!document.querySelector('#visitReportDialog[open]')");
  assert.equal(await evaluate(field+".value"),'R68 Neuerer Bericht');
  await evaluate("document.querySelector('[data-report-approve]').click()");
  await wait(vis+".status==='done'");
  await wait("!!document.querySelector('.completion-followup-dialog[open]')");
  await evaluate("document.querySelector('[data-followup-none]').click()");
  assert.equal(await evaluate(report+".revision"),4);
  assert.equal(await evaluate(report+".sections[0].text"),'R68 Neuerer Bericht');
  assert.deepEqual(await evaluate(other),otherBefore);
  await evaluate("window.__r68BeforeReload=true");await send('Page.reload',{ignoreCache:true});
  await wait("window.__r68BeforeReload!==true && document.documentElement.dataset.plantaiReady==='true'");
  await ready();await goPlant();
  await evaluate("document.querySelector('[data-plant-page=visits]').click()");
  await wait("!!document.querySelector('[data-history-report=r68-visit]')");
  await evaluate("document.querySelector('[data-history-report=r68-visit]').click()");
  await wait("!!document.querySelector('#visitReportDialog[open]')");
  assert.equal(await evaluate(field+".value"),'R68 Neuerer Bericht');assert.equal(await evaluate(report+".revision"),4);assert.deepEqual(await evaluate(other),otherBefore);
 });
});

test('R69 approved report opens an isolated printable A4 document offline with only its saved revision and photos',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const raster='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0ioAAAAASUVORK5CYII=';
    const visit={id:'r69-visit',title:'R69 Besuch',appointmentType:'visit',start:'2026-12-30T09:00',end:'2026-12-30T10:00',status:'done',modeStatus:'completed',completedAt:'2026-12-30T10:00:00Z',initialSituation:'R69 Nicht freigegebene Besuchsdaten',photos:[{id:'selected',name:'Ausgewähltes Foto.png',dataUrl:raster},{id:'other',name:'Nicht ausgewähltes Foto.png',dataUrl:raster}]};
    const plant=(id,name)=>({id,master:{name,type:'municipal'},address:{state:'Brandenburg'},contacts:[{name:'R69 Kontakt'}],visits:[visit],actions:[]});
    const report=(plantId,text)=>({id:'report-r69-visit',plantId,visitId:'r69-visit',type:'visit-report',title:'R69 Freigegebener Bericht <Probe>',plantName:plantId==='r69-a'?'R69 Gespeicherter Anlagenname':'R69 Fremdanlage',plantNumber:'4711',operator:'R69 Zweckverband',employee:'R69 Mitarbeiter',contact:'R69 Ansprechpartner',visitDate:'2026-12-30',status:'approved',revision:1,sections:[{id:'findings',title:'Feststellungen',text}],photoIds:['selected','missing'],createdAt:'2026-12-30T10:00:00Z',updatedAt:'2026-12-30T10:00:00Z'});
    localStorage.setItem('vta-workspace-mode-v01','demo');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([plant('r69-a','R69 Anlage A'),plant('r69-b','R69 Anlage B')]));
    localStorage.setItem('abwasser-active-plant-v07','r69-a');
    localStorage.setItem('vta-visit-reports-v01',JSON.stringify({'r69-a:r69-visit':report('r69-a','R69 Gespeicherter Text'),'r69-b:r69-visit':report('r69-b','R69 Fremdbericht')}));
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  await wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function'");
  await evaluate("document.querySelector('[data-primary-view=plants]').click()");
  await wait("!!document.querySelector('[data-open-plant=r69-a]')");
  await evaluate("document.querySelector('[data-open-plant=r69-a]').click()");
  await wait("!!document.querySelector('[data-plant-page=visits]')");
  await evaluate("document.querySelector('[data-plant-page=visits]').click()");
  await wait("!!document.querySelector('[data-history-report=r69-visit]')");
  const open=async()=>{await evaluate("document.querySelector('[data-history-report=r69-visit]').click()");await wait("!!document.querySelector('#visitReportDialog[open] [data-report-print]')");};
  const all="JSON.parse(localStorage.getItem('vta-visit-reports-v01'))",report=all+"['r69-a:r69-visit']",other=all+"['r69-b:r69-visit']";
  const original=await evaluate(report),otherBefore=await evaluate(other);
  await open();
  // Capture the requested local preview URL without opening a second target.
  await evaluate("window.open=(url,target)=>{window.__r69Opened={url,target};return {opener:window,location:{replace(value){window.__r69BlobUrl=value}},close(){}}};window.confirm=()=>true");
  await evaluate("(()=>{const e=document.querySelector('[data-report-section-text]');e.value='R69 Nicht gespeicherter Entwurf';e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-report-print]').click()})()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/zuerst speichern/);
  assert.equal(await evaluate("Boolean(window.__r69BlobUrl)"),false);
  assert.deepEqual(await evaluate(report),original);
  await evaluate("document.querySelector('[data-report-close]').click()");
  await open();
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','production');document.querySelector('[data-report-print]').click()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/Arbeitsbereich/);
  assert.equal(await evaluate("Boolean(window.__r69BlobUrl)"),false);
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','demo')");
  await evaluate(`(()=>{const data=${all};data['r69-a:r69-visit'].revision=2;data['r69-a:r69-visit'].sections[0].text='R69 Neuer gespeicherter Text <Probe>';localStorage.setItem('vta-visit-reports-v01',JSON.stringify(data))})()`);
  await evaluate("document.querySelector('[data-report-print]').click()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/zwischenzeitlich/);
  assert.equal(await evaluate("Boolean(window.__r69BlobUrl)"),false);
  await evaluate("document.querySelector('[data-report-close]').click()");await open();
  const newest=await evaluate(report);
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  try{
    await evaluate("document.querySelector('[data-report-print]').click()");
    const previewUrl=await evaluate("window.__r69BlobUrl");
    assert.match(previewUrl,/^blob:/);
    assert.deepEqual(await evaluate("window.__r69Opened"),{url:'about:blank',target:'_blank'});
    const preview=await evaluate(`(async()=>{const html=await (await fetch(window.__r69BlobUrl)).text();const doc=new DOMParser().parseFromString(html,'text/html');return {title:doc.title,text:doc.querySelector('.paper').textContent,imgs:Array.from(doc.querySelectorAll('.photos img'),e=>e.getAttribute('src')),missing:doc.querySelectorAll('.photos .missing').length,revision:doc.querySelector('.paper').dataset.reportRevision,foreign:html.includes('Nicht ausgewähltes Foto.png')};})()`);
    assert.equal(preview.revision,'2');
    for(const text of ['R69 Neuer gespeicherter Text <Probe>','R69 Gespeicherter Anlagenname','R69 Ansprechpartner','TEST-/DEMO-DATEN','4711','r69-a / r69-visit'])assert.ok(preview.text.includes(text),text);
    for(const text of ['R69 Fremdbericht','R69 Nicht freigegebene Besuchsdaten','R69 Nicht gespeicherter Entwurf'])assert.ok(!preview.text.includes(text),text);
    assert.equal(preview.imgs.length,1);assert.match(preview.imgs[0],/^data:image\/png;base64,/);assert.equal(preview.missing,1);assert.equal(preview.foreign,false);
    assert.deepEqual(await evaluate(report),newest);assert.deepEqual(await evaluate(other),otherBefore);
    // Render the actual report-only preview as a valid browser PDF, with no network.
    await send('Page.navigate',{url:previewUrl});
    await wait("document.readyState==='complete' && document.querySelector('.paper')?.dataset.reportRevision==='2' && !!document.querySelector('#printReport')");
    await wait("Array.from(document.images).every(img=>img.complete && img.naturalWidth>0)");
    const pdf=await send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true});
    const bytes=Buffer.from(pdf.data,'base64');
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.length>1000);
  }finally{await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1}).catch(()=>{});}
 });
});

test('R70 PDF archive preserves original bytes and historical revisions, isolates scope and rolls back an unlinked file',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const visit={id:'r70-visit',title:'R70 Besuch',appointmentType:'visit',start:'2026-12-30T09:00',end:'2026-12-30T10:00',status:'done',modeStatus:'completed',completedAt:'2026-12-30T10:00:00Z'};
    const plant=(id,name)=>({id,master:{name,type:'municipal'},address:{state:'Brandenburg'},visits:[visit],actions:[]});
    const report=(plantId,text)=>({id:'report-r70-visit',plantId,visitId:'r70-visit',type:'visit-report',title:'R70 Bericht',plantName:plantId,status:'approved',revision:1,sections:[{id:'findings',title:'Feststellungen',text}],photoIds:[],createdAt:'2026-12-30T10:00:00Z',updatedAt:'2026-12-30T10:00:00Z'});
    localStorage.setItem('vta-workspace-mode-v01','demo');localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([plant('r70-a','R70 Anlage A'),plant('r70-b','R70 Anlage B')]));
    localStorage.setItem('abwasser-active-plant-v07','r70-a');
    localStorage.setItem('vta-visit-reports-v01',JSON.stringify({'r70-a:r70-visit':report('r70-a','R70 Fassung 1'),'r70-b:r70-visit':report('r70-b','R70 Fremdbericht')}));
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  const goReport=async()=>{
    await wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function'");
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await wait("!!document.querySelector('[data-open-plant=r70-a]')");
    await evaluate("document.querySelector('[data-open-plant=r70-a]').click()");
    await wait("!!document.querySelector('[data-plant-page=visits]')");
    await evaluate("document.querySelector('[data-plant-page=visits]').click()");
    await wait("!!document.querySelector('[data-history-report=r70-visit]')");
    await evaluate("document.querySelector('[data-history-report=r70-visit]').click()");
    await wait("!!document.querySelector('#visitReportDialog[open] [data-report-archive]')");
  };
  await goReport();
  const report="JSON.parse(localStorage.getItem('vta-visit-reports-v01'))['r70-a:r70-visit']",other="JSON.parse(localStorage.getItem('vta-visit-reports-v01'))['r70-b:r70-visit']";
  const original=await evaluate(report),otherBefore=await evaluate(other);
  const pdf=await send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true});
  const bytes=Buffer.from(pdf.data,'base64');assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
  const select=async()=>evaluate(`(()=>{const e=document.querySelector('[data-report-archive-file]'),dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(${JSON.stringify(pdf.data)}),c=>c.charCodeAt(0))],'R70-Testbericht.pdf',{type:'application/pdf'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const count=()=>evaluate("(async()=>{const {getAll,STORES}=await import('./js/db/database.js');return (await getAll(STORES.files)).filter(row=>row.id.startsWith('plantai:visit-report-pdf:v1:')).length})()");
  await select();
  await evaluate("window.confirm=()=>false;document.querySelector('[data-report-archive-save]').click()");
  assert.equal(await count(),0);
  assert.deepEqual(await evaluate(report),original);
  // A localStorage quota failure after the binary add must roll back only the new file.
  await evaluate("window.confirm=()=>true;window.__r70Set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='vta-visit-reports-v01')throw new DOMException('Synthetic quota','QuotaExceededError');return window.__r70Set.call(this,k,v)};document.querySelector('[data-report-archive-save]').click()");
  await wait("document.querySelector('[data-report-message]')?.textContent.includes('nicht verknüpft')");
  await evaluate("Storage.prototype.setItem=window.__r70Set");
  assert.equal(await count(),0);assert.deepEqual(await evaluate(report),original);
  await evaluate("document.querySelector('[data-report-archive-save]').click()");
  await wait("!!document.querySelector('[data-report-archive-open]') && !document.querySelector('[data-report-archive-file]')");
  const saved=await evaluate(report);assert.equal(saved.revision,1);assert.equal(saved.pdfArchives.length,1);assert.equal(saved.pdfArchives[0].revision,1);assert.equal(saved.pdfArchives[0].size,bytes.length);assert.equal(await count(),1);assert.deepEqual(await evaluate(other),otherBefore);
  // A new report revision retains the archived prior version, byte for byte.
  await evaluate("(()=>{const e=document.querySelector('[data-report-section-text]');e.value='R70 Fassung 2';e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-report-approve]').click()})()");
  await wait("!document.querySelector('#visitReportDialog')");
  assert.equal(await evaluate(report+".revision"),2);assert.deepEqual(await evaluate(report+".pdfArchives"),saved.pdfArchives);
  await evaluate("window.__r70BeforeReload=true");await send('Page.reload',{ignoreCache:true});
  await wait("window.__r70BeforeReload!==true && document.documentElement.dataset.plantaiReady==='true'");await goReport();
  assert.ok(await evaluate("document.querySelector('[data-report-archive]').textContent.includes('Revision 1') && !!document.querySelector('[data-report-archive-file]')"));
  await evaluate("window.open=()=>({opener:window,location:{replace(value){window.__r70Blob=value}},close(){}})");
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','production');document.querySelector('[data-report-archive-open]').click()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/Arbeitsbereich/);
  assert.equal(await evaluate("Boolean(window.__r70Blob)"),false);
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','demo')");
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  try{
    await evaluate("document.querySelector('[data-report-archive-open]').click()");
    await wait("typeof window.__r70Blob==='string'");
    const returned=await evaluate("(async()=>{const response=await fetch(window.__r70Blob);const bytes=new Uint8Array(await response.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=16000)binary+=String.fromCharCode(...bytes.slice(i,i+16000));return {mime:response.headers.get('content-type'),base64:btoa(binary)};})()");
    assert.equal(returned.mime,'application/pdf');assert.equal(returned.base64,pdf.data);
    assert.deepEqual(await evaluate(other),otherBefore);assert.equal(await count(),1);
  }finally{await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1}).catch(()=>{});}
 });
});

test('R71 approved report and visit history open linked follow-ups; failed writes, duplicates and foreign visits remain isolated',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const visit={id:'r71-visit',title:'R71 Besuch',appointmentType:'visit',contact:'R71 Kontakt',start:'2026-12-30T09:00',end:'2026-12-30T10:00',status:'done',modeStatus:'completed',completedAt:'2026-12-30T10:00:00Z'};
    const plant=(id,name,actions)=>({id,master:{name,type:'municipal'},address:{state:'Brandenburg'},visits:[visit],actions});
    const report=(plantId,text)=>({id:'report-r71-visit',plantId,visitId:'r71-visit',type:'visit-report',title:'R71 Bericht',plantName:plantId,status:'approved',revision:1,sections:[{id:'findings',title:'Feststellungen',text}],photoIds:[],createdAt:'2026-12-30T10:00:00Z',updatedAt:'2026-12-30T10:00:00Z'});
    localStorage.setItem('vta-workspace-mode-v01','demo');localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([plant('r71-a','R71 Anlage A',[{id:'r71-done',title:'R71 Bereits erledigt',status:'done',sourceVisitId:'r71-visit'}]),plant('r71-b','R71 Anlage B',[{id:'r71-foreign',title:'R71 Fremdaufgabe',status:'open',sourceVisitId:'r71-visit'}])]));
    localStorage.setItem('abwasser-active-plant-v07','r71-a');
    localStorage.setItem('vta-visit-reports-v01',JSON.stringify({'r71-a:r71-visit':report('r71-a','R71 Freigegebene Fassung'),'r71-b:r71-visit':report('r71-b','R71 Fremdbericht')}));
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  const goHistory=async()=>{
    await wait("document.documentElement.dataset.plantaiReady==='true' && typeof document.querySelector('[data-primary-view=plants]')?.onclick==='function'");
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await wait("!!document.querySelector('[data-open-plant=r71-a]')");
    await evaluate("document.querySelector('[data-open-plant=r71-a]').click()");
    await wait("!!document.querySelector('[data-plant-page=visits]')");
    await evaluate("document.querySelector('[data-plant-page=visits]').click()");
    await wait("!!document.querySelector('[data-history-report=r71-visit]') && typeof document.querySelector('[data-visit-followup=r71-visit]')?.onclick==='function'");
  };
  await goHistory();
  const openReport=async()=>{await evaluate("document.querySelector('[data-history-report=r71-visit]').click()");await wait("!!document.querySelector('#visitReportDialog[open] [data-report-followups]')");};
  const openFollowUp=async()=>{await evaluate("document.querySelector('[data-visit-followup=r71-visit]').click()");await wait("!!document.querySelector('.completion-followup-dialog[open]')");};
  const plant="JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r71-a')";
  const foreign="JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r71-b')";
  const savedReports=await evaluate("localStorage.getItem('vta-visit-reports-v01')");
  await openReport();
  await evaluate("(()=>{const e=document.querySelector('[data-report-section-text]');e.value='R71 Nicht gespeichert';e.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-report-followups]').click()})()");
  assert.match(await evaluate("document.querySelector('[data-report-message]').textContent"),/zuerst speichern/);
  assert.equal(await evaluate("!!document.querySelector('.completion-followup-dialog[open]')"),false);
  await evaluate("window.confirm=()=>true;document.querySelector('[data-report-close]').click()");
  await openReport();
  await evaluate("document.querySelector('[data-report-followups]').click()");
  await wait("!!document.querySelector('.completion-followup-dialog[open]') && !document.querySelector('#visitReportDialog')");
  assert.match(await evaluate("document.querySelector('[data-followup-linked]').textContent"),/R71 Bereits erledigt/);
  assert.doesNotMatch(await evaluate("document.querySelector('[data-followup-linked]').textContent"),/Fremdaufgabe/);
  const original=await evaluate(plant);
  // A changed workspace must be refused without touching the old plant.
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','production');document.querySelector('[data-outcome-select=followup-needed]').click()");
  assert.match(await evaluate("document.querySelector('[data-followup-message]').textContent"),/Arbeitsbereich/);
  assert.deepEqual(await evaluate(plant),original);
  await evaluate("localStorage.setItem('vta-workspace-mode-v01','demo')");
  // Simulate storage failure, including in-memory rollback and a safe retry.
  await evaluate("window.__r71Set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='abwasser-plants-v07')throw new DOMException('Synthetic quota','QuotaExceededError');return window.__r71Set.call(this,k,v)};document.querySelector('[data-outcome-select=followup-needed]').click()");
  await wait("document.querySelector('[data-followup-message]')?.textContent.includes('Nicht gespeichert')");
  assert.equal(await evaluate("!!document.querySelector('[data-outcome-select=followup-needed].active')"),false);
  assert.deepEqual(await evaluate(plant),original);
  await evaluate("Storage.prototype.setItem=window.__r71Set;document.querySelector('[data-outcome-select=followup-needed]').click()");
  await wait("!!document.querySelector('[data-outcome-select=followup-needed].active')");
  assert.equal(await evaluate(plant+".visits[0].completionOutcome"),'followup-needed');
  const fill="document.querySelector('[data-followup-custom-title]').value='R71 Rückruf <Probe>';document.querySelector('[data-followup-custom-due]').value='2027-01-15'";
  await evaluate(fill+";Storage.prototype.setItem=function(k,v){if(k==='abwasser-plants-v07')throw new DOMException('Synthetic quota','QuotaExceededError');return window.__r71Set.call(this,k,v)};document.querySelector('[data-followup-custom-submit]').click()");
  await wait("document.querySelector('[data-followup-message]')?.textContent.includes('Nicht gespeichert')");
  assert.equal(await evaluate(plant+".actions.length"),1);
  assert.equal(await evaluate("document.querySelector('[data-followup-custom-title]').value"),'R71 Rückruf <Probe>');
  await evaluate("Storage.prototype.setItem=window.__r71Set;(()=>{const b=document.querySelector('[data-followup-custom-submit]');b.click();b.click()})()");
  await wait("!document.querySelector('.completion-followup-dialog') && document.querySelector('[data-visit-followup-summary]')?.textContent.includes('1 offen')");
  const action=await evaluate(plant+".actions.find(a=>a.title==='R71 Rückruf <Probe>')");
  assert.equal(action.sourceVisitId,'r71-visit');assert.equal(action.followUpSourceId,'r71-visit');
  assert.equal(action.contactName,'R71 Kontakt');assert.equal(action.dueDate,'2027-01-15');assert.equal(action.status,'open');
  assert.equal(await evaluate(plant+".actions.length"),2);
  assert.equal(await evaluate(foreign+".actions.length"),1);
  assert.equal(await evaluate(foreign+".actions[0].title"),'R71 Fremdaufgabe');
  await openFollowUp();
  await evaluate(fill+";document.querySelector('[data-followup-custom-submit]').click()");
  await wait("document.querySelector('[data-followup-message]')?.textContent.includes('bereits vorhanden')");
  assert.equal(await evaluate(plant+".actions.length"),2);
  await evaluate("document.querySelector('[data-followup-none]').click()");
  await wait("!document.querySelector('.completion-followup-dialog')");
  await evaluate("window.__r71BeforeReload=true");await send('Page.reload',{ignoreCache:true});
  await wait("window.__r71BeforeReload!==true && document.documentElement.dataset.plantaiReady==='true'");await goHistory();
  assert.match(await evaluate("document.querySelector('[data-visit-followup-summary]').textContent"),/1 offen · 1 erledigt/);
  await openFollowUp();
  assert.match(await evaluate("document.querySelector('[data-followup-linked]').textContent"),/R71 Rückruf <Probe>/);
  assert.equal(await evaluate("localStorage.getItem('vta-visit-reports-v01')"),savedReports);
 });
});

test('R72 cockpit and management print use the same local confirmed orders, with unknown prices and scope protection',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    const plant=(id,name)=>({id,master:{name,type:'municipal'},address:{state:'Brandenburg'},visits:[],actions:[]});
    const snapshot=(id,kg,pricePerKg,employeeId,employeeName,productId,productName,tankerCount=0)=>({id:'order:'+id,date:day,kg,tankerCount,pricePerKg,reference:'R72 geheim '+id,productId,productName,employeeId,employeeName,confirmedAt:d.toISOString()});
    const order=(id,plantId,record,extra={})=>({id,plantId,kind:'direct-order',status:'ordered',productId:record.productId,productName:record.productName,employeeId:record.employeeId,employeeName:record.employeeName,confirmedOrder:record,orderedAt:day,...extra});
    const e1='employee:72a',e2='employee:72b';
    const a=order('r72-a1','r72-a',snapshot('r72-a1',23000,0.3,e1,'R72 Anna','r72-product','R72 Fällmittel',1),{kind:'offer',offerDate:day,offerNumber:'R72-O1',status:'delivered',actualDeliveredKg:777,deliveredAt:day});
    const second={...a,id:'r72-a2',status:'open',productId:'r72-extra',productName:'R72 Weitere Position',confirmedOrder:null,actualDeliveredKg:0};
    const b=order('r72-b1','r72-b',snapshot('r72-b1',1000,null,e2,'R72 Ben','r72-polymer','R72 Polymer'));
    const c=order('r72-a3','r72-a',{...snapshot('r72-a3',2000,0.5,e1,'R72 Anna','r72-product','R72 Fällmittel'),cancelledDate:day,cancelledAt:d.toISOString(),cancellationReason:'synthetic'});
    const legacy={id:'r72-legacy',plantId:'r72-a',kind:'direct-order',status:'delivered',productName:'R72 Legacy',orderedAt:day,actualDeliveredKg:88888};
    localStorage.setItem('vta-workspace-mode-v01','production');
    localStorage.setItem('vta-demo-organization-active-v01','0');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([plant('r72-a','R72 Anlage A'),plant('r72-b','R72 Anlage B')]));
    localStorage.setItem('abwasser-active-plant-v07','r72-a');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('vta-field-sales-period-v01','year');
    localStorage.setItem('vta-sales-offers-v01',JSON.stringify([a,second,b,c,legacy]));
  })()`);
  await send('Page.navigate',{url:url.href});
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  await wait("document.documentElement.dataset.plantaiReady==='true' && Boolean(document.querySelector('[data-global-view=today]')?.onclick)");
  await evaluate("document.querySelector('[data-global-view=today]').click()");
  await wait("!!document.querySelector('#dashboard:not(.hidden) [data-confirmed-order-volume]')");
  const cockpit=await evaluate("document.querySelector('[data-confirmed-order-volume]').textContent");
  assert.match(cockpit,/24 t/);assert.match(cockpit,/26 t bestellt/);assert.match(cockpit,/2 t storniert/);
  assert.doesNotMatch(cockpit,/777|88888/);
  await evaluate("document.querySelector('#dashboard [data-dashboard-action=\"global:reports\"]').click()");
  await wait("!!document.querySelector('#salesControllingReport [data-period=year]')");
  await evaluate("document.querySelector('#salesControllingReport [name=employeeId]').value='';document.querySelector('#salesControllingReport [data-period=year]').click()");
  await wait("!!document.querySelector('[data-sales-table=employees]')");
  assert.equal(await evaluate("document.querySelector('[data-period=year]').getAttribute('aria-pressed')"),'true');
  assert.equal(await evaluate("document.querySelector('.sales-report-filters').open"),false);
  assert.equal(await evaluate("document.querySelectorAll('.sales-main-kpis article').length"),4);
  assert.equal(await evaluate("document.querySelectorAll('.sales-volume-breakdown article').length"),2);
  const summary=await evaluate("document.querySelector('[data-sales-summary]').textContent");
  assert.match(summary,/24 t/);assert.match(summary,/26 t/);assert.match(summary,/Teilwert/);
  const employeeRows=await evaluate("Array.from(document.querySelectorAll('[data-sales-table=employees] tbody tr'),tr=>Array.from(tr.cells,td=>td.textContent))");
  assert.deepEqual(employeeRows.map(row=>row.slice(0,5)),[['R72 Anna','1','25 t','2 t','23 t'],['R72 Ben','0','1 t','0 t','1 t']]);
  assert.match(employeeRows[0][6],/6.900/);assert.equal(employeeRows[1][6],'Unbekannt');
  const offersBefore=await evaluate("localStorage.getItem('vta-sales-offers-v01')");
  await evaluate("window.open=()=>({opener:window,location:{replace(value){window.__r72Print=value}},close(){}});document.querySelector('[data-print-report]').click()");
  const pdfPage=await evaluate("(async()=>{const html=await (await fetch(window.__r72Print)).text();const doc=new DOMParser().parseFromString(html,'text/html');return {text:doc.querySelector('[data-sales-print]').textContent,employees:doc.querySelectorAll('[data-sales-table=employees] tbody tr').length,products:doc.querySelectorAll('[data-sales-table=products] tbody tr').length,refs:html.includes('R72 geheim'),legacy:html.includes('R72 Legacy')}})()");
  assert.match(pdfPage.text,/R72 Anna/);assert.match(pdfPage.text,/R72 Polymer/);assert.match(pdfPage.text,/Unbekannt/);assert.equal(pdfPage.employees,2);assert.equal(pdfPage.products,2);assert.equal(pdfPage.refs,false);assert.equal(pdfPage.legacy,false);
  await evaluate("document.querySelector('#salesControllingReport [name=employeeId]').value='employee:72b';document.querySelector('#salesControllingReport [name=employeeId]').dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelectorAll('[data-sales-table=employees] tbody tr').length"),1);
  assert.match(await evaluate("document.querySelector('[data-sales-table=employees]').textContent"),/R72 Ben/);
  // Switching scope in place must refuse another print and clear the real results.
  await evaluate("window.__r72Print=null;localStorage.setItem('vta-workspace-mode-v01','demo');document.querySelector('[data-print-report]').click()");
  assert.equal(await evaluate("window.__r72Print"),null);
  assert.match(await evaluate("document.querySelector('[data-sales-report-results]').textContent"),/Arbeitsbereich geändert/);
  assert.equal(await evaluate("localStorage.getItem('vta-sales-offers-v01')"),offersBefore);
 });
});

test('R72c request drafts survive localStorage quota failure in the production IndexedDB recovery buffer and reconcile safely',{skip:!endpoint,timeout:120000},async()=>{
 await isolatedBrowser(async(evaluate,navigate,send,url)=>{
  await evaluate(`(()=>{
    const draft={id:'r72c-draft',type:'offer',purpose:'regular',status:'draft',positions:[{id:'p',productId:'chem',productName:'R72c Musterprodukt',productType:'chemical',packageSize:'1.000 kg IBC',quantity:12}],remark:'Original',updatedAt:'2026-01-01T00:00:00.000Z',snapshot:null};
    const plant={id:'r72c-a',master:{name:'R72c Anlage',type:'municipal'},address:{state:'Brandenburg'},productRequests:[draft],visits:[],actions:[],tankSystems:[]};
    localStorage.setItem('vta-workspace-mode-v01','production');
    localStorage.setItem('vta-demo-organization-active-v01','0');
    localStorage.setItem('vta-demo-workspace-version-v01','3');
    localStorage.setItem('abwasser-plants-v07',JSON.stringify([plant]));
    localStorage.setItem('abwasser-active-plant-v07',plant.id);
  })()`);
  const wait=async expression=>{for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Missing UI '+expression);};
  const go=async()=>{
    await send('Page.navigate',{url:url.href});
    await wait("document.documentElement.dataset.plantaiReady==='true' && Boolean(document.querySelector('[data-primary-view=plants]')?.onclick)");
    await evaluate("document.querySelector('[data-primary-view=plants]').click()");
    await wait("!!document.querySelector('[data-open-plant=r72c-a]')");
    await evaluate("document.querySelector('[data-open-plant=r72c-a]').click()");
    await wait("!!document.querySelector('[data-plant-page=sales]')");
    await evaluate("document.querySelector('[data-plant-page=sales]').click()");
    await wait("!!document.querySelector('#openRequestModal')");
  };
  await go();
  const keys=['abwasser-plants-v07','abwasser-plants-backup-v087'];
  const original=await evaluate(JSON.stringify(keys)+".map(k=>localStorage.getItem(k))");
  await evaluate(`(()=>{
    window.__r72cSet=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k==='abwasser-plants-v07')throw new DOMException('Synthetic quota','QuotaExceededError');return window.__r72cSet.call(this,k,v)};
    document.querySelector('[data-request-edit=r72c-draft]').click();
    document.querySelector('[data-request-next]').click();
    const remark=document.querySelector('#requestRemark');remark.value='R72c Recovery';remark.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('#saveRequestDraft').click();
  })()`);
  await wait("!document.querySelector('#requestRecoveryDrafts').hidden && document.querySelector('#requestModal').hidden");
  assert.match(await evaluate("document.querySelector('#requestRecoveryDrafts').textContent"),/R72c Musterprodukt · 12/);
  assert.deepEqual(await evaluate(JSON.stringify(keys)+".map(k=>localStorage.getItem(k))"),original);
  // A full reload clears JS memory and the synthetic fault; IDB recovery survives.
  await go();
  await wait("!!document.querySelector('[data-recovery-edit]')");
  await evaluate("document.querySelector('[data-recovery-edit]').click();document.querySelector('[data-request-next]').click()");
  assert.equal(await evaluate("document.querySelector('#requestRemark').value"),'R72c Recovery');
  await evaluate("document.querySelector('[data-request-next]').click()");
  assert.equal(await evaluate("document.querySelector('#productRequestForm button[type=submit]').disabled"),true);
  await evaluate("document.querySelector('#saveRequestDraft').click()");
  await wait("document.querySelector('#requestModal').hidden && document.querySelector('#requestRecoveryDrafts').hidden");
  const saved=await evaluate("JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r72c-a').productRequests");
  assert.equal(saved.length,1);assert.equal(saved[0].remark,'R72c Recovery');assert.equal(saved[0].positions[0].quantity,12);assert.equal(saved[0].snapshot,null);
  const buffer=await evaluate("(async()=>{const {listRecoveryDrafts}=await import('./js/services/request-draft-recovery.js?v=0.12.1-r72-draft-recovery');return await listRecoveryDrafts('r72c-a')})()");
  assert.deepEqual(buffer,[]);
 });
});

test('R73a reads real IndexedDB metadata and local storage without creating or changing any stores or keys',{skip:!endpoint,timeout:120000},async()=>{
  await isolatedBrowser(async evaluate=>{
    const result=await evaluate(`(async()=>{
      const {collectStorageDiagnostics}=await import('../../js/services/storage-diagnostics.js');
      const {putOne,STORES,openDatabase}=await import('../../js/db/database.js');
      const absent=await collectStorageDiagnostics({idb:indexedDB});
      const namesAfterAbsent=(await indexedDB.databases()).map(x=>x.name);
      const db=await openDatabase();
      await putOne(STORES.files,{id:'plantai:visit-report-pdf:v1:PRIVATE-ID',blob:new Blob(['abcdef'])});
      await putOne(STORES.settings,{id:'request-draft-recovery-v1:production:PRIVATE-ID:PRIVATE-DRAFT',record:{status:'draft'}});
      localStorage.setItem('abwasser-plants-v07',JSON.stringify([{id:'PRIVATE-ID',visits:[],productRequests:[{status:'draft'}]}]));
      localStorage.setItem('abwasser-plants-backup-v087','[]');
      localStorage.setItem('vta-google-maps-api-key-v01','PRIVATE-SECRET');
      const before=JSON.stringify(Object.entries(localStorage)),namesBefore=JSON.stringify(await indexedDB.databases());
      const orig=Storage.prototype.setItem,remove=Storage.prototype.removeItem,clear=Storage.prototype.clear;
      const transaction=IDBDatabase.prototype.transaction,create=IDBDatabase.prototype.createObjectStore;
      Storage.prototype.setItem=Storage.prototype.removeItem=Storage.prototype.clear=function(){throw Error('Unexpected storage write');};
      IDBDatabase.prototype.transaction=function(stores,mode,...rest){if(mode!=='readonly')throw Error('Unexpected database write');return transaction.call(this,stores,mode,...rest);};
      IDBDatabase.prototype.createObjectStore=function(){throw Error('Unexpected schema change');};
      let report;
      try{report=await collectStorageDiagnostics({storage:localStorage,session:sessionStorage,idb:indexedDB,manager:navigator.storage,cacheStorage:caches,scope:'production'});}
      finally{Storage.prototype.setItem=orig;Storage.prototype.removeItem=remove;Storage.prototype.clear=clear;IDBDatabase.prototype.transaction=transaction;IDBDatabase.prototype.createObjectStore=create;}
      const core=report.idb.databases.find(d=>d.name==='abwasser-rechner-v011'),files=core.stores.find(s=>s.name==='files'),settings=core.stores.find(s=>s.name==='settings');
      const demo=await collectStorageDiagnostics({storage:localStorage,idb:indexedDB,scope:'demo-organization'});
      const demoSettings=demo.idb.databases.find(d=>d.name==='abwasser-rechner-v011').stores.find(s=>s.name==='settings');
      return {absent:absent.idb.databases.find(d=>d.name==='abwasser-rechner-v011').status,namesAfterAbsent,files,settings,primary:report.local.primary,secret:JSON.stringify(report).includes('PRIVATE-'),same:before===JSON.stringify(Object.entries(localStorage))&&namesBefore===JSON.stringify(await indexedDB.databases()),demoRecovery:'recoveryKeys' in demoSettings,version:db.version};
    })()`);
    assert.equal(result.absent,'Nicht vorhanden');
    assert.ok(!result.namesAfterAbsent.includes('abwasser-rechner-v011'));
    assert.equal(result.files.count,1);assert.equal(result.files.blobBytes,6);assert.equal(result.files.archivePdfCount,1);
    assert.equal(result.settings.recoveryKeys,1);assert.equal(result.primary.drafts,1);
    assert.equal(result.secret,false);assert.equal(result.same,true);assert.equal(result.demoRecovery,false);assert.equal(result.version,4);
  });
});
