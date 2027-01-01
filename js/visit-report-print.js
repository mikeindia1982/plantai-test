// R69: self-contained print document for an approved local report revision.
// No external requests, no automatic document storage, no customer transmission.
const clean=value=>String(value??'').trim();
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function dateLabel(value){
  const text=clean(value);
  if(/^\d{4}-\d{2}-\d{2}$/.test(text))return text.split('-').reverse().join('.');
  const d=new Date(text);
  return text&&Number.isFinite(d.getTime())?d.toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'}):text;
}
// Only local raster data references. In particular, do not embed remote URLs,
// HTML, SVG or other active content from old or imported data.
const safePhoto=value=>typeof value==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/i.test(value);
export function buildVisitReportPrintHtml(report,visit,{plantId,scope}={}){
  if(!['production','demo'].includes(scope)||!plantId||!visit?.id||report?.plantId!==plantId||report?.visitId!==visit.id||report.status!=='approved'||!Number.isSafeInteger(report.revision)||report.revision<1||!Array.isArray(report.sections))return {error:'Keine passende freigegebene Berichtsfassung verfügbar.'};
  const title=clean(report.title)||'Besuchsbericht';
  const sections=report.sections.map(section=>({title:clean(section?.title)||'Abschnitt',text:clean(section?.text)})).filter(section=>section.text);
  const fields=[
    ['Anlage',clean(report.plantName)||'Unbenannte Anlage'],
    ['Anlagennummer',clean(report.plantNumber)],
    ['Betreiber',clean(report.operator)],
    ['Besuchsdatum',dateLabel(report.visitDate)],
    ['Ansprechpartner',clean(report.contact)],
    ['Mitarbeiter',clean(report.employee)],
    ['Gespeichert am',dateLabel(report.updatedAt)],
    ['Referenz',clean(report.id)]
  ].filter(([,value])=>value);
  const ids=[...new Set(Array.isArray(report.photoIds)?report.photoIds.filter(id=>typeof id==='string'&&id):[])];
  const photos=ids.map((id,index)=>{
    const photo=Array.isArray(visit.photos)?visit.photos.find(item=>item?.id===id):null;
    const name=clean(photo?.name)||'Foto '+(index+1);
    return safePhoto(photo?.dataUrl)?'<figure><img alt="'+esc(name)+'" src="'+esc(photo.dataUrl)+'"><figcaption>'+esc(name)+'</figcaption></figure>':'<figure class="missing"><figcaption>'+esc(name)+' – lokal nicht verfügbar oder nicht als unterstütztes Bild darstellbar.</figcaption></figure>';
  });
  const demo=scope==='demo';
  const html='<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
    '<title>'+esc(title+' – '+(clean(report.plantName)||'Anlage')+' – Revision '+report.revision)+'</title>'+
    '<style>'+
    '*{box-sizing:border-box}html{font-family:Arial,Helvetica,sans-serif;color:#142a3b;background:#e8eef2}body{margin:0}.toolbar{max-width:210mm;margin:16px auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;background:#fff;border-radius:10px;font-size:14px}.toolbar p{margin:0;line-height:1.45}.toolbar button{font:inherit;font-weight:bold;white-space:nowrap;padding:12px 16px;border:0;border-radius:6px;color:white;background:#075788;cursor:pointer}.paper{width:min(210mm,100%);min-height:297mm;margin:0 auto 24px;padding:16mm 18mm;background:#fff;box-shadow:0 10px 24px #172a3b18;font-size:11pt;line-height:1.5;overflow-wrap:anywhere}.masthead{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #006ca0;padding-bottom:8px;align-items:baseline;color:#173c57}.brand{font-size:20pt;font-weight:bold;letter-spacing:-.4px}.revision{font-size:10pt;font-weight:bold}.demo{border:2px solid #9a5b08;color:#783e00;font-weight:bold;padding:10px;margin:12px 0}.notice{font-size:9pt;color:#405563;margin:12px 0}.paper h1{font-size:22pt;line-height:1.2;margin:16px 0;color:#153a55}.meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-top:1px solid #c2d0db;margin:0 0 20px;gap:0 18px}.meta>div{border-bottom:1px solid #d5dee5;padding:7px 0;break-inside:avoid}.meta dt{font-size:9pt;color:#4a6273}.meta dd{font-weight:bold;margin:0;white-space:pre-wrap}.section{margin:18px 0}.paper h2{color:#16577f;font-size:13pt;margin:0 0 6px;border-bottom:1px solid #d5dee5;padding-bottom:4px;break-after:avoid;page-break-after:avoid}.section p{white-space:pre-wrap;margin:0;orphans:3;widows:3}.photos figure{margin:12px 0;break-inside:avoid;page-break-inside:avoid}.photos img{display:block;max-width:100%;max-height:120mm;object-fit:contain;margin:0 auto}.photos figcaption{font-size:9pt;color:#435765}.photos .missing{border:1px dashed #7b8d99;padding:8px}.footer{border-top:1px solid #c2d0db;padding-top:8px;margin-top:24px;color:#405563;font-size:9pt;break-inside:avoid}@media(max-width:600px){.paper{padding:18px;min-height:0}.toolbar{margin:8px;flex-wrap:wrap}.meta{grid-template-columns:1fr}}@page{size:A4;margin:16mm 18mm}@media print{html,body{background:white;margin:0;padding:0}.toolbar{display:none!important}.paper{margin:0;padding:0;min-height:0;width:auto;box-shadow:none}.meta{grid-template-columns:repeat(2,minmax(0,1fr))}.paper h1{break-after:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'+
    '</style></head><body><aside class="toolbar" aria-label="Druckoptionen"><p>Im Druckdialog kann die Berichtsfassung als PDF gesichert werden.</p><button type="button" id="printReport" onclick="window.print()">Drucken / PDF sichern</button></aside>'+
    '<main class="paper" data-report-revision="'+report.revision+'"><header class="masthead"><span class="brand">PlantAI</span><span class="revision">Revision '+report.revision+'</span></header>'+
    (demo?'<p class="demo" data-demo-report>TEST-/DEMO-DATEN – nicht zur Kundenweitergabe</p>':'')+
    '<p class="notice">Gespeicherte Berichtsfassung · Interne Inhalte vor Weitergabe prüfen.</p><h1>'+esc(title)+'</h1><dl class="meta">'+fields.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'+
    (sections.length?sections.map(section=>'<section class="section"><h2>'+esc(section.title)+'</h2><p>'+esc(section.text)+'</p></section>').join(''):'<p>Keine zusätzlichen Berichtsinhalte erfasst.</p>')+
    (photos.length?'<section class="photos"><h2>Fotodokumentation</h2>'+photos.join('')+'</section>':'')+
    '<footer class="footer">Freigegebene lokale Fassung · Revision '+report.revision+' · Anlagen- und Besuchsbezug: '+esc(report.plantId)+' / '+esc(report.visitId)+'</footer></main></body></html>';
  return {html};
}
