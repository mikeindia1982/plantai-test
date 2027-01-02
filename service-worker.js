const CACHE_PREFIX='plantai-test-';
const CACHE=`${CACHE_PREFIX}v0.12.1-r73-b-encrypted-backup`;
const FILES=[
  "./",
  "./index.html",
  "./academy.css?v=0.12.1-ac01-contrast",
  "./js/academy.js?v=0.12.1-ac01",
  "./js/academy-onboarding.js",
  "./styles.css?v=0.12.1-r28-field-usability",
  "./clean-edition.css?v=0.12.1-r67-manual-mail",
  "./sales-ux.css?v=0.12.1-r72-draft-recovery",
  "./storage-diagnostics.css?v=0.12.1-r73-storage-diagnostics",
  "./encrypted-backup.css?v=0.12.1-r73-b-encrypted-backup",
  "./js/components/storage-diagnostics.js?v=0.12.1-r73-b-encrypted-backup",
  "./js/services/storage-diagnostics.js?v=0.12.1-r73-b-encrypted-backup",
  "./images/vta-logo.png",
  "./images/products/chemical/lab-bottle-base.png",
  "./document-fixes.css?v=0.11.0-alpha.23",
  "./visit-guide.css?v=0.11.0-alpha.24",
  "./visit-report.css?v=0.12.1-r70-report-archive",
  "./visits-ui.css?v=0.11.0-alpha.28",
  "./demo-workspace.css?v=0.11.0-alpha.29",
  "./demo-management-dashboard.css?v=0.11.0-alpha.83-carbon-nano1",
  "./demo-carbon-nano.css?v=0.11.0-alpha.83-carbon-nano1",
  "./navigation-enhancements.css?v=0.12.1-r21-plant-record",
  "./firebase-auth.css?v=0.11.0-alpha.40",
  "./firebase-plant-migration.css?v=0.11.0-alpha.43",
  "./firebase-task-sync.css?v=0.11.0-alpha.45",
  "./firebase-task-assignment-ui.css?v=0.11.0-alpha.47",
  "./sales-simplified-ui.css?v=0.11.0-alpha.52",
  "./sales-offers-ui.css?v=0.11.0-alpha.52",
  "./field-sales-dashboard.css?v=0.11.0-alpha.53",
  "./plant-location-imagery.css?v=0.11.0-alpha.69",
  "./plant-gps-summary.css?v=0.11.0-alpha.73-gps-summary1",
  "./newsletter-consent.css?v=0.11.0-alpha.74-newsletter-consent1",
  "./influent-dosing-calculator.css?v=0.11.0-alpha.76-influent-dosing1",
  "./vta-theme.css?v=0.11.0-alpha.71-nano1",
  "./knowledge.css?v=0.11.0-alpha.77-knowledge1",
  "./demo-organization.css?v=0.12.1-r59-connect",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./icon-maskable-512.png",
  "./js/demo-organization-loader.js?v=0.12.1-r59-connect",
  "./js/demo-organization.js?v=0.12.1-r59-connect",
  "./js/demo-workspace.js?v=0.12.1-r10",
  "./js/demo-i18n.js?v=0.11.0-alpha.82-demo-i18n1",
  "./js/demo-management-dashboard.js?v=0.11.0-alpha.83-carbon-nano1",
  "./js/demo-management-map.js?v=0.11.0-alpha.83-carbon-nano1",
  "./js/navigation-enhancements.js?v=0.12.1-r56-navigation",
  "./js/app.js?v=0.12.1-r73-b-encrypted-backup",
  "./js/communication-policy.js?v=0.12.1-r65-communication",
  "./js/calendar-core.js?v=0.12.1-r39-ux2-calendar",
  "./js/task-list.js",
  "./js/plant-record.js?v=0.12.1-r65-communication",
  "./js/plant-list.js",
  "./js/plant-region.js",
  "./js/services/plant-storage.js",
  "./js/services/request-draft-recovery.js?v=0.12.1-r72-draft-recovery",
  "./js/services/plant-migration.js",
  "./js/plant-migration-ui.js",
  "./js/central-plant-master.js?v=0.12.1-r60-demo-isolation",
  "./js/central-plant-master-ui.js?v=0.12.1-r62-portfolio",
  "./js/repositories/plant-repository.js",
  "./js/plant-overview.js",
  "./js/plant-overview-ui.js",
  "./js/plant-write-test-ui.js",
  "./js/services/plant-write-session.js",
  "./js/services/plant-operations.js",
  "./js/services/plant-runtime.js",
  "./js/services/plant-archive.js",
  "./js/plant-runtime-gate.js",
  "./js/plant-catalog.js",
  "./js/plant-catalog-ui.js",
  "./assets/data/plant-catalog.json",
  "./js/plant-import.js",
  "./js/plant-import-file.js",
  "./js/plant-import-ui.js",
  "./js/knowledge-entry.js?v=0.11.0-alpha.77-knowledge1",
  "./js/components/knowledge-base.js",
  "./js/repositories/knowledge-repository.js",
  "./js/services/knowledge-seed-service.js",
  "./js/knowledge/knowledge-seed-data.js",
  "./js/knowledge/knowledge-seed-vta-v1.js",
  "./js/product-dosing-profile-ui.js?v=0.11.0-alpha.76-influent-dosing1",
  "./js/open-map-provider.js?v=0.12.1-r14",
  "./js/sales-territory-config.js",
  "./assets/data/bundeslaender-vg250.geojson",
  "./assets/data/demo-sales-regions.geojson",
  "./js/plant-location-imagery.js?v=0.12.1-r37-sx03-record",
  "./js/plant-gps-summary.js?v=0.11.0-alpha.73-gps-summary1",
  "./js/firebase-config.js?v=0.11.0-alpha.42",
  "./js/firebase-auth.js?v=0.11.0-alpha.42",
  "./js/sales-workspace-ui.js?v=0.11.0-alpha.52",
  "./js/sales-offers-ui.js?v=0.12.1-r72-sales-ux",
  "./js/sales-controlling-core.js",
  "./js/sales-controlling-core.js?v=0.12.1-r72-sales-report",
  "./js/field-planning-core.js",
  "./js/field-planning-core.js?v=0.12.1-r67-manual-mail",
  "./js/field-planning-ui.js",
  "./js/field-planning-ui.js?v=0.12.1-r67-manual-mail",
  "./js/sales-controlling-ui.js?v=0.12.1-r72-sales-ux",
  "./js/field-sales-dashboard.js?v=0.12.1-r72-sales-report",
  "./js/customer-supply-intelligence.js?v=0.12.1-r51-storage-release-check",
  "./js/supply-forecast-core.js",
  "./js/field-edit-guard.js",
  "./js/customer-supply-ui-guard.js?v=0.11.0-alpha.56",
  "./js/startup-dashboard-guard.js?v=0.11.0-alpha.37",
  "./js/sidebar-tasks.js?v=0.12.1-r10",
  "./js/document-review-enhancements.js?v=0.11.0-alpha.23",
  "./js/visit-guide-enhancements.js?v=0.12.1-r23-visit-trials",
  "./js/newsletter-consent.js?v=0.11.0-alpha.74-newsletter-consent1",
  "./js/visit-report-enhancements.js?v=0.12.1-r71-visit-followups",
  "./js/visit-report-archive-core.js?v=0.12.1-r70-report-archive",
  "./js/repositories/visit-report-archive.js?v=0.12.1-r70-report-archive",
  "./js/visit-report-print.js?v=0.12.1-r69-report-print",
  "./js/visit-report-core.js?v=0.12.1-r68-report-revision",
  "./js/visit-trials.js?v=0.12.1-r23-visit-trials",
  "./js/visit-trials.js",
  "./js/visits-ui-enhancements.js?v=0.12.1-r38-sx03-record",
  "./js/components/product-image.js",
  "./js/process/flow-schema.js",
  "./js/db/database.js",
  "./js/repositories/document-repository.js",
  "./js/repositories/operator-repository.js",
  "./js/services/audit-service.js",
  "./js/components/backup-review.js",
  "./js/components/encrypted-backup-ui.js?v=0.12.1-r73-b-encrypted-backup",
  "./js/services/encrypted-backup.js?v=0.12.1-r73-b-encrypted-backup",
  "./js/services/backup-service.js",
  "./js/services/backup-validator.js",
  "./js/services/backup-limits.js",
  "./js/services/operator-lookup-service.js",
  "./js/components/pdf-viewer.js",
  "./js/qrcode-offline.js",
  "./js/utils.js",
  "./js/calculators.js?v=0.12.1-r18",
  "./js/calculation-prefill.js?v=0.12.1-r18",
  "./js/frachtbilanz-core.js",
  "./js/frachtbilanz-ui.js?v=0.12.1-r24-molar-comparison",
  "./js/molar-comparison-core.js",
  "./js/molar-comparison-ui.js",
  "./js/biologie-core.js?v=0.12.1-r18",
  "./js/biologie-ui.js?v=0.12.1-r18",
  "./js/influent-dosing-calculator.js",
  "./js/product-dosing-profiles.js",
  "./js/chemistry.js?v=0.12.1-r18",
  "./js/dewatering.js?v=0.12.1-r18",
  "./js/product-requests.js",
  "./js/product-requests.js?v=0.12.1-r25-offer-requests",
  "./js/tenders/config.js",
  "./js/tenders/tender-radar-ui.js",
  "./js/tenders/repositories/tender-repository.js",
  "./js/tenders/services/tender-cron-interface.js",
  "./js/tenders/services/tender-relevance-service.js",
  "./js/tenders/services/tender-scan-service.js",
  "./js/tenders/sources/tender-data-source.js",
  "./js/tenders/sources/german-public-procurement-data-source.js"
];

self.addEventListener("install",event=>{
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
});

self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    await self.clients.claim();
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));

  })());
});

self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET") return;

  const requestUrl=new URL(event.request.url);
  const previewPath=new URL("./preview-alpha47/",self.registration.scope).pathname;
  if(requestUrl.pathname.startsWith(previewPath)) return;

  if(requestUrl.href===new URL("./assets/data/plant-catalog.json",self.registration.scope).href){
    // Only the catalog client may persist a network response after strict validation.
    event.respondWith(fetch(event.request).then(response=>{
      if(!response.ok)throw Error("Katalog nicht verfügbar");
      return response;
    }).catch(async()=>{
      const verified=await caches.open("plantai-validated-catalog-v1");
      return await verified.match(event.request)||await (await caches.open(CACHE)).match(event.request)||new Response("Katalog offline nicht verfügbar",{status:503});
    }));
    return;
  }
  const isNavigation=event.request.mode==="navigate";
  if(isNavigation){
    event.respondWith(
      fetch(event.request)
        .then(response=>{
          const copy=response.clone();
          caches.open(CACHE).then(cache=>cache.put("./index.html",copy));
          return response;
        })
        .catch(()=>caches.open(CACHE).then(cache=>cache.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(cache=>cache.match(event.request)).then(cached=>{
      if(cached) return cached;
      return fetch(event.request).then(response=>{
        if(response.ok){
          const copy=response.clone();
          caches.open(CACHE).then(cache=>cache.put(event.request,copy));
        }
        return response;
      });
    })
  );
});


