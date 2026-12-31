import {cp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {validateCatalog} from '../js/plant-catalog.js';

const output=path.resolve(process.env.PLANTAI_BUILD_DIR||'_site');
const config=await readFile('js/firebase-config.js','utf8');
const html=await readFile('index.html','utf8');
const worker=await readFile('service-worker.js','utf8');
const manifest=JSON.parse(await readFile('manifest.webmanifest','utf8'));
if(!/export const FIREBASE_ENABLED=false;/.test(config)||!/firebaseConfig=Object\.freeze\(\{\}\)/.test(config))
  throw new Error('Test build requires disabled Firebase and an empty configuration.');
if(/<script[^>]+src="js\/firebase-(?:plant-migration|task-sync|task-global-view|task-assignment-ui)/.test(html))
  throw new Error('Test build must not load Firebase write modules.');
if(!worker.includes("const CACHE_PREFIX='plantai-test-';")||manifest.id!=='./'||manifest.scope!=='./')
  throw new Error('Test PWA identity is not configured.');

const catalog=validateCatalog(JSON.parse(await readFile('assets/data/plant-catalog.json','utf8')));
if(catalog.entries.some(entry=>!entry.master.name.startsWith('Demo ')))throw new Error('Public test catalog requires synthetic Demo entries.');

await mkdir(output);
for(const entry of await readdir('.',{withFileTypes:true})){
  if(entry.isFile()&&(/\.(?:html|css|webmanifest|png|webp|svg|ico)$/.test(entry.name)||entry.name==='service-worker.js'))
    await cp(entry.name,path.join(output,entry.name));
}
const excluded=new Set(['firebase-auth-live.js','firebase-plant-migration.js','firebase-task-sync.js','firebase-task-global-view.js','firebase-task-assignment-ui.js']);
for(const directory of ['js','assets','images','products']){
  await cp(directory,path.join(output,directory),{recursive:true,filter:source=>!excluded.has(path.basename(source))});
}
await writeFile(path.join(output,'.nojekyll'),'');
console.log(`PlantAI test PWA built at ${output}`);
