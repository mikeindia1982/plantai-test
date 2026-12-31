const MAX_FILE=10*1024*1024;
const MAX_XML=24*1024*1024;
const MAX_TOTAL=40*1024*1024;
const MAX_ROWS=10001;
const MAX_COLUMNS=128;
const MAX_SHEETS=32;
const decoder=new TextDecoder("utf-8",{fatal:true});

function check(condition,message){if(!condition)throw new Error(message);}
function textCell(value){const text=String(value??"");check(text.length<=8192,"Eine Zelle enthält mehr als 8.192 Zeichen.");return text;}

export function parsePlantCsv(input){
  const text=input.replace(/^\uFEFF/,"");
  let quote=false,counts={";":0,",":0,"\t":0};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quote&&text[i+1]==='"'){i++;continue;}quote=!quote;}
    if(!quote){if(c==="\r"||c==="\n")break;if(Object.hasOwn(counts,c))counts[c]++;}
  }
  const delimiter=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
  const rows=[];let row=[],cell="",inQuotes=false;
  const pushCell=()=>{check(row.length<MAX_COLUMNS,"Zu viele Spalten.");row.push(textCell(cell));cell="";};
  const pushRow=()=>{pushCell();if(row.some(v=>v.trim()))rows.push(row);row=[];check(rows.length<=MAX_ROWS,"Maximal 10.000 Datenzeilen pro Datei.");};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(inQuotes){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else inQuotes=false;}else cell+=c;continue;}
    if(c==='"'&&!cell){inQuotes=true;continue;}
    if(c===delimiter){pushCell();continue;}
    if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;pushRow();continue;}
    cell+=c;
    check(cell.length<=8192,"Eine Zelle enthält mehr als 8.192 Zeichen.");
  }
  check(!inQuotes,"CSV-Datei enthält nicht geschlossene Anführungszeichen.");
  if(cell||row.length)pushRow();
  check(rows.length>1,"Keine Datenzeilen gefunden.");
  return [{name:"CSV",rows:rows.map((values,index)=>({number:index+1,values})),date1904:false}];
}

export function openXlsxZip(buffer){
  const bytes=new Uint8Array(buffer),view=new DataView(buffer);
  check(bytes.length>=22&&bytes.length<=MAX_FILE,"Dateigröße oder ZIP-Format ungültig.");
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  let eocd=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){eocd=i;break;}
  check(eocd>=0,"Keine gültige XLSX-ZIP-Datei.");
  const count=u16(eocd+10),size=u32(eocd+12),offset=u32(eocd+16);
  check(u16(eocd+4)===0&&u16(eocd+6)===0&&u16(eocd+8)===count&&count<=1024&&offset+size===eocd,"Mehrteilige oder zu große ZIP-Datei.");
  let cursor=offset,total=0;const entries=new Map();
  for(let i=0;i<count;i++){
    check(cursor+46<=eocd&&u32(cursor)===0x02014b50,"Defektes ZIP-Verzeichnis.");
    const flags=u16(cursor+8),method=u16(cursor+10),compressed=u32(cursor+20),plain=u32(cursor+24);
    const nameLen=u16(cursor+28),extra=u16(cursor+30),comment=u16(cursor+32),start=u32(cursor+42);
    const next=cursor+46+nameLen+extra+comment;
    check(next<=eocd&&nameLen>0,"Defektes ZIP-Verzeichnis.");
    const name=decoder.decode(bytes.subarray(cursor+46,cursor+46+nameLen));
    check(!entries.has(name)&&!name.startsWith("/")&&!name.includes("\\")&&!name.split("/").includes(".."),"Ungültiger ZIP-Pfad.");
    check(!(flags&1)&&plain<=MAX_XML&&compressed<=MAX_FILE,"Verschlüsselte oder zu große XLSX-Datei.");
    total+=plain;check(total<=MAX_TOTAL,"Entpackte Datei überschreitet 40 MB.");
    check(start+30<=offset&&u32(start)===0x04034b50,"Defekter ZIP-Dateikopf.");
    const localName=u16(start+26),localExtra=u16(start+28),dataStart=start+30+localName+localExtra;
    check(dataStart+compressed<=offset&&u16(start+8)===method&&decoder.decode(bytes.subarray(start+30,start+30+localName))===name,"ZIP-Dateikopf stimmt nicht überein.");
    entries.set(name,{method,compressed,plain,dataStart,crc:u32(cursor+16)});cursor=next;
  }
  check(cursor===eocd,"Defektes ZIP-Verzeichnis.");
  return {has:name=>entries.has(name),async read(name){
    const e=entries.get(name);check(e,"XLSX-Bestandteil fehlt: "+name);
    const source=bytes.subarray(e.dataStart,e.dataStart+e.compressed);
    let output;
    if(e.method===0){output=source;check(e.plain===source.length,"Ungültige ZIP-Dateigröße.");}
    else if(e.method===8){
      check(typeof DecompressionStream==="function","Dieser Browser kann XLSX nicht lokal entpacken. Bitte als CSV speichern.");
      let stream;
      try{stream=new Blob([source]).stream().pipeThrough(new DecompressionStream("deflate-raw"));}catch{throw new Error("Dieser Browser unterstützt kein lokales XLSX-Entpacken. Bitte CSV verwenden.");}
      const reader=stream.getReader(),out=new Uint8Array(e.plain);let length=0;
      try{for(;;){const {done,value}=await reader.read();if(done)break;check(length+value.length<=e.plain,"XLSX-Entpackgrenze überschritten.");out.set(value,length);length+=value.length;}}catch(error){await reader.cancel().catch(()=>{});throw error;}
      check(length===e.plain,"XLSX-Dateigröße stimmt nicht überein.");output=out;
    }else throw new Error("Nicht unterstützte XLSX-Komprimierung. Bitte CSV verwenden.");
    check(crc32(output)===e.crc,"XLSX-Prüfsumme stimmt nicht überein.");
    return decoder.decode(output);
  }};
}

function crc32(bytes){let crc=-1;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
function xml(text){check(!/<!DOCTYPE|<!ENTITY/i.test(text),"XML-Deklarationen sind nicht erlaubt.");const doc=new DOMParser().parseFromString(text,"application/xml");check(!doc.getElementsByTagName("parsererror").length,"Ungültiges XLSX-XML.");return doc;}
const elements=(node,name)=>Array.from(node.getElementsByTagNameNS("*",name));
const child=(node,name)=>Array.from(node.children).find(e=>e.localName===name);
const richText=node=>elements(node,"t").map(t=>t.textContent).join("");
function sheetPath(target){
  if(target.startsWith("/"))target=target.slice(1);else target="xl/"+target;
  check(/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(target),"Nicht unterstützter Tabellenblattpfad.");return target;
}

export async function parsePlantXlsx(buffer){
  const zip=openXlsxZip(buffer);
  const book=xml(await zip.read("xl/workbook.xml")),rels=xml(await zip.read("xl/_rels/workbook.xml.rels"));
  const links=new Map(elements(rels,"Relationship").filter(r=>r.getAttribute("TargetMode")!=="External"&&r.getAttribute("Type")?.endsWith("/worksheet")).map(r=>[r.getAttribute("Id"),r.getAttribute("Target")]));
  const shared=zip.has("xl/sharedStrings.xml")?elements(xml(await zip.read("xl/sharedStrings.xml")),"si").map(s=>textCell(richText(s))):[];
  const date1904=["1","true"].includes(elements(book,"workbookPr")[0]?.getAttribute("date1904"));
  const sheets=elements(book,"sheet").filter(s=>!s.getAttribute("state")||s.getAttribute("state")==="visible");
  check(sheets.length>0&&sheets.length<=MAX_SHEETS,"Keine sichtbaren Tabellenblätter oder mehr als 32 Blätter.");
  let rowCount=0;const result=[];
  for(const sheet of sheets){
    const relationship=sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||sheet.getAttribute("r:id");
    const target=links.get(relationship);check(target,"Nicht unterstützte Tabellenblattverknüpfung.");
    const document=xml(await zip.read(sheetPath(target)));const rows=[];let formulas=0;
    for(const node of elements(document,"row")){
      const values=[];let cursor=0;
      for(const cell of Array.from(node.children).filter(c=>c.localName==="c")){
        const ref=cell.getAttribute("r")||"",letters=ref.match(/^([A-Z]+)\d+$/)?.[1];
        const index=letters?[...letters].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1:cursor;
        // Ignore formatting-only cells, including unused far-right columns.
        const v=child(cell,"v"),inline=child(cell,"is"),formula=child(cell,"f");
        if(!v&&!inline&&!formula)continue;
        check(index>=0&&index<MAX_COLUMNS,"Mehr als 128 befüllte Spalten.");
        cursor=index+1;
        if(formula){formulas++;values[index]="";continue;}
        const type=cell.getAttribute("t");let value=v?.textContent||"";
        if(type==="s"){const n=Number(value);check(Number.isInteger(n)&&n>=0&&n<shared.length,"Ungültiger Textindex.");value=shared[n];}
        else if(type==="inlineStr")value=richText(inline||cell);
        else if(type==="e")value="";
        values[index]=textCell(value);
      }
      if(values.some(v=>v?.trim())){rows.push({number:Number(node.getAttribute("r"))||rows.length+1,values});rowCount++;check(rowCount<=MAX_ROWS+MAX_SHEETS-1,"Maximal 10.000 Datenzeilen pro Datei.");}
    }
    if(rows.length>1)result.push({name:textCell(sheet.getAttribute("name")||"Tabelle"),rows,date1904,formulas});
  }
  check(result.length>0,"Keine Datenzeilen gefunden.");return result;
}

export async function readPlantImportFile(file){
  check(file.size>0&&file.size<=MAX_FILE,"Bitte eine Datei bis 10 MB auswählen.");
  if(/\.xlsx$/i.test(file.name))return parsePlantXlsx(await file.arrayBuffer());
  if(/\.csv$/i.test(file.name)){
    const bytes=await file.arrayBuffer();let text;
    try{text=decoder.decode(bytes);}catch{text=new TextDecoder("windows-1252").decode(bytes);}
    return parsePlantCsv(text);
  }
  throw new Error("Bitte eine .xlsx- oder .csv-Datei auswählen.");
}
