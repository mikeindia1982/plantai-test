import test from 'node:test';
import assert from 'node:assert/strict';

const endpoint=process.env.VTA_TEST_CDP;
const baseUrl=process.env.VTA_LAYOUT_TEST_URL;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('module focus layout fits desktop, tablet and phone in an isolated browser',{
  skip:!endpoint||!baseUrl,
  timeout:30000
},async()=>{
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(baseUrl).hostname),'Use an isolated local test origin');
  const response=await fetch(`${endpoint}/json/new?about:blank`,{method:'PUT'});
  assert.ok(response.ok,'Chromium debugging endpoint is unavailable');
  const target=await response.json();
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;
  const pending=new Map(),exceptions=[];
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,{resolve,reject});
    socket.send(JSON.stringify({id,method,params}));
    setTimeout(()=>{if(pending.delete(id))reject(new Error(`CDP timeout: ${method}`));},10000).unref();
  });
  socket.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id){
      const request=pending.get(message.id);
      if(request){pending.delete(message.id);message.error?request.reject(new Error(message.error.message)):request.resolve(message.result);}
    }else if(message.method==='Runtime.exceptionThrown'){
      exceptions.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
    }
  };
  const evaluate=async expression=>{
    const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  };
  // Only retry read-only readiness probes during an actual navigation.
  // Never retry business assertions, clicks, writes, or arbitrary CDP errors.
  const navigationTransition=error=>/Inspected target navigated or closed|Execution context was destroyed|Cannot find (?:default execution )?context with (?:specified )?id|Cannot find default execution context/i.test(String(error?.message||error));
  const until=async(expression,label)=>{
    let lastTransition='';
    for(let i=0;i<100;i++){
      try{if(await evaluate(expression))return;}catch(error){
        if(!navigationTransition(error))throw error;
        lastTransition=String(error?.message||error);
      }
      await sleep(100);
    }
    throw new Error(label+' did not complete'+(lastTransition?'; last context transition: '+lastTransition:'')+'; runtime exceptions: '+JSON.stringify(exceptions));
  };
  const appReady=`document.readyState==='complete'&&document.documentElement.dataset.plantaiReady==='true'&&Boolean(history.state?.appNav)&&document.querySelector('#activePlantSelect')?.options.length>0&&Boolean(document.querySelector('[data-primary-view="calculators"]'))`;
  try{
    await call('Page.enable');await call('Runtime.enable');
    await call('Network.enable');await call('Network.setBypassServiceWorker',{bypass:true});
    await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await call('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:baseUrl});
    await until(appReady,'App startup');
    assert.ok(await evaluate(appReady),'App startup did not complete: '+JSON.stringify(exceptions));
    await sleep(250);
    await evaluate(`document.querySelector('[data-primary-view="calculators"]').click()`);
    const catalog=await evaluate(`({ids:Array.from(document.querySelectorAll('.calculator-card'),el=>el.dataset.id),count:document.querySelector('#calculatorCount').textContent})`);
    assert.ok(!catalog.ids.includes('load'));
    assert.ok(catalog.ids.includes('frachtbilanz'),`module missing: ${JSON.stringify(catalog)}`);
    for(const id of ['concentration','precipitation','dose','tank','cost'])assert.ok(!catalog.ids.includes(id),`${id} must be hidden`);
    assert.match(catalog.count,new RegExp('^'+catalog.ids.length+' von '+catalog.ids.length+'$'));
    const opened=await evaluate(`(()=>{const card=document.querySelector('[data-id="frachtbilanz"]');if(!card)return {error:'card disappeared',view:document.querySelector('#calculatorView').className};card.click();return {hasForm:!!document.querySelector('[data-add]'),view:document.querySelector('#calculatorView').className}})()`);
    assert.equal(opened.hasForm,true,JSON.stringify({opened,exceptions}));
    await evaluate(`(()=>{document.querySelector('[data-add]').click();document.querySelectorAll('.fracht-module details').forEach(el=>el.open=true);const field=document.querySelector('[name="parameters.0.inlet"]');field.value='0,1';field.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    for(const [width,height,twoColumns] of [[1920,1080,true],[1366,768,true],[1180,820,true],[1024,768,false],[768,1024,false],[390,844,false]]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<821});
      const m=await evaluate(`(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const main=box('#mainContent'),shell=box('.content-shell'),workspace=box('#workspace'),layout=box('.fracht-layout'),form=box('.fracht-layout form'),result=box('.fracht-results');
        return {width:innerWidth,height:innerHeight,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
          main:main.width,shell:shell.width,workspace:workspace.width,layout:layout.width,form:form.width,result:result.width,
          formX:form.x,resultX:result.x,formY:form.y,resultY:result.y,
          catalog:getComputedStyle(document.querySelector('.catalog-column')).display,viewClass:document.querySelector('#calculatorView').className,
          position:getComputedStyle(document.querySelector('#workspace')).position,overflow:getComputedStyle(document.querySelector('#workspace')).overflow,
          maxHeight:getComputedStyle(document.querySelector('#workspace')).maxHeight,nav:document.querySelectorAll('.fracht-nav a').length,
          unitOverflow:Array.from(document.querySelectorAll('.fracht-module .unit')).filter(el=>el.getClientRects().length&&el.scrollWidth>el.clientWidth).length};
      })()`);
      assert.equal(m.width,width);assert.equal(m.height,height);
      assert.equal(m.scroll,m.client,`${width}: horizontal page overflow`);
      assert.equal(m.catalog,'none',`${width}: ${m.viewClass}`);assert.equal(m.position,'static');assert.equal(m.overflow,'visible');assert.equal(m.maxHeight,'none');
      assert.equal(m.nav,6);assert.equal(m.unitOverflow,0,`${width}: clipped units`);
      assert.ok(Math.abs(m.main-Math.min(m.shell,1800))<1,`${width}: main content not full width`);
      assert.ok(m.workspace>m.main-80,`${width}: workspace too narrow`);
      if(twoColumns){
        assert.ok(m.form>=400&&m.result>=400,`${width}: columns below minimum width`);
        assert.ok(m.resultX>m.formX&&Math.abs(m.resultY-m.formY)<1,`${width}: columns not side by side`);
      }else{
        assert.ok(Math.abs(m.resultX-m.formX)<1&&m.resultY>m.formY,`${width}: expected stacked columns`);
        assert.ok(Math.abs(m.form-m.layout)<1&&Math.abs(m.result-m.layout)<1,`${width}: stacked columns not full width`);
      }
    }
    const navigation=await evaluate(`(()=>{
      const field=document.querySelector('[name="common.flow"]');field.value='1234';field.dispatchEvent(new Event('input',{bubbles:true}));
      const url=location.href;document.querySelector('.fracht-nav a[href="#fracht-soll-ist"]').click();
      return {value:field.value,urlUnchanged:url===location.href,stillOpen:!!document.querySelector('.fracht-module'),active:document.querySelector('.fracht-nav [aria-current="step"]').getAttribute('href')};
    })()`);
    assert.deepEqual(navigation,{value:'1234',urlUnchanged:true,stillOpen:true,active:'#fracht-soll-ist'});
    await evaluate(`document.querySelector('#fracht-vergleich').scrollIntoView({behavior:'instant',block:'start'})`);
    await sleep(100);
    assert.equal(await evaluate(`document.querySelector('.fracht-nav [aria-current="step"]').getAttribute('href')`),'#fracht-vergleich');
    await evaluate(`(()=>{
      const set=(name,value)=>{const el=document.querySelector('[name="'+name+'"]');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))};
      set('current.chemistry','Eisen(II)-chlorid');set('current.metalPercent','10');
      set('alternative.chemistry','Aluminiumsulfat');set('alternative.metalPercent','5');
      set('conditions.ph','6,5');set('conditions.oxidation','sauerstoffarm');set('conditions.separation','schlechte Flocken');
    })()`);
    const recommendation=await evaluate(`document.querySelector('[data-module-results]').innerText`);
    assert.match(recommendation,/Prüfoption: Aluminiumsulfat/);
    assert.match(recommendation,/Fe\(II\).*Oxidation/);
    assert.match(recommendation,/Natriumaluminat.*sauren Bereich/);
    assert.match(recommendation,/Fe\(III\)-Produkt.*Fe\(II\)-Produkt/);
    assert.match(recommendation,/Polyaluminiumchlorid.*Abscheidung ist unzureichend/);
    assert.match(recommendation,/Labor- und Betriebsversuch/);
    assert.match(recommendation,/Für eine umfassendere Bewertung fehlen/);
    assert.doesNotMatch(recommendation,/NaN|Infinity|undefined|\$\{/);
    await evaluate(`(()=>{
      const set=(name,value)=>{const el=document.querySelector('[name="'+name+'"]');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))};
      set('helpers.water','2400');set('helpers.dose','250');set('helpers.stock','1000');set('helpers.tankUse','40');
      set('helpers.costUse','40');set('helpers.price','0,38');set('helpers.days','250');
      set('helpers.balanceMode','concentration');document.querySelector('[name="helpers.balanceMode"]').dispatchEvent(new Event('change',{bubbles:true}));
      set('helpers.flow','1200');set('helpers.load','90');
    })()`);
    const helpers=await evaluate(`({balance:document.querySelector('[data-balance-result]').textContent,tools:document.querySelector('[data-helper-results]').textContent,molar:document.querySelector('[data-molar-results]').textContent})`);
    assert.match(helpers.balance,/75 mg\/l/);
    assert.match(helpers.tools,/25 l\/h/);
    assert.match(helpers.tools,/25 d/);
    assert.match(helpers.tools,/15,20/);
    assert.match(helpers.molar,/Stoffmenge P/);
    assert.match(helpers.molar,/Summenformel: FeCl₂/);
    assert.match(helpers.molar,/126,751 kg\/kmol/);
    assert.match(helpers.molar,/Chlorid/);
    assert.doesNotMatch(JSON.stringify(helpers),/NaN|Infinity|undefined|\$\{/);
    await evaluate(`document.querySelectorAll('.fracht-module details').forEach(el=>el.open=true)`);
    for(const [width,height] of [[1920,1080],[1366,768],[1180,820],[1024,768],[768,1024],[390,844]]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<821});
      assert.equal(await evaluate(`document.documentElement.scrollWidth===document.documentElement.clientWidth`),true,`${width}: recommendation overflow`);
    }
    await evaluate(`document.querySelector('[data-header-save]').click()`);
    assert.match(await evaluate(`document.querySelector('[data-module-message]').textContent`),/gespeichert/);
    await evaluate(`(()=>{const field=document.querySelector('[name="common.flow"]');field.value='4321';field.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-load]').click()})()`);
    assert.equal(await evaluate(`document.querySelector('[name="common.flow"]').value`),'1234');
    assert.equal(await evaluate(`document.querySelector('[name="helpers.water"]').value`),'2400');
    assert.match(await evaluate(`document.querySelector('[data-module-results]').innerText`),/Prüfoption: Aluminiumsulfat/);
    await evaluate(`document.querySelector('[data-module-back]').click()`);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.catalog-column')).display`),'block');
    assert.equal(await evaluate(`document.querySelector('#calculatorView').classList.contains('module-focus')`),false);
    for(const [query,id,visible] of [['Tagesfracht','load',false],['Konzentration','concentration',false],['Erweiterter Fällmittelrechner','precipitation',false],['Dosierstrom','dose',false],['Tankreichweite','tank',false],['Chemikalienkosten','cost',false]]){
      await evaluate(`(()=>{const search=document.querySelector('#searchInput');search.value=${JSON.stringify(query)};search.dispatchEvent(new Event('input',{bubbles:true}))})()`);
      assert.equal(await evaluate(`!!document.querySelector('.calculator-card[data-id="${id}"]')`),visible,query);
      assert.equal(await evaluate(`document.querySelector('#calculatorCount').textContent`),`${await evaluate(`document.querySelectorAll('.calculator-card').length`)} von ${catalog.ids.length}`);
    }
    await evaluate(`navigator.serviceWorker.ready.then(()=>true)`);
    await call('Network.setBypassServiceWorker',{bypass:false});
    await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await evaluate(`window.__moduleTestBeforeReload=true`);
    await call('Page.reload');
    const offlineReady=`window.__moduleTestBeforeReload!==true&&(${appReady})`;
    await until(offlineReady,'Offline startup');
    assert.ok(await evaluate(offlineReady),'Offline startup did not complete');
    await sleep(250);
    await evaluate(`document.querySelector('[data-primary-view="calculators"]').click();document.querySelector('[data-id="frachtbilanz"]').click();document.querySelector('[data-load]').click()`);
    assert.equal(await evaluate(`document.querySelector('[name="common.flow"]').value`),'1234');
    assert.equal(await evaluate(`document.querySelector('[name="helpers.water"]').value`),'2400');
    assert.match(await evaluate(`document.querySelector('[data-helper-results]').textContent`),/25 l\/h/);
    assert.ok(await evaluate(`!!document.querySelector('[name="consumption.flowBasis"]')`),'Offline cache must include flow basis selection');
    const offlineRecommendation=await evaluate(`document.querySelector('[data-module-results]').innerText`);
    assert.match(offlineRecommendation,/Prüfoption: Aluminiumsulfat/);
    assert.match(offlineRecommendation,/Natriumaluminat.*sauren Bereich/);
    assert.match(offlineRecommendation,/Fe\(III\)-Produkt.*Fe\(II\)-Produkt/);
    assert.match(offlineRecommendation,/0,1234 kg\/d/);
    assert.deepEqual(exceptions,[]);
  }finally{
    await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    socket.close();
    await fetch(`${endpoint}/json/close/${target.id}`);
  }
});
