import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ACADEMY_PATHS,ACADEMY_ROLES,academyPath} from '../js/academy.js';
test('Academy paths are unique, contain planned topics and expose stable role vocabulary',()=>{
  assert.equal(ACADEMY_PATHS.length,6);
  assert.equal(new Set(ACADEMY_PATHS.map(p=>p.id)).size,6);
  assert.ok(ACADEMY_PATHS.every(p=>p.topics.length>0));
  assert.deepEqual(ACADEMY_ROLES,['employee','mentor','manager']);
  assert.equal(academyPath('unknown'),null);
  assert.equal(academyPath('onboarding').topics.length,6);
});
test('Academy is integrated into the existing global navigation and offline cache',async()=>{
  const [html,app,navigation,sw]=await Promise.all(['index.html','js/app.js','js/navigation-enhancements.js','service-worker.js'].map(f=>readFile(f,'utf8')));
  assert.match(html,/data-global-view="academy"/);
  assert.match(app,/if\(page==="academy"\)\{\s*mountAcademy\(appView\)/);
  assert.match(navigation,/\['academy','Academy'/);
  for(const entry of ['academy.css?v=0.12.1-ac01-contrast','js/academy.js?v=0.12.1-ac01'])assert.ok(sw.includes(entry));
});
