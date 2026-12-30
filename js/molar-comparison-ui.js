import {molarComparison,phosphorusPlan,argumentation,normalizeMolarState} from './molar-comparison-core.js';
import {chemicalProducts} from './product-dosing-profiles.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>typeof n==='number'&&Number.isFinite(n)?new Intl.NumberFormat('de-DE',{maximumFractionDigits:d}).format(n):'–';
const field=(name,label,value,unit='',type='text',list='')=>'<label class="field-label">'+esc(label)+'<div class="input-row"><input name="'+esc(name)+'" type="'+type+'" '+(type==='text'?'inputmode="decimal" ':'')+(list?'list="'+list+'" ':'')+'value="'+esc(value)+'">'+(unit?'<span class="unit">'+esc(unit)+'</span>':'')+'</div></label>';
const select=(name,label,value,options)=>'<label class="field-label">'+esc(label)+'<select name="'+name+'">'+options.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>';
const q=(label,v,unit='',d=2)=>typeof v==='number'&&Number.isFinite(v)?'<div><dt>'+esc(label)+'</dt><dd>'+fmt(v,d)+' '+esc(unit)+'</dd></div>':'';
function productFields(prefix,p){
  const f=(key,label,unit='',type='text',list='')=>field(prefix+'.'+key,label,p[key],unit,type,list);
  return '<fieldset><legend>'+ (prefix==='current'?'Aktuelles Produkt':'Alternativprodukt')+'</legend><div class="fields">'+f('name','Produktname','','search','molar-products')+
    select(prefix+'.basis','Deklarationsbasis',p.basis,[['ws','Wirksubstanz mol/kg'],['metal','Elementares Fe / Al'],['fecl3','FeCl₃ (wasserfrei berechnet)'],['al2o3','Al₂O₃ (Deklarationsbasis)']])+
    '<div data-ws-basis="ws">'+f('ws','Wirksubstanz','mol/kg')+'</div><div data-ws-basis="metal">'+f('fe','Elementares Fe','Gew.-%')+f('al','Elementares Al','Gew.-%')+'</div><div data-ws-basis="fecl3 al2o3">'+f('content','Deklarierter Salz-/Oxidgehalt','Gew.-%')+'</div></div>'+
    '<details><summary>Optionale Preis- und Dosierdaten</summary><div class="fields">'+f('price','Interner Preis','€/kg')+f('density','Dichte','kg/L')+f('hours','Aktive Dosierzeit','h/d')+'</div></details><p data-ws-value="'+prefix+'" class="form-note"></p></fieldset>';
}
export function renderMolarComparison(value,plant){
  const s=normalizeMolarState(value,plant),p=s.phosphorus;
  const products=(()=>{try{return chemicalProducts()}catch{return []}})();
  const names=[...new Set(products.map(product=>String(product.name||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de'));
  const f=(key,label,unit='')=>field('phosphorus.'+key,label,p[key],unit);
  return '<section data-molar-comparison class="fracht-molar-comparison"><div class="section-heading"><div><h2>Fällmittelvergleich – molare Wirksubstanz</h2><p class="form-note">0 &lt; WS ≤ 4 mol Metall/kg Handelsprodukt. Produktangaben anhand aktueller Datenblätter bestätigen. Gleiche Stoffmenge bedeutet nicht automatisch gleiche Prozesswirkung.</p></div></div>'+
    '<datalist id="molar-products">'+names.map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist>'+
    '<div class="fields">'+select('mode','Berechnung',s.mode,[['quick','Schnellvergleich'],['detail','Detailberechnung – P-Bilanz']])+'</div><div class="fields">'+productFields('current',s.current)+productFields('alternative',s.alternative)+'</div>'+
    '<div class="fields">'+field('consumption','Bisheriger Handelsproduktverbrauch (optional)',s.consumption)+select('unit','Einheit',s.unit,[['kg/d','kg/d'],['t/a','t/a']])+'</div>'+
    '<details data-molar-detail '+(s.mode==='detail'?'open':'')+'><summary>Detaildaten zur Phosphorbilanz</summary><p class="form-note">Vorbelegte Anlagenwerte sind historische Angaben. Aktualität prüfen und bestätigen. Nichtchemische Netto-P-Elimination ist ausdrücklich anzugeben; unbekannt bleibt leer. Fe/Al-Molverhältnis β ist nicht die Wirksubstanz.</p><div class="fields">'+
    select('phosphorus.inletMode','P-Zulaufbasis',p.inletMode,[['concentration','Zulaufkonzentration × Durchfluss'],['load','Direkte P-Zulauffracht']])+f('inletFlow','Zulaufmenge','m³/d')+
    select('phosphorus.equalFlow','Zu- und Ablaufmenge',p.equalFlow,[['','Ablaufmenge separat angeben'],['yes','Gleiche Mengen ausdrücklich annehmen']])+f('outletFlow','Ablaufmenge','m³/d')+
    '<div data-inlet-mode="concentration">'+f('inletConcentration','Pges Zulauf','mg P/L')+'</div><div data-inlet-mode="load">'+f('inletLoad','Pges Zulauffracht','kg P/d')+'</div>'+
    f('actual','Aktueller Pges Ablauf','mg P/L')+f('limit','Überwachungswert (optional)','mg P/L')+f('target','Betriebliches P-Ziel','mg P/L')+f('nonchemical','Geschätzte nichtchemische Netto-P-Elimination','kg P/d')+f('beta','Gemeinsamer Ansatz β','mol Metall/mol P')+'</div><p class="form-note">Rechnerisches Szenario, keine automatische Dosierfreigabe. Unbekannte nichtchemische P-Elimination durch getrennte Szenarien untersuchen.</p></details>'+
    '<section data-molar-result aria-live="polite"></section><details><summary>Optionale Verkaufsargumentation</summary><p class="form-note">Nur positive rechnerische Potenziale. Keine Produktpreise oder absoluten Einsparbeträge im Argument. Text vor Verwendung prüfen.</p>'+
    '<label class="check-field"><input type="checkbox" name="massArgument" '+(s.massArgument?'checked':'')+'> Mengenpotenzial</label><label class="check-field"><input type="checkbox" name="costArgument" '+(s.costArgument?'checked':'')+'> Kostenpotenzial</label>'+
    '<textarea data-molar-argument readonly rows="4" aria-label="Optionale Verkaufsargumentation"></textarea><button type="button" class="button secondary" data-molar-copy>Argumentation kopieren</button><p class="form-note" data-molar-message role="status"></p></details><p class="form-note">Speichern / Laden über die bestehenden Schaltflächen des Frachtbilanzmoduls. Keine automatische Angebotsübertragung.</p></section>';
}
export function molarResultMarkup(s){
  const r=molarComparison(s),p=s.mode==='detail'?phosphorusPlan(s):null;
  const percent=(name,n)=>q(name,n,'%');
  const unit=r.unit==='t/a'?'€/a':'€/d';
  const results='<h3>Vergleich bei gleicher molarer Wirksubstanzfracht</h3>'+(r.ratio===null?'<p>Für den Vergleich zwei gültige Wirksubstanzen angeben.</p>':'<dl>'+
    q('WS aktuell',r.current?.ws,'mol/kg',3)+q('WS alternativ',r.alternative?.ws,'mol/kg',3)+percent(r.massSaving>=0?'Rechnerisch geringerer Mengenbedarf':'Rechnerisch höherer Mengenbedarf',Math.abs(r.massSaving))+q('Istmenge',r.oldMass,r.unit)+q('Äquivalente Alternativmenge',r.equivalent,r.unit)+
    (r.costSaving!==null?percent(r.costSaving>=0?'Rechnerisch geringere Fällmittelkosten':'Rechnerisch höhere Fällmittelkosten',Math.abs(r.costSaving)):'')+
    q('Fällmittelkosten aktuell (intern)',r.oldCost,unit)+q('Fällmittelkosten alternativ (intern)',r.newCost,unit)+q('Preisgleichheit Alternative (intern)',r.breakEven,'€/kg',3)+'</dl>')+
    '<p class="form-note">Mengen- und Kostenvergleich auf gleicher molarer Metallfracht. Unterschiedliche Wirksamkeit, Nebenreaktionen und sonstige Kosten sind nicht bewertet. Im Labor- und Betriebsversuch nachweisen.</p>';
  if(!p)return results;
  const plan=(label,d)=>d?'<h4>'+label+'</h4><dl>'+q('Handelsproduktbedarf',d.kg,'kg/d')+q('Produktvolumen',d.litres,'L/d')+q('Dosierstrom (aktive Zeit)',d.litresHour,'L/h')+q('Elementares Fe',d.feKg,'kg/d')+q('Elementares Al',d.alKg,'kg/d')+q('Fällmittelkosten (intern)',d.cost,'€/d')+'</dl>':'';
  return results+'<h3>Detailberechnung – chemischer P-Bedarf</h3>'+
    (p.errors.length?'<p class="warning" role="alert">'+p.errors.map(esc).join(' · ')+'</p>':'')+
    (p.warnings.length?'<p class="form-note">'+p.warnings.map(esc).join(' · ')+'</p>':'')+
    '<dl>'+q('P-Zulauffracht',p.inletLoad,'kg P/d')+q('Tatsächliche P-Ablauffracht',p.actualLoad,'kg P/d')+q('Ziel-Ablauffracht',p.targetLoad,'kg P/d')+q('Chemisch zu eliminierende P-Fracht',p.chemicalLoad,'kg P/d')+q('Molare Metallfracht',p.molPerDay,'mol/d')+q('Elementares Fe je kg P (reine Fe-Basis)',p.feKgPerKgP,'kg Fe/kg P',3)+q('Elementares Al je kg P (reine Al-Basis)',p.alKgPerKgP,'kg Al/kg P',3)+'</dl>'+
    plan('Theoretischer Bedarf – aktuelles Produkt',p.current)+plan('Theoretischer Bedarf – alternatives Produkt',p.alternative)+
    (p.current&&s.unit==='kg/d'&&r.oldMass!==null?'<dl>'+q('Ist minus modellierter Bedarf',r.oldMass-p.current.kg,'kg/d')+'</dl><p class="form-note">Abweichung gegenüber Modellannahmen; kein Nachweis einer Überdosierung.</p>':'');
}
export function bindMolarComparison(root,s){
  if(!root)return;
  const update=()=>{
    for(const prefix of ['current','alternative']){
      const selected=s[prefix].basis;
      root.querySelectorAll('[data-ws-basis]').forEach(node=>{
        if(!node.closest('fieldset')?.querySelector('[name="'+prefix+'.basis"]'))return;
        node.hidden=!node.dataset.wsBasis.split(' ').includes(selected);
      });
    }
    const result=molarComparison(s);
    for(const prefix of ['current','alternative'])root.querySelector('[data-ws-value="'+prefix+'"]').textContent=result[prefix]?'Wirksubstanz: '+fmt(result[prefix].ws,3)+' mol/kg':'Wirksubstanz fehlt oder liegt außerhalb des Bereichs > 0 bis 4 mol/kg.';
    root.querySelector('[data-molar-detail]').hidden=s.mode!=='detail';
    root.querySelectorAll('[data-inlet-mode]').forEach(el=>{el.hidden=el.dataset.inletMode!==s.phosphorus.inletMode});
    root.querySelector('[name="phosphorus.outletFlow"]').disabled=s.phosphorus.equalFlow==='yes';
    root.querySelector('[data-molar-result]').innerHTML=molarResultMarkup(s);
    root.querySelector('[data-molar-argument]').value=argumentation(result,{mass:s.massArgument,cost:s.costArgument});
  };
  const change=event=>{
    const el=event.target;
    if(!el.name)return;
    const [group,key]=el.name.split('.');
    const value=el.type==='checkbox'?el.checked:el.value;
    if(key&&['current','alternative','phosphorus'].includes(group))s[group][key]=value;
    else if(['mode','consumption','unit','massArgument','costArgument'].includes(group))s[group]=value;
    if(group==='mode'&&value==='detail')root.querySelector('[data-molar-detail]').open=true;
    update();
  };
  root.addEventListener('input',change);
  root.addEventListener('change',change);
  root.querySelector('[data-molar-copy]').onclick=async()=>{
    const value=root.querySelector('[data-molar-argument]').value,message=root.querySelector('[data-molar-message]');
    if(!value){message.textContent='Kein ausgewähltes positives Potenzial vorhanden.';return;}
    try{await navigator.clipboard.writeText(value);message.textContent='Argumentation kopiert.'}catch{message.textContent='Bitte Text manuell kopieren.'}
  };
  update();
}
