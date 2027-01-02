import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const endpoint=process.env.VTA_TEST_CDP;
const baseUrl=process.env.VTA_TEST_URL||'http://127.0.0.1:5501/';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('plant record editing, navigation guards and offline restart in isolated Chromium',{skip:!endpoint,timeout:180000},async()=>{
  const response=await fetch(`${endpoint}/json/new?about:blank`,{method:'PUT'});
  assert.ok(response.ok,'Chromium debugging endpoint is unavailable');
  const target=await response.json();
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  let sequence=0,accept=false;
  const pending=new Map(),errors=[],dialogs=[],firebaseRequests=[];
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,{resolve,reject});
    socket.send(JSON.stringify({id,method,params}));
    setTimeout(()=>{if(pending.delete(id))reject(new Error(`CDP timeout: ${method}`))},15000).unref();
  });
  socket.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id){
      const request=pending.get(message.id);
      if(request){pending.delete(message.id);message.error?request.reject(new Error(message.error.message)):request.resolve(message.result)}
    }else if(message.method==='Page.javascriptDialogOpening'){
      dialogs.push(message.params.message);
      call('Page.handleJavaScriptDialog',{accept}).catch(error=>errors.push(error.message));
    }else if(message.method==='Runtime.exceptionThrown'){
      errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
    }else if(message.method==='Network.requestWillBeSent'){
      const url=message.params.request.url;
      if((/https:\/\/(?:[^/]+\.)?(?:googleapis\.com|firebaseio\.com|firebaseapp\.com)\//.test(url)&&/firestore|identitytoolkit|firebase/i.test(url))||url.startsWith('https://www.gstatic.com/firebasejs/'))firebaseRequests.push(url);
    }
  };
  const evaluate=async expression=>{
    const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  };
  try{
    await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
    await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});
    await call('Page.navigate',{url:baseUrl});await sleep(6000);
    const originalDashboardData=await evaluate(`({plants:localStorage.getItem('abwasser-plants-v07'),offers:localStorage.getItem('vta-sales-offers-v01'),commercial:localStorage.getItem('abwasser-commercial-intelligence-v01'),filter:localStorage.getItem('abwasser-customer-status-filter-v01')})`);
    assert.ok(originalDashboardData.plants,'App startup did not create local plants: '+JSON.stringify(errors));
    const bootPlants=JSON.parse(originalDashboardData.plants);
    assert.ok(bootPlants.length>0,'Missing demonstration plant after startup');
    assert.deepEqual(bootPlants[0].limits.map(limit=>limit.key),['pOut','nh4Out','svi','sludgeAge','cakeTs','retention','polymer']);
    for(const size of [1,100,500,1000]){
      await evaluate(`(()=>{
        const base=JSON.parse(${JSON.stringify(originalDashboardData.plants)})[0];
        const plants=Array.from({length:${size}},(_,i)=>i?{id:'overview-test-'+i,master:{name:'Testanlage '+String(i).padStart(4,'0'),internalNumber:'ANL-'+i,type:['municipal','industrial','mixed','other'][i%4],capacityPE:String(i*100)},operator:{name:'Betreiber '+i,customerNumber:'KD-'+i},address:{city:'Teststadt',state:i===99?'Bayern':i===98?'BaWue':'Brandenburg'},visits:[]}:base);
        localStorage.setItem('abwasser-plants-v07',JSON.stringify(plants));
        localStorage.setItem('abwasser-customer-status-filter-v01','all');
        localStorage.setItem('abwasser-commercial-intelligence-v01',JSON.stringify({plants:{'overview-test-1':{customer:{status:'existing'}}}}));
      })()`);
      await call('Page.reload',{ignoreCache:false});await sleep(2500);
      await evaluate(`document.querySelector('[data-primary-view="plants"]').click()`);await sleep(700);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]').length`),size,`${size} plants`);
      if(size!==100)continue;
      await evaluate(`(()=>{const input=document.querySelector('#plantListSearch');input.value='Betreiber 1';input.dispatchEvent(new Event('input',{bubbles:true}))})()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),19);
      await evaluate(`(()=>{const select=document.querySelector('[data-commercial-filter] select');select.value='existing';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),1);
      assert.equal(await evaluate(`document.querySelector('[data-plant-row]:not([hidden]) [data-open-plant]').dataset.openPlant`),'overview-test-1');
      await evaluate(`document.querySelector('.plant-filter-reset').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),100);
      await evaluate(`(()=>{const select=document.querySelector('#plantStateFilter');select.value='09';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),1);
      assert.equal(await evaluate(`document.querySelector('[data-plant-row]:not([hidden]) [data-open-plant]').dataset.openPlant`),'overview-test-99');
      assert.equal(await evaluate(`document.querySelector('[data-plant-type-filter="all"] strong').textContent`),'1');
      assert.equal(await evaluate(`localStorage.getItem('plantai-bundesland-filter-v1')`),'09');
      await evaluate(`document.querySelector('[data-global-view="tasks-global"]').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelector('#plantStateFilter').value`),'09');
      await evaluate(`document.querySelector('[data-primary-view="plants"]').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelector('#plantStateFilter').value`),'09');
      await evaluate(`document.querySelector('#plantsMapViewButton').click()`);await sleep(100);
      assert.ok(await evaluate(`document.querySelector('#plantStateFilter').getBoundingClientRect().height>0`));
      await evaluate(`document.querySelector('#plantsListViewButton').click();document.querySelector('.plant-filter-reset').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),100);
      for(const type of ['municipal','industrial','mixed','other']){
        await evaluate(`document.querySelector('[data-plant-type-filter="${type}"]').click()`);
        assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),25,type);
        assert.equal(await evaluate(`document.querySelectorAll('[data-plant-type-filter][aria-pressed="true"]').length`),1);
      }
      await evaluate(`document.querySelector('[data-plant-type-filter="industrial"]').click()`);
      await evaluate(`(()=>{const input=document.querySelector('#plantListSearch');input.value='  BRANDENBURG   KD-1   teststadt ';input.dispatchEvent(new Event('input',{bubbles:true}))})()`);
      await evaluate(`(()=>{const select=document.querySelector('[data-commercial-filter] select');select.value='existing';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),1);
      assert.equal(await evaluate(`document.querySelector('[data-plant-row]:not([hidden]) [data-open-plant]').dataset.openPlant`),'overview-test-1');
      await evaluate(`document.querySelector('[data-plant-sort="capacity"]').click();document.querySelector('[data-plant-sort="capacity"]').click()`);
      await evaluate(`document.querySelector('[data-plant-row]:not([hidden]) [data-open-plant]').click()`);await sleep(150);
      await evaluate(`document.querySelector('[data-primary-view="plants"]').click()`);await sleep(300);
      assert.equal(await evaluate(`document.querySelector('#plantListSearch').value`),'  BRANDENBURG   KD-1   teststadt ');
      assert.equal(await evaluate(`document.querySelector('[data-plant-type-filter][aria-pressed="true"]').dataset.plantTypeFilter`),'industrial');
      assert.equal(await evaluate(`document.querySelector('[data-commercial-filter] select').value`),'existing');
      assert.equal(await evaluate(`document.querySelector('#plantMobileSort').value`),'capacity:desc');
      assert.equal(await evaluate(`document.querySelector('[data-plant-sort="capacity"]').closest('th').getAttribute('aria-sort')`),'descending');
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),1);
      await evaluate(`document.querySelector('.plant-filter-reset').click()`);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),100);
      assert.equal(await evaluate(`document.querySelector('[data-plant-type-filter][aria-pressed="true"]').dataset.plantTypeFilter`),'all');
      assert.equal(await evaluate(`document.querySelector('#plantListSearch').value`),'');
      await evaluate(`(()=>{const select=document.querySelector('#plantMobileSort');select.value='';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      assert.equal(await evaluate(`document.querySelector('[data-plant-sort="capacity"]').closest('th').getAttribute('aria-sort')`),'none');
      await evaluate(`(()=>{const input=document.querySelector('#plantListSearch');input.value='nicht vorhanden xyz';input.dispatchEvent(new Event('input',{bubbles:true}))})()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]:not([hidden])').length`),0);
      assert.match(await evaluate(`document.querySelector('#plantListCount').textContent`),/^0 Anlagen/);
      await evaluate(`document.querySelector('.plant-filter-reset').click()`);
      await evaluate(`document.querySelector('#plantsMapViewButton').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelector('#plantsMapPanel').classList.contains('hidden')`),false);
      assert.equal(await evaluate(`document.querySelector('.plant-list-controls').hidden`),true);
      await evaluate(`document.querySelector('#plantsListViewButton').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelector('.plant-list-controls').hidden`),false);
      await evaluate(`document.querySelector('[data-plant-sort="name"]').click()`);await sleep(100);
      assert.equal(await evaluate(`document.querySelector('[data-plant-sort="name"]').closest('th').getAttribute('aria-sort')`),'ascending');
      assert.equal(await evaluate(`(()=>{const names=Array.from(document.querySelectorAll('[data-plant-row]'),row=>row.dataset.sortName);return names.every((name,i)=>!i||names[i-1].localeCompare(name,'de',{numeric:true,sensitivity:'base'})<=0)})()`),true);
      for(const [width,height] of [[1365,800],[768,1024],[390,844],[320,740]]){
        await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<700});await sleep(100);
        assert.equal(await evaluate(`document.documentElement.scrollWidth>innerWidth`),false,`${width}px overflow`);
      }
      await evaluate(`(()=>{const select=document.querySelector('#plantMobileSort');select.value='capacity:desc';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      assert.equal(await evaluate(`document.querySelector('[data-plant-row]').dataset.sortCapacity`),'9900');
      await evaluate(`document.querySelector('[data-plant-row] summary').click()`);await sleep(100);
      assert.ok(await evaluate(`document.querySelector('[data-plant-row] details').open`));
      assert.ok(await evaluate(`!!document.querySelector('.plant-table')`));
      await evaluate(`document.querySelector('[data-edit-plant="overview-test-1"]').click()`);await sleep(150);
      assert.equal(await evaluate(`document.querySelector('[name="master.name"]').value`),'Testanlage 0001');
      await evaluate(`document.querySelector('#cancelPlant').click();document.querySelector('[data-primary-view="plants"]').click()`);await sleep(300);
      await evaluate(`document.querySelector('[data-delete-plant="overview-test-1"]').click()`);await sleep(150);
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]').length`),100);
      accept=true;await evaluate(`document.querySelector('[data-delete-plant="overview-test-1"]').click()`);await sleep(300);accept=false;
      assert.equal(await evaluate(`document.querySelectorAll('[data-plant-row]').length`),99);
      await evaluate(`document.querySelector('[data-plant-row]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);await sleep(150);
      assert.ok(await evaluate(`!!document.querySelector('.plant-hero')`));
      await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});
    }
    await evaluate(`(()=>{const original=${JSON.stringify(originalDashboardData)};for(const [key,value] of [['abwasser-plants-v07',original.plants],['vta-sales-offers-v01',original.offers],['abwasser-commercial-intelligence-v01',original.commercial],['abwasser-customer-status-filter-v01',original.filter]])value===null?localStorage.removeItem(key):localStorage.setItem(key,value)})()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    const importFixture=(await readFile(new URL('./fixtures/plant-import-synthetic.xlsx',import.meta.url))).toString('base64');
    const selectImportFile=async()=>{
      await evaluate(`document.querySelector('[data-primary-view="plants"]').click();document.querySelector('#importPlantTop').click()`);
      // Do not filter by file extension in the native iOS file picker; the parser validates the file.
      assert.equal(await evaluate(`document.querySelector('#plantImportFile').hasAttribute('accept')`),false);
      await evaluate(`(()=>{const input=document.querySelector('#plantImportFile'),transfer=new DataTransfer();transfer.items.add(new File(['not a spreadsheet'],'test.txt'));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      await sleep(100);
      assert.match(await evaluate(`document.querySelector('#plantImportNotice').textContent`),/xlsx.*csv/);
      assert.equal(await evaluate(`document.querySelector('#plantImportFile').value`),'');
      await evaluate(`(()=>{const input=document.querySelector('#plantImportFile'),transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(atob('${importFixture}'),c=>c.charCodeAt(0))],'synthetisch.xlsx'));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      for(let i=0;i<30;i++){if(await evaluate(`!!document.querySelector('#preparePlantImport')`))break;await sleep(200)}
      assert.ok(await evaluate(`!!document.querySelector('#preparePlantImport')`),'XLSX preview: '+await evaluate(`document.querySelector('#plantImportNotice').textContent`));
      await evaluate(`document.querySelector('#preparePlantImport').click()`);
    };
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await selectImportFile();
    assert.equal(await evaluate(`document.querySelector('#commitPlantImport').disabled`),true);
    assert.equal(await evaluate(`document.documentElement.scrollWidth>innerWidth`),false);
    await evaluate(`document.querySelector('#confirmPlantImport').click();document.querySelector('#commitPlantImport').click()`);
    const imported=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.master.name==='Import Testanlage')`);
    assert.ok(imported,'Import failed');
    assert.equal(imported.importMeta.storage,'compact');assert.equal(imported.address.state,'Bayern');
    assert.equal(imported.importMeta.customerStatus,'existing');assert.equal(imported.visits.length,0);
    // Safari can reject a second full copy even when the imported primary is readable.
    const openImportedUnderQuota=async()=>{
      await evaluate(`document.querySelector('[data-primary-view="plants"]').click()`);await sleep(250);
      assert.equal(await evaluate(`document.querySelector('[data-open-plant="${imported.id}"]').closest('tr').dataset.customerStatus`),'existing');
      const before=await evaluate(`({primary:localStorage.getItem('abwasser-plants-v07'),backup:localStorage.getItem('abwasser-plants-backup-v087')})`);
      const dialogCount=dialogs.length;
      await evaluate(`(()=>{
        window.plantQuotaWrites=[];
        window.originalStorageSetItem=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,value){
          if(this===localStorage&&['abwasser-plants-v07','abwasser-plants-backup-v087'].includes(key)){
            window.plantQuotaWrites.push(key);
            throw new DOMException('Synthetic quota exceeded','QuotaExceededError');
          }
          return window.originalStorageSetItem.call(this,key,value);
        };
      })()`);
      try{
        await evaluate(`document.querySelector('[data-open-plant="${imported.id}"]').click()`);await sleep(250);
        assert.equal(await evaluate(`!!document.querySelector('.plant-page[data-current-page="overview"]')`),true);
        assert.equal(await evaluate(`localStorage.getItem('abwasser-active-plant-v07')`),imported.id);
        assert.deepEqual(await evaluate(`window.plantQuotaWrites`),[]);
        assert.equal(dialogs.length,dialogCount);
        assert.deepEqual(await evaluate(`({primary:localStorage.getItem('abwasser-plants-v07'),backup:localStorage.getItem('abwasser-plants-backup-v087')})`),before);
      }finally{await evaluate(`Storage.prototype.setItem=window.originalStorageSetItem`)}
    };
    await openImportedUnderQuota();
    await call('Page.reload',{ignoreCache:false});await sleep(2500);
    await openImportedUnderQuota();
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='${imported.id}').importMeta.storage`),'compact');
    await selectImportFile();
    assert.equal(await evaluate(`document.querySelector('#commitPlantImport').textContent.trim()`),'0 Anlagen importieren');
    // Another tab can change the stored revision while this form is open.
    await evaluate(`document.querySelector('#leavePlantImport').click();document.querySelector('[data-edit-plant="${imported.id}"]').click()`);
    const changedElsewhere=await evaluate(`(()=>{
      const key='abwasser-plants-v07',records=JSON.parse(localStorage.getItem(key));
      records.find(p=>p.id==='${imported.id}').master.name='Import aus anderem Fenster';
      const next=JSON.stringify(records);localStorage.setItem(key,next);return next;
    })()`);
    const conflictingDialogs=dialogs.length;
    await evaluate(`(()=>{const form=document.querySelector('#plantForm'),field=form.elements.namedItem('master.name');field.value='Lokaler Entwurf';field.dispatchEvent(new Event('input',{bubbles:true}));form.requestSubmit()})()`);
    await sleep(200);
    assert.equal(await evaluate(`localStorage.getItem('abwasser-plants-v07')`),changedElsewhere);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]').value`),'Lokaler Entwurf');
    assert.match(dialogs.slice(conflictingDialogs).join(' '),/anderen Fenster/);
    accept=true;await evaluate(`document.querySelector('#cancelPlant').click()`);await sleep(100);accept=false;
    await evaluate(`localStorage.setItem('abwasser-plants-v07',${JSON.stringify(originalDashboardData.plants)});localStorage.setItem('abwasser-active-plant-v07',${JSON.stringify(bootPlants[0].id)})`);
    await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});
    await call('Page.reload',{ignoreCache:false});await sleep(2500);
    await evaluate(`(()=>{
      const plants=JSON.parse(localStorage.getItem('abwasser-plants-v07'));
      for(const plant of plants){plant.actions=[];plant.visits=[]}
      const second=structuredClone(plants[0]);second.id='dashboard-second-plant';second.master.name='Zweite Testanlage';second.address.state='Bayern';plants[0].address.state='Berlin';plants.push(second);
      localStorage.setItem('abwasser-plants-v07',JSON.stringify(plants));
      localStorage.setItem('vta-sales-offers-v01','[]');
    })()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('[data-global-view="today"]').click()`);await sleep(300);
    assert.ok(await evaluate(`document.querySelector('#dashboard').innerText.includes('Keine offenen Aufgaben vorhanden.')`));
    assert.ok(await evaluate(`document.querySelector('#dashboard').innerText.includes('Keine anstehenden Termine.')`));
    assert.equal(await evaluate(`document.querySelectorAll('#dashboard [data-dashboard-task]').length`),0);
    assert.equal(await evaluate(`document.querySelector('.sidebar-task-count').hidden`),true);
    assert.equal(await evaluate(`!!document.querySelector('#sidebarTaskPreview')`),false);
    await evaluate(`(()=>{
      const plants=JSON.parse(localStorage.getItem('abwasser-plants-v07')),plant=plants[0];
      const day=new Date(),date=offset=>{const d=new Date(day);d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
      plant.actions=[
        {id:'dash-normal',title:'Dashboard normal',priority:'normal',status:'open',dueDate:date(1)},
        {id:'dash-overdue',title:'Dashboard überfällig',priority:'normal',status:'open',dueDate:date(-1)},
        {id:'dash-high',title:'Dashboard dringend',priority:'high',status:'open',dueDate:date(2)},
        ...Array.from({length:25},(_,i)=>({id:'extra-'+i,title:'Zusätzliche Aufgabe '+i,priority:'normal',status:'open',dueDate:date(3+i)}))
      ];
      plant.visits=[
        {id:'dash-later',title:'Späterer Termin',start:date(2)+'T10:00',appointmentType:'visit',status:'planned'},
        {id:'dash-visit',title:'Dashboard Termin',start:date(0)+'T10:00',appointmentType:'visit',status:'planned'},
        {id:'dash-done',title:'Erledigter Termin',start:date(0)+'T08:00',appointmentType:'visit',status:'done'}
      ];
      localStorage.setItem('abwasser-plants-v07',JSON.stringify(plants));
      localStorage.setItem('vta-sales-offers-v01',JSON.stringify([
        {id:'offer-open',plantId:plant.id,status:'open',productName:'Testangebot',packageType:'ibc',packageLabel:'IBC',packageCount:2,packageSizeKg:1000,pricePerKg:3,updatedAt:day.toISOString()},
        {id:'offer-delivered',plantId:plant.id,status:'delivered',productId:'dash-product',productName:'Testlieferung',packageType:'ibc',packageLabel:'IBC',packageCount:1,packageSizeKg:1000,actualDeliveredKg:750,orderedAt:date(0),deliveredAt:date(0),updatedAt:day.toISOString(),confirmedOrder:{id:'order:offer-delivered',date:date(0),kg:1000,tankerCount:0,pricePerKg:3,reference:'DASH-ORDER-1',productId:'dash-product',productName:'Testlieferung',employeeId:'employee:dash',employeeName:'Testmitarbeiter',confirmedAt:day.toISOString()}},
        {id:'offer-legacy',plantId:plant.id,status:'delivered',productName:'Alte Lieferung ohne Bestellsnapshot',packageType:'ibc',packageCount:1,packageSizeKg:1000,actualDeliveredKg:333,orderedAt:date(0),deliveredAt:date(0),updatedAt:day.toISOString()}
      ]));
    })()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('[data-global-view="today"]').click()`);await sleep(500);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('#dashboard [data-dashboard-task]'),el=>el.dataset.dashboardTask).slice(0,3)`),['dash-overdue','dash-high','dash-normal']);
    assert.equal(await evaluate(`document.querySelectorAll('#dashboard [data-dashboard-task]').length`),5);
    assert.equal(await evaluate(`document.querySelector('.sidebar-task-count').textContent`),'28');
    assert.equal(await evaluate(`document.querySelector('#dashboard .today-kpi-card strong').textContent`),'28');
    assert.ok(await evaluate(`document.querySelector('#dashboard .r30-workday [data-dashboard-action="global:tasks-global"]').textContent.includes('(28)')`));
    await evaluate(`document.querySelector('#dashboard .r30-workday [data-dashboard-action="global:tasks-global"]').click()`);await sleep(250);
    assert.ok(await evaluate(`!!document.querySelector('.global-task-card')`));
    await evaluate(`document.querySelector('[data-global-view="today"]').click()`);await sleep(250);
    assert.equal(await evaluate(`document.querySelectorAll('.today-kpi-card')[1].querySelector('strong').textContent`),'1');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('#dashboard [data-dashboard-open-page="visits"] strong'),el=>el.textContent)`),['Dashboard Termin','Späterer Termin']);
    for(const title of ['Dashboard normal','Dashboard überfällig','Dashboard dringend'])assert.equal(await evaluate(`document.querySelector('#dashboard').innerText.split(${JSON.stringify(title)}).length-1`),1,title);
    assert.equal(await evaluate(`document.querySelector('#dashboardOpenOffers').textContent`),'1');
    // R72 measures confirmed order intake, not actual delivery quantity.
    assert.equal(await evaluate(`document.querySelector('#dashboardSalesVolume [data-confirmed-order-volume] strong').textContent`),'1 t');
    assert.ok(await evaluate(`document.querySelector('#dashboardSalesVolume').innerText.includes('1 ältere Positionen ohne bestätigte Bestellmenge')`));
    assert.ok(await evaluate(`document.querySelector('#dashboardSalesOffers').innerText.includes('2 t')`));
    await evaluate(`(()=>{const select=document.querySelector('#dashboardStateFilter');select.value='09';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);await sleep(250);
    assert.equal(await evaluate(`document.querySelectorAll('#dashboard [data-dashboard-task]').length`),0);
    assert.equal(await evaluate(`document.querySelector('#dashboardOpenOffers').textContent`),'0');
    assert.equal(await evaluate(`document.querySelector('#dashboardSalesVolume [data-confirmed-order-volume] strong').textContent`),'0 t');
    await evaluate(`document.querySelector('[data-global-view="appointments"]').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('#plantStateFilter').value`),'09');
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('#calendarPlantSelect option')).filter(o=>o.value).map(o=>o.value).join(',')`),'dashboard-second-plant');
    await evaluate(`document.querySelector('[data-global-view="today"]').click()`);await sleep(100);
    await evaluate(`(()=>{const select=document.querySelector('#dashboardStateFilter');select.value='all';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);await sleep(250);
    assert.equal(await evaluate(`document.querySelectorAll('#dashboard [data-dashboard-task]').length`),5);
    assert.equal(await evaluate(`document.querySelector('#dashboardOpenOffers').textContent`),'1');

    await evaluate(`document.querySelector('[data-sales-period="year"]').click()`);await sleep(200);
    assert.equal(await evaluate(`document.querySelector('[data-sales-period="year"]').getAttribute('aria-pressed')`),'true');
    assert.equal(await evaluate(`document.querySelector('#dashboardSalesVolume [data-confirmed-order-volume] strong').textContent`),'1 t');
    await evaluate(`document.querySelector('[data-dashboard-task="dash-overdue"]').click()`);await sleep(200);
    assert.equal(await evaluate(`document.activeElement.closest('[data-action-id]')?.dataset.actionId`),'dash-overdue');
    await evaluate(`document.querySelector('[data-global-view="tasks-global"]').click()`);await sleep(200);
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('.global-task-card')).every(card=>Array.from(card.querySelectorAll('button')).filter(button=>button.textContent.trim()==='Anlage öffnen').length<=1)`));
    await evaluate(`document.querySelector('[data-task-filter="overdue"]').click()`);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.global-task-card'),card=>card.dataset.actionId)`),['dash-overdue']);
    await evaluate(`document.querySelector('[data-task-filter="open"]').click();const search=document.querySelector('#globalTaskSearch');search.value='Dashboard dringend';search.dispatchEvent(new Event('input',{bubbles:true}))`);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.global-task-card'),card=>card.dataset.actionId)`),['dash-high']);
    await evaluate(`document.querySelector('#newGlobalTask').click();const form=document.querySelector('#globalTaskEditor');form.elements.plantId.value='dashboard-second-plant';form.elements.plantId.dispatchEvent(new Event('change'));form.elements.title.value='Neue globale Testaufgabe';form.requestSubmit()`);
    assert.ok(await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(plant=>plant.id==='dashboard-second-plant').actions.some(action=>action.title==='Neue globale Testaufgabe')`));
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('.global-task-card')).some(card=>card.textContent.includes('Neue globale Testaufgabe'))`));
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await sleep(100);
    assert.ok(await evaluate(`document.querySelector('.task-workspace').scrollWidth<=document.querySelector('.task-workspace').clientWidth+1`),'Task workspace overflows on mobile');
    await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});

    await evaluate(`(()=>{const select=document.querySelector('#activePlantSelect');select.value='dashboard-second-plant';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('.plant-hero h1')?.textContent`),'Zweite Testanlage');
    await evaluate(`(()=>{
      const original=${JSON.stringify(originalDashboardData)};
      for(const [key,value] of [['abwasser-plants-v07',original.plants],['vta-sales-offers-v01',original.offers]])value===null?localStorage.removeItem(key):localStorage.setItem(key,value);
    })()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('#sidebarToggle').click()`);
    assert.equal(await evaluate(`document.querySelector('#sidebarToggle').getAttribute('aria-expanded')`),'false');
    assert.equal(await evaluate(`document.querySelector('#sidebar').inert`),false);
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('#sidebar .global-nav-item')).every(button=>button.title===button.querySelector('strong').textContent.trim())`),true);
    assert.ok(await evaluate(`document.querySelector('.topbar #activePlantSelect')`));
    await evaluate(`document.querySelector('[data-global-view="products"]').focus()`);
    assert.equal(await evaluate(`document.activeElement.title`),'Produkte');
    await evaluate(`document.activeElement.click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('[data-global-view="products"]').classList.contains('active')`),true);
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    assert.equal(await evaluate(`document.querySelector('.topbar #activePlantSelect').getBoundingClientRect().width>0`),true);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[data-vta-bottom] strong'),el=>el.textContent)`),['Start','Anlagen','Termine','Aufgaben','Mehr']);
    assert.ok(await evaluate(`document.querySelector('#breadcrumbHome').getBoundingClientRect().width>=44`));
    assert.equal(await evaluate(`document.querySelector('[data-vta-bottom="more"]').getAttribute('aria-current')`),'page');
    await evaluate(`document.querySelector('#breadcrumbHome').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('#dashboard').classList.contains('hidden')`),false);
    await evaluate(`document.querySelector('[data-primary-view="plants"]').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('[data-vta-bottom="plants"]').getAttribute('aria-current')`),'page');
    await evaluate(`document.querySelector('[data-vta-bottom="visit"]').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('#applicationView h1')?.textContent`),'Termine');
    await evaluate(`document.querySelector('[data-vta-bottom="more"]').click()`);await sleep(150);
    assert.ok(await evaluate(`!!document.querySelector('[data-vta-more="visit-active"]')`));
    await evaluate(`document.querySelector('.vta-more-close').click()`);
    assert.equal(await evaluate(`document.querySelector('#sidebar').inert`),false);
    await call('Emulation.setDeviceMetricsOverride',{width:1365,height:800,deviceScaleFactor:1,mobile:false});
    await evaluate(`document.querySelector('#sidebarToggle').click()`);
    assert.equal(await evaluate(`document.querySelector('#sidebarToggle').getAttribute('aria-expanded')`),'true');
    await evaluate(`(()=>{
      const plants=JSON.parse(localStorage.getItem('abwasser-plants-v07'));
      const plant=plants[0];
      plant.contacts=[{name:'Erster Kontakt',extra:'Kontaktbestand'}];
      plant.sludgeDewatering.extra=true;
      plant.dosingSystems=[{id:'test-dose',name:'Bestand Dosierung',extra:'Dosierbestand'}];
      plant.tankSystems=[{id:'test-tank',name:'Bestand Tank',extra:'Tankbestand'}];
      localStorage.setItem('abwasser-plants-v07',JSON.stringify(plants));
    })()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('[data-primary-view="plants"]').click();document.querySelector('[data-open-plant]').click();document.querySelector('[data-plant-page="record"]').click()`);
    await sleep(300);
    assert.equal(await evaluate(`document.querySelectorAll('.record-disclosure').length`),10);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.plant-nav-primary [data-plant-page]'),el=>el.dataset.plantPage)`),['overview','chemicals','technology','sales','visits']);
    const recordPages=['overview','chemicals','technology','sales','visits','record','tasks','process-engineering'];
    for(const [width,height] of [[390,844],[768,1024],[1365,800]]){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<700});
      for(const page of recordPages){
        if(width<=1100){
          assert.equal(await evaluate(`document.querySelector('#plantPageToggle').getAttribute('aria-expanded')`),'false');
          assert.equal(await evaluate(`document.querySelector('#plantPageMenu').getClientRects().length`),0);
          const contentTop=await evaluate(`document.querySelector('.plant-page').offsetTop`);
          await evaluate(`document.querySelector('#plantPageToggle').click()`);
          assert.ok(await evaluate(`document.querySelector('#plantPageDialog').matches(':modal')&&document.querySelector('#plantPageMenu').getClientRects().length>0`));
          assert.equal(await evaluate(`document.querySelector('.plant-page').offsetTop`),contentTop,'navigation must not shift content');
          assert.equal(await evaluate(`document.querySelectorAll('#plantPageDialog [data-plant-page]').length`),8);
          await evaluate(`document.querySelector('#closePlantPageDialog').click()`);await sleep(60);
          assert.equal(await evaluate(`document.querySelector('#plantPageDialog').open`),false);
          assert.equal(await evaluate(`document.activeElement.id`),'plantPageToggle');
          await evaluate(`document.querySelector('#plantPageToggle').click()`);
        }
        await evaluate(`document.querySelector('[data-plant-page="${page}"]').click()`);await sleep(100);
        assert.equal(await evaluate(`document.querySelector('.plant-page').dataset.currentPage`),page);
        assert.equal(await evaluate(`document.querySelector('[data-plant-page][aria-current="page"]').dataset.plantPage`),page);
        assert.equal(await evaluate(`document.querySelector('#breadcrumbCurrent').textContent`),'Anlagen');
        assert.equal(await evaluate(`document.querySelector('.plant-shell-header').classList.contains('compact-plant-header')`),page!=='overview');
        assert.equal(await evaluate(`document.querySelector('#plantPageDialog').open`),false);
        if(page==='sales'){
          await sleep(250);
          assert.equal(await evaluate(`document.querySelector('.sales-pipeline-detail').open`),false);
          assert.ok(await evaluate(`document.querySelector('.sales-offers-section')&&!document.querySelector('.sales-offers-section').closest('details')`));
        }
        assert.equal(await evaluate(`document.querySelectorAll('#startVisit').length`),1);
        assert.equal(await evaluate(`document.querySelectorAll('#startVisitMain,#startVisitCockpit').length`),0);
        assert.equal(await evaluate(`document.documentElement.scrollWidth>innerWidth`),false,`${width}px ${page} overflow`);
        assert.ok(await evaluate(`Array.from(document.querySelectorAll('.plant-quick-actions>*')).every(el=>el.getBoundingClientRect().height>=44)`));
        if(page==='overview'){
          assert.equal(await evaluate(`document.querySelector('#plantLocationImagery').open`),false);
          assert.equal(await evaluate(`document.querySelectorAll('[data-plant-imagery-card]').length`),0);
          assert.ok(await evaluate(`!!document.querySelector('.plant-contact-summary')`));
        }
        if(page==='visits'){await sleep(250);assert.ok(await evaluate(`!!document.querySelector('[data-plant-visit-list] .visits-ui-tabs')`));}
        if(page==='tasks')assert.equal(await evaluate(`document.querySelector('#quickActionForm').closest('details').open`),false);
      }
    }
    await evaluate(`document.querySelector('[data-plant-page="record"]').click()`);

    await evaluate(`document.querySelector('[data-primary-view="plants"]').click();document.querySelector('#createPlantTop').click()`);await sleep(100);
    assert.ok(await evaluate(`document.querySelector('[name="master.name"]').required&&!document.querySelector('[name="master.name"]').closest('details')`));
    assert.ok(await evaluate(`document.querySelector('#capturePlantLocation').getBoundingClientRect().width>0`));
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('.plant-create-optional')).length>=7&&Array.from(document.querySelectorAll('.plant-create-optional')).every(el=>!el.open)`));
    await evaluate(`document.querySelector('#cancelPlant').click();document.querySelector('[data-open-plant]').click()`);await sleep(100);
    assert.equal(await evaluate(`document.querySelector('.plant-page').dataset.currentPage`),'overview');
    await evaluate(`document.querySelector('[data-plant-page="chemicals"]').click()`);await sleep(100);
    assert.ok(await evaluate(`!!document.querySelector('#editDosing')&&!!document.querySelector('#editTanks')&&!document.querySelector('#editDewatering')`));
    await evaluate(`document.querySelector('[data-plant-page="overview"]').click()`);await sleep(100);
    assert.ok(await evaluate(`!!document.querySelector('.plant-quick-location')&&!!document.querySelector('[data-jump-page="visits"]')&&!!document.querySelector('[data-jump-page="tasks"]')`));
    assert.ok(await evaluate(`document.querySelector('#openNavigation').closest('details')===null`));
    await evaluate(`document.querySelector('[data-plant-page="record"]').click()`);
    assert.equal(await evaluate(`document.querySelectorAll('.plant-record input,.plant-record select,.plant-record textarea').length`),0);
    for(const [section,field,value] of [
      ['master','master.name','Test Anlage'],
      ['address','address.street','Teststraße 42'],
      ['access','access.parking','Test Parkplatz'],
      ['operator','operator.name','Test Betreiber'],
      ['parameters','parameters.flow','123']
    ]){
      const before=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07'))[0]`);
      await evaluate(`document.querySelector('[data-edit-record="${section}"]').click()`);
      assert.equal(await evaluate(`document.querySelectorAll('#plantForm > .form-section:not([hidden])').length`),1);
      await evaluate(`(()=>{const el=document.querySelector('[name="${field}"]');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#plantForm').requestSubmit()})()`);
      await sleep(150);
      const after=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07'))[0]`);
      assert.equal(after[section][field.split('.')[1]],value);
      for(const key of ['master','address','access','operator','contacts','sludgeDewatering','dosingSystems','tankSystems','parameters','operatorLookup']){
        if(key===section)continue;
        if(section==='master'&&['dosingSystems','tankSystems'].includes(key)){
          // The fixture uses sparse legacy objects. Defaults are persisted on the
          // first explicit edit, not on read-only navigation. Preserve every original field.
          assert.equal(after[key].length,before[key].length);
          before[key].forEach((entry,index)=>{
            for(const [field,value] of Object.entries(entry))assert.deepEqual(after[key][index][field],value,`${section} must preserve ${key}.${field}`);
          });
        }else assert.deepEqual(after[key],before[key],`${section} must not modify ${key}`);
      }
    }
    await evaluate(`document.querySelector('[data-edit-record="contacts"]').click();document.querySelector('#addContact').click()`);
    await evaluate(`document.querySelector('[name="contact.1.name"]').value='Zweiter Kontakt';document.querySelector('#plantForm').requestSubmit()`);
    await sleep(150);
    assert.ok(await evaluate(`document.querySelector('.plant-record').textContent.includes('Zweiter Kontakt')`));
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07'))[0].contacts[0].extra`),'Kontaktbestand');
    for(const [section,form,change] of [
      ['sludgeDewatering','#dewateringForm',`const el=document.querySelector('[name="manufacturer"]');el.value='Entwurf';el.dispatchEvent(new Event('input',{bubbles:true}))`],
      ['dosingSystems','#dosingForm',`document.querySelector('#addStandaloneDosing').click()`],
      ['tankSystems','#tankForm',`document.querySelector('#addTank').click()`]
    ]){
      await evaluate(`document.querySelector('[data-edit-record="${section}"]').click()`);
      await evaluate(`(()=>{${change}})()`);
      await evaluate(`document.querySelector('[data-global-view="documents"]').click()`);await sleep(100);
      assert.equal(await evaluate(`!!document.querySelector('${form}')`),true);
      await evaluate(`document.querySelector('#cancelTechnical').click()`);await sleep(100);
      assert.equal(await evaluate(`!!document.querySelector('${form}')`),true);
      accept=true;await evaluate(`document.querySelector('#cancelTechnical').click()`);await sleep(100);accept=false;
      assert.equal(await evaluate(`!!document.querySelector('.plant-record')`),true);
      const before=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07'))[0]`);
      await evaluate(`document.querySelector('[data-edit-record="${section}"]').click()`);
      await evaluate(`(()=>{${change};document.querySelector('${form}').requestSubmit()})()`);await sleep(100);
      const after=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07'))[0]`);
      if(section==='sludgeDewatering')assert.equal(after.sludgeDewatering.manufacturer,'Entwurf');
      else assert.equal(after[section].length,before[section].length+1);
      assert.deepEqual(section==='sludgeDewatering'?after[section].extra:after[section][0].extra,section==='sludgeDewatering'?true:section==='dosingSystems'?'Dosierbestand':'Tankbestand');
      for(const key of ['master','address','access','operator','contacts','sludgeDewatering','dosingSystems','tankSystems','parameters','operatorLookup']){
        if(key!==section)assert.deepEqual(after[key],before[key],`${section} must not modify ${key}`);
      }
    }
    await evaluate(`document.querySelector('[data-edit-record="master"]').click();const field=document.querySelector('[name="master.name"]');field.value='Nicht gespeichert';field.dispatchEvent(new Event('input',{bubbles:true}))`);
    const dialogsBefore=dialogs.length;
    await evaluate(`document.querySelector('#profileButton').click()`);await sleep(100);
    assert.equal(await evaluate(`!!document.querySelector('#workspaceSwitcher[open]')`),false);
    assert.ok(dialogs.length>dialogsBefore);
    await evaluate(`(()=>{const select=document.querySelector('#activePlantSelect');select.add(new Option('Andere Anlage','other'));select.value='other';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);await sleep(100);
    assert.notEqual(await evaluate(`document.querySelector('#activePlantSelect').value`),'other');
    await evaluate(`document.querySelector('#breadcrumbHome').click()`);await sleep(100);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]')?.value`),'Nicht gespeichert');
    const dialogsAfterProtectedActions=dialogs.length;
    await evaluate(`document.querySelector('#sidebarToggle').click()`);
    assert.equal(dialogs.length,dialogsAfterProtectedActions);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]').value`),'Nicht gespeichert');
    await evaluate(`document.querySelector('[data-global-view="documents"]').click()`);await sleep(100);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]')?.value`),'Nicht gespeichert');
    await evaluate(`document.querySelector('#sidebarToggle').click()`);
    const dialogsAfterNavigation=dialogs.length;
    await evaluate(`document.querySelector('[data-vta-bottom="more"]').click()`);
    assert.equal(dialogs.length,dialogsAfterNavigation);
    await evaluate(`document.querySelector('#cancelPlant').click()`);await sleep(100);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]')?.value`),'Nicht gespeichert');
    await evaluate(`history.back()`);await sleep(200);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]')?.value`),'Nicht gespeichert');
    await evaluate(`document.querySelector('#searchInput').value='Test';document.querySelector('#searchInput').dispatchEvent(new Event('input',{bubbles:true}))`);
    assert.equal(await evaluate(`document.querySelector('[name="master.name"]')?.value`),'Nicht gespeichert');
    accept=true;await evaluate(`document.querySelector('#cancelPlant').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('.plant-hero h1').textContent`),'Test Anlage');
    assert.ok(dialogs.length>=8);
    await evaluate(`document.querySelector('[data-global-view="products"]').click();document.querySelector('[data-open-product]').focus()`);
    assert.equal(await evaluate(`document.activeElement.getAttribute('role')`),'button');
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    await sleep(150);
    assert.notEqual(await evaluate(`document.querySelector('#applicationView h1')?.textContent`),'Produktwissen');
    await evaluate(`navigator.serviceWorker.ready`);
    await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await call('Page.reload',{ignoreCache:false});await sleep(4000);
    assert.ok(await evaluate(`document.querySelector('#mainContent').innerText.length>0`));
    const workerSource=await readFile(new URL('../service-worker.js',import.meta.url),'utf8');
    const prefix=workerSource.match(/^const CACHE_PREFIX='([^']+)';$/m);
    const version=workerSource.match(/^const CACHE=`\$\{CACHE_PREFIX\}([^`]+)`;$/m);
    assert.ok(prefix&&version,'Service worker cache version contract not found');
    const expectedCache=prefix[1]+version[1];
    const cacheState=await evaluate(`(async()=>{const keys=await caches.keys();const name=${JSON.stringify(expectedCache)};if(!keys.includes(name))return {keys,hasIndex:false};const cache=await caches.open(name);return {keys,hasIndex:!!(await cache.match(new URL('./index.html',location.href)))}})()`);
    assert.ok(cacheState.keys.includes(expectedCache),`Expected current cache ${expectedCache}; found ${cacheState.keys.join(', ')}`);
    assert.ok(cacheState.hasIndex,'Current cache must contain the application shell');
    await evaluate(`document.querySelector('[data-global-view="today"]').click()`);await sleep(200);
    assert.equal(await evaluate(`document.querySelector('#dashboard h1')?.textContent`),'Mein Arbeitstag');
    assert.equal(await evaluate(`document.querySelectorAll('#dashboard .today-kpi-card').length`),3);
    assert.equal(await evaluate(`document.querySelectorAll('#dashboard [data-home-quick="visit"]').length`),1);
    assert.ok(await evaluate(`(()=>{const e=document.querySelector('#dashboard .r30-hero-next small');return !e||/[0-9]{2}[.][0-9]{2}[.][0-9]{4}/.test(e.textContent)})()`),'Next appointment must show calendar date');
    assert.equal(await evaluate(`document.querySelector('#dashboard').classList.contains('hidden')`),false);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('#dashboard .r30-action'),b=>b.dataset.homeQuick)`),['request','order','appointment','contacts']);
    assert.ok(await evaluate(`!!document.querySelector('#dashboardSalesVolume [data-sales-period]')`));
    await evaluate(`document.querySelector('[data-primary-view="plants"]').click();document.querySelector('[data-open-plant]').click();document.querySelector('[data-plant-page="record"]').click()`);
    assert.equal(await evaluate(`document.querySelectorAll('.record-disclosure').length`),10);
    // R22: preserve visit draft across navigation and a full offline reload.
    await evaluate(`document.querySelector('#startVisit').click()`);await sleep(250);
    const visitId=await evaluate(`document.querySelector('.visit-workspace').dataset.visitId`);
    const plantId=await evaluate(`localStorage.getItem('abwasser-active-plant-v07')`);
    assert.ok(visitId&&plantId);
    await evaluate(`(()=>{const reason=document.querySelector('[data-guide-reason="problem"]');if(reason)reason.click()})()`);await sleep(250);
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('.visit-workspace h2')).some(el=>el.textContent==='Anlagenrundgang')`));
    await evaluate(`(()=>{for(const [name,value] of [['vw.status','attention'],['vw.since','Seit drei Tagen'],['vw.measures','Dosierung geprüft'],['vr.initialSituation','R22 Testnotiz']]){const field=document.querySelector('[name="'+name+'"]');field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}))}const symptom=document.querySelector('[name="vw.symptom.floating-sludge"]');symptom.checked=true;symptom.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    const saved=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).visits.find(v=>v.id===${JSON.stringify(visitId)})`);
    assert.equal(saved.walkthrough.since,'Seit drei Tagen');
    assert.deepEqual(saved.walkthrough.symptoms,['floating-sludge']);
    assert.equal(saved.initialSituation,'R22 Testnotiz');
    // R23: same visit-linked offline protocol, actual values only.
    await evaluate(`(()=>{for(const [name,value] of [['vt.lab.status','performed'],['vt.lab.samples.a.product','Testprodukt'],['vt.lab.samples.a.dose','4'],['vt.lab.samples.a.floc','good'],['vt.lab.best','a'],['vt.lab.pType','Pges'],['vt.lab.pMethod','Gleiche Küvette / Aufbereitung'],['vt.lab.pBlank','2'],['vt.lab.pBest','1'],['vt.lab.pComparable','yes'],['vt.shipment.status','sampled'],['vt.shipment.sampleId','R23-01'],['vt.trial.status','planned'],['vt.trial.sludgeAge','12,5'],['vt.trial.dailyKg','10']]){const field=document.querySelector('[name="'+name+'"]');field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}))}})()`);
    const trials=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).visits.find(v=>v.id===${JSON.stringify(visitId)}).trials`);
    assert.equal(trials.lab.samples.a.dose,'4');
    assert.equal(trials.lab.biologyMl,'200');
    assert.equal(trials.lab.effluentMl,'200');
    assert.equal(trials.shipment.sampleId,'R23-01');
    assert.ok(await evaluate(`document.querySelector('#trialPlanResult').textContent.includes('38 Tage')&&document.querySelector('#trialPlanResult').textContent.includes('380 kg')`));
    await evaluate(`document.querySelector('[data-visit-report-open]').click()`);await sleep(150);
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('#visitReportDialog [data-report-section-text]')).some(el=>el.value.includes('Schwimmschlamm')&&el.value.includes('Seit drei Tagen'))`));
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('#visitReportDialog [data-report-section-text]')).some(el=>el.value.includes('Testprodukt')&&el.value.includes('4 Tropfen')&&el.value.includes('400 mL'))`));
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('#visitReportDialog [data-report-section-text]')).some(el=>el.value.includes('38 Tage')&&el.value.includes('380 kg'))`));
    await evaluate(`document.querySelector('[data-report-close]').click();document.querySelector('#breadcrumbHome').click()`);await sleep(150);
    await call('Page.reload',{ignoreCache:false});await sleep(4000);
    await evaluate(`document.querySelector('[data-primary-view="plants"]').click();Array.from(document.querySelectorAll('[data-open-plant]')).find(el=>el.dataset.openPlant===${JSON.stringify(plantId)}).click();document.querySelector('#startVisit').click()`);await sleep(250);
    assert.equal(await evaluate(`document.querySelector('.visit-workspace').dataset.visitId`),visitId);
    assert.equal(await evaluate(`document.querySelector('[name="vr.initialSituation"]').value`),'R22 Testnotiz');
    assert.equal(await evaluate(`document.querySelector('[name="vw.since"]').value`),'Seit drei Tagen');
    assert.equal(await evaluate(`document.querySelector('[name="vt.lab.samples.a.product"]').value`),'Testprodukt');
    assert.equal(await evaluate(`document.querySelector('[name="vt.shipment.sampleId"]').value`),'R23-01');
    // R24: quick/detail modes share product data and saved module state while offline.
    await evaluate(`document.querySelector('#leaveVisit').click();document.querySelector('[data-plant-page="chemicals"]').click();document.querySelector('[data-process-calculator="frachtbilanz"]').click()`);await sleep(250);
    assert.ok(await evaluate(`!!document.querySelector('[data-molar-comparison]')`));
    await evaluate(`(()=>{const root=document.querySelector('[data-molar-comparison]');for(const [name,value] of [['current.ws','2,2'],['alternative.ws','3'],['consumption','100'],['unit','t/a'],['current.price','0,3'],['alternative.price','0,35']]){const field=root.querySelector('[name="'+name+'"]');field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}))}})()`);
    assert.ok(await evaluate(`document.querySelector('[data-molar-result]').textContent.includes('26,67 %')&&document.querySelector('[data-molar-result]').textContent.includes('73,33 t/a')`));
    assert.equal(await evaluate(`document.querySelector('[data-molar-argument]').value`),'');
    await evaluate(`(()=>{const field=document.querySelector('[data-molar-comparison] [name="massArgument"]');field.checked=true;field.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    assert.ok(await evaluate(`document.querySelector('[data-molar-argument]').value.includes('Bis zu 26 %')`));
    await evaluate(`(()=>{const root=document.querySelector('[data-molar-comparison]');for(const [name,value] of [['mode','detail'],['phosphorus.inletMode','concentration'],['phosphorus.inletFlow','1000'],['phosphorus.inletConcentration','8'],['phosphorus.outletFlow','900'],['phosphorus.actual','1,4'],['phosphorus.limit','2'],['phosphorus.target','1'],['phosphorus.nonchemical','3,1'],['phosphorus.beta','1']]){const field=root.querySelector('[name="'+name+'"]');field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}))}})()`);
    assert.ok(await evaluate(`document.querySelector('[data-molar-result]').textContent.includes('4 kg P/d')&&document.querySelector('[data-molar-result]').textContent.includes('58,7 kg/d')`));
    await evaluate(`document.querySelector('[data-header-save]').click()`);
    const storedMolar=await evaluate(`JSON.parse(localStorage.getItem('vta-frachtbilanz-v1:production:'+encodeURIComponent(${JSON.stringify(plantId)})))?.inputs?.molarComparison`);
    assert.equal(storedMolar.current.ws,'2,2');
    assert.equal(storedMolar.phosphorus.nonchemical,'3,1');
    await evaluate(`document.querySelector('[data-reset]').click();document.querySelector('[data-load]').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('[data-molar-comparison] [name="current.ws"]').value`),'2,2');
    assert.equal(await evaluate(`document.querySelector('[data-molar-comparison] [name="mode"]').value`),'detail');
    // R25: drafts are plant-linked, not transmitted, and reopen without losing positions.
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-primary-view="plants"]').click();Array.from(document.querySelectorAll('[data-open-plant]')).find(el=>el.dataset.openPlant===${JSON.stringify(plantId)}).click();document.querySelector('[data-plant-page="sales"]').click();document.querySelector('#openRequestModal').click()`);await sleep(250);
    assert.ok(await evaluate(`!document.querySelector('#requestModal').hidden`));
    assert.equal(await evaluate(`document.querySelector('[name="requestType"]').value`),'offer');
    assert.equal(await evaluate(`document.querySelector('[name="requestMassArgument"]').checked`),false);
    // R72b: selection is explicit; search retains focus and the wizard never submits before review.
    assert.equal(await evaluate(`document.querySelector('[name="requestProductId"]').value`),'');
    assert.equal(await evaluate(`document.querySelector('[data-request-panel="1"]').hidden`),false);
    assert.equal(await evaluate(`document.querySelector('#productRequestForm button[type=submit]').hidden`),true);
    await evaluate(`document.querySelector('[data-request-next]').click()`);
    assert.match(await evaluate(`document.querySelector('[data-request-step-message]').textContent`),/Position/);
    await evaluate(`(()=>{const search=document.querySelector('[name=requestSearch]');search.focus();search.value='V';search.setSelectionRange(1,1);search.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    assert.equal(await evaluate(`document.activeElement.name`),'requestSearch');
    assert.equal(await evaluate(`document.activeElement.selectionStart`),1);
    await evaluate(`(()=>{const search=document.querySelector('[name=requestSearch]');search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));const type=document.querySelector('[name=requestProductTypeFilter]');type.value='chemical';type.dispatchEvent(new Event('change',{bubbles:true}));const p=document.querySelector('[name=requestProductId]');p.selectedIndex=1;p.dispatchEvent(new Event('change',{bubbles:true}));const packageField=document.querySelector('[name=requestPackageSize]');packageField.selectedIndex=1;packageField.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#addRequestPosition').click();document.querySelector('[data-request-next]').click()})()`);
    assert.equal(await evaluate(`document.querySelector('[data-request-panel="2"]').hidden`),false);
    await evaluate(`(()=>{const remark=document.querySelector('#requestRemark');remark.value='R72b Entwurf';remark.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-request-next]').click()})()`);
    assert.equal(await evaluate(`document.querySelector('[data-request-panel="3"]').hidden`),false);
    assert.match(await evaluate(`document.querySelector('[data-request-panel="3"]').textContent`),/R72b Entwurf/);
    assert.equal(await evaluate(`document.querySelector('#productRequestForm button[type=submit]').hidden`),false);
    await evaluate(`document.querySelector('[data-request-back]').click()`);
    assert.equal(await evaluate(`document.querySelector('#requestRemark').value`),'R72b Entwurf');
    await evaluate(`document.querySelector('#saveRequestDraft').click()`);await sleep(300);
    const draftR25=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).productRequests.find(r=>r.status==='draft')`);
    assert.equal(draftR25.positions.length,1);
    assert.equal(draftR25.requestedAt,'');
    assert.equal(draftR25.snapshot,null);
    assert.equal(draftR25.remark,'R72b Entwurf');
    await evaluate(`document.querySelector('[data-request-edit]').click()`);await sleep(150);
    assert.ok(await evaluate(`document.querySelector('#requestModalContent .request-position-list article')!==null`));
    await evaluate(`document.querySelector('#closeRequestModal').click()`);await sleep(300);
    // R26: offline direct order and contract call-off, without creating an offer.
    await evaluate(`(()=>{const form=document.querySelector('[data-contract-form]');form.closest('details').open=true;const p=form.elements.namedItem('productId');p.selectedIndex=1;form.elements.namedItem('reference').value='R26-Vertrag';form.elements.namedItem('to').value='2099-12-31';form.elements.namedItem('kg').value='100000';form.requestSubmit()})()`);await sleep(250);
    const contractR26=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).salesContracts.find(c=>c.reference==='R26-Vertrag')`);
    assert.equal(contractR26.kg,100000);
    await evaluate(`document.querySelector('[data-direct-order]').click()`);
    await evaluate(`(()=>{const f=document.querySelector('[data-direct-order-form]'),p=f.elements.namedItem('productId');p.value=${JSON.stringify(contractR26.productId)};p.dispatchEvent(new Event('change',{bubbles:true}));const t=f.elements.namedItem('packageType');t.value='tanker';t.dispatchEvent(new Event('change',{bubbles:true}));f.elements.namedItem('kg').value='24000';f.elements.namedItem('tankerCount').value='1';f.elements.namedItem('reference').value='R26-Bestellung';f.elements.namedItem('contractId').value=${JSON.stringify(contractR26.id)};f.elements.namedItem('kg').dispatchEvent(new Event('input',{bubbles:true}))})()`);
    assert.match(await evaluate(`document.querySelector('[data-order-summary]').textContent`),/24 t/);
    assert.match(await evaluate(`document.querySelector('[data-order-summary]').textContent`),/Unbekannt/);
    await evaluate(`document.querySelector('[data-direct-order-form]').requestSubmit()`);await sleep(250);
    const orderR26=await evaluate(`JSON.parse(localStorage.getItem('vta-sales-offers-v01')).find(o=>o.confirmedOrder?.reference==='R26-Bestellung')`);
    assert.equal(orderR26.kind,'direct-order');
    assert.equal(orderR26.offerNumber,'');
    assert.equal(orderR26.confirmedOrder.kg,24000);
    assert.equal(orderR26.confirmedOrder.pricePerKg,null);
    assert.equal(orderR26.confirmedOrder.contractId,contractR26.id);
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-dashboard-action="global:reports"]').click()`);await sleep(250);
    assert.ok(await evaluate(`!!document.querySelector('#salesControllingReport')`));
    await evaluate(`(()=>{const r=document.querySelector('#salesControllingReport'),dateField=r.querySelector('[name="to"]');r.querySelector('[name="from"]').value=${JSON.stringify(orderR26.confirmedOrder.date)};dateField.value=${JSON.stringify(orderR26.confirmedOrder.date)};r.querySelector('[name="employeeId"]').value='';r.querySelector('[name="plantId"]').value=${JSON.stringify(plantId)};dateField.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    assert.ok(await evaluate(`document.querySelector('[data-sales-report-results]').textContent.includes('R26-Bestellung')&&document.querySelector('[data-sales-report-results]').textContent.includes('24 t')&&document.querySelector('[data-sales-report-results]').textContent.includes('76 t')`));
    // R27: dated measured inventory plus an explicitly assigned actual delivery.
    const forecastDates=await evaluate(`(()=>{const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const today=new Date(),yesterday=new Date(today);yesterday.setDate(yesterday.getDate()-1);const plants=JSON.parse(localStorage.getItem('abwasser-plants-v07')),p=plants.find(p=>p.id===${JSON.stringify(plantId)});p.dosingSystems=[{id:'r27-dose',name:'R27-Dosierung',productName:${JSON.stringify(contractR26.productName)},status:'active',densityKgL:'1.2'}];p.tankSystems=[{id:'r27-tank',name:'R27-Lager',medium:${JSON.stringify(contractR26.productName)},volume:'25000',status:'active'}];localStorage.setItem('abwasser-plants-v07',JSON.stringify(plants));const offers=JSON.parse(localStorage.getItem('vta-sales-offers-v01')),o=offers.find(o=>o.id===${JSON.stringify(orderR26.id)});o.status='delivered';o.actualDeliveredKg=2000;o.deliveredAt=day(today);localStorage.setItem('vta-sales-offers-v01',JSON.stringify(offers));return {today:day(today),yesterday:day(yesterday)}})()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-primary-view="plants"]').click();Array.from(document.querySelectorAll('[data-open-plant]')).find(el=>el.dataset.openPlant===${JSON.stringify(plantId)}).click();document.querySelector('[data-plant-page="sales"]').click()`);await sleep(300);
    assert.ok(await evaluate(`!!document.querySelector('[data-supply-form]')`));
    await evaluate(`(()=>{const f=document.querySelector('[data-supply-form]');f.closest('details').open=true;for(const [name,value] of [['consumptionMode','measured'],['doseUnit','kgd'],['currentDose','1000'],['doseDate',${JSON.stringify(forecastDates.yesterday)}],['stockUnit','kg'],['stockBasis','amount'],['stockDate',${JSON.stringify(forecastDates.yesterday)}],['currentStock','15000'],['tankId','r27-tank'],['capacity','30000'],['minimumStock','2000'],['leadDays','5'],['safetyDays','2'],['typicalOrderQuantity','24000']])f.elements.namedItem(name).value=value;f.elements.namedItem('confirmed').checked=true;const delivery=f.querySelector('[name="deliveryId"]');if(!delivery)throw Error('Missing actual delivery option');delivery.checked=true;f.requestSubmit()})()`);await sleep(350);
    const supplyR27=await evaluate(`JSON.parse(localStorage.getItem('abwasser-commercial-intelligence-v01')).plants[${JSON.stringify(plantId)}].supplies['r27-dose']`);
    assert.equal(supplyR27.confirmed,true);
    assert.deepEqual(supplyR27.deliveryIds,[orderR26.id]);
    assert.ok(await evaluate(`document.querySelector('[data-supply-result]').textContent.includes('16.000,0 kg')&&document.querySelector('[data-supply-result]').textContent.includes('9.000,0 kg')`));
    // R28: mobile field workflow, explicit discard, and stable offline saved data.
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(250);
    assert.ok(await evaluate(`Array.from(document.querySelectorAll('[data-sales-quick]')).every(b=>b.getBoundingClientRect().height>=44)`));
    await evaluate(`document.querySelector('[data-sales-quick="order"]').click()`);await sleep(150);
    assert.ok(await evaluate(`!!document.querySelector('[data-direct-order-form]')`));
    await evaluate(`(()=>{const form=document.querySelector('[data-direct-order-form]'),field=form.elements.namedItem('reference');field.value='R28-ungespeichert';field.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    accept=false;
    await evaluate(`document.querySelector('[data-vta-bottom="today"]').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('[data-direct-order-form] [name="reference"]').value`),'R28-ungespeichert');
    assert.ok(await evaluate(`!!document.querySelector('[data-direct-order-form][data-field-dirty="true"]')`));
    accept=true;
    await evaluate(`document.querySelector('[data-vta-bottom="today"]').click()`);await sleep(250);accept=false;
    assert.equal(await evaluate(`document.querySelector('#dashboard').classList.contains('hidden')`),false);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('vta-sales-offers-v01')).some(o=>o.confirmedOrder?.reference==='R28-ungespeichert')`),false);
    await evaluate(`document.querySelector('[data-primary-view="plants"]').click();Array.from(document.querySelectorAll('[data-open-plant]')).find(el=>el.dataset.openPlant===${JSON.stringify(plantId)}).click();document.querySelector('[data-plant-page="sales"]').click()`);await sleep(300);
    await evaluate(`document.querySelector('[data-sales-quick="supply"]').click()`);
    assert.ok(await evaluate(`document.querySelector('[data-supply-details]').open`));
    assert.ok(await evaluate(`document.querySelector('[data-supply-form] [name="operatingHoursPerDay"]').closest('label').hidden`));
    await evaluate(`(()=>{const f=document.querySelector('[data-supply-form]');f.elements.namedItem('consumptionMode').value='demand';f.elements.namedItem('doseUnit').value='lh';f.elements.namedItem('doseUnit').dispatchEvent(new Event('change',{bubbles:true}));f.elements.namedItem('currentDose').value='99';f.elements.namedItem('currentDose').dispatchEvent(new Event('input',{bubbles:true}))})()`);
    assert.equal(await evaluate(`document.querySelector('[data-supply-form] [name="operatingHoursPerDay"]').closest('label').hidden`),false);
    await evaluate(`document.querySelector('[data-supply-cancel]').click()`);await sleep(150);
    assert.equal(await evaluate(`document.querySelector('[data-supply-form] [name="currentDose"]').value`),'99');
    accept=true;
    await evaluate(`document.querySelector('[data-supply-cancel]').click()`);await sleep(300);accept=false;
    assert.equal(await evaluate(`document.querySelector('[data-supply-form] [name="currentDose"]').value`),'1000');
    assert.ok(await evaluate(`document.querySelector('[data-supply-form] [name="operatingHoursPerDay"]').closest('label').hidden`));
    for(const width of [320,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});await sleep(150);
      assert.ok(await evaluate(`(()=>{const el=document.querySelector('.sales-quick-actions');return el.scrollWidth<=el.clientWidth+1&&Array.from(el.querySelectorAll('button')).every(b=>b.getBoundingClientRect().height>=44)})()`),`R28 mobile quick actions at ${width}px`);
    }
    await evaluate(`document.querySelector('[data-sales-quick="report"]').click()`);await sleep(250);
    assert.ok(await evaluate(`!!document.querySelector('#salesControllingReport')`));
    // R30.1: home actions reuse the existing forms and require explicit plant selection.
    await evaluate(`document.querySelector('#breadcrumbHome').click()`);await sleep(250);
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.r30-action'),b=>b.dataset.homeQuick)`),['request','order','appointment','contacts']);
    for(const width of [320,390,1365]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<700});await sleep(150);
      assert.ok(await evaluate(`(()=>{const el=document.querySelector('.r30-action-grid');return el.scrollWidth<=el.clientWidth+1&&Array.from(el.querySelectorAll('button')).every(b=>b.getBoundingClientRect().height>=44)})()`),`R30 home actions at ${width}px`);
    }
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(150);
    const chooseHome=async action=>{
      await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-home-quick="${action}"]').click()`);
      assert.equal(await evaluate(`document.querySelector('#homeQuickContinue').disabled`),true);
      await evaluate(`(()=>{const s=document.querySelector('#homeQuickPlant');s.value=${JSON.stringify(plantId)};s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#homeQuickContinue').click()})()`);await sleep(350);
    };
    await chooseHome('request');
    assert.equal(await evaluate(`document.querySelector('#requestModal').hidden`),false);
    await evaluate(`document.querySelector('#closeRequestModal').click()`);await sleep(350);
    await chooseHome('order');
    assert.ok(await evaluate(`!!document.querySelector('[data-direct-order-form]')`));
    await evaluate(`document.querySelector('[data-direct-order-form] [data-order-close]').click()`);
    await chooseHome('appointment');
    assert.ok(await evaluate(`!!document.querySelector('#visitForm')`));
    await evaluate(`(()=>{const f=document.querySelector('#visitForm');const d=new Date();d.setDate(d.getDate()+45);const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');f.elements.namedItem('appointmentDate').value=day;f.elements.namedItem('appointmentTime').value='09:00';f.elements.namedItem('durationMinutes').value='60';f.elements.namedItem('title').value='R30-Testtermin';f.elements.namedItem('title').dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit()})()`);await sleep(200);
    assert.ok(await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).visits.some(v=>v.title==='R30-Testtermin')`));
    // R39: one calendar, shared editor, explicit export options and overlap warnings.
    await evaluate(`document.querySelector('[data-global-view="appointments"]').click()`);await sleep(200);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.topbar-plant')).display`),'none');
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('footer')).display`),'none');
    assert.equal(await evaluate(`!!document.querySelector('.appointment-connections')`),false);
    for(const width of [320,390,768,1365]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<700});await sleep(150);
      assert.equal(await evaluate(`document.querySelectorAll('[data-appt-day]').length`),7);
      assert.ok(await evaluate(`(()=>{const el=document.querySelector('.appointment-mobile-day-strip');return el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)})()`),`R39 week strip at ${width}px`);
      await evaluate(`document.querySelector('[data-appt-view="week"]').click()`);
      assert.equal(await evaluate(`document.querySelectorAll('.appointment-day-column').length`),7);
      await evaluate(`document.querySelector('[data-appt-view="list"]').click();document.querySelector('[data-appt-view="day"]').click()`);
    }
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(150);
    await evaluate(`for(let i=0;i<8;i++)document.querySelector('[data-appt-nav="next"]').click()`);
    const calendarDay=await evaluate(`document.querySelector('[data-appt-day][aria-pressed="true"]').dataset.apptDay`);
    const newCalendarAppointment=async()=>{
      await evaluate(`document.querySelector('#calendarNewAppointment').click()`);
      assert.equal(await evaluate(`document.querySelector('#calendarPlantDialog').open`),true);
      await evaluate(`document.querySelector('#calendarPlantSelect').value=${JSON.stringify(plantId)};document.querySelector('#calendarPlantDialog form').requestSubmit()`);
      assert.equal(await evaluate(`document.querySelector('#visitForm').elements.namedItem('appointmentDate').value`),calendarDay);
      assert.equal(await evaluate(`document.querySelector('#visitForm').elements.namedItem('appointmentTime').value`),'09:00');
      assert.equal(await evaluate(`document.querySelector('#visitForm').elements.namedItem('durationMinutes').value`),'60');
      assert.equal(await evaluate(`document.querySelector('#visitForm').querySelectorAll('input[type="datetime-local"]').length`),0);
    };
    await newCalendarAppointment();
    await sleep(100);
    assert.equal(await evaluate(`document.querySelector('[data-vta-bottom="visit"]').getAttribute('aria-current')`),'page');
    assert.equal(await evaluate(`document.querySelector('#visitForm .appointment-editor-details').open`),false);
    assert.equal(await evaluate(`document.querySelector('#visitForm [name="status"]').type`),'hidden');
    for(const width of [320,390,440,768,1365]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<700});await sleep(100);
      assert.ok(await evaluate(`(()=>{const form=document.querySelector('#visitForm'),bounds=form.getBoundingClientRect(),fields=[...form.querySelectorAll('.appointment-time-fields input,.appointment-time-fields select')].map(e=>e.getBoundingClientRect());const [date,time,duration]=fields;return fields.every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.height>=44)&&date.bottom<=time.top&& (time.right<=duration.left+1||time.bottom<=duration.top+1)})()`),`R39.3 time controls at ${width}px`);
    }
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(100);
    await evaluate(`history.back()`);await sleep(250);
    assert.ok(await evaluate(`!!document.querySelector('#calendarNewAppointment')`),'Back from calendar editor returns to calendar');
    await newCalendarAppointment();
    await evaluate(`(()=>{const f=document.querySelector('#visitForm');f.querySelector('.appointment-editor-details').open=true;f.elements.namedItem('notes').value='R39.3 Detailprobe';f.elements.namedItem('title').value='R39 Kalenderprobe';f.elements.namedItem('durationMinutes').value='45';f.elements.namedItem('durationMinutes').dispatchEvent(new Event('change',{bubbles:true}))})()`);await sleep(200);
    assert.match(await evaluate(`document.querySelector('#appointmentEndPreview').textContent`),/09:45/);
    await evaluate(`document.querySelector('#visitForm').requestSubmit()`);await sleep(200);
    const calendarVisitId=await evaluate(`[...document.querySelectorAll('.appointment-calendar-card')].find(el=>el.textContent.includes('R39 Kalenderprobe'))?.dataset.visitId`);
    assert.ok(calendarVisitId);
    assert.deepEqual(await evaluate(`(()=>{const v=JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).visits.find(v=>v.id===${JSON.stringify(calendarVisitId)});return [v.start,v.end]})()`),[calendarDay+'T09:00',calendarDay+'T09:45']);
    const calendarCard=`document.querySelector('[data-visit-id="${calendarVisitId}"]')`;
    await evaluate(`${calendarCard}.open=true`);
    assert.equal(await evaluate(`${calendarCard}.querySelector('[data-appt-export-details]').checked`),false);
    assert.ok(await evaluate(`!!${calendarCard}.querySelector('[data-appt-action="outlook"]')`));
    await evaluate(`${calendarCard}.querySelector('[data-appt-action="edit"]').click()`);
    assert.equal(await evaluate(`document.querySelector('#visitForm').elements.namedItem('durationMinutes').value`),'45');
    assert.equal(await evaluate(`document.querySelector('#visitForm').elements.namedItem('notes').value`),'R39.3 Detailprobe');
    assert.equal(await evaluate(`document.querySelector('#visitForm').elements.namedItem('status').tagName`),'SELECT');
    await evaluate(`document.querySelector('#visitForm .appointment-editor-details').open=true`);
    await evaluate(`document.querySelector('#visitForm').elements.namedItem('title').value='R39 Kalenderprobe bearbeitet';document.querySelector('#visitForm').requestSubmit()`);await sleep(200);
    assert.match(await evaluate(`${calendarCard}.textContent`),/R39 Kalenderprobe bearbeitet/);
    await newCalendarAppointment();
    assert.equal(await evaluate(`document.querySelector('#appointmentConflict').hidden`),false);
    await evaluate(`document.querySelector('#visitForm').elements.namedItem('title').value='R39 Konfliktprobe';document.querySelector('#visitForm').requestSubmit()`);await sleep(150);
    assert.ok(dialogs.some(message=>message.includes('überschneidet')));
    assert.ok(await evaluate(`!!document.querySelector('#visitForm')`));
    accept=true;await evaluate(`document.querySelector('#cancelVisit').click()`);await sleep(150);accept=false;
    await evaluate(`${calendarCard}.open=true;${calendarCard}.querySelector('[data-appt-action="edit"]').click();document.querySelector('#visitForm').elements.namedItem('status').value='cancelled';document.querySelector('#visitForm').requestSubmit()`);await sleep(150);
    assert.match(await evaluate(`${calendarCard}.textContent`),/Abgesagt/);
    assert.deepEqual(await evaluate(`[...${calendarCard}.querySelectorAll('[data-appt-action]')].map(b=>b.dataset.apptAction)`),['open']);
    // Synthetic contact, not a real phone call or message.
    await evaluate(`(()=>{const key='abwasser-plants-v07',p=JSON.parse(localStorage.getItem(key));p.find(x=>x.id===${JSON.stringify(plantId)}).contacts.push({name:'R30 Kontaktprobe',role:'Betriebsleiter',phone:'+49 30 000000',email:'r30@example.invalid'});localStorage.setItem(key,JSON.stringify(p))})()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-home-quick="contacts"]').click()`);await sleep(200);
    await evaluate(`(()=>{const q=document.querySelector('#contactDirectorySearch');q.value='R30 Kontaktprobe';q.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    assert.equal(await evaluate(`document.querySelectorAll('.r30-contact-card').length`),1);
    await evaluate(`(()=>{for(const a of document.querySelectorAll('[data-directory-call],[data-directory-mail]')){a.addEventListener('click',e=>e.preventDefault(),{once:true});a.click()}})()`);
    const logged=await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).communications.filter(c=>c.note==='R30 Kontaktprobe').map(c=>[c.type,c.recipient,c.title])`);
    assert.deepEqual(logged,[['phone','+4930000000','Anruf gestartet'],['mail','r30@example.invalid','E-Mail geöffnet']]);
    // R30: confirm the result separately from a click; follow-up is saved exactly once.
    await evaluate(`document.querySelector('#contactActivity').click()`);await sleep(200);
    const reviewIndex=await evaluate(`(()=>{const form=[...document.querySelectorAll('[data-activity-review]')].find(f=>f.closest('details').textContent.includes('R30 Kontaktprobe')&&[...f.elements.namedItem('outcome').options].some(o=>o.value==='reached'));return form?.dataset.activityReview})()`);
    assert.notEqual(reviewIndex,undefined);
    await evaluate(`(()=>{const f=document.querySelector('[data-activity-review="${reviewIndex}"]');f.closest('details').open=true;f.elements.namedItem('outcome').value='reached';f.elements.namedItem('outcomeNote').value='R30 Gesprächsprobe';f.elements.namedItem('followUpDate').value=new Date(Date.now()+86400000).toISOString().slice(0,10);f.requestSubmit()})()`);await sleep(200);
    const confirmed=await evaluate(`(()=>{const p=JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}),c=p.communications.find(c=>c.note==='R30 Kontaktprobe'&&c.type==='phone');return {outcome:c.outcome,note:c.outcomeNote,tasks:p.actions.filter(a=>a.followUpSourceId===c.id).length}})()`);
    assert.deepEqual(confirmed,{outcome:'reached',note:'R30 Gesprächsprobe',tasks:1});
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-dashboard-action="global:tour"]').click()`);await sleep(200);
    assert.ok(await evaluate(`!!document.querySelector('[data-route-form]')`));
    await evaluate(`document.querySelector('[data-global-view="contacts"]').click();document.querySelector('#contactDirectorySearch').value='R30 Kontaktprobe';document.querySelector('#contactDirectorySearch').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-directory-plant]').click()`);await sleep(250);
    assert.ok(await evaluate(`!!document.querySelector('.r30-rhythm-card')`));
    await evaluate(`(()=>{const f=document.querySelector('[data-visit-policy-form]');f.closest('details').open=true;f.elements.namedItem('intervalDays').value='28';f.requestSubmit()})()`);await sleep(200);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id===${JSON.stringify(plantId)}).visitPolicy.intervalDays`),28);
    // A real synthetic tour proposal, saved only after explicit selection.
    await evaluate(`(()=>{const key='abwasser-plants-v07',p=JSON.parse(localStorage.getItem(key));p.push({id:'r30-tour-probe',master:{name:'R30 Tourenprobe'},address:{latitude:'52.5',longitude:'13.4'},visitPolicy:{intervalDays:14,durationMinutes:30,priority:'strategic'},visits:[],actions:[{id:'r30-due-task',title:'Tourentest',status:'open',priority:'high',dueDate:'2020-01-01'}]});localStorage.setItem(key,JSON.stringify(p))})()`);
    await call('Page.reload',{ignoreCache:false});await sleep(3000);
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-dashboard-action="global:tour"]').click()`);await sleep(200);
    await evaluate(`(()=>{const f=document.querySelector('[data-route-form]');f.elements.namedItem('origin').value='r30-tour-probe';const d=new Date();d.setDate(d.getDate()+90);f.elements.namedItem('date').value=d.toISOString().slice(0,10);f.requestSubmit()})()`);await sleep(200);
    assert.ok(await evaluate(`[...document.querySelectorAll('.r30-route-list li')].some(li=>li.textContent.includes('R30 Tourenprobe'))`));
    await evaluate(`(()=>{for(const box of document.querySelectorAll('[data-route-select]'))box.checked=box.closest('li').textContent.includes('R30 Tourenprobe')})()`);
    accept=true;await evaluate(`document.querySelector('[data-route-commit]').click()`);await sleep(250);accept=false;
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('abwasser-plants-v07')).find(p=>p.id==='r30-tour-probe').visits.filter(v=>v.status==='planned'&&v.title.includes('Tourenvorschlag')).length`),1);
    await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await evaluate(`document.querySelector('#breadcrumbHome').click();document.querySelector('[data-dashboard-action="global:tour"]').click()`);await sleep(150);
    assert.ok(await evaluate(`!!document.querySelector('[data-route-form]')`));
    await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    assert.deepEqual(errors,[]);
    assert.deepEqual(firebaseRequests,[],'Firebase requests must remain disabled in the pilot');
  }finally{
    await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    socket.close();
    await fetch(`${endpoint}/json/close/${target.id}`);
  }
});
