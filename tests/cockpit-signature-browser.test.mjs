import test from 'node:test';
import assert from 'node:assert/strict';
const endpoint=process.env.VTA_TEST_CDP;
const base=process.env.VTA_LAYOUT_TEST_URL||'http://localhost:5501/';
test('R61 cockpit: compact responsive header, bounded preview, complete counts and demo marking',{skip:!endpoint,timeout:120000},async()=>{
  // Separate incognito context so the demo workspace switches cannot affect any other regression test.
  const info=await (await fetch(endpoint+'/json/version')).json();
  const socket=new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0,contextId,sessionId;const pending=new Map();
  socket.onmessage=({data})=>{const message=JSON.parse(data);const request=pending.get(message.id);if(!request)return;pending.delete(message.id);message.error?request.reject(new Error(message.error.message)):request.resolve(message.result);};
  const command=(method,params={},session)=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params,...(session?{sessionId:session}:{})}));setTimeout(()=>{if(pending.delete(key))reject(new Error(method+' timeout'));},15000).unref();});
  const call=(method,params={})=>command(method,params,sessionId);
  const evaluate=async expression=>{const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  const until=async expression=>{let last;for(let i=0;i<150;i++){try{if(await evaluate(expression))return;}catch(error){last=error.message;}await new Promise(r=>setTimeout(r,150));}throw new Error('Timed out: '+expression+(last?'; '+last:''));};
  const ready="document.readyState==='complete' && document.querySelector('#activePlantSelect')?.options.length>0 && Boolean(document.querySelector('#profileButton'))";
  try{
    ({browserContextId:contextId}=await command('Target.createBrowserContext'));
    const {targetId}=await command('Target.createTarget',{url:'about:blank',browserContextId:contextId});
    ({sessionId}=await command('Target.attachToTarget',{targetId,flatten:true}));
    await call('Page.enable');await call('Runtime.enable');
    await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:base});
    await until(ready);
    assert.equal(await evaluate("Boolean(document.querySelector('[data-demo-org-nav]'))"),false);
    await evaluate("document.querySelector('#profileButton').click()");
    await until("Boolean(document.querySelector('#workspaceSwitcher[open] [data-workspace=demo]'))");
    await evaluate("document.querySelector('#workspaceSwitcher [data-workspace=demo]').click()");
    await until(ready+" && localStorage.getItem('vta-workspace-mode-v01')==='demo' && Boolean(document.querySelector('#demoWorkspaceBanner'))");

    await evaluate("document.querySelector('#profileButton').click()");
    await until("Boolean(document.querySelector('#workspaceSwitcher[open] #demoOrganizationLauncher'))");
    await evaluate("document.querySelector('#demoOrganizationLauncher').click()");
    await until(ready+" && localStorage.getItem('vta-demo-organization-active-v01')==='1' && Boolean(document.querySelector('#demoWorkspaceBanner [data-demo-user-switch]'))");
    await evaluate("document.querySelector('[data-global-view=today]').click()");
    await until("!document.querySelector('#dashboard').classList.contains('hidden') && !!document.querySelector('#dashboardStateFilter')");
    assert.ok(await evaluate("document.querySelector('[data-home-quick=order] small').textContent.includes('Simulierte Bestellung')"));
    assert.equal(await evaluate("document.querySelectorAll('#dashboard [data-home-quick]').length"),5);
    assert.ok(await evaluate("!!document.querySelector('.r61-hero-region #dashboardStateFilter')"));
    assert.ok(await evaluate("document.querySelector('#demoWorkspaceBanner').textContent.includes('DEMO-MODUS')"));
    const readPreview=()=>evaluate("(()=>{const d=document.querySelector('#dashboard'),sections=[...d.querySelectorAll('.r30-workday .dashboard-section-list')];return sections.map(s=>({rows:s.querySelectorAll('.dashboard-list .dashboard-row').length,total:Number(s.querySelector('.panel-title button').textContent.match(/\\((\\d+)\\)/)?.[1])}))})()");
    const preview=await readPreview();
    assert.equal(preview.length,2);
    for(const {rows,total} of preview){assert.ok(Number.isInteger(total));assert.equal(rows,Math.min(5,total));}
    assert.equal(await evaluate("Number(document.querySelector('#dashboard .today-kpi-card strong').textContent)"),preview[0].total);
    // Geometry is checked separately from a manual device-level visual acceptance.
    for(const width of [1363,1180,1024,768,390,320]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
      await new Promise(r=>setTimeout(r,150));
      const layout=await evaluate(`(()=>{const rect=e=>e.getBoundingClientRect(),a=rect(document.querySelector('#activePlantSelect')),b=rect(document.querySelector('#profileButton')),head=rect(document.querySelector('.topbar')),hero=document.querySelector('.r30-home-hero'),actions=[...document.querySelectorAll('#demoWorkspaceBanner button')];return {overlap:Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1,within:a.left>=head.left-1&&a.right<=head.right+1&&b.right<=head.right+1,heroFits:hero.scrollWidth<=hero.clientWidth+2,bannerFits:actions.every(e=>{const r=rect(e);return r.left>=-1&&r.right<=innerWidth+1&&r.height>=34})}})()`);
      assert.equal(layout.overlap,false,`Header overlap at ${width}px`);
      assert.ok(layout.within,`Header controls exceed header at ${width}px`);
      assert.ok(layout.heroFits,`Hero overflow at ${width}px`);
      assert.ok(layout.bannerFits,`Demo banner buttons clipped at ${width}px`);
    }
    await call('Emulation.setDeviceMetricsOverride',{width:1363,height:900,deviceScaleFactor:1,mobile:false});
    await evaluate("document.querySelector('#dashboard .r30-workday [data-dashboard-action=\"global:appointments\"]').click()");
    await until("!!document.querySelector('.appointment-workspace')");
    await evaluate("document.querySelector('#breadcrumbHome').click()");
    await until("!document.querySelector('#dashboard').classList.contains('hidden')");
    assert.deepEqual(await readPreview(),preview);
  }finally{if(contextId)await command('Target.disposeBrowserContext',{browserContextId:contextId}).catch(()=>{});socket.close();}
});
