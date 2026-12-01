import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {FIREBASE_ENABLED,firebaseConfig} from '../js/firebase-config.js';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('pilot disables production Firebase in web and native runtimes',async()=>{
  assert.equal(FIREBASE_ENABLED,false);
  assert.deepEqual(firebaseConfig,{});
  const html=await read('index.html');
  assert.match(html,/<body data-cloud-mode="disabled">/);
  assert.match(html,/id="firebaseAuthGate"[^>]* hidden/);
  assert.doesNotMatch(html,/<div class="app-layout" inert>/);
  for(const name of ['firebase-plant-migration','firebase-task-sync','firebase-task-global-view','firebase-task-assignment-ui'])
    assert.doesNotMatch(html,new RegExp(`<script[^>]+src="js/${name}\\.js`));
  assert.match(await read('js/native-firebase-auth.js'),/if\(!FIREBASE_ENABLED\)\{\s*useLocalFallback\(\)/);
});

test('pilot has its own PWA identity and manually gated Pages deployment',async()=>{
  const manifest=JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifest.id,'./');
  assert.equal(manifest.scope,'./');
  assert.match(manifest.name,/PlantAI by VTA/);
  const worker=await read('service-worker.js');
  assert.match(worker,/const CACHE_PREFIX='plantai-test-'/);
  assert.doesNotMatch(worker,/caches\.match\(/);
  const workflow=await read('.github/workflows/pwa-pages.yml');
  assert.match(workflow,/workflow_dispatch:/);
  assert.doesNotMatch(workflow,/\n  push:/);
  assert.match(workflow,/github\.repository == 'mikeindia1982\/plantai-test'/);
  assert.match(workflow,/PLANTAI_ISOLATION_CONFIRMED/);
  assert.match(workflow,/test\.origin===prod\.origin/);
});
