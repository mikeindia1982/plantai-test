import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parsePlantCsv,openXlsxZip} from '../js/plant-import-file.js';
import {suggestMapping,sheetDefaults,preparePlantImport,compactImportedPlant} from '../js/plant-import.js';

const boundaries=JSON.parse(await readFile(new URL('../assets/data/bundeslaender-vg250.geojson',import.meta.url)));
const input='Kläranlagenname;Latitude;Longitude;Kundenname;PLZ;Ort;Betreuer;Letzte_Bestellung;Klaeranlage_Email;Ansprechpartner;Telefon;Kommune_Email;Kommentar\n"Test; Nord";48,137;11,575;Muster GmbH;80331;Musterort;Test;31.12.2025;test@example.invalid;Testkontakt;012345;kommune@example.invalid;"Notiz\nzweite Zeile"\nKonflikt;52.52;13.405;;;;;;\nUngültig;999;11;;;;;;\nDublette;48.1371;11.5751;;;;;;';
const sheets=parsePlantCsv(input);sheets[0].name='Bayern - Kunden';
const config=sheets.map(s=>({enabled:true,mapping:suggestMapping(s.rows[0].values),...sheetDefaults(s.name)}));
const prepare=(extra={})=>preparePlantImport({sheets,config,plants:[],boundaries,file:'synthetisch.csv',...extra});

test('CSV quoting, automatic mapping, sheet defaults and state review',()=>{
  assert.equal(sheets[0].rows[1].values[0],'Test; Nord');
  assert.equal(config[0].state,'09');assert.equal(config[0].status,'existing');
  assert.equal(sheetDefaults('BaWue - Keine Kunden').state,'08');
  assert.equal(sheetDefaults('BaWue - Keine Kunden').status,'target');
  const results=prepare();
  assert.deepEqual(results.map(r=>r.status),['ready','review','invalid','duplicate']);
  assert.equal(results[0].plant.address.latitude,'48.137');
  assert.equal(results[0].plant.contacts.length,2);
  assert.equal(results[0].plant.importMeta.lastOrderDate,'2025-12-31');
  assert.equal(results[0].plant.operator.name,'');
  assert.equal(results[0].plant.master.notes,'Notiz\nzweite Zeile');
  assert.equal(prepare({decisions:{'0:3':'11'}})[1].plant.address.state,'Berlin');
  assert.equal(prepare({decisions:{'0:3':'11'}})[1].status,'ready');
});
test('existing plants are not merged or overwritten',()=>{
  const existing={master:{name:'Existing'},address:{latitude:'48.137',longitude:'11.575'}};
  const result=prepare({plants:[existing]});
  assert.equal(result[0].status,'duplicate');
  assert.equal(existing.master.name,'Existing');
  assert.equal(result[3].status,'duplicate');
});
test('compact import preserves provenance without fabricated transactions',()=>{
  const plant=compactImportedPlant(prepare()[0].plant,'test-id','2026-12-31T00:00:00Z');
  assert.equal(plant.importMeta.customerStatus,'existing');assert.equal(plant.importMeta.customerName,'Muster GmbH');
  assert.equal(plant.salesPipeline.activeOpportunityId,'test-id-initial');
  assert.equal(plant.salesPipeline.opportunities[0].lastOrderDate,undefined);
  assert.equal(plant.visits.length,0);assert.equal(plant.contacts[0].preferred,undefined);
});
test('ambiguous columns and damaged files fail closed',()=>{
  assert.throws(()=>prepare({config:[{...config[0],mapping:['name','name']}]}),/Spaltenzuordnung/);
  assert.throws(()=>parsePlantCsv('name;other\n"bad'),/Anführungszeichen/);
  assert.throws(()=>openXlsxZip(new Uint8Array(30).buffer),/ZIP/);
});
test('1,427 synthetic records fit compact storage with distinct GPS',()=>{
  const rows=[{number:1,values:['Name','Latitude','Longitude','Bundesland']}];
  for(let i=0;i<1427;i++)rows.push({number:i+2,values:['Testanlage '+i,String(48+(i%40)*0.004),String(11+Math.floor(i/40)*0.004),'Bayern']});
  const data=[{name:'Test',rows}];
  const result=preparePlantImport({sheets:data,config:[{enabled:true,mapping:suggestMapping(rows[0].values),state:'09',status:'target'}],plants:[],boundaries,file:'synthetic.csv'});
  assert.equal(result.filter(r=>r.status==='ready').length,1427);
  const payload=JSON.stringify(result.map((r,i)=>compactImportedPlant(r.plant,'synthetic-'+i,'2026-12-31T00:00:00Z')));
  assert.ok(payload.length<1800000);
});
test('XLSX decompression validates directory, size and CRC',async()=>{
  const bytes=await readFile(new URL('./fixtures/plant-import-synthetic.xlsx',import.meta.url));
  const zip=openXlsxZip(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  assert.match(await zip.read('xl/workbook.xml'),/Bayern - Kunden/);
  assert.match(await zip.read('xl/worksheets/sheet1.xml'),/48\.137/);
  await assert.rejects(zip.read('missing.xml'),/fehlt/);
});
