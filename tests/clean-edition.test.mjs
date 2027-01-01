import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve, dirname} from 'node:path';
import {defaultFlowSchema, normalizeFlowSchema} from '../js/process/flow-schema.js';
import {defaultFlowSchema as originalDefault, normalizeFlowSchema as originalNormalize} from '../js/process/process-schema-3d.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=path=>readFile(resolve(root,path),'utf8');

test('existing flow schema defaults and normalization are unchanged',()=>{
  assert.deepEqual(defaultFlowSchema(),originalDefault());
  for(const schema of [{},defaultFlowSchema(),{nodes:[],connections:[],filters:{selectedType:'water'},ui:{showLabels:false}}]){
    assert.deepEqual(normalizeFlowSchema(schema),originalNormalize(schema));
  }
});

test('schema rendering is inactive while source and persisted data remain available',async()=>{
  const app=await read('js/app.js');
  const recovery=await read('js/startup-dashboard-guard.js');
  assert.match(app,/flowSchema:normalizeFlowSchema/);
  assert.doesNotMatch(app,/import .*process-schema-3d/);
  assert.doesNotMatch(app,/\$\{renderProcessSchema3D\(/);
  assert.doesNotMatch(app,/\$\{renderPlantAnimation\(/);
  assert.doesNotMatch(app,/\$\{procedureCard\(/);
  assert.doesNotMatch(recovery,/plant-hero-base\.png/);
  await access(resolve(root,'js/process/process-schema-3d.js'));
});

test('precache contains every local dependency and excludes inactive schema assets',async()=>{
  const worker=await read('service-worker.js');
  // Bind the cache revision to the versioned app entrypoint, not a historical release.
  const html=await read('index.html');
  const app=await read('js/app.js');
  const appVersion=app.match(/const VERSION="(\d+\.\d+\.\d+)";/)?.[1];
  const entryVersion=html.match(/src="js\/app\.js\?v=([^"]+)"/)?.[1];
  const cacheVersion=worker.match(/const CACHE=\x60\$\{CACHE_PREFIX\}v([^\x60]+)\x60;/)?.[1];
  assert.ok(appVersion&&entryVersion&&cacheVersion,'App and cache versions must be explicit');
  assert.match(entryVersion,/^\d+\.\d+\.\d+-r[1-9]\d*(?:-[a-z0-9]+)*$/);
  assert.equal(entryVersion.split('-r')[0],appVersion,'App entrypoint release mismatch');
  assert.equal(cacheVersion,entryVersion,'Cache and app entrypoint must have the same revision');
  assert.ok(worker.includes('"./js/app.js?v='+entryVersion+'"'),'Versioned app entrypoint missing from precache');
  assert.doesNotMatch(worker,/client\.navigate\(/);
  const cleanTheme=html.match(/href="(clean-edition\.css\?v=[^"]+)"/)?.[1];
  assert.ok(cleanTheme,'Clean theme must have an explicit revision');
  for(const name of [cleanTheme,'js/navigation-enhancements.js?v=0.12.1-r56-navigation','images/vta-logo.png','js/process/flow-schema.js','images/products/chemical/lab-bottle-base.png','js/biologie-core.js?v=0.12.1-r18','js/biologie-ui.js?v=0.12.1-r18']){
    assert.ok(worker.includes(`"./${name}"`),name);
  }
  for(const name of ['plant-hero-base.png','plant-schema-photorealistic.webp','js/process/process-schema-3d.js','js/page-transitions.js']){
    assert.ok(!worker.includes(`"./${name}"`),name);
  }
  const files=[...worker.matchAll(/"\.\/([^"?]*)(?:\?[^"]*)?"/g)].map(match=>match[1]).filter(Boolean);
  for(const path of files)await access(resolve(root,path));
});

test('navigation retains implemented tools and removes global placeholders',async()=>{
  const html=await read('index.html');
  for(const view of ['today','appointments','tasks-global','documents','products','tenders','settings','backup']){
    assert.match(html,new RegExp(`data-global-view="${view}"`));
  }
  for(const view of ['plants','calculators'])assert.match(html,new RegExp(`data-primary-view="${view}"`));
  assert.match(html,/data-knowledge-view="knowledge"/);
  assert.doesNotMatch(html,/data-global-view="(?:projects|reports)"/);
  assert.match(html,/images\/vta-logo\.png/);
});

test('mobile and native builds include the shared clean theme',async()=>{
  const css=await read('clean-edition.css');
  const build=await read('scripts/build-native.mjs');
  assert.match(css,/--vta-blue:\s*#006ca0/i);
  assert.match(css,/--vta-gray:\s*#a3abae/i);
  assert.match(css,/@media \(max-width: 700px\)/);
  assert.match(build,/clean-edition\.css\?v=0\.12\.1-r15/);
});

test('refinement preserves plant actions and protects the master-data form',async()=>{
  const app=await read('js/app.js');
  const navigation=await read('js/navigation-enhancements.js');
  const html=await read('index.html');
  assert.match(app,/Ungespeicherte Änderungen verwerfen/);
  assert.match(app,/addEventListener\("beforeunload"/);
  assert.match(app,/addEventListener\("popstate"/);
  for(const id of ['startVisit','openNavigation','editPlant'])assert.match(app,new RegExp(`id="${id}"`));
  assert.match(app,/class="technical-disclosure"/);
  assert.match(html,/id="sidebarToggle"/);
  assert.match(navigation,/aria-expanded/);
  assert.match(navigation,/sidebar-collapsed/);
});


test('SX-01.2 personal workday cockpit uses live counts and groups daily work',async()=>{
  const app=await read('js/app.js');
  const css=await read('clean-edition.css');
  assert.match(app,/r30-hero-metrics/);
  assert.match(app,/nextAppointment=upcoming\[0\]/);
  assert.match(app,/todayVisits=visitsToday\.length/);
  assert.match(app,/class="r30-workday"/);
  const salesClasses=app.match(/<section id="dashboard-sales" class="([^"]+)"/)?.[1]?.split(/\s+/)||[];
  assert.ok(salesClasses.includes('r30-sales-workspace'),'Sales workspace class missing');
  assert.ok(salesClasses.includes('dashboard-section-list'),'Existing dashboard section class missing');
  assert.match(css,/#dashboard \.r30-home-hero/);
  assert.match(css,/#dashboard \.r30-workday/);
  assert.match(css,/@media\(max-width:600px\)/);
});

test('SX-02.1 portfolio header retains existing list and map controls',async()=>{
  const app=await read('js/app.js');
  const css=await read('clean-edition.css');
  assert.match(app,/class="page-header sx-portfolio-header"/);
  assert.match(app,/portfolioCounts=\{total:plants\.length/);
  assert.match(app,/portfolioOther=portfolioCounts\.total-/);
  for(const id of ['createPlantTop','plantListSearch','plantsListViewButton','plantsMapViewButton','plantListCount'])assert.ok(app.includes('id="'+id+'"'),id);
  assert.ok(css.includes('.sx-portfolio-header~.plant-grid'));
});

test('R61 cockpit confines truncation to preview and retains live totals and demo declaration',async()=>{
  const app=await read('js/app.js');
  const dash=app.slice(app.indexOf('function renderDashboard(){'),app.indexOf('function homeActionIcon'));
  assert.match(dash,/const previewLimit=5;/);
  assert.match(dash,/openTasks\.slice\(0,previewLimit\)\.map/);
  assert.match(dash,/upcoming\.slice\(0,previewLimit\)\.map/);
  assert.ok(dash.includes('Alle Aufgaben (${openTasks.length})'));
  assert.ok(dash.includes('Alle Termine (${upcoming.length})'));
  assert.ok(dash.includes('demoMode?"Simulierte Bestellung":"Tatsächliche Bestellung"'));
  assert.ok(dash.includes('r61-hero-region'));
  assert.equal((dash.match(/regionSelector\("dashboardStateFilter"\)/g)||[]).length,1);
  assert.match(dash,/bindRegionFilter\(renderDashboard,"dashboardStateFilter"\)/);
});
