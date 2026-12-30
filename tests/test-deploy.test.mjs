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
  assert.match(workflow,/inputs\.deploy && \(inputs\.confirm_test_only \|\| vars\.PLANTAI_ISOLATION_CONFIRMED == 'true'\)/);
  assert.match(workflow,/confirm_test_only:\s*\n[^\n]*\n\s*type: boolean\s*\n\s*default: false/);
  assert.match(workflow,/verifyTestDeployment\(/);
  assert.match(workflow,/needs: build/);
  assert.ok(workflow.indexOf('Verify explicitly authorized test destination')<workflow.indexOf('actions/deploy-pages@'));
  assert.match(await read('scripts/verify-test-deployment.mjs'),/test\.origin===prod\.origin/);
});


import {verifyTestDeployment,PILOT_URL} from '../scripts/verify-test-deployment.mjs';

test('R29 explicitly confirmed test-only mode accepts only designated HTTPS site',()=>{
  assert.equal(verifyTestDeployment({actualUrl:PILOT_URL,testOnlyConfirmed:true}),'test-only');
  assert.equal(verifyTestDeployment({actualUrl:PILOT_URL.slice(0,-1),testOnlyConfirmed:true}),'test-only');
  for(const actualUrl of ['http://mikeindia1982.github.io/plantai-test/','https://mikeindia1982.github.io/other/','https://another.github.io/plantai-test/','https://mikeindia1982.github.io/plantai-test/?unsafe=1']){
    assert.throws(()=>verifyTestDeployment({actualUrl,testOnlyConfirmed:true}));
  }
});

test('R29 refuses missing confirmation, conflicting settings and configured production on pilot origin',()=>{
  assert.throws(()=>verifyTestDeployment({actualUrl:PILOT_URL}));
  assert.throws(()=>verifyTestDeployment({actualUrl:PILOT_URL,testOnlyConfirmed:true,productionOrigin:'https://mikeindia1982.github.io/production/'}));
  assert.throws(()=>verifyTestDeployment({actualUrl:PILOT_URL,testOnlyConfirmed:true,testOrigin:'https://wrong.example.org'}));
  assert.throws(()=>verifyTestDeployment({actualUrl:PILOT_URL,testOnlyConfirmed:'true'}));
});

test('R29 preserves the independent separate-origin release guard',()=>{
  const base={actualUrl:PILOT_URL,testOrigin:PILOT_URL,productionOrigin:'https://production.example.org',isolationConfirmed:true};
  assert.equal(verifyTestDeployment(base),'separate-origin');
  assert.throws(()=>verifyTestDeployment({...base,productionOrigin:'https://mikeindia1982.github.io/production/'}));
  assert.throws(()=>verifyTestDeployment({...base,productionOrigin:''}));
  assert.throws(()=>verifyTestDeployment({...base,isolationConfirmed:false}));
  assert.throws(()=>verifyTestDeployment({...base,actualUrl:'https://wrong.example.org'}));
});
