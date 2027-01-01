import test from 'node:test';
import assert from 'node:assert/strict';
const endpoint=process.env.VTA_TEST_CDP;
const base=process.env.VTA_LAYOUT_TEST_URL||'http://localhost:5501/';
function luminance(color){
  assert.match(color,/^rgba?[(]/,'Expected computed RGB color: '+color);
  const values=(color.match(/[0-9.]+/g)||[]).map(Number);
  assert.ok(values.length===3||(values.length===4&&values[3]===1),'Hero colors must be opaque: '+color);
  assert.ok(values.slice(0,3).every(n=>Number.isFinite(n)&&n>=0&&n<=255),'Invalid RGB channels: '+color);
  const [r,g,b]=values.slice(0,3).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
  return 0.2126*r+0.7152*g+0.0722*b;
}
function verifyHeroContrast(palette){
  const bg=luminance(palette.background);
  for(const color of [palette.heading,palette.paragraph]){
    const fg=luminance(color);
    assert.ok((Math.max(bg,fg)+0.05)/(Math.min(bg,fg)+0.05)>=4.5,'Insufficient Academy hero contrast: '+JSON.stringify(palette));
  }
}
test('Academy contrast verifier handles computed RGB colors and rejects invisible text',()=>{
  const palette={background:'rgb(16, 46, 67)',heading:'rgb(255, 255, 255)',paragraph:'rgb(227, 242, 247)'};
  assert.doesNotThrow(()=>verifyHeroContrast(palette));
  assert.doesNotThrow(()=>verifyHeroContrast({...palette,background:'rgba(16,46,67,1)'}));
  assert.throws(()=>verifyHeroContrast({...palette,background:'rgba(0, 0, 0, 0)'}));
  assert.throws(()=>verifyHeroContrast({...palette,background:'rgb(245, 245, 245)'}));
});
test('Academy desktop, mobile navigation, detail paths and offline reload',{skip:!endpoint,timeout:60000},async()=>{
  const target=await (await fetch(endpoint+'/json/new?about:blank',{method:'PUT'})).json();
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0;const pending=new Map();
  socket.onmessage=({data})=>{const message=JSON.parse(data);if(!pending.has(message.id))return;const {resolve,reject}=pending.get(message.id);pending.delete(message.id);message.error?reject(new Error(message.error.message)):resolve(message.result);};
  const call=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));setTimeout(()=>{if(pending.delete(key))reject(new Error(method+' timeout'));},10000).unref();});
  const evaluate=async expression=>{const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  // CDP evaluations may race a real navigation. Retry only transient context
  // transitions while polling; assertions and application errors still fail.
  const navigationTransition=error=>/Inspected target navigated or closed|Execution context was destroyed|Cannot find (?:default execution )?context with (?:specified )?id|Cannot find default execution context/i.test(String(error?.message||error));
  const until=async expression=>{
    let lastTransition='';
    for(let i=0;i<120;i++){
      try{if(await evaluate(expression))return;}catch(error){if(!navigationTransition(error))throw error;lastTransition=String(error.message||error);}
      await new Promise(r=>setTimeout(r,150));
    }
    let context=null;
    try{context=await evaluate("({ready:document.readyState,boot:document.documentElement.dataset.plantaiReady,view:history.state?.view,heading:document.querySelector('#applicationView h1')?.textContent,progress:document.querySelector('.academy-page progress')?.value})");}catch(error){if(!navigationTransition(error))throw error;lastTransition=String(error.message||error);}
    throw new Error('Timed out: '+expression+'; '+JSON.stringify(context)+(lastTransition?'; '+lastTransition:''));
  };
  const checkHeroContrast=async()=>{
    const palette=await evaluate("(()=>{const hero=document.querySelector('.academy-hero');return {background:getComputedStyle(hero).backgroundColor,heading:getComputedStyle(hero.querySelector('h2')).color,paragraph:getComputedStyle(hero.querySelector('p')).color}})()");
    verifyHeroContrast(palette);
  };
  try{
    await call('Page.enable');await call('Network.enable');
    await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:base});
    // The global click handlers exist before the asynchronous database bootstrap completes.
    // Wait for initialized navigation and the populated plant selector (as in the other layout tests).
    await until("document.readyState==='complete' && document.documentElement.dataset.plantaiReady==='true' && Boolean(history.state?.appNav) && document.querySelector('#activePlantSelect')?.options.length>0 && typeof document.querySelector('[data-global-view=academy]')?.onclick==='function'");
    await until("Boolean(navigator.serviceWorker.controller)");
    await evaluate("document.querySelector('[data-global-view=academy]').click()");
    await until("document.querySelectorAll('.academy-card').length===6");
    assert.equal(await evaluate("document.querySelector('#breadcrumbCurrent').textContent"),'Academy');
    await checkHeroContrast();
    await evaluate("document.querySelector('[data-academy-path=onboarding]').click()");
    assert.equal(await evaluate("document.querySelectorAll('.academy-phase .academy-task').length"),32);
    await checkHeroContrast();
    await evaluate(`document.querySelector('[data-academy-task="4"][data-academy-action=submit]').click()`);
    await until("Boolean(document.querySelector('.academy-page progress')) && Boolean(document.querySelector('.academy-task-status[data-status=submitted]'))");
    assert.equal(await evaluate("document.querySelector('.academy-page progress').value"),0);
    await evaluate(`document.querySelector('[data-academy-role=reviewer]').click();document.querySelector('[data-academy-task="4"][data-academy-action=confirm]').click()`);
    await until("Boolean(document.querySelector('.academy-task-status[data-status=confirmed]'))");
    assert.equal(await evaluate("document.querySelector('.academy-page progress').value"),1);
    await evaluate("document.querySelector('[data-academy-back]').click()");
    assert.equal(await evaluate("document.querySelector('[data-global-view=academy]').classList.contains('active')"),true);
    await evaluate("document.querySelector('.academy-card[data-academy-path=technical]').click()");
    assert.equal(await evaluate("document.querySelector('.academy-page h1').textContent"),'Fachakademie');
    assert.equal(await evaluate("document.querySelectorAll('[data-academy-link]').length"),2);
    await evaluate("document.querySelector('[data-academy-link=calculators]').click()");
    await until("!document.querySelector('#calculatorView').classList.contains('hidden')");
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await until("Boolean(document.querySelector('[data-vta-bottom=more]'))");
    await evaluate("document.querySelector('[data-vta-bottom=more]').click()");
    await until("Boolean(document.querySelector('[data-vta-more=academy]'))");
    await evaluate("document.querySelector('[data-vta-more=academy]').click()");
    await until("document.querySelectorAll('.academy-card').length===6");
    assert.equal(await evaluate("document.querySelector('.academy-page').scrollWidth<=document.querySelector('.academy-page').clientWidth+1"),true);
    // Require the current app entry in the active release's precache before
    // disconnecting the network, then prove a genuinely new document booted.
    const entry=await evaluate("document.querySelector('script[src^=\"js/app.js?v=\"]')?.getAttribute('src')");
    assert.match(entry,/^js\/app\.js\?v=\d+\.\d+\.\d+-r[1-9]\d*(?:-[a-z0-9]+)*$/);
    const cacheName='plantai-test-v'+entry.split('?v=')[1];
    await until(`(async()=>Boolean(navigator.serviceWorker.controller?.state==='activated' && await caches.match(new URL(${JSON.stringify(entry)},location.href).href,{cacheName:${JSON.stringify(cacheName)}})))()`);
    await evaluate("window.__academyBeforeOfflineReload=true");
    await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    try{await call('Page.reload',{ignoreCache:false});}catch(error){if(!navigationTransition(error))throw error;}
    await until("window.__academyBeforeOfflineReload!==true && document.readyState==='complete' && document.documentElement.dataset.plantaiReady==='true' && document.querySelector('#activePlantSelect')?.options.length>0 && document.querySelectorAll('.academy-card').length===6 && history.state?.view==='global-academy' && typeof document.querySelector('[data-global-view=today]')?.onclick==='function' && Boolean(document.querySelector('[data-vta-bottom=today]'))");
    assert.equal(await evaluate("document.querySelector('script[src^=\"js/app.js?v=\"]')?.getAttribute('src')"),entry);
    await evaluate("document.querySelector('[data-vta-bottom=today]').click()");
    await until("history.state?.view==='dashboard' && Boolean(document.querySelector('#dashboard:not(.hidden)'))");
  }finally{await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1}).catch(()=>{});socket.close();await fetch(endpoint+'/json/close/'+target.id).catch(()=>{});}
});
