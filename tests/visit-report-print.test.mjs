import test from 'node:test';
import assert from 'node:assert/strict';
import {buildVisitReportPrintHtml} from '../js/visit-report-print.js';

const raster='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0ioAAAAASUVORK5CYII=';
const report={id:'report-v',plantId:'A',visitId:'V',type:'visit-report',title:'Bericht <Probe>',status:'approved',revision:3,plantName:'Anlage A',plantNumber:'4711',operator:'Zweckverband A',visitDate:'2026-12-30',updatedAt:'2027-01-01T10:00:00Z',employee:'Test',contact:'Betriebsleitung',sections:[{title:'Feststellungen',text:'Pges < 1 mg/l & weitere Werte\nNeue Zeile'}],photoIds:['approved','missing','approved','remote','svg']};
const visit={id:'V',initialSituation:'Nicht freigegebene Besuchsdaten',photos:[{id:'approved',name:'Probe.png',dataUrl:raster},{id:'other',name:'Nicht zugeordnet.png',dataUrl:raster},{id:'remote',name:'Remote',dataUrl:'https://example.invalid/evil.png'},{id:'svg',name:'SVG',dataUrl:'data:image/svg+xml;base64,PHN2Zz4='}]};
const options={plantId:'A',scope:'demo'};

test('R69 print document carries exact approved report revision and association, and explicitly marks demo data',()=>{
  const {html,error}=buildVisitReportPrintHtml(report,visit,options);
  assert.equal(error,undefined);
  for(const text of ['Anlage A','4711','Zweckverband A','30.12.2026','Betriebsleitung','Test','Revision 3','TEST-/DEMO-DATEN','A / V','Bericht &lt;Probe&gt;','Pges &lt; 1 mg/l &amp; weitere Werte\nNeue Zeile','@page{size:A4','window.print()'])assert.ok(html.includes(text),text);
  assert.ok(!html.includes(visit.initialSituation));
  assert.ok(!buildVisitReportPrintHtml(report,visit,{...options,scope:'production'}).html.includes('TEST-/DEMO-DATEN'));
});

test('R69 print document escapes report text and includes only approved local raster references',()=>{
  const patched={...report,title:'<script>alert(1)</script>',sections:[{title:'<img src=x onerror=alert(1)>',text:'</p><script>bad()</script>'}]};
  const {html}=buildVisitReportPrintHtml(patched,visit,options);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;'));
  assert.ok(!html.includes('<script>bad()'));
  assert.equal((html.match(/<img alt=/g)||[]).length,1);
  assert.ok(html.includes(raster));
  assert.ok(!html.includes('Nicht zugeordnet.png'));
  assert.ok(!html.includes('https://example.invalid'));
  assert.ok(!html.includes('data:image/svg+xml;base64,'));
  assert.equal((html.match(/lokal nicht verfügbar/g)||[]).length,3);
  assert.ok(html.includes("default-src 'none'"));
});

test('R69 refuses draft, malformed revision, wrong plant or visit and unsupported workspace',()=>{
  for(const [r,v,o] of [
    [{...report,status:'draft'},visit,options],
    [{...report,revision:0},visit,options],
    [{...report,revision:'3'},visit,options],
    [{...report,sections:null},visit,options],
    [report,{...visit,id:'other'},options],
    [report,visit,{...options,plantId:'B'}],
    [report,visit,{...options,scope:'storage-test'}],
    [report,visit,{...options,scope:''}]
  ]){const result=buildVisitReportPrintHtml(r,v,o);assert.ok(result.error);assert.equal(result.html,undefined);}
});
