import {plantSearchTerms,matchesPlantListFilter} from './plant-list.js';
import {registerFieldEditor,hasFieldEdits,discardFieldEdits} from './field-edit-guard.js';
import {SUPPLY_DEFAULTS,normalizeSupply,calculateSupply,eligibleDeliveries,localDay} from './supply-forecast-core.js';
(() => {
  const BUILD='0.12.1-r30-complete-ux';
  const STORE_KEY='abwasser-commercial-intelligence-v01';
  const PLANTS_KEY='abwasser-plants-v07';
  const ACTIVE_PLANT_KEY='abwasser-active-plant-v07';
  const PLANT_PAGE_KEY='abwasser-plant-page-v091a';
  const FILTER_KEY='abwasser-customer-status-filter-v01';
  const STARTUP_SESSION_KEY=`abwasser-commercial-startup-${BUILD}`;

  const CUSTOMER_STATUS={
    unclassified:{label:'Nicht klassifiziert',tone:'gray'},
    target:{label:'Zielkunde',tone:'blue'},
    new:{label:'Neukunde',tone:'green'},
    existing:{label:'Bestandskunde',tone:'teal'},
    expansion:{label:'Ausbaukunde',tone:'purple'},
    'at-risk':{label:'Gefährdet',tone:'amber'},
    inactive:{label:'Inaktiv',tone:'gray'},
    lost:{label:'Verloren',tone:'red'},
    reactivation:{label:'Reaktivierung',tone:'blue'}
  };
  const POTENTIAL={low:'Niedrig',medium:'Mittel',high:'Hoch',strategic:'Strategisch'};
  const DEFAULT_CUSTOMER={status:'unclassified',potential:'medium',statusSince:'',reason:'',competitor:''};
  const DEFAULT_SUPPLY=SUPPLY_DEFAULTS;

  let scheduled=false;
  let startupRetry=null;

  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const num=value=>{const normalized=String(value??'').trim().replace(',','.');if(!normalized)return null;const parsed=Number(normalized);return Number.isFinite(parsed)?parsed:null};
  const isoToday=()=>localDay();
  const formatDate=value=>{const date=new Date(`${value}T12:00:00`);return Number.isNaN(date.getTime())?'–':date.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'})};
  const formatNumber=(value,digits=1)=>Number.isFinite(value)?value.toLocaleString('de-DE',{maximumFractionDigits:digits,minimumFractionDigits:digits}):'–';
  const addDays=(date,days)=>{const copy=new Date(date);copy.setDate(copy.getDate()+Math.max(0,Math.ceil(days)));return copy};
  const dayDiff=(from,to)=>{const a=new Date(`${from}T12:00:00`),b=new Date(`${to}T12:00:00`);if(Number.isNaN(a.getTime())||Number.isNaN(b.getTime()))return 0;return Math.max(0,(b-a)/86400000)};

  function readPlants(){try{const value=(globalThis.PlantAIPlantView?globalThis.PlantAIPlantView.read():JSON.parse(localStorage.getItem(PLANTS_KEY)||'[]'));return Array.isArray(value)?value:[]}catch{return []}}
  function readStore(){try{const value=JSON.parse(localStorage.getItem(STORE_KEY)||'{}');return value&&typeof value==='object'?{version:1,plants:{},...value,plants:value.plants&&typeof value.plants==='object'?value.plants:{}}:{version:1,plants:{}}}catch{return {version:1,plants:{}}}}
  function writeStore(store){const previous=localStorage.getItem(STORE_KEY);if(previous!==null){const parsed=JSON.parse(previous);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||parsed.plants&&typeof parsed.plants!=='object')throw Error('Ungültiger Bestandsdatensatz');}const payload=JSON.stringify({...store,version:1,updatedAt:new Date().toISOString()});localStorage.setItem(STORE_KEY,payload);if(localStorage.getItem(STORE_KEY)!==payload)throw Error('Speicherprüfung fehlgeschlagen');window.dispatchEvent(new CustomEvent('abwasser:commercial-intelligence-changed'));queue()}
  function activePlant(){const id=localStorage.getItem(ACTIVE_PLANT_KEY)||'';return readPlants().find(plant=>String(plant?.id||'')===String(id))||null}
  function plantData(store,plantId,plant){const raw=store.plants?.[plantId]||{},imported=(plant||readPlants().find(p=>p.id===plantId))?.importMeta?.customerStatus;return {customer:{...DEFAULT_CUSTOMER,...(Object.hasOwn(CUSTOMER_STATUS,imported)?{status:imported}:{}),...(raw.customer||{})},supplies:raw.supplies&&typeof raw.supplies==='object'?raw.supplies:{}}}
  function supplyKey(dosing,index){return dosing?.id?String(dosing.id):`index:${index}`}
  function supplyRecord(store,plant,dosing,index){const data=plantData(store,plant.id,plant),key=supplyKey(dosing,index),fallback=`index:${index}`,legacy=data.supplies[fallback],raw=data.supplies[key]||legacy||{};return {key,state:normalizeSupply(data.supplies[key]?raw:{...raw,confirmed:false})}}
  function saveCustomer(plantId,patch){const store=readStore(),current=plantData(store,plantId),next={...current.customer,...patch};if(next.status!==current.customer.status&&!patch.statusSince)next.statusSince=isoToday();store.plants[plantId]={...(store.plants[plantId]||{}),customer:next,supplies:current.supplies};writeStore(store)}
  function saveSupply(plant,dosing,index,patch){const store=readStore(),current=plantData(store,plant.id,plant),{key,state}=supplyRecord(store,plant,dosing,index),next=normalizeSupply({...state,...patch,updatedAt:new Date().toISOString()});const supplies={...current.supplies,[key]:next};store.plants[plant.id]={...(store.plants[plant.id]||{}),customer:current.customer,supplies};writeStore(store)}

  function readOffers(){try{const list=JSON.parse(localStorage.getItem('vta-sales-offers-v01')||'[]');return Array.isArray(list)?list:[]}catch{return []}}
  function conflictFor(plant,dosing,index,supply,store){
    if(!supply.confirmed)return false;
    return (plant.dosingSystems||[]).some((other,i)=>{
      if((dosing.id?other.id===dosing.id:i===index)||other.status&&other.status!=='active')return false;
      const r=supplyRecord(store,plant,other,i).state;
      return r.confirmed&&((supply.tankId&&supply.tankId===r.tankId)||supply.deliveryIds.some(id=>r.deliveryIds.includes(id)));
    });
  }
  function calculateForecast(plant,dosing,supply,options={}){
    return calculateSupply(plant,dosing,supply,{deliveries:eligibleDeliveries(plant,dosing,readOffers()),...options});
  }
  function forecastDetail(f){
    if(f.errors.length)return f.errors.join(' · ');
    const details=[];
    if(f.value!==null)details.push('Verbrauch ca. '+formatNumber(f.value)+' '+f.unit+'/d');
    if(f.estimatedStock!==null)details.push('Bestand ca. '+formatNumber(f.estimatedStock)+' '+f.unit);
    if(f.daysToReorder!==null)details.push(f.daysToReorder<=0?'Bestellpunkt erreicht':'Bestellung bis ca. '+formatDate(f.orderDate));
    return [...details,...f.warnings].join(' · ');
  }
  function alerts(){
    if(localStorage.getItem('vta-workspace-mode-v01')==='demo')return [];
    const store=readStore(),result=[];
    for(const plant of readPlants()){
      const customer=plantData(store,plant.id,plant).customer;
      if(customer.status==='at-risk')result.push({id:`risk:${plant.id}`,plantId:plant.id,severity:'orange',kind:'customer',title:`${plant.master?.name||'Kläranlage'} · Kunde gefährdet`,detail:customer.reason||'Kundenbeziehung und nächste Vertriebsaktivität prüfen.'});
      (plant.dosingSystems||[]).forEach((dosing,index)=>{const supply=supplyRecord(store,plant,dosing,index).state,forecast=calculateForecast(plant,dosing,supply,{conflict:conflictFor(plant,dosing,index,supply,store)});if(!['red','orange','yellow'].includes(forecast.level)&&!(supply.confirmed&&forecast.errors.length))return;result.push({id:`supply:${plant.id}:${supplyKey(dosing,index)}`,plantId:plant.id,severity:forecast.errors.length?'yellow':forecast.level,kind:'supply',title:`${plant.master?.name||'Kläranlage'} · ${dosing.productName||dosing.name||`Dosierstation ${index+1}`}`,detail:forecastDetail(forecast)})});
    }
    const rank={red:4,orange:3,yellow:2,blue:1,gray:0};return result.sort((a,b)=>(rank[b.severity]||0)-(rank[a.severity]||0)||a.title.localeCompare(b.title,'de'));
  }

  function installStyles(){
    if(document.querySelector('style[data-commercial-intelligence]'))return;
    const style=document.createElement('style');style.dataset.commercialIntelligence=BUILD;
    style.textContent=`
      .customer-chip{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:4px 9px;font-size:.76rem;font-weight:800;letter-spacing:.01em;background:#eef2f3;color:#415058}.customer-chip.green{background:#e7f5ee;color:#176943}.customer-chip.teal{background:#e7f3f4;color:#0f5963}.customer-chip.blue{background:#e9f0fa;color:#24558a}.customer-chip.purple{background:#f0eafa;color:#654399}.customer-chip.amber{background:#fff1d6;color:#845700}.customer-chip.red{background:#fde9e8;color:#9a2d2a}.customer-chip.gray{background:#edf0f1;color:#59666c}
      .commercial-customer-card,.commercial-supply-section,.commercial-dashboard-panel{border:1px solid rgba(15,76,92,.14);border-radius:18px;padding:18px;background:linear-gradient(180deg,rgba(15,76,92,.035),rgba(255,255,255,.75));margin-bottom:18px}.commercial-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:14px}.commercial-card-head h2{margin:2px 0 4px}.commercial-card-head p{margin:0;color:#607079}.commercial-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.commercial-grid .span-2{grid-column:1/-1}.commercial-field{display:flex;flex-direction:column;gap:5px;font-size:.85rem;font-weight:700;color:#35464e}.commercial-field input,.commercial-field select,.commercial-field textarea{width:100%;box-sizing:border-box}.commercial-form-actions{display:flex;justify-content:flex-end;margin-top:14px}
      .commercial-supply-list{display:grid;gap:12px}.commercial-supply-card{border:1px solid rgba(15,76,92,.12);border-radius:14px;padding:14px;background:#fff}.commercial-supply-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.commercial-supply-card h3{margin:0 0 3px}.commercial-supply-card p{margin:0;color:#65757c}.forecast-chip{display:inline-flex;border-radius:999px;padding:4px 9px;font-weight:800;font-size:.76rem}.forecast-chip.green{background:#e7f5ee;color:#176943}.forecast-chip.yellow{background:#fff4cf;color:#755500}.forecast-chip.orange{background:#ffe6cf;color:#8b4300}.forecast-chip.red{background:#fde9e8;color:#9a2d2a}.forecast-chip.gray{background:#edf0f1;color:#59666c}.commercial-supply-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}.commercial-supply-metrics div{padding:10px;border-radius:10px;background:#f5f7f7}.commercial-supply-metrics span{display:block;font-size:.72rem;color:#68777e}.commercial-supply-metrics strong{display:block;margin-top:2px}
      .supply-editor-block{margin-top:14px;padding:14px;border:1px dashed rgba(15,76,92,.28);border-radius:14px;background:rgba(15,76,92,.025)}.supply-editor-block h3{margin:0 0 4px}.supply-editor-note{margin:0 0 12px;color:#66767d;font-size:.85rem}.supply-live-forecast{margin-top:10px;padding:10px 12px;border-radius:10px;background:#f4f7f7;font-size:.88rem}.supply-live-forecast strong{margin-right:6px}.commercial-filter{display:flex;align-items:center;gap:7px;font-size:.82rem;font-weight:700}.commercial-filter select{min-width:150px}
      .commercial-bell{position:relative}.commercial-bell-count{position:absolute;right:-5px;top:-5px;min-width:18px;height:18px;padding:0 4px;border-radius:999px;background:#a7302d;color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center}.commercial-bell-count.hidden{display:none}.commercial-notification-panel{position:fixed;right:18px;top:72px;z-index:10020;width:min(430px,calc(100vw - 28px));max-height:min(620px,calc(100vh - 100px));overflow:auto;border:1px solid rgba(15,76,92,.18);border-radius:18px;background:#fff;box-shadow:0 18px 60px rgba(0,0,0,.22);padding:16px}.commercial-notification-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px}.commercial-notification-head h2{font-size:1.05rem;margin:0}.commercial-alert-list{display:grid;gap:8px}.commercial-alert{border:1px solid #e7ebec;border-left:4px solid #8b989d;border-radius:11px;padding:10px;background:#fff}.commercial-alert.red{border-left-color:#b93d38}.commercial-alert.orange{border-left-color:#d8751b}.commercial-alert.yellow{border-left-color:#d4a900}.commercial-alert h3{font-size:.91rem;margin:0 0 3px}.commercial-alert p{font-size:.82rem;margin:0 0 7px;color:#5f6f76}
      .commercial-startup-toast{position:fixed;right:18px;bottom:18px;z-index:10030;width:min(430px,calc(100vw - 28px));border-radius:18px;background:#163c45;color:#fff;box-shadow:0 18px 60px rgba(0,0,0,.3);padding:16px}.commercial-startup-toast h2{margin:0 0 5px;font-size:1.05rem}.commercial-startup-toast p{margin:0 0 12px;color:rgba(255,255,255,.82)}.commercial-startup-actions{display:flex;gap:8px;justify-content:flex-end}.commercial-startup-toast .button.secondary{background:#fff}.commercial-dashboard-panel .commercial-alert-list{grid-template-columns:repeat(2,minmax(0,1fr))}@media(max-width:720px){.commercial-grid,.commercial-supply-metrics,.commercial-dashboard-panel .commercial-alert-list{grid-template-columns:1fr}.commercial-filter span{display:none}.commercial-notification-panel{right:10px;top:62px}.commercial-startup-toast{right:10px;bottom:10px}}
    `;document.head.appendChild(style);
  }

  function statusOptions(selected){return Object.entries(CUSTOMER_STATUS).map(([value,meta])=>`<option value="${value}" ${value===selected?'selected':''}>${esc(meta.label)}</option>`).join('')}
  function potentialOptions(selected){return Object.entries(POTENTIAL).map(([value,label])=>`<option value="${value}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('')}
  function customerChip(customer){const meta=CUSTOMER_STATUS[customer.status]||CUSTOMER_STATUS.unclassified;return `<span class="customer-chip ${meta.tone}">${esc(meta.label)} · Potenzial ${esc(POTENTIAL[customer.potential]||'Mittel')}</span>`}

  function augmentPlantHeader(){const plant=activePlant(),hero=document.querySelector('.plant-hero.plant-shell-header');if(!plant||!hero)return;const customer=plantData(readStore(),plant.id,plant).customer;let chip=hero.querySelector('[data-customer-header-chip]');if(!chip){chip=document.createElement('div');chip.dataset.customerHeaderChip=BUILD;hero.firstElementChild?.append(chip)}const signature=`${customer.status}|${customer.potential}`;if(chip.dataset.signature===signature)return;chip.dataset.signature=signature;chip.innerHTML=customerChip(customer)}

  function customerCard(){
    const page=document.querySelector('.plant-page[data-current-page="overview"]'),plant=activePlant();if(!page||!plant)return;const customer=plantData(readStore(),plant.id,plant).customer;let section=page.querySelector('#commercialCustomerCard'),signature=JSON.stringify(customer);if(section?.dataset.signature===signature)return;if(section&&hasFieldEdits(section))return;if(section)section.remove();section=document.createElement('details');section.id='commercialCustomerCard';section.className='commercial-customer-card';section.dataset.signature=signature;
    section.innerHTML=`<summary>Kundenstatus & Potenzial ${customerChip(customer)}</summary><form data-customer-form><div class="commercial-grid"><label class="commercial-field">Kundenstatus<select data-customer-field="status">${statusOptions(customer.status)}</select></label><label class="commercial-field">Potenzial<select data-customer-field="potential">${potentialOptions(customer.potential)}</select></label><label class="commercial-field">Status seit<input data-customer-field="statusSince" type="date" value="${esc(customer.statusSince)}"></label><label class="commercial-field">Wettbewerber / verloren an<input data-customer-field="competitor" type="text" value="${esc(customer.competitor)}" placeholder="optional"></label><label class="commercial-field span-2">Grund / Vertriebsnotiz<textarea data-customer-field="reason" rows="2" placeholder="z. B. Wettbewerb aktiv, Ausbauchance, Betreiberwechsel">${esc(customer.reason)}</textarea></label></div><div class="commercial-form-actions"><button type="button" class="button secondary" data-cancel-customer>Abbrechen</button><button type="submit" class="button primary" data-save-customer>Status speichern</button></div><p role="status" data-customer-message></p></form>`;
    page.append(section);const form=section.querySelector('[data-customer-form]'),guard=registerFieldEditor(form);form.querySelector('[data-cancel-customer]').onclick=()=>{if(discardFieldEdits(form))section.open=false;};form.onsubmit=e=>{e.preventDefault();const patch={};form.querySelectorAll('[data-customer-field]').forEach(input=>patch[input.dataset.customerField]=input.value.trim());try{saveCustomer(plant.id,patch);guard.clean();section.open=false;}catch{form.querySelector('[data-customer-message]').textContent='Speicherung fehlgeschlagen.';}};
  }

  function augmentPlantList(){
    const toolbar=document.querySelector('.plant-list-controls');if(!toolbar)return;
    const cards=[...document.querySelectorAll('.plant-card,[data-plant-row]')];const store=readStore(),plantsById=new Map(readPlants().map(p=>[p.id,p]));for(const card of cards){const plantId=card.querySelector('[data-open-plant]')?.dataset.openPlant;if(!plantId)continue;const customer=plantData(store,plantId,plantsById.get(plantId)).customer;card.dataset.customerStatus=customer.status;let chip=card.querySelector('[data-customer-list-chip]');if(!chip){chip=document.createElement('span');chip.dataset.customerListChip=BUILD;(card.querySelector('.plant-card-head')||card.querySelector('td'))?.append(chip)}const meta=CUSTOMER_STATUS[customer.status]||CUSTOMER_STATUS.unclassified;const className=`customer-chip ${meta.tone}`;if(chip.className!==className)chip.className=className;if(chip.textContent!==meta.label)chip.textContent=meta.label}
    if(!toolbar.querySelector('[data-commercial-filter]')){
      const label=document.createElement('label');
      label.className='commercial-filter';
      label.dataset.commercialFilter=BUILD;
      const selected=localStorage.getItem(FILTER_KEY)||'all';
      label.innerHTML=`<span class="sr-only">Kundenstatus</span><select aria-label="Kundenstatus filtern"><option value="all">Alle Status</option>${Object.entries(CUSTOMER_STATUS).map(([value,meta])=>`<option value="${value}" ${selected===value?'selected':''}>${esc(meta.label)}</option>`).join('')}</select>`;
      const select=label.querySelector('select');
      select.addEventListener('change',event=>{
        localStorage.setItem(FILTER_KEY,event.target.value);
        applyPlantFilter();
      });
      toolbar.append(label);

      const reset=document.createElement('button');
      reset.type='button';
      reset.className='plant-filter-reset';
      reset.textContent='Filter zurücksetzen';
      reset.addEventListener('click',()=>{
        localStorage.setItem(FILTER_KEY,'all');
        select.value='all';
        const region=document.querySelector('#plantStateFilter');
        if(region){region.value='all';region.dispatchEvent(new Event('change',{bubbles:true}));}
        const input=document.querySelector('#plantListSearch');
        if(input){
          input.value='';
          input.dispatchEvent(new Event('input',{bubbles:true}));
        }
        document.querySelector('[data-plant-type-filter="all"]')?.click();
        applyPlantFilter();
      });
      toolbar.append(reset);
    }
    applyPlantFilter();
  }
  function applyPlantFilter(){
    const selected=localStorage.getItem(FILTER_KEY)||'all';
    const terms=plantSearchTerms(document.querySelector('#plantListSearch')?.value||'');
    const type=document.querySelector('[data-plant-type-filter][aria-pressed="true"]')?.dataset.plantTypeFilter||'all';
    const region=document.querySelector("#plantStateFilter")?.value||"all";
    const filters={status:selected,type,terms,region};
    let count=0;
    document.querySelectorAll('.plant-card,[data-plant-row]').forEach(card=>{
      const row=card.hasAttribute('data-plant-row')?card.dataset:{customerStatus:card.dataset.customerStatus};
      const hidden=!matchesPlantListFilter(row,filters);
      if(card.hidden!==hidden)card.hidden=hidden;
      if(!hidden)count++;
    });
    const counter=document.querySelector('#plantListCount');
    if(counter){
      const text=`${count} ${count===1?'Anlage':'Anlagen'} angezeigt`;
      if(counter.textContent!==text)counter.textContent=text;
    }
    const reset=document.querySelector('.plant-filter-reset');
    if(reset)reset.hidden=selected==='all'&&!terms.length&&type==='all'&&region==='all';
    document.querySelector('[data-commercial-filter]')?.classList.toggle('is-active',selected!=='all');
  }

  const opts=(values,selected)=>values.map(([key,label])=>'<option value="'+esc(key)+'"'+(selected===key?' selected':'')+'>'+esc(label)+'</option>').join('');
  const input=(key,label,value,type='text')=>'<label class="commercial-field">'+esc(label)+'<input name="'+esc(key)+'" type="'+type+'" '+(type==='text'?'inputmode="decimal" ':'')+'value="'+esc(value??'')+'"></label>';
  const select=(key,label,value,values)=>'<label class="commercial-field">'+esc(label)+'<select name="'+esc(key)+'">'+opts(values,value)+'</select></label>';
  function forecastMetrics(f){
    const metric=(label,value)=>'<div><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
    const quantity=n=>Number.isFinite(n)?formatNumber(n)+' '+f.unit:'–';
    const valid=!f.errors.length&&Number.isFinite(f.estimatedStock)&&Number.isFinite(f.capacity)&&f.capacity>0;
    const percent=valid?Math.max(0,Math.min(100,f.estimatedStock/f.capacity*100)):null;
    const marker=valid&&Number.isFinite(f.reorderLevel)?Math.max(0,Math.min(100,f.reorderLevel/f.capacity*100)):null;
    const graphic=valid?'<div class="r30-supply-visual"><div class="r30-tank" role="img" aria-label="Geschätzter Füllstand '+esc(formatNumber(percent))+' Prozent"><div class="r30-tank-fill '+f.level+'" style="height:'+percent+'%"></div>'+(marker!==null?'<div class="r30-tank-marker" style="bottom:'+marker+'%"></div>':'')+'<strong>'+esc(formatNumber(percent))+' %</strong></div><div><strong>Geschätzter Lagerfüllstand</strong><p>'+esc(quantity(f.estimatedStock))+' von '+esc(quantity(f.capacity))+'</p>'+(marker!==null?'<p>Markierung: rechnerischer Bestellpunkt '+esc(quantity(f.reorderLevel))+'</p>':'')+'<p class="form-note">Aus bestätigten Angaben berechnet, keine Live-Messung.</p></div></div>':'';
    return '<span class="forecast-chip '+f.level+'">'+esc(f.label)+'</span>'+graphic+'<div class="commercial-supply-metrics">'+
      metric('Bestand heute (geschätzt)',quantity(f.estimatedStock))+metric('Bestellen bis ca.',f.orderDate?formatDate(f.orderDate):'–')+metric('Reichweite',f.daysToEmpty===null?'–':formatNumber(f.daysToEmpty)+' Tage')+
      metric('Bestellpunkt',quantity(f.reorderLevel))+metric('Freier Platz zum Liefertermin',quantity(f.freeOnArrival))+metric('Typische Menge passt?',f.orderFits===null?'–':f.orderFits?'Rechnerisch ja':'Nein')+
      '</div><p class="form-note">'+esc(forecastDetail(f))+'</p>'+(f.annual!==null&&!f.errors.length?'<p class="form-note">Jahresbedarf (Szenario): '+esc(quantity(f.annual))+'</p>':'');
  }
  function supplyEditor(plant,dosing,index,supply,deliveries){
    const s=normalizeSupply(supply);
    const tanks=(plant.tankSystems||[]).filter(t=>!t.status||t.status==='active');
    const flow=s.flowM3Day||plant.parameters?.flow||'';
    const match=String(dosing.consumption||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg\/d|l\/d)$/i);
    const dose=s.currentDose||(match?match[1]:'');
    const unit=s.currentDose?s.doseUnit:match?(match[2].toLowerCase()==='kg/d'?'kgd':'ld'):s.doseUnit;
    return '<details data-supply-details><summary>Verbrauch & Bestand erfassen</summary><form data-supply-form data-index="'+index+'"><p class="form-note">Vorbelegte Werte sind Angaben aus der Anlagenakte bzw. dem letzten Stand. Produkt: '+esc(dosing.productName||'Nicht hinterlegt')+'. Keine Pumpen-Nennleistung verwenden. Ein Lager nur einmal, mit dem gesamten Verbrauch, erfassen.</p><div class="commercial-grid">'+
      select('consumptionMode','Verbrauchsbasis',s.consumptionMode,[['','Bitte wählen'],['measured','Gemessener mittlerer Tagesverbrauch'],['continuous','Kontinuierliche Dosierung (24 h/d)'],['demand','Bedarfsgerechte / zeitweise Dosierung']])+input('currentDose','Tatsächlicher Verbrauch / Dosierwert',dose)+select('doseUnit','Einheit',unit,[['kgd','kg/d'],['ld','L/d'],['lh','L/h'],['mlm3','ml/m³']])+input('doseDate','Stand Verbrauch',s.doseDate,'date')+
      input('operatingHoursPerDay','Mittlere aktive Dosierzeit [h/d]',s.operatingHoursPerDay)+input('flowM3Day','Mittlerer Tagesdurchfluss [m³/d]',flow)+
      select('tankId','Zugeordnetes Lager',s.tankId,[['','Separates / integriertes Lager'],...tanks.map(t=>[String(t.id),(t.name||'Tank')+' · '+(t.volume||'?')+' L Nennvolumen'])])+
      select('stockUnit','Einheit Lager / Bestellmenge',s.stockUnit,[['l','Liter'],['kg','kg']])+input('capacity','Nutzbare Lagerkapazität (gewählte Einheit)',s.capacity)+
      select('stockBasis','Bestandsangabe',s.stockBasis,[['amount','Menge in Lagereinheit'],['percent','Füllstand [% nutzbarer Kapazität]']])+input('currentStock','Gemessener Bestand / Füllstand',s.currentStock)+input('stockDate','Bestandsstichtag',s.stockDate,'date')+
      input('minimumStock','Mindestbestand (Lagereinheit)',s.minimumStock)+input('leadDays','Lieferzeit [Tage]',s.leadDays)+input('safetyDays','Zusätzliche Sicherheitszeit [Tage]',s.safetyDays)+input('typicalOrderQuantity','Übliche Bestellmenge (Lagereinheit, optional)',s.typicalOrderQuantity)+
      '</div><details><summary>Weitere Angaben (optional)</summary><div class="commercial-grid">'+input('densityOverrideKgL','Bestätigte Produktdichte [kg/L]',s.densityOverrideKgL||dosing.densityKgL||'')+input('operationDaysPerYear','Betriebstage pro Jahr',s.operationDaysPerYear)+'</div></details>'+
      '<details><summary>Tatsächliche Lieferungen berücksichtigen</summary><p class="form-note">Nur ausdrücklich zugeordnete, bestätigte Lieferungen nach dem Bestandsstichtag. Gleichentags erfasste Lieferungen müssen bereits im gemessenen Bestand enthalten sein. Bei unklarer Reihenfolge Bestand neu messen.</p>'+
      (deliveries.length?deliveries.map(d=>'<label class="check-field"><input type="checkbox" name="deliveryId" value="'+esc(d.id)+'"'+(s.deliveryIds.includes(d.id)?' checked':'')+'> '+esc(formatDate(d.date)+' · '+formatNumber(d.kg)+' kg · '+d.reference)+'</label>').join(''):'<p class="form-note">Keine eindeutig passenden dokumentierten Lieferungen vorhanden.</p>')+
      s.deliveryIds.filter(id=>!deliveries.some(d=>d.id===id)).map(id=>'<label class="check-field"><input type="checkbox" name="deliveryId" value="'+esc(id)+'" checked> Nicht mehr verfügbare Lieferung – bitte Bestand abgleichen.</label>').join('')+
      '</details><label class="check-field"><input name="confirmed" type="checkbox"> Ich bestätige Produkt, Verbrauch, Bestand, Kapazität und Lieferannahmen. Nicht erfasste Lieferungen/Entnahmen sind berücksichtigt.</label><div class="supply-live-forecast" data-supply-preview></div><div class="commercial-form-actions"><button type="button" class="button secondary" data-supply-cancel>Abbrechen</button><button type="submit" class="button primary">Versorgungsdaten speichern</button></div><p role="status" data-supply-message></p></form></details>';
  }
  function supplyWorkspace(){
    if(localStorage.getItem('vta-workspace-mode-v01')==='demo')return;
    const page=document.querySelector('.plant-page[data-current-page="sales"]'),plant=activePlant();if(!page||!plant)return;
    const store=readStore(),customer=plantData(store,plant.id,plant).customer,offers=readOffers();
    const items=(plant.dosingSystems||[]).map((dosing,index)=>{
      const supply=supplyRecord(store,plant,dosing,index).state,deliveries=eligibleDeliveries(plant,dosing,offers);
      const forecast=calculateForecast(plant,dosing,supply,{deliveries,conflict:conflictFor(plant,dosing,index,supply,store)});
      return {dosing,index,supply,deliveries,forecast};
    });
    const signature=JSON.stringify([plant.id,isoToday(),customer,plant.tankSystems,plant.parameters?.flow,...items.map(i=>[i.dosing,i.supply,i.deliveries,i.forecast])]);
    let section=page.querySelector('#commercialSupplySection');
    if(section?.dataset.signature===signature)return;
    // Do not discard an open dirty editor on an unrelated dashboard update.
    if(section&&hasFieldEdits(section))return;
    if(section)section.remove();section=document.createElement('section');section.id='commercialSupplySection';section.className='commercial-supply-section';section.dataset.signature=signature;
    section.innerHTML='<div class="commercial-card-head"><div><p class="eyebrow">Verbrauch & Nachbestellung</p><h2>Versorgungsprognose</h2><p>Bestelltermin aus dokumentierten Beständen, realem Verbrauch und Lieferzeit. Keine Live-Messung.</p></div>'+customerChip(customer)+'</div>'+
    (items.length?'<div class="commercial-supply-list">'+items.map(({dosing,index,supply,deliveries,forecast})=>'<article class="commercial-supply-card"><h3>'+esc(dosing.productName||dosing.name||'Dosierstation '+(index+1))+'</h3><div data-supply-result>'+forecastMetrics(forecast)+'</div>'+supplyEditor(plant,dosing,index,supply,deliveries)+'</article>').join('')+'</div>':'<div class="empty-panel compact"><p>Noch keine Dosierstation vorhanden. Zuerst Dosiertechnik anlegen.</p></div>')+
    '<div class="commercial-form-actions"><button type="button" class="button secondary" data-open-dose-editor>Dosiertechnik bearbeiten</button></div>';
    const quick=page.querySelector('.sales-quick-actions');if(quick)quick.after(section);else page.prepend(section);section.querySelector('[data-open-dose-editor]')?.addEventListener('click',openDosingEditor);
    section.querySelectorAll('[data-supply-form]').forEach(form=>{
      const item=items[Number(form.dataset.index)];
      const guard=registerFieldEditor(form,{onDiscard:()=>{form.reset();visibleFields();delete form.dataset.dirty;form.querySelector('[data-supply-preview]').textContent='';form.querySelector('[data-supply-message]').textContent='';}});
      form.querySelector('[data-supply-cancel]').onclick=()=>{if(discardFieldEdits(form)){form.closest('details').open=false;section.dataset.signature='';queue();}};
      const visibleFields=()=>{const mode=form.elements.namedItem('consumptionMode').value,unit=form.elements.namedItem('doseUnit').value;form.elements.namedItem('operatingHoursPerDay').closest('label').hidden=!(mode==='demand'&&unit==='lh');form.elements.namedItem('flowM3Day').closest('label').hidden=!(mode&&mode!=='measured'&&unit==='mlm3');};
      visibleFields();
      const values=()=>{
        const data=new FormData(form),raw=Object.fromEntries(data);
        delete raw.deliveryId;
        return normalizeSupply({...item.supply,...raw,schemaVersion:2,confirmed:data.has('confirmed'),productName:item.dosing.productName||'',deliveryIds:data.getAll('deliveryId')});
      };
      const preview=()=>{const v=values();form.querySelector('[data-supply-preview]').innerHTML=forecastMetrics(calculateForecast(plant,item.dosing,v,{deliveries:item.deliveries,conflict:conflictFor(plant,item.dosing,item.index,v,readStore())}));};
      form.addEventListener('input',()=>{form.dataset.dirty='true';preview()});
      form.addEventListener('change',()=>{form.dataset.dirty='true';visibleFields();preview()});
      form.onsubmit=e=>{
        e.preventDefault();const msg=form.querySelector('[data-supply-message]'),v=values();
        if(!v.confirmed){msg.textContent='Bitte Eingaben ausdrücklich bestätigen.';return;}
        const fresh=activePlant(),d=fresh?.dosingSystems?.find(d=>d.id===item.dosing.id);
        if(!fresh||fresh.id!==plant.id||!d||d.productName!==item.dosing.productName){msg.textContent='Anlage oder Produkt hat sich geändert. Bitte neu öffnen.';return;}
        const freshIndex=fresh.dosingSystems.findIndex(x=>x.id===d.id);const f=calculateForecast(fresh,d,v,{deliveries:eligibleDeliveries(fresh,d,readOffers()),conflict:conflictFor(fresh,d,freshIndex,v,readStore())});
        if(f.errors.length){msg.textContent=f.errors.join(' · ');return;}
        try{saveSupply(fresh,d,freshIndex,v);guard.clean();delete form.dataset.dirty;section.dataset.signature='';queue();}catch{msg.textContent='Speicherung fehlgeschlagen. Eingaben bleiben geöffnet.';}
      };
    });
  }

  function openDosingEditor(){localStorage.setItem(PLANT_PAGE_KEY,'technology');const select=document.querySelector('#activePlantSelect'),plant=activePlant();if(select&&plant&&[...select.options].some(option=>option.value===String(plant.id))){select.value=String(plant.id);select.dispatchEvent(new Event('change',{bubbles:true}));setTimeout(()=>document.querySelector('#editDosing')?.click(),60)}}
  function openPlant(plantId,page='sales'){localStorage.setItem(PLANT_PAGE_KEY,page);const select=document.querySelector('#activePlantSelect');if(select&&[...select.options].some(option=>option.value===String(plantId))){select.value=String(plantId);select.dispatchEvent(new Event('change',{bubbles:true}))}else localStorage.setItem(ACTIVE_PLANT_KEY,String(plantId));document.querySelector('.commercial-notification-panel')?.remove();document.querySelector('.commercial-startup-toast')?.remove()}

  function alertMarkup(list,limit=99){return list.slice(0,limit).map(item=>`<article class="commercial-alert ${item.severity}"><h3>${esc(item.title)}</h3><p>${esc(item.detail)}</p><button type="button" class="button secondary compact" data-commercial-open-plant="${esc(item.plantId)}">Anlage öffnen</button></article>`).join('')}
  function bindAlertLinks(root){root.querySelectorAll('[data-commercial-open-plant]').forEach(button=>button.addEventListener('click',()=>openPlant(button.dataset.commercialOpenPlant,'sales')))}

  function ensureBell(){const actions=document.querySelector('.topbar-actions');if(!actions)return;let button=actions.querySelector('#commercialNotificationBell');if(!button){button=document.createElement('button');button.id='commercialNotificationBell';button.type='button';button.className='profile-button commercial-bell';button.setAttribute('aria-label','Vertriebs- und Bestellhinweise');button.innerHTML='<svg aria-hidden="true"><use href="#icon-bell"/></svg><span>Hinweise</span><b class="commercial-bell-count hidden">0</b>';button.addEventListener('click',toggleNotificationPanel);actions.prepend(button)}const list=alerts(),count=button.querySelector('.commercial-bell-count');count.textContent=String(list.length);count.classList.toggle('hidden',!list.length)}
  function toggleNotificationPanel(){const existing=document.querySelector('.commercial-notification-panel');if(existing){existing.remove();return}const list=alerts(),panel=document.createElement('aside');panel.className='commercial-notification-panel';panel.innerHTML=`<div class="commercial-notification-head"><div><p class="eyebrow">Copilot-Hinweise</p><h2>Vertrieb & Versorgung</h2></div><button type="button" class="icon-button" data-close-commercial aria-label="Schließen">×</button></div>${list.length?`<div class="commercial-alert-list">${alertMarkup(list)}</div>`:'<div class="empty-panel compact"><p>Aktuell keine kritischen Bestell- oder Kundenhinweise.</p></div>'}`;document.body.append(panel);panel.querySelector('[data-close-commercial]').addEventListener('click',()=>panel.remove());bindAlertLinks(panel)}

  function dashboardAlerts(){const dashboard=document.querySelector('#dashboard');if(!dashboard||dashboard.classList.contains('hidden'))return;const list=alerts();let section=dashboard.querySelector('#commercialDashboardAlerts');if(!list.length){section?.remove();return}const signature=list.map(item=>`${item.id}:${item.severity}:${item.detail}`).join('|');if(section?.dataset.signature===signature)return;if(section)section.remove();section=document.createElement('section');section.id='commercialDashboardAlerts';section.className='commercial-dashboard-panel';section.dataset.signature=signature;section.innerHTML=`<div class="commercial-card-head"><div><p class="eyebrow">Vertrieb & Versorgung</p><h2>Aktueller Handlungsbedarf</h2><p>Bestellprognosen und Kundenrisiken aus den Anlagenakten.</p></div><span class="customer-chip red">${list.length} Hinweis${list.length===1?'':'e'}</span></div><div class="commercial-alert-list">${alertMarkup(list,4)}</div>`;const host=dashboard.querySelector('#dashboardCommercialAlerts');if(!host)return;host.append(section);bindAlertLinks(section)}

  function appReady(){const layout=document.querySelector('.app-layout'),gate=document.querySelector('#firebaseAuthGate');return Boolean(layout&&!layout.hasAttribute('inert')&&(!gate||gate.hidden))}
  function startupNotice(){if(sessionStorage.getItem(STARTUP_SESSION_KEY)==='1')return;if(!appReady()){clearTimeout(startupRetry);startupRetry=setTimeout(startupNotice,500);return}sessionStorage.setItem(STARTUP_SESSION_KEY,'1');const list=alerts();if(!list.length)return;const toast=document.createElement('aside');toast.className='commercial-startup-toast';toast.innerHTML=`<h2>${list.length} Vertriebs- und Bestellhinweis${list.length===1?'':'e'}</h2><p>${esc(list[0].title)} · ${esc(list[0].detail)}${list.length>1?` · +${list.length-1} weitere`:''}</p><div class="commercial-startup-actions"><button type="button" class="button secondary" data-open-commercial>Hinweise öffnen</button><button type="button" class="button secondary" data-close-commercial-start>Schließen</button></div>`;document.body.append(toast);toast.querySelector('[data-open-commercial]').addEventListener('click',()=>{toast.remove();toggleNotificationPanel()});toast.querySelector('[data-close-commercial-start]').addEventListener('click',()=>toast.remove())}

  function reconcile(){installStyles();ensureBell();augmentPlantHeader();customerCard();augmentPlantList();supplyWorkspace();dashboardAlerts()}
  function queue(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;reconcile()})}

  const root=document.querySelector('#mainContent')||document.body;new MutationObserver(queue).observe(root,{childList:true,subtree:true});window.addEventListener('storage',queue);window.addEventListener('pageshow',()=>{queue();startupNotice()});window.addEventListener('abwasser:commercial-intelligence-changed',queue);window.addEventListener('vta:sales-offers-updated',queue);document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue()});installStyles();queue();startupNotice();
  globalThis.AbwasserCommercialIntelligence=Object.freeze({build:BUILD,calculateForecast,alerts,applyPlantFilter,refresh:queue,storageKey:STORE_KEY});
})();
