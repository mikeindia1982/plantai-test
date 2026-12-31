import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildCatalog,validateCatalog,planCatalog,applyCatalogPlan,fetchCatalog} from '../js/plant-catalog.js';

const example={master:{name:'Fiktive KA A',type:'municipal',capacityPE:'5000',notes:'privat'},address:{street:'Musterweg',city:'Musterort',postalCode:'12345',country:'Deutschland',state:'Brandenburg',latitude:'52.9',longitude:'13.1'},operator:{name:'Demo Verband',customerNumber:'intern'},contacts:[{name:'privat',email:'private@example.invalid'}],importMeta:{externalId:'ID-A',representative:'privat',lastOrderDate:'2026-10-01',customerStatus:'existing'}};
const version=async (v=1,record=example)=>buildCatalog([record],v,{kind:'synthetic'});
const now='2026-12-31T12:00:00Z';
const apply=(c,plants=[],rows=planCatalog(c,plants))=>applyCatalogPlan(c,plants,rows,now);

test('Excel/CSV projection excludes personal and commercial fields, stable IDs and version',async()=>{
  const a=await version(),b=await version(2,{...example,master:{...example.master,name:'Fiktive KA A neu'}});
  assert.equal(a.entries[0].id,b.entries[0].id);
  assert.deepEqual(Object.keys(a.entries[0]).sort(),['address','id','master','operator']);
  assert.doesNotMatch(JSON.stringify(a),/privat|customerNumber|lastOrderDate|ID-A|representative/);
  const draft=await buildCatalog([example],1);
  assert.throws(()=>validateCatalog(draft),/Datenfreigabe/);
  assert.equal(validateCatalog(draft,{allowDraft:true}),draft);
});
test('catalog rejects invalid versions, extra fields, duplicate IDs and proximity duplicates',async()=>{
  const a=await version(),e=a.entries[0];
  for(const entry of [{...e,contacts:[]},{...e,master:{...e.master,notes:'x'}},{...e,address:{...e.address,latitude:'999'}}]){
    assert.throws(()=>validateCatalog({...a,entries:[entry]}));
  }
  assert.throws(()=>validateCatalog({...a,version:0}));
  assert.throws(()=>validateCatalog({...a,entries:[e,e]}),/doppelt/);
  assert.throws(()=>validateCatalog({...a,entries:[e,{...e,id:'ka-'+'1'.repeat(24)}]}),/Dublette/);
});
test('region filter, import is additive and idempotent; legacy duplicates are never merged',async()=>{
  const a=await version(),legacy={id:'legacy',master:{name:'Andere Anlage',notes:'lokal'},address:{latitude:'52.9',longitude:'13.1'},visits:[{id:'v'}]};
  assert.equal(planCatalog(a,[],{region:'11'}).length,0);
  assert.equal(planCatalog(a,[],{region:'12'})[0].status,'new');
  assert.equal(planCatalog(a,[legacy])[0].status,'duplicate');
  assert.deepEqual(apply(a,[legacy]),[legacy]);
  const plants=apply(a);
  assert.equal(plants.length,1);assert.equal(plants[0].catalogMeta.id,a.entries[0].id);
  assert.equal(planCatalog(a,plants)[0].status,'unchanged');
  assert.deepEqual(apply(a,plants),plants);
});
test('versioned update preserves ID, notes, visits, contacts, tasks, offers, and local fields',async()=>{
  const a=await version(),b=await version(2,{...example,master:{...example.master,capacityPE:'7000'}});
  const plants=apply(a);
  Object.assign(plants[0],{visits:[{id:'v',notes:'Besuch'}],contacts:[{name:'Kontakt'}],actions:[{title:'Aufgabe'}],productRequests:[{id:'order'}],communications:[{id:'call'}]});
  plants[0].master.notes='Meine Notiz';
  plants[0].operator.customerNumber='privat';
  plants[0].address.city='Lokal korrigiert';
  const original=structuredClone(plants);
  assert.equal(planCatalog(b,plants)[0].status,'update');
  const next=apply(b,plants);
  assert.deepEqual(plants,original);
  assert.equal(next[0].id,original[0].id);
  assert.equal(next[0].master.capacityPE,'7000');
  assert.equal(next[0].catalogMeta.version,2);
  assert.equal(next[0].address.city,'Lokal korrigiert');
  assert.equal(next[0].master.notes,'Meine Notiz');
  for(const field of ['visits','contacts','actions','productRequests','communications','operator'])assert.deepEqual(next[0][field],original[0][field]);
  assert.equal(planCatalog(a,next)[0].status,'conflict');
});
test('local edits, changed same version, empty data and stale approvals block writes',async()=>{
  const a=await version(),b=await version(2,{...example,master:{...example.master,capacityPE:'7000'}});
  const plants=apply(a),approved=planCatalog(b,plants);
  plants[0].master.capacityPE='6000';
  assert.equal(planCatalog(b,plants)[0].status,'conflict');
  assert.throws(()=>apply(b,plants,approved),/geändert/);
  assert.deepEqual(apply(b,plants),plants);
  const c=await version(1,{...example,master:{...example.master,capacityPE:'7000'}});
  assert.equal(planCatalog(c,plants)[0].status,'conflict');
  const d=await version(2,{...example,master:{...example.master,capacityPE:''}});
  assert.equal(planCatalog(d,plants)[0].status,'conflict');
});
test('published catalog is synthetic, fixed same origin URL and bundled offline',async()=>{
  const c=JSON.parse(await readFile(new URL('../assets/data/plant-catalog.json',import.meta.url)));
  assert.equal(validateCatalog(c).kind,'synthetic');
  assert.ok(c.entries.every(e=>e.master.name.startsWith('Demo ')));
  assert.deepEqual(await fetchCatalog(async(path,options)=>{assert.equal(path,'./assets/data/plant-catalog.json');assert.equal(options.credentials,'same-origin');return new Response(JSON.stringify(c));}),c);
  await assert.rejects(fetchCatalog(async()=>new Response('bad')), /JSON/);
  await assert.rejects(fetchCatalog(async()=>new Response(JSON.stringify({...c,kind:'draft'}))),/Datenfreigabe/);
  const worker=await readFile(new URL('../service-worker.js',import.meta.url),'utf8');
  assert.match(worker,/\.\/assets\/data\/plant-catalog\.json/);
  assert.match(worker,/\.\/js\/plant-catalog-ui\.js/);
});
test('1,427 synthetic catalog entries remain compact enough for bounded storage',async()=>{
  const records=Array.from({length:1427},(_,i)=>({master:{name:'Demo Kataloganlage '+i,type:'municipal',capacityPE:'5000'},address:{country:'Deutschland',state:'Bayern',city:'Musterort '+i,latitude:String(48+(i%40)*0.004),longitude:String(11+Math.floor(i/40)*0.004)},operator:{name:'Demo Verband '+i},importMeta:{externalId:'synthetic-'+i}}));
  const c=await buildCatalog(records,1,{kind:'synthetic'});
  const next=apply(c);
  assert.equal(next.length,1427);
  assert.ok(JSON.stringify(next).length<1800000);
});
