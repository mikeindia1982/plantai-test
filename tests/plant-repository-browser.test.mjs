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
    await run(evaluate,navigate);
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
  });
});
