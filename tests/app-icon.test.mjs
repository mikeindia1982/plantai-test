import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=(path)=>readFile(new URL('../'+path,import.meta.url));
test('Titanium app icons: opaque PNG sizes and manifest references',async()=>{
  for(const [path,size] of Object.entries({'icon-192.png':192,'icon-512.png':512,'apple-touch-icon.png':180,'icon-maskable-512.png':512,'icon-1024.png':1024})){
    const png=await read(path);
    assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10],path);
    assert.equal(png.toString('ascii',12,16),'IHDR',path);
    assert.equal(png.readUInt32BE(16),size,path);
    assert.equal(png.readUInt32BE(20),size,path);
    assert.equal(png[25],2,path+' must be opaque RGB');
  }
  const manifest=JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifest.id,'./');
  assert.equal(manifest.scope,'./');
  assert.deepEqual(manifest.icons.map(({src,sizes,purpose})=>[src,sizes,purpose]),[
    ['icon-192.png','192x192','any'],
    ['icon-512.png','512x512','any'],
    ['icon-maskable-512.png','512x512','maskable']
  ]);
  const html=(await read('index.html')).toString();
  const worker=(await read('service-worker.js')).toString();
  assert.match(html,/rel="icon"[^>]+href="icon-192\.png"/);
  assert.match(html,/rel="apple-touch-icon"[^>]+href="apple-touch-icon\.png"/);
  const entry=html.match(/src="js\/app\.js\?v=([^"]+)"/)?.[1];
  assert.ok(entry);
  assert.ok(worker.includes('v'+entry+'`'));
  assert.ok(worker.includes('"./js/app.js?v='+entry+'"'));
  for(const path of ['manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','icon-maskable-512.png']){
    assert.ok(worker.includes('"./'+path+'"'),path);
  }
  assert.match(html,/images\/vta-logo\.png/);
});
