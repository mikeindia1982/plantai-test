import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
const origin='https://plantai-r44-test.example.invalid';
test('hosted preview is fail-closed and always uses the storage-test scope',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'r44-preview-'));
  const out=path.join(tmp,'site');
  try{
    const run=(o)=>spawnSync(process.execPath,['scripts/build-r44-preview.mjs'],{encoding:'utf8',env:{...process.env,PLANTAI_PREVIEW_ORIGIN:o,PLANTAI_BUILD_DIR:out}});
    assert.notEqual(run('https://mikeindia1982.github.io').status,0);
    assert.notEqual(run('http://preview.example.invalid').status,0);
    assert.notEqual(run(origin+'/path').status,0);
    const result=run(origin);assert.equal(result.status,0,result.stderr);
    const html=await readFile(path.join(out,'index.html'),'utf8');
    const tags=html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi);
    assert.equal(tags.length,1);
    const script=tags[0].replace(/^<script>|<\/script>$/g,'');
    function boot(url,initial={}){
      const data=new Map(Object.entries(initial)),writes=[],errors=[],dataset={};
      const sandbox={location:new URL(url),window:{},document:{documentElement:{dataset},body:{replaceChildren:e=>errors.push(e.textContent)},createElement:()=>({}),write:s=>writes.push(s)},localStorage:{get length(){return data.size;},getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)}};
      vm.runInNewContext(script,sandbox);
      return {data,writes,errors,dataset};
    }
    const good=boot(origin+'/?r44-scope=production');
    assert.equal(good.dataset.r44StorageTest,'true');
    assert.equal(good.data.get('vta-workspace-mode-v01'),'demo');
    assert.match(good.writes[0],/js\/app\.js/);
    assert.equal(boot(origin+'/',Object.fromEntries(good.data)).writes.length,1);
    for(const url of ['https://mikeindia1982.github.io/','https://other.example.invalid/',origin+'/wrong']){const denied=boot(url);assert.equal(denied.writes.length,0);assert.equal(denied.data.size,0);}
    const occupied=boot(origin+'/',{existing:'keep'});assert.equal(occupied.writes.length,0);assert.deepEqual([...occupied.data],[['existing','keep']]);
    const app=await readFile(path.join(out,'js/app.js'),'utf8');assert.match(app,/const r44Scope=r44RuntimeTest\?STORAGE_TEST_SCOPE:null;/);
    assert.match(await readFile(path.join(out,'service-worker.js'),'utf8'),/CACHE_PREFIX='plantai-r44-preview-'/);
    assert.equal(JSON.parse(await readFile(path.join(out,'manifest.webmanifest'),'utf8')).short_name,'PlantAI R44');
  }finally{await rm(tmp,{recursive:true,force:true});}
});
