import {readFile, writeFile, stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {validateCatalog} from '../js/plant-catalog.js';

const raw=process.env.PLANTAI_PREVIEW_ORIGIN;
let target;
try{target=new URL(raw);}catch{throw Error('An explicit dedicated HTTPS origin is required.');}
if(target.protocol!=='https:'||raw!==target.origin||target.origin==='https://mikeindia1982.github.io'||target.username||target.password||target.hostname==='localhost')
  throw Error('Refusing shared or invalid preview origin.');
const out=path.resolve(process.env.PLANTAI_BUILD_DIR||'_r44-preview');
if(await stat(out).then(()=>true,()=>false))throw Error('Output must not exist.');
const catalog=validateCatalog(JSON.parse(await readFile('assets/data/plant-catalog.json','utf8')));
if(catalog.kind!=='synthetic'||catalog.entries.some(e=>!e.master.name.startsWith('Demo ')))throw Error('Only synthetic catalog data allowed.');
const result=spawnSync(process.execPath,['scripts/build-test-pwa.mjs'],{stdio:'inherit',env:{...process.env,PLANTAI_BUILD_DIR:out}});
if(result.status!==0)throw Error('Base test build failed.');
const htmlFile=path.join(out,'index.html');
let html=await readFile(htmlFile,'utf8');
const scripts=html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi)||[];
if(scripts.length!==27||!scripts.some(s=>s.includes('js/app.js?'))||!scripts.some(s=>s.includes('js/plant-runtime-gate.js')))throw Error('Unexpected HTML scripts; review preview gate. Found '+scripts.length);
const anchor='<!-- R44_PREVIEW_GATED_SCRIPTS -->';
html=html.replace(scripts[0],anchor);
for(const s of scripts.slice(1))html=html.replace(s,'');
const escaped=JSON.stringify(scripts.join('\n')).replaceAll('<','\\u003c');
const bootstrap=`<script>
(()=>{
  const deny=()=>{document.body.replaceChildren(Object.assign(document.createElement('p'),{textContent:'PlantAI R44 Test: Start gesperrt. Dedizierte Testadresse oder Browserspeicher prüfen.'}));};
  if(location.origin!==${JSON.stringify(target.origin)}||!['/','/index.html'].includes(location.pathname)){deny();return;}
  try{
    const marker='plantai-r44-preview-v1';
    if(localStorage.getItem(marker)!=='yes'){
      if(localStorage.length!==0){deny();return;}
      localStorage.setItem(marker,'yes');
    }
    localStorage.setItem('vta-workspace-mode-v01','demo');
    document.documentElement.dataset.r44StorageTest='true';
    document.documentElement.dataset.r44HostedPreview='true';
    window.PlantAIPlantView={read:()=>[],ready:false};
  }catch{deny();return;}
  document.write(${escaped});
})();
</script>`;
html=html.replace(anchor,bootstrap).replace('PlantAI by VTA – Testversion','PlantAI – R44 Speichertest').replace('content="PlantAI Test"','content="PlantAI R44"');
await writeFile(htmlFile,html);
const appFile=path.join(out,'js/app.js');
let app=await readFile(appFile,'utf8');
const scopeLine='const r44Scope=r44RuntimeTest?(new URLSearchParams(location.search).get("r44-scope")||STORAGE_TEST_SCOPE):null;';
if(!app.includes(scopeLine))throw Error('Scope guard mismatch.');
app=app.replace(scopeLine,'const r44Scope=r44RuntimeTest?STORAGE_TEST_SCOPE:null;');
await writeFile(appFile,app);
const workerFile=path.join(out,'service-worker.js');
const worker=await readFile(workerFile,'utf8');
if(!worker.includes("const CACHE_PREFIX='plantai-test-';"))throw Error('Unexpected cache configuration.');
const cacheVersion=createHash('sha256').update(html).update(app).digest('hex').slice(0,16);
await writeFile(workerFile,worker.replace("const CACHE_PREFIX='plantai-test-';","const CACHE_PREFIX='plantai-r44-preview-';").replace(/const CACHE=.*?;/,`const CACHE=\`\${CACHE_PREFIX}${cacheVersion}\`;`));
const manifestFile=path.join(out,'manifest.webmanifest');
const manifest=JSON.parse(await readFile(manifestFile,'utf8'));
Object.assign(manifest,{name:'PlantAI R44 – Speichertest',short_name:'PlantAI R44'});
await writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n');
console.log('R44 preview build is locked to '+target.origin+' (root path only; no deployment performed).');
