import {mountAcademy} from "./academy.js?v=0.12.1-ac01";
import {commitDirectMaster,readLocalMaster} from "./central-plant-master.js?v=0.12.1-r60-demo-isolation";
import {mountCentralPlantMaster,mountMasterOverview,sharedMasterAllowed} from "./central-plant-master-ui.js?v=0.12.1-r62-portfolio";
import {mountPlantMigrationCheck} from "./plant-migration-ui.js";
import {mountStorageDiagnostics} from "./components/storage-diagnostics.js?v=0.12.1-r73-b-encrypted-backup";
import {mountPlantCatalog} from "./plant-catalog-ui.js";
import {applyCatalogPlan} from "./plant-catalog.js";
import {createPlantRuntime} from "./services/plant-runtime.js";
import {commitPlantOperationAsync} from "./services/plant-operations.js";
import {mountPlantWriteTest} from "./plant-write-test-ui.js";
import {createPlantRepository,STORAGE_TEST_SCOPE} from "./repositories/plant-repository.js";
import {mountPlantOverviewPreview} from "./plant-overview-ui.js";
import {parsePlantSnapshot,assertPlantRevision,writePlantSnapshot,PlantStorageError} from "./services/plant-storage.js";
import {listRecoveryDrafts,writeRecoveryDraft,removeRecoveredDraft} from "./services/request-draft-recovery.js?v=0.12.1-r72-draft-recovery";
import {mountPlantImport} from "./plant-import-ui.js";
import {compactImportedPlant} from "./plant-import.js";
import {REGION_FILTER_KEY,plantRegion,regionPlants,regionOptions,validRegionFilter} from "./plant-region.js";
import {taskEntries,filterTaskEntries} from "./task-list.js";
import {isAppointmentClosed,appointmentInterval,appointmentConflicts,appointmentDurations,appointmentFormTime,appointmentSchedule,calendarEvent,calendarIcs,outlookComposeUrl} from "./calendar-core.js?v=0.12.1-r39-ux2-calendar";
import {installFieldGuard,registerFieldEditor,discardFieldEdits} from "./field-edit-guard.js";
import {normalizeContract,dayKey as fieldDayKey} from "./sales-controlling-core.js?v=0.12.1-r72-sales-report";
import {normalizeCommunication,communicationLabel,communicationEventDate,communicationChannelLabel,visitPriority,contactDirectoryEntries} from "./field-planning-core.js?v=0.12.1-r67-manual-mail";
import {outboundCommunicationAllowed} from "./communication-policy.js?v=0.12.1-r65-communication";
import {fieldSources,pendingActivities,rhythmMarkup,bindRhythm,mountManualCall,mountActivityReview,mountRoutePlanner} from "./field-planning-ui.js?v=0.12.1-r67-manual-mail";
import {renderSalesControlling,contractSection,bindContractSection} from "./sales-controlling-ui.js?v=0.12.1-r72-sales-ux";
import {normalizeVisitTrials,renderVisitTrials,readVisitTrials,updateTrialResults} from "./visit-trials.js?v=0.12.1-r23-visit-trials";
import {$,$$} from "./utils.js";
import {calculators as individualCalculators} from "./calculators.js?v=0.12.1-r18";
import {renderFrachtbilanz} from "./frachtbilanz-ui.js?v=0.12.1-r24-molar-comparison";
import {renderBiologie} from "./biologie-ui.js?v=0.12.1-r18";
import {prefillValuesForCalculator} from "./calculation-prefill.js?v=0.12.1-r18";
import {documentRepository} from "./repositories/document-repository.js";
import {recentAudit} from "./services/audit-service.js";
import {operatorLookupService} from "./services/operator-lookup-service.js";
import {mountPdfViewer} from "./components/pdf-viewer.js";
import {backupReviewMarkup,mountBackupReview} from "./components/backup-review.js";
import {encryptedBackupMarkup,mountEncryptedBackup} from "./components/encrypted-backup-ui.js?v=0.12.1-r73-b-encrypted-backup";
import {renderProductImage,isChemicalProduct} from "./components/product-image.js";
import {defaultFlowSchema,normalizeFlowSchema} from "./process/flow-schema.js";
import {renderPlantRecordSections} from "./plant-record.js?v=0.12.1-r65-communication";
import {plantListType,plantSearchText} from "./plant-list.js";
import * as requestModule from "./product-requests.js?v=0.12.1-r25-offer-requests";
import {renderTenderRadarPage,getTenderUnreadCount} from "./tenders/tender-radar-ui.js";
import {tenderScanService} from "./tenders/services/tender-scan-service.js";

const calculators=[
  {id:"frachtbilanz",category:"Phosphor & Chemie",name:"Frachtbilanz & Fällmitteloptimierung",short:"Gemeinsame Frachtbilanz, Soll-Ist-Bewertung und Produktvergleich.",render:renderFrachtbilanz},
  {id:"biologie",category:"Biologie",name:"Biologische Prozessbewertung",short:"Hydraulik, Biomasse, Schlammalter und Nährstoffverhältnis gemeinsam bewerten.",render:renderBiologie},
  ...individualCalculators
];
const replacedCalculators=new Set(["load","concentration","hrt","loading","sludge-age","svi","precipitation","dose","tank","cost"]);
const visibleCalculators=calculators.filter(item=>!replacedCalculators.has(item.id));

const VERSION="0.12.1";
const STORAGE_FAVORITES="abwasser-favorites-v07";
const STORAGE_MENU="abwasser-menu-v07";
const STORAGE_PLANTS="abwasser-plants-v07";
const STORAGE_ACTIVE_PLANT="abwasser-active-plant-v07";
const STORAGE_RECENT="abwasser-recent-v082";
const STORAGE_PROFILE="abwasser-employee-profile-v087";
const STORAGE_BACKUP="abwasser-plants-backup-v087";
const STORAGE_PLANT_PAGE="abwasser-plant-page-v091a";
const STORAGE_GLOBAL_PAGE="abwasser-global-page-v091b";
const STORAGE_PRODUCTS="abwasser-products-v092";
const STORAGE_DOCUMENTS="abwasser-documents-v010";
const STORAGE_REVERSE_GEOCODE_CACHE="abwasser-reverse-geocode-v01";
const STORAGE_SALES_REMINDER_NOTICE="abwasser-sales-reminder-notice-v01";
const STORAGE_GOOGLE_MAPS_KEY="vta-google-maps-api-key-v01";
const STORAGE_GOOGLE_MAPS_MAP_ID="vta-google-maps-map-id-v01";
const BUILT_IN_DEMO_PLANT_ID="vta-demo-plant-001";
let googleMapsApiPromise=null;

const categoryMeta={
  "Phosphor":{icon:"P",description:"Fällmittelbedarf, molare Stoffdaten und Handelsprodukte"},
  "Schlammentwässerung":{icon:"TR",description:"Feststofffracht, entwässerter Schlamm, Flockungsmittel und Wirtschaftlichkeit"},
  "Grundlagen":{icon:"∑",description:"Frachten, Konzentrationen und grundlegende Umrechnungen"},
  "Biologie":{icon:"BIO",description:"Schlammalter, Schlammbelastung und biologische Kennwerte"},
  "Schlamm":{icon:"ISV",description:"Schlammkennwerte und Absetzverhalten"},
  "Hydraulik":{icon:"Q",description:"Volumen, Durchfluss und Aufenthaltszeiten"},
  "Chemikalien":{icon:"CH",description:"Dosierströme, Bestände und Chemikalienverbrauch"},
  "Wirtschaftlichkeit":{icon:"€",description:"Kosten, Vergleiche und Einsparpotenziale"}
};
const SALES_FUNNEL_STAGES=[
  ["analysis","Analyse"],
  ["trial","Versuch"],
  ["offer","Angebot"],
  ["order","Auftrag"],
  ["aftercare","Nachbetreuung"]
];
const SALES_STAGE_PROBABILITY={analysis:0.2,trial:0.4,offer:0.65,order:1,aftercare:1};
const SALES_REMINDER_WARNING_DAYS=45;
const SALES_REMINDER_CRITICAL_DAYS=70;
const VISIT_FOLLOW_UP_DAYS=2;
const TASK_FOLLOW_UP_DAYS=14;
const TANK_CRITICAL_OVERRUN_YEARS=5;
const TANK_APPROVAL_RULES=[
  {label:"Eisen(III)-chlorid",match:/eisen[-\s]*\(?iii\)?[-\s]*chlorid|ferric\s*chloride|fecl3/i,maxYears:20},
  {label:"PAC (Polyaluminiumchlorid)",match:/\bpac\b|polyaluminium[-\s]*chlorid|aluminium[-\s]*chlorid/i,maxYears:18},
  {label:"Natronlauge",match:/natronlauge|sodium\s*hydroxide|naoh|aetznatron|ätznatron/i,maxYears:22},
  {label:"Schwefelsäure",match:/schwefels(a|ä)ure|sulfuric\s*acid|h2so4/i,maxYears:20},
  {label:"Fällmittel (allgemein)",match:/f(a|ä)llmittel|precipitant/i,maxYears:18}
];


const mainProcessOptions=[
  ["activated-sludge","Belebtschlammverfahren"],
  ["sbr","Sequencing Batch Reactor (SBR)"],
  ["mbr","Membranbelebungsverfahren (MBR)"],
  ["trickling-filter","Tropfkörper"],
  ["rotating-biological-contactor","Scheibentauchkörper"],
  ["mbbr","Moving Bed Biofilm Reactor (MBBR)"],
  ["fixed-bed","Festbettverfahren"],
  ["biofilter","Biofilter"],
  ["constructed-wetland","Pflanzenkläranlage"],
  ["lagoon","Abwasserteich / Lagune"],
  ["anaerobic","Anaerobes Verfahren"],
  ["physico-chemical","Physikalisch-chemisches Verfahren"],
  ["other","Sonstiges"]
];
const processStageOptions=[
  ["screening","Rechenanlage"],
  ["grit-grease","Sand- und Fettfang"],
  ["primary-clarification","Vorklärung"],
  ["pre-denitrification","Vorgeschaltete Denitrifikation"],
  ["simultaneous-denitrification","Simultane Denitrifikation"],
  ["post-denitrification","Nachgeschaltete Denitrifikation"],
  ["intermittent-aeration","Intermittierende Belüftung"],
  ["nitrification","Nitrifikation"],
  ["biological-p-removal","Biologische Phosphorelimination"],
  ["pre-precipitation","Vorfällung"],
  ["simultaneous-precipitation","Simultanfällung"],
  ["post-precipitation","Nachfällung"],
  ["secondary-clarification","Nachklärung"],
  ["sand-filtration","Sandfiltration"],
  ["cloth-filtration","Tuchfiltration"],
  ["disc-filtration","Scheibenfiltration"],
  ["microfiltration","Mikrofiltration"],
  ["ultrafiltration","Ultrafiltration"],
  ["activated-carbon","Aktivkohleadsorption"],
  ["ozonation","Ozonung"],
  ["uv","UV-Desinfektion"],
  ["chlorination","Chemische Desinfektion"],
  ["sludge-digestion","Klärschlammfaulung"],
  ["aerobic-stabilization","Aerobe Schlammstabilisierung"],
  ["sludge-dewatering","Maschinelle Schlammentwässerung"],
  ["thermal-drying","Thermische Trocknung"],
  ["solar-drying","Solare Trocknung"],
  ["other","Sonstige Verfahrensstufe"]
];

const europeanCallingCodes=[
  ["+355","Albanien"],["+376","Andorra"],["+374","Armenien"],["+994","Aserbaidschan"],
  ["+32","Belgien"],["+387","Bosnien und Herzegowina"],["+359","Bulgarien"],["+45","Dänemark"],
  ["+49","Deutschland"],["+372","Estland"],["+298","Färöer"],["+358","Finnland"],
  ["+33","Frankreich"],["+995","Georgien"],["+30","Griechenland"],["+44","Großbritannien"],
  ["+353","Irland"],["+354","Island"],["+39","Italien / Vatikanstadt"],["+383","Kosovo"],
  ["+385","Kroatien"],["+357","Zypern"],["+371","Lettland"],["+423","Liechtenstein"],
  ["+370","Litauen"],["+352","Luxemburg"],["+356","Malta"],["+373","Moldau"],
  ["+377","Monaco"],["+382","Montenegro"],["+31","Niederlande"],["+389","Nordmazedonien"],
  ["+47","Norwegen"],["+43","Österreich"],["+48","Polen"],["+351","Portugal"],
  ["+40","Rumänien"],["+7","Russland"],["+378","San Marino"],["+381","Serbien"],
  ["+421","Slowakei"],["+386","Slowenien"],["+34","Spanien"],["+46","Schweden"],
  ["+41","Schweiz"],["+420","Tschechien"],["+90","Türkei"],["+380","Ukraine"],
  ["+36","Ungarn"],["+375","Belarus"]
];

function phoneParts(value="",defaultCode="+49"){
  const normalized=String(value||"").trim();
  const match=europeanCallingCodes
    .map(([code])=>code)
    .sort((a,b)=>b.length-a.length)
    .find(code=>normalized.startsWith(code));
  return match
    ? {code:match,number:normalized.slice(match.length).trim()}
    : {code:defaultCode,number:normalized};
}
function phoneField(prefix,label,value="",defaultCode="+49"){
  const parts=phoneParts(value,defaultCode);
  return `<label class="field-label phone-field">${label}
    <span class="phone-input-group">
      <select name="${prefix}.code" aria-label="${label} Ländervorwahl">
        ${europeanCallingCodes.map(([code,country])=>`<option value="${code}" ${parts.code===code?"selected":""}>${country} (${code})</option>`).join("")}
      </select>
      <input name="${prefix}.number" type="tel" inputmode="tel" value="${esc(parts.number)}" placeholder="Ortsvorwahl und Rufnummer">
    </span>
  </label>`;
}
function combinePhone(formData,prefix){
  const code=(formData.get(`${prefix}.code`)||"").trim();
  const number=(formData.get(`${prefix}.number`)||"").trim().replace(/\s+/g," ");
  return number?`${code} ${number}`:"";
}
function isoLocalToDate(value){
  if(!value)return null;
  const d=new Date(value);
  return Number.isNaN(d.getTime())?null:d;
}
function pad2(n){return String(n).padStart(2,"0")}
function visitOutlookUrl(plant,visit,includeDetails=false){
  return outlookComposeUrl(calendarEvent(plant,visit,{includeDetails}));
}
function exportVisitIcs(plant,visit,includeDetails=false){
  const ics=calendarIcs(calendarEvent(plant,visit,{includeDetails}));
  if(!ics)return alert("Bitte Start- und Endzeit vollständig und korrekt hinterlegen.");
  const safe=(plant.master?.name||"klaeranlage").toLowerCase().replace(/[^a-z0-9äöüß]+/gi,"-").replace(/^-|-$/g,"");
  const url=URL.createObjectURL(new Blob([ics],{type:"text/calendar;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;link.download=`${safe||"klaeranlage"}-termin.ics`;
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const defaultLimits=[
  {key:"pOut",label:"Ablauf Pges",unit:"mg/l",direction:"max",target:0.8,warning:1.0,legal:2.0},
  {key:"nh4Out",label:"Ablauf NH₄-N",unit:"mg/l",direction:"max",target:2.0,warning:4.0,legal:10.0},
  {key:"svi",label:"Schlammvolumenindex (ISV)",unit:"ml/g",direction:"range",greenMin:80,greenMax:150,warningMin:60,warningMax:180},
  {key:"sludgeAge",label:"Schlammalter",unit:"d",direction:"min",target:10,warning:8,legal:null},
  {key:"cakeTs",label:"Trockenrückstand entwässerter Schlamm",unit:"% TR",direction:"min",target:25,warning:22,legal:null},
  {key:"retention",label:"Feststoffabscheidegrad",unit:"%",direction:"min",target:96,warning:94,legal:null},
  {key:"polymer",label:"Polymerverbrauch",unit:"kg WS/t TS",direction:"max",target:8,warning:11,legal:null}
];

function makeId(){
  return globalThis.crypto?.randomUUID?.()||`id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
}

function defaultSalesFunnel(){
  return {
    stage:"analysis",
    potentialValue:"",
    nextStep:"",
    lastContactDate:"",
    targetCloseDate:"",
    notes:"",
    history:[]
  };
}
function normalizeSalesFunnel(value={}){
  const source=value&&typeof value==="object"?value:{};
  const stage=SALES_FUNNEL_STAGES.some(([id])=>id===source.stage)?source.stage:"analysis";
  return {
    ...defaultSalesFunnel(),
    ...source,
    stage,
    history:Array.isArray(source.history)
      ? source.history
          .map(item=>({
            stage:SALES_FUNNEL_STAGES.some(([id])=>id===item.stage)?item.stage:"analysis",
            changedAt:item.changedAt||new Date().toISOString(),
            note:item.note||""
          }))
          .slice(-20)
      :[]
  };
}
function defaultSalesOpportunity(){
  return {
    id:makeId(),
    title:"Neue Chance",
    stage:"analysis",
    potentialValue:"",
    nextStep:"",
    lastContactDate:"",
    lastOrderDate:"",
    lastDeliveryDate:"",
    targetCloseDate:"",
    notes:"",
    history:[],
    createdAt:new Date().toISOString(),
    updatedAt:new Date().toISOString()
  };
}
function normalizeSalesOpportunity(value={}){
  const source=value&&typeof value==="object"?value:{};
  const normalized=normalizeSalesFunnel(source);
  return {
    ...defaultSalesOpportunity(),
    ...normalized,
    id:source.id||makeId(),
    title:String(source.title||"").trim()||"Unbenannte Chance",
    createdAt:source.createdAt||new Date().toISOString(),
    updatedAt:source.updatedAt||new Date().toISOString()
  };
}
function defaultSalesPipeline(){
  const first=defaultSalesOpportunity();
  return {
    activeOpportunityId:first.id,
    opportunities:[first]
  };
}
function normalizeSalesPipeline(value={},legacyFunnel={}){
  const source=value&&typeof value==="object"?value:{};
  let opportunities=Array.isArray(source.opportunities)?source.opportunities.map(normalizeSalesOpportunity):[];
  if(!opportunities.length){
    const migrated=normalizeSalesOpportunity({
      ...normalizeSalesFunnel(legacyFunnel),
      id:makeId(),
      title:"Hauptchance"
    });
    opportunities=[migrated];
  }
  const ids=new Set(opportunities.map(item=>item.id));
  const activeOpportunityId=ids.has(source.activeOpportunityId)?source.activeOpportunityId:opportunities[0].id;
  return {activeOpportunityId,opportunities};
}

const emptyPlant=()=>({
  schemaVersion:7,
  id:makeId(),
  createdAt:new Date().toISOString(),
  updatedAt:new Date().toISOString(),
  master:{
    name:"",internalNumber:"",type:"municipal",industry:"",capacityPE:"",actualPE:"",
    mainProcess:"activated-sludge",processStages:[],processOther:"",process:"",notes:""
  },
  address:{street:"",postalCode:"",city:"",state:"",country:"Deutschland",gps:"",latitude:"",longitude:"",accuracy:"",capturedAt:"",geocodedAt:"",deliveryAddress:""},
  access:{parking:"",gate:"",accessCode:"",openingHours:"",registration:"",ppe:"",truckAccess:"",deliveryNotes:"",siteNotes:""},
    operator:{
      name:"",legalForm:"",customerNumber:"",association:"",owner:"",operatingCompany:"",
      street:"",postalCode:"",city:"",municipality:"",district:"",state:"",municipalityKey:"",
      phone:"",email:"",website:"",lookupSource:"",lookupDate:"",lookupStatus:"IDLE"
    },
  operatorLookup:{status:"idle",provider:"",checkedAt:"",coordinates:"",error:"",found:false},
  contacts:[],
  visits:[],
  sludgeDewatering:{
    enabled:false,status:"active",process:"screw-press",manufacturer:"",model:"",year:"",unitCount:"1",operationMode:"batch",
    throughputM3h:"",inletTsPercent:"",outletTsPercent:"",polymerKgPerTds:"",operatingHours:"",sludgeQuantity:"",
    polymerStation:false,feedPump:false,conveyor:false,container:false,filtrateRouting:"",notes:""
  },
  dosingSystems:[],
  tankSystems:[],
  salesFunnel:defaultSalesFunnel(),
  salesPipeline:defaultSalesPipeline(),
  parameters:{
    flow:"",pIn:"",pOut:"",pTarget:"",nh4Out:"",basinVolume:"",mlss:"",svi:"",bodIn:"",codIn:"",biodegradableCod:"",nitrogenIn:"",phosphorusIn:"",effluentSolids:"",
    sludgeAge:"",sludgeFlow:"",sludgeTs:"",cakeTs:"",retention:"",polymer:"",
    disposalPrice:"",precipitantPrice:"",operatingDays:"365"
  },
  flowSchema:defaultFlowSchema(),
  limits:structuredClone(defaultLimits)
});

const VISIT_CHECKLIST=[
  ["contact","Ansprechpartner gesprochen"],
  ["walkthrough","Rundgang durchgeführt"],
  ["photos","Fotos aufgenommen"],
  ["samples","Proben genommen"],
  ["measurements","Messwerte erfasst"],
  ["technology","Technik geprüft"],
  ["dosing","Dosierung geprüft"],
  ["dewatering","Schlammentwässerung geprüft"],
  ["tasks","Aufgaben festgehalten"]
];
const VISIT_SYMPTOMS=[
  ["floating-sludge","Schwimmschlamm"],["bulking","Blähschlamm / Absetzprobleme"],["foam","Schaum"],["rising-sludge","Aufsteigender Schlamm / Gasbildung"],["solids","Feststoffaustrag"],["nitrification","Nitrifikation auffällig"],["denitrification","Denitrifikation auffällig"],["floc","Schwache Flockenbildung"],["phosphorus","Phosphorablauf auffällig"],["dewatering","Entwässerung auffällig"],["odor","Geruch"],["other","Sonstiges"]
];
function normalizeWalkthrough(value={}){
  const source=value&&typeof value==="object"?value:{};
  return {status:["normal","attention","critical","limited"].includes(source.status)?source.status:"",symptoms:Array.isArray(source.symptoms)?source.symptoms.filter(x=>typeof x==="string"):[],since:String(source.since??""),measures:String(source.measures??""),notes:String(source.notes??"")};
}
function activeFieldVisit(plant){
  return (plant.visits||[]).filter(v=>(v.appointmentType||"visit")==="visit"&&v.modeStatus==="active").sort((a,b)=>String(b.startedAt||b.start||"").localeCompare(String(a.startedAt||a.start||"")))[0];
}
function normalizeVisit(value={}){
  const source=value&&typeof value==="object"?value:{};
  return {
    id:source.id||makeId(),title:source.title||"Besuch",start:source.start||"",end:source.end||"",purpose:source.purpose||"",contact:source.contact||"",
    appointmentType:source.appointmentType||"visit",completionOutcome:source.completionOutcome||"",
    visitType:source.visitType||"process-optimization",processArea:source.processArea||"",objective:source.objective||"",
    initialSituation:source.initialSituation||"",workPerformed:source.workPerformed||"",chemistryChanges:source.chemistryChanges||"",settingChanges:source.settingChanges||"",
    result:source.result||"",recommendation:source.recommendation||"",nextSteps:source.nextSteps||"",
    comparison:{beforeProduct:source.comparison?.beforeProduct||"",afterProduct:source.comparison?.afterProduct||"",beforeDose:source.comparison?.beforeDose||"",afterDose:source.comparison?.afterDose||"",beforeCost:source.comparison?.beforeCost||"",afterCost:source.comparison?.afterCost||"",beforeQuality:source.comparison?.beforeQuality||"",afterQuality:source.comparison?.afterQuality||""},
    status:source.status||"planned",notes:source.notes||"",modeStatus:source.modeStatus||"not-started",startedAt:source.startedAt||"",completedAt:source.completedAt||"",
    walkthrough:normalizeWalkthrough(source.walkthrough),
    trials:normalizeVisitTrials(source.trials),
    checklist:{...Object.fromEntries(VISIT_CHECKLIST.map(([key])=>[key,false])),...(source.checklist||{})},
    measurements:{flow:source.measurements?.flow||"",pOut:source.measurements?.pOut||"",nh4Out:source.measurements?.nh4Out||"",cakeTs:source.measurements?.cakeTs||"",polymer:source.measurements?.polymer||"",custom:source.measurements?.custom||""},
    findings:Array.isArray(source.findings)?source.findings.map(f=>({id:f.id||makeId(),severity:f.severity||"info",text:f.text||"",createdAt:f.createdAt||new Date().toISOString(),resolved:Boolean(f.resolved)})):[],photos:Array.isArray(source.photos)?source.photos:[],summary:source.summary||""
  };
}

function normalizePlant(value={}){
  const base=emptyPlant();
  const source=value&&typeof value==="object"?value:{};
  const normalized={
    ...base,
    ...source,
    schemaVersion:7,
    id:source.id||base.id,
    master:{...base.master,...(source.master||{})},
    address:{...base.address,...(source.address||{})},
    access:{...base.access,...(source.access||{})},
    operator:{...base.operator,...(source.operator||{})},
    operatorLookup:{...base.operatorLookup,...(source.operatorLookup||{})},
    parameters:{...base.parameters,...(source.parameters||{})},
    sludgeDewatering:dewateringDefaults(source.sludgeDewatering||{}),
    dosingSystems:Array.isArray(source.dosingSystems)?source.dosingSystems.map(dosingDefaults):[],
    tankSystems:Array.isArray(source.tankSystems)?source.tankSystems.map(tankDefaults):[],
    salesFunnel:normalizeSalesFunnel(source.salesFunnel||{}),
    salesPipeline:normalizeSalesPipeline(source.salesPipeline||{},source.salesFunnel||{}),
    productRequests:requestModule.normalizeRequestRecords(source.productRequests),
    salesContracts:Array.isArray(source.salesContracts)?source.salesContracts.map(c=>normalizeContract({...c,plantId:source.id||base.id})):[],
    contacts:Array.isArray(source.contacts)?source.contacts:[],
    visits:Array.isArray(source.visits)?source.visits.map(normalizeVisit):[],
    actions:Array.isArray(source.actions)?source.actions.map(a=>({id:a.id||makeId(),title:a.title||"Aufgabe",status:a.status||"open",priority:a.priority||"normal",dueDate:a.dueDate||"",component:a.component||"",sourceVisitId:a.sourceVisitId||"",createdAt:a.createdAt||new Date().toISOString(),completedAt:a.completedAt||"",autoGenerated:Boolean(a.autoGenerated),followUpType:a.followUpType||"",followUpSourceId:a.followUpSourceId||"",taskType:a.taskType||"general",contactName:a.contactName||"",completionOutcome:a.completionOutcome||""})):
      [],
    communications:Array.isArray(source.communications)?source.communications.filter(c=>c&&typeof c==="object").map(c=>normalizeCommunication({...c,id:c.id||makeId(),type:c.type||"mail",title:c.title||"Kommunikation gestartet",recipient:c.recipient||"",subject:c.subject||"",note:c.note||"",createdAt:c.createdAt||"",employee:c.employee||""})):
      [],
    flowSchema:normalizeFlowSchema(source.flowSchema||defaultFlowSchema()),
    limits:Array.isArray(source.limits)&&source.limits.length?source.limits:structuredClone(defaultLimits)
  };
  normalized.master.processStages=Array.isArray(normalized.master.processStages)?normalized.master.processStages:[];
  const legacy=parseLegacyGps(normalized.address.gps||"");
  normalized.address.latitude=normalized.address.latitude||legacy.latitude;
  normalized.address.longitude=normalized.address.longitude||legacy.longitude;
  return normalized;
}

function createBuiltInDemoPlant(){
  const now=new Date();
  const createdAt=now.toISOString();
  const demoDateTime=(days,hours,minutes)=>{
    const d=new Date(now);
    d.setDate(d.getDate()+days);
    d.setHours(hours,minutes,0,0);
    return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  return normalizePlant({
    id:BUILT_IN_DEMO_PLANT_ID,
    createdAt,updatedAt:createdAt,
    master:{
      name:"VTA Testanlage Musterstadt",internalNumber:"DEMO-001",type:"municipal",mainProcess:"activated-sludge",
      processStages:["screening","grit-grease","pre-denitrification","nitrification","simultaneous-precipitation","secondary-clarification","sludge-dewatering"]
    },
    parameters:{flow:"2400",pOut:"1.8",pTarget:"0.8",basinVolume:"4800",mlss:"3.5",svi:"110",sludgeFlow:"55",sludgeTs:"8",bodIn:"180",codIn:"420",biodegradableCod:"280",nitrogenIn:"32",phosphorusIn:"5.2",effluentSolids:"8",cakeTs:"25",polymer:"7",precipitantPrice:"380"},
    address:{street:"Musterstraße 1",postalCode:"12345",city:"Musterstadt",country:"Deutschland",latitude:"51.1657",longitude:"10.4515"},
    access:{parking:"Besucherparkplatz vor dem Betriebsgebäude",gate:"Haupttor",registration:"Im Betriebsgebäude beim Betriebsleiter anmelden"},
    operator:{name:"Zweckverband Musterwasser",customerNumber:"DEMO-KD-001",phone:"+49 30 12345678",email:"demo-betreiber@example.com"},
    contacts:[{name:"Max Mustermann",role:"Betriebsleiter",department:"",email:"max.mustermann@example.com",phone:"+49 30 12345678",mobile:"+49 170 1234567",preferred:"",notes:""}],
    sludgeDewatering:{
      enabled:true,status:"active",process:"screw-press",manufacturer:"VTA Demo",model:"SP-100",year:"2022",unitCount:"1",operationMode:"continuous",
      throughputM3h:"8",inletTsPercent:"2.5",outletTsPercent:"25",polymerKgPerTds:"8",polymerStation:true,feedPump:true,filtrateRouting:"Rückführung in den Zulauf"
    },
    tankSystems:[{
      name:"Fällmitteltank 1",status:"active",type:"storage-tank",year:"2018",volume:"20000",material:"PE-HD",medium:"PAC",levelMonitoring:true,leakageMonitoring:true
    }],
    dosingSystems:[{
      name:"Phosphatfällung",purpose:"precipitant",status:"active",location:"Chemikalienraum",pumpType:"diaphragm",pumpCount:"2",capacityLh:"120",
      controlMode:"flow-proportional",standbyPump:true,productName:"PAC",flowMeter:true,levelSensor:true,dryRunProtection:true
    }],
    actions:[
      {id:makeId(),title:"Polymerverbrauch der Schlammentwässerung prüfen",status:"open",priority:"normal",dueDate:isoDateOffset(7),component:"",sourceVisitId:"",createdAt,completedAt:"",autoGenerated:false,followUpType:"",followUpSourceId:""},
      {id:makeId(),title:"Fällmitteltank und Dosierung kontrollieren",status:"open",priority:"high",dueDate:isoDateOffset(14),component:"",sourceVisitId:"",createdAt,completedAt:"",autoGenerated:false,followUpType:"",followUpSourceId:""}
    ],
    visits:[
      {title:"Prozessoptimierung Schlammentwässerung",start:demoDateTime(3,9,0),end:demoDateTime(3,11,0),visitType:"process-optimization",processArea:"dewatering",purpose:"Flockungsmittelverbrauch und Trockenrückstand des entwässerten Schlamms überprüfen",contact:"Max Mustermann",status:"planned"},
      {title:"Nachkontrolle Phosphatfällung",start:demoDateTime(10,10,0),end:demoDateTime(10,11,0),visitType:"follow-up",processArea:"phosphorus",purpose:"Dosierung und Ablaufwerte kontrollieren",contact:"Max Mustermann",status:"planned"}
    ]
  });
}
function ensureBuiltInDemoPlant(){
  const existing=plants.find(plant=>plant.id===BUILT_IN_DEMO_PLANT_ID);
  if(existing){
    const demoParameters=createBuiltInDemoPlant().parameters;
    let changed=false;
    existing.parameters=existing.parameters||{};
    for(const [key,value] of Object.entries(demoParameters))if(!String(existing.parameters[key]??"").trim()&&String(value).trim()){
      existing.parameters[key]=value;
      changed=true;
    }
    if(changed){
      savePlants({builtInDemoOnly:true});
    }
    return;
  }
  const demoPlant=createBuiltInDemoPlant();
  plants.push(demoPlant);
  if(!activePlantId||!plants.some(p=>p.id===activePlantId))activePlantId=demoPlant.id;
  savePlants({builtInDemoOnly:true});
}


const defaultEmployeeProfile=()=>({
  schemaVersion:1,firstName:"",lastName:"",jobTitle:"Vertriebsingenieur",company:"VTA",department:"Außendienst",
  employeeNumber:"",region:"",branch:"",email:"",mobile:"",phone:"",website:"",street:"",postalCode:"",city:"",country:"Deutschland",notes:"",offerRequestEmail:"",orderRequestEmail:""
});
function normalizeEmployeeProfile(value={}){return {...defaultEmployeeProfile(),...(value&&typeof value==="object"?value:{})};}
function loadEmployeeProfile(){try{return normalizeEmployeeProfile(JSON.parse(localStorage.getItem(STORAGE_PROFILE)||"{}"));}catch{return defaultEmployeeProfile();}}
let employeeProfile=loadEmployeeProfile();
function saveEmployeeProfile(){
  try{const payload=JSON.stringify(employeeProfile);localStorage.setItem(STORAGE_PROFILE,payload);if(localStorage.getItem(STORAGE_PROFILE)!==payload)throw new Error("Speicherprüfung fehlgeschlagen");updateProfileButton();return true;}
  catch(error){console.error(error);alert("Das Mitarbeiterprofil konnte nicht gespeichert werden.");return false;}
}
function employeeDisplayName(){return [employeeProfile.firstName,employeeProfile.lastName].filter(Boolean).join(" ")||"Profil";}
function updateProfileButton(){
  const name=document.querySelector("#profileButtonName"),avatar=document.querySelector("#profileAvatar");
  if(name)name.textContent=employeeDisplayName();
  if(avatar)avatar.textContent=(employeeProfile.firstName?.[0]||employeeProfile.lastName?.[0]||"P").toUpperCase();
}
function escapeVCard(value=""){return String(value).replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");}
function employeeVCard(){
  const p=employeeProfile;const full=[p.firstName,p.lastName].filter(Boolean).join(" ");
  return ["BEGIN:VCARD","VERSION:3.0",`N:${escapeVCard(p.lastName)};${escapeVCard(p.firstName)};;;`,`FN:${escapeVCard(full)}`,
    p.company?`ORG:${escapeVCard(p.company)}`:"",p.jobTitle?`TITLE:${escapeVCard(p.jobTitle)}`:"",p.mobile?`TEL;TYPE=CELL:${escapeVCard(p.mobile)}`:"",
    p.phone?`TEL;TYPE=WORK:${escapeVCard(p.phone)}`:"",p.email?`EMAIL;TYPE=INTERNET,WORK:${escapeVCard(p.email)}`:"",p.website?`URL:${escapeVCard(p.website)}`:"",
    (p.street||p.city)?`ADR;TYPE=WORK:;;${escapeVCard(p.street)};${escapeVCard(p.city)};;${escapeVCard(p.postalCode)};${escapeVCard(p.country)}`:"","END:VCARD"].filter(Boolean).join("\r\n");
}
function qrSvg(text,size=220){
  try{const qr=new window.QRCodeGenerator(0,window.QRErrorCorrectLevel.M);qr.addData(text);qr.make();const n=qr.getModuleCount(),quiet=4,cell=size/(n+quiet*2);let rects="";for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))rects+=`<rect x="${((c+quiet)*cell).toFixed(2)}" y="${((r+quiet)*cell).toFixed(2)}" width="${(cell+.15).toFixed(2)}" height="${(cell+.15).toFixed(2)}"/>`;return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR-Code mit Kontaktdaten"><rect width="100%" height="100%" fill="white"/><g fill="black">${rects}</g></svg>`;}catch(error){console.error(error);return `<div class="qr-error">QR-Code konnte nicht erzeugt werden.</div>`;}
}
function downloadVCard(){const blob=new Blob([employeeVCard()],{type:"text/vcard;charset=utf-8"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`${employeeDisplayName().replace(/[^a-z0-9äöüß]+/gi,"-").toLowerCase()||"kontakt"}.vcf`;a.click();URL.revokeObjectURL(url);}


const seededProducts=[
  {
    id:"product-aquafix-70-plus",name:"VTA Aquafix® 70 plus",materialNumber:"33",productType:"chemical",category:"Fällungs- und Flockungsmittel",status:"active",isActive:true,
    packageSizes:["25 kg Sack","60 kg Fass","1.000 kg IBC","Tanklastzug"],
    notes:"Flüssiges Fällungs- und Flockungsmittel in wässriger Lösung.",applications:["Fällung","Flockung"],problems:[],benefits:[],
    technical:{state:"flüssig",color:"gelb, grün",ph:"< 2",density:"ca. 1,3 g/cm³",solubility:"vollständig mischbar",storageStability:"12 Monate"},
    safety:{signalWord:"Gefahr",hazardStatements:["H290","H318"],unNumber:"UN1760",transportClass:"8",waterHazardClass:"1"},
    documents:[],createdAt:"2026-07-26T00:00:00.000Z",updatedAt:"2026-07-26T00:00:00.000Z",reviewStatus:"seeded"
  },
  {
    id:"product-biokat",name:"VTA Biokat®",materialNumber:"",productType:"chemical",category:"Biologische Prozessunterstützung",status:"active",isActive:true,
    packageSizes:["25 kg Sack","60 kg Fass","1.000 kg IBC","Tanklastzug"],
    notes:"Maßgeschneiderte Bio-Kost zur Stabilisierung und Aktivierung der biologischen Reinigungsleistung.",
    applications:["Biologische Abwasserreinigung","Belebungsanlage"],
    problems:["Blähschlamm","Schwimmschlamm","starke Fädigkeit","lockere und instabile Flocken","gestörte Reinigungsleistung"],
    benefits:["Verbessert Reinigungsleistung und Schlammeigenschaften","Kompakte und stabile Flocken","Reduziert Energie- und Produktverbrauch","Biologisch verträglich"],
    technical:{state:"",color:"",ph:"",density:"",solubility:"",storageStability:""},safety:{signalWord:"",hazardStatements:[],unNumber:"",transportClass:"",waterHazardClass:""},
    documents:[],createdAt:"2026-07-26T00:00:00.000Z",updatedAt:"2026-07-26T00:00:00.000Z",reviewStatus:"seeded"
  }
];
function normalizeProduct(x={}){
  const category=String(x.category||"").trim();
  const productType=x.productType==="technical"?"technical":x.productType==="chemical"?"chemical":(isChemicalProduct({productType:x.productType,category})?"chemical":"technical");
  return {
    id:x.id||makeId(),
    name:x.name||"",
    materialNumber:x.materialNumber||"",
    productType,
    packageSizes:Array.isArray(x.packageSizes)?x.packageSizes:["25 kg Sack","60 kg Fass","1.000 kg IBC","Tanklastzug"],
    isActive:typeof x.isActive==="boolean"?x.isActive:true,
    category:category||"Sonstiges",
    notes:x.notes||"",
    status:x.status||"active",
    shortDescription:x.shortDescription||"",
    imageUrl:x.imageUrl||"",
    applications:Array.isArray(x.applications)?x.applications:[],
    problems:Array.isArray(x.problems)?x.problems:[],
    benefits:Array.isArray(x.benefits)?x.benefits:[],
    technical:{state:"",color:"",ph:"",density:"",solubility:"",storageStability:"",...(x.technical||{})},
    safety:{signalWord:"",hazardStatements:[],unNumber:"",transportClass:"",waterHazardClass:"",...(x.safety||{})},
    documents:Array.isArray(x.documents)?x.documents:[],
    createdAt:x.createdAt||new Date().toISOString(),
    updatedAt:x.updatedAt||new Date().toISOString(),
    reviewStatus:x.reviewStatus||"draft"
  };
}
function loadProducts(){
  try{const raw=localStorage.getItem(STORAGE_PRODUCTS);if(!raw){localStorage.setItem(STORAGE_PRODUCTS,JSON.stringify(seededProducts));return seededProducts.map(normalizeProduct)}const data=JSON.parse(raw);return Array.isArray(data)?data.map(normalizeProduct):seededProducts.map(normalizeProduct)}catch{return seededProducts.map(normalizeProduct)}
}
let products=loadProducts();
let productRequestState={
  type:"offer",
  search:"",
  productTypeFilter:"",
  positions:[],
  selectedProductId:"",
  packageSize:"",
  quantity:1,
  urgency:"Standard",
  desiredDate:"",
  remark:""
};
function saveProducts(){try{localStorage.setItem(STORAGE_PRODUCTS,JSON.stringify(products));return true}catch(error){console.error(error);alert("Produktdaten konnten nicht gespeichert werden.");return false}}
function productById(id){return products.find(x=>x.id===id)||null}
function splitKnowledge(value=""){return String(value).split(/\n|;/).map(x=>x.trim()).filter(Boolean)}
function unique(values){return [...new Set(values.filter(Boolean))]}
function parseCsvText(csvText){
  const rows=[];
  let current="";
  let record=[];
  let inQuotes=false;
  const text=String(csvText).replace(/\r\n/g,"\n").replace(/\r/g,"\n");
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(inQuotes){
      if(char==='"'){
        if(text[i+1]==='"'){current+='"';i++;continue;}
        inQuotes=false;
      } else {
        current+=char;
      }
    } else {
      if(char==='"'){
        inQuotes=true;
      } else if(char===","||char===';'){
        record.push(current);current="";
      } else if(char==='\n'){
        record.push(current);rows.push(record);record=[];current="";
      } else {
        current+=char;
      }
    }
  }
  if(inQuotes){
    record.push(current);
  } else if(current!==""||record.length){
    record.push(current);
  }
  if(record.length) rows.push(record);
  return rows;
}
function mapCsvHeaders(headers){
  return headers.map(h=>{const key=String(h||"").trim().toLowerCase();
    if(/^(name|produktname|product|artikelname)$/i.test(key)) return "name";
    if(/^(materialnummer|material number|nr|number)$/i.test(key)) return "materialNumber";
    if(/^(kategorie|category|produktgruppe|category name)$/i.test(key)) return "category";
    if(/^(imageurl|bild-url|bild url|bild|image)$/i.test(key)) return "imageUrl";
    if(/^(kurzbeschreibung|shortdescription|description|beschreibung)$/i.test(key)) return "shortDescription";
    if(/^(anwendungen|applications)$/i.test(key)) return "applications";
    if(/^(probleme|problems)$/i.test(key)) return "problems";
    if(/^(nutzen|benefits|vorteile)$/i.test(key)) return "benefits";
    if(/^(signalwort|signal word)$/i.test(key)) return "signalWord";
    if(/^(unnumber|un nummer|un-number|un nummer|un)$/i.test(key)) return "unNumber";
    if(/^(zustand|state|aggregatzustand|aggregatzustand)$/i.test(key)) return "state";
    if(/^(ph|ph-wert)$/i.test(key)) return "ph";
    if(/^(dichte|density)$/i.test(key)) return "density";
    if(/^(löslichkeit|loeslichkeit|solubility)$/i.test(key)) return "solubility";
    if(/^(lagerstabilität|lagerstabilitaet|storage stability|storagestability)$/i.test(key)) return "storageStability";
    if(/^(produktart|product type|type)$/i.test(key)) return "productType";
    if(/^(gebinde|gebindegrößen|gebinde groessen|package sizes|packagesizes)$/i.test(key)) return "packageSizes";
    return null;
  });
}
function parseProductCsvRecords(text){
  const rows=parseCsvText(text).filter(r=>r.some(cell=>String(cell||"").trim()));
  if(!rows.length) return {records:[],errors:["Leere Datei"]};
  let headers=mapCsvHeaders(rows[0]);
  let dataRows=rows.slice(1);
  if(headers.every(h=>!h) && rows[0].length===1){
    headers=["name"];
    dataRows=rows;
  }
  const records=[];
  const errors=[];
  for(let i=0;i<dataRows.length;i++){
    const row=dataRows[i];
    const record={};
    for(let j=0;j<headers.length;j++){
      const header=headers[j];
      if(!header) continue;
      record[header]=String(row[j]||"").trim();
    }
    if(!record.name){
      errors.push(`Zeile ${i+1 + (dataRows===rows?0:1)}: Produktname fehlt`);
      continue;
    }
    const normalized={
      name:record.name,
      materialNumber:record.materialNumber||"",
      category:record.category||"Sonstiges",
      imageUrl:record.imageUrl||"",
      shortDescription:record.shortDescription||"",
      applications:splitKnowledge(record.applications||""),
      problems:splitKnowledge(record.problems||""),
      benefits:splitKnowledge(record.benefits||""),
      technical:{
        state:record.state||"",
        ph:record.ph||"",
        density:record.density||"",
        solubility:record.solubility||"",
        storageStability:record.storageStability||""
      },
      safety:{
        signalWord:record.signalWord||"",
        unNumber:record.unNumber||"",
        hazardStatements:[]
      },
      productType:record.productType?(/^(technical|technik|technical product|technisch)$/i.test(record.productType)?"technical":"chemical"):"chemical",
      packageSizes:splitKnowledge(record.packageSizes||"")
    };
    if(!normalized.packageSizes.length) normalized.packageSizes=["25 kg Sack","60 kg Fass","1.000 kg IBC","Tanklastzug"];
    records.push(normalized);
  }
  return {records,errors};
}
function importProductsFromCsvFiles(files){
  const csvs=[...files].filter(f=>/\.csv$/i.test(f.name));
  if(!csvs.length) return alert("Bitte mindestens eine CSV-Datei mit Produktdaten auswählen.");
  const imported=[];
  const errors=[];
  return Promise.all(csvs.map(async file=>{
    try{
      const text=await file.text();
      const {records,errors:errs}=parseProductCsvRecords(text);
      errs.forEach(e=>errors.push(`${file.name}: ${e}`));
      for(const raw of records){
        const exists=products.find(p=>p.name.toLowerCase()===raw.name.toLowerCase()&&(raw.materialNumber&&p.materialNumber===raw.materialNumber));
        if(exists) continue;
        const product=normalizeProduct(raw);
        product.createdAt=new Date().toISOString();
        product.updatedAt=product.createdAt;
        products.push(product);
        imported.push(product);
      }
    }catch(error){
      errors.push(`${file.name}: ${error.message||String(error)}`);
    }
  })).then(()=>{
    if(imported.length){
      saveProducts();
      showProducts();
    }
    const summary=[];
    if(imported.length) summary.push(`${imported.length} Produkt${imported.length===1?"":"e"} importiert.`);
    if(errors.length) summary.push(`Fehler: ${errors.join("; ")}`);
    alert(summary.join(" ")||"Keine Produkte importiert.");
  });
}
function handleProductCsvImport(event){
  const files=event.target.files;if(!files?.length) return;
  importProductsFromCsvFiles(files);
  event.target.value="";
}
function detectDocumentType(text,name=""){
  const hay=`${name}\n${text}`.toLowerCase();
  if(hay.includes("sicherheitsdatenblatt")||hay.includes("abschnitt 1:")||hay.includes("verordnung (eg) nr. 1907/2006"))return "sds";
  if(hay.includes("factsheet")||hay.includes("eine bio-innovation")||hay.includes("viele vorteile")||hay.includes("100% effizient"))return "factsheet";
  if(hay.includes("technisches merkblatt")||hay.includes("technische information"))return "technical";
  if(hay.includes("produktdatenblatt"))return "product-sheet";
  return "other";
}
function documentTypeLabel(type){return ({sds:"Sicherheitsdatenblatt",factsheet:"Factsheet","product-sheet":"Produktdatenblatt",technical:"Technisches Merkblatt",other:"Sonstiges Dokument"})[type]||"Sonstiges Dokument"}
function cleanPdfText(value=""){return String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g," ").replace(/\s+/g," ").trim()}
async function extractPdfTextBasic(file){
  const bytes=new Uint8Array(await file.arrayBuffer());
  const decoded=new TextDecoder("latin1").decode(bytes);
  const literal=[...decoded.matchAll(/\(([^()]*(?:\\.[^()]*)*)\)\s*Tj/g)].map(m=>m[1]);
  const arrays=[...decoded.matchAll(/\[(.*?)\]\s*TJ/gs)].flatMap(m=>[...m[1].matchAll(/\((.*?)\)/g)].map(x=>x[1]));
  const text=cleanPdfText([...literal,...arrays].join(" ").replace(/\\[nrt]/g," ").replace(/\\([()\\])/g,"$1"));
  return text.length>80?text:"";
}
function inferProductFromPdf(text,fileName,type){
  const hay=cleanPdfText(`${fileName.replace(/\.pdf$/i,"")} ${text}`);
  let name="";
  const vta=hay.match(/VTA\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß0-9®+\- ]{2,45}/);
  if(vta)name=vta[0].replace(/(?:_D-de|Sicherheitsdatenblatt|Factsheet).*$/i,"").trim();
  if(!name)name=fileName.replace(/\.pdf$/i,"").replace(/[_-](?:D-de|DE)$/i,"").replace(/_/g," ").trim();
  const material=(hay.match(/Materialnummer\s*:?\s*(\d+)/i)||[])[1]||"";
  const date=(hay.match(/(?:Überarbeitet am|Stand|Version)\s*:?\s*(\d{2}\.\d{2}\.\d{4})/i)||[])[1]||"";
  const category=type==="sds"?(hay.match(/Fällungsmittel[^,.;]*,?\s*Flockungsmittel/i)?"Fällungs- und Flockungsmittel":"Chemisches Produkt"):(/mikroorganismen|bio-kost|biologisch/i.test(hay)?"Biologische Prozessunterstützung":"Sonstiges");
  const result={name,materialNumber:material,documentDate:date,category,shortDescription:"",applications:[],problems:[],benefits:[],technical:{},safety:{}};
  if(type==="sds"){
    result.applications=unique([/Fällungsmittel/i.test(hay)?"Fällung":"",/Flockungsmittel/i.test(hay)?"Flockung":""]);
    result.technical.state=(hay.match(/Aggregatzustand\s*:?\s*(flüssig|fest|gasförmig)/i)||[])[1]||"";
    result.technical.ph=(hay.match(/pH-Wert[^:<]{0,30}:?\s*(<\s*\d+(?:[,.]\d+)?|\d+(?:[,.]\d+)?(?:\s*[-–]\s*\d+(?:[,.]\d+)?)?)/i)||[])[1]||"";
    result.technical.density=(hay.match(/Dichte\s*:?\s*(?:ca\.\s*)?([\d,.]+\s*g\/cm³)/i)||[])[1]||"";
    result.safety.signalWord=(hay.match(/Signalwort\s*:?\s*(Gefahr|Achtung)/i)||[])[1]||"";
    result.safety.hazardStatements=unique([...hay.matchAll(/\bH(\d{3})\b/g)].map(m=>`H${m[1]}`)).slice(0,12);
    result.safety.unNumber=(hay.match(/\bUN\s?(\d{4})\b/i)||[])[0]?.replace(/\s/g,"")||"";
  }else if(type==="factsheet"){
    const mappings=[["Blähschlamm",/blähschlamm/i],["Schwimmschlamm",/schwimmschlamm/i],["starke Fädigkeit",/starke fädigkeit/i],["lockere und instabile Flocken",/lockere.{0,5}instabile flocken/i]];
    result.problems=mappings.filter(([,re])=>re.test(hay)).map(([v])=>v);
    result.benefits=unique([/verbessert.{0,80}reinigungsleistung/i.test(hay)?"Verbessert die Reinigungsleistung":"",/verbessert.{0,100}schlammeigenschaften/i.test(hay)?"Verbessert die Schlammeigenschaften":"",/reduziert.{0,80}energie/i.test(hay)?"Reduziert Energie- und Produktverbrauch":"",/biologisch verträglich/i.test(hay)?"Biologisch verträglich":""]);
    result.applications=/kläranlage|abwasserreinigung/i.test(hay)?["Biologische Abwasserreinigung"]:[];
  }
  return result;
}

let productImportQueue=[];
let productImportProcessing=false;
function productImportQuality(type,inferred,rawText){
  const checks=[
    ["Produkt erkannt",Boolean(inferred.name)],
    ["Dokumenttyp erkannt",type!=="other"],
    ["Textschicht erkannt",Boolean(rawText)],
    ["Materialnummer erkannt",Boolean(inferred.materialNumber)],
    ["Dokumentstand erkannt",Boolean(inferred.documentDate)]
  ];
  if(type==="sds")checks.push(["Technische Daten erkannt",Boolean(inferred.technical.state||inferred.technical.ph||inferred.technical.density)],["Gefahrendaten erkannt",Boolean(inferred.safety.signalWord||(inferred.safety.hazardStatements||[]).length||inferred.safety.unNumber)]);
  if(type==="factsheet")checks.push(["Anwendungen erkannt",Boolean(inferred.applications.length)],["Probleme erkannt",Boolean(inferred.problems.length)],["Nutzen erkannt",Boolean(inferred.benefits.length)]);
  const score=Math.round(checks.filter(x=>x[1]).length/checks.length*100);
  return {score,checks};
}
function importStatusLabel(status){return ({queued:"Wartet",reading:"PDF wird eingelesen",analyzing:"Wissensanalyse läuft",ready:"Zur Prüfung bereit",saved:"Gespeichert",error:"Fehler"})[status]||status}
function renderProductImportQueueStatus(){
  const host=$("#productImportStatus");if(!host)return;
  const active=productImportQueue.filter(x=>x.status!=="saved");
  if(!productImportQueue.length){host.innerHTML="";return}
  const completed=productImportQueue.filter(x=>["ready","saved","error"].includes(x.status)).length;
  host.innerHTML=`<section class="import-queue"><div class="section-heading"><div><p class="eyebrow">PDF-Import</p><h2>Importwarteschlange</h2></div><strong>${completed}/${productImportQueue.length}</strong></div><div class="import-progress"><span style="width:${Math.round(completed/productImportQueue.length*100)}%"></span></div><div class="import-queue-list">${productImportQueue.map(item=>`<article><div class="import-state ${item.status}">${item.status==="ready"?"✓":item.status==="error"?"!":item.status==="saved"?"✓":"…"}</div><div><strong>${esc(item.file.name)}</strong><small>${importStatusLabel(item.status)}${item.quality?` · Qualität ${item.quality.score}%`:""}</small></div>${item.status==="ready"?`<button class="button secondary compact" type="button" data-review-import="${item.id}">Prüfen</button>`:""}</article>`).join("")}</div>${active.length?'<p class="muted-small">Die Verarbeitung läuft lokal weiter. Du kannst währenddessen andere Bereiche der App öffnen.</p>':'<button class="button secondary compact" id="clearImportQueue" type="button">Abgeschlossene Liste leeren</button>'}</section>`;
  $$('[data-review-import]').forEach(b=>b.onclick=()=>{const item=productImportQueue.find(x=>x.id===b.dataset.reviewImport);if(item)showProductImportReview(item.file,item.type,item.inferred,item.rawText,item)});
  const clear=$("#clearImportQueue");if(clear)clear.onclick=()=>{productImportQueue=[];renderProductImportQueueStatus()};
}
async function processProductImportQueue(){
  if(productImportProcessing)return;productImportProcessing=true;
  while(true){
    const item=productImportQueue.find(x=>x.status==="queued");if(!item)break;
    try{item.status="reading";renderProductImportQueueStatus();await new Promise(r=>setTimeout(r,30));
      item.tempFileId=item.tempFileId||`import-${item.id}`;await storeProductFile(item.tempFileId,item.file);
      item.rawText=await extractPdfTextBasic(item.file);item.status="analyzing";renderProductImportQueueStatus();await new Promise(r=>setTimeout(r,60));
      item.type=detectDocumentType(item.rawText,item.file.name);item.inferred=inferProductFromPdf(item.rawText,item.file.name,item.type);item.quality=productImportQuality(item.type,item.inferred,item.rawText);item.status="ready";
    }catch(error){console.error(error);item.status="error";item.error=error.message}
    renderProductImportQueueStatus();await new Promise(r=>setTimeout(r,20));
  }
  productImportProcessing=false;renderProductImportQueueStatus();
}
function enqueueProductPdfs(files){
  const pdfs=[...files].filter(f=>f.type==="application/pdf"||/\.pdf$/i.test(f.name));
  for(const file of pdfs)productImportQueue.push({id:makeId(),file,status:"queued",createdAt:new Date().toISOString()});
  renderProductImportQueueStatus();processProductImportQueue();
}

function openProductDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open("abwasser-product-documents-v1",1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("files"))req.result.createObjectStore("files")};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function storeProductFile(key,file){const db=await openProductDb();const record={blob:file instanceof Blob?file:new Blob([file],{type:file?.type||"application/pdf"}),fileName:file?.name||"Dokument.pdf",mimeType:file?.type||"application/pdf",size:file?.size||0,storedAt:new Date().toISOString()};return new Promise((resolve,reject)=>{const tx=db.transaction("files","readwrite");tx.objectStore("files").put(record,key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};tx.onabort=()=>{db.close();reject(tx.error||new Error("IndexedDB-Transaktion abgebrochen"))}})}
async function getProductFile(key){const db=await openProductDb();return new Promise((resolve,reject)=>{const req=db.transaction("files","readonly").objectStore("files").get(key);req.onsuccess=()=>{const value=req.result;db.close();resolve(value?.blob instanceof Blob?value.blob:value instanceof Blob?value:null)};req.onerror=()=>{db.close();reject(req.error)}})}
async function deleteProductFile(key){const db=await openProductDb();return new Promise((resolve,reject)=>{const tx=db.transaction("files","readwrite");tx.objectStore("files").delete(key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}

const compactPlantSnapshots=new WeakMap();
const r44RuntimeTest=document.documentElement.dataset.r44StorageTest==="true";
const r44Scope=r44RuntimeTest?(new URLSearchParams(location.search).get("r44-scope")||STORAGE_TEST_SCOPE):null;
const manualCommunicationBootScope=manualCommunicationScope();
let plantRuntime=null,plantCommittedView=[],plantRuntimeWriteBlocked=false;
if(r44RuntimeTest){
  for(const name of ["click","submit","change","input"])document.addEventListener(name,event=>{
    if(!plantRuntime?.busy)return;
    // Keep typed draft events available to the visit autosave queue.
    if(event.type==="input"&&event.target.closest?.(".visit-workspace"))return;
    if(event.type==="change"&&event.target.matches?.(".visit-workspace input:not([data-check]):not([type=file]),.visit-workspace textarea,.visit-workspace select"))return;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  window.addEventListener("beforeunload",event=>{if(plantRuntime?.busy){event.preventDefault();event.returnValue="";}});
}
if(!r44RuntimeTest)localStorage.removeItem(STORAGE_BACKUP+"-import-reserve");
let loadedPlantPayload=r44RuntimeTest?null:localStorage.getItem(STORAGE_PLANTS);
let plantStorageReadError=null;
let plants=loadPlants();
let activePlantId=localStorage.getItem(STORAGE_ACTIVE_PLANT)||plants[0]?.id||"";
if(activePlantId&&!plants.some(p=>p.id===activePlantId))activePlantId=plants[0]?.id||"";
if(!r44RuntimeTest&&!plantStorageReadError)ensureBuiltInDemoPlant();

const state={
  view:"dashboard",category:null,query:"",selected:null,favoritesOnly:false,
  favorites:new Set(JSON.parse(localStorage.getItem(STORAGE_FAVORITES)||"[]")),
  openCategories:new Set(JSON.parse(localStorage.getItem(STORAGE_MENU)||"[]")),
  recent:JSON.parse(localStorage.getItem(STORAGE_RECENT)||"[]")
};

let isRestoringHistoryNavigation=false;
let historyNavigationInitialized=false;

const categories=[...new Set(visibleCalculators.map(item=>item.category))];
const workspace=$("#workspace");
const cards=$("#calculatorCards");
const menu=$("#categoryMenu");
const count=$("#calculatorCount");
const appView=$("#applicationView");

function loadPlants(){
  try{return parsePlantSnapshot(loadedPlantPayload).map(hydrateStoredPlant);}
  catch(error){
    plantStorageReadError=error instanceof PlantStorageError?error:new PlantStorageError("invalid","Anlagenbestand konnte nicht gelesen werden. Bitte keine Browserdaten löschen. Änderungen bleiben gesperrt.");
    console.error("Anlagenbestand konnte nicht gelesen werden",plantStorageReadError.code);
    return [];
  }
}
function requireWritablePlants(){
  if(plantStorageReadError)throw plantStorageReadError;
  if(typeof r44RuntimeTest!=="undefined"&&r44RuntimeTest){if(!plantRuntime)throw Error("Testdatenbank ist nicht bereit.");if(plantRuntimeWriteBlocked)throw Error("Speicherung nach einem Fehler gesperrt. Entwurf sichern und Seite neu laden.");return;}
  assertPlantRevision(localStorage,STORAGE_PLANTS,loadedPlantPayload);
}
function hydrateStoredPlant(raw){
  const plant=normalizePlant(raw);
  if(raw.importMeta?.storage==="compact")compactPlantSnapshots.set(plant,{raw,baseline:JSON.stringify(plant)});
  return plant;
}
function serializeStoredPlant(plant){
  const snapshot=compactPlantSnapshots.get(plant);
  if(snapshot&&JSON.stringify(plant)===snapshot.baseline)return snapshot.raw;
  if(plant.importMeta?.storage==="compact")return {...plant,importMeta:{...plant.importMeta,storage:"expanded"}};
  return plant;
}
function savePlants({builtInDemoOnly=false,quiet=false,refreshSelector=true,onError}={}){
  if(typeof r44RuntimeTest!=="undefined"&&r44RuntimeTest){if(!quiet)alert("Legacy-Schreibpfad ist im IndexedDB-Testbereich gesperrt.");return false;}
  try{
    requireWritablePlants();
    const previous=loadedPlantPayload;
    let savedPlants=plants;
    if(builtInDemoOnly){
      savedPlants=parsePlantSnapshot(previous);
      const demo=plants.find(plant=>plant.id===BUILT_IN_DEMO_PLANT_ID);
      if(!demo)throw new Error("Testanlage nicht gefunden");
      const index=savedPlants.findIndex(plant=>plant.id===BUILT_IN_DEMO_PLANT_ID);
      if(index<0)savedPlants.push(demo);
      else{
        const parameters={...(savedPlants[index].parameters||{})};
        for(const [key,value] of Object.entries(demo.parameters||{}))if(!String(parameters[key]??"").trim()&&String(value??"").trim())parameters[key]=value;
        savedPlants[index]={...savedPlants[index],parameters};
      }
    }
    const payload=JSON.stringify(builtInDemoOnly?savedPlants:savedPlants.map(serializeStoredPlant));
    writePlantSnapshot(localStorage,{primaryKey:STORAGE_PLANTS,backupKey:STORAGE_BACKUP,expected:previous,payload});
    loadedPlantPayload=payload;
  }catch(error){
    console.error("Anlagendaten konnten nicht gespeichert werden",error);
    if(typeof onError==="function")onError(error);
    if(!quiet)alert(error instanceof PlantStorageError?error.message:"Die Anlagendaten konnten im Browser nicht gespeichert werden. Bitte freien Speicher prüfen und die Seite nicht schließen.");
    return false;
  }
  // Selection is not part of the durable plant record. A failure here must
  // never turn a successful plant write into a reported failed save.
  try{
    if(activePlantId){if(localStorage.getItem(STORAGE_ACTIVE_PLANT)!==activePlantId)localStorage.setItem(STORAGE_ACTIVE_PLANT,activePlantId);}
    else if(localStorage.getItem(STORAGE_ACTIVE_PLANT)!==null)localStorage.removeItem(STORAGE_ACTIVE_PLANT);
    if(refreshSelector)renderPlantSelector();
  }catch(error){
    console.warn("Anlagenauswahl konnte nicht aktualisiert werden",error);
    if(!quiet)alert("Die Anlagenakten wurden gespeichert. Die aktuelle Anlagenauswahl konnte nicht aktualisiert werden.");
  }
  return true;
}
async function persistPlants(options={}){
  if(!r44RuntimeTest)return savePlants(options);
  try{
    requireWritablePlants();
    await plantRuntime.commit(plants.map(serializeStoredPlant),{allowDelete:options.allowDelete===true});
    plantCommittedView=structuredClone(plants);
  }catch(error){
    plantRuntimeWriteBlocked=true;
    if(typeof options.onError==="function")options.onError(error);
    if(!options.quiet)alert(error.message||"Anlagenakte konnte nicht gespeichert werden. Entwurf prüfen.");
    return false;
  }
  try{
    if(activePlantId)localStorage.setItem(STORAGE_ACTIVE_PLANT,activePlantId);
    if(options.refreshSelector!==false)renderPlantSelector();
    window.dispatchEvent(new CustomEvent("plantai:plants-committed"));
  }catch(error){console.warn("Auswahl konnte nicht aktualisiert werden",error);}
  return true;
}
function activePlant(){return plants.find(p=>p.id===activePlantId)||null}
function selectPlantForNavigation(id){
  if(!plants.some(plant=>plant.id===id))return false;
  // Navigation is not a plant edit: keep the selection in memory if the
  // browser cannot persist the small UI preference at quota.
  try{if(localStorage.getItem(STORAGE_ACTIVE_PLANT)!==id)localStorage.setItem(STORAGE_ACTIVE_PLANT,id);}
  catch(error){console.warn("Anlagenauswahl konnte nicht dauerhaft gespeichert werden",error);}
  activePlantId=id;
  renderPlantSelector();
  return true;
}
function fmt(value,digits=3){
  const num=Number(String(value).replace(",","."));
  return Number.isFinite(num)?num.toLocaleString("de-DE",{
    minimumFractionDigits:0,
    maximumFractionDigits:digits
  }):"–";
}
function esc(value=""){
  return String(value).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"}[m]));
}
function fmtInteger(value){
  const num=Number(String(value).replace(/\./g,"").replace(",","."));
  return Number.isFinite(num)?num.toLocaleString("de-DE",{maximumFractionDigits:0}):"–";
}
function processLabel(value){
  return mainProcessOptions.find(([key])=>key===value)?.[1]||value||"–";
}
function processStageLabels(values){
  return (Array.isArray(values)?values:[]).map(value=>processStageOptions.find(([key])=>key===value)?.[1]||value);
}
function normalizeTel(value=""){return String(value).replace(/[^\d+]/g,"")}
function communicationAllowed(){return outboundCommunicationAllowed(undefined,{runtimeTest:r44RuntimeTest});}
// Manual local notes are permitted in the isolated demo as well as personal
// workspace, never in the organization preview or R44 storage harness.
function manualCommunicationScope(){
  if(r44RuntimeTest)return "";
  try{
    const mode=localStorage.getItem("vta-workspace-mode-v01");
    const organization=localStorage.getItem("vta-demo-organization-active-v01");
    if((mode!==null&&mode!=="production"&&mode!=="demo")||(organization!==null&&organization!=="0"))return "";
    return mode||"production";
  }catch{return "";}
}
function currentManualCommunicationScope(){
  const scope=manualCommunicationScope();
  return scope&&scope===manualCommunicationBootScope?scope:"";
}
function telLink(value=""){
  const tel=normalizeTel(value);
  return tel?(communicationAllowed()?`<a class="contact-link" href="tel:${tel}">${esc(value)}</a>`:esc(value)):"–";
}
function mailLink(value=""){
  return value?(communicationAllowed()?`<a class="contact-link" href="mailto:${esc(value)}">${esc(value)}</a>`:esc(value)):"–";
}
function mailtoHref({to="",subject="",body=""}={}){
  const recipient=String(to||"").trim();
  const params=[];
  if(subject)params.push(`subject=${encodeURIComponent(String(subject))}`);
  if(body){
    const normalizedBody=String(body).replace(/\r?\n/g,"\r\n");
    params.push(`body=${encodeURIComponent(normalizedBody)}`);
  }
  return `mailto:${recipient}${params.length?`?${params.join("&")}`:""}`;
}
function openMailClient(mailData){
  if(!communicationAllowed())return;
  const href=mailtoHref(mailData);
  // Direkte Navigation innerhalb des echten Klickereignisses funktioniert in
  // Safari/iOS/iPadOS, macOS-Browsern und Windows-Browsern am zuverlässigsten.
  window.location.assign(href);
}
function addCommunicationEntry(plant,{type,title,recipient="",subject="",note="",reviewPending=true}){
  if(!communicationAllowed())return false;
  const before=plant.communications;
  const entry=normalizeCommunication({id:makeId(),type,title,recipient,subject,note,reviewPending,
    createdAt:new Date().toISOString(),employee:employeeDisplayName()});
  plant.communications=[...(before||[]),entry];
  if(!savePlants({refreshSelector:false})){plant.communications=before;return false;}
  refreshActivityBadge();
  return true;
}
function refreshActivityBadge(){
  const badge=$("#r30ActivityCount");
  if(badge)badge.textContent=String(pendingActivities(plants).length);
}
function decodeContact(value){try{return decodeURIComponent(value);}catch{return value;}}
function bindCommunicationLinks(plant){
  appView.querySelectorAll('a[href^="tel:"]:not([data-directory-call])').forEach(link=>{
    if(link.dataset.communicationBound)return;
    link.dataset.communicationBound="true";
    link.addEventListener("click",event=>{
      const number=decodeContact((link.getAttribute("href")||"").replace(/^tel:/i,""));
      event.preventDefault();if(addCommunicationEntry(plant,{type:"phone",title:"Anruf gestartet",recipient:number,note:link.textContent.trim()}))window.location.href=link.href;
    });
  });
  appView.querySelectorAll('a[href^="mailto:"]:not([data-mail-action]):not([data-directory-mail])').forEach(link=>{
    if(link.dataset.communicationBound)return;
    link.dataset.communicationBound="true";
    link.addEventListener("click",event=>{
      const href=link.getAttribute("href")||"";
      const recipient=decodeContact(href.replace(/^mailto:/i,"").split("?")[0]);
      event.preventDefault();if(addCommunicationEntry(plant,{type:"mail",title:"E-Mail geöffnet",recipient,note:link.textContent.trim()}))window.location.href=href;
    });
  });
}
function bindCommercialMailActions(plant){
  const actions={
    order:requestMailData(plant,"order"),
    offer:requestMailData(plant,"offer")
  };
  $$('[data-mail-action]').forEach(link=>{
    const actionType=link.dataset.mailAction;
    const data=actions[actionType];
    if(!data)return;
    if(!communicationAllowed()){link.removeAttribute("href");link.setAttribute("aria-disabled","true");return;}
    link.href=mailtoHref(data);
    link.addEventListener("click",event=>{
      event.preventDefault();
      if(addCommunicationEntry(plant,{
        type:"mail",
        title:actionType==="order"?"Bestellanforderung geöffnet":"Angebotsanforderung geöffnet",
        recipient:data.to||"",
        subject:data.subject
      }))openMailClient(data);
    });
  });
}
function requestMailData(plant,type){
  const isOrder=type==="order";
  const plantName=plant.master?.name||"Unbenannte Anlage";
  const plantNumber=plant.master?.internalNumber||"nicht hinterlegt";
  const operator=plant.operator?.name||"nicht hinterlegt";
  const location=[plant.address?.postalCode,plant.address?.city].filter(Boolean).join(" ")||"nicht hinterlegt";
  const sender=employeeDisplayName();
  const senderCompany=employeeProfile.company||"";
  const senderPhone=employeeProfile.mobile||employeeProfile.phone||"";
  const senderMail=employeeProfile.email||"";
  const subject=`${isOrder?"Bestellanforderung":"Angebotsanforderung"} – ${plantName} (${plantNumber})`;
  const requestFields=isOrder
    ?`Benötigtes Produkt / Ersatzteil:

Material- oder Artikelnummer:

Menge:

Gewünschter Liefertermin:

Lieferadresse / Ansprechpartner:

Kostenstelle / Projekt:
`
    :`Angefragtes Produkt / Leistung:

Ausgangssituation / Aufgabenstellung:

Gewünschter Leistungsumfang:

Benötigte Menge / Dimensionierung:

Gewünschter Angebots- oder Ausführungstermin:

Besondere technische Anforderungen:
`;
  const body=`Guten Tag,

bitte ${isOrder?"prüfen und die folgende Bestellung veranlassen":"für die nachfolgende Anlage ein Angebot erstellen"}.

ANLAGENDATEN
Anlage: ${plantName}
Anlagennummer: ${plantNumber}
Betreiber / Kunde: ${operator}
Standort: ${location}

ANFRAGE
${requestFields}
Zusätzliche Hinweise:

Vielen Dank.

Freundliche Grüße
${sender}${senderCompany?`
${senderCompany}`:""}${senderPhone?`
Telefon: ${senderPhone}`:""}${senderMail?`
E-Mail: ${senderMail}`:""}`;
  return {subject,body};
}
function renderCommercialMailActions(plant){
  if(!communicationAllowed())return `<p class="form-note">Externe E-Mail-Aktionen sind in diesem Arbeitsbereich deaktiviert.</p>`;
  const order=requestMailData(plant,"order");
  const offer=requestMailData(plant,"offer");
  return `<section class="dashboard-section compact-section commercial-mail-actions">
    <div class="section-heading"><div><p class="eyebrow">E-Mail-Schnellaktionen</p><h2>Anforderung vorbereiten</h2><p class="form-note">Öffnet das auf dem Gerät eingerichtete Standard-Mailprogramm. Empfänger und fehlende Angaben können dort ergänzt werden.</p></div></div>
    <div class="commercial-action-grid">
      <a class="commercial-action-card order" data-mail-action="order" href="${esc(mailtoHref(order))}"><span class="commercial-action-icon" aria-hidden="true">↗</span><div><strong>Bestellung anfordern</strong><small>Vorlage mit Anlagen-, Liefer- und Artikeldaten öffnen</small></div></a>
      <a class="commercial-action-card offer" data-mail-action="offer" href="${esc(mailtoHref(offer))}"><span class="commercial-action-icon" aria-hidden="true">€</span><div><strong>Angebot anfordern</strong><small>Technische Angebotsanfrage mit Anlagenbezug öffnen</small></div></a>
    </div>
  </section>`;
}
function parseLegacyGps(gps=""){
  const match=String(gps).trim().match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
  return match?{latitude:match[1].replace(",","."),longitude:match[2].replace(",",".")}:{latitude:"",longitude:""};
}
function nextInternalNumber(){
  const maximum=plants.reduce((max,plant)=>{
    const match=String(plant.master?.internalNumber||"").match(/ANL-(\d+)/i);
    return Math.max(max,match?Number(match[1]):0);
  },0);
  return `ANL-${String(maximum+1).padStart(4,"0")}`;
}
function multiSelectField(name,label,selectedValues,options){
  const selected=new Set(Array.isArray(selectedValues)?selectedValues:[]);
  return `<fieldset class="field-label span-2 option-fieldset"><legend>${label}</legend>
    <div class="chip-grid">${options.map(([value,text])=>`<label class="check-chip"><input type="checkbox" name="${name}" value="${value}" ${selected.has(value)?"checked":""}><span>${text}</span></label>`).join("")}</div>
  </fieldset>`;
}


function procedureConfig(plant){
  const main=plant?.master?.mainProcess||"activated-sludge";
  const stages=new Set(Array.isArray(plant?.master?.processStages)?plant.master.processStages:[]);
  return {
    main,
    primary:stages.has("primary-clarification"),
    precipitation:["pre-precipitation","simultaneous-precipitation","post-precipitation"].some(x=>stages.has(x))||(plant?.dosingSystems||[]).some(x=>x.purpose==="precipitant"),
    digestion:stages.has("sludge-digestion"),
    dewatering:stages.has("sludge-dewatering")||Boolean(plant?.sludgeDewatering?.enabled),
    filtration:["sand-filtration","cloth-filtration","disc-filtration","microfiltration","ultrafiltration","activated-carbon","ozonation","uv"].some(x=>stages.has(x))
  };
}
function procedureSvg(plant,{interactive=true}={}){
  const c=procedureConfig(plant);
  const biological={
    "sbr":["SBR-Becken","sbr"],
    "mbr":["MBR / Membran","mbr"],
    "trickling-filter":["Tropfkörper","trickling"],
    "rotating-biological-contactor":["Scheibentauchkörper","rbc"],
    "constructed-wetland":["Pflanzenkläranlage","wetland"],
    "lagoon":["Abwasserteich","lagoon"]
  }[c.main]||["Belebungsbecken","activated"];
  const flow=[];
  flow.push({id:"inlet",label:"Zulauf",kind:"inlet"});
  if(c.primary)flow.push({id:"primary",label:"Vorklärung",kind:"clarifier"});
  flow.push({id:"biology",label:biological[0],kind:biological[1]});
  if(c.main!=="sbr"&&c.main!=="mbr"&&c.main!=="constructed-wetland"&&c.main!=="lagoon")flow.push({id:"secondary",label:"Nachklärung",kind:"clarifier"});
  if(c.filtration)flow.push({id:"filtration",label:"Weitergehende Reinigung",kind:"filter"});
  flow.push({id:"outlet",label:"Ablauf",kind:"outlet"});
  const gap=150, start=70, y=118;
  const width=Math.max(760,start*2+(flow.length-1)*gap);
  const nodes=flow.map((n,i)=>{
    const x=start+i*gap;
    let shape='';
    if(n.kind==='clarifier')shape=`<circle cx="${x}" cy="${y}" r="43" class="proc-water"/><g class="proc-rotor"><line x1="${x}" y1="${y}" x2="${x+36}" y2="${y}"/><circle cx="${x}" cy="${y}" r="5"/></g>`;
    else if(n.kind==='trickling')shape=`<circle cx="${x}" cy="${y}" r="43" class="proc-media"/><g class="proc-rotor"><line x1="${x-34}" y1="${y}" x2="${x+34}" y2="${y}"/><circle cx="${x}" cy="${y}" r="5"/></g>`;
    else if(n.kind==='outlet'||n.kind==='inlet')shape=`<rect x="${x-42}" y="${y-29}" width="84" height="58" rx="18" class="proc-${n.kind}"/>`;
    else shape=`<rect x="${x-55}" y="${y-43}" width="110" height="86" rx="22" class="proc-water"/>${['activated','sbr','mbr'].includes(n.kind)?`<g class="proc-bubbles">${[-30,-10,12,31].map((dx,j)=>`<circle cx="${x+dx}" cy="${y+24-j%2*8}" r="3"/>`).join('')}</g>`:''}${n.kind==='mbr'?`<g class="proc-membrane"><line x1="${x-18}" y1="${y-25}" x2="${x-18}" y2="${y+25}"/><line x1="${x}" y1="${y-25}" x2="${x}" y2="${y+25}"/><line x1="${x+18}" y1="${y-25}" x2="${x+18}" y2="${y+25}"/></g>`:''}`;
    return `<g class="procedure-node ${interactive?'is-interactive':''}" data-procedure-node="${n.id}" tabindex="${interactive?'0':'-1'}" role="${interactive?'button':'img'}" aria-label="${n.label}">${shape}<text x="${x}" y="${y+66}" text-anchor="middle">${n.label}</text></g>`;
  }).join('');
  const pipes=flow.slice(0,-1).map((_,i)=>{const x1=start+i*gap+55,x2=start+(i+1)*gap-55;return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="proc-pipe"/>`}).join('');
  const extras=[];
  if(c.precipitation){const x=start+Math.max(1,flow.findIndex(n=>n.id==='biology'))*gap;extras.push(`<g class="procedure-node ${interactive?'is-interactive':''}" data-procedure-node="precipitation" tabindex="${interactive?'0':'-1'}"><rect x="${x-38}" y="12" width="76" height="48" rx="15" class="proc-dose"/><path d="M ${x} 60 L ${x} 78" class="proc-dose-line"/><text x="${x}" y="4" text-anchor="middle">Fällung</text></g>`)}
  if(c.digestion||c.dewatering){let x=start+Math.max(2,flow.length-2)*gap; if(c.digestion)extras.push(`<g class="procedure-node ${interactive?'is-interactive':''}" data-procedure-node="digestion" tabindex="${interactive?'0':'-1'}"><path d="M ${x-38} 244 L ${x-30} 194 Q ${x} 160 ${x+30} 194 L ${x+38} 244 Z" class="proc-sludge"/><text x="${x}" y="267" text-anchor="middle">Faulung</text></g>`); if(c.dewatering)extras.push(`<g class="procedure-node ${interactive?'is-interactive':''}" data-procedure-node="dewatering" tabindex="${interactive?'0':'-1'}"><rect x="${x+75}" y="194" width="100" height="58" rx="17" class="proc-sludge"/><text x="${x+125}" y="277" text-anchor="middle">Entwässerung</text></g>`)}
  return `<div class="procedure-visual" style="--procedure-width:${width}px"><svg viewBox="0 0 ${width} 290" role="img" aria-label="Dynamisches Verfahrensschema">${pipes}${nodes}${extras.join('')}</svg></div>`;
}
function procedureCard(plant,{preview=false}={}){
  return `<section class="procedure-card ${preview?'procedure-preview-card':''}"><div class="section-heading"><div><p class="eyebrow">Digitales Anlagenschema</p><h2>${preview?'Live-Vorschau':esc(processLabel(plant.master?.mainProcess))}</h2><p class="form-note">Die Darstellung wird automatisch aus Hauptverfahren und Verfahrensstufen aufgebaut.</p></div><button type="button" class="text-button procedure-pause">Animation pausieren</button></div>${procedureSvg(plant)}<div class="procedure-selection" aria-live="polite">Anlagenteil antippen, um ihn hervorzuheben.</div></section>`;
}
function bindProcedureCard(root=document){
  root.querySelectorAll('.procedure-card').forEach(card=>{
    card.querySelector('.procedure-pause')?.addEventListener('click',e=>{const paused=card.classList.toggle('paused');e.currentTarget.textContent=paused?'Animation starten':'Animation pausieren'});
    card.querySelectorAll('[data-procedure-node]').forEach(node=>{
      const activate=()=>{card.querySelectorAll('[data-procedure-node]').forEach(n=>n.classList.remove('selected'));node.classList.add('selected');const label=node.getAttribute('aria-label')||node.querySelector('text')?.textContent||'Anlagenteil';card.querySelector('.procedure-selection').textContent=`${label} ausgewählt`};
      node.addEventListener('click',activate);node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate()}});
    });
  });
}

function locationQuery(plant){
  const latitude=String(plant.address?.latitude||"").replace(",",".").trim();
  const longitude=String(plant.address?.longitude||"").replace(",",".").trim();
  if(latitude&&longitude)return `${latitude},${longitude}`;
  const gps=(plant.address?.gps||"").trim();
  if(gps)return gps;
  return [
    plant.address?.street,
    plant.address?.postalCode,
    plant.address?.city,
    plant.address?.country
  ].filter(Boolean).join(", ");
}
function googleMapsUrls(plant){
  const query=encodeURIComponent(locationQuery(plant));
  return {
    show:`https://www.google.com/maps/search/?api=1&query=${query}`,
    navigate:`https://www.google.com/maps/dir/?api=1&destination=${query}`,
    embed:`https://www.google.com/maps?q=${query}&output=embed`,
    street:`https://www.google.com/maps/search/?api=1&query=${query}`
  };
}
function loadGoogleMapsApi(){
  if(window.google?.maps?.importLibrary)return Promise.resolve(window.google.maps);
  if(googleMapsApiPromise)return googleMapsApiPromise;
  const apiKey=localStorage.getItem(STORAGE_GOOGLE_MAPS_KEY)?.trim();
  if(!apiKey)return Promise.reject(new Error("Google Maps API-Schlüssel fehlt."));
  googleMapsApiPromise=new Promise((resolve,reject)=>{
    const callbackName="__vtaGoogleMapsReady";
    const script=document.createElement("script");
    const cleanup=()=>{delete window[callbackName];script.remove()};
    window[callbackName]=()=>{
      cleanup();
      if(window.google?.maps?.importLibrary)resolve(window.google.maps);
      else{googleMapsApiPromise=null;reject(new Error("Google Maps importLibrary ist nicht verfügbar."))}
    };
    script.src=`https://maps.googleapis.com/maps/api/js?${new URLSearchParams({key:apiKey,loading:"async",v:"weekly",callback:callbackName})}`;
    script.async=true;script.defer=true;
    script.onerror=()=>{cleanup();googleMapsApiPromise=null;reject(new Error("Google Maps konnte nicht geladen werden."))};
    document.head.appendChild(script);
  }).catch(error=>{googleMapsApiPromise=null;throw error});
  return googleMapsApiPromise;
}
function mapsButtons(plant){
  const urls=googleMapsUrls(plant);
  return `<div class="map-actions">
    <a class="button primary" href="${urls.navigate}" target="_blank" rel="noopener">Navigation starten</a>
    <a class="button secondary" href="${urls.show}" target="_blank" rel="noopener">Standort in Google Maps</a>
    <a class="button secondary" href="${urls.street}" target="_blank" rel="noopener">Street View prüfen</a>
  </div>`;
}

function enableDecimalInputs(root=document){
  root.querySelectorAll('input[type="number"]').forEach(input=>{
    // Explizit gesetzte Schrittweiten (z. B. GPS mit step="any") nicht überschreiben.
    if(!input.hasAttribute("step"))input.step="0.001";
    input.inputMode="decimal";
  });
}
function persistMenu(){localStorage.setItem(STORAGE_MENU,JSON.stringify([...state.openCategories]))}
function filtered(){
  const query=state.query.trim().toLowerCase();
  return visibleCalculators.filter(item=>
    (!state.category||item.category===state.category)&&
    (!state.favoritesOnly||state.favorites.has(item.id))&&
    (!query||`${item.name} ${item.short} ${item.category}`.toLowerCase().includes(query))
  );
}
function categoryCount(category){return visibleCalculators.filter(item=>item.category===category).length}
function renderPlantSelector(){
  const select=$("#activePlantSelect");
  select.innerHTML=plants.length
    ? plants.map(p=>`<option value="${p.id}" ${p.id===activePlantId?"selected":""}>${esc(p.master.name||"Unbenannte Anlage")}</option>`).join("")
    : `<option value="">Keine Anlage angelegt</option>`;
  select.disabled=!plants.length;
  const plant=activePlant();
  $("#activePlantBadge").textContent=plant?plant.master.name||"Unbenannte Anlage":"Keine Anlage ausgewählt";
}
function renderCategoryMenu(){
  if(!menu)return updatePrimaryNavigation();
  menu.innerHTML=categories.map(category=>{
    const meta=categoryMeta[category]||{icon:"•",description:""};
    const active=state.category===category&&!state.favoritesOnly;
    return `<button class="category-nav-item ${active?"active":""}" type="button" data-category="${category}" title="${esc(meta.description||category)}">
      <span class="category-nav-icon">${meta.icon}</span>
      <span class="category-nav-copy"><strong>${category}</strong><small>${esc(meta.description||"")}</small></span>
      <span class="category-nav-count">${categoryCount(category)}</span>
    </button>`;
  }).join("");
  $$('[data-category]').forEach(button=>button.onclick=()=>{showCategory(button.dataset.category);closeMobileSidebar()});
  updatePrimaryNavigation();
}
function updatePrimaryNavigation(){
  $$('[data-primary-view]').forEach(button=>{
    const target=button.dataset.primaryView;
    const calculatorActive=target==="calculators"&&state.view==="calculators";
    const plantActive=target==="plants"&&["plants","plantForm","plantDashboard","limits","traffic"].includes(state.view);
    button.classList.toggle("active",calculatorActive||plantActive);
  });
  $$('[data-global-view]').forEach(button=>{
    const target=button.dataset.globalView;
    const active=(target==="today"&&state.view==="dashboard")||state.view===`global-${target}`||(target==="appointments"&&state.view==="global-appointment-editor");
    button.classList.toggle("active",active);
  });
  refreshGlobalNavigationBadges();
}
async function refreshGlobalNavigationBadges(){
  const badge=$("#tenderUnreadBadge");
  if(!badge) return;
  try{
    const unread=await getTenderUnreadCount();
    badge.textContent=String(unread||0);
    badge.classList.toggle("hidden",!unread);
  }catch{
    badge.textContent="0";
    badge.classList.add("hidden");
  }
}
function toggleFavorite(id){
  state.favorites.has(id)?state.favorites.delete(id):state.favorites.add(id);
  localStorage.setItem(STORAGE_FAVORITES,JSON.stringify([...state.favorites]));
  renderCards();renderCategoryMenu();if(state.view==="dashboard")renderDashboard();
}
function renderCards(){
  const list=filtered();
  count.textContent=`${list.length} von ${visibleCalculators.length}`;
  cards.innerHTML=list.length?list.map(item=>`<article class="calculator-card ${state.selected===item.id?"active":""}" data-id="${item.id}" role="button" tabindex="0">
    <span class="category">${item.category}</span>
    <button type="button" class="favorite ${state.favorites.has(item.id)?"active":""}" data-favorite="${item.id}">★</button>
    <h3>${item.name}</h3><p>${item.short}</p>
  </article>`).join(""):`<div class="no-results"><h3>Keine Treffer</h3><p>Suchbegriff oder Filter ändern.</p></div>`;
  $$(".calculator-card").forEach(card=>{
    card.onclick=e=>{if(!e.target.closest(".favorite"))selectCalculator(card.dataset.id)};
    card.onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&!e.target.closest(".favorite")){e.preventDefault();selectCalculator(card.dataset.id)}};
  });
  $$(".favorite").forEach(button=>button.onclick=e=>{e.stopPropagation();toggleFavorite(button.dataset.favorite)});
}
function setBreadcrumb(current=""){
  $("#breadcrumbCurrent").textContent=current;
  $("#breadcrumbSeparator").classList.toggle("hidden",!current);
}
function setView(view){
  state.view=view;
  $(".app-layout").classList.toggle("plant-record-view",view==="plantDashboard");
  $(".app-layout").classList.toggle("plant-edit-view",view==="plantForm");
  $(".app-layout").classList.toggle("calendar-view",["global-appointments","global-appointment-editor"].includes(view));
  $(".app-layout").classList.toggle("task-list-view",view==="global-tasks-global");
  $("#dashboard").classList.toggle("hidden",view!=="dashboard");
  $("#calculatorView").classList.toggle("hidden",view!=="calculators");
  const moduleFocus=view==="calculators"&&["frachtbilanz","biologie"].includes(state.selected);
  $("#calculatorView").classList.toggle("module-focus",moduleFocus);
  $("#mainContent").classList.toggle("module-focus",moduleFocus);
  const applicationVisible=["plants","plantForm","plantDashboard","limits","traffic","profile","profileForm","product-editor","product-detail","product-import"].includes(view)||view.startsWith("global-");
  appView.classList.toggle("hidden",!applicationVisible);
  $("#printButton").classList.toggle("hidden",view!=="calculators"||!state.selected||moduleFocus);
  updatePrimaryNavigation();
  syncBrowserHistory(view);
}

function currentHistoryNavigationState(view=state.view){
  return {
    appNav:true,
    view,
    activePlantId:activePlantId||"",
    globalPage:localStorage.getItem(STORAGE_GLOBAL_PAGE)||"today",
    plantPage:localStorage.getItem(STORAGE_PLANT_PAGE)||"overview",
    category:state.category||"",
    query:state.query||"",
    selected:state.selected||"",
    favoritesOnly:Boolean(state.favoritesOnly)
  };
}
function historyNavigationKey(nav){
  return JSON.stringify([
    nav.view,
    nav.activePlantId,
    nav.globalPage,
    nav.plantPage,
    nav.category,
    nav.query,
    nav.selected,
    nav.favoritesOnly
  ]);
}
function syncBrowserHistory(view){
  if(typeof window==="undefined"||!window.history||isRestoringHistoryNavigation)return;
  const nav=currentHistoryNavigationState(view);
  const key=historyNavigationKey(nav);
  const currentKey=window.history.state?.appNavKey;
  if(!historyNavigationInitialized){
    window.history.replaceState({...nav,appNavKey:key},"");
    historyNavigationInitialized=true;
    return;
  }
  if(currentKey===key)return;
  window.history.pushState({...nav,appNavKey:key},"");
}
function restoreNavigationFromHistory(nav){
  if(!nav?.appNav)return;
  isRestoringHistoryNavigation=true;
  try{
    if(nav.activePlantId&&plants.some(p=>p.id===nav.activePlantId)){
      if(!selectPlantForNavigation(nav.activePlantId))return;
    }
    if(nav.view==="dashboard")return showHome();
    if(nav.view==="calculators"){
      state.query=nav.query||"";
      $("#searchInput").value=state.query;
      if(nav.favoritesOnly)return showFavorites();
      if(nav.selected&&calculators.some(c=>c.id===nav.selected))return selectCalculator(nav.selected);
      if(nav.category)return showCategory(nav.category);
      return state.query?showSearchResults():showAllCalculators();
    }
    if(nav.view==="global-appointment-editor")return showGlobalPage("appointments");
    if(nav.view.startsWith("global-"))return showGlobalPage(nav.view.slice(7));
    if(nav.view==="plants")return showApplication("plants");
    if(nav.view==="plantForm")return showPlantForm();
    if(nav.view==="plantDashboard")return showPlantDashboard(nav.plantPage||"overview");
    if(nav.view==="limits")return showLimits();
    if(nav.view==="traffic")return showTraffic();
    if(nav.view==="profile")return showProfile();
    if(nav.view==="profileForm")return showProfileForm();
    if(nav.view==="global-documents")return showDocuments();
    if(nav.view==="global-products")return showProducts();
    showGlobalPage(nav.globalPage||"today");
  }finally{
    isRestoringHistoryNavigation=false;
  }
}
function showHome(){
  state.category=null;state.query="";state.selected=null;state.favoritesOnly=false;
  $("#searchInput").value="";$("#favoriteFilter").textContent="★ Favoriten";
  setView("dashboard");setBreadcrumb("");renderDashboard();renderCategoryMenu();window.scrollTo({top:0,behavior:"smooth"});
}
function showCategory(category){
  state.category=category;state.favoritesOnly=false;state.selected=null;
  $("#favoriteFilter").textContent="★ Favoriten";setView("calculators");
  const meta=categoryMeta[category]||{};
  $("#catalogEyebrow").textContent="Kategorie";$("#catalogTitle").textContent=category;
  $("#catalogDescription").textContent=meta.description||"Verfügbare Rechner";
  workspace.innerHTML=`<div class="empty-state"><h2>Rechner auswählen</h2><p>Wähle ein Werkzeug aus der Kategorie ${category}.</p></div>`;
  setBreadcrumb(category);renderCards();renderCategoryMenu();
}
function showAllCalculators(){
  state.category=null;state.favoritesOnly=false;state.selected=null;state.query="";
  $("#searchInput").value="";$("#favoriteFilter").textContent="★ Favoriten";setView("calculators");
  $("#catalogEyebrow").textContent="Verfahrenstechnik";$("#catalogTitle").textContent="Alle Rechner";
  $("#catalogDescription").textContent="Alle verfügbaren Rechner, gegliedert nach Fachgebiet.";
  workspace.innerHTML=`<div class="empty-state"><h2>Rechner auswählen</h2><p>Wähle ein Werkzeug aus den Karten.</p></div>`;
  setBreadcrumb("Alle Rechner");renderCards();renderCategoryMenu();
}
function showSearchResults(){
  state.category=null;state.favoritesOnly=false;state.selected=null;setView("calculators");
  $("#catalogEyebrow").textContent="Suche";$("#catalogTitle").textContent="Suchergebnisse";
  $("#catalogDescription").textContent=state.query?`Treffer für „${state.query}“`:"Alle verfügbaren Rechner";
  workspace.innerHTML=`<div class="empty-state"><h2>Rechner auswählen</h2><p>Wähle einen Treffer aus.</p></div>`;
  setBreadcrumb("Suche");renderCards();renderCategoryMenu();
}
function showFavorites(){
  state.category=null;state.favoritesOnly=true;state.selected=null;setView("calculators");
  $("#catalogEyebrow").textContent="Schnellzugriff";$("#catalogTitle").textContent="Favoriten";
  $("#catalogDescription").textContent="Deine lokal auf diesem Gerät gespeicherten Rechner.";
  workspace.innerHTML=`<div class="empty-state"><h2>Favorit auswählen</h2><p>Markiere Rechner über den Stern.</p></div>`;
  setBreadcrumb("Favoriten");$("#favoriteFilter").textContent="Alle Rechner";renderCards();renderCategoryMenu();
}
function selectCalculator(id){
  const calculator=calculators.find(item=>item.id===id);if(!calculator)return;
  state.recent=[id,...state.recent.filter(itemId=>itemId!==id)].slice(0,6);
  localStorage.setItem(STORAGE_RECENT,JSON.stringify(state.recent));
  state.selected=id;state.category=calculator.category;state.favoritesOnly=false;setView("calculators");
  const meta=categoryMeta[calculator.category]||{};
  $("#catalogEyebrow").textContent="Kategorie";$("#catalogTitle").textContent=calculator.category;
  $("#catalogDescription").textContent=meta.description||"Verfügbare Rechner";
  setBreadcrumb(`${calculator.category} › ${calculator.name}`);renderCards();renderCategoryMenu();
  if(["frachtbilanz","biologie"].includes(calculator.id))calculator.render(workspace,activePlant(),{onBack:()=>showAllCalculators()});
  else{calculator.render(workspace,activePlant());injectProfileHelper(workspace,calculator.id);}
  if(innerWidth<1051)workspace.scrollIntoView({behavior:"smooth",block:"start"});
}
function applyPlantPrefill(container,calculatorId,plant,{replaceDefaults=false}={}){
  const applied=[];
  for(const entry of prefillValuesForCalculator(calculatorId,plant)){
    const input=container.querySelector(`#field-${CSS.escape(entry.fieldId)}`);
    if(!input||(!replaceDefaults&&String(input.value??'').trim()))continue;
    input.value=String(entry.value).replace('.',',');
    input.dataset.plantSource=entry.sourceKey;
    const label=input.closest('.field-label');
    label?.classList.add('plant-prefilled-field');
    if(calculatorId==="precipitation"&&entry.fieldId==="price"&&label){
      const [sourceUnit,targetUnit]=entry.note.split(' → ');
      const note=label.querySelector('.plant-price-source')||document.createElement('small');
      note.className='plant-price-source';
      note.textContent=`Aus Anlagenakte: ${String(plant.parameters[entry.sourceKey]).trim().replace('.',',')} ${sourceUnit} → ${input.value} ${targetUnit}`;
      if(!note.parentNode)label.append(note);
      input.addEventListener('input',()=>{
        note.remove();
        label.classList.remove('plant-prefilled-field');
        delete input.dataset.plantSource;
      },{once:true});
    }
    applied.push(entry);
  }
  return applied;
}
function injectProfileHelper(container,calculatorId){
  const plant=activePlant();if(!plant)return;
  const header=container.querySelector("h2");
  if(!header)return;
  const applied=applyPlantPrefill(container,calculatorId,plant,{replaceDefaults:true});
  const box=document.createElement("div");
  box.className="profile-helper";
  box.innerHTML=`<strong>Aktive Anlage: ${esc(plant.master.name||"Unbenannte Anlage")}</strong>
    <span>${applied.length?`${applied.length} Anlagenwert${applied.length===1?' wurde':'e wurden'} übernommen: ${applied.map(entry=>`${esc(entry.sourceLabel)}${entry.note?` (${esc(entry.note)})`:''}`).join(', ')}.`:'Für diesen Rechner sind keine passenden freien Eingabefelder belegt worden.'} Alle Werte bleiben editierbar.</span>
    <div><button type="button" data-prefill-repeat>Freie Felder übernehmen</button><button type="button" data-prefill-open>Anlagenprofil öffnen</button></div>`;
  box.querySelector('[data-prefill-repeat]').onclick=()=>{
    const repeated=applyPlantPrefill(container,calculatorId,plant);
    box.querySelector('span').textContent=repeated.length?`${repeated.length} freie Felder wurden aus der Anlagenakte übernommen.`:'Keine weiteren freien Felder verfügbar.';
  };
  box.querySelector('[data-prefill-open]').onclick=()=>showPlantDashboard("process-engineering");
  header.insertAdjacentElement("afterend",box);
  const reset=container.querySelector("#resetForm");
  const resetCalculator=reset?.onclick;
  if(resetCalculator)reset.onclick=event=>{
    resetCalculator.call(reset,event);
    injectProfileHelper(container,calculatorId);
  };
}
function quickCard({icon,title,text,action,label,status}){
  return `<article class="dashboard-card ${status==="planned"?"planned":""}">
    <span class="dashboard-icon">${icon}</span><div><h3>${title}</h3><p>${text}</p></div>
    ${status==="planned"?`<span class="planned-badge">Geplant</span>`:`<button type="button" class="dashboard-link" data-dashboard-action="${action}">${label||"Öffnen"} →</button>`}
  </article>`;
}
function greeting(){
  const hour=new Date().getHours();
  return hour<11?"Guten Morgen":hour<18?"Guten Tag":"Guten Abend";
}
function upcomingVisits(limit=4){
  const now=Date.now();
  return plants.flatMap(plant=>(plant.visits||[]).map(visit=>({plant,visit,date:isoLocalToDate(visit.start)})))
    .filter(item=>item.date&&item.date.getTime()>=now&&item.visit.status!=="done"&&item.visit.status!=="cancelled")
    .sort((a,b)=>a.date-b.date).slice(0,limit);
}
function dashboardTrafficTally(){
  const tally={green:0,yellow:0,red:0,gray:0};
  plants.forEach(plant=>{
    const levels=evaluations(plant).map(item=>item.evaluation.level);
    let level="gray";
    if(levels.includes("red"))level="red";
    else if(levels.includes("yellow"))level="yellow";
    else if(levels.includes("green"))level="green";
    tally[level]++;
  });
  return tally;
}
const plantZones={
  inlet:{title:"Zulauf und Vorklärung",subtitle:"Frachten, Konzentrationen und hydraulische Belastung",icon:"↘",calculators:["load","concentration","hrt"]},
  biology:{title:"Biologische Stufe",subtitle:"Belebung, Biomasse und Absetzverhalten",icon:"◎",calculators:["loading","sludge-age","svi"]},
  precipitation:{title:"Fällmittelstation",subtitle:"Phosphorelimination und Chemikaliendosierung",icon:"◆",calculators:["precipitation","dose","cost"]},
  clarifier:{title:"Nachklärung",subtitle:"Absetzverhalten und hydraulische Aufenthaltszeit",icon:"◉",calculators:["svi","sludge-age","hrt"]},
  sludge:{title:"Schlammbehandlung",subtitle:"Feststoffmengen, Lagerung und Reichweiten",icon:"≋",calculators:["dw-throughput","dw-cake","tank"]},
  dewatering:{title:"Schlammentwässerung",subtitle:"Maschinenleistung, Polymer und Entsorgung",icon:"▦",calculators:["dw-polymer","dw-retention","dw-disposal","dw-compare"]}
};
function renderPlantAnimation(){
  return `<div class="plant-animation" aria-label="Interaktive schematische Kläranlage aus der Vogelperspektive">
    <img src="plant-hero-base.png" alt="Kläranlage aus der Vogelperspektive. Anlagenteile können angetippt werden.">
    <div class="water-flow flow-a"></div><div class="water-flow flow-b"></div><div class="water-flow flow-c"></div>
    <span class="clarifier-rotor rotor-a"></span><span class="clarifier-rotor rotor-b"></span><span class="clarifier-rotor rotor-c"></span>
    <span class="aeration-bubbles bubbles-a"></span><span class="aeration-bubbles bubbles-b"></span>
    <div class="plant-hotspots" aria-label="Anlagenteile">
      ${Object.entries(plantZones).map(([id,zone])=>`<button type="button" class="plant-hotspot zone-${id}" data-plant-zone="${id}" aria-label="${zone.title} öffnen"><span>${zone.title}</span></button>`).join("")}
    </div>
    <p class="plant-touch-hint">Anlagenteil antippen</p>
    <button class="animation-toggle" id="animationToggle" type="button">Ⅱ Animation pausieren</button>
  </div>`;
}
function renderPlantSheet(){
  return `<div class="plant-sheet-backdrop" id="plantSheetBackdrop" hidden></div>
    <section class="plant-sheet" id="plantSheet" role="dialog" aria-modal="true" aria-labelledby="plantSheetTitle" hidden>
      <div class="plant-sheet-handle" aria-hidden="true"></div>
      <header><div class="plant-sheet-icon" id="plantSheetIcon">◎</div><div><p class="eyebrow">Anlagenbereich</p><h2 id="plantSheetTitle"></h2><p id="plantSheetSubtitle"></p></div><button type="button" class="plant-sheet-close" id="plantSheetClose" aria-label="Bereich schließen">×</button></header>
      <div class="plant-sheet-actions" id="plantSheetActions"></div>
      <button type="button" class="plant-sheet-cancel" id="plantSheetCancel">Schließen</button>
    </section>`;
}
function openPlantSheet(zoneId){
  const zone=plantZones[zoneId];if(!zone)return;
  const sheet=$("#plantSheet"),backdrop=$("#plantSheetBackdrop");
  $("#plantSheetTitle").textContent=zone.title;$("#plantSheetSubtitle").textContent=zone.subtitle;$("#plantSheetIcon").textContent=zone.icon;
  $("#plantSheetActions").innerHTML=zone.calculators.map(id=>{const item=calculators.find(c=>c.id===id);return item?`<button type="button" data-sheet-calculator="${item.id}"><span><strong>${item.name}</strong><small>${item.short}</small></span><b>›</b></button>`:""}).join("");
  sheet.hidden=false;backdrop.hidden=false;requestAnimationFrame(()=>{sheet.classList.add("open");backdrop.classList.add("open")});
  document.body.classList.add("sheet-open");
  $$("[data-plant-zone]").forEach(button=>button.classList.toggle("selected",button.dataset.plantZone===zoneId));
  $$("[data-sheet-calculator]").forEach(button=>button.onclick=()=>{closePlantSheet();selectCalculator(button.dataset.sheetCalculator)});
  setTimeout(()=>$("#plantSheetClose")?.focus(),220);
}
function closePlantSheet(){
  const sheet=$("#plantSheet"),backdrop=$("#plantSheetBackdrop");if(!sheet||sheet.hidden)return;
  sheet.classList.remove("open");backdrop.classList.remove("open");document.body.classList.remove("sheet-open");
  $$("[data-plant-zone]").forEach(button=>button.classList.remove("selected"));
  setTimeout(()=>{sheet.hidden=true;backdrop.hidden=true},220);
}
function renderDashboard(){
  const plant=activePlant();
  const demoMode=localStorage.getItem("vta-workspace-mode-v01")==="demo";
  const previewLimit=5;
  const scoped=scopedPlants();
  const ids=new Set(scoped.map(p=>p.id));
  $("#dashboard").regionPlantIds=selectedRegion==="all"?null:ids;
  const now=new Date();
  const dayKey=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  const appointments=scoped.flatMap(item=>(item.visits||[]).map(visit=>({plant:item,visit,date:isoLocalToDate(visit.start)})))
    .filter(item=>item.date&&item.visit.status!=="cancelled");
  const visitsToday=appointments.filter(item=>item.visit.start?.slice(0,10)===dayKey&&item.visit.status!=="done");
  const upcoming=appointments.filter(item=>item.visit.start?.slice(0,10)>=dayKey&&item.visit.status!=="done")
    .sort((a,b)=>a.date-b.date);
  const nextAppointment=upcoming[0]||null;
  const todayVisits=visitsToday.length;
  const openTasks=scoped.flatMap(plantItem=>(plantItem.actions||[])
    .filter(action=>action.status!=="done")
    .map(action=>({plant:plantItem,action})))
    .sort((a,b)=>Number(Boolean(b.action.dueDate&&b.action.dueDate<dayKey))-Number(Boolean(a.action.dueDate&&a.action.dueDate<dayKey))
      ||Number(b.action.priority==="high")-Number(a.action.priority==="high")
      ||String(a.action.dueDate||"9999").localeCompare(String(b.action.dueDate||"9999")));
  const overdueTasks=openTasks.filter(({action})=>action.dueDate&&action.dueDate<dayKey);
  const salesReminders=salesReminderAlerts(Infinity).filter(item=>ids.has(item.plantId));
  const reviewCount=pendingActivities(scoped).length;
  const sources=fieldSources();
  const duePlants=scoped.map(p=>({p,...visitPriority(p,{today:dayKey,...sources})})).filter(x=>x.score>=35&&!x.rhythm.scheduled).sort((a,b)=>b.score-a.score);
  $("#dashboard").innerHTML=`
    <section class="today-dashboard-hero r30-home-hero" aria-label="Persönliche Tagesübersicht">
      <div class="r30-hero-main"><p class="eyebrow">Persönlicher Arbeitsplatz</p><h1>${esc(employeeProfile.firstName?"Hallo, "+employeeProfile.firstName+".":"Mein Arbeitstag")}</h1><div class="r61-hero-region"><span>Gebiet</span>${regionSelector("dashboardStateFilter")}</div></div>
      <div class="r30-hero-aside"><time datetime="${dayKey}">${now.toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long",year:"numeric"})}</time><div class="r30-hero-metrics" aria-label="Tageskennzahlen">
        <button type="button" class="today-kpi-card" data-dashboard-action="global:tasks-global"><span>Offene Aufgaben</span><strong>${openTasks.length}</strong><small>${overdueTasks.length} überfällig</small></button>
        <button type="button" class="today-kpi-card" data-dashboard-action="global:appointments"><span>Termine heute</span><strong>${visitsToday.length}</strong></button>
        <button type="button" class="today-kpi-card" data-dashboard-action="global:appointments"><span>Besuche im Monat</span><strong id="dashboardMonthlyVisits">${appointments.filter(({visit})=>(visit.appointmentType||"visit")==="visit"&&(visit.status==="done"||visit.modeStatus==="completed")&&visit.start?.slice(0,7)===dayKey.slice(0,7)&&visit.start?.slice(0,10)<=dayKey).length}</strong></button>
      </div></div>
      ${nextAppointment?'<div class="r30-hero-next"><span>Nächster Termin</span><strong>'+esc(nextAppointment.visit.title||nextAppointment.visit.purpose||"Kundentermin")+'</strong><small>'+esc(nextAppointment.plant.master.name||"Kläranlage")+' · '+esc(nextAppointment.date.toLocaleString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}))+'</small></div>':""}
    </section>
    <section class="r30-home-actions" aria-label="Schnellzugriff">
      <h2>Schnellzugriff</h2>
      <button type="button" class="button primary r30-visit-action" data-home-quick="visit"><span class="r30-visit-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></span><span class="r30-visit-label"><strong>Kundenbesuch starten</strong><small>Neuen Besuch beginnen oder fortsetzen</small></span><span aria-hidden="true" class="r30-visit-arrow">›</span></button>
      <div class="r30-action-grid">
      ${[["request","Angebot anfordern","Interne Anfrage","mail"],["order","Bestellung erfassen",demoMode?"Simulierte Bestellung":"Tatsächliche Bestellung","truck"],["appointment","Termin anlegen","Besuch oder Wiedervorlage","calendar"],["contacts","Telefonbuch","Ansprechpartner finden","phone"]].map(([key,title,desc,icon])=>`<button type="button" class="r30-action" data-home-quick="${key}"><span class="r30-action-icon" aria-hidden="true">${homeActionIcon(icon)}</span><strong>${title}</strong><small>${desc}</small></button>`).join("")}</div>
      <div id="homeQuickPanel" hidden></div></section>
    <section class="r30-home-planning" aria-label="Planung und Kommunikation"><button class="r30-planning-link" type="button" data-dashboard-action="global:tour"><strong>Tourenplanung</strong><small>${duePlants.length} Anlagen mit Planungshinweis</small></button><button class="r30-planning-link" type="button" data-dashboard-action="global:activity"><strong>Kommunikation nachtragen</strong><small><span id="r30ActivityCount">${reviewCount}</span> offene Bestätigungen</small></button></section>
    <section class="r30-workday">
      <div class="r30-workday-head"><div><p class="eyebrow">Tagesplanung</p><h2>Dein Arbeitstag</h2></div><span>${openTasks.length+upcoming.length} offene Vorgänge</span></div>
      <div class="dashboard-columns">
      <section class="dashboard-section-list">
        <div class="panel-title"><h2>Aufgaben</h2><button data-dashboard-action="global:tasks-global" type="button">Alle Aufgaben (${openTasks.length}) →</button></div>
        <div class="dashboard-list">${openTasks.length?openTasks.slice(0,previewLimit).map(({plant:taskPlant,action})=>`<button type="button" class="dashboard-row" data-dashboard-open-plant="${esc(taskPlant.id)}" data-dashboard-open-page="tasks" data-dashboard-task="${esc(action.id)}"><strong>${esc(action.title)}</strong><span>${esc(taskPlant.master.name||"Kläranlage")} · ${action.dueDate?`Fällig ${formatShortDate(action.dueDate)}`:"Ohne Fälligkeit"}${action.priority==="high"?" · Hohe Priorität":""}${action.dueDate&&action.dueDate<dayKey?" · Überfällig":""}</span></button>`).join(""):`<p class="dashboard-note">Keine offenen Aufgaben vorhanden.</p>`}</div>
      </section>
      <section class="dashboard-section-list">
        <div class="panel-title"><h2>Termine</h2><button data-dashboard-action="global:appointments" type="button">Alle Termine (${upcoming.length}) →</button></div>
        <div class="dashboard-list">${upcoming.length?upcoming.slice(0,previewLimit).map(item=>`<button type="button" class="dashboard-row dashboard-appointment appointment-kind-${Object.hasOwn(APPOINTMENT_TYPES,item.visit.appointmentType)?item.visit.appointmentType:"visit"}" data-dashboard-open-plant="${esc(item.plant.id)}" data-dashboard-open-page="visits"><strong>${esc(item.visit.title||item.visit.purpose||"Termin")}</strong><span>${esc(item.plant.master.name||"Kläranlage")} · ${esc(item.date.toLocaleString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}))}</span></button>`).join(""):`<p class="dashboard-note">Keine anstehenden Termine.</p>`}</div>
      </section>
      </div>
    </section>
    <section id="dashboard-sales" class="dashboard-section-list r30-sales-workspace">
      <div class="r30-sales-heading"><div><p class="eyebrow">Leistung & Kundenentwicklung</p><h2>Vertriebsübersicht</h2></div><button type="button" class="button secondary r30-sales-report-link" data-dashboard-action="global:reports">Auswertung öffnen →</button></div>
      <div class="r30-sales-grid"><div id="dashboardSalesVolume"></div>
      <div class="r30-sales-offer-column"><div id="dashboardSalesOffers"></div><div class="r30-offer-summary" aria-label="Angebotsstatus"><span>Offene Angebote: <strong id="dashboardOpenOffers">–</strong></span><small id="dashboardOpenOfferValue">${demoMode?"Im Demo-Modus nicht verfügbar":""}</small></div></div></div>
      <div id="dashboardCommercialAlerts"></div>
      ${salesReminders.length?`<div class="dashboard-reminders"><h3>Wiederbestell-Reminder</h3>${salesReminders.map(item=>`<button type="button" class="dashboard-row reminder-${item.level}" data-dashboard-open-plant="${esc(item.plantId)}" data-dashboard-open-page="sales"><strong>${esc(item.plantName)} · ${esc(item.opportunityTitle)}</strong><span>Letzte ${esc(item.referenceLabel)} am ${esc(item.referenceDateLabel)} (${esc(item.referenceDaysLabel)})</span></button>`).join("")}</div>`:""}
    </section>
    <section class="dashboard-section-list"><div class="panel-title"><h2>Aktive Anlage</h2></div><button class="dashboard-row" data-dashboard-action="${plant?"plantDashboard":"plantForm"}" type="button"><strong>${esc(plant?.master?.name||"Keine Anlage ausgewählt")}</strong><span>${plant?"Anlagenakte öffnen →":"Anlage anlegen →"}</span></button></section>
    `;
  bindRegionFilter(renderDashboard,"dashboardStateFilter");
  bindDashboardActions();
  bindHomeQuickActions();
}
function homeActionIcon(icon){
  const paths={mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',truck:'<path d="M3 5h12v12H3zM15 9h3l3 4v4h-6"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/>',phone:'<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 21 3 14 3 5c0-1 1-2 2-2Z"/>'};
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[icon]||'')+'</svg>';
}
function bindHomeQuickActions(){
  const panel=$("#homeQuickPanel");if(!panel)return;
  const close=()=>{panel.hidden=true;panel.innerHTML="";};
  const headings={request:"Für welche Anlage möchtest du ein Angebot anfordern?",order:"Für welche Anlage möchtest du eine Bestellung erfassen?",appointment:"Für welche Anlage möchtest du einen Termin anlegen?",visit:"Welche Anlage möchtest du besuchen?"};
  const selectPlant=id=>{if(!plants.some(p=>p.id===id))return false;try{localStorage.setItem(STORAGE_ACTIVE_PLANT,id);activePlantId=id;renderPlantSelector();}catch{return false;}return true;};
  $$('[data-home-quick]').forEach(button=>button.onclick=()=>{
    const action=button.dataset.homeQuick;
    if(action==="contacts"){close();showGlobalPage("contacts");return;}
    panel.hidden=false;
    const available=scopedPlants().sort((a,b)=>String(a.master?.name||"").localeCompare(String(b.master?.name||""),"de"));
    panel.innerHTML=`<h3>${esc(headings[action])}</h3>${available.length?`<label class="field-label">Anlage auswählen<select id="homeQuickPlant"><option value="">Bitte auswählen</option>${available.map(p=>`<option value="${esc(p.id)}">${esc(p.master?.name||"Unbenannte Anlage")}</option>`).join("")}</select></label><div class="section-actions"><button type="button" class="button primary" id="homeQuickContinue" disabled>Weiter</button><button type="button" class="button secondary" id="homeQuickCancel">Abbrechen</button></div><p role="status" id="homeQuickMessage"></p>`:'<p>Keine Anlage im gewählten Bundesland vorhanden.</p><button class="button primary" type="button" id="homeQuickCreate">Anlage anlegen</button> <button class="button secondary" type="button" id="homeQuickCancel">Abbrechen</button>'}`;
    $("#homeQuickCancel").onclick=close;
    $("#homeQuickCreate")?.addEventListener("click",()=>showPlantForm());
    const select=$("#homeQuickPlant"),next=$("#homeQuickContinue");
    if(!select)return;
    select.onchange=()=>{next.disabled=!select.value;};
    next.onclick=()=>{
      if(action==="order"&&localStorage.getItem("vta-workspace-mode-v01")==="demo"){ $("#homeQuickMessage").textContent="Bestellungen stehen im Demo-Modus nicht zur Verfügung.";return;}
      if(!selectPlant(select.value)){ $("#homeQuickMessage").textContent="Anlage konnte nicht ausgewählt werden.";return;}
      close();
      if(action==="appointment"){showPlantDashboard("visits");showVisitForm();return;}
      if(action==="visit"){showPlantDashboard("overview");$("#startVisit")?.click();return;}
      showPlantDashboard("sales");
      if(action==="request"){const request=$("#openRequestModal");if(request)request.click();else alert("Anfrage im Vertriebsbereich öffnen.");return;}
      const page=appView.querySelector('.plant-page[data-current-page="sales"]');
      const id=activePlantId;
      // The sales panel is mounted by its existing enhancement on the next frame.
      let attempts=0;
      const openOrder=()=>{if(!page?.isConnected||activePlantId!==id||state.view!=="plantDashboard")return;const target=page.querySelector('[data-direct-order]');if(target){target.click();return;}if(++attempts<30)requestAnimationFrame(openOrder);else alert("Bitte Bestellung über den Vertriebsbereich öffnen.");};
      requestAnimationFrame(openOrder);
    };
  });
}
function showContactDirectory(){
  const contacts=contactDirectoryEntries(plants).map((entry,index)=>({...entry,index}));
  appView.innerHTML=`${globalPageHeader("Arbeitsplatz","Telefonbuch","Ansprechpartner aus deinen Anlagenakten. Keine doppelte Kontaktpflege.")}<section class="r30-contact-directory"><div class="section-actions"><button type="button" class="button secondary" id="contactActivity">Kommunikation nachtragen</button></div>${regionSelector()}<label class="field-label">Kontakt suchen<input id="contactDirectorySearch" type="search" placeholder="Name, Anlage, Funktion oder Telefonnummer"></label><p id="contactDirectoryCount" role="status"></p><p id="contactDirectoryDemoNotice" class="dashboard-note" hidden>Externe Anrufe und E-Mails sind in diesem Arbeitsbereich deaktiviert.</p><div id="contactDirectoryList"></div></section>`;
  const search=$("#contactDirectorySearch"),list=$("#contactDirectoryList"),count=$("#contactDirectoryCount");
  const render=()=>{
    const query=search.value.trim().toLocaleLowerCase("de");
    const digits=query.replace(/[^0-9]/g,"");
    const scopedIds=new Set(scopedPlants().map(p=>p.id));
    const rows=contacts.filter(({plant,c})=>scopedIds.has(plant.id)).filter(({plant,c})=>!query||[plant.master?.name,c.name,c.role,c.department,c.phone,c.mobile,c.email].some(v=>String(v||"").toLocaleLowerCase("de").includes(query))||(digits.length>=3&&/^[+\d\s()/.-]+$/.test(query)&&[c.phone,c.mobile].some(n=>String(n||"").replace(/\D/g,"").includes(digits))));
    count.textContent=rows.length+" Kontakt"+(rows.length===1?"":"e");
    const demo=!communicationAllowed(),manualScope=currentManualCommunicationScope();
    $("#contactDirectoryDemoNotice").hidden=!demo;
    list.innerHTML=rows.length?rows.map(({plant,c,index:i})=>{const phone=normalizeTel(c.mobile||c.phone||""),landline=normalizeTel(c.phone||"");return `<article class="r30-contact-card"><div class="r30-contact-main"><strong>${esc(c.name||"Ansprechpartner")}</strong><span>${esc([c.role,c.department].filter(Boolean).join(" · "))}</span><button type="button" class="r30-contact-plant" data-directory-plant="${esc(plant.id)}">${esc(plant.master?.name||"Anlage")} ›</button></div><div class="r30-contact-actions">${demo?`<span>${esc([c.mobile,c.phone,c.email].filter(Boolean).join(" · ")||"Keine Kontaktdaten")}</span>`:`${phone?`<a href="tel:${esc(phone)}" data-directory-call="${i}" aria-label="Anrufen: ${esc(c.name||"Ansprechpartner")}">${homeActionIcon("phone")} ${c.mobile?"Mobil":"Anrufen"}<small>${esc(c.mobile||c.phone)}</small></a>`:""}${landline&&landline!==phone?`<a href="tel:${esc(landline)}" data-directory-call="${i}">Festnetz<small>${esc(c.phone)}</small></a>`:""}${c.email&&/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(c.email)?`<a href="mailto:${esc(c.email)}" data-directory-mail="${i}">${homeActionIcon("mail")} E-Mail</a>`:""}`}${manualScope?`<button type="button" class="button secondary r66-contact-log" data-directory-log="${i}" aria-label="Kommunikation erfassen: ${esc(c.name||plant.master?.name||"Anlage")}">Kommunikation erfassen</button>`:""}</div></article>`;}).join(""):'<div class="empty-panel compact"><p>Keine passenden Kontakte. Ansprechpartner werden in der jeweiligen Anlagenakte gepflegt.</p></div>';
    list.querySelectorAll('[data-directory-call],[data-directory-mail]').forEach(link=>link.addEventListener("click",e=>{
      e.preventDefault();
      if(!communicationAllowed())return;
      const row=contacts[Number(link.dataset.directoryCall??link.dataset.directoryMail)];if(!row)return;
      const phone=link.hasAttribute("data-directory-call"),recipient=link.getAttribute("href").slice(phone?4:7);
      if(addCommunicationEntry(row.plant,{type:phone?"phone":"mail",title:phone?"Anruf gestartet":"E-Mail geöffnet",recipient:decodeContact(recipient),note:row.c.name||""}))window.location.href=link.href;
    }));
    list.querySelectorAll('[data-directory-plant]').forEach(b=>b.onclick=()=>{try{localStorage.setItem(STORAGE_ACTIVE_PLANT,b.dataset.directoryPlant);activePlantId=b.dataset.directoryPlant;renderPlantSelector();showPlantDashboard("overview");}catch{alert("Anlage konnte nicht geöffnet werden.");}});
    list.querySelectorAll('[data-directory-log]').forEach(button=>button.onclick=()=>{
      if(!manualScope||currentManualCommunicationScope()!==manualScope)return alert("Arbeitsbereich geändert. Bitte Seite neu öffnen.");
      const row=contacts[Number(button.dataset.directoryLog)];
      if(row&&scopedIds.has(row.plant.id))showGlobalPage("activity",{manualCall:{plantId:row.plant.id,contactName:row.c.name||""}});
    });
  };
  $("#contactActivity").onclick=()=>showGlobalPage("activity");search.oninput=render;bindRegionFilter(render);render();
}
function bindDashboardActions(){
  $$('[data-dashboard-action]').forEach(button=>button.onclick=()=>{
    const action=button.dataset.dashboardAction;
    if(action?.startsWith("global:"))return showGlobalPage(action.slice(7));
    if(action==="favorites")showFavorites();
    else if(action==="allCalculators")showAllCalculators();
    else if(action==="search"){showAllCalculators();$("#searchInput").focus();}
    else if(["plants","plantForm","plantDashboard","limits","traffic"].includes(action))showApplication(action);
    else showCategory(action);
  });
  $$('[data-dashboard-calculator]').forEach(button=>button.onclick=()=>selectCalculator(button.dataset.dashboardCalculator));
  $$('[data-dashboard-open-plant]').forEach(button=>button.onclick=()=>{
    const plantId=button.dataset.dashboardOpenPlant;
    if(!plantId)return;
    if(!selectPlantForNavigation(plantId))return;
    showPlantDashboard(button.dataset.dashboardOpenPage||"overview");
    if(button.dataset.dashboardTask){
      const card=[...document.querySelectorAll('[data-action-id]')].find(item=>item.dataset.actionId===button.dataset.dashboardTask);
      card?.scrollIntoView({block:"center"});
      card?.querySelector("button")?.focus({preventScroll:true});
    }
  });
}

function globalPageHeader(eyebrow,title,subtitle=""){
  return `<section class="page-header global-page-header"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1>${subtitle?`<p class="subtitle">${esc(subtitle)}</p>`:""}</div></section>`;
}
function renderGlobalPlaceholder(icon,title,text,next=""){
  return `${globalPageHeader("Arbeitsbereich",title,text)}<section class="global-placeholder"><span class="global-placeholder-icon">${icon}</span><h2>${esc(title)}</h2><p>${esc(text)}</p>${next?`<small>${esc(next)}</small>`:""}</section>`;
}

const DOCUMENT_TYPES=[
  ["sds","Sicherheitsdatenblatt"],["factsheet","Factsheet"],["product-data","Produktdatenblatt"],["technical-sheet","Technisches Merkblatt"],
  ["offer","Angebot"],["order-confirmation","Auftragsbestätigung"],["purchase-order","Bestellung"],["delivery-note","Lieferschein"],
  ["invoice","Rechnung"],["credit-note","Gutschrift"],["contract","Vertrag"],["tender","Ausschreibung"],
  ["lab-report","Laborbericht"],["trial-report","Versuchsbericht"],["visit-report","Besuchsbericht"],["certificate","Zertifikat"],["other","Sonstiges"]
];
const DOCUMENT_STATUSES=[["imported","Eingang"],["review","In Prüfung"],["approved","Freigegeben"],["archived","Archiv"]];
function normalizeDocument(d={}){return {id:d.id||makeId(),fileName:d.fileName||"",mimeType:d.mimeType||"application/pdf",size:Number(d.size)||0,importedAt:d.importedAt||new Date().toISOString(),updatedAt:d.updatedAt||new Date().toISOString(),type:d.type||"other",status:d.status||"imported",documentNumber:d.documentNumber||"",documentDate:d.documentDate||"",version:d.version||"",language:d.language||"DE",sender:d.sender||"",recipient:d.recipient||"",customer:d.customer||"",plantId:d.plantId||"",project:d.project||"",productIds:Array.isArray(d.productIds)?d.productIds:[],tags:Array.isArray(d.tags)?d.tags:[],notes:d.notes||"",textPreview:String(d.textPreview||d.rawText||"").slice(0,4000),textExtracted:Boolean(d.textExtracted),reviewedAt:d.reviewedAt||"",reviewer:d.reviewer||"",extracted:d.extracted||{},source:d.source||"PDF-Import",storageState:d.storageState||"stored",storageError:d.storageError||""}}
let documents=[];
let documentSaveQueue=Promise.resolve();
function saveDocuments(){
  documentSaveQueue=documentSaveQueue.then(()=>documentRepository.replaceAll(documents)).catch(e=>{console.error(e);alert("Dokumentmetadaten konnten nicht in IndexedDB gespeichert werden.")});
  return true;
}
async function loadDocumentsFromDatabase(){documents=(await documentRepository.list()).map(normalizeDocument);return documents}
function documentById(id){return documents.find(d=>d.id===id)||null}
function docTypeLabel(type){return DOCUMENT_TYPES.find(x=>x[0]===type)?.[1]||"Sonstiges"}
function docStatusLabel(status){return DOCUMENT_STATUSES.find(x=>x[0]===status)?.[1]||status}
function detectGeneralDocumentType(text,name){const h=`${name} ${text}`.toLowerCase();if(/sicherheitsdatenblatt|safety data sheet|abschnitt 1.*stoff/i.test(h))return "sds";if(/auftragsbestätigung|order confirmation/i.test(h))return "order-confirmation";if(/angebot|quotation|gültig bis/i.test(h))return "offer";if(/lieferschein|delivery note/i.test(h))return "delivery-note";if(/rechnung|invoice/i.test(h))return "invoice";if(/laborbericht|laboratory report/i.test(h))return "lab-report";if(/versuchsbericht|trial report/i.test(h))return "trial-report";if(/factsheet|produktvorteile|ihre vorteile/i.test(h))return "factsheet";if(/produktdatenblatt|product data sheet/i.test(h))return "product-data";return detectDocumentType(text,name)}
async function estimateStorage(){try{const e=await navigator.storage?.estimate?.();return e?{usage:e.usage||0,quota:e.quota||0}:null}catch{return null}}
async function importDocuments(files){const pdfs=[...files].filter(f=>f.type==="application/pdf"||/\.pdf$/i.test(f.name));if(!pdfs.length)return alert("Bitte mindestens eine PDF-Datei auswählen.");for(const file of pdfs){const id=makeId();const doc=normalizeDocument({id,fileName:file.name,mimeType:file.type||"application/pdf",size:file.size,status:"imported",storageState:"storing"});documents.unshift(doc);saveDocuments();showDocuments();try{await documentRepository.saveFile(id,file);doc.storageState="stored";await documentRepository.save(doc);try{const rawText=await extractPdfTextBasic(file);doc.type=detectGeneralDocumentType(rawText,file.name);doc.textPreview=rawText.slice(0,4000);doc.textExtracted=Boolean(rawText);doc.extracted=inferProductFromPdf(rawText,file.name,doc.type)}catch(extractionError){console.warn("PDF-Text konnte nicht extrahiert werden",extractionError);doc.textExtracted=false;doc.extracted=inferProductFromPdf("",file.name,"other")}doc.updatedAt=new Date().toISOString();saveDocuments()}catch(e){console.error(e);doc.storageState="error";doc.storageError=e?.message||String(e);doc.updatedAt=new Date().toISOString();saveDocuments();alert(`Datei konnte nicht offline gespeichert werden: ${file.name}`)}}showDocuments()}
function documentFiltersHtml(){return `<div class="document-filter-row"><label>Status<select id="documentStatusFilter"><option value="">Alle</option>${DOCUMENT_STATUSES.map(([v,l])=>`<option value="${v}">${l}</option>`).join("")}</select></label><label>Dokumenttyp<select id="documentTypeFilter"><option value="">Alle</option>${DOCUMENT_TYPES.map(([v,l])=>`<option value="${v}">${l}</option>`).join("")}</select></label><label class="document-search">Suche<input id="documentSearch" type="search" placeholder="Dateiname, Nummer, Kunde, Produkt"></label></div>`}
function showDocuments(){state.view="global-documents";localStorage.setItem(STORAGE_GLOBAL_PAGE,"documents");setView("global-documents");setBreadcrumb("Dokumente");updatePrimaryNavigation();const counts=Object.fromEntries(DOCUMENT_STATUSES.map(([v])=>[v,documents.filter(d=>d.status===v).length]));appView.innerHTML=`${globalPageHeader("Dokumentenzentrale","Dokumente","Original-PDFs vollständig offline speichern, prüfen, verknüpfen und freigeben.")}<section class="document-toolbar"><label class="button primary file-label-inline">PDF hochladen<input id="documentPdfImport" type="file" accept="application/pdf,.pdf" multiple></label><button class="button secondary" id="documentStorageInfo" type="button">Offline-Speicher prüfen</button></section><div class="document-status-cards">${DOCUMENT_STATUSES.map(([v,l])=>`<button type="button" data-doc-status-card="${v}"><strong>${counts[v]}</strong><span>${l}</span></button>`).join("")}</div>${documentFiltersHtml()}<div id="documentLibrary"></div>`;
 const render=()=>{const q=$("#documentSearch").value.trim().toLowerCase(),st=$("#documentStatusFilter").value,ty=$("#documentTypeFilter").value;const list=documents.filter(d=>(!st||d.status===st)&&(!ty||d.type===ty)&&(!q||[d.fileName,d.documentNumber,d.customer,d.sender,d.recipient,d.notes,...d.tags,...d.productIds.map(id=>productById(id)?.name||"")].join(" ").toLowerCase().includes(q)));$("#documentLibrary").innerHTML=list.length?`<div class="document-library-list">${list.map(d=>`<article><div class="document-icon">PDF</div><div class="document-main"><div class="document-meta"><span class="status-chip ${d.status==='approved'?'green':d.status==='review'?'amber':d.status==='archived'?'gray':'blue'}">${docStatusLabel(d.status)}</span><span>${docTypeLabel(d.type)}</span><span>${(d.size/1024/1024).toFixed(2)} MB</span><span>${d.storageState==='stored'?'offline gespeichert':d.storageState==='error'?'Speicherfehler':'wird gespeichert …'}</span></div><h2>${esc(d.fileName)}</h2><p>${[d.documentNumber,d.documentDate||formatShortDate(d.importedAt),d.customer,productNames(d.productIds)].filter(Boolean).map(esc).join(" · ")||"Noch keine fachliche Zuordnung"}</p></div><div class="document-list-actions"><button class="button secondary compact" data-open-document="${d.id}">Anzeigen</button><button class="button primary compact" data-review-document="${d.id}">${d.status==='imported'?'Prüfen':'Bearbeiten'}</button></div></article>`).join("")}</div>`:`<div class="empty-panel"><h2>Keine Dokumente gefunden</h2><p>Lade eine PDF hoch. Die Originaldatei wird vollständig in IndexedDB gespeichert und bleibt offline anzeigbar.</p></div>`;$$('[data-open-document]').forEach(b=>b.onclick=()=>showDocumentDetail(b.dataset.openDocument));$$('[data-review-document]').forEach(b=>b.onclick=()=>showDocumentReview(b.dataset.reviewDocument))};
 $("#documentPdfImport").onchange=e=>{importDocuments(e.target.files);e.target.value=""};$("#documentSearch").oninput=render;$("#documentStatusFilter").onchange=render;$("#documentTypeFilter").onchange=render;$$('[data-doc-status-card]').forEach(b=>b.onclick=()=>{$("#documentStatusFilter").value=b.dataset.docStatusCard;render()});$("#documentStorageInfo").onclick=async()=>{const e=await estimateStorage();alert(e?`Belegt: ${(e.usage/1024/1024).toFixed(1)} MB\nVerfügbares Kontingent: ${(e.quota/1024/1024).toFixed(1)} MB\n\nPDF-Dateien werden vollständig offline gespeichert.`:"Der Browser stellt keine Speicherstatistik bereit. PDF-Dateien werden dennoch lokal in IndexedDB gespeichert.")};render()}
function productNames(ids=[]){return ids.map(id=>productById(id)?.name).filter(Boolean).join(", ")}
async function showDocumentDetail(id){
  const d=documentById(id);if(!d)return showDocuments();
  state.view="document-detail";setView("document-detail");setBreadcrumb(`Dokumente › ${d.fileName}`);
  appView.innerHTML=`<section class="page-header"><div><p class="eyebrow">${docTypeLabel(d.type)}</p><h1>${esc(d.fileName)}</h1><p class="subtitle">${docStatusLabel(d.status)} · offline gespeichert · ${(d.size/1024/1024).toFixed(2)} MB</p></div><div class="page-header-actions"><button class="button secondary" id="editDocument">Prüfen / bearbeiten</button></div></section><div class="document-detail-layout"><section class="offline-pdf-panel"><div id="documentPdfViewer" class="document-pdf-viewer"></div></section><aside class="record-card document-facts"><h2>Dokumentdaten</h2><dl class="product-data-list"><div><dt>Status</dt><dd>${docStatusLabel(d.status)}</dd></div><div><dt>Dokumenttyp</dt><dd>${docTypeLabel(d.type)}</dd></div><div><dt>Nummer</dt><dd>${esc(d.documentNumber||"–")}</dd></div><div><dt>Datum / Version</dt><dd>${esc([d.documentDate,d.version].filter(Boolean).join(" · ")||"–")}</dd></div><div><dt>Kunde</dt><dd>${esc(d.customer||"–")}</dd></div><div><dt>Anlage</dt><dd>${esc(plants.find(p=>p.id===d.plantId)?.master?.name||"–")}</dd></div><div><dt>Produkte</dt><dd>${esc(productNames(d.productIds)||"–")}</dd></div></dl><h3>Notizen</h3><p>${esc(d.notes||"Keine Notizen")}</p></aside></div>`;
  try{
    const blob=await documentRepository.getFile(d.id);
    if(!blob) throw new Error("Die Metadaten sind vorhanden, der lokale PDF-Blob fehlt.");
    await mountPdfViewer($("#documentPdfViewer"),blob,{fileName:d.fileName});
  }catch(error){
    console.error(error);
    $("#documentPdfViewer").innerHTML=`<div class="empty-panel"><h2>PDF konnte nicht geladen werden</h2><p>${esc(error?.message||String(error))}</p></div>`;
  }
  $("#editDocument").onclick=()=>showDocumentReview(d.id);
}
async function showDocumentReview(id){const d=documentById(id);if(!d)return showDocuments();state.view="document-review";setView("document-review");setBreadcrumb(`Dokumente › Prüfen`);const inferred=d.extracted||{};appView.innerHTML=`<form id="documentReviewForm" class="record-form"><section class="page-header"><div><p class="eyebrow">Manueller Prüfmodus</p><h1>${esc(d.fileName)}</h1><p class="subtitle">Original bleibt unverändert offline gespeichert.</p></div><span class="status-chip amber">${docStatusLabel(d.status)}</span></section><div class="document-review-layout"><section class="offline-pdf-panel"><div id="reviewPdfViewer" class="document-pdf-viewer"></div></section><section class="review-fields"><div class="form-section"><h2>Dokument klassifizieren</h2><div class="form-grid"><label class="field-label">Dokumenttyp<select name="type">${DOCUMENT_TYPES.map(([v,l])=>`<option value="${v}" ${d.type===v?'selected':''}>${l}</option>`).join("")}</select></label><label class="field-label">Status<select name="status">${DOCUMENT_STATUSES.map(([v,l])=>`<option value="${v}" ${d.status===v?'selected':''}>${l}</option>`).join("")}</select></label>${field("documentNumber","Dokumentnummer",d.documentNumber)}${field("documentDate","Dokumentdatum",d.documentDate,"date")}${field("version","Version / Stand",d.version)}${field("language","Sprache",d.language)}${field("sender","Absender",d.sender)}${field("recipient","Empfänger",d.recipient)}${field("customer","Kunde",d.customer)}<label class="field-label">Anlage<select name="plantId"><option value="">Keine Zuordnung</option>${plants.map(p=>`<option value="${p.id}" ${d.plantId===p.id?'selected':''}>${esc(p.master.name||'Unbenannte Anlage')}</option>`).join("")}</select></label>${field("project","Projekt / Auftrag",d.project)}<label class="field-label span-2">Schlagwörter<input name="tags" value="${esc(d.tags.join(', '))}" placeholder="kommagetrennt"></label><label class="field-label span-2">Notizen<textarea name="notes">${esc(d.notes)}</textarea></label></div></div><div class="form-section"><h2>Produktbezug</h2><p class="muted-small">Produktdokumente können ein neues Produkt erzeugen oder bestehende Produkte ergänzen. Kaufmännische Dokumente werden nur verknüpft.</p><label class="field-label">Bestehende Produkte<select name="productIds" multiple size="5">${products.map(p=>`<option value="${p.id}" ${d.productIds.includes(p.id)?'selected':''}>${esc(p.name)}</option>`).join("")}</select></label><label class="field-label">Neues Produkt aus Dokument erzeugen<input name="newProductName" value="${esc(inferred.name||'')}" placeholder="leer lassen, wenn keines erzeugt werden soll"></label><div class="form-grid">${field("newMaterialNumber","Materialnummer",inferred.materialNumber||"")}${field("newProductCategory","Produktgruppe",inferred.category||"")}</div></div></section></div><div class="sticky-form-actions"><button class="button secondary" type="button" id="cancelDocumentReview">Abbrechen</button><button class="button primary" type="submit">Dokument speichern</button></div></form>`;try{const blob=await documentRepository.getFile(d.id);if(!blob)throw new Error("Die Metadaten sind vorhanden, aber die Offline-Datei fehlt.");await mountPdfViewer($("#reviewPdfViewer"),blob,{fileName:d.fileName})}catch(error){console.error(error);$("#reviewPdfViewer").innerHTML=`<div class="empty-panel"><h2>PDF konnte nicht geladen werden</h2><p>${esc(error?.message||String(error))}</p></div>`}$("#cancelDocumentReview").onclick=()=>showDocumentDetail(d.id);$("#documentReviewForm").onsubmit=e=>{e.preventDefault();const fd=new FormData(e.currentTarget);d.type=String(fd.get("type"));d.status=String(fd.get("status"));for(const k of ["documentNumber","documentDate","version","language","sender","recipient","customer","plantId","project","notes"])d[k]=String(fd.get(k)||"").trim();d.tags=String(fd.get("tags")||"").split(",").map(x=>x.trim()).filter(Boolean);d.productIds=fd.getAll("productIds").map(String);const newName=String(fd.get("newProductName")||"").trim();if(newName){let p=products.find(x=>x.name.toLowerCase()===newName.toLowerCase());if(!p){p=normalizeProduct();p.name=newName;p.materialNumber=String(fd.get("newMaterialNumber")||"").trim();p.category=String(fd.get("newProductCategory")||"").trim()||"Sonstiges";products.push(p)}if(!d.productIds.includes(p.id))d.productIds.push(p.id);if(!p.documents.some(x=>x.id===d.id))p.documents.push({id:d.id,fileName:d.fileName,type:d.type,documentDate:d.documentDate,size:d.size,mimeType:d.mimeType,importedAt:d.importedAt,source:"Dokumentenzentrale",reviewStatus:d.status==='approved'?'confirmed':'review',textExtracted:d.textExtracted});p.updatedAt=new Date().toISOString();saveProducts()}for(const pid of d.productIds){const p=productById(pid);if(p&&!p.documents.some(x=>x.id===d.id)){p.documents.push({id:d.id,fileName:d.fileName,type:d.type,documentDate:d.documentDate,size:d.size,mimeType:d.mimeType,importedAt:d.importedAt,source:"Dokumentenzentrale",reviewStatus:d.status==='approved'?'confirmed':'review',textExtracted:d.textExtracted});p.updatedAt=new Date().toISOString()}}d.reviewedAt=new Date().toISOString();d.reviewer=employeeProfile?.name||"lokaler Benutzer";d.updatedAt=new Date().toISOString();saveProducts();saveDocuments();showDocumentDetail(d.id)}}

function showGlobalPage(page,options={}){
  const valid=new Set(["today","appointments","tasks-global","documents","products","tenders","projects","reports","backup","settings","system","contacts","activity","tour","academy"]);
  page=valid.has(page)?page:"today";try{localStorage.setItem(STORAGE_GLOBAL_PAGE,page);}catch(error){console.warn("Navigation konnte nicht dauerhaft gespeichert werden",error);}
  if(page==="today")return showHome();
  setView(`global-${page}`);
  const titles={academy:"Academy",activity:"Kommunikation",tour:"Tourenplanung",contacts:"Telefonbuch",appointments:"Termine",'tasks-global':"Aufgaben",documents:"Dokumente",products:"Produkte",tenders:"Ausschreibungsradar",projects:"Optimierungsprojekte",reports:"Berichte",backup:"Backup",settings:"Einstellungen",system:"Info & System"};
  setBreadcrumb(titles[page]||"Abwasser-Rechner");
  if(page==="academy"){
    mountAcademy(appView);
  }else if(page==="activity"){
    appView.innerHTML=`${globalPageHeader("Arbeitsplatz","Kommunikation","Telefonate und E-Mails dokumentieren, offene Aktivitäten bestätigen.")}${regionSelector()}<div id="fieldManualCall"></div><div id="fieldActivityReview"></div>`;
    const filtered=scopedPlants(),manualScope=currentManualCommunicationScope();
    // An explicitly opened plant record may be outside the current region.
    // The filter is a discovery aid, not an authorization boundary.
    const requestedId=options?.manualCall?.plantId||options?.manualCallSaved?.plantId;
    const requested=plants.find(p=>p.id===requestedId);
    const manualPlants=manualScope?(requested&&!filtered.includes(requested)?[...filtered,requested]:filtered):[];
    bindRegionFilter(()=>showGlobalPage("activity"));
    const region=$("#plantStateFilter"),changeRegion=region.onchange;
    region.onchange=()=>{if(!discardFieldEdits(appView)){region.value=selectedRegion;return;}changeRegion();};
    mountManualCall($("#fieldManualCall"),{
      plants:manualPlants,save:()=>persistPlants({refreshSelector:false,quiet:true}),makeId,employee:employeeDisplayName(),prefill:options?.manualCall,
      canSave:p=>Boolean(manualScope&&currentManualCommunicationScope()===manualScope&&plants.includes(p)),
      successMessage:options?.manualCallSaved?((options.manualCallSaved.type==="mail"?"E-Mail":"Gespräch")+" gespeichert."+(options.manualCallSaved.followUp?" Wiedervorlage angelegt.":"")):"",
      onSaved:(result,plant)=>{refreshActivityBadge();showGlobalPage("activity",{manualCallSaved:{plantId:plant.id,type:result.entry.type,followUp:Boolean(result.task)}});}
    });
    mountActivityReview($("#fieldActivityReview"),{plants:filtered,save:async ()=>await persistPlants(),makeId,onChange:()=>showGlobalPage("activity")});
  }else if(page==="tour"){
    appView.innerHTML=`${globalPageHeader("Arbeitsplatz","Tourenplanung","Besuchsvorschläge für deinen Außendienst")}${regionSelector()}<p class="form-note">Bundesland gilt für neue Vorschläge. Bestehende Termine werden bundesweit berücksichtigt.</p><div id="fieldRoutePlanner"></div>`;
    const refreshScope=mountRoutePlanner($("#fieldRoutePlanner"),{plants,candidatePlantIds:()=>scopedPlants().map(p=>p.id),save:async ()=>await persistPlants(),makeVisit:normalizeVisit,refresh:()=>showGlobalPage("appointments")});
    bindRegionFilter(refreshScope);
  }else if(page==="contacts"){
    showContactDirectory();
  }else if(page==="appointments"){
    renderAppointmentsPage();
  }else if(page==="tasks-global"){
    renderGlobalTasksPage();
  }else if(page==="backup"){
    appView.innerHTML=`${globalPageHeader("Datensicherheit","Backup","Lokale Sicherungen erstellen und prüfen.")}${encryptedBackupMarkup()}<section class="backup-center"><article><h2>Teilbackup exportieren (bisheriges Format)</h2><p>Enthält Profil, Anlagen einschließlich eingebetteter Inhalte, Produktstammdaten und aktive Anlagen-ID. Separate Berechnungsstände, IndexedDB und externe Originaldateien fehlen. Unverschlüsselt; geschützt aufbewahren.</p><button class="button primary" id="globalExportBackup" type="button">Teilbackup exportieren</button></article><article><h2>Bisherigen Teilimport verwalten</h2><p>Bestehende Alt-Funktion: kann Profil-, Anlagen- und Produktdaten ersetzen. Keine vollständige Wiederherstellung; bei Datenverlust nicht ohne kontrollierte Vorab-Sicherung verwenden.</p><label class="button secondary file-label-inline">Teilbackup auswählen (Alt-Import)<input id="globalImportBackup" type="file" accept=".json,application/json"></label></article></section>${backupReviewMarkup()}`;
    mountEncryptedBackup($("#encryptedBackup"),{getScope:currentManualCommunicationScope});
    mountBackupReview($("#backupArchiveReview"));
    appView.insertAdjacentHTML("beforeend",'<section class="form-section"><h2>Speicherdiagnose</h2><button type="button" class="button secondary" id="openStorageDiagnosticsBackup">Speicherdiagnose öffnen</button></section>');
    $("#openStorageDiagnosticsBackup").onclick=()=>{showGlobalPage("settings");$("#storageDiagnostics")?.scrollIntoView({block:"start"});};
    if(!r44RuntimeTest){
      appView.insertAdjacentHTML("beforeend",'<section class="backup-center" id="r44MigrationCheck"></section>');
      mountPlantMigrationCheck($("#r44MigrationCheck"));
    }
    $("#globalExportBackup").onclick=()=>downloadJson(`abwasser-rechner-sicherung-${new Date().toISOString().slice(0,10)}.json`,{schema:"abwasser-rechner-backup-v1",version:VERSION,exportedAt:new Date().toISOString(),employeeProfile,plants:plants.map(serializeStoredPlant),products,activePlantId});
    $("#globalImportBackup").onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.plants)||!data.employeeProfile)throw new Error("Keine gültige Sicherung im bisherigen Teilbackup-Format");if(!confirm("Vorhandene Profil- und Anlagendaten durch diese Sicherung ersetzen?"))return;if(r44RuntimeTest)throw Error("Teilbackup ist im IndexedDB-Testbereich nicht als Restore freigegeben.");requireWritablePlants();parsePlantSnapshot(JSON.stringify(data.plants));plants=data.plants.map(hydrateStoredPlant);products=Array.isArray(data.products)?data.products.map(normalizeProduct):products;saveProducts();employeeProfile=normalizeEmployeeProfile(data.employeeProfile);activePlantId=data.activePlantId&&plants.some(x=>x.id===data.activePlantId)?data.activePlantId:plants[0]?.id||"";if(await persistPlants()&&saveEmployeeProfile()){renderPlantSelector();updateProfileButton();showGlobalPage("backup");}}catch(err){alert(`Import nicht möglich: ${err.message}`)}finally{e.target.value="";}};
  }else if(page==="system"){
    const visitCount=plants.reduce((n,p)=>n+(p.visits||[]).length,0),actionCount=plants.reduce((n,p)=>n+(p.actions||[]).length,0);
    appView.innerHTML=`${globalPageHeader("Info & System","Abwasser-Rechner","Versions-, Datenschutz- und Systeminformationen.")}<div id="v011Diagnostics" class="system-grid"><article><span>Version</span><strong>${VERSION}</strong><small>IndexedDB-Datenkern · Alpha</small></article><article><span>Datenbestand</span><strong>${plants.length} Anlagen</strong><small>${visitCount} Besuche · ${actionCount} Aufgaben</small></article><article><span>Offline-Modus</span><strong>${navigator.onLine?'Online / offlinefähig':'Offline'}</strong><small>Lokale Speicherung im Browser</small></article><article><span>Datenmodell</span><strong>Schema ${Math.max(0,...plants.map(p=>Number(p.schemaVersion)||0))||'–'}</strong><small>Keine Cloud-Synchronisation</small></article></div><div class="record-grid"><article class="record-card"><h2>Copyright</h2><p><strong>© 2026 Mirco Krause & Sebastian Steinkohl</strong></p><p>Alle Rechte vorbehalten.</p><p>Diese Software wurde für den professionellen Einsatz im technischen Außendienst der Wasser- und Abwassertechnik entwickelt.</p></article><article class="record-card"><h2>Datenschutz</h2><p>Anlagen-, Kontakt- und Profildaten werden lokal im Browser gespeichert. Eine Übertragung an Dritte oder Cloud-Synchronisation findet in dieser Version nicht statt.</p><p>Exporte erfolgen ausschließlich durch eine bewusste Benutzeraktion.</p></article></div><article class="release-notes"><h2>Release Notes 0.9.3</h2><h3>Neu</h3><ul><li>Globale Produktbibliothek mit strukturierten Produktakten</li><li>Kontrollierter PDF-Import für SDS, Factsheets und technische Dokumente</li><li>Lokale PDF-Ablage in IndexedDB mit Prüfmaske</li><li>Asynchrone Importwarteschlange für mehrere PDFs</li><li>Importqualität mit transparenten Erkennungschecks</li></ul><h3>Verbessert</h3><ul><li>Klare Trennung zwischen appweiten Funktionen und der Navigation einer einzelnen Anlage</li><li>Reduzierte Anlagennavigation ohne systemfremde Inhalte</li><li>Vorbereitung für Dokumenten- und Produktbibliothek</li></ul></article>`;
    appView.insertAdjacentHTML("beforeend",'<section class="form-section"><h2>Speicherdiagnose</h2><button type="button" class="button secondary" id="openStorageDiagnosticsSystem">Speicherdiagnose öffnen</button></section>');
    $("#openStorageDiagnosticsSystem").onclick=()=>{showGlobalPage("settings");$("#storageDiagnostics")?.scrollIntoView({block:"start"});};
    Promise.all([documentRepository.diagnostics(),navigator.storage?.estimate?.()||null,recentAudit(5)]).then(([diag,storage,events])=>{
      const host=$("#v011Diagnostics");if(!host)return;
      host.insertAdjacentHTML("beforeend",`<article><span>Dokumente</span><strong>${diag.documents} / ${diag.files} PDFs</strong><small>${diag.missing} fehlend · ${diag.orphans} verwaist</small></article><article><span>PDF-Speicher</span><strong>${(diag.fileBytes/1024/1024).toFixed(1)} MB</strong><small>${storage?.quota?`${(storage.usage/1024/1024).toFixed(1)} von ${(storage.quota/1024/1024).toFixed(0)} MB belegt`:"Speicherquote nicht verfügbar"}</small></article>`);
      if(events.length)appView.insertAdjacentHTML("beforeend",`<article class="release-notes"><h2>Letzte Systemereignisse</h2><ul>${events.map(e=>`<li>${esc(new Date(e.createdAt).toLocaleString("de-DE"))}: ${esc(e.action)}</li>`).join("")}</ul></article>`);
    }).catch(console.error);
  }else if(page==="documents") return showDocuments();
  else if(page==="products") return showProducts();
  else if(page==="tenders") return showTenderRadar();
  else if(page==="projects") appView.innerHTML=renderGlobalPlaceholder("📈","Optimierungsprojekte","Anlagenübergreifende Pipeline für Analysen, Versuche, Angebote und Aufträge.","Die Projektlogik wird nach der Dokumenten- und Produktbasis umgesetzt.");
  else if(page==="reports"){
    appView.innerHTML=`${globalPageHeader("Vertrieb","Berichte","Freitagsauswertung und bestätigte Bestellmengen.")}${regionSelector()}<div id="salesControllingReport"></div>`;
    const render=()=>renderSalesControlling($("#salesControllingReport"),scopedPlants(),employeeProfile,{scopeLabel:$("#plantStateFilter").selectedOptions[0]?.textContent||"",restrictToPlants:selectedRegion!=="all"});
    bindRegionFilter(render);render();
  }
  else if(page==="settings"){
    const storedMapId=localStorage.getItem(STORAGE_GOOGLE_MAPS_MAP_ID)||"";
    appView.innerHTML=`${globalPageHeader("Konfiguration","Einstellungen","Lokale Einstellungen für VTA Copilot.")}<section class="form-section"><h2>Google Maps</h2><div class="form-grid"><label class="field-label">Google Maps API-Schlüssel<input id="googleMapsApiKey" type="password" value="${esc(localStorage.getItem(STORAGE_GOOGLE_MAPS_KEY)||"")}"></label><label class="field-label">Google Maps Map-ID<input id="googleMapsMapId" type="text" value="${esc(storedMapId)}"><span id="googleMapsMapIdHint" class="form-note">${storedMapId?"":"Für Tests wird DEMO_MAP_ID verwendet."}</span></label></div><div class="form-actions"><button type="button" class="button primary" id="saveGoogleMapsSettings">Maps-Einstellungen speichern</button><button type="button" class="button secondary" id="removeGoogleMapsKey">API-Schlüssel entfernen</button></div><p class="form-note">Die Google-Maps-Konfiguration wird lokal auf diesem Gerät gespeichert.</p></section>`;
    appView.insertAdjacentHTML("beforeend",`<section class="form-section"><h2>Kalenderverbindungen</h2><dl class="calendar-connection-status"><div><dt>Outlook Web</dt><dd>Termin vorbereiten</dd></div><div><dt>iCalendar</dt><dd>Dateiexport</dd></div><div><dt>Automatische Synchronisation</dt><dd>Nicht verbunden</dd></div></dl><p class="form-note">Exporte öffnen oder laden einen Entwurf. Die Übernahme bestätigst du im Zielkalender.</p></section>`);
    const mapIdInput=$("#googleMapsMapId"),mapIdHint=$("#googleMapsMapIdHint");
    mapIdInput.oninput=()=>{mapIdHint.textContent=mapIdInput.value.trim()?"":"Für Tests wird DEMO_MAP_ID verwendet."};
    $("#saveGoogleMapsSettings").onclick=()=>{
      const apiKey=$("#googleMapsApiKey").value.trim(),mapId=mapIdInput.value.trim();
      if(apiKey)localStorage.setItem(STORAGE_GOOGLE_MAPS_KEY,apiKey);else localStorage.removeItem(STORAGE_GOOGLE_MAPS_KEY);
      if(mapId)localStorage.setItem(STORAGE_GOOGLE_MAPS_MAP_ID,mapId);else localStorage.removeItem(STORAGE_GOOGLE_MAPS_MAP_ID);
      googleMapsApiPromise=null;showGlobalPage("settings");
    };
    $("#removeGoogleMapsKey").onclick=()=>{localStorage.removeItem(STORAGE_GOOGLE_MAPS_KEY);googleMapsApiPromise=null;showGlobalPage("settings")};
    appView.insertAdjacentHTML("beforeend",`<section class="form-section"><h2>Daten und System</h2><div class="form-actions"><button type="button" class="button secondary" data-settings-action="backup">Datensicherung</button><button type="button" class="button secondary" id="settingsStorageDiagnostics">Speicherdiagnose</button><button type="button" class="button secondary" data-settings-action="import">Anlage importieren</button><button type="button" class="button secondary" data-settings-action="export">Aktive Anlage exportieren</button><button type="button" class="button secondary" data-settings-action="system">Info &amp; System</button><button type="button" class="button secondary" data-settings-action="favorites">Rechner-Favoriten</button>${$("#installButton").classList.contains("hidden")?"":'<button type="button" class="button secondary" data-settings-action="install">App installieren</button>'}</div></section>`);
    appView.insertAdjacentHTML("beforeend",'<section class="form-section" id="storageDiagnostics"></section>');
    $("#settingsStorageDiagnostics").onclick=()=>$("#storageDiagnostics")?.scrollIntoView({block:"start"});
    mountStorageDiagnostics($("#storageDiagnostics"),{getScope:()=>{if(r44RuntimeTest)return "r44-test";try{if(localStorage.getItem("vta-demo-organization-active-v01")==="1")return "demo-organization";return currentManualCommunicationScope()||"unknown";}catch{return "unknown";}}});
    appView.querySelectorAll("[data-settings-action]").forEach(button=>button.onclick=()=>{
      const actions={backup:'[data-global-view="backup"]',import:"#importPlantInput",export:"#exportPlantButton",system:'[data-global-view="system"]',favorites:"#favoriteFilter",install:"#installButton"};
      document.querySelector(actions[button.dataset.settingsAction])?.click();
    });
  }
  $$('[data-global-open-plant]').forEach(b=>b.onclick=()=>{if(selectPlantForNavigation(b.dataset.globalOpenPlant))showPlantDashboard(b.dataset.globalPlantPage||"overview");});
}

function showTenderRadar(){
  state.view="global-tenders";
  localStorage.setItem(STORAGE_GLOBAL_PAGE,"tenders");
  setView("global-tenders");
  setBreadcrumb("Ausschreibungsradar");
  updatePrimaryNavigation();
  const profileName=employeeDisplayName?.()||"";
  renderTenderRadarPage(appView,{globalPageHeader,currentUserName:profileName}).then(refreshGlobalNavigationBadges).catch(error=>{
    console.error(error);
    appView.innerHTML=`${globalPageHeader("Beschaffung","Ausschreibungsradar","Import und Bewertung oeffentlicher Ausschreibungen.")}<div class="empty-panel"><h2>Radar konnte nicht geladen werden</h2><p>${esc(error?.message||String(error))}</p></div>`;
  });
}


function showProducts(){
  state.view="global-products";localStorage.setItem(STORAGE_GLOBAL_PAGE,"products");setView("global-products");setBreadcrumb("Produkte");updatePrimaryNavigation();
  appView.innerHTML=`${globalPageHeader("Produkte","Produktwissen","Sicherheitsdatenblätter und Factsheets lokal importieren, prüfen und Produkten zuordnen.")}
  <section class="product-toolbar"><label class="button primary file-label-inline">PDF importieren<input id="productPdfImport" type="file" accept="application/pdf,.pdf" multiple></label><label class="button primary file-label-inline">Produktliste importieren<input id="productCsvImport" type="file" accept=".csv,text/csv" multiple></label><button class="button secondary" id="newProductManual" type="button">Produkt manuell anlegen</button><label class="product-search">Produkte durchsuchen<input id="productSearch" type="search" placeholder="Name, Kategorie oder Problem"></label></section>
  <div id="productImportStatus"></div><div id="productLibrary"></div>`;
  const render=(query="")=>{
    const q=query.trim().toLowerCase();
    const list=products.filter(p=>!q||[p.name,p.materialNumber,p.category,p.shortDescription,...p.applications,...p.problems,...p.benefits].join(" ").toLowerCase().includes(q));
    $("#productLibrary").innerHTML=list.length?`<div class="product-grid">${list.map(p=>`<article class="product-card" data-open-product="${p.id}" role="button" tabindex="0" aria-label="${esc(p.name||"Unbenanntes Produkt")} öffnen"><div class="product-image">${productPreviewVisual(p,"card")}</div><div class="product-card-content"><div class="product-card-head"><span class="status-chip blue">${esc(p.category)}</span><span>${p.documents.length} Dokument${p.documents.length===1?"":"e"}</span></div><h2>${esc(p.name||"Unbenanntes Produkt")}</h2><p>${esc(p.shortDescription||"Noch keine Kurzbeschreibung hinterlegt.")}</p><div class="product-tags">${p.problems.slice(0,4).map(x=>`<span>${esc(x)}</span>`).join("")}</div><dl><div><dt>Materialnummer</dt><dd>${esc(p.materialNumber||"–")}</dd></div><div><dt>Prüfstatus</dt><dd>${p.reviewStatus==="confirmed"?"Geprüft":p.reviewStatus==="seeded"?"Vorbelegt":"Entwurf"}</dd></div></dl></div></article>`).join("")}</div>`:`<div class="empty-panel"><h2>Keine Produkte gefunden</h2><p>Importiere ein PDF oder lege ein Produkt manuell an.</p></div>`;
    $$('[data-open-product]').forEach(card=>{
      card.onclick=()=>showProductDetail(card.dataset.openProduct);
      card.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();card.click()}};
    });
  };
  render();renderProductImportQueueStatus();$("#productSearch").oninput=e=>render(e.target.value);$("#productPdfImport").onchange=handleProductPdfImport;$("#productCsvImport").onchange=handleProductCsvImport;$("#newProductManual").onclick=()=>showProductEditor();
}
async function handleProductPdfImport(event){
  const files=event.target.files;if(!files?.length)return;enqueueProductPdfs(files);event.target.value="";
}

async function showProductImportReview(file,type,inferred,rawText,queueItem=null){
  state.view="product-import";setView("product-import");setBreadcrumb("Produkte › PDF prüfen");
  const possible=products.filter(p=>p.name&&inferred.name&&p.name.toLowerCase().replace(/[^a-z0-9]/g,"").includes(inferred.name.toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,12)));
  const quality=queueItem?.quality||productImportQuality(type,inferred,rawText);
  appView.innerHTML=`<form id="productImportReview" class="record-form"><section class="page-header"><div><p class="eyebrow">PDF-Import</p><h1>Import prüfen</h1><p class="subtitle">${esc(file.name)} · ${(file.size/1024/1024).toFixed(2)} MB</p></div><span class="status-chip blue">${documentTypeLabel(type)}</span></section>
  ${!rawText?`<div class="info-box warning"><strong>Hinweis:</strong> In diesem PDF konnte ohne OCR keine verwertbare Textschicht gelesen werden. Produktname und Dokumenttyp wurden aus dem Dateinamen abgeleitet. Bitte alle Felder prüfen.</div>`:""}
  <section class="import-quality"><div><span>Importqualität</span><strong>${quality.score}%</strong></div><div class="quality-bar"><span style="width:${quality.score}%"></span></div><div class="quality-checks">${quality.checks.map(([label,ok])=>`<span class="${ok?"ok":"missing"}">${ok?"✓":"⚠"} ${esc(label)}</span>`).join("")}</div></section>
  <section class="form-section"><h2>Zuordnung</h2><div class="form-grid"><label class="field-label span-2">Bestehendem Produkt zuordnen<select name="existingProduct"><option value="">Neues Produkt anlegen</option>${products.map(p=>`<option value="${p.id}" ${possible[0]?.id===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>${field("name","Produktname",inferred.name)}${field("materialNumber","Materialnummer",inferred.materialNumber)}${field("category","Produktgruppe",inferred.category)}${field("documentDate","Dokumentstand",inferred.documentDate)}<label class="field-label span-2">Kurzbeschreibung<textarea name="shortDescription">${esc(inferred.shortDescription)}</textarea></label></div></section>
  <section class="form-section"><h2>Anwendung und Vertrieb</h2><div class="form-grid"><label class="field-label">Anwendungsbereiche<textarea name="applications">${esc(inferred.applications.join("\n"))}</textarea></label><label class="field-label">Adressierte Probleme<textarea name="problems">${esc(inferred.problems.join("\n"))}</textarea></label><label class="field-label span-2">Nutzen / Vorteile<textarea name="benefits">${esc(inferred.benefits.join("\n"))}</textarea></label></div></section>
  <section class="form-section"><h2>Technik und Sicherheit</h2><div class="form-grid">${field("state","Aggregatzustand",inferred.technical.state||"")}${field("ph","pH-Wert",inferred.technical.ph||"")}${field("density","Dichte",inferred.technical.density||"")}${field("signalWord","Signalwort",inferred.safety.signalWord||"")}${field("unNumber","UN-Nummer",inferred.safety.unNumber||"")}<label class="field-label">H-Sätze<textarea name="hazardStatements">${esc((inferred.safety.hazardStatements||[]).join("\n"))}</textarea></label></div></section>
  <div class="sticky-form-actions"><button class="button secondary" type="button" id="cancelProductImport">Abbrechen</button><button class="button primary" type="submit">PDF und Produkt speichern</button></div></form>`;
  $("#cancelProductImport").onclick=()=>queueItem?showProducts():showProducts();$("#productImportReview").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.currentTarget);let product=productById(String(fd.get("existingProduct")||""));if(!product){product=normalizeProduct();products.push(product)}product.name=String(fd.get("name")||"").trim();product.materialNumber=String(fd.get("materialNumber")||"").trim();product.category=String(fd.get("category")||"").trim()||"Sonstiges";product.shortDescription=String(fd.get("shortDescription")||"").trim();product.applications=unique([...product.applications,...splitKnowledge(fd.get("applications"))]);product.problems=unique([...product.problems,...splitKnowledge(fd.get("problems"))]);product.benefits=unique([...product.benefits,...splitKnowledge(fd.get("benefits"))]);product.technical.state=String(fd.get("state")||"").trim()||product.technical.state;product.technical.ph=String(fd.get("ph")||"").trim()||product.technical.ph;product.technical.density=String(fd.get("density")||"").trim()||product.technical.density;product.safety.signalWord=String(fd.get("signalWord")||"").trim()||product.safety.signalWord;product.safety.unNumber=String(fd.get("unNumber")||"").trim()||product.safety.unNumber;product.safety.hazardStatements=unique([...product.safety.hazardStatements,...splitKnowledge(fd.get("hazardStatements"))]);const docId=queueItem?.tempFileId||makeId();if(!queueItem?.tempFileId)await storeProductFile(docId,file);product.documents.push({id:docId,fileName:file.name,type,documentDate:String(fd.get("documentDate")||"").trim(),size:file.size,mimeType:file.type||"application/pdf",importedAt:new Date().toISOString(),source:"PDF-Import",reviewStatus:"confirmed",textExtracted:Boolean(rawText)});product.updatedAt=new Date().toISOString();product.reviewStatus="confirmed";if(queueItem){queueItem.status="saved";queueItem.productId=product.id}if(saveProducts()){if(productImportQueue.length>1)showProducts();else showProductDetail(product.id)}};
}
function showProductDetail(id){
  const p=productById(id);if(!p)return showProducts();state.view="product-detail";setView("product-detail");setBreadcrumb(`Produkte › ${p.name}`);
  appView.innerHTML=`<section class="page-header"><div><p class="eyebrow">Produktakte</p><h1>${esc(p.name)}</h1><p class="subtitle">${esc(p.category)}${p.materialNumber?` · Materialnummer ${esc(p.materialNumber)}`:""}</p></div><div class="page-header-actions"><button class="button secondary" id="editProduct">Bearbeiten</button><label class="button primary file-label-inline">PDF hinzufügen<input id="addProductPdf" type="file" accept="application/pdf,.pdf" multiple></label></div></section>
  <div class="product-detail-grid"><article class="record-card product-detail-image"><div class="product-image">${productPreviewVisual(p,"detail")}</div><h2>Übersicht</h2><p>${esc(p.shortDescription||"Keine Kurzbeschreibung vorhanden.")}</p><dl class="product-data-list"><div><dt>Anwendungen</dt><dd>${p.applications.map(esc).join(", ")||"–"}</dd></div><div><dt>Adressierte Probleme</dt><dd>${p.problems.map(esc).join(", ")||"–"}</dd></div><div><dt>Nutzen</dt><dd>${p.benefits.map(esc).join(" · ")||"–"}</dd></div></dl></article><article class="record-card"><h2>Technische Daten</h2><dl class="product-data-list"><div><dt>Aggregatzustand</dt><dd>${esc(p.technical.state||"–")}</dd></div><div><dt>pH-Wert</dt><dd>${esc(p.technical.ph||"–")}</dd></div><div><dt>Dichte</dt><dd>${esc(p.technical.density||"–")}</dd></div><div><dt>Löslichkeit</dt><dd>${esc(p.technical.solubility||"–")}</dd></div><div><dt>Lagerstabilität</dt><dd>${esc(p.technical.storageStability||"–")}</dd></div></dl></article><article class="record-card"><h2>Sicherheit</h2><dl class="product-data-list"><div><dt>Signalwort</dt><dd>${esc(p.safety.signalWord||"–")}</dd></div><div><dt>H-Sätze</dt><dd>${p.safety.hazardStatements.map(esc).join(", ")||"–"}</dd></div><div><dt>UN-Nummer</dt><dd>${esc(p.safety.unNumber||"–")}</dd></div><div><dt>Transportklasse</dt><dd>${esc(p.safety.transportClass||"–")}</dd></div></dl></article></div>
  <section class="dashboard-section"><div class="section-heading"><div><p class="eyebrow">Quellen</p><h2>Dokumente</h2></div></div>${p.documents.length?`<div class="document-list">${p.documents.map(d=>`<article><div><span class="status-chip blue">${documentTypeLabel(d.type)}</span><h3>${esc(d.fileName)}</h3><p>${d.documentDate?`Stand ${esc(d.documentDate)} · `:""}${(d.size/1024/1024).toFixed(2)} MB · ${d.textExtracted?"Text erkannt":"manuell geprüft"}</p></div><div class="document-actions"><button type="button" data-open-product-document="${d.id}">Öffnen</button><button type="button" class="danger-link" data-delete-product-document="${d.id}">Entfernen</button></div></article>`).join("")}</div>`:`<div class="empty-panel compact"><p>Noch keine Dokumente zugeordnet.</p></div>`}</section>`;
  $("#editProduct").onclick=()=>showProductEditor(p.id);$("#addProductPdf").onchange=handleProductPdfImport;$$('[data-open-product-document]').forEach(b=>b.onclick=async()=>{const blob=await documentRepository.getFile(b.dataset.openProductDocument)||await getProductFile(b.dataset.openProductDocument);if(!blob)return alert("Die lokale PDF-Datei wurde nicht gefunden.");const url=URL.createObjectURL(blob);window.open(url,"_blank","noopener");setTimeout(()=>URL.revokeObjectURL(url),60000)});$$('[data-delete-product-document]').forEach(b=>b.onclick=async()=>{if(!confirm("Dokument wirklich aus der Produktakte entfernen?"))return;await deleteProductFile(b.dataset.deleteProductDocument);p.documents=p.documents.filter(d=>d.id!==b.dataset.deleteProductDocument);saveProducts();showProductDetail(p.id)});
}
function showProductEditor(id=""){
  let p=id?productById(id):normalizeProduct();if(!p)return showProducts();state.view="product-editor";setView("product-editor");setBreadcrumb(id?`Produkte › ${p.name} › Bearbeiten`:"Produkte › Neues Produkt");
  appView.innerHTML=`<form id="productEditor" class="record-form"><section class="page-header"><div><p class="eyebrow">Produktakte</p><h1>${id?"Produkt bearbeiten":"Produkt anlegen"}</h1></div></section><section class="form-section"><div class="form-grid">${field("name","Produktname",p.name)}${field("materialNumber","Materialnummer",p.materialNumber)}${field("category","Produktgruppe",p.category)}${field("imageUrl","Bild-URL",p.imageUrl,"url","https://...")}<label class="field-label span-2">Kurzbeschreibung<textarea name="shortDescription">${esc(p.shortDescription)}</textarea></label><label class="field-label">Anwendungsbereiche<textarea name="applications">${esc(p.applications.join("\n"))}</textarea></label><label class="field-label">Adressierte Probleme<textarea name="problems">${esc(p.problems.join("\n"))}</textarea></label><label class="field-label span-2">Nutzen / Vorteile<textarea name="benefits">${esc(p.benefits.join("\n"))}</textarea></label>${field("state","Aggregatzustand",p.technical.state)}${field("ph","pH-Wert",p.technical.ph)}${field("density","Dichte",p.technical.density)}${field("solubility","Löslichkeit",p.technical.solubility)}${field("storageStability","Lagerstabilität",p.technical.storageStability)}${field("signalWord","Signalwort",p.safety.signalWord)}${field("unNumber","UN-Nummer",p.safety.unNumber)}<label class="field-label">H-Sätze<textarea name="hazardStatements">${esc(p.safety.hazardStatements.join("\n"))}</textarea></label></div></section><div class="sticky-form-actions"><button class="button secondary" type="button" id="cancelProductEditor">Abbrechen</button><button class="button primary" type="submit">Produkt speichern</button></div></form>`;
  $("#cancelProductEditor").onclick=()=>id?showProductDetail(id):showProducts();$("#productEditor").onsubmit=e=>{e.preventDefault();const fd=new FormData(e.currentTarget);p.name=String(fd.get("name")||"").trim();p.materialNumber=String(fd.get("materialNumber")||"").trim();p.category=String(fd.get("category")||"").trim()||"Sonstiges";p.imageUrl=String(fd.get("imageUrl")||"").trim();p.shortDescription=String(fd.get("shortDescription")||"").trim();p.applications=splitKnowledge(fd.get("applications"));p.problems=splitKnowledge(fd.get("problems"));p.benefits=splitKnowledge(fd.get("benefits"));for(const k of ["state","ph","density","solubility","storageStability"])p.technical[k]=String(fd.get(k)||"").trim();p.safety.signalWord=String(fd.get("signalWord")||"").trim();p.safety.unNumber=String(fd.get("unNumber")||"").trim();p.safety.hazardStatements=splitKnowledge(fd.get("hazardStatements"));p.updatedAt=new Date().toISOString();p.reviewStatus="confirmed";if(!id)products.push(p);if(saveProducts())showProductDetail(p.id)};
}

function showApplication(view){
  if(view==="plantDashboard")return showPlantDashboard();
  if(view==="traffic")return showTraffic();
  if(view==="limits")return showLimits();
  if(view==="plantForm")return showPlantForm();
  setView("plants");setBreadcrumb("Anlagenübersicht");renderPlants();
}
function parseCoordinate(value){
  const raw=String(value??"").trim().replace(",",".");
  if(raw==="")return null;
  const number=Number(raw);
  return Number.isFinite(number)?number:null;
}
function plantMapPosition(plant){
  const latitude=parseCoordinate(plant.address?.latitude),longitude=parseCoordinate(plant.address?.longitude);
  if(latitude===null||longitude===null||latitude<-90||latitude>90||longitude<-180||longitude>180)return null;
  return {lat:latitude,lng:longitude};
}
function currentRegion(){
  try{return validRegionFilter(localStorage.getItem(REGION_FILTER_KEY));}catch{return "all";}
}
let selectedRegion=currentRegion();
function scopedPlants(){return regionPlants(plants,selectedRegion);}
function regionSelector(id="plantStateFilter"){
  return `<label class="plant-region-filter"><span class="sr-only">Bundesland</span><select id="${id}" aria-label="Bundesland filtern">${regionOptions(plants).map(([code,label,count])=>`<option value="${code}" ${code===selectedRegion?"selected":""}>${esc(label)} (${count})</option>`).join("")}</select></label>`;
}
function bindRegionFilter(change,id="plantStateFilter"){
  const select=document.getElementById(id);
  if(!select)return;
  select.onchange=()=>{
    selectedRegion=validRegionFilter(select.value);
    try{localStorage.setItem(REGION_FILTER_KEY,selectedRegion);}catch(error){console.warn("Bundeslandfilter konnte nicht gespeichert werden",error);}
    change();
  };
}
function updateRegionMetrics(){
  const scoped=scopedPlants();
  for(const button of appView.querySelectorAll("[data-plant-type-filter]")){
    const type=button.dataset.plantTypeFilter;
    button.querySelector("strong").textContent=String(type==="all"?scoped.length:scoped.filter(p=>plantListType(p.master?.type)===type).length);
  }
}
let mapRequest=0;
function showPlantsListView(){
  mapRequest++;
  if($("#plantsMapViewButton"))$("#plantsMapViewButton").disabled=false;
  $(".plant-grid")?.classList.remove("hidden");
  if($(".plant-list-controls"))$(".plant-list-controls").hidden=false;
  $("#plantsMapPanel")?.classList.add("hidden");
  $("#plantsListViewButton")?.classList.add("active");
  $("#plantsListViewButton")?.setAttribute("aria-pressed","true");
  $("#plantsMapViewButton")?.classList.remove("active");
  $("#plantsMapViewButton")?.setAttribute("aria-pressed","false");
}
async function renderPlantsMap(){
  const status=$("#plantsMapStatus"),mapElement=$("#plantsMap"),mapButton=$("#plantsMapViewButton");
  if(!status||!mapElement)return;
  const request=++mapRequest;
  mapElement.replaceChildren();
  mapButton.disabled=false;
  const showState=(message,buttonLabel,action)=>{
    status.textContent="";
    const messageElement=document.createElement("span");messageElement.textContent=message;status.append(messageElement);
    if(buttonLabel){const button=document.createElement("button");button.type="button";button.className="button secondary";button.textContent=buttonLabel;button.addEventListener("click",action);status.append(button)}
  };
  if(navigator.onLine===false){showState("Die Kartenansicht benötigt eine Internetverbindung. Die Anlagenliste steht weiterhin offline zur Verfügung.","Zur Listenansicht",showPlantsListView);return}
  const apiKey=localStorage.getItem(STORAGE_GOOGLE_MAPS_KEY)?.trim();
  if(!apiKey){showState("Google Maps ist noch nicht eingerichtet.","Google Maps einrichten",()=>showGlobalPage("settings"));return}
  const scoped=scopedPlants();
  const positionedPlants=scoped.map(plant=>({plant,position:plantMapPosition(plant)})),validPlants=positionedPlants.filter(item=>item.position);
  if(!validPlants.length){showState("Keine Anlagen mit Geokoordinaten im gewählten Bundesland.","Zur Listenansicht",showPlantsListView);return}
  status.textContent="Kartenansicht wird geladen …";mapButton.disabled=true;mapElement.replaceChildren();
  try{
    await loadGoogleMapsApi();
    const {Map,InfoWindow}=await google.maps.importLibrary("maps");
    const {AdvancedMarkerElement,PinElement}=await google.maps.importLibrary("marker");
    if(request!==mapRequest||!mapElement.isConnected)return;
    const map=new Map(mapElement,{center:{lat:51.1657,lng:10.4515},zoom:6,mapId:localStorage.getItem(STORAGE_GOOGLE_MAPS_MAP_ID)||"DEMO_MAP_ID"});
    const infoWindow=new InfoWindow(),bounds=new google.maps.LatLngBounds();
    validPlants.forEach(({plant,position})=>{
      const isActive=plant.id===activePlantId,title=plant.master.name||"Unbenannte Anlage";
      const pin=new PinElement({scale:isActive?1.25:1});
      const marker=new AdvancedMarkerElement({map,position,title,gmpClickable:true,zIndex:isActive?100:10});
      marker.replaceChildren(pin);bounds.extend(position);
      marker.addEventListener("gmp-click",()=>{
        const container=document.createElement("div");container.className="plants-map-info";
        const heading=document.createElement("h3");heading.textContent=title;container.append(heading);
        const details=[
          ["Ort",[plant.address?.postalCode,plant.address?.city].filter(Boolean).join(" ")],
          ["Betreiber",plant.operator?.name],
          ["Offene Aufgaben",String(openPlantActions(plant).length)]
        ].filter(([,value])=>value);
        if(details.length){const paragraph=document.createElement("p");paragraph.textContent=details.map(([label,value])=>`${label}: ${value}`).join(" · ");container.append(paragraph)}
        const actions=document.createElement("div");actions.className="plants-map-info-actions";
        const openButton=document.createElement("button");openButton.type="button";openButton.className="button primary";openButton.textContent="Anlage öffnen";openButton.addEventListener("click",()=>{if(selectPlantForNavigation(plant.id))showPlantDashboard("overview")});
        const navigationButton=document.createElement("button");navigationButton.type="button";navigationButton.className="button secondary";navigationButton.textContent="Navigation";navigationButton.addEventListener("click",()=>window.open(googleMapsUrls(plant).navigate,"_blank","noopener"));
        actions.append(openButton,navigationButton);container.append(actions);infoWindow.setContent(container);infoWindow.open({map,anchor:marker});
      });
    });
    map.fitBounds(bounds);
    if(validPlants.length===1){const zoomListener=map.addListener("idle",()=>{zoomListener.remove();if(map.getZoom()>14)map.setZoom(14)})}
    const withoutCoordinates=scoped.length-validPlants.length;
    status.textContent=`${validPlants.length} von ${scoped.length} Anlagen auf der Karte${withoutCoordinates?` · ${withoutCoordinates} ohne Geokoordinaten`:""}`;
  }catch(error){
    if(request!==mapRequest||!mapElement.isConnected)return;
    console.error(error);showState("Google Maps konnte nicht geladen werden. Bitte API-Schlüssel, Internetverbindung und API-Freigaben prüfen.","Erneut versuchen",renderPlantsMap);
  }finally{if(request===mapRequest)mapButton.disabled=false}
}
let plantListAbort;
const plantListState={query:"",type:"all",sortKey:"",sortDirection:1};

function sharedMasterAvailable(){return !r44RuntimeTest&&sharedMasterAllowed();}
function showPlantImport(){
  setView("plants");setBreadcrumb("Anlagen importieren");
  mountPlantImport(appView,{getPlants:()=>plants,commit:commitPlantImport,back:()=>showApplication("plants"),openCatalog:showPlantCatalog,downloadCatalog:downloadJson,commitMaster:sharedMasterAvailable()?async records=>{
    if(!sharedMasterAvailable())throw Error("Der gemeinsame Anlagenstamm ist im Demo-Modus nicht verfügbar.");
    const snapshot=await readLocalMaster();
    if(!sharedMasterAvailable())throw Error("Arbeitsbereich gewechselt. Zentraler Import abgebrochen.");
    return commitDirectMaster(snapshot,records,{allowed:sharedMasterAvailable});
  }:null});
}
function catalogRuntimeAllowed(){return r44RuntimeTest&&r44Scope===STORAGE_TEST_SCOPE&&Boolean(plantRuntime);}
function showPlantCatalog(){
  setView("plants");setBreadcrumb("Zentraler Anlagenkatalog");
  mountPlantCatalog(appView,{getPlants:()=>plants.map(serializeStoredPlant),commit:commitPlantCatalog,back:()=>showApplication("plants"),region:selectedRegion,isDemo:catalogRuntimeAllowed});
}
async function commitPlantCatalog(catalog,rows){
  if(!catalogRuntimeAllowed())throw Error("Katalogübernahme ist nur im isolierten IndexedDB-Test möglich.");
  requireWritablePlants();
  const raw=plants.map(serializeStoredPlant),previous=plants;
  const byId=new Map(raw.map((record,i)=>[record.id,{record,view:previous[i]}]));
  const next=applyCatalogPlan(catalog,raw,rows,new Date().toISOString());
  plants=next.map(record=>{
    const old=byId.get(record.id);
    // Keep references and baseline for every unchanged record.
    return old&&JSON.stringify(old.record)===JSON.stringify(record)?old.view:hydrateStoredPlant(record);
  });
  if(!await persistPlants()){plants=previous;throw Error("Katalog konnte nicht gespeichert werden. Keine Übernahme bestätigt.");}
}
async function commitPlantImport(records){
  if(!records.length)throw Error("Keine freigegebenen Datensätze.");
  requireWritablePlants();
  const previous=loadedPlantPayload;
  const now=new Date().toISOString();
  const added=records.map(record=>compactImportedPlant(record,makeId(),now));
  const hydrated=added.map(hydrateStoredPlant);
  if(r44RuntimeTest){
    const previousPlants=plants;plants=[...plants,...hydrated];
    if(!await persistPlants()){plants=previousPlants;throw Error("Import nicht gespeichert.");}
    return;
  }
  const next=JSON.stringify([...plants.map(serializeStoredPlant),...added]);
  // Reserve room for the next ordinary save, which also retains a backup.
  if(next.length>1800000)throw Error("Der lokale Anlagenbestand wird zu groß. Bitte kleinere Gebiete einzeln importieren oder Speicherarchitektur erweitern.");
  writePlantSnapshot(localStorage,{primaryKey:STORAGE_PLANTS,backupKey:STORAGE_BACKUP,expected:previous,payload:next,reserveKey:STORAGE_BACKUP+"-import-reserve"});
  loadedPlantPayload=next;
  plants.push(...hydrated);
  try{renderPlantSelector();}catch(error){console.warn("Import gespeichert, Anlagenauswahl nicht aktualisiert",error);}
}
// Only an explicitly entered demo workspace can open the candidate.
function r44DemoOverviewAllowed(){try{return !r44RuntimeTest&&document.body.dataset.cloudMode==="disabled"&&localStorage.getItem("vta-workspace-mode-v01")==="demo";}catch{return false;}}
function showR44PlantOverview(){
  if(!r44DemoOverviewAllowed())return;
  plantListAbort?.abort();setView("plants");setBreadcrumb("IndexedDB-Datenbankvorschau");
  appView.innerHTML='<div id="r44OverviewRoot"></div>';
  mountPlantOverviewPreview($("#r44OverviewRoot"),{repository:createPlantRepository(),scope:"demo",region:selectedRegion,isCurrent:()=>r44DemoOverviewAllowed()&&state.view==="plants",back:()=>showApplication("plants"),openWriteTest:showR44PlantWriteTest});
}
function showR44PlantWriteTest(){
  if(!r44DemoOverviewAllowed())return;
  plantListAbort?.abort();setView("plants");setBreadcrumb("IndexedDB-Schreibtest");
  appView.innerHTML='<div id="r44WriteTestRoot"></div>';
  mountPlantWriteTest($("#r44WriteTestRoot"),{repository:createPlantRepository(),isCurrent:()=>r44DemoOverviewAllowed()&&state.view==="plants",back:showR44PlantOverview});
}
function showCentralPlantMaster(){
  if(!sharedMasterAvailable())return;
  plantListAbort?.abort();setView("plants");setBreadcrumb("Gemeinsamer Anlagenstamm");
  appView.innerHTML='<div id="sharedMasterRoot"></div>';
  mountCentralPlantMaster($("#sharedMasterRoot"),{back:()=>showApplication("plants"),download:downloadJson,openRecord:id=>{if(selectPlantForNavigation(id))showPlantDashboard("overview");else alert("Diese Akte ist im aktiven Arbeitsbereich nicht verfügbar.");}});
}
function renderPlants(){
  if(plantStorageReadError){
    plantListAbort?.abort();
    appView.innerHTML=`<section class="page-header"><div><h1>Anlagen</h1><p role="alert">${esc(plantStorageReadError.message)}</p></div></section>`;
    return;
  }
  plantListAbort?.abort();
  plantListAbort=new AbortController();
  const portfolioCounts={total:plants.length,municipal:plants.filter(p=>p.master.type==="municipal").length,industrial:plants.filter(p=>p.master.type==="industrial").length,mixed:plants.filter(p=>p.master.type==="mixed").length};
  const portfolioOther=portfolioCounts.total-portfolioCounts.municipal-portfolioCounts.industrial-portfolioCounts.mixed;
  appView.innerHTML=`<section class="page-header sx-portfolio-header">
    <div class="sx-portfolio-title"><p class="eyebrow">Kundenportfolio</p><h1>Anlagen</h1><p class="subtitle">Anlagenakten finden und öffnen.</p></div>
    <div class="plant-portfolio-actions"><button class="button primary" id="createPlantTop">+ Neue Anlage</button><button class="button secondary" id="importPlantTop">Importieren</button>${sharedMasterAvailable()?'<button class="button secondary" id="sharedMasterOpen" type="button">Anlagenstamm</button>':""}${r44DemoOverviewAllowed()?'<button class="button secondary" id="r44OverviewOpen" type="button">Datenbankvorschau</button>':""}</div>
    <div class="sx-portfolio-metrics" role="group" aria-label="Anlagenbestand nach Typ filtern">${[["all","Anlagen gesamt",portfolioCounts.total],["municipal","Kommunal",portfolioCounts.municipal],["industrial","Industriell",portfolioCounts.industrial],["mixed","Mischanlagen",portfolioCounts.mixed],["other","Sonstige / offen",portfolioOther]].map(([type,label,count])=>`<button type="button" data-plant-type-filter="${type}" aria-pressed="${plantListState.type===type}"><strong>${count}</strong><span>${label}</span></button>`).join("")}</div></section>
  <div class="plants-view-toolbar">${regionSelector()}<div class="plant-list-controls"><label class="plant-list-search"><span class="sr-only">Anlagenakten, Betreiber und Standort suchen</span><input id="plantListSearch" type="search" placeholder="Akten: Anlage, Betreiber, PLZ, Kundennummer …" value="${esc(plantListState.query)}"></label>${plants.length?`<label class="plant-mobile-sort"><span class="sr-only">Sortieren nach</span><select id="plantMobileSort"><option value="">Sortieren</option>${[["name","Anlage"],["operator","Betreiber"],["capacity","Ausbaugröße"],["visit","Letzter Besuch"]].map(([key,label])=>`<option value="${key}:asc">${label} aufsteigend</option><option value="${key}:desc">${label} absteigend</option>`).join("")}</select></label>`:""}</div>
    <div class="plants-view-toggle"><button type="button" id="plantsListViewButton" class="active" aria-pressed="true"><svg aria-hidden="true"><use href="#icon-list"/></svg> Liste</button><button type="button" id="plantsMapViewButton" aria-pressed="false"><svg aria-hidden="true"><use href="#icon-map"/></svg> Karte</button></div></div>
  <div class="plant-grid">${plants.length?`
  <div class="plant-table-wrap"><table class="plant-table"><thead><tr><th scope="col" aria-sort="none"><button type="button" data-plant-sort="name">Anlage</button></th><th scope="col" aria-sort="none"><button type="button" data-plant-sort="operator">Betreiber</button></th><th scope="col" aria-sort="none"><button type="button" data-plant-sort="capacity">Ausbaugröße (EW)</button></th><th scope="col" aria-sort="none"><button type="button" data-plant-sort="visit">Letzter Besuch</button></th><th scope="col">Aktionen</th></tr></thead><tbody>${plants.map(p=>{
    const lastVisit=(p.visits||[]).filter(v=>v.start&&v.status!=="cancelled"&&new Date(v.start).getTime()<=Date.now()).sort((a,b)=>String(b.start).localeCompare(String(a.start)))[0];
    const type=plantListType(p.master.type);
    const searchText=plantSearchText(p);
    return `<tr data-plant-row data-plant-type="${type}" data-plant-region="${plantRegion(p)}" tabindex="0" aria-label="Anlage ${esc(p.master.name||"Unbenannte Anlage")} öffnen" data-sort-name="${esc(p.master.name||"")}" data-sort-operator="${esc(p.operator.name||"")}" data-sort-capacity="${esc(p.master.capacityPE||"")}" data-sort-visit="${esc(lastVisit?.start||"")}" data-search="${esc(searchText)}">
      <td data-label="Anlage"><button class="plant-name" type="button" data-open-plant="${esc(p.id)}"><strong>${esc(p.master.name||"Unbenannte Anlage")}</strong><small>${esc([p.address.postalCode,p.address.city].filter(Boolean).join(" ")||"Adresse nicht hinterlegt")}${p.master.type?` · ${esc(({municipal:"Kommunal",industrial:"Industriell",mixed:"Kommunal mit Industrieanteil"})[p.master.type]||p.master.type)}`:""}${p.id===BUILT_IN_DEMO_PLANT_ID?" · Testanlage":""}${p.id===activePlantId?" · Aktiv":""}</small></button></td>
      <td data-label="Betreiber">${esc(p.operator.name||"–")}</td><td data-label="Ausbaugröße">${p.master.capacityPE?`${fmtInteger(p.master.capacityPE)} EW`:"–"}</td>
      <td data-label="Letzter Besuch">${lastVisit?formatShortDate(lastVisit.start):"–"}</td>
      <td data-label="Aktionen"><details class="plant-actions"><summary aria-label="Aktionen für ${esc(p.master.name||"Unbenannte Anlage")}">⋯</summary><div class="plant-actions-menu"><button type="button" data-open-plant="${esc(p.id)}">Öffnen</button><button type="button" data-edit-plant="${esc(p.id)}">Bearbeiten</button><button type="button" class="danger-link" data-delete-plant="${esc(p.id)}">Löschen</button></div></details></td>
    </tr>`;
  }).join("")}</tbody></table><p id="plantListCount" class="plant-list-count" aria-live="polite">${plants.length} Anlagen</p></div>`:`<div class="empty-panel"><h2>Noch keine Anlage angelegt</h2><p>Lege die erste Anlagenakte mit Stammdaten, Betreiber und Ansprechpartner an.</p></div>`}</div>
  <section id="plantsMapPanel" class="plants-map-panel hidden"><p class="plant-map-scope">Karte: gewähltes Bundesland. Suche, Kundenstatus und Anlagentyp gelten für die Liste.</p><div id="plantsMapStatus" class="plants-map-status"></div><div id="plantsMap" class="plants-map" role="region" aria-label="Kartenübersicht der Anlagen"></div></section>`;
  if(sharedMasterAvailable()){
    const central=document.createElement("section");central.className="plant-import-panel";central.id="centralMasterOverview";central.hidden=true;
    $(".plant-grid").prepend(central);
    mountMasterOverview(central,{openRecord:id=>{if(selectPlantForNavigation(id))showPlantDashboard("overview");else alert("Diese Akte ist im aktiven Arbeitsbereich nicht verfügbar.");}});
  }
  $("#plantsListViewButton").onclick=showPlantsListView;
  $("#plantsMapViewButton").onclick=()=>{$(".plant-grid").classList.add("hidden");$(".plant-list-controls").hidden=true;$("#plantsMapPanel").classList.remove("hidden");$("#plantsMapViewButton").classList.add("active");$("#plantsMapViewButton").setAttribute("aria-pressed","true");$("#plantsListViewButton").classList.remove("active");$("#plantsListViewButton").setAttribute("aria-pressed","false");renderPlantsMap()};
  $("#createPlantTop").onclick=()=>showPlantForm();
  $("#importPlantTop").onclick=showPlantImport;
  $("#sharedMasterOpen")?.addEventListener("click",showCentralPlantMaster);
  $("#r44OverviewOpen")?.addEventListener("click",showR44PlantOverview);
  bindRegionFilter(()=>{
    updateRegionMetrics();
    window.AbwasserCommercialIntelligence?.applyPlantFilter();
    if(!$("#plantsMapPanel").classList.contains("hidden"))renderPlantsMap();
  });
  updateRegionMetrics();
  $("#plantListSearch").addEventListener("input",event=>{
    plantListState.query=event.currentTarget.value;
    window.AbwasserCommercialIntelligence?.applyPlantFilter();
  });
  const typeButtons=appView.querySelectorAll("[data-plant-type-filter]");
  typeButtons.forEach(button=>button.onclick=()=>{
    plantListState.type=button.dataset.plantTypeFilter;
    typeButtons.forEach(item=>item.setAttribute("aria-pressed",String(item===button)));
    showPlantsListView();
    window.AbwasserCommercialIntelligence?.applyPlantFilter();
  });

  const body=appView.querySelector(".plant-table tbody");
  const originalRows=body?[...body.rows]:[];
  const mobileSort=$("#plantMobileSort");
  const sortButtons=appView.querySelectorAll("[data-plant-sort]");
  const applySort=()=>{
    if(!body)return;
    const {sortKey:key,sortDirection:direction}=plantListState;
    const rows=[...originalRows];
    if(key){
      const field=`sort${key[0].toUpperCase()+key.slice(1)}`;
      rows.sort((a,b)=>{
        const left=a.dataset[field],right=b.dataset[field];
        if(!left||!right)return left?-1:right?1:0;
        return direction*(key==="capacity"?(Number(left)-Number(right)):left.localeCompare(right,"de",{numeric:true,sensitivity:"base"}));
      });
    }
    body.append(...rows);
    sortButtons.forEach(button=>button.closest("th").setAttribute("aria-sort",button.dataset.plantSort===key?(direction===1?"ascending":"descending"):"none"));
    mobileSort.value=key?`${key}:${direction===1?"asc":"desc"}`:"";
  };
  sortButtons.forEach(button=>button.onclick=()=>{
    const key=button.dataset.plantSort;
    plantListState.sortDirection=plantListState.sortKey===key?-plantListState.sortDirection:1;
    plantListState.sortKey=key;
    applySort();
  });
  mobileSort?.addEventListener("change",event=>{
    const [key,direction]=event.currentTarget.value.split(":");
    plantListState.sortKey=key;
    plantListState.sortDirection=direction==="desc"?-1:1;
    applySort();
  });
  if(plantListState.sortKey)applySort();
  appView.addEventListener("click",event=>{appView.querySelectorAll(".plant-actions[open]").forEach(menu=>{if(!menu.contains(event.target))menu.open=false})},{signal:plantListAbort.signal});
  appView.addEventListener("keydown",event=>{if(event.key==="Escape"){const menu=event.target.closest(".plant-actions[open]");if(menu){menu.open=false;menu.querySelector("summary").focus()}}},{signal:plantListAbort.signal});
  appView.querySelectorAll("[data-plant-row]").forEach(row=>{
    const open=()=>row.querySelector("[data-open-plant]").click();
    row.addEventListener("click",event=>{if(!event.target.closest("button,details,a"))open()});
    row.addEventListener("keydown",event=>{if(event.target===row&&(event.key==="Enter"||event.key===" ")){event.preventDefault();open()}});
  });
  $$("[data-open-plant]").forEach(b=>b.onclick=()=>{if(selectPlantForNavigation(b.dataset.openPlant))showPlantDashboard("overview")});
  $$("[data-edit-plant]").forEach(b=>b.onclick=()=>showPlantForm(b.dataset.editPlant));
  $$("[data-delete-plant]").forEach(b=>b.onclick=async ()=>{
    if(b.dataset.deletePlant===BUILT_IN_DEMO_PLANT_ID){
      alert("Die VTA Testanlage ist fest im Code hinterlegt und kann nicht gelöscht werden.");
      return;
    }
    const p=plants.find(x=>x.id===b.dataset.deletePlant);
    if(confirm(`Anlage „${p?.master.name||"Unbenannte Anlage"}“ wirklich löschen?`)){
      const previousPlants=plants,previousActive=activePlantId;
      plants=plants.filter(x=>x.id!==b.dataset.deletePlant);
      if(activePlantId===b.dataset.deletePlant)activePlantId=plants[0]?.id||"";
      if(await persistPlants({allowDelete:true}))renderPlants();
      else{plants=previousPlants;activePlantId=previousActive;}
    }
  });
}
function field(name,label,value="",type="text",placeholder=""){
  let numericAttributes="";
  if(type==="number"){
    if(name==="address.latitude")numericAttributes=' step="any" min="-90" max="90" inputmode="decimal"';
    else if(name==="address.longitude")numericAttributes=' step="any" min="-180" max="180" inputmode="decimal"';
    else numericAttributes=' step="any" inputmode="decimal"';
  }
  const effectiveType=(name==="address.latitude"||name==="address.longitude")?"text":type;
  return `<label class="field-label">${label}<input name="${name}" type="${effectiveType}"${numericAttributes} value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
}
function selectField(name,label,value,options){
  return `<label class="field-label">${label}<select name="${name}">${options.map(([v,l])=>`<option value="${v}" ${v===value?"selected":""}>${l}</option>`).join("")}</select></label>`;
}

function checkboxField(name,label,checked=false){
  return `<label class="check-field"><input name="${name}" type="checkbox" ${checked?"checked":""}><span>${label}</span></label>`;
}
function dewateringDefaults(value={}){
  return {enabled:false,status:"active",process:"screw-press",manufacturer:"",model:"",year:"",unitCount:"1",operationMode:"batch",throughputM3h:"",inletTsPercent:"",outletTsPercent:"",polymerKgPerTds:"",operatingHours:"",sludgeQuantity:"",polymerStation:false,feedPump:false,conveyor:false,container:false,filtrateRouting:"",notes:"",...value};
}
function dosingDefaults(value={}){
  return {id:makeId(),name:"",purpose:"polymer",status:"active",location:"",tankType:"storage-tank",tankManufacturer:"",tankModel:"",tankYear:"",tankVolume:"",tankMaterial:"",doubleWalled:false,bundPresent:false,levelMonitoring:false,leakageMonitoring:false,lastInspection:"",nextInspection:"",stationManufacturer:"",stationModel:"",stationYear:"",pumpType:"diaphragm",pumpCount:"1",capacityLh:"",maxPressureBar:"",controlMode:"flow-proportional",standbyPump:false,automaticChangeover:false,calibrationDevice:false,flushConnection:false,pressureHoldingValve:false,overflowValve:false,pulsationDamper:false,productName:"",activeIngredient:"",concentrationPercent:"",densityKgL:"",hazardous:false,safetyDataSheetAvailable:false,consumption:"",flowMeter:false,levelSensor:false,dryRunProtection:false,pressureMonitoring:false,leakageSensor:false,plcConnected:false,remoteAlarm:false,controlledValue:"",notes:"",...value};
}
function tankDefaults(value={}){
  return {id:makeId(),name:"",status:"active",location:"",type:"storage-tank",manufacturer:"",model:"",year:"",volume:"",material:"",medium:"",doubleWalled:false,bundPresent:false,levelMonitoring:false,leakageMonitoring:false,lastInspection:"",nextInspection:"",notes:"",...value};
}
function statusText(status){return status==="active"?"In Betrieb":status==="reserve"?"Reserve":status==="planned"?"Geplant":"Außer Betrieb"}
function dewateringProcessText(value){return ({"screw-press":"Schneckenpresse","belt-press":"Siebbandpresse","filter-press":"Kammerfilterpresse",centrifuge:"Zentrifuge",mobile:"Mobile Entwässerung",dryingBed:"Trockenbeet",other:"Sonstiges"})[value]||"Nicht festgelegt"}
function dosingPurposeText(value){return ({polymer:"Polymer",precipitant:"Fällmittel",carbon:"Kohlenstoffquelle",neutralization:"Neutralisationsmittel",defoamer:"Entschäumer",other:"Sonstiges"})[value]||"Dosierung"}
function tankApprovalRuleForMedium(medium=""){
  const label=String(medium||"").trim();
  if(!label) return null;
  return TANK_APPROVAL_RULES.find(rule=>rule.match.test(label))||null;
}
function tankAgeFromYear(year=""){
  const parsed=Number(String(year||"").trim());
  if(!Number.isInteger(parsed)||parsed<1950) return null;
  const age=new Date().getFullYear()-parsed;
  return age>=0?age:null;
}
function tankOfferSignals(plant){
  return (plant.tankSystems||[])
    .map(tank=>{
      const rule=tankApprovalRuleForMedium(tank.medium);
      const age=tankAgeFromYear(tank.year);
      if((tank.status||"active")==="inactive") return null;
      if(!rule||age===null) return null;
      if(age<=rule.maxYears) return null;
      const overrun=age-rule.maxYears;
      const level=overrun>TANK_CRITICAL_OVERRUN_YEARS?"red":"yellow";
      return {
        id:tank.id,
        name:tank.name||"Tankanlage",
        medium:tank.medium,
        buildYear:String(tank.year),
        age,
        limit:rule.maxYears,
        overrun,
        ruleLabel:rule.label,
        level,
        levelLabel:level==="red"?"Kritisch":"Beobachten"
      };
    })
    .filter(Boolean)
    .sort((a,b)=>{
      const rank=item=>item.level==="red"?2:1;
      return rank(b)-rank(a)||b.overrun-a.overrun;
    });
}
function renderOperationsDataSection(plant){
  return `<section class="dashboard-section compact-section"><div class="section-heading"><div><p class="eyebrow">Zentrale Datenbasis</p><h2>Betriebswerte</h2><p class="form-note">Zentrale Kennwerte für Außendienst, Technik und Vertrieb auf einen Blick.</p></div><button class="text-button" id="editParameters">Werte bearbeiten</button></div>
  <div class="kpi-grid">${[["Abwasserzufluss",plant.parameters.flow,"m³/d"],["Pges Ablauf",plant.parameters.pOut,"mg/l"],["NH₄-N Ablauf",plant.parameters.nh4Out,"mg/l"],["Schlammvolumenindex (ISV)",plant.parameters.svi,"ml/g"],["Schlammalter",plant.parameters.sludgeAge,"d"],["Trockenrückstand entwässerter Schlamm",plant.parameters.cakeTs,"% TR"],["Feststoffabscheidegrad",plant.parameters.retention,"%"],["Flockungsmittel",plant.parameters.polymer,"kg WS/Mg TS"]].map(([l,v,u])=>`<article class="kpi-card"><span>${l}</span><strong>${fmt(v)}</strong><small>${u}</small></article>`).join("")}</div></section>`;
}
function renderTechnicalAssets(plant,{chemicalsOnly=false}={}){
  const d=dewateringDefaults(plant.sludgeDewatering||{});
  const systems=Array.isArray(plant.dosingSystems)?plant.dosingSystems:[];
  const tanks=Array.isArray(plant.tankSystems)?plant.tankSystems:[];
  const tankSignals=tankOfferSignals(plant);
  return `<section class="dashboard-section"><div class="section-heading"><div><h2>${chemicalsOnly?"Dosierung & Lager":"Anlagenkomponenten"}</h2></div></div>
  <div class="technical-assets-grid ${chemicalsOnly?'':'three-columns'}">
    ${chemicalsOnly?"":`<article class="technical-summary-card"><div class="technical-card-head"><span class="asset-icon">▦</span><div><h3>Schlammentwässerung</h3><span class="status-chip ${d.enabled?'green':'gray'}">${d.enabled?statusText(d.status):'Nicht vorhanden'}</span></div></div>${d.enabled?`<dl><div><dt>Verfahren</dt><dd>${esc(dewateringProcessText(d.process))}</dd></div><div><dt>Fabrikat</dt><dd>${esc([d.manufacturer,d.model].filter(Boolean).join(' ')||'–')}</dd></div><div><dt>Baujahr</dt><dd>${esc(d.year||'–')}</dd></div></dl>`:'<p>Noch nicht erfasst.</p>'}<button type="button" class="button secondary asset-edit-button" id="editDewatering">Schlammentwässerung bearbeiten</button></article>`}
    <article class="technical-summary-card"><div class="technical-card-head"><span class="asset-icon">DS</span><div><h3>Dosiertechnik</h3><span class="status-chip ${systems.length?'blue':'gray'}">${systems.length} ${systems.length===1?'Station':'Stationen'}</span></div></div>${systems.length?`<div class="dosing-summary-list">${systems.map(x=>`<div><strong>${esc(x.name||dosingPurposeText(x.purpose))}</strong><span>${esc(dosingPurposeText(x.purpose))} · ${esc(statusText(x.status))}</span><small>${esc(x.productName||'Medium nicht hinterlegt')}</small></div>`).join('')}</div>`:'<p>Noch keine Dosierstation erfasst.</p>'}<button type="button" class="button secondary asset-edit-button" id="editDosing">Dosiertechnik bearbeiten</button></article>
    <article class="technical-summary-card"><div class="technical-card-head"><span class="asset-icon">TA</span><div><h3>Tankanlagen</h3><span class="status-chip ${tanks.length?'blue':'gray'}">${tanks.length} ${tanks.length===1?'Tank':'Tanks'}</span></div></div>${tanks.length?`<div class="dosing-summary-list">${tanks.map(x=>`<div><strong>${esc(x.name||'Tankanlage')}</strong><span>${esc(x.medium||'Medium nicht hinterlegt')} · ${esc(statusText(x.status))}</span><small>${x.volume?`${esc(x.volume)} l`: 'Volumen nicht hinterlegt'}${x.year?` · Baujahr ${esc(x.year)}`:''}</small></div>`).join('')}</div>`:'<p>Noch keine Tankanlage erfasst.</p>'}${tankSignals.length?`<div class="info-box warning"><strong>Angebotschance erkannt:</strong> ${tankSignals.length} Tankanlage(n) über der hinterlegten Zulassungszeit.<ul class="plant-missing-list">${tankSignals.slice(0,4).map(item=>`<li><span class="status-chip ${item.level}">${esc(item.levelLabel)}</span> ${esc(item.name)} · ${esc(item.ruleLabel)} · Baujahr ${esc(item.buildYear)} · ${item.age} Jahre (Grenze ${item.limit} Jahre, +${item.overrun})</li>`).join("")}</ul><div class="section-actions"><button type="button" class="button primary" data-jump-page="sales">Angebot im Vertrieb vorbereiten</button></div></div>`:""}<button type="button" class="button secondary asset-edit-button" id="editTanks">Tankanlagen bearbeiten</button></article>
  </div></section>`;
}

installFieldGuard({activePlantId:()=>activePlantId,query:()=>state.query||''});
let plantFormGuard=null;
let plantExitApproved=false;
function guardPlantForm(form){
  plantFormGuard={form,dirty:false,historyState:history.state};
  form.addEventListener("input",()=>{if(plantFormGuard?.form===form)plantFormGuard.dirty=true});
  form.addEventListener("change",()=>{if(plantFormGuard?.form===form)plantFormGuard.dirty=true});
}
function confirmPlantFormExit(){
  if(!plantFormGuard?.form.isConnected||!plantFormGuard.dirty)return true;
  if(plantExitApproved)return true;
  if(!confirm("Ungespeicherte Änderungen verwerfen?"))return false;
  plantExitApproved=true;
  queueMicrotask(()=>{plantExitApproved=false});
  return true;
}
window.addEventListener("click",event=>{
  const form=plantFormGuard?.form;
  if(!form?.isConnected)return;
  const target=event.target.closest("button, a, summary");
  if(!target)return;
  if(form.contains(target)){
    if(target.matches("#addContact, #addDosingSystem, #addStandaloneDosing, #addTank, [data-remove-contact], [data-remove-dosing], [data-remove-dose], [data-remove-tank]"))plantFormGuard.dirty=true;
    if(!target.matches("#cancelPlant, #cancelTechnical"))return;
  }else if(target.matches("#sidebarToggle, #sidebarOpen, #sidebarClose, .sidebar-more > summary, [data-vta-bottom='more'], .vta-more-close")||target.closest("a[target='_blank'], a[href^='tel:'], a[href^='mailto:']"))return;
  if(!confirmPlantFormExit()){event.preventDefault();event.stopImmediatePropagation();}
},true);
document.addEventListener("change",event=>{
  if(!["activePlantSelect","importPlantInput"].includes(event.target.id)||!plantFormGuard?.form.isConnected)return;
  if(!confirmPlantFormExit()){
    event.target.value=event.target.id==="activePlantSelect"?activePlantId:"";
    event.stopImmediatePropagation();
  }
},true);
document.addEventListener("input",event=>{
  if(event.target.id!=="searchInput"||!plantFormGuard?.form.isConnected)return;
  if(!confirmPlantFormExit()){
    event.target.value=state.query||"";
    event.stopImmediatePropagation();
  }
},true);
window.addEventListener("beforeunload",event=>{
  if(plantFormGuard?.form.isConnected&&plantFormGuard.dirty){event.preventDefault();event.returnValue="";}
});
window.addEventListener("popstate",event=>{
  if(!plantFormGuard?.form.isConnected||confirmPlantFormExit())return;
  event.stopImmediatePropagation();
  history.pushState(plantFormGuard.historyState,"");
},true);

function showPlantForm(id=null,section=null){
  setView("plantForm");setBreadcrumb(id?"Anlage bearbeiten":"Neue Anlage");
  const existing=id?plants.find(p=>p.id===id):null;
  const p=existing?structuredClone(existing):emptyPlant();
  p.master.mainProcess=p.master.mainProcess||"activated-sludge";
  p.master.processStages=Array.isArray(p.master.processStages)?p.master.processStages:[];
  p.master.processOther=p.master.processOther||p.master.process||"";
  p.sludgeDewatering=dewateringDefaults(p.sludgeDewatering||{});
  p.dosingSystems=Array.isArray(p.dosingSystems)?p.dosingSystems.map(dosingDefaults):[];
  p.tankSystems=Array.isArray(p.tankSystems)?p.tankSystems.map(tankDefaults):[];
  if(!p.master.internalNumber)p.master.internalNumber=nextInternalNumber();
  const legacyGps=parseLegacyGps(p.address.gps||"");
  p.address.latitude=p.address.latitude||legacyGps.latitude;
  p.address.longitude=p.address.longitude||legacyGps.longitude;
  appView.innerHTML=`<form id="plantForm" class="record-form">
    <section class="page-header"><div><p class="eyebrow">Anlagenakte</p><h1>${existing?"Anlage bearbeiten":"Neue Anlage"}</h1><p class="subtitle">Stammdaten, Adresse, Betreiber, Ansprechpartner und zentrale Betriebswerte.</p></div></section>

    <section class="form-section"><h2>Stammdaten und Verfahrenstechnik</h2><div class="form-grid">
      ${field("master.name","Name der Kläranlage",p.master.name)}
      ${field("master.internalNumber","Anlagennummer",p.master.internalNumber)}
      ${selectField("master.type","Anlagentyp",p.master.type,[["municipal","Kommunal"],["industrial","Industriell"],["mixed","Kommunal mit Industrieanteil"]])}
      ${field("master.industry","Branche bei Industrieanlage",p.master.industry)}
      ${field("master.capacityPE","Ausbaugröße [EW]",p.master.capacityPE,"number")}
      ${field("master.actualPE","Tatsächliche Belastung [EW]",p.master.actualPE,"number")}
      ${selectField("master.mainProcess","Hauptverfahren",p.master.mainProcess,mainProcessOptions)}
      ${multiSelectField("master.processStages","Weitere Verfahrensstufen",p.master.processStages,processStageOptions)}
      <label class="field-label span-2">Sonstige Verfahren / verfahrenstechnische Besonderheiten<textarea name="master.processOther">${esc(p.master.processOther)}</textarea></label>
      <label class="field-label span-2">Weitere Besonderheiten der Anlage<textarea name="master.notes">${esc(p.master.notes)}</textarea></label>
    </div></section>

    <section class="form-section"><div class="section-heading"><div><h2>Anlagenadresse</h2><p class="form-note">Standort direkt vor Ort erfassen oder Adresse und Koordinaten manuell ergänzen.</p></div></div>
      <div class="location-capture-card">
        <div class="location-capture-copy"><span class="location-capture-icon" aria-hidden="true">⌖</span><div><strong>Standort automatisch übernehmen</strong><p>Das Smartphone ermittelt die GPS-Koordinaten. Bei Internetverbindung wird anschließend die Adresse ergänzt.</p></div></div>
        <button type="button" class="button primary location-capture-button" id="capturePlantLocation">Aktuellen Standort erfassen</button>
        <div id="locationCaptureStatus" class="location-status" role="status" aria-live="polite"></div>
      </div>
      <div class="form-grid">
      ${field("address.street","Straße und Hausnummer",p.address.street)}
      ${field("address.postalCode","Postleitzahl",p.address.postalCode)}
      ${field("address.city","Ort",p.address.city)}
      ${field("address.state","Bundesland",p.address.state)}
      ${field("address.country","Land",p.address.country)}
      ${field("address.latitude","Breitengrad",p.address.latitude,"number","z. B. 52,894321")}
      ${field("address.longitude","Längengrad",p.address.longitude,"number","z. B. 13,108765")}
      <label class="field-label">GPS-Genauigkeit<input name="address.accuracy" type="text" value="${esc(p.address.accuracy||"")}" placeholder="wird automatisch ermittelt" readonly></label>
      <label class="field-label">Erfasst am<input name="address.capturedAt" type="text" value="${esc(p.address.capturedAt||"")}" placeholder="wird automatisch ermittelt" readonly></label>
      <label class="field-label span-2">Abweichende Zufahrts-/Lieferadresse<textarea name="address.deliveryAddress">${esc(p.address.deliveryAddress)}</textarea></label>
    </div>
    <div id="locationPreview" class="location-preview" hidden></div>
    </section>
    <section class="form-section"><h2>Zufahrt und Besuch</h2><div class="form-grid">
      ${field("access.parking","Parkmöglichkeit",p.access?.parking||"")}
      ${field("access.gate","Tor / Zufahrt",p.access?.gate||"")}
      ${field("access.accessCode","Zugangscode / Schlüsselhinweis",p.access?.accessCode||"")}
      ${field("access.openingHours","Öffnungs- oder Besuchszeiten",p.access?.openingHours||"")}
      ${field("access.registration","Anmeldung / Pförtner",p.access?.registration||"")}
      ${field("access.ppe","Erforderliche PSA",p.access?.ppe||"")}
      ${field("access.truckAccess","LKW-Zufahrt",p.access?.truckAccess||"")}
      ${field("access.deliveryNotes","Hinweise für Lieferungen",p.access?.deliveryNotes||"")}
      <label class="field-label span-2">Besonderheiten vor Ort<textarea name="access.siteNotes">${esc(p.access?.siteNotes||"")}</textarea></label>
    </div></section>

    <section class="form-section"><h2>Betreiber</h2><div class="form-grid">
      ${field("operator.name","Betreibername",p.operator.name)}
      ${field("operator.legalForm","Rechtsform",p.operator.legalForm)}
      ${field("operator.customerNumber","Kundennummer",p.operator.customerNumber)}
      ${field("operator.association","Zweckverband",p.operator.association)}
      ${field("operator.owner","Eigentümer",p.operator.owner)}
      ${field("operator.operatingCompany","Betriebsführer",p.operator.operatingCompany)}
      ${field("operator.street","Straße und Hausnummer",p.operator.street)}
      ${field("operator.postalCode","Postleitzahl",p.operator.postalCode)}
      ${field("operator.city","Ort",p.operator.city)}
      ${field("operator.municipality","Gemeinde",p.operator.municipality)}
      ${field("operator.district","Landkreis",p.operator.district)}
      ${field("operator.state","Bundesland",p.operator.state)}
      ${field("operator.municipalityKey","Gemeindeschlüssel",p.operator.municipalityKey)}
      ${phoneField("operator.phoneParts","Telefon",p.operator.phone||"")}
      ${field("operator.email","Zentrale E-Mail",p.operator.email,"email")}
      ${field("operator.website","Internetseite",p.operator.website,"url")}
      <label class="field-label">Quelle der Ermittlung<input name="operator.lookupSource" type="text" value="${esc(p.operator.lookupSource||"")}" readonly></label>
      <label class="field-label">Datum der Ermittlung<input name="operator.lookupDate" type="text" value="${esc(p.operator.lookupDate||"")}" readonly></label>
      <label class="field-label">Trefferstatus<input name="operator.lookupStatus" type="text" value="${esc(p.operator.lookupStatus||"IDLE")}" readonly></label>
      <div id="operatorLookupStatus" class="operator-lookup-status"></div>
    </div></section>

    <section class="form-section"><div class="section-heading"><h2>Ansprechpartner</h2><button type="button" class="button secondary" id="addContact">Ansprechpartner hinzufügen</button></div>
      <div id="contactsEditor" class="contacts-editor"></div>
    </section>

    <section class="form-section technical-form-section"><div class="section-heading"><div><p class="eyebrow">Schlammbehandlung</p><h2>Schlammentwässerung</h2><p class="form-note">Maschine, Leistung und zugehörige Peripherie in der Anlagenakte dokumentieren.</p></div></div>
      <div class="toggle-panel">${checkboxField("sludgeDewatering.enabled","Schlammentwässerung vorhanden",p.sludgeDewatering.enabled)}</div>
      <div class="form-grid" id="dewateringFields">
        ${selectField("sludgeDewatering.status","Betriebsstatus",p.sludgeDewatering.status,[["active","In Betrieb"],["inactive","Außer Betrieb"],["reserve","Reserve"],["planned","Geplant"]])}
        ${selectField("sludgeDewatering.process","Verfahren",p.sludgeDewatering.process,[["screw-press","Schneckenpresse"],["belt-press","Siebbandpresse"],["filter-press","Kammerfilterpresse"],["centrifuge","Zentrifuge"],["mobile","Mobile Entwässerung"],["dryingBed","Trockenbeet"],["other","Sonstiges"]])}
        ${field("sludgeDewatering.manufacturer","Hersteller",p.sludgeDewatering.manufacturer)} ${field("sludgeDewatering.model","Typ / Modell",p.sludgeDewatering.model)}
        ${field("sludgeDewatering.year","Baujahr",p.sludgeDewatering.year,"number")} ${field("sludgeDewatering.unitCount","Anzahl Aggregate",p.sludgeDewatering.unitCount,"number")}
        ${selectField("sludgeDewatering.operationMode","Betriebsweise",p.sludgeDewatering.operationMode,[["continuous","Kontinuierlich"],["batch","Chargenweise"],["mobile","Mobil / extern"]])}
        ${field("sludgeDewatering.throughputM3h","Schlammdurchsatz [m³/h]",p.sludgeDewatering.throughputM3h,"number")}
        ${field("sludgeDewatering.inletTsPercent","Trockenrückstand Zulauf (TR) [%]",p.sludgeDewatering.inletTsPercent,"number")} ${field("sludgeDewatering.outletTsPercent","Trockenrückstand entwässerter Schlamm (TRentw) [%]",p.sludgeDewatering.outletTsPercent,"number")}
        ${field("sludgeDewatering.polymerKgPerTds","Polymer [kg WS/t TS]",p.sludgeDewatering.polymerKgPerTds,"number")} ${field("sludgeDewatering.operatingHours","Betriebsstunden [h/a]",p.sludgeDewatering.operatingHours,"number")}
        ${field("sludgeDewatering.sludgeQuantity","Schlammmenge [t/a oder m³/a]",p.sludgeDewatering.sludgeQuantity)} ${field("sludgeDewatering.filtrateRouting","Filtrat-/Zentratführung",p.sludgeDewatering.filtrateRouting)}
        <div class="span-2 check-grid">${checkboxField("sludgeDewatering.polymerStation","Polymerstation",p.sludgeDewatering.polymerStation)}${checkboxField("sludgeDewatering.feedPump","Beschickungspumpe",p.sludgeDewatering.feedPump)}${checkboxField("sludgeDewatering.conveyor","Fördertechnik",p.sludgeDewatering.conveyor)}${checkboxField("sludgeDewatering.container","Schlammcontainer",p.sludgeDewatering.container)}</div>
        <label class="field-label span-2">Bemerkungen<textarea name="sludgeDewatering.notes">${esc(p.sludgeDewatering.notes)}</textarea></label>
      </div>
    </section>

    <section class="form-section technical-form-section"><div class="section-heading"><div><p class="eyebrow">Chemikalienlagerung und Dosierung</p><h2>Dosiertechnik</h2><p class="form-note">Mehrere Tank- und Dosieranlagen können separat erfasst und einem Einsatzzweck zugeordnet werden.</p></div><button type="button" class="button secondary" id="addDosingSystem">Dosieranlage hinzufügen</button></div><div id="dosingSystemsEditor" class="dosing-editor"></div></section>

    <section class="form-section"><h2>Zentrale Betriebsparameter</h2><p class="form-note">Diese Werte bilden die gemeinsame Datenbasis für Ampeln und später die automatische Übernahme in Rechner.</p><div class="form-grid">
      ${field("parameters.flow","Volumenstrom m³/d",p.parameters.flow,"number")}
      ${field("parameters.pIn","Pges Zulauf mg/l",p.parameters.pIn,"number")}
      ${field("parameters.pOut","Pges Ablauf mg/l",p.parameters.pOut,"number")}
      ${field("parameters.pTarget","Betriebliches P-Ziel mg/l",p.parameters.pTarget,"number")}
      ${field("parameters.nh4Out","NH₄-N Ablauf mg/l",p.parameters.nh4Out,"number")}
      ${field("parameters.basinVolume","Belebungsvolumen m³",p.parameters.basinVolume,"number")}
      ${field("parameters.mlss","TS Belebung kg/m³",p.parameters.mlss,"number")}
      ${field("parameters.svi","Schlammvolumenindex (ISV) ml/g",p.parameters.svi,"number")}
      ${field("parameters.sludgeAge","Schlammalter d",p.parameters.sludgeAge,"number")}
      ${field("parameters.sludgeFlow","Schlammstrom m³/h",p.parameters.sludgeFlow,"number")}
      ${field("parameters.sludgeTs","Trockensubstanzkonzentration Zulauf Entwässerung g TS/l",p.parameters.sludgeTs,"number")}
      ${field("parameters.cakeTs","Trockenrückstand entwässerter Schlamm (TRentw) %",p.parameters.cakeTs,"number")}
      ${field("parameters.retention","Feststoffabscheidegrad %",p.parameters.retention,"number")}
      ${field("parameters.polymer","Spezifischer Flockungsmittelverbrauch kg WS/Mg TS",p.parameters.polymer,"number")}
      ${field("parameters.disposalPrice","Entsorgungspreis €/t",p.parameters.disposalPrice,"number")}
      ${field("parameters.precipitantPrice","Fällmittelpreis €/t",p.parameters.precipitantPrice,"number")}
      ${field("parameters.operatingDays","Betriebstage pro Jahr",p.parameters.operatingDays,"number")}
    </div></section>

    <div class="sticky-form-actions"><button type="button" class="button secondary" id="cancelPlant">Abbrechen</button><button type="submit" class="button primary">Anlage speichern</button></div>
  </form>`;

  const plantForm=$("#plantForm");
  if(!plantForm){
    console.error("Anlagenformular konnte nicht initialisiert werden");
    alert("Das Anlagenformular konnte nicht geladen werden. Bitte die App vollständig neu starten.");
    return;
  }
  guardPlantForm(plantForm);
  if(!existing){
    const sections=[...plantForm.querySelectorAll(":scope > .form-section")];
    const grid=sections[0]?.querySelector(".form-grid");
    if(grid){
      const extra=document.createElement("details");
      extra.className="technical-disclosure plant-create-optional span-2";
      extra.innerHTML='<summary>Weitere Anlagendaten (optional)</summary><div class="form-grid"></div>';
      for(const field of [...grid.children]){
        if(!field.querySelector('[name="master.name"],[name="master.type"]'))extra.lastElementChild.append(field);
      }
      grid.append(extra);
      const name=plantForm.elements.namedItem("master.name");
      if(name)name.required=true;
    }
    for(const element of sections.slice(2)){
      const details=document.createElement("details");
      details.className="technical-disclosure plant-create-optional";
      const summary=document.createElement("summary");
      summary.textContent=(element.querySelector("h2")?.textContent||"Weitere Angaben")+" (optional)";
      element.before(details);details.append(summary,element);
    }
    const subtitle=plantForm.querySelector(".page-header .subtitle");
    if(subtitle)subtitle.textContent="Name und Standort erfassen. Weitere Angaben kannst du jederzeit ergänzen.";
  }
  enableDecimalInputs(appView);
  const numberInput=appView.querySelector('[name="master.internalNumber"]');
  if(numberInput)numberInput.readOnly=true;
  let dosingSystems=structuredClone(p.dosingSystems||[]).map(dosingDefaults);
  const dosingEditor=$("#dosingSystemsEditor");
  const syncDosingSystemsFromForm=()=>{
    dosingSystems=dosingSystems.map((current,i)=>{
      const out=dosingDefaults(current);
      for(const key of Object.keys(out)){
        if(key==="id")continue;
        const input=plantForm.elements.namedItem(`dosing.${i}.${key}`);
        if(!input){out[key]=current[key];continue;}
        out[key]=typeof out[key]==="boolean"?Boolean(input.checked):input.value;
      }
      return out;
    });
  };
  const renderDosingSystems=()=>{
    dosingEditor.innerHTML=dosingSystems.length?dosingSystems.map((d,i)=>`<article class="dosing-editor-card"><div class="contact-editor-head"><strong>${esc(d.name||`Dosieranlage ${i+1}`)}</strong><button type="button" data-remove-dosing="${i}">Entfernen</button></div>
      <div class="dosing-block"><h3>Zuordnung und Status</h3><div class="form-grid">${field(`dosing.${i}.name`,"Bezeichnung",d.name)}${selectField(`dosing.${i}.purpose`,"Verwendungszweck",d.purpose,[["polymer","Polymer"],["precipitant","Fällmittel"],["carbon","Kohlenstoffquelle"],["neutralization","Neutralisationsmittel"],["defoamer","Entschäumer"],["other","Sonstiges"]])}${selectField(`dosing.${i}.status`,"Betriebsstatus",d.status,[["active","In Betrieb"],["inactive","Außer Betrieb"],["reserve","Reserve"],["planned","Geplant"]])}${field(`dosing.${i}.location`,"Standort / Einbauort",d.location)}</div></div>
      <div class="dosing-block"><h3>Tankanlage</h3><div class="form-grid">${selectField(`dosing.${i}.tankType`,"Tankart",d.tankType,[["storage-tank","Lagertank"],["day-tank","Tagestank"],["ibc","IBC"],["double-wall","Doppelwandtank"],["other","Sonstiges"]])}${field(`dosing.${i}.tankVolume`,"Volumen [l]",d.tankVolume,"number")}${field(`dosing.${i}.tankManufacturer`,"Hersteller",d.tankManufacturer)}${field(`dosing.${i}.tankModel`,"Typ",d.tankModel)}${field(`dosing.${i}.tankYear`,"Baujahr",d.tankYear,"number")}${field(`dosing.${i}.tankMaterial`,"Material",d.tankMaterial)}<div class="span-2 check-grid">${checkboxField(`dosing.${i}.doubleWalled`,"Doppelwandig",d.doubleWalled)}${checkboxField(`dosing.${i}.bundPresent`,"Auffangwanne",d.bundPresent)}${checkboxField(`dosing.${i}.levelMonitoring`,"Füllstandsüberwachung",d.levelMonitoring)}${checkboxField(`dosing.${i}.leakageMonitoring`,"Leckageüberwachung",d.leakageMonitoring)}</div>${field(`dosing.${i}.lastInspection`,"Letzte Prüfung",d.lastInspection,"date")}${field(`dosing.${i}.nextInspection`,"Nächste Prüfung",d.nextInspection,"date")}</div></div>
      <div class="dosing-block"><h3>Dosierstation</h3><div class="form-grid">${field(`dosing.${i}.stationManufacturer`,"Hersteller",d.stationManufacturer)}${field(`dosing.${i}.stationModel`,"Typ",d.stationModel)}${field(`dosing.${i}.stationYear`,"Baujahr",d.stationYear,"number")}${selectField(`dosing.${i}.pumpType`,"Pumpenart",d.pumpType,[["diaphragm","Membrandosierpumpe"],["hose","Schlauchpumpe"],["progressive-cavity","Exzenterschneckenpumpe"],["piston","Kolbenpumpe"],["other","Sonstige"]])}${field(`dosing.${i}.pumpCount`,"Anzahl Dosierpumpen",d.pumpCount,"number")}${field(`dosing.${i}.capacityLh`,"Förderleistung [l/h]",d.capacityLh,"number")}${field(`dosing.${i}.maxPressureBar`,"Maximaldruck [bar]",d.maxPressureBar,"number")}${selectField(`dosing.${i}.controlMode`,"Betriebsweise",d.controlMode,[["constant","Konstant"],["flow-proportional","Durchflussproportional"],["measured-value","Messwertgeführt"],["manual","Manuell"]])}<div class="span-2 check-grid">${checkboxField(`dosing.${i}.standbyPump`,"Reservepumpe",d.standbyPump)}${checkboxField(`dosing.${i}.automaticChangeover`,"Automatische Umschaltung",d.automaticChangeover)}${checkboxField(`dosing.${i}.calibrationDevice`,"Kalibriereinrichtung",d.calibrationDevice)}${checkboxField(`dosing.${i}.flushConnection`,"Spülanschluss",d.flushConnection)}${checkboxField(`dosing.${i}.pressureHoldingValve`,"Druckhalteventil",d.pressureHoldingValve)}${checkboxField(`dosing.${i}.overflowValve`,"Überströmventil",d.overflowValve)}${checkboxField(`dosing.${i}.pulsationDamper`,"Pulsationsdämpfer",d.pulsationDamper)}</div></div></div>
      <div class="dosing-block"><h3>Medium und MSR-Technik</h3><div class="form-grid">${field(`dosing.${i}.productName`,"Produktname",d.productName)}${field(`dosing.${i}.activeIngredient`,"Wirkstoff",d.activeIngredient)}${field(`dosing.${i}.concentrationPercent`,"Konzentration [%]",d.concentrationPercent,"number")}${field(`dosing.${i}.densityKgL`,"Dichte [kg/l]",d.densityKgL,"number")}${field(`dosing.${i}.consumption`,"Verbrauch pro Tag / Woche / Monat",d.consumption)}${field(`dosing.${i}.controlledValue`,"Zugehöriger Messwert",d.controlledValue)}<div class="span-2 check-grid">${checkboxField(`dosing.${i}.hazardous`,"Gefahrstoff",d.hazardous)}${checkboxField(`dosing.${i}.safetyDataSheetAvailable`,"Sicherheitsdatenblatt vorhanden",d.safetyDataSheetAvailable)}${checkboxField(`dosing.${i}.flowMeter`,"Durchflussmesser",d.flowMeter)}${checkboxField(`dosing.${i}.levelSensor`,"Füllstandssonde",d.levelSensor)}${checkboxField(`dosing.${i}.dryRunProtection`,"Trockenlaufschutz",d.dryRunProtection)}${checkboxField(`dosing.${i}.pressureMonitoring`,"Drucküberwachung",d.pressureMonitoring)}${checkboxField(`dosing.${i}.leakageSensor`,"Leckagesensor",d.leakageSensor)}${checkboxField(`dosing.${i}.plcConnected`,"SPS-Anbindung",d.plcConnected)}${checkboxField(`dosing.${i}.remoteAlarm`,"Fern-/Störmeldung",d.remoteAlarm)}</div><label class="field-label span-2">Bemerkungen<textarea name="dosing.${i}.notes">${esc(d.notes)}</textarea></label></div></div></article>`).join(''):`<div class="empty-panel compact"><p>Noch keine Dosieranlage angelegt.</p></div>`;
    $$('[data-remove-dosing]').forEach(b=>b.onclick=()=>{syncDosingSystemsFromForm();dosingSystems.splice(Number(b.dataset.removeDosing),1);renderDosingSystems();enableDecimalInputs(dosingEditor)});
    enableDecimalInputs(dosingEditor);
  };
  renderDosingSystems();
  $("#addDosingSystem").onclick=()=>{syncDosingSystemsFromForm();dosingSystems.push(dosingDefaults({name:`Dosieranlage ${dosingSystems.length+1}`}));renderDosingSystems()};
  const dewateringEnabled=plantForm.elements.namedItem("sludgeDewatering.enabled"),dewateringFields=$("#dewateringFields");
  const syncDewateringVisibility=()=>{dewateringFields.classList.toggle("disabled-section",!dewateringEnabled.checked);dewateringFields.querySelectorAll("input,select,textarea").forEach(el=>el.disabled=!dewateringEnabled.checked)};
  dewateringEnabled.onchange=syncDewateringVisibility;syncDewateringVisibility();
  let contacts=structuredClone(p.contacts||[]);
  const editor=$("#contactsEditor");
  const syncContactsFromForm=()=>{
    contacts=contacts.map((current,i)=>({
      ...current,
      name:plantForm.elements.namedItem(`contact.${i}.name`)?.value||"",
      role:plantForm.elements.namedItem(`contact.${i}.role`)?.value||"",
      department:plantForm.elements.namedItem(`contact.${i}.department`)?.value||"",
      email:plantForm.elements.namedItem(`contact.${i}.email`)?.value||"",
      preferred:plantForm.elements.namedItem(`contact.${i}.preferred`)?.value||"email",
      notes:plantForm.elements.namedItem(`contact.${i}.notes`)?.value||"",
      phone:[plantForm.elements.namedItem(`contact.${i}.phoneParts.code`)?.value||"",plantForm.elements.namedItem(`contact.${i}.phoneParts.number`)?.value||""].filter(Boolean).join(" ").trim(),
      mobile:[plantForm.elements.namedItem(`contact.${i}.mobileParts.code`)?.value||"",plantForm.elements.namedItem(`contact.${i}.mobileParts.number`)?.value||""].filter(Boolean).join(" ").trim()
    }));
  };
  const renderContacts=()=>{
    editor.innerHTML=contacts.length?contacts.map((c,i)=>`<article class="contact-editor-card">
      <div class="contact-editor-head"><strong>Ansprechpartner ${i+1}</strong><button type="button" data-remove-contact="${i}">Entfernen</button></div>
      <div class="form-grid">
        ${field(`contact.${i}.name`,"Name",c.name||"")}
        ${field(`contact.${i}.role`,"Funktion",c.role||"")}
        ${field(`contact.${i}.department`,"Bereich",c.department||"")}
        ${phoneField(`contact.${i}.phoneParts`,"Telefon",c.phone||"")}
        ${phoneField(`contact.${i}.mobileParts`,"Mobil",c.mobile||"")}
        ${field(`contact.${i}.email`,"E-Mail",c.email||"","email")}
        ${selectField(`contact.${i}.preferred`,"Bevorzugter Kontakt",c.preferred||"email",[["email","E-Mail"],["phone","Telefon"],["mobile","Mobil"]])}
        ${field(`contact.${i}.notes`,"Bemerkung",c.notes||"")}
      </div></article>`).join(""):`<p class="empty-inline">Noch kein Ansprechpartner hinterlegt.</p>`;
    $$("[data-remove-contact]").forEach(b=>b.onclick=()=>{syncContactsFromForm();contacts.splice(Number(b.dataset.removeContact),1);renderContacts()});
  };
  renderContacts();
  $("#addContact").onclick=()=>{syncContactsFromForm();contacts.push({name:"",role:"",department:"",phone:"",mobile:"",email:"",preferred:"email",notes:""});renderContacts()};

  const locationStatus=$("#locationCaptureStatus");
  const locationPreview=$("#locationPreview");
  const locationButton=$("#capturePlantLocation");
  const formInput=name=>plantForm.elements.namedItem(name);
  const setInput=(name,value)=>{const input=formInput(name);if(input&&input.value!==String(value??"")){input.value=value??"";if(plantFormGuard?.form===plantForm)plantFormGuard.dirty=true}};
  const getInput=name=>String(formInput(name)?.value||"").trim();
  const parseCoordinate=value=>{
    const raw=String(value??"").trim().replace(",", ".");
    if(raw==="")return null;
    const n=Number(raw);
    return Number.isFinite(n)?n:null;
  };
  const setLocationStatus=(message,kind="info")=>{
    locationStatus.className=`location-status ${kind}`;
    locationStatus.textContent=message;
  };
  const formatCapturedAt=iso=>iso?new Intl.DateTimeFormat("de-DE",{dateStyle:"short",timeStyle:"short"}).format(new Date(iso)):"";
  const renderLocationPreview=()=>{
    const lat=parseCoordinate(getInput("address.latitude"));
    const lon=parseCoordinate(getInput("address.longitude"));
    if(lat===null||lon===null){locationPreview.hidden=true;locationPreview.innerHTML="";return;}
    const query=encodeURIComponent(`${lat},${lon}`);
    locationPreview.hidden=false;
    locationPreview.innerHTML=`<div class="location-preview-head"><div><strong>Standort prüfen</strong><span>${lat.toFixed(6)}, ${lon.toFixed(6)}</span></div><a class="button secondary" href="https://www.google.com/maps/search/?api=1&query=${query}" target="_blank" rel="noopener">In Karte öffnen</a></div><iframe class="location-preview-map" title="Erfasster Anlagenstandort" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${query}&output=embed"></iframe><p class="location-attribution">Die automatisch ermittelte Adresse ist ein Vorschlag und sollte vor dem Speichern geprüft werden.</p>`;
  };
  const operatorLookupStatus=$("operatorLookupStatus");
  const setOperatorLookupStatus=(message,kind="info")=>{
    if(!operatorLookupStatus) return;
    operatorLookupStatus.className=`location-status operator-lookup-status ${kind}`;
    operatorLookupStatus.textContent=message;
  };
  const getFormCoordinates=()=>{
    const lat=parseCoordinate(formInput("address.latitude")?.value||"");
    const lon=parseCoordinate(formInput("address.longitude")?.value||"");
    return {latitude:lat,longitude:lon};
  };
  const formatCoordinateKey=(latitude,longitude)=>{
    const lat=parseCoordinate(latitude);
    const lon=parseCoordinate(longitude);
    if(lat===null||lon===null)return "";
    return `${lat.toFixed(6)},${lon.toFixed(6)}`;
  };
  const loadReverseGeocodeCache=()=>{
    try{
      const data=JSON.parse(localStorage.getItem(STORAGE_REVERSE_GEOCODE_CACHE)||"{}");
      return data&&typeof data==="object"?data:{};
    }catch{return {}}
  };
  const saveReverseGeocodeCache=cache=>{
    try{localStorage.setItem(STORAGE_REVERSE_GEOCODE_CACHE,JSON.stringify(cache));}catch{}
  };
  let geocodeResolveTimer=null;
  let lastResolvedCoordinate="";
  const selectLookupMatch=matches=>{
    if(!Array.isArray(matches)||matches.length<=1)return matches?.[0]||null;
    const options=matches.map((match,index)=>`${index+1}: ${match.operator||"Unbekannt"}${match.municipality?` (${match.municipality})`:""}`).join("\n");
    const raw=prompt(`Mehrere mögliche Betreiber gefunden\n\n${options}\n\nBitte Nummer eingeben:`);
    const index=Number(raw)-1;
    return Number.isInteger(index)&&index>=0&&index<matches.length?matches[index]:matches[0];
  };
  const populateOperatorFieldsIfBlank=operator=>{
    if(!operator) return;
    if(!getInput("operator.name")&&operator.operator)setInput("operator.name",operator.operator);
    if(!getInput("operator.association")&&operator.association)setInput("operator.association",operator.association);
    if(!getInput("operator.owner")&&operator.owner)setInput("operator.owner",operator.owner);
    if(!getInput("operator.operatingCompany")&&operator.operatingCompany)setInput("operator.operatingCompany",operator.operatingCompany);
    if(!getInput("operator.municipality")&&operator.municipality)setInput("operator.municipality",operator.municipality);
    if(!getInput("operator.district")&&operator.district)setInput("operator.district",operator.district);
    if(!getInput("operator.state")&&operator.state)setInput("operator.state",operator.state);
    if(!getInput("operator.municipalityKey")&&operator.municipalityKey)setInput("operator.municipalityKey",operator.municipalityKey);
    if(!getInput("operator.email")&&operator.email)setInput("operator.email",operator.email);
    if(!getInput("operator.website")&&operator.website)setInput("operator.website",operator.website);
    if(!getInput("operator.lookupSource")&&operator.lookupSource)setInput("operator.lookupSource",operator.lookupSource);
    if(!getInput("operator.lookupDate")&&operator.lookupDate)setInput("operator.lookupDate",operator.lookupDate);
    if(!getInput("operator.lookupStatus")&&operator.lookupStatus)setInput("operator.lookupStatus",operator.lookupStatus);
    if(operator.phone&&!getInput("operator.phoneParts.number")){
      const parts=phoneParts(operator.phone);
      setInput("operator.phoneParts.code",parts.code);
      setInput("operator.phoneParts.number",parts.number);
    }
  };
  const performOperatorLookup=async({force=false}={})=>{
    const {latitude,longitude}=getFormCoordinates();
    const coordinates=formatCoordinateKey(latitude,longitude);
    if(!coordinates){
      setOperatorLookupStatus("Koordinaten fehlen. Betreiber/Verband kann nicht automatisch gesucht werden.","warning");
      return null;
    }
    if(!navigator.onLine){
      setOperatorLookupStatus("Keine Internetverbindung. Betreiber-Suche kann später ausgeführt werden.","warning");
      return null;
    }
    const currentLookup=p.operatorLookup||{};
    if(!force && currentLookup.coordinates===coordinates && currentLookup.status!=="idle" && currentLookup.status!=="error"){
      if(currentLookup.status==="found"){
        setOperatorLookupStatus(`Betreiber zuletzt gefunden: ${currentLookup.operator?.name||"Unbekannt"}`,"success");
      } else if(currentLookup.status==="not-found"){
        setOperatorLookupStatus("Kein Betreiber automatisch gefunden.","warning");
      } else {
        setOperatorLookupStatus(`Betreiber-Suche zuletzt ausgeführt: ${currentLookup.status}`,"info");
      }
      return currentLookup;
    }
    setOperatorLookupStatus("Betreiber/Verband wird automatisch gesucht …","loading");
    p.operatorLookup={status:"loading",provider:"osm-nominatim",checkedAt:"",coordinates,found:false,error:"",operator:currentLookup.operator||{}};
    try{
      const lookup=await operatorLookupService.lookupByCoordinates(latitude,longitude);
      p.operatorLookup={
        status:lookup.lookupStatus==="AUTO"?"found":"not-found",
        provider:lookup.lookupSource||"osm-nominatim",
        checkedAt:lookup.lookupDate||new Date().toISOString(),
        coordinates,
        found:lookup.lookupStatus==="AUTO",
        error:"",
        operator:{
          name:lookup.operator||"",
          phone:lookup.phone||"",
          email:lookup.email||"",
          website:lookup.website||""
        }
      };
      if(lookup.lookupStatus==="AUTO"){
        const selected=selectLookupMatch(lookup.matches)||lookup;
        populateOperatorFieldsIfBlank(selected);
        setInput("operator.lookupStatus","AUTO");
        setOperatorLookupStatus(`Betreiber gefunden: ${selected.operator}${selected.municipality?`, ${selected.municipality}`:""}`,"success");
      } else {
        setInput("operator.lookupStatus","NOT_FOUND");
        setOperatorLookupStatus("Kein Betreiber automatisch gefunden. Bitte manuell ergänzen.","warning");
      }
      return lookup;
    }catch(error){
      p.operatorLookup={status:"error",provider:"osm-nominatim",checkedAt:new Date().toISOString(),coordinates,found:false,error:String(error?.message||error),operator:currentLookup.operator||{}};
      setInput("operator.lookupStatus","NOT_FOUND");
      setOperatorLookupStatus("Betreiber-Suche fehlgeschlagen. Bitte prüfen Sie die Verbindung.","error");
      console.warn("Operator lookup failed",error);
      return p.operatorLookup;
    }
  };
  const reverseGeocode=async(latitude,longitude)=>{
    const endpoint=`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=de&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`;
    const response=await fetch(endpoint,{headers:{Accept:"application/json"}});
    if(!response.ok)throw new Error(`Adressdienst antwortet mit Status ${response.status}`);
    return response.json();
  };
  const applyReverseAddress=data=>{
    const a=data?.address||{};
    const road=a.road||a.pedestrian||a.residential||a.path||a.cycleway||"";
    const street=[road,a.house_number].filter(Boolean).join(" ");
    const city=a.city||a.town||a.village||a.municipality||a.hamlet||"";
    if(street)setInput("address.street",street);
    if(a.postcode)setInput("address.postalCode",a.postcode);
    if(city)setInput("address.city",city);
    if(a.state)setInput("address.state",a.state);
    if(a.country)setInput("address.country",a.country);
    const nameInput=formInput("master.name");
    if(nameInput&&!nameInput.value.trim()&&city)nameInput.value=`Kläranlage ${city}`;
  };
  const hydrateAddressFromCoordinates=async({forceNetwork=false,silent=false}={})=>{
    const {latitude,longitude}=getFormCoordinates();
    const coordinates=formatCoordinateKey(latitude,longitude);
    if(!coordinates)return false;
    const cache=loadReverseGeocodeCache();
    const cached=cache[coordinates];
    if(cached?.data){
      applyReverseAddress(cached.data);
      if(cached.cachedAt){
        p.address.geocodedAt=cached.cachedAt;
      }
      if(!silent)setLocationStatus("Adresse aus lokalem Zwischenspeicher übernommen.","info");
    }
    if(!forceNetwork && cached?.data){
      lastResolvedCoordinate=coordinates;
      return true;
    }
    if(!navigator.onLine){
      if(!cached?.data&&!silent)setLocationStatus("Keine Internetverbindung. Adresse kann später ergänzt werden.","warning");
      return Boolean(cached?.data);
    }
    const data=await reverseGeocode(latitude,longitude);
    applyReverseAddress(data);
    const cachedAt=new Date().toISOString();
    p.address.geocodedAt=cachedAt;
    cache[coordinates]={cachedAt,data};
    const keys=Object.keys(cache);
    if(keys.length>160){
      keys.sort((a,b)=>String(cache[a]?.cachedAt||"").localeCompare(String(cache[b]?.cachedAt||"")));
      keys.slice(0,keys.length-120).forEach(key=>delete cache[key]);
    }
    saveReverseGeocodeCache(cache);
    lastResolvedCoordinate=coordinates;
    if(!silent)setLocationStatus("Standort und Adresse wurden übernommen. Bitte die Angaben vor dem Speichern prüfen.","success");
    return true;
  };
  locationButton.onclick=()=>{
    if(!window.isSecureContext){setLocationStatus("Die Standortermittlung ist nur über HTTPS oder localhost verfügbar. Bitte die bereitgestellte Web-App öffnen, nicht die HTML-Datei direkt.","error");return;}
    if(!navigator.geolocation){setLocationStatus("Dieses Gerät oder dieser Browser unterstützt keine Standortermittlung.","error");return;}
    locationButton.disabled=true;
    locationButton.textContent="Standort wird ermittelt …";
    setLocationStatus("GPS-Signal wird gesucht. Dies kann im Gebäude etwas länger dauern.","loading");
    navigator.geolocation.getCurrentPosition(async position=>{
      const {latitude,longitude,accuracy}=position.coords;
      const capturedAt=new Date(position.timestamp||Date.now()).toISOString();
      setInput("address.latitude",latitude.toFixed(6));
      setInput("address.longitude",longitude.toFixed(6));
      setInput("address.accuracy",`± ${Math.round(accuracy)} m`);
      setInput("address.capturedAt",formatCapturedAt(capturedAt));
      p.address.capturedAt=capturedAt;
      p.address.accuracy=String(Math.round(accuracy));
      renderLocationPreview();
      if(!navigator.onLine){setLocationStatus(`Koordinaten gespeichert (Genauigkeit ± ${Math.round(accuracy)} m). Keine Internetverbindung – die Adresse kann später manuell ergänzt werden.`,"warning");locationButton.disabled=false;locationButton.textContent="Standort erneut erfassen";return;}
      setLocationStatus(`Koordinaten erfasst (Genauigkeit ± ${Math.round(accuracy)} m). Adresse wird ermittelt …`,"loading");
      try{
        await hydrateAddressFromCoordinates({forceNetwork:true});
        await performOperatorLookup({force:true});
      }catch(error){
        console.warn("Rückwärts-Geokodierung fehlgeschlagen",error);
        setLocationStatus("Die Koordinaten wurden gespeichert, aber die Adresse konnte nicht automatisch ermittelt werden. Sie kann manuell ergänzt werden.","warning");
      }finally{
        locationButton.disabled=false;
        locationButton.textContent="Standort erneut erfassen";
      }
    },error=>{
      const messages={1:"Standortfreigabe wurde verweigert. Bitte die Berechtigung im Browser aktivieren oder die Daten manuell eintragen.",2:"Der Standort konnte nicht bestimmt werden. Bitte nach draußen gehen oder GPS aktivieren.",3:"Die Standortermittlung hat zu lange gedauert. Bitte erneut versuchen."};
      setLocationStatus(messages[error.code]||"Der Standort konnte nicht ermittelt werden.","error");
      locationButton.disabled=false;
      locationButton.textContent="Standort erneut erfassen";
    },{enableHighAccuracy:true,timeout:20000,maximumAge:0});
  };
  ["address.latitude","address.longitude"].forEach(name=>{
    const input=formInput(name);
    if(!input)return;
    input.addEventListener("input",()=>{
      renderLocationPreview();
      if(geocodeResolveTimer)clearTimeout(geocodeResolveTimer);
      geocodeResolveTimer=setTimeout(()=>{
        hydrateAddressFromCoordinates({silent:true})
          .then(resolved=>{if(resolved)return performOperatorLookup();})
          .catch(error=>console.warn("Automatische Adressauflösung fehlgeschlagen",error));
      },700);
    });
    input.addEventListener("blur",()=>{
      const coordinates=formatCoordinateKey(getInput("address.latitude"),getInput("address.longitude"));
      if(!coordinates||coordinates===lastResolvedCoordinate)return;
      hydrateAddressFromCoordinates({silent:false})
        .then(resolved=>{if(resolved)return performOperatorLookup();})
        .catch(error=>console.warn("Adressauflösung beim Verlassen des Feldes fehlgeschlagen",error));
    });
  });
  [
    "operator.name","operator.legalForm","operator.customerNumber","operator.association","operator.owner","operator.operatingCompany",
    "operator.street","operator.postalCode","operator.city","operator.municipality","operator.district","operator.state","operator.municipalityKey",
    "operator.email","operator.website"
  ].forEach(name=>formInput(name)?.addEventListener("input",()=>setInput("operator.lookupStatus","MANUAL")));
  formInput("operator.phoneParts.number")?.addEventListener("input",()=>setInput("operator.lookupStatus","MANUAL"));
  renderLocationPreview();
  const initialCoordinates=getFormCoordinates();
  if(!section&&initialCoordinates.latitude!==null && initialCoordinates.longitude!==null){
    hydrateAddressFromCoordinates({silent:true})
      .then(()=>performOperatorLookup())
      .catch(error=>console.warn("Automatische Adress-/Betreibersuche beim Laden der Anlage fehlgeschlagen",error));
  }
  if(existing&&section){
    const sectionNames=["master","address","access","operator","contacts","sludgeDewatering","dosingSystems","parameters"];
    plantForm.querySelectorAll(":scope > .form-section").forEach((element,index)=>{
      if(sectionNames[index]===section)return;
      element.hidden=true;
      element.querySelectorAll("input, select, textarea, button").forEach(control=>{control.disabled=true});
    });
    const heading=plantForm.querySelector("h1");
    const selected=plantForm.querySelector(":scope > .form-section:not([hidden]) h2");
    if(selected)heading.textContent=`${selected.textContent} bearbeiten`;
  }
  $("#cancelPlant").onclick=()=>existing?showPlantDashboard():showApplication("plants");
  plantForm.addEventListener("invalid",event=>{
    event.preventDefault();
    for(let node=event.target.parentElement;node&&node!==plantForm;node=node.parentElement){if(node.tagName==="DETAILS")node.open=true;}
    const label=event.target.closest("label")?.childNodes?.[0]?.textContent?.trim()||"Eingabefeld";
    alert(`Bitte das Feld „${label}“ prüfen. Dezimalwerte können mit Punkt oder Komma eingegeben werden.`);
    event.target.focus();
  },true);
  plantForm.onsubmit=async e=>{
    e.preventDefault();
    syncDosingSystemsFromForm();
    const fd=new FormData(e.currentTarget);
    const result=existing?structuredClone(existing):p;
    if(!existing&&!String(fd.get("master.name")||"").trim()){alert("Bitte einen Anlagennamen eingeben.");plantForm.elements.namedItem("master.name")?.focus();return;}
    result.access=result.access||{};
    for(const [key,value] of fd.entries()){
      if(key.startsWith("contact.")||key.startsWith("dosing.")||key.startsWith("sludgeDewatering.")||key.startsWith("tank."))continue;
      if(key==="master.processStages")continue;
      if(key.startsWith("operator.phoneParts."))continue;
      const [section,prop]=key.split(".");
      result[section][prop]=value;
    }
    result.master.processStages=fd.getAll("master.processStages");
    result.master.process=result.master.processOther||processLabel(result.master.mainProcess);
    const latitudeRaw=String(formInput("address.latitude")?.value||"").trim().replace(",",".");
    const longitudeRaw=String(formInput("address.longitude")?.value||"").trim().replace(",",".");
    const latitude=latitudeRaw===""?null:Number(latitudeRaw);
    const longitude=longitudeRaw===""?null:Number(longitudeRaw);
    if(latitude!==null&&(!Number.isFinite(latitude)||latitude<-90||latitude>90))return alert("Der Breitengrad muss zwischen -90 und +90 liegen.");
    if(longitude!==null&&(!Number.isFinite(longitude)||longitude<-180||longitude>180))return alert("Der Längengrad muss zwischen -180 und +180 liegen.");
    result.address.latitude=latitudeRaw;
    result.address.longitude=longitudeRaw;
    result.address.gps=latitudeRaw&&longitudeRaw?`${latitudeRaw}, ${longitudeRaw}`:result.address.gps||"";
    result.address.accuracy=p.address.accuracy||String(result.address.accuracy||"").replace(/[^0-9.,]/g,"");
    result.address.capturedAt=p.address.capturedAt||result.address.capturedAt||"";
    result.address.geocodedAt=p.address.geocodedAt||result.address.geocodedAt||"";
    result.operatorLookup=result.operatorLookup||p.operatorLookup||{};
    const previousCoordinates=formatCoordinateKey(
      Number((existing?.address?.latitude||"").trim().replace(",",".")),
      Number((existing?.address?.longitude||"").trim().replace(",","."))
    );
    const currentCoordinates=formatCoordinateKey(latitude,longitude);
    const shouldLookup=(!section||section==="address")&&Boolean(currentCoordinates)&&currentCoordinates!==previousCoordinates;
    if(shouldLookup&&!r44RuntimeTest){
      result.operatorLookup={...result.operatorLookup,coordinates:currentCoordinates,status:"pending",provider:"osm-nominatim",checkedAt:"",found:false,error:""};
      performOperatorLookup().then(async lookup=>{
        if(!plants.includes(result))return;
        if(lookup?.lookupStatus==="AUTO"){
          result.operator={
            ...result.operator,
            name:lookup.operator||result.operator.name,
            association:lookup.association||result.operator.association,
            owner:lookup.owner||result.operator.owner,
            operatingCompany:lookup.operatingCompany||result.operator.operatingCompany,
            municipality:lookup.municipality||result.operator.municipality,
            district:lookup.district||result.operator.district,
            state:lookup.state||result.operator.state,
            municipalityKey:lookup.municipalityKey||result.operator.municipalityKey,
            website:lookup.website||result.operator.website,
            phone:lookup.phone||result.operator.phone,
            email:lookup.email||result.operator.email,
            lookupSource:lookup.lookupSource||"osm-nominatim",
            lookupDate:lookup.lookupDate||new Date().toISOString(),
            lookupStatus:"AUTO"
          };
          result.operatorLookup={...result.operatorLookup,status:"found",checkedAt:result.operator.lookupDate,found:true,error:""};
        }else{
          result.operator.lookupStatus="NOT_FOUND";
          result.operatorLookup={...result.operatorLookup,status:"not-found",checkedAt:new Date().toISOString(),found:false,error:""};
        }
        result.updatedAt=new Date().toISOString();
        await persistPlants();
      }).catch(error=>{
        result.operator.lookupStatus="NOT_FOUND";
        result.operatorLookup={...result.operatorLookup,status:"error",checkedAt:new Date().toISOString(),found:false,error:String(error?.message||error)};
        console.warn("Operator-Lookup beim Speichern fehlgeschlagen",error);
      });
    }
    const dewatering=dewateringDefaults(result.sludgeDewatering||p.sludgeDewatering||{});
    dewatering.enabled=fd.has("sludgeDewatering.enabled");
    for(const key of Object.keys(dewatering)){
      if(key==="enabled")continue;
      const fieldName=`sludgeDewatering.${key}`;
      const input=plantForm.elements.namedItem(fieldName);
      if(!input||input.disabled)continue;
      if(typeof dewatering[key]==="boolean")dewatering[key]=fd.has(fieldName);
      else if(fd.has(fieldName))dewatering[key]=fd.get(fieldName)||"";
    }
    result.sludgeDewatering=dewatering;
    result.dosingSystems=structuredClone(dosingSystems).map(dosingDefaults);
    result.tankSystems=Array.isArray(result.tankSystems)?result.tankSystems.map(tankDefaults):[];
    result.operator.phone=combinePhone(fd,"operator.phoneParts");
    result.operator.lookupStatus=String(fd.get("operator.lookupStatus")||result.operator.lookupStatus||"IDLE");
    result.operator.lookupSource=String(fd.get("operator.lookupSource")||result.operator.lookupSource||"");
    result.operator.lookupDate=String(fd.get("operator.lookupDate")||result.operator.lookupDate||"");
    result.contacts=contacts.map((c,i)=>{
      const obj={...c};
      for(const prop of ["name","role","department","email","preferred","notes"]){
        obj[prop]=fd.get(`contact.${i}.${prop}`)||"";
      }
      obj.phone=combinePhone(fd,`contact.${i}.phoneParts`);
      obj.mobile=combinePhone(fd,`contact.${i}.mobileParts`);
      return obj;
    });
    if(existing&&section){
      for(const key of ["master","address","access","operator","contacts","sludgeDewatering","dosingSystems","tankSystems","parameters","operatorLookup"]){
        if(key!==section&&!(section==="address"&&key==="operatorLookup"))result[key]=structuredClone(existing[key]);
      }
    }
    result.updatedAt=new Date().toISOString();
    const previousPlants=plants,previousActive=activePlantId;
    plants=existing?plants.map(x=>x.id===result.id?result:x):[...plants,result];
    activePlantId=result.id;
    if(await persistPlants()){plantFormGuard.dirty=false;showPlantDashboard(existing?undefined:"overview");}
    else{plants=previousPlants;activePlantId=previousActive;}
  };
}
function getEvaluation(limit,value){
  const n=Number(String(value).replace(",","."));if(!Number.isFinite(n)||value==="")return {level:"gray",label:"Keine Bewertung",reason:"Messwert fehlt"};
  if(limit.direction==="max"){
    if(n<=Number(limit.target))return {level:"green",label:"Im Zielbereich",reason:`≤ ${fmt(limit.target)} ${limit.unit}`};
    if(n<=Number(limit.warning))return {level:"yellow",label:"Beobachten",reason:`über Ziel, bis ${fmt(limit.warning)} ${limit.unit}`};
    if(limit.legal!==null&&limit.legal!==""&&n>Number(limit.legal))return {level:"red",label:"Grenzwert überschritten",reason:`> ${fmt(limit.legal)} ${limit.unit}`};
    return {level:"red",label:"Handlungsbedarf",reason:`> ${fmt(limit.warning)} ${limit.unit}`};
  }
  if(limit.direction==="min"){
    if(n>=Number(limit.target))return {level:"green",label:"Im Zielbereich",reason:`≥ ${fmt(limit.target)} ${limit.unit}`};
    if(n>=Number(limit.warning))return {level:"yellow",label:"Beobachten",reason:`unter Ziel, mindestens ${fmt(limit.warning)} ${limit.unit}`};
    return {level:"red",label:"Handlungsbedarf",reason:`< ${fmt(limit.warning)} ${limit.unit}`};
  }
  if(n>=Number(limit.greenMin)&&n<=Number(limit.greenMax))return {level:"green",label:"Im Zielbereich",reason:`${fmt(limit.greenMin)}–${fmt(limit.greenMax)} ${limit.unit}`};
  if(n>=Number(limit.warningMin)&&n<=Number(limit.warningMax))return {level:"yellow",label:"Beobachten",reason:`außer Ziel, innerhalb Warnbereich`};
  return {level:"red",label:"Handlungsbedarf",reason:`außer ${fmt(limit.warningMin)}–${fmt(limit.warningMax)} ${limit.unit}`};
}
function evaluations(plant){
  return (plant.limits||defaultLimits).map(limit=>({...limit,value:plant.parameters[limit.key],evaluation:getEvaluation(limit,plant.parameters[limit.key])}));
}
function renderTrafficSummary(plant){
  const evals=evaluations(plant);
  const tally={green:0,yellow:0,red:0,gray:0};evals.forEach(e=>tally[e.evaluation.level]++);
  return `<div class="traffic-summary">
    <div class="traffic-total"><span class="traffic-light green"></span><strong>${tally.green}</strong><small>im Ziel</small></div>
    <div class="traffic-total"><span class="traffic-light yellow"></span><strong>${tally.yellow}</strong><small>beobachten</small></div>
    <div class="traffic-total"><span class="traffic-light red"></span><strong>${tally.red}</strong><small>prüfen</small></div>
    <div class="traffic-total"><span class="traffic-light gray"></span><strong>${tally.gray}</strong><small>ohne Wert</small></div>
  </div>`;
}

function visitStatusLabel(status){
  return status==="done"?"Erledigt":status==="cancelled"?"Abgesagt":"Geplant";
}
function visitStatusClass(status){
  return status==="done"?"green":status==="cancelled"?"gray":"blue";
}
const APPOINTMENT_TYPES={
  visit:{label:"Vor-Ort-Besuch",shortLabel:"Besuch",icon:"●"},
  call:{label:"Anruf",shortLabel:"Anruf",icon:"☎"},
  scheduling:{label:"Terminvereinbarung",shortLabel:"Vereinbarung",icon:"◷"},
  email:{label:"E-Mail",shortLabel:"E-Mail",icon:"✉"},
  followup:{label:"Nachfassen",shortLabel:"Nachfassen",icon:"↻"},
  other:{label:"Sonstiger Termin",shortLabel:"Termin",icon:"•"}
};
function appointmentTypeMeta(type){
  return APPOINTMENT_TYPES[type]||APPOINTMENT_TYPES.visit;
}
let appointmentCalendarWeekStart=null;
let appointmentCalendarView="day";
let appointmentCalendarSelectedDay="";
function startOfCalendarWeek(date){
  const d=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  const day=d.getDay();
  d.setDate(d.getDate()+(day===0?-6:1-day));
  return d;
}
function addCalendarDays(date,days){
  const d=new Date(date);
  d.setDate(d.getDate()+days);
  return d;
}
function calendarDateKey(date){
  return `${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;
}
function isoCalendarWeek(date){
  const d=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()));
  const dayNum=d.getUTCDay()||7;
  d.setUTCDate(d.getUTCDate()+4-dayNum);
  const yearStart=new Date(Date.UTC(d.getUTCFullYear(),0,1));
  return Math.ceil((((d-yearStart)/86400000)+1)/7);
}
function calendarWeekRangeLabel(weekStart){
  const end=addCalendarDays(weekStart,6);
  const week=isoCalendarWeek(weekStart);
  const short=d=>`${pad2(d.getDate())}.${pad2(d.getMonth()+1)}.`;
  return `KW ${week} · ${short(weekStart)}–${short(end)}`;
}
function appointmentsForWeek(weekStart){
  const start=weekStart.getTime();
  const end=addCalendarDays(weekStart,7).getTime();
  return scopedPlants().flatMap(plant=>(plant.visits||[]).map(visit=>({plant,visit,start:isoLocalToDate(visit.start),end:isoLocalToDate(visit.end)})))
    .filter(item=>item.start&&item.start.getTime()<end&&(item.start.getTime()>=start||(item.end&&item.end.getTime()>start)))
    .sort((a,b)=>a.start-b.start);
}
function appointmentContactRecord(plant,visit){
  const contacts=plant.contacts||[];
  if(!contacts.length)return null;
  const name=String(visit.contact||"").trim();
  if(name){
    const match=contacts.find(c=>String(c.name||"").trim()===name);
    if(match)return match;
  }
  return contacts[0]||null;
}
function appointmentPhone(plant,visit){
  const contact=appointmentContactRecord(plant,visit);
  return contact?.mobile||contact?.phone||plant.operator?.phone||"";
}
function appointmentEmail(plant,visit){
  const contact=appointmentContactRecord(plant,visit);
  return contact?.email||plant.operator?.email||"";
}
const TASK_TYPES={
  general:{label:"Aufgabe",icon:"✓"},
  call:{label:"Anruf",icon:"☎"},
  scheduling:{label:"Termin vereinbaren",icon:"◷"},
  email:{label:"E-Mail",icon:"✉"},
  followup:{label:"Nachfassen",icon:"↻"},
  review:{label:"Kontrolle",icon:"◎"},
  technical:{label:"Technische Maßnahme",icon:"⚙"},
  commercial:{label:"Angebot / Bestellung",icon:"€"},
  "spare-part":{label:"Ersatzteil",icon:"▣"}
};
function taskTypeMeta(type){
  return TASK_TYPES[type]||TASK_TYPES.general;
}
function taskContactRecord(plant,action){
  const contacts=plant.contacts||[];
  if(!contacts.length)return null;
  const name=String(action.contactName||"").trim();
  if(name){
    const match=contacts.find(c=>String(c.name||"").trim()===name);
    if(match)return match;
  }
  return contacts[0]||null;
}
function taskPhone(plant,action){
  const contact=taskContactRecord(plant,action);
  return contact?.mobile||contact?.phone||plant.operator?.phone||"";
}
function taskEmail(plant,action){
  const contact=taskContactRecord(plant,action);
  return contact?.email||plant.operator?.email||"";
}
function renderAppointmentActions(plant,visit){
  const type=visit.appointmentType||"visit",closed=isAppointmentClosed(visit),active=visit.modeStatus==="active";
  const canCommunicate=communicationAllowed();
  const phone=canCommunicate?appointmentPhone(plant,visit):"",email=canCommunicate?appointmentEmail(plant,visit):"";
  const buttons=[];
  const action=(id,label,primary=false)=>`<button type="button" class="${primary?"appointment-primary":""}" data-appt-action="${id}">${label}</button>`;
  if(!closed){
    if(type==="visit"){
      buttons.push(action("start-visit",active?"Besuch fortsetzen":"Besuch starten",true));
      if(locationQuery(plant))buttons.push(action("navigate","Route öffnen"));
    }else{
      if(phone&&["call","scheduling","followup"].includes(type))buttons.push(action("call","Anrufen",true));
      if(email&&["email","scheduling","followup"].includes(type))buttons.push(action("email","E-Mail öffnen",type==="email"));
    }
    if(!active)buttons.push(action("edit","Termin bearbeiten"),action("complete","Erledigt"));
  }
  buttons.push(action("open","Anlagenakte"));
  if(!closed&&appointmentInterval(visit))buttons.push(action("ics","Kalenderdatei"),action("outlook","Outlook öffnen"));
  return buttons.join("");
}
function renderAppointmentCard(item,day){
  const {plant,visit,start,end}=item;
  const meta=appointmentTypeMeta(visit.appointmentType);
  const contact=appointmentContactRecord(plant,visit);
  const time=d=>d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"});
  const displayTime=d=>calendarDateKey(d)===calendarDateKey(day)?time(d):d.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit"})+" "+time(d);
  const timeLabel=start?`${displayTime(start)}${end?"–"+displayTime(end):""}`:"";
  const closed=isAppointmentClosed(visit),status=visit.status==="cancelled"?"Abgesagt":closed?"Erledigt":visit.modeStatus==="active"?"Laufend":"";
  const type=Object.hasOwn(APPOINTMENT_TYPES,visit.appointmentType)?visit.appointmentType:"visit";
  const icon=({visit:"plant",call:"phone",scheduling:"calendar",email:"mail",followup:"tasks",other:"calendar"})[type];
  const title=visit.title||visit.purpose||"Termin";
  const name=plant.master?.name||"Kläranlage";
  return `<details class="appointment-calendar-card appointment-kind-${type} ${closed?"is-done":""}" data-appointment-action data-plant-id="${esc(plant.id)}" data-visit-id="${esc(visit.id)}">
    <summary class="appointment-row"><div class="appointment-row-content"><div class="appointment-calendar-time">${esc(timeLabel)}</div><strong>${esc(name)}</strong><p>${esc(title)}</p><span class="appointment-type-badge">${recordIcon(icon)} ${esc(meta.label)}${status?" · "+status:""}</span></div>${recordIcon("chevron-down")}</summary>
    <div class="appointment-detail">
      ${visit.purpose&&visit.purpose!==title?`<p>${esc(visit.purpose)}</p>`:""}
      ${contact?.name?`<p class="appointment-calendar-contact">Ansprechpartner: ${esc(contact.name)}</p>`:""}
      ${visit.notes?`<p class="appointment-notes">${esc(visit.notes)}</p>`:""}
      <div class="appointment-calendar-actions">${renderAppointmentActions(plant,visit)}</div>
      ${!closed&&appointmentInterval(visit)?'<label class="appointment-export-option"><input type="checkbox" data-appt-export-details> Zweck, Kontakt und Notizen beim Export mitgeben</label><p class="form-note">Kalenderdatei oder Outlook-Entwurf; keine automatische Synchronisation.</p>':""}
    </div>
  </details>`;
}
function renderAppointmentWeekGrid(days,byDay,todayKey){
  return `<div class="appointments-week-grid">${days.map(d=>{
    const key=calendarDateKey(d),items=byDay.get(key)||[];
    return `<section class="appointment-day-column ${key===todayKey?"is-today":""}">
      <div class="appointment-day-header"><span>${d.toLocaleDateString("de-DE",{weekday:"short"})}</span><strong>${pad2(d.getDate())}.${pad2(d.getMonth()+1)}.</strong><small>${items.length} Termine</small></div>
      <div class="appointment-day-items">${items.length?items.map(item=>renderAppointmentCard(item,d)).join(""):'<p class="muted-small">Keine Termine</p>'}</div>
    </section>`;
  }).join("")}</div>`;
}
function renderAppointmentMobileStrip(days,byDay,todayKey){
  return `<div class="appointment-mobile-day-strip" role="group" aria-label="Tag auswählen">${days.map(d=>{
    const key=calendarDateKey(d),count=(byDay.get(key)||[]).length,active=key===appointmentCalendarSelectedDay;
    return `<button type="button" class="appointment-mobile-day-button ${active?"active":""} ${key===todayKey?"is-today":""}" aria-pressed="${active}" aria-label="${esc(d.toLocaleDateString("de-DE",{dateStyle:"full"}))}, ${count} Termine" data-appt-day="${key}">
      <span>${d.toLocaleDateString("de-DE",{weekday:"short"}).replace(".","")}</span><strong>${pad2(d.getDate())}</strong><small class="appointment-day-indicator" aria-hidden="true">${count?'<span class="appointment-day-dot"></span>':""}</small>
    </button>`;
  }).join("")}</div>`;
}
function renderAppointmentMobileAgenda(days,byDay){
  const selected=days.find(d=>calendarDateKey(d)===appointmentCalendarSelectedDay)||days[0];
  const items=byDay.get(calendarDateKey(selected))||[];
  const heading=selected.toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"});
  return `<div class="appointment-mobile-agenda"><div class="appointment-agenda-heading"><h2>${esc(heading)}</h2><span>${items.length} Termine</span></div>${items.length?items.map(item=>renderAppointmentCard(item,selected)).join(""):'<p class="appointment-empty">Keine Termine an diesem Tag.</p>'}</div>`;
}
function renderAppointmentListView(days,byDay){
  const activeDays=days.filter(d=>(byDay.get(calendarDateKey(d))||[]).length);
  if(!activeDays.length)return '<p class="appointment-empty">In dieser Kalenderwoche sind keine Termine geplant.</p>';
  return `<div class="appointments-list-view">${activeDays.map(d=>{
    const items=byDay.get(calendarDateKey(d))||[];
    return `<section class="appointments-list-day"><h3>${esc(d.toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"}))}</h3>${items.map(item=>renderAppointmentCard(item,d)).join("")}</section>`;
  }).join("")}</div>`;
}
function selectAppointmentPlant(id){
  if(!plants.some(p=>p.id===id))return false;
  try{localStorage.setItem(STORAGE_ACTIVE_PLANT,id);activePlantId=id;renderPlantSelector();return true;}catch{return false;}
}
function openCalendarEditor(plantId,visitId=null){
  if(!selectAppointmentPlant(plantId))return alert("Anlage konnte nicht ausgewählt werden.");
  showVisitForm(visitId,{calendarDay:appointmentCalendarSelectedDay,returnToCalendar:true});
}
function bindAppointmentActions(){
  $$('[data-appointment-action]').forEach(card=>{
    const plant=plants.find(p=>p.id===card.dataset.plantId);
    const visit=plant&&(plant.visits||[]).find(v=>v.id===card.dataset.visitId);
    if(!plant||!visit)return;
    card.querySelectorAll('[data-appt-action]').forEach(button=>{
      button.onclick=async ()=>{
        const action=button.dataset.apptAction;
        const closed=isAppointmentClosed(visit);
        if(closed&&action!=="open")return;
        if(action==="edit"){
          if(visit.modeStatus!=="active")openCalendarEditor(plant.id,visit.id);
        }else if(action==="ics"||action==="outlook"){
          const includeDetails=Boolean(card.querySelector("[data-appt-export-details]")?.checked);
          if(action==="ics")exportVisitIcs(plant,visit,includeDetails);
          else{
            const url=visitOutlookUrl(plant,visit,includeDetails);
            if(url)window.open(url,"_blank","noopener");
          }
        }else if(action==="open"){
          if(selectPlantForNavigation(plant.id))showPlantDashboard("overview");
        }else if(action==="start-visit"){
          if(selectPlantForNavigation(plant.id))showVisitMode(visit.id);
        }else if(action==="navigate"){
          window.open(googleMapsUrls(plant).navigate,"_blank","noopener");
        }else if(action==="call"){
          const phone=appointmentPhone(plant,visit);
          if(phone&&addCommunicationEntry(plant,{type:"phone",title:"Anruf gestartet",recipient:normalizeTel(phone),note:visit.contact||visit.title||""}))window.location.href=`tel:${normalizeTel(phone)}`;
        }else if(action==="email"){
          const email=appointmentEmail(plant,visit);
          if(email){
            const subject=encodeURIComponent(visit.title||"Termin");
            const bodyLines=[plant.master.name||"",visit.purpose||""].filter(Boolean);
            const body=bodyLines.length?`&body=${encodeURIComponent(bodyLines.join("\n"))}`:"";
            if(addCommunicationEntry(plant,{type:"mail",title:"E-Mail geöffnet",recipient:email,subject:visit.title||"Termin",note:visit.contact||""}))window.location.href=`mailto:${encodeURIComponent(email)}?subject=${subject}${body}`;
          }
        }else if(action==="complete"){
          const wasDone=visit.status==="done";
          if(!wasDone&&!closed&&visit.modeStatus!=="active"){
            if(!await commitPlantOperationAsync(plant,{kind:"visit.complete",id:visit.id},persistPlants))return;
            renderAppointmentsPage();
            showCompletionFollowUpDialog({plant,sourceType:"visit",source:plant.visits.find(x=>x.id===visit.id)});
          }
        }
      };
    });
  });
}
function renderAppointmentsPage(){
  if(!appointmentCalendarWeekStart){
    appointmentCalendarWeekStart=startOfCalendarWeek(new Date());
    appointmentCalendarView=window.matchMedia("(min-width:1101px)").matches?"week":"day";
    appointmentCalendarSelectedDay=calendarDateKey(new Date());
  }
  const weekStart=appointmentCalendarWeekStart;
  const days=Array.from({length:7},(_,i)=>addCalendarDays(weekStart,i));
  const todayKey=calendarDateKey(new Date());
  if(!days.some(d=>calendarDateKey(d)===appointmentCalendarSelectedDay)){
    appointmentCalendarSelectedDay=days.some(d=>calendarDateKey(d)===todayKey)?todayKey:calendarDateKey(weekStart);
  }
  const byDay=new Map(days.map(d=>[calendarDateKey(d),[]]));
  appointmentsForWeek(weekStart).forEach(item=>{
    for(const day of days){
      const key=calendarDateKey(day),next=addCalendarDays(day,1);
      if(item.start<next&&(item.start>=day||(item.end&&item.end>day)))byDay.get(key).push(item);
    }
  });
  const available=scopedPlants().sort((a,b)=>String(a.master?.name||"").localeCompare(String(b.master?.name||""),"de"));
  appView.innerHTML=`<section class="appointment-workspace">
    <header class="appointment-heading"><h1 class="sr-only">Termine</h1><button type="button" class="button primary" id="calendarNewAppointment">+ Termin</button></header>
    ${regionSelector()}
    <div class="appointments-calendar-toolbar">
      <div class="appointments-week-navigation">
        <button type="button" data-appt-nav="prev" aria-label="Vorherige Woche">‹</button>
        <strong>${esc(calendarWeekRangeLabel(weekStart))}</strong>
        <button type="button" data-appt-nav="next" aria-label="Nächste Woche">›</button>
        <button type="button" data-appt-nav="today">Heute</button>
      </div>
      ${renderAppointmentMobileStrip(days,byDay,todayKey)}
      <div class="appointments-view-toggle" role="group" aria-label="Kalenderansicht">
        ${[["day","Tag"],["week","Woche"],["list","Liste"]].map(([id,label])=>`<button type="button" class="${appointmentCalendarView===id?"active":""}" aria-pressed="${appointmentCalendarView===id}" data-appt-view="${id}">${label}</button>`).join("")}
      </div>
    </div>
    ${appointmentCalendarView==="day"?renderAppointmentMobileAgenda(days,byDay):appointmentCalendarView==="week"?renderAppointmentWeekGrid(days,byDay,todayKey):renderAppointmentListView(days,byDay)}
    <button class="appointment-tour-link record-list-row" type="button" id="calendarTour">${recordIcon("map")}<span><strong>Tourenplanung</strong><small>Besuchsvorschläge und feste Termine</small></span>${recordIcon("chevron-right")}</button>

    <dialog id="calendarPlantDialog" class="plant-page-dialog" aria-labelledby="calendarPlantTitle"><form method="dialog"><div class="plant-dialog-heading"><h2 id="calendarPlantTitle">Neuer Termin</h2><button type="button" id="calendarPlantClose" class="text-button" aria-label="Schließen">${recordIcon("close")}</button></div><label class="field-label">Anlage auswählen<select id="calendarPlantSelect" required><option value="">Bitte auswählen</option>${available.map(p=>`<option value="${esc(p.id)}">${esc(p.master?.name||"Unbenannte Anlage")}</option>`).join("")}</select></label><div class="section-actions"><button type="submit" class="button primary" id="calendarPlantContinue" ${available.length?"":"disabled"}>Weiter</button></div></form></dialog>
  </section>`;
  bindRegionFilter(renderAppointmentsPage);
  $("#calendarTour").onclick=()=>showGlobalPage("tour");
  const dialog=$("#calendarPlantDialog");
  $("#calendarNewAppointment").onclick=()=>dialog.showModal();
  $("#calendarPlantClose").onclick=()=>dialog.close();
  dialog.querySelector("form").onsubmit=event=>{
    event.preventDefault();
    const id=$("#calendarPlantSelect").value;
    if(!id)return;
    dialog.close();openCalendarEditor(id);
  };
  $$('[data-appt-nav]').forEach(b=>b.onclick=()=>{
    const action=b.dataset.apptNav;
    if(action==="today"){
      appointmentCalendarWeekStart=startOfCalendarWeek(new Date());
      appointmentCalendarSelectedDay=calendarDateKey(new Date());
    }else{
      appointmentCalendarWeekStart=addCalendarDays(appointmentCalendarWeekStart,action==="prev"?-7:7);
      const newDays=Array.from({length:7},(_,i)=>addCalendarDays(appointmentCalendarWeekStart,i));
      const nowKey=calendarDateKey(new Date());
      appointmentCalendarSelectedDay=newDays.some(d=>calendarDateKey(d)===nowKey)?nowKey:calendarDateKey(appointmentCalendarWeekStart);
    }
    renderAppointmentsPage();
  });
  $$('[data-appt-view]').forEach(b=>b.onclick=()=>{appointmentCalendarView=b.dataset.apptView;renderAppointmentsPage();});
  $$('[data-appt-day]').forEach(b=>b.onclick=()=>{appointmentCalendarSelectedDay=b.dataset.apptDay;appointmentCalendarView="day";renderAppointmentsPage();});
  bindAppointmentActions();
}
function isoDateOffset(days){
  const date=new Date();
  date.setHours(0,0,0,0);
  date.setDate(date.getDate()+days);
  return `${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;
}
function hasFollowUpAction(plant,followUpType,followUpSourceId){
  return (plant.actions||[]).some(action=>action.followUpType===followUpType&&action.followUpSourceId===followUpSourceId);
}
function createFollowUpAction(plant,payload){
  const followUpType=payload.followUpType||"";
  const followUpSourceId=payload.followUpSourceId||"";
  if(followUpType&&followUpSourceId&&hasFollowUpAction(plant,followUpType,followUpSourceId)) return false;
  plant.actions=[...(plant.actions||[]),{
    id:makeId(),
    title:payload.title,
    status:"open",
    priority:payload.priority||"normal",
    dueDate:payload.dueDate||"",
    component:payload.component||"",
    sourceVisitId:payload.sourceVisitId||"",
    createdAt:new Date().toISOString(),
    completedAt:"",
    autoGenerated:payload.autoGenerated!==undefined?payload.autoGenerated:true,
    followUpType,
    followUpSourceId,
    taskType:payload.taskType||"general",
    contactName:payload.contactName||""
  }];
  return true;
}
function ensureTankOfferFollowUps(plant){
  const signals=tankOfferSignals(plant);
  let created=false;
  signals.forEach(signal=>{
    const dueDays=signal.level==="red"?3:7;
    const offerTitle=`Tankerneuerung anbieten: ${signal.name} (${signal.medium})`;
    const wasCreated=createFollowUpAction(plant,{
      title:offerTitle,
      priority:signal.level==="red"?"high":"normal",
      dueDate:isoDateOffset(dueDays),
      component:"Vertrieb",
      sourceVisitId:"",
      followUpType:"tank-approval-offer",
      followUpSourceId:signal.id
    });
    if(wasCreated) created=true;
  });
  return created;
}
function ensureVisitCompletionFollowUp(plant,visit){
  const visitTitle=String(visit?.title||"Besuch").trim();
  return createFollowUpAction(plant,{
    title:`Nachbereitung ${visitTitle}: Ergebnisse prüfen und nächste Bestellung anstoßen`,
    priority:"normal",
    dueDate:isoDateOffset(VISIT_FOLLOW_UP_DAYS),
    component:"Nachbereitung",
    sourceVisitId:visit?.id||"",
    followUpType:"visit-completion",
    followUpSourceId:visit?.id||""
  });
}
function ensureTaskCompletionFollowUp(plant,task){
  if(task?.autoGenerated) return false;
  const taskTitle=String(task?.title||"Aufgabe").trim();
  return createFollowUpAction(plant,{
    title:`Wirksamkeit prüfen: ${taskTitle}`,
    priority:"normal",
    dueDate:isoDateOffset(TASK_FOLLOW_UP_DAYS),
    component:"Follow-up",
    sourceVisitId:task?.sourceVisitId||"",
    followUpType:"task-completion",
    followUpSourceId:task?.id||""
  });
}
function getCompletionOutcomeOptions(sourceType,source){
  if(sourceType==="task"){
    return [
      {id:"resolved",label:"Problem behoben",description:"Die Aufgabe wurde erfolgreich abgeschlossen."},
      {id:"further-action",label:"Weitere Maßnahme erforderlich",description:"Es besteht weiterer Handlungsbedarf."},
      {id:"spare-part",label:"Ersatzteil / Angebot erforderlich",description:"Material, Ersatzteil oder Angebot muss geklärt werden."},
      {id:"customer-info",label:"Kunde informieren",description:"Eine Rückmeldung oder Abstimmung mit dem Kunden ist erforderlich."}
    ];
  }
  const appointmentType=source?.appointmentType||"visit";
  if(sourceType==="visit"&&appointmentType==="visit"){
    return [
      {id:"goal-achieved",label:"Ziel erreicht",description:"Der Termin wurde erfolgreich abgeschlossen."},
      {id:"followup-needed",label:"Nachkontrolle erforderlich",description:"Die Wirkung soll später erneut kontrolliert werden."},
      {id:"further-action",label:"Weitere Maßnahme erforderlich",description:"Es besteht zusätzlicher Handlungsbedarf."},
      {id:"offer-needed",label:"Angebot / Bestellung prüfen",description:"Aus dem Termin ergibt sich kaufmännischer Handlungsbedarf."}
    ];
  }
  if(appointmentType==="call"){
    return [
      {id:"reached",label:"Kunde erreicht",description:"Das Gespräch wurde geführt."},
      {id:"not-reached",label:"Nicht erreicht",description:"Ein weiterer Kontaktversuch ist erforderlich."},
      {id:"awaiting-response",label:"Rückmeldung ausstehend",description:"Der Kunde oder Ansprechpartner meldet sich zurück."},
      {id:"appointment-agreed",label:"Termin vereinbart",description:"Aus dem Gespräch ist ein weiterer Termin entstanden."}
    ];
  }
  if(appointmentType==="scheduling"){
    return [
      {id:"appointment-agreed",label:"Termin vereinbart",description:"Der gewünschte Termin wurde abgestimmt."},
      {id:"not-reached",label:"Nicht erreicht",description:"Ein weiterer Kontaktversuch ist erforderlich."},
      {id:"awaiting-response",label:"Rückmeldung ausstehend",description:"Die Terminbestätigung steht noch aus."},
      {id:"not-required",label:"Kein weiterer Termin erforderlich",description:"Das Thema ist ohne neuen Termin abgeschlossen."}
    ];
  }
  if(appointmentType==="email"){
    return [
      {id:"sent",label:"E-Mail gesendet",description:"Die Nachricht wurde versendet."},
      {id:"awaiting-response",label:"Rückmeldung ausstehend",description:"Eine Antwort wird noch erwartet."},
      {id:"resolved",label:"Thema erledigt",description:"Es ist keine weitere Bearbeitung erforderlich."},
      {id:"followup-needed",label:"Nachfassen erforderlich",description:"Das Thema muss erneut aufgegriffen werden."}
    ];
  }
  if(appointmentType==="followup"){
    return [
      {id:"resolved",label:"Thema erledigt",description:"Die Wiedervorlage konnte abgeschlossen werden."},
      {id:"not-reached",label:"Nicht erreicht",description:"Ein weiterer Kontaktversuch ist erforderlich."},
      {id:"further-action",label:"Weitere Maßnahme erforderlich",description:"Es besteht weiterer Handlungsbedarf."},
      {id:"appointment-agreed",label:"Termin vereinbart",description:"Ein weiterer Termin wurde abgestimmt."}
    ];
  }
  return [
    {id:"completed",label:"Erledigt",description:"Der Termin wurde vollständig abgeschlossen."},
    {id:"awaiting-response",label:"Rückmeldung ausstehend",description:"Eine Rückmeldung steht noch aus."},
    {id:"further-action",label:"Weitere Maßnahme erforderlich",description:"Es besteht weiterer Handlungsbedarf."}
  ];
}
function suggestTask(id,label,description,{offsetDays,taskTitle,followUpType,taskType="general",recommended=true}={}){
  return {id,label,description,recommended,actionType:"task",offsetDays,taskTitle,followUpType,taskType};
}
function suggestAppointmentPrefill(id,label,description,{appointmentType,offsetDays,title,recommended=true}={}){
  return {id,label,description,recommended,actionType:"appointment-prefill",appointmentType,offsetDays,title};
}
function suggestTaskCustom(label="Aufgabe anlegen",recommended=false){
  return {id:"task-custom",label,description:"Einen offenen Punkt für diese Anlage festhalten.",actionType:"task-custom",recommended};
}
function suggestAppointment(label="Weiteren Termin planen",recommended=false){
  return {id:"plan-appointment",label,description:"Einen weiteren Termin für diese Anlage anlegen.",actionType:"appointment",recommended};
}
function genericFollowUpFallback(){
  return [suggestAppointment("Weiteren Termin planen"),suggestTaskCustom("Aufgabe anlegen")];
}
function taskCompletionSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"Aufgabe").trim();
  if(outcome==="resolved"){
    return [
      suggestTask("review","Wirksamkeit in 14 Tagen prüfen","Kontrollieren, ob die erledigte Maßnahme erfolgreich war.",{offsetDays:14,taskTitle:`Wirksamkeit prüfen: ${title}`,followUpType:"task-review",taskType:"review"}),
      suggestAppointment("Termin planen"),
      suggestTaskCustom("Weitere Aufgabe anlegen")
    ];
  }
  if(outcome==="further-action"){
    return [
      suggestTaskCustom("Weitere Aufgabe anlegen",true),
      suggestAppointment("Termin zur weiteren Klärung planen"),
      suggestTask("progress","Fortschritt in 7 Tagen prüfen","Den Fortschritt der weiteren Maßnahme kontrollieren.",{offsetDays:7,taskTitle:`Fortschritt prüfen: ${title}`,followUpType:"task-progress-review",taskType:"review",recommended:false})
    ];
  }
  if(outcome==="spare-part"){
    return [
      suggestTask("spare-part","Ersatzteil / Angebotsanfrage klären","Material, Ersatzteil oder Angebot zeitnah nachhalten.",{offsetDays:2,taskTitle:`Ersatzteil / Angebot klären: ${title}`,followUpType:"task-spare-part",taskType:"spare-part"}),
      suggestTaskCustom("Weitere Aufgabe anlegen"),
      suggestAppointment("Termin planen")
    ];
  }
  if(outcome==="customer-info"){
    return [
      suggestAppointmentPrefill("customer-info","Kundenrückmeldung planen","Rückmeldung telefonisch mit dem Kunden abstimmen.",{appointmentType:"call",offsetDays:0,title:`Kundenrückmeldung: ${title}`}),
      suggestTaskCustom("Weitere Aufgabe anlegen"),
      suggestTask("customer-feedback","Rückmeldung in 3 Tagen prüfen","Kontrollieren, ob die Kundenrückmeldung erfolgt ist.",{offsetDays:3,taskTitle:`Kundenrückmeldung prüfen: ${title}`,followUpType:"task-customer-feedback",taskType:"review",recommended:false})
    ];
  }
  return genericFollowUpFallback();
}
function visitOnSiteSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"Termin").trim();
  const visitType=source?.visitType||"";
  if(outcome==="goal-achieved"){
    let reviewSuggestion;
    if(visitType==="product-trial"){
      reviewSuggestion=suggestTask("trial-review","Versuchsauswertung in 7 Tagen","Ergebnisse des Produktversuchs auswerten.",{offsetDays:7,taskTitle:`Versuchsauswertung: ${title}`,followUpType:"visit-trial-review",taskType:"review"});
    }else if(visitType==="technical-service"){
      reviewSuggestion=suggestTask("service-review","Funktionskontrolle in 7 Tagen","Funktion der durchgeführten Servicearbeiten kontrollieren.",{offsetDays:7,taskTitle:`Funktionskontrolle: ${title}`,followUpType:"visit-service-review",taskType:"technical"});
    }else{
      reviewSuggestion=suggestTask("review","Nachkontrolle in 14 Tagen","Ergebnis und Wirksamkeit des Termins prüfen.",{offsetDays:14,taskTitle:`Nachkontrolle: ${title}`,followUpType:"visit-review",taskType:"review"});
    }
    return [reviewSuggestion,suggestAppointment("Weiteren Termin planen"),suggestTaskCustom("Aufgabe anlegen")];
  }
  if(outcome==="followup-needed"){
    return [
      suggestAppointmentPrefill("followup-review","Nachkontrolle planen","Einen neuen Vor-Ort-Termin zur Nachkontrolle anlegen.",{appointmentType:"visit",offsetDays:7,title:`Nachkontrolle: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="further-action"){
    return [
      suggestTaskCustom("Aufgabe anlegen",true),
      suggestAppointmentPrefill("further-visit","Weiteren Vor-Ort-Termin planen","Einen weiteren Vor-Ort-Termin zur Klärung anlegen.",{appointmentType:"visit",recommended:false})
    ];
  }
  if(outcome==="offer-needed"){
    return [
      suggestTask("commercial","Angebot / Bestellung klären","Kaufmännischen Handlungsbedarf aus dem Termin nachhalten.",{offsetDays:2,taskTitle:`Angebot / Bestellung prüfen: ${title}`,followUpType:"visit-commercial-follow-up",taskType:"commercial"}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  return genericFollowUpFallback();
}
function visitCallSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"Anruf").trim();
  if(outcome==="not-reached"){
    return [
      suggestAppointmentPrefill("callback-tomorrow","Rückruf morgen planen","Erneuten Kontaktversuch für morgen einplanen.",{appointmentType:"call",offsetDays:1,title:`Rückruf: ${title}`}),
      suggestAppointmentPrefill("callback-3days","Rückruf in 3 Tagen planen","Alternativen Rückruftermin in 3 Tagen anlegen.",{appointmentType:"call",offsetDays:3,title:`Rückruf: ${title}`,recommended:false}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="awaiting-response"){
    return [
      suggestTask("response-review","Rückmeldung in 3 Tagen prüfen","Kontrollieren, ob eine Rückmeldung eingegangen ist.",{offsetDays:3,taskTitle:`Rückmeldung prüfen: ${title}`,followUpType:"call-response-review",taskType:"review"}),
      suggestAppointmentPrefill("followup-call","Nachfass-Anruf planen","Einen Nachfass-Anruf für in 3 Tagen anlegen.",{appointmentType:"followup",offsetDays:3,title:`Nachfassen: ${title}`,recommended:false}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="appointment-agreed"){
    return [
      suggestAppointmentPrefill("agreed-visit","Vereinbarten Termin eintragen","Den vereinbarten Vor-Ort-Termin mit Datum und Uhrzeit anlegen.",{appointmentType:"visit",title:`Termin: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="reached"){
    return [suggestTaskCustom("Aufgabe anlegen"),suggestAppointment("Weiteren Termin planen")];
  }
  return genericFollowUpFallback();
}
function visitSchedulingSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"Termin").trim();
  if(outcome==="appointment-agreed"){
    return [
      suggestAppointmentPrefill("agreed-visit","Vereinbarten Termin eintragen","Den vereinbarten Vor-Ort-Termin mit Datum und Uhrzeit anlegen.",{appointmentType:"visit",title:`Termin: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="not-reached"){
    return [
      suggestAppointmentPrefill("recall-tomorrow","Erneuten Anruf morgen planen","Weiteren Anrufversuch für morgen anlegen.",{appointmentType:"call",offsetDays:1,title:`Anruf: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="awaiting-response"){
    return [
      suggestTask("scheduling-review","Terminrückmeldung in 3 Tagen prüfen","Kontrollieren, ob die Terminbestätigung eingegangen ist.",{offsetDays:3,taskTitle:`Terminrückmeldung prüfen: ${title}`,followUpType:"scheduling-response-review",taskType:"review"}),
      suggestAppointmentPrefill("followup-scheduling","Nachfassen planen","Ein Nachfassen zur Terminabstimmung anlegen.",{appointmentType:"followup",offsetDays:3,title:`Nachfassen: ${title}`,recommended:false})
    ];
  }
  if(outcome==="not-required"){
    return [suggestTaskCustom("Aufgabe anlegen"),suggestAppointment("Weiteren Termin planen")];
  }
  return genericFollowUpFallback();
}
function visitEmailSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"E-Mail").trim();
  if(outcome==="awaiting-response"){
    return [
      suggestTask("email-review","Antwort in 3 Tagen prüfen","Kontrollieren, ob eine Antwort eingegangen ist.",{offsetDays:3,taskTitle:`E-Mail-Rückmeldung prüfen: ${title}`,followUpType:"email-response-review",taskType:"review"}),
      suggestAppointmentPrefill("followup-email","Nachfassen planen","Ein Nachfassen zur E-Mail anlegen.",{appointmentType:"followup",offsetDays:3,title:`Nachfassen: ${title}`,recommended:false})
    ];
  }
  if(outcome==="followup-needed"){
    return [
      suggestAppointmentPrefill("followup-3days","Nachfassen in 3 Tagen","Nachfass-Kontakt für in 3 Tagen anlegen.",{appointmentType:"followup",offsetDays:3,title:`Nachfassen: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="sent"||outcome==="resolved"){
    return [suggestTaskCustom("Aufgabe anlegen"),suggestAppointment("Weiteren Termin planen")];
  }
  return genericFollowUpFallback();
}
function visitFollowupSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"Nachfassen").trim();
  if(outcome==="not-reached"){
    return [
      suggestAppointmentPrefill("recontact-tomorrow","Erneuten Kontaktversuch morgen planen","Weiteren Kontaktversuch für morgen anlegen.",{appointmentType:"call",offsetDays:1,title:`Anruf: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="further-action"){
    return [suggestTaskCustom("Weitere Aufgabe anlegen",true),suggestAppointment("Termin planen")];
  }
  if(outcome==="appointment-agreed"){
    return [
      suggestAppointmentPrefill("agreed-visit","Vereinbarten Termin eintragen","Den vereinbarten Vor-Ort-Termin mit Datum und Uhrzeit anlegen.",{appointmentType:"visit",title:`Termin: ${title}`}),
      suggestTaskCustom("Aufgabe anlegen")
    ];
  }
  if(outcome==="resolved"){
    return [suggestTaskCustom("Aufgabe anlegen"),suggestAppointment("Weiteren Termin planen")];
  }
  return genericFollowUpFallback();
}
function visitOtherSuggestions(source){
  const outcome=source?.completionOutcome||"";
  const title=String(source?.title||"Termin").trim();
  if(outcome==="awaiting-response"){
    return [suggestTask("appointment-review","Rückmeldung in 3 Tagen prüfen","Kontrollieren, ob eine Rückmeldung eingegangen ist.",{offsetDays:3,taskTitle:`Rückmeldung prüfen: ${title}`,followUpType:"appointment-response-review",taskType:"review"}),suggestTaskCustom("Aufgabe anlegen")];
  }
  if(outcome==="further-action"){
    return [suggestTaskCustom("Aufgabe anlegen",true),suggestAppointment("Weiteren Termin planen")];
  }
  if(outcome==="completed"){
    return [suggestTaskCustom("Aufgabe anlegen"),suggestAppointment("Weiteren Termin planen")];
  }
  return genericFollowUpFallback();
}
function getCompletionFollowUpSuggestions(sourceType,source){
  const outcome=source?.completionOutcome||"";
  if(!outcome)return [];
  if(sourceType==="task")return taskCompletionSuggestions(source);
  if(sourceType==="visit"){
    const appointmentType=source?.appointmentType||"visit";
    if(appointmentType==="visit")return visitOnSiteSuggestions(source);
    if(appointmentType==="call")return visitCallSuggestions(source);
    if(appointmentType==="scheduling")return visitSchedulingSuggestions(source);
    if(appointmentType==="email")return visitEmailSuggestions(source);
    if(appointmentType==="followup")return visitFollowupSuggestions(source);
    return visitOtherSuggestions(source);
  }
  return genericFollowUpFallback();
}
function linkedVisitActions(plant,visitId){
  return (plant.actions||[]).filter(action=>visitId&&action.sourceVisitId===visitId);
}
function visitFollowUpSummary(plant,visitId){
  const actions=linkedVisitActions(plant,visitId),done=actions.filter(action=>action.status==="done").length;
  return actions.length?`<details data-visit-followup-summary><summary>${actions.length-done} offen · ${done} erledigt</summary><ul>${actions.map(action=>`<li>${esc(action.title)} · ${action.status==="done"?"Erledigt":"Offen"}${action.dueDate?` · Fällig: ${esc(formatShortDate(action.dueDate))}`:""}</li>`).join("")}</ul></details>`:'<small data-visit-followup-summary>Noch keine verknüpfte Aufgabe.</small>';
}
function showCompletionFollowUpDialog({plant,sourceType,source,onClose}){
  // Existing completion remains available in the isolated R44 test harness.
  // Never write a follow-up against a stale source object or changed workspace.
  const scope=currentManualCommunicationScope();
  if(!source||(!scope&&!r44RuntimeTest)||document.querySelector(".completion-followup-dialog[open]"))return;
  const sourceCollection=()=>sourceType==="visit"?plant.visits:plant.actions;
  const validSource=()=>plants.includes(plant)&&(r44RuntimeTest||currentManualCommunicationScope()===scope)&&(sourceCollection()||[]).includes(source)&&source.status==="done";
  if(!validSource())return;
  const sourceVisitId=sourceType==="visit"?source.id:source.sourceVisitId||"";
  const contactName=sourceType==="visit"?source.contact||"":source.contactName||"";
  const intro=sourceType==="visit"?"Der Termin wurde abgeschlossen.":"Die Aufgabe wurde abgeschlossen.";
  const outcomeOptions=getCompletionOutcomeOptions(sourceType,source);
  const dialog=document.createElement("dialog");
  dialog.className="completion-followup-dialog";
  dialog.innerHTML=`<div class="completion-followup-content">
    <button type="button" class="completion-followup-close" data-followup-close aria-label="Schließen">×</button>
    <h2>Erledigt – was kommt als Nächstes?</h2>
    <p>${esc(intro)} ${esc(plant.master?.name||"")} · ${esc(source.title||"")}</p>
    ${sourceVisitId?`<div data-followup-linked>${visitFollowUpSummary(plant,sourceVisitId)}</div>`:""}
    <p class="form-note" role="status" data-followup-message></p>
    <div class="completion-outcome-section">
      <h3>Ergebnis</h3>
      <div class="completion-outcome-list" data-outcome-list></div>
    </div>
    <h3>Sinnvolle Folgeaktivitäten</h3>
    <div data-followup-body></div>
    <div class="completion-followup-custom" data-followup-custom ${sourceType==="visit"?"":"hidden"}>
      <label class="field-label">Titel der Folgeaufgabe<input type="text" data-followup-custom-title placeholder="z. B. Rückruf beim Kunden"></label>
      <label class="field-label">Fällig am<input type="date" data-followup-custom-due></label>
      <button type="button" class="button primary" data-followup-custom-submit>Aufgabe anlegen</button>
    </div>
    <div class="completion-followup-actions">
      <button type="button" class="button secondary" data-followup-none>Keine Folgeaktivität erforderlich</button>
    </div>
  </div>`;
  document.body.appendChild(dialog);
  let busy=false,changed=false;
  const message=dialog.querySelector("[data-followup-message]");
  const close=()=>{if(!busy)dialog.close();};
  const canEdit=()=>{
    if(busy)return false;
    if(!validSource()){message.textContent="Arbeitsbereich oder Vorgang geändert. Bitte erneut öffnen.";return false;}
    return true;
  };
  const setBusy=value=>{
    busy=value;
    dialog.querySelectorAll("button,input").forEach(control=>control.disabled=value);
  };
  // Outcome and each task are independently saved in the existing plant
  // record. A failed write must never leave a phantom task in the live view.
  const saveChange=async mutate=>{
    if(!canEdit())return false;
    const beforeActions=plant.actions,beforeOutcome=source.completionOutcome,beforeUpdated=plant.updatedAt;
    setBusy(true);message.textContent="";
    let saved=false;
    try{
      if(mutate()===false){message.textContent="Diese Folgeaufgabe ist bereits vorhanden.";return false;}
      plant.updatedAt=new Date().toISOString();
      saved=await persistPlants({quiet:true});
    }catch(error){console.warn("Folgeaktivität konnte nicht gespeichert werden",error);}
    finally{
      if(!saved){plant.actions=beforeActions;source.completionOutcome=beforeOutcome;plant.updatedAt=beforeUpdated;}
      setBusy(false);
    }
    if(!saved){message.textContent="Nicht gespeichert. Bitte erneut versuchen oder den Arbeitsbereich prüfen.";return false;}
    changed=true;
    return true;
  };
  dialog.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
  dialog.addEventListener("close",()=>{dialog.remove();onClose?.(changed);});
  dialog.querySelector("[data-followup-close]").onclick=close;
  dialog.querySelector("[data-followup-none]").onclick=close;
  const renderOutcomeOptions=()=>{
    dialog.querySelector("[data-outcome-list]").innerHTML=outcomeOptions.map(option=>`
      <button type="button" class="completion-outcome-option ${source?.completionOutcome===option.id?"active":""}" data-outcome-select="${option.id}">
        <strong>${esc(option.label)}</strong>
        <span>${esc(option.description)}</span>
      </button>`).join("");
    dialog.querySelectorAll("[data-outcome-select]").forEach(button=>{
      button.onclick=async ()=>{
        if(source.completionOutcome===button.dataset.outcomeSelect)return;
        if(!await saveChange(()=>{source.completionOutcome=button.dataset.outcomeSelect;}))return;
        renderOutcomeOptions();
        renderFollowUpSuggestions();
      };
    });
  };
  const renderFollowUpSuggestions=()=>{
    const body=dialog.querySelector("[data-followup-body]");
    if(!source?.completionOutcome){
      body.innerHTML=`<p class="completion-followup-prompt">Wähle zuerst das Ergebnis aus, damit passende nächste Schritte vorgeschlagen werden können.</p>`;
      return;
    }
    const suggestions=getCompletionFollowUpSuggestions(sourceType,source);
    body.innerHTML=`<div class="completion-followup-list">${suggestions.map(s=>`
      <article class="completion-followup-option ${s.recommended?"recommended":""}">
        <div><strong>${esc(s.label)}</strong>${s.recommended?`<span class="completion-followup-badge">Empfohlen</span>`:""}</div>
        <p>${esc(s.description)}</p>
        <button type="button" class="button ${s.recommended?"primary":"secondary"}" data-followup-select="${s.id}">Auswählen</button>
      </article>`).join("")}</div>`;
    body.querySelectorAll("[data-followup-select]").forEach((btn,i)=>{
      btn.onclick=async ()=>{
        const suggestion=suggestions[i];
        if(!suggestion||!canEdit())return;
        if(suggestion.actionType==="task"){
          const fallbackTitle=sourceType==="visit"?`Nachkontrolle: ${String(source?.title||"Termin").trim()}`:`Wirksamkeit prüfen: ${String(source?.title||"Aufgabe").trim()}`;
          if(await saveChange(()=>createFollowUpAction(plant,{
            title:suggestion.taskTitle||fallbackTitle,
            priority:"normal",
            dueDate:isoDateOffset(suggestion.offsetDays),
            sourceVisitId,
            autoGenerated:false,
            followUpType:suggestion.followUpType||(sourceType==="visit"?"visit-review":"task-review"),
            followUpSourceId:source.id,
            taskType:suggestion.taskType||"general",
            contactName
          })))close();
        }else if(suggestion.actionType==="appointment"){
          close();
          if(!selectPlantForNavigation(plant.id))return;
          showVisitForm();
        }else if(suggestion.actionType==="appointment-prefill"){
          close();
          if(!selectPlantForNavigation(plant.id))return;
          const prefillContact=sourceType==="visit"?(source?.contact||""):(plant.contacts?.[0]?.name||"");
          showVisitForm(null,{
            appointmentType:suggestion.appointmentType||"visit",
            title:suggestion.title||"",
            purpose:`Folgeaktivität zu: ${String(source?.title||"").trim()}`,
            contact:prefillContact,
            offsetDays:typeof suggestion.offsetDays==="number"?suggestion.offsetDays:undefined
          });
        }else if(suggestion.actionType==="task-custom"){
          dialog.querySelector("[data-followup-custom]").hidden=false;
        }
      };
    });
  };
  renderOutcomeOptions();
  renderFollowUpSuggestions();
  dialog.querySelector("[data-followup-custom-submit]").onclick=async ()=>{
    if(!canEdit())return;
    const titleInput=dialog.querySelector("[data-followup-custom-title]");
    const dueInput=dialog.querySelector("[data-followup-custom-due]");
    const title=String(titleInput.value||"").trim(),dueDate=dueInput.value||"";
    if(!title){titleInput.focus();return;}
    if(await saveChange(()=>{
      // Multiple different tasks are allowed; a repeat click or identical open
      // manual follow-up for this source is not a second task.
      if((plant.actions||[]).some(a=>a.status!=="done"&&a.followUpType==="manual-follow-up"&&a.followUpSourceId===source.id&&a.sourceVisitId===sourceVisitId&&String(a.title).trim().toLowerCase()===title.toLowerCase()&&a.dueDate===dueDate))return false;
      plant.actions=[...(plant.actions||[]),{
        id:makeId(),title,status:"open",priority:"normal",dueDate,component:"",
        sourceVisitId,createdAt:new Date().toISOString(),completedAt:"",
        autoGenerated:false,followUpType:"manual-follow-up",followUpSourceId:source.id,taskType:"general",contactName
      }];
      return true;
    }))close();
  };
  dialog.showModal();
}
function formatDateTime(value){
  const d=isoLocalToDate(value);
  return d?d.toLocaleString("de-DE",{dateStyle:"medium",timeStyle:"short"}):"–";
}
function showVisitForm(visitId=null,prefill=null){
  const plant=activePlant();if(!plant)return;
  const existing=(plant.visits||[]).find(v=>v.id===visitId);
  const fromCalendar=Boolean(prefill?.returnToCalendar);
  const now=new Date();
  now.setMinutes(Math.ceil(now.getMinutes()/15)*15,0,0);
  if(!existing&&prefill&&typeof prefill.offsetDays==="number")now.setDate(now.getDate()+prefill.offsetDays);
  if(!existing&&prefill?.calendarDay){const selected=isoLocalToDate(prefill.calendarDay+"T09:00");if(selected)now.setTime(selected.getTime());}
  const end=new Date(now.getTime()+60*60*1000);
  const localValue=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const visit=existing?structuredClone(existing):{
    id:crypto.randomUUID(),
    title:(!existing&&prefill?.title)||`Besuch ${plant.master.name||"Kläranlage"}`,
    start:localValue(now),end:localValue(end),
    purpose:(!existing&&prefill?.purpose)||"",
    contact:(!existing&&prefill?.contact)||plant.contacts?.[0]?.name||"",
    appointmentType:(!existing&&prefill?.appointmentType)||"visit",status:"planned",notes:""
  };
  const timing=appointmentFormTime(visit);
  const durations=[...new Set([...appointmentDurations,timing.duration])].sort((a,b)=>a-b);
  const durationLabel=minutes=>{
    if(!appointmentDurations.includes(minutes))return `Bisherige Dauer (${Number(minutes.toFixed(2))} Min.)`;
    const hours=Math.floor(minutes/60),rest=minutes%60;
    return hours?`${hours} Std.${rest?` ${rest} Min.`:""}`:`${rest} Min.`;
  };
  setView(fromCalendar?"global-appointment-editor":"plantDashboard");setBreadcrumb(fromCalendar?"Termine":`Anlagen › ${plant.master.name||"Unbenannte Anlage"} › Terminplanung`);
  appView.innerHTML=`<form id="visitForm" class="record-form appointment-editor">
    <h1 class="appointment-editor-title">${existing?"Termin bearbeiten":"Neuer Termin"}</h1>
    <div class="appointment-plant-context"><strong>${esc(plant.master.name||"Unbenannte Anlage")}</strong>${plant.operator?.name?`<small>${esc(plant.operator.name)}</small>`:""}</div>
    <section class="form-section appointment-editor-main" aria-label="Terminplanung">
      ${selectField("appointmentType","Terminart",visit.appointmentType||"visit",[
        ["visit","Vor-Ort-Besuch"],["call","Anruf"],["scheduling","Terminvereinbarung"],["email","E-Mail"],["followup","Nachfassen"],["other","Sonstiger Termin"]
      ])}
      <div class="appointment-time-fields span-2">
        <label class="field-label">Datum<input type="date" name="appointmentDate" value="${esc(timing.date)}" required></label>
        <label class="field-label">Startzeit<input type="time" name="appointmentTime" value="${esc(timing.time)}" required></label>
        <label class="field-label">Dauer<select name="durationMinutes" required>${durations.map(minutes=>`<option value="${minutes}" ${minutes===timing.duration?"selected":""}>${esc(durationLabel(minutes))}</option>`).join("")}</select></label>
        <output id="appointmentEndPreview" class="appointment-end-preview" aria-live="polite"></output>
      </div>
      <label class="field-label">Ansprechpartner<select name="contact">
        <option value="">Kein Ansprechpartner</option>
        ${(plant.contacts||[]).map(c=>`<option value="${esc(c.name)}" ${visit.contact===c.name?"selected":""}>${esc(c.name)}${c.role?` – ${esc(c.role)}`:""}</option>`).join("")}
      </select></label>
    </section>
    ${existing?"":'<input type="hidden" name="status" value="planned">'}
    <details class="form-section appointment-editor-details">
      <summary>Weitere Termindetails</summary>
      <div class="form-grid appointment-detail-fields">
        ${field("title","Termintitel",visit.title)}
        ${existing?selectField("status","Status",visit.status,[["planned","Geplant"],["done","Erledigt"],["cancelled","Abgesagt"]]):""}
      <div class="form-grid span-2" data-visit-only-fields>
        ${selectField("visitType","Besuchsart",visit.visitType,[
          ["process-optimization","Prozessoptimierung"],["product-trial","Produktversuch"],["inventory","Bestandsaufnahme / Rundgang"],["follow-up","Nachkontrolle"],["technical-service","Technischer Service"],["consulting","Beratung"],["other","Sonstiger Termin"]
        ])}
        ${selectField("processArea","Prozessbereich",visit.processArea,[
          ["","Bitte auswählen"],["inlet","Zulauf / mechanische Stufe"],["biology","Biologische Stufe"],["secondary-clarifier","Nachklärung"],["phosphorus","Phosphatfällung"],["sludge-treatment","Schlammbehandlung"],["dewatering","Schlammentwässerung"],["digester","Faulturm"],["filtrate","Zentrat / Filtrat"],["channel","Kanal / Pumpwerk"],["odor","Abluft / Geruch"],["other","Sonstiger Bereich"]
        ])}
      </div>
      ${field("purpose","Anlass / Zweck",visit.purpose)}
      <label class="field-label span-2">Ziel des Besuchs<textarea name="objective">${esc(visit.objective||"")}</textarea></label>
      <label class="field-label span-2">Vorabinformationen / Notizen<textarea name="notes">${esc(visit.notes||"")}</textarea></label>
      </div>
    </details>
    <div id="appointmentConflict" class="appointment-conflict" role="status" hidden></div>
    <div class="sticky-form-actions appointment-editor-actions"><button type="button" class="button secondary" id="cancelVisit">Abbrechen</button><button type="submit" class="button primary">Termin speichern</button></div>
  </form>`;
  window.scrollTo(0,0);
  const toggleVisitOnlyFields=()=>{
    const isVisit=$("[name=appointmentType]").value==="visit";
    $("[data-visit-only-fields]").classList.toggle("hidden",!isVisit);
  };
  toggleVisitOnlyFields();
  $("[name=appointmentType]").onchange=toggleVisitOnlyFields;
  const visitForm=$("#visitForm"),visitFormGuard=registerFieldEditor(visitForm);
  const returnToSource=()=>fromCalendar?showGlobalPage("appointments"):showPlantDashboard("visits");
  $("#cancelVisit").onclick=()=>{if(discardFieldEdits(visitForm))returnToSource();};
  const value=name=>visitForm.elements.namedItem(name).value;
  const schedule=()=>appointmentSchedule(value("appointmentDate"),value("appointmentTime"),value("durationMinutes"),existing);
  const getConflicts=interval=>interval?appointmentConflicts(plants,plant.id,{id:visit.id,...interval,status:value("status")}):[];
  const updateConflicts=()=>{
    const interval=schedule(),conflicts=getConflicts(interval),box=$("#appointmentConflict");
    const preview=$("#appointmentEndPreview");
    if(interval){
      const end=isoLocalToDate(interval.end);
      preview.textContent="Geplantes Ende: "+(calendarDateKey(end)===calendarDateKey(isoLocalToDate(interval.start))?end.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"}):formatDateTime(interval.end))+" Uhr";
    }else preview.textContent="Bitte gültigen Zeitpunkt und Dauer wählen.";
    box.hidden=!conflicts.length;
    box.textContent=conflicts.length?"Terminüberschneidung: "+conflicts.map(c=>c.plantName+" – "+c.title).join("; ")+".":"";
  };
  for(const key of ["appointmentDate","appointmentTime","durationMinutes","status"]){
    visitForm.elements.namedItem(key).addEventListener("input",updateConflicts);
    visitForm.elements.namedItem(key).addEventListener("change",updateConflicts);
  }
  updateConflicts();
  $("#visitForm").onsubmit=async e=>{
    e.preventDefault();
    const fd=new FormData(e.currentTarget);
    const saved=normalizeVisit(existing?{...existing,id:visit.id}:{id:visit.id});
    const wasDone=Boolean(existing?.status==="done");
    for(const key of ["appointmentType","title","status","visitType","processArea","purpose","contact","objective","notes"])saved[key]=fd.get(key)||"";
    const interval=schedule();
    if(!interval)return alert("Bitte einen gültigen Startzeitpunkt und eine geplante Dauer wählen.");
    Object.assign(saved,interval);
    const start=isoLocalToDate(saved.start);
    const conflicts=getConflicts(interval);
    if(conflicts.length&&!confirm("Der Termin überschneidet sich mit bestehenden Terminen. Trotzdem speichern?"))return;
    if(saved.status==="done"&&!saved.completedAt)saved.completedAt=new Date().toISOString();
    if(saved.status!=="done")saved.completedAt="";
    if(!await commitPlantOperationAsync(plant,{kind:existing?"visit.update":"visit.create",entry:saved},persistPlants))return;
    visitFormGuard.clean();
    if(fromCalendar){appointmentCalendarWeekStart=startOfCalendarWeek(start);appointmentCalendarSelectedDay=calendarDateKey(start);}
    returnToSource();
    if(saved.status==="done"&&!wasDone)showCompletionFollowUpDialog({plant,sourceType:"visit",source:plant.visits.find(x=>x.id===saved.id)});
  };
}
function renderVisitCards(plant,visits){
  return visits.map(v=>`<article class="visit-card">
      <div class="visit-date"><strong>${formatDateTime(v.start)}</strong><span>bis ${formatDateTime(v.end)}</span></div>
      <div class="visit-main"><div class="visit-title-row"><h3>${esc(v.title||"Besuchstermin")}</h3><span class="appointment-type-badge appointment-kind-${Object.hasOwn(APPOINTMENT_TYPES,v.appointmentType)?v.appointmentType:"visit"} ${isAppointmentClosed(v)?"appointment-closed":""}">${appointmentTypeMeta(v.appointmentType).icon} ${esc(appointmentTypeMeta(v.appointmentType).shortLabel)}</span><span class="status-chip ${visitStatusClass(v.status)}">${visitStatusLabel(v.status)}</span></div>
        ${(()=>{const done=VISIT_CHECKLIST.filter(([key])=>v.checklist?.[key]).length;return `<div class="visit-progress"><span style="width:${Math.round(done/VISIT_CHECKLIST.length*100)}%"></span></div><small>${done} von ${VISIT_CHECKLIST.length} Besuchspunkten erledigt</small>`})()}
        <p><strong>Anlass:</strong> ${esc(v.purpose||"Nicht hinterlegt")}</p>
        ${v.notes?`<p class="visit-notes"><strong>Informationen und Notizen:</strong><br>${esc(v.notes)}</p>`:""}
        <small>${v.contact?`Ansprechpartner: ${esc(v.contact)}`:"Kein Ansprechpartner hinterlegt"}</small>
        ${v.status==="done"&&(v.appointmentType||"visit")==="visit"&&currentManualCommunicationScope()?`<div data-visit-followup-context>${visitFollowUpSummary(plant,v.id)}<button type="button" class="button secondary" data-visit-followup="${esc(v.id)}">Folgeaufgaben</button></div>`:""}
      </div>
      <div class="visit-actions">
        <button type="button" class="visit-open-button" data-open-visit="${v.id}">${v.modeStatus==="completed"?"Dokumentation öffnen":v.modeStatus==="active"?"Besuch fortsetzen":"Besuch öffnen"}</button>
        <button type="button" data-edit-visit="${v.id}">Termin bearbeiten</button>
        <button type="button" data-ics-visit="${v.id}">Outlook / ICS</button>
        ${visitOutlookUrl(plant,v)?`<a href="${esc(visitOutlookUrl(plant,v))}" target="_blank" rel="noopener">Outlook Web</a>`:""}
        <button type="button" class="danger-link" data-delete-visit="${v.id}">Löschen</button>
      </div>
    </article>`).join("");
}
function renderVisits(plant){
  const now=Date.now();
  const visits=[...(plant.visits||[])];
  const upcoming=visits.filter(v=>(isoLocalToDate(v.start)?.getTime()||0)>=now&&v.status!=="done").sort((a,b)=>String(a.start).localeCompare(String(b.start)));
  const history=visits.filter(v=>(isoLocalToDate(v.start)?.getTime()||0)<now||v.status==="done").sort((a,b)=>String(b.start).localeCompare(String(a.start)));
  return `<section class="dashboard-section" data-plant-visit-list>
    <div class="section-heading"><div><h2>Termine & Historie</h2></div>
      <div class="section-actions"><button class="button secondary" id="addVisit" type="button">Termin hinzufügen</button></div>
    </div>
    <h3 class="visit-group-title">Nächste Termine</h3>
    <div class="visits-list">${upcoming.length?renderVisitCards(plant,upcoming):`<div class="empty-panel compact"><p>Keine zukünftigen Termine hinterlegt.</p></div>`}</div>
    <h3 class="visit-group-title">Chronologische Historie</h3>
    <div class="visits-list">${history.length?renderVisitCards(plant,history):`<div class="empty-panel compact"><p>Noch keine vergangenen oder erledigten Termine.</p></div>`}</div>
  </section>`;
}
let visitDraftGuard=null;
window.addEventListener("click",event=>{
  if(!visitDraftGuard||visitDraftGuard())return;
  if(event.target.closest("button,a,summary")){event.preventDefault();event.stopImmediatePropagation();}
},true);
window.addEventListener("change",event=>{
  if(event.target.id==="activePlantSelect"&&visitDraftGuard&&!visitDraftGuard()){
    event.target.value=activePlantId;event.stopImmediatePropagation();
  }
},true);
window.addEventListener("beforeunload",event=>{
  if(visitDraftGuard&&!visitDraftGuard()){event.preventDefault();event.returnValue="";}
});
window.addEventListener("popstate",event=>{
  if(!visitDraftGuard||visitDraftGuard())return;
  event.stopImmediatePropagation();
  history.pushState(currentHistoryNavigationState(),"");
},true);
async function showVisitMode(visitId=null){
  const plant=activePlant();if(!plant)return;
  const now=new Date(),localValue=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  let visit=visitId?(plant.visits||[]).find(v=>v.id===visitId):activeFieldVisit(plant);
  if(!visit){
    visit=normalizeVisit({title:`Besuch ${plant.master.name||"Kläranlage"}`,start:localValue(now),end:localValue(new Date(now.getTime()+60*60*1000)),contact:plant.contacts?.[0]?.name||"",status:"planned",modeStatus:"active",startedAt:new Date().toISOString()});
    if(!await commitPlantOperationAsync(plant,{kind:"visit.create",entry:visit},persistPlants))return;
  }else{
    visit=normalizeVisit(visit);if(visit.modeStatus==="not-started"){visit.modeStatus="active";visit.startedAt=visit.startedAt||new Date().toISOString();}
    if(!await commitPlantOperationAsync(plant,{kind:"visit.update",entry:visit},persistPlants))return;
  }
  const persist=async(options={})=>{
    const before=plant.visits,updated=plant.updatedAt;
    plant.visits=before.map(v=>v.id===visit.id?structuredClone(visit):v);
    plant.updatedAt=new Date().toISOString();
    if(await persistPlants(options))return true;
    plant.visits=before;plant.updatedAt=updated;return false;
  };
  const render=()=>{
    const done=VISIT_CHECKLIST.filter(([key])=>visit.checklist[key]).length;
    setView("plantDashboard");setBreadcrumb(`Anlagen › ${plant.master.name||"Unbenannte Anlage"} › Besuch`);
    appView.innerHTML=`<section class="page-header visit-mode-header"><div><p class="eyebrow">Besuchsmodus</p><h1>${esc(plant.master.name||"Unbenannte Anlage")}</h1><p class="subtitle">${visit.modeStatus==="completed"?"Besuch abgeschlossen":`Gestartet ${formatDateTime(visit.startedAt)}`}</p></div><div class="visit-header-actions"><button class="button secondary" id="leaveVisit" type="button">Zur Anlagenakte</button>${visit.status==="done"&&currentManualCommunicationScope()?`<button class="button secondary" type="button" data-visit-followup="${esc(visit.id)}">Folgeaufgaben</button>`:""}<button class="button primary" id="finishVisit" type="button">${visit.modeStatus==="completed"?"Besuch wieder öffnen":"Besuch beenden"}</button></div></section>
    <section class="visit-overview"><article><span>Fortschritt</span><strong>${done}/${VISIT_CHECKLIST.length}</strong><div class="visit-progress large"><span style="width:${Math.round(done/VISIT_CHECKLIST.length*100)}%"></span></div></article><article><span>Ansprechpartner</span><strong>${esc(visit.contact||"Nicht gewählt")}</strong></article><article><span>Beginn</span><strong>${formatDateTime(visit.startedAt||visit.start)}</strong></article></section>
    <div class="visit-workspace" data-visit-id="${esc(visit.id)}">
      <section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Bedarfsermittlung</p><h2>Anlagenrundgang</h2><p class="form-note">Beobachtungen aufnehmen, ohne eine Ursache vorwegzunehmen. Nur tatsächlich geprüfte Bereiche bewerten.</p></div></div><div class="form-grid">${selectField("vw.status","Gesamteindruck beim Rundgang",visit.walkthrough.status,[["","Noch nicht beurteilt"],["normal","Unauffällig"],["attention","Auffälligkeiten"],["critical","Akute Störung / Havarie"],["limited","Nicht oder nur teilweise möglich"]])}<div class="span-2 check-grid">${VISIT_SYMPTOMS.map(([id,label])=>checkboxField(`vw.symptom.${id}`,label,visit.walkthrough.symptoms.includes(id))).join("")}</div>${field("vw.since","Seit wann besteht die Auffälligkeit?",visit.walkthrough.since)}<label class="field-label span-2">Bisherige Maßnahmen / Wirkung<textarea name="vw.measures">${esc(visit.walkthrough.measures)}</textarea></label><label class="field-label span-2">Beobachtungen / Hinweise<textarea name="vw.notes">${esc(visit.walkthrough.notes)}</textarea></label><p class="form-note span-2">Bei akuter Störung oder Havarie: zuständiges Betriebspersonal informieren, örtliche Sicherheitsvorgaben beachten. Keine automatische Dosierempfehlung.</p></div></section>
      <section class="visit-panel"><div class="section-heading"><div><p class="eyebrow">Rundgang</p><h2>Besuchscheckliste</h2></div></div><div class="visit-checklist">${VISIT_CHECKLIST.map(([key,label])=>`<label><input type="checkbox" data-check="${key}" ${visit.checklist[key]?"checked":""}><span>${label}</span></label>`).join("")}</div></section>
      <section class="visit-panel"><div class="section-heading"><div><p class="eyebrow">Messwerte</p><h2>Vor-Ort-Werte</h2></div></div><div class="form-grid visit-measurements">${field("vm.flow","Abwasserzufluss [m³/d]",visit.measurements.flow,"number")}${field("vm.pOut","Pges Ablauf [mg/l]",visit.measurements.pOut,"number")}${field("vm.nh4Out","NH₄-N Ablauf [mg/l]",visit.measurements.nh4Out,"number")}${field("vm.cakeTs","Trockenrückstand entwässerter Schlamm (TRentw) [%]",visit.measurements.cakeTs,"number")}${field("vm.polymer","Flockungsmittel [kg WS/Mg TS]",visit.measurements.polymer,"number")}<label class="field-label">Weitere Messwerte<textarea name="vm.custom">${esc(visit.measurements.custom)}</textarea></label></div><button class="button secondary" id="saveMeasurements" type="button">Messwerte speichern</button></section>
      ${renderVisitTrials(visit.trials,products.filter(p=>p.productType==="chemical"||isChemicalProduct(p)),plant.parameters?.sludgeAge||"")}
      <section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Besuchsbericht</p><h2>Strukturierte Dokumentation</h2><p class="form-note">Diese Angaben bilden den späteren OneNote-Ersatz und bleiben auswertbar.</p></div></div><div class="form-grid">
        <label class="field-label span-2">Ausgangssituation<textarea name="vr.initialSituation">${esc(visit.initialSituation)}</textarea></label>
        <label class="field-label span-2">Durchgeführte Tätigkeiten<textarea name="vr.workPerformed">${esc(visit.workPerformed)}</textarea></label>
        <label class="field-label">Änderungen an Chemie / Produkt<textarea name="vr.chemistryChanges">${esc(visit.chemistryChanges)}</textarea></label>
        <label class="field-label">Änderungen an Einstellungen / Maschine<textarea name="vr.settingChanges">${esc(visit.settingChanges)}</textarea></label>
        <label class="field-label span-2">Ergebnis<textarea name="vr.result">${esc(visit.result)}</textarea></label>
        <label class="field-label">Empfehlung<textarea name="vr.recommendation">${esc(visit.recommendation)}</textarea></label>
        <label class="field-label">Offene Punkte / nächste Schritte<textarea name="vr.nextSteps">${esc(visit.nextSteps)}</textarea></label>
      </div><button class="button secondary" id="saveVisitReport" type="button">Besuchsbericht speichern</button></section>
      <section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Vorher / Nachher</p><h2>Vergleich der Optimierung</h2><p class="form-note">Optional; Produkte, Dosierung, Kosten und Ergebnisqualität direkt gegenüberstellen.</p></div></div><div class="form-grid">
        ${field("vc.beforeProduct","Produkt vorher",visit.comparison.beforeProduct)}${field("vc.afterProduct","Produkt nachher",visit.comparison.afterProduct)}
        ${field("vc.beforeDose","Dosierung vorher",visit.comparison.beforeDose)}${field("vc.afterDose","Dosierung nachher",visit.comparison.afterDose)}
        ${field("vc.beforeCost","Kosten vorher",visit.comparison.beforeCost)}${field("vc.afterCost","Kosten nachher",visit.comparison.afterCost)}
        <label class="field-label">Ergebnisqualität vorher<textarea name="vc.beforeQuality">${esc(visit.comparison.beforeQuality)}</textarea></label>
        <label class="field-label">Ergebnisqualität nachher<textarea name="vc.afterQuality">${esc(visit.comparison.afterQuality)}</textarea></label>
      </div><button class="button secondary" id="saveVisitComparison" type="button">Vergleich speichern</button></section>
      <section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Heute aufgefallen</p><h2>Auffälligkeiten und Aufgaben</h2></div></div><form id="findingForm" class="finding-entry"><select name="severity"><option value="info">Hinweis</option><option value="warning">Beobachten</option><option value="critical">Handlungsbedarf</option><option value="task">Aufgabe</option></select><input name="text" required placeholder="Beobachtung oder Aufgabe eintragen"><button class="button primary" type="submit">Hinzufügen</button></form><div class="finding-list">${visit.findings.length?visit.findings.map(f=>`<article class="finding-item ${esc(f.severity)}"><div><span>${f.severity==="critical"?"Handlungsbedarf":f.severity==="warning"?"Beobachten":f.severity==="task"?"Aufgabe":"Hinweis"}</span><p>${esc(f.text)}</p><small>${formatDateTime(f.createdAt)}</small></div><button type="button" data-remove-finding="${f.id}" aria-label="Eintrag löschen">×</button></article>`).join(""):`<p class="muted-small">Noch keine Auffälligkeiten dokumentiert.</p>`}</div></section>
      <section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Fotos</p><h2>Fotodokumentation</h2></div><label class="button secondary file-label-inline">Fotos hinzufügen<input id="visitPhotoInput" type="file" accept="image/*" capture="environment" multiple></label></div><p class="muted-small">Fotos werden ausschließlich lokal in dieser App gespeichert. Maximal 6 Fotos pro Besuch.</p><div class="visit-photo-grid">${visit.photos.length?visit.photos.map(ph=>`<figure><img src="${ph.dataUrl}" alt="Besuchsfoto"><figcaption>${esc(ph.name||"Foto")}<button type="button" data-remove-photo="${ph.id}">Löschen</button></figcaption></figure>`).join(""):`<div class="empty-panel compact"><p>Noch keine Fotos hinterlegt.</p></div>`}</div></section>
      <section class="visit-panel span-full"><div class="section-heading"><div><p class="eyebrow">Zusammenfassung</p><h2>Besuchsnotiz</h2></div></div><textarea id="visitSummary" rows="6" placeholder="Gespräch, Empfehlungen, nächste Schritte …">${esc(visit.summary||visit.notes||"")}</textarea><button class="button secondary" id="saveVisitSummary" type="button">Notiz speichern</button></section>
    </div><p id="visitDraftStatus" role="status" aria-live="polite" class="form-note">Eingaben werden lokal zwischengespeichert.</p>`;
    enableDecimalInputs(appView);
    const workspace=appView.querySelector(".visit-workspace");
    const status=appView.querySelector("#visitDraftStatus");
    let failed=false,pending=false,queued=false;
    updateTrialResults(workspace,visit.trials);
    const saveDraft=async()=>{
      if(!workspace.isConnected)return true;
      if(pending){queued=true;return false;}
      status.textContent="Wird gespeichert …";
      pending=true;
      for(const key of ["flow","pOut","nh4Out","cakeTs","polymer","custom"]){const el=workspace.querySelector(`[name="vm.${key}"]`);if(el)visit.measurements[key]=el.value;}
      for(const key of ["initialSituation","workPerformed","chemistryChanges","settingChanges","result","recommendation","nextSteps"]){const el=workspace.querySelector(`[name="vr.${key}"]`);if(el)visit[key]=el.value;}
      for(const key of ["beforeProduct","afterProduct","beforeDose","afterDose","beforeCost","afterCost","beforeQuality","afterQuality"]){const el=workspace.querySelector(`[name="vc.${key}"]`);if(el)visit.comparison[key]=el.value;}
      for(const key of ["status","since","measures","notes"]){const el=workspace.querySelector(`[name="vw.${key}"]`);if(el)visit.walkthrough[key]=el.value;}
      visit.walkthrough.symptoms=VISIT_SYMPTOMS.filter(([id])=>workspace.querySelector(`[name="vw.symptom.${id}"]`)?.checked).map(([id])=>id);
      visit.trials=readVisitTrials(workspace,visit.trials);
      updateTrialResults(workspace,visit.trials);
      visit.summary=workspace.querySelector("#visitSummary")?.value??visit.summary;visit.notes=visit.summary;
      failed=!await persist({quiet:true,refreshSelector:false});
      pending=false;
      if(queued){queued=false;return saveDraft();}
      status.textContent=failed?"Nicht gespeichert – bitte freien Speicher prüfen. Eingaben bleiben bis zum erfolgreichen Speichern geöffnet.":"Lokal gespeichert";
      status.classList.toggle("warning",failed);
      return !failed;
    };
    const isDraftField=el=>el?.matches?.("[name^=\x27vm.\x27],[name^=\x27vr.\x27],[name^=\x27vc.\x27],[name^=\x27vw.\x27],[name^=\x27vt.\x27],#visitSummary");
    workspace.addEventListener("input",event=>{if(isDraftField(event.target))saveDraft();});
    workspace.addEventListener("change",event=>{if(isDraftField(event.target))saveDraft();});
    visitDraftGuard=()=>!workspace.isConnected||(!pending&&!failed);
    $("#leaveVisit").onclick=()=>{if(!pending&&!failed){showPlantDashboard("overview");return;}if(!pending)void saveDraft().then(ok=>{if(ok)showPlantDashboard("overview");});};
    const openVisitFollowUps=()=>{
      const source=plant.visits.find(x=>x.id===visit.id&&x.status==="done");
      if(!source||pending||failed)return;
      showCompletionFollowUpDialog({plant,sourceType:"visit",source,onClose:()=>{
        // Keep the editable visit clone synchronized with the saved outcome.
        if(plant.visits.includes(source))visit.completionOutcome=source.completionOutcome;
      }});
    };
    $("[data-visit-followup]")?.addEventListener("click",openVisitFollowUps);
    $("#finishVisit").onclick=async ()=>{if(pending)return;const wasDone=visit.status==="done";visit.modeStatus=visit.modeStatus==="completed"?"active":"completed";visit.status=visit.modeStatus==="completed"?"done":"planned";visit.completedAt=visit.modeStatus==="completed"?new Date().toISOString():"";if(!await persist())return;render();if(visit.status==="done"&&!wasDone)openVisitFollowUps();};
    $$('[data-check]').forEach(el=>el.onchange=async ()=>{if(pending)return;visit.checklist[el.dataset.check]=el.checked;if(await persist())render();});
    $("#saveMeasurements").onclick=async ()=>{for(const key of ["flow","pOut","nh4Out","cakeTs","polymer","custom"]){const el=appView.querySelector(`[name="vm.${key}"]`);visit.measurements[key]=el?.value||"";}visit.checklist.measurements=true;if(await persist())render();};
    $("#saveVisitReport").onclick=async ()=>{for(const key of ["initialSituation","workPerformed","chemistryChanges","settingChanges","result","recommendation","nextSteps"]){visit[key]=appView.querySelector(`[name="vr.${key}"]`)?.value.trim()||"";}if(await persist())alert("Besuchsbericht gespeichert.");};
    $("#saveVisitComparison").onclick=async ()=>{for(const key of ["beforeProduct","afterProduct","beforeDose","afterDose","beforeCost","afterCost","beforeQuality","afterQuality"]){visit.comparison[key]=appView.querySelector(`[name="vc.${key}"]`)?.value.trim()||"";}if(await persist())alert("Vorher-/Nachher-Vergleich gespeichert.");};
    $("#findingForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.currentTarget),text=String(fd.get("text")||"").trim();if(!text)return;const severity=fd.get("severity")||"info";visit.findings.unshift({id:makeId(),severity,text,createdAt:new Date().toISOString(),resolved:false});if(severity==="task"){visit.checklist.tasks=true;plant.actions=[...(plant.actions||[]),{id:makeId(),title:text,status:"open",priority:"normal",dueDate:"",component:"Besuch",sourceVisitId:visit.id,createdAt:new Date().toISOString(),completedAt:"",autoGenerated:false,followUpType:"",followUpSourceId:"",taskType:"general",contactName:visit.contact||""}];}if(await persist())render();};
    $$('[data-remove-finding]').forEach(b=>b.onclick=async ()=>{visit.findings=visit.findings.filter(f=>f.id!==b.dataset.removeFinding);if(await persist())render();});
    $("#saveVisitSummary").onclick=async ()=>{visit.summary=$("#visitSummary").value.trim();visit.notes=visit.summary;if(await persist())alert("Besuchsnotiz gespeichert.");};
    $("#visitPhotoInput").onchange=async e=>{const files=[...e.target.files].slice(0,Math.max(0,6-visit.photos.length));for(const file of files){if(file.size>1500000){alert(`${file.name}: Foto ist größer als 1,5 MB und wurde nicht gespeichert.`);continue;}const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});visit.photos.push({id:makeId(),name:file.name,createdAt:new Date().toISOString(),dataUrl});}if(files.length)visit.checklist.photos=true;if(await persist())render();};
    $$('[data-remove-photo]').forEach(b=>b.onclick=async ()=>{visit.photos=visit.photos.filter(ph=>ph.id!==b.dataset.removePhoto);if(!visit.photos.length)visit.checklist.photos=false;if(await persist())render();});
  };
  render();
}

function showDewateringForm(){
  const plant=activePlant();if(!plant)return showPlantForm();
  const d=dewateringDefaults(plant.sludgeDewatering||{});
  setView("plantDashboard");setBreadcrumb(`Anlagen › ${plant.master.name||"Unbenannte Anlage"} › Schlammentwässerung`);
  appView.innerHTML=`<form id="dewateringForm" class="record-form"><section class="page-header"><div><p class="eyebrow">Technikakte</p><h1>Schlammentwässerung</h1><p class="subtitle">${esc(plant.master.name||"")}</p></div></section><section class="form-section"><div class="toggle-panel">${checkboxField("enabled","Schlammentwässerung vorhanden",d.enabled)}</div><div class="form-grid" id="standaloneDewateringFields">${selectField("status","Betriebsstatus",d.status,[["active","In Betrieb"],["inactive","Außer Betrieb"],["reserve","Reserve"],["planned","Geplant"]])}${selectField("process","Verfahren",d.process,[["screw-press","Schneckenpresse"],["belt-press","Siebbandpresse"],["filter-press","Kammerfilterpresse"],["centrifuge","Zentrifuge"],["mobile","Mobile Entwässerung"],["dryingBed","Trockenbeet"],["other","Sonstiges"]])}${field("manufacturer","Hersteller",d.manufacturer)}${field("model","Typ / Modell",d.model)}${field("year","Baujahr",d.year,"number")}${field("unitCount","Anzahl Aggregate",d.unitCount,"number")}${selectField("operationMode","Betriebsweise",d.operationMode,[["continuous","Kontinuierlich"],["batch","Chargenweise"],["mobile","Mobil / extern"]])}${field("throughputM3h","Schlammvolumenstrom [m³/h]",d.throughputM3h,"number")}${field("inletTsPercent","Trockenrückstand Zulauf (TR) [%]",d.inletTsPercent,"number")}${field("outletTsPercent","Trockenrückstand entwässerter Schlamm (TRentw) [%]",d.outletTsPercent,"number")}${field("polymerKgPerTds","Flockungsmittel [kg WS/Mg TS]",d.polymerKgPerTds,"number")}${field("operatingHours","Betriebsstunden [h/a]",d.operatingHours,"number")}${field("sludgeQuantity","Schlammmenge",d.sludgeQuantity)}${field("filtrateRouting","Filtrat-/Zentratführung",d.filtrateRouting)}<div class="span-2 check-grid">${checkboxField("polymerStation","Flockungsmittelstation",d.polymerStation)}${checkboxField("feedPump","Beschickungspumpe",d.feedPump)}${checkboxField("conveyor","Fördertechnik",d.conveyor)}${checkboxField("container","Schlammcontainer",d.container)}</div><label class="field-label span-2">Bemerkungen<textarea name="notes">${esc(d.notes)}</textarea></label></div></section><div class="sticky-form-actions"><button type="button" class="button secondary" id="cancelTechnical">Abbrechen</button><button type="submit" class="button primary">Speichern</button></div></form>`;
  guardPlantForm($("#dewateringForm"));
  enableDecimalInputs(appView);$("#cancelTechnical").onclick=showPlantDashboard;
  $("#dewateringForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),out=dewateringDefaults(plant.sludgeDewatering||{});for(const k of Object.keys(out)){if(!form.elements.namedItem(k))continue;out[k]=typeof out[k]==="boolean"?fd.has(k):(fd.get(k)||"");}const before=plant.sludgeDewatering,updated=plant.updatedAt;plant.sludgeDewatering=out;plant.updatedAt=new Date().toISOString();if(await persistPlants()){plantFormGuard.dirty=false;showPlantDashboard();}else{plant.sludgeDewatering=before;plant.updatedAt=updated;}};
}
function showDosingForm(){
  const plant=activePlant();if(!plant)return showPlantForm();let items=(plant.dosingSystems||[]).map(dosingDefaults);
  setView("plantDashboard");setBreadcrumb(`Anlagen › ${plant.master.name||"Unbenannte Anlage"} › Dosiertechnik`);
  appView.innerHTML=`<form id="dosingForm" class="record-form"><section class="page-header"><div><p class="eyebrow">Technikakte</p><h1>Dosiertechnik</h1><p class="subtitle">Dosierstationen unabhängig von Tankanlagen verwalten.</p></div><button type="button" class="button secondary" id="addStandaloneDosing">Dosierstation hinzufügen</button></section><div id="standaloneDosingEditor" class="dosing-editor"></div><div class="sticky-form-actions"><button type="button" class="button secondary" id="cancelTechnical">Abbrechen</button><button type="submit" class="button primary">Speichern</button></div></form>`;
  const form=$("#dosingForm"),editor=$("#standaloneDosingEditor");
  guardPlantForm(form);
  const sync=()=>{items=items.map((cur,i)=>{const out=dosingDefaults(cur);for(const k of Object.keys(out)){if(k==="id")continue;const el=form.elements.namedItem(`d.${i}.${k}`);if(el)out[k]=typeof out[k]==="boolean"?el.checked:el.value;}return out;});};
  const render=()=>{editor.innerHTML=items.length?items.map((d,i)=>`<section class="form-section"><div class="section-heading"><h2>${esc(d.name||`Dosierstation ${i+1}`)}</h2><button type="button" class="danger-link" data-remove-dose="${i}">Entfernen</button></div><div class="form-grid">${field(`d.${i}.name`,`Bezeichnung`,d.name)}${selectField(`d.${i}.purpose`,`Verwendungszweck`,d.purpose,[["polymer","Polymer"],["precipitant","Fällmittel"],["carbon","Kohlenstoffquelle"],["neutralization","Neutralisationsmittel"],["defoamer","Entschäumer"],["other","Sonstiges"]])}${selectField(`d.${i}.status`,`Betriebsstatus`,d.status,[["active","In Betrieb"],["inactive","Außer Betrieb"],["reserve","Reserve"],["planned","Geplant"]])}${field(`d.${i}.location`,`Einbauort`,d.location)}${field(`d.${i}.stationManufacturer`,`Hersteller`,d.stationManufacturer)}${field(`d.${i}.stationModel`,`Typ`,d.stationModel)}${field(`d.${i}.stationYear`,`Baujahr`,d.stationYear,"number")}${selectField(`d.${i}.pumpType`,`Pumpenart`,d.pumpType,[["diaphragm","Membrandosierpumpe"],["hose","Schlauchpumpe"],["progressive-cavity","Exzenterschneckenpumpe"],["piston","Kolbenpumpe"],["other","Sonstige"]])}${field(`d.${i}.pumpCount`,`Anzahl Pumpen`,d.pumpCount,"number")}${field(`d.${i}.capacityLh`,`Förderleistung [l/h]`,d.capacityLh,"number")}${field(`d.${i}.maxPressureBar`,`Maximaldruck [bar]`,d.maxPressureBar,"number")}${selectField(`d.${i}.controlMode`,`Betriebsweise`,d.controlMode,[["constant","Konstant"],["flow-proportional","Durchflussproportional"],["measured-value","Messwertgeführt"],["manual","Manuell"]])}${field(`d.${i}.productName`,`Produktname`,d.productName)}${field(`d.${i}.activeIngredient`,`Wirkstoff`,d.activeIngredient)}${field(`d.${i}.concentrationPercent`,`Konzentration [%]`,d.concentrationPercent,"number")}${field(`d.${i}.consumption`,`Verbrauch`,d.consumption)}<div class="span-2 check-grid">${checkboxField(`d.${i}.standbyPump`,`Reservepumpe`,d.standbyPump)}${checkboxField(`d.${i}.automaticChangeover`,`Automatische Umschaltung`,d.automaticChangeover)}${checkboxField(`d.${i}.flowMeter`,`Durchflussmesser`,d.flowMeter)}${checkboxField(`d.${i}.dryRunProtection`,`Trockenlaufschutz`,d.dryRunProtection)}${checkboxField(`d.${i}.plcConnected`,`SPS-Anbindung`,d.plcConnected)}${checkboxField(`d.${i}.remoteAlarm`,`Fern-/Störmeldung`,d.remoteAlarm)}</div><label class="field-label span-2">Bemerkungen<textarea name="d.${i}.notes">${esc(d.notes)}</textarea></label></div></section>`).join(""):`<div class="empty-panel"><p>Noch keine Dosierstation angelegt.</p></div>`;editor.querySelectorAll('[data-remove-dose]').forEach(b=>b.onclick=()=>{sync();items.splice(Number(b.dataset.removeDose),1);render();});enableDecimalInputs(editor);};
  render();$("#addStandaloneDosing").onclick=()=>{sync();items.push(dosingDefaults({name:`Dosierstation ${items.length+1}`}));render();};$("#cancelTechnical").onclick=showPlantDashboard;form.onsubmit=async e=>{e.preventDefault();sync();const before=plant.dosingSystems,updated=plant.updatedAt;plant.dosingSystems=items;plant.updatedAt=new Date().toISOString();if(await persistPlants()){plantFormGuard.dirty=false;showPlantDashboard();}else{plant.dosingSystems=before;plant.updatedAt=updated;}};
}
function showTankForm(){
  const plant=activePlant();if(!plant)return showPlantForm();let items=(plant.tankSystems||[]).map(tankDefaults);
  setView("plantDashboard");setBreadcrumb(`Anlagen › ${plant.master.name||"Unbenannte Anlage"} › Tankanlagen`);
  appView.innerHTML=`<form id="tankForm" class="record-form"><section class="page-header"><div><p class="eyebrow">Technikakte</p><h1>Tankanlagen</h1><p class="subtitle">Lager-, Tages- und IBC-Tanks separat dokumentieren.</p></div><button type="button" class="button secondary" id="addTank">Tankanlage hinzufügen</button></section><div id="tankEditor" class="dosing-editor"></div><div class="sticky-form-actions"><button type="button" class="button secondary" id="cancelTechnical">Abbrechen</button><button type="submit" class="button primary">Speichern</button></div></form>`;
  const form=$("#tankForm"),editor=$("#tankEditor");
  guardPlantForm(form);
  const sync=()=>{items=items.map((cur,i)=>{const out=tankDefaults(cur);for(const k of Object.keys(out)){if(k==="id")continue;const el=form.elements.namedItem(`t.${i}.${k}`);if(el)out[k]=typeof out[k]==="boolean"?el.checked:el.value;}return out;});};
  const render=()=>{editor.innerHTML=items.length?items.map((t,i)=>`<section class="form-section"><div class="section-heading"><h2>${esc(t.name||`Tankanlage ${i+1}`)}</h2><button type="button" class="danger-link" data-remove-tank="${i}">Entfernen</button></div><div class="form-grid">${field(`t.${i}.name`,`Bezeichnung`,t.name)}${selectField(`t.${i}.status`,`Betriebsstatus`,t.status,[["active","In Betrieb"],["inactive","Außer Betrieb"],["reserve","Reserve"],["planned","Geplant"]])}${field(`t.${i}.location`,`Standort`,t.location)}${selectField(`t.${i}.type`,`Tankart`,t.type,[["storage-tank","Lagertank"],["day-tank","Tagestank"],["ibc","IBC"],["double-wall","Doppelwandtank"],["other","Sonstiges"]])}${field(`t.${i}.manufacturer`,`Hersteller`,t.manufacturer)}${field(`t.${i}.model`,`Typ`,t.model)}${field(`t.${i}.year`,`Baujahr`,t.year,"number")}${field(`t.${i}.volume`,`Volumen [l]`,t.volume,"number")}${field(`t.${i}.material`,`Material`,t.material)}${field(`t.${i}.medium`,`Medium / Produkt`,t.medium)}${field(`t.${i}.lastInspection`,`Letzte Prüfung`,t.lastInspection,"date")}${field(`t.${i}.nextInspection`,`Nächste Prüfung`,t.nextInspection,"date")}<div class="span-2 check-grid">${checkboxField(`t.${i}.doubleWalled`,`Doppelwandig`,t.doubleWalled)}${checkboxField(`t.${i}.bundPresent`,`Auffangwanne`,t.bundPresent)}${checkboxField(`t.${i}.levelMonitoring`,`Füllstandsüberwachung`,t.levelMonitoring)}${checkboxField(`t.${i}.leakageMonitoring`,`Leckageüberwachung`,t.leakageMonitoring)}</div><label class="field-label span-2">Bemerkungen<textarea name="t.${i}.notes">${esc(t.notes)}</textarea></label></div></section>`).join(""):`<div class="empty-panel"><p>Noch keine Tankanlage angelegt.</p></div>`;editor.querySelectorAll('[data-remove-tank]').forEach(b=>b.onclick=()=>{sync();items.splice(Number(b.dataset.removeTank),1);render();});enableDecimalInputs(editor);};
  render();$("#addTank").onclick=()=>{sync();items.push(tankDefaults({name:`Tankanlage ${items.length+1}`}));render();};$("#cancelTechnical").onclick=showPlantDashboard;form.onsubmit=async e=>{e.preventDefault();sync();const before=plant.tankSystems,updated=plant.updatedAt;plant.tankSystems=items;plant.updatedAt=new Date().toISOString();if(await persistPlants()){plantFormGuard.dirty=false;showPlantDashboard();}else{plant.tankSystems=before;plant.updatedAt=updated;}};
}

function plantDiagnostics(plant){
  const items=[];
  const today=new Date(); today.setHours(0,0,0,0);
  (plant.tankSystems||[]).forEach(t=>{
    if(t.nextInspection){
      const d=new Date(`${t.nextInspection}T00:00:00`);
      const days=Math.ceil((d-today)/86400000);
      if(days<0)items.push({level:"red",title:`Tankprüfung überfällig`,text:`${t.name||t.medium||"Tankanlage"}: seit ${Math.abs(days)} Tagen fällig`,component:"Tankanlage"});
      else if(days<=90)items.push({level:"yellow",title:`Tankprüfung steht an`,text:`${t.name||t.medium||"Tankanlage"}: in ${days} Tagen`,component:"Tankanlage"});
    }
    if(t.medium&&!t.bundPresent)items.push({level:"yellow",title:"Auffangwanne prüfen",text:`${t.name||t.medium}: keine Auffangwanne dokumentiert`,component:"Tankanlage"});
  });
  (plant.dosingSystems||[]).forEach(d=>{
    if(d.hazardous&&!d.safetyDataSheetAvailable)items.push({level:"red",title:"Sicherheitsdatenblatt fehlt",text:`${d.name||d.productName||"Dosierstation"}`,component:"Dosiertechnik"});
    if(Number(d.pumpCount||0)===1&&!d.standbyPump)items.push({level:"yellow",title:"Keine Reservepumpe dokumentiert",text:`${d.name||"Dosierstation"}`,component:"Dosiertechnik"});
  });
  const dw=plant.sludgeDewatering||{};
  if(dw.enabled&&(!dw.outletTsPercent||!dw.polymerKgPerTds))items.push({level:"yellow",title:"Entwässerungsdaten unvollständig",text:"Trockenrückstand des entwässerten Schlamms oder Flockungsmittelverbrauch fehlen.",component:"Schlammentwässerung"});
  return items;
}
function openPlantActions(plant){return (plant.actions||[]).filter(a=>a.status!=="done");}
function renderTodayCockpit(plant){
  const primary=plant.contacts?.[0];
  const visits=[...(plant.visits||[])];
  const last=visits.filter(v=>(v.appointmentType||"visit")==="visit"&&(v.modeStatus==="completed"||v.status==="done")).sort((a,b)=>String(b.completedAt||b.start||b.startedAt||"").localeCompare(String(a.completedAt||a.start||a.startedAt||"")))[0];
  const actions=openPlantActions(plant);
  const diagnostics=plantDiagnostics(plant);
  return `<section class="today-cockpit" aria-label="Aktueller Anlagenstatus">
    <div class="today-grid">
      <button type="button" class="today-card ${actions.length?'attention':''}" data-jump-page="tasks"><span>Offene Aufgaben</span><strong>${actions.length}</strong></button>
      <button type="button" class="today-card" data-jump-page="visits"><span>Letzter Besuch</span><strong>${last?formatShortDate(last.completedAt||last.start):"Noch kein Besuch"}</strong></button>
    </div>
    ${diagnostics.length?`<div class="today-alerts">${diagnostics.slice(0,4).map(x=>`<article class="today-alert ${x.level}"><b>${x.level==="red"?"!":"•"}</b><div><strong>${esc(x.title)}</strong><span>${esc(x.text)}</span></div></article>`).join("")}</div>`:""}
    <div class="plant-contact-summary"><svg aria-hidden="true"><use href="#icon-user"/></svg><div><strong>${esc(primary?.name||"Kein Ansprechpartner hinterlegt")}</strong>${primary?.role?`<small>${esc(primary.role)}</small>`:""}</div><button type="button" class="text-button" data-jump-page="record">Kontakte</button></div>
  </section>`;
}
function renderTaskActions(plant,action,{includeCompletion=true}={}){
  const type=action.taskType||"general";
  const canCommunicate=communicationAllowed();
  const phone=canCommunicate?taskPhone(plant,action):"";
  const email=canCommunicate?taskEmail(plant,action):"";
  const buttons=[];
  if(type==="call"){
    if(phone)buttons.push(["call","Anrufen"]);
  }else if(type==="scheduling"){
    if(phone)buttons.push(["call","Anrufen"]);
    if(email)buttons.push(["email","E-Mail"]);
    buttons.push(["schedule","Termin eintragen"]);
  }else if(type==="email"){
    if(email)buttons.push(["email","E-Mail schreiben"]);
  }else if(type==="followup"){
    if(phone)buttons.push(["call","Anrufen"]);
    if(email)buttons.push(["email","E-Mail"]);
  }else if(type==="review"){
    buttons.push(["review","Prüfen"]);
  }else if(type==="technical"){
    buttons.push(["technical","Anlage öffnen"]);
  }else if(type==="commercial"){
    buttons.push(["commercial","Anlage öffnen"]);
  }else{
    buttons.push(["open","Anlage öffnen"]);
  }
  const html=buttons.map(([act,label],i)=>`<button type="button" class="${i===0?"task-primary-action":""}" data-task-action="${act}">${label}</button>`).join("");
  const done=action.status==="done";
  return html+(includeCompletion?`<button type="button" data-toggle-action="${esc(action.id)}">${done?"Wieder öffnen":"Erledigt"}</button>`:"");
}
function renderTaskCard(plant,action){
  const meta=taskTypeMeta(action.taskType);
  const done=action.status==="done";
  return `<article class="action-item task-type-${action.taskType||"general"} ${done?"done":""} ${action.priority==="high"?"high":""}" data-action-id="${action.id}" data-plant-id="${plant.id}">
    <div class="task-type-badge"><span class="task-type-icon">${meta.icon}</span>${esc(meta.label)}</div>
    <div class="task-content">
      <strong>${esc(action.title)}</strong>
      ${done?`<span class="task-status-label">✓ Erledigt</span>`:""}
      <div class="task-meta">
        ${action.contactName?`<span class="task-contact">${esc(action.contactName)}</span>`:""}
        ${action.component?`<span>${esc(action.component)}</span>`:""}
        ${action.dueDate?`<span>Fällig ${new Date(action.dueDate+'T00:00:00').toLocaleDateString('de-DE')}</span>`:""}
      </div>
    </div>
    <div class="task-actions">${renderTaskActions(plant,action)}<button type="button" class="action-delete" data-delete-action="${action.id}" aria-label="Aufgabe löschen">×</button></div>
  </article>`;
}
function bindTaskActions(){
  $$('[data-action-id]').forEach(card=>{
    const plant=plants.find(p=>p.id===card.dataset.plantId);
    const action=plant&&(plant.actions||[]).find(a=>a.id===card.dataset.actionId);
    if(!plant||!action)return;
    card.querySelectorAll('[data-task-action]').forEach(button=>{
      button.onclick=()=>{
        const act=button.dataset.taskAction;
        if(act==="call"){
          const phone=taskPhone(plant,action);
          if(phone&&addCommunicationEntry(plant,{type:"phone",title:"Anruf gestartet",recipient:normalizeTel(phone),note:action.contactName||action.title||""}))window.location.href=`tel:${normalizeTel(phone)}`;
        }else if(act==="email"){
          const email=taskEmail(plant,action);
          if(email){
            const subject=encodeURIComponent(action.title||"Rückmeldung");
            const bodyLines=[plant.master.name||"",action.title||""].filter(Boolean);
            const body=bodyLines.length?`&body=${encodeURIComponent(bodyLines.join("\n"))}`:"";
            if(addCommunicationEntry(plant,{type:"mail",title:"E-Mail geöffnet",recipient:email,subject:action.title||"Rückmeldung",note:action.contactName||""}))window.location.href=`mailto:${encodeURIComponent(email)}?subject=${subject}${body}`;
          }
        }else if(act==="schedule"){
          if(!selectPlantForNavigation(plant.id))return;
          showVisitForm(null,{
            appointmentType:"visit",
            title:action.title||"Termin",
            purpose:`Folgetermin zu: ${action.title||"Aufgabe"}`,
            contact:action.contactName||plant.contacts?.[0]?.name||""
          });
        }else if(act==="review"){
          if(selectPlantForNavigation(plant.id))showPlantDashboard("overview");
        }else if(act==="technical"){
          if(selectPlantForNavigation(plant.id))showPlantDashboard("technology");
        }else if(act==="commercial"){
          if(selectPlantForNavigation(plant.id))showPlantDashboard("sales");
        }else if(act==="open"){
          if(selectPlantForNavigation(plant.id))showPlantDashboard("overview");
        }
      };
    });
  });
}
function renderActionCenter(plant){
  const actions=[...(plant.actions||[])].sort((a,b)=>(a.status==="done")-(b.status==="done")||String(b.createdAt).localeCompare(String(a.createdAt)));
  return `<section class="dashboard-section action-center"><div class="section-heading"><div><h2>Aufgaben & Vorgänge</h2></div></div>
    <details class="plant-overview-detail"><summary>Neue Aufgabe anlegen</summary><form id="quickActionForm" class="quick-action-form">
      <select name="taskType"><option value="general">Allgemeine Aufgabe</option><option value="call">Anruf</option><option value="scheduling">Termin vereinbaren</option><option value="email">E-Mail</option><option value="followup">Nachfassen</option><option value="review">Kontrolle</option><option value="technical">Technische Maßnahme</option><option value="commercial">Angebot / Bestellung</option><option value="spare-part">Ersatzteil</option></select>
      <input name="title" required placeholder="Neue Aufgabe, z. B. Polymeroptimierung durchführen">
      <select name="contactName"><option value="">Kein Ansprechpartner</option>${(plant.contacts||[]).map(c=>`<option value="${esc(c.name)}">${esc(c.name)}</option>`).join("")}</select>
      <select name="priority"><option value="normal">Normal</option><option value="high">Hoch</option></select>
      <input name="dueDate" type="date">
      <button class="button primary" type="submit">Aufgabe anlegen</button>
    </form></details>
    <h3 class="record-subheading">Offene Aufgaben</h3><div class="action-list">${actions.filter(a=>a.status!=="done").map(a=>renderTaskCard(plant,a)).join("")||'<p class="form-note">Keine offenen Aufgaben.</p>'}</div>
    <details class="plant-overview-detail"><summary>Abgeschlossene Aufgaben (${actions.filter(a=>a.status==="done").length})</summary><div class="action-list">${actions.filter(a=>a.status==="done").map(a=>renderTaskCard(plant,a)).join("")||'<p class="form-note">Keine abgeschlossenen Aufgaben.</p>'}</div></details>
  </section>`;
}
let globalTaskFilter="open";
let globalTaskQuery="";

function renderGlobalTasksPage(){
  const entries=taskEntries(scopedPlants(),calendarDateKey(new Date()));
  const labels=[["open","Offen"],["today","Heute"],["overdue","Überfällig"],["done","Erledigt"]];
  const available=scopedPlants().sort((a,b)=>String(a.master?.name||"").localeCompare(String(b.master?.name||""),"de"));
  appView.innerHTML=`<section class="task-workspace">
    <div class="task-page-heading"><h1>Aufgaben</h1><button type="button" class="button primary" id="newGlobalTask" ${available.length?"":"disabled"} aria-expanded="false" aria-controls="globalTaskEditor">+ Aufgabe</button></div>
    <form id="globalTaskEditor" class="task-editor" hidden>
      <label class="field-label">Anlage<select name="plantId" required>${available.map(p=>`<option value="${esc(p.id)}" ${p.id===activePlantId?"selected":""}>${esc(p.master?.name||"Unbenannte Anlage")}</option>`).join("")}</select></label>
      <label class="field-label">Aufgabe<input name="title" required placeholder="Was ist zu erledigen?"></label>
      <div class="task-editor-grid">
        <label class="field-label">Fällig am<input type="date" name="dueDate" value="${calendarDateKey(new Date())}"></label>
        <label class="field-label">Priorität<select name="priority"><option value="normal">Normal</option><option value="high">Hoch</option></select></label>
        <label class="field-label">Art<select name="taskType">${Object.entries(TASK_TYPES).map(([key,meta])=>`<option value="${key}">${esc(meta.label)}</option>`).join("")}</select></label>
        <label class="field-label">Ansprechpartner<select name="contactName"></select></label>
      </div>
      <div class="task-editor-actions"><button type="button" class="button secondary" id="cancelGlobalTask">Abbrechen</button><button type="submit" class="button primary">Speichern</button></div>
    </form>
    ${regionSelector()}
    <div class="task-filter-bar" role="group" aria-label="Aufgaben filtern">${labels.map(([key,label])=>`<button type="button" data-task-filter="${key}" aria-pressed="${globalTaskFilter===key}"><strong>${filterTaskEntries(entries,key).length}</strong><span>${label}</span></button>`).join("")}</div>
    <input id="globalTaskSearch" type="search" aria-label="Aufgaben suchen" placeholder="Aufgabe oder Anlage suchen" value="${esc(globalTaskQuery)}">
    <div id="globalTaskResults" class="global-task-list"></div>
  </section>`;
  bindRegionFilter(renderGlobalTasksPage);
  const form=$("#globalTaskEditor");
  const toggleEditor=open=>{form.hidden=!open;$("#plantStateFilter").disabled=open;$("#newGlobalTask").setAttribute("aria-expanded",String(open));if(open)form.elements.title.focus();};
  const setContacts=()=>{
    const plant=available.find(p=>p.id===form.elements.plantId.value);
    form.elements.contactName.innerHTML='<option value="">Nicht ausgewählt</option>'+(plant?.contacts||[]).map(c=>`<option value="${esc(c.name)}">${esc(c.name)}</option>`).join("");
  };
  setContacts();
  form.elements.plantId.onchange=setContacts;
  $("#newGlobalTask").onclick=()=>toggleEditor(form.hidden);
  $("#cancelGlobalTask").onclick=()=>{form.reset();setContacts();toggleEditor(false);};
  form.onsubmit=async e=>{
    e.preventDefault();
    const fd=new FormData(form),plant=available.find(p=>p.id===fd.get("plantId")),title=String(fd.get("title")||"").trim();
    if(!plant||!title)return;
    if(!await commitPlantOperationAsync(plant,{kind:"task.create",entry:{...Object.fromEntries(fd),id:makeId(),title}},persistPlants))return;
    globalTaskFilter="open";globalTaskQuery="";renderGlobalTasksPage();
  };
  const render=()=>{
    const filtered=filterTaskEntries(entries,globalTaskFilter,globalTaskQuery);
    const groups=[["overdue","Überfällig"],["today","Heute"],["upcoming","Demnächst"],["undated","Ohne Fälligkeit"],["done","Erledigt"]];
    $("#globalTaskResults").innerHTML=filtered.length?groups.map(([key,label])=>{
      const items=filtered.filter(item=>item.bucket===key);
      return items.length?`<h2 class="task-group-heading">${label} <small>${items.length}</small></h2>${items.map(({plant,action})=>renderGlobalTaskCard(plant,action,key)).join("")}`:"";
    }).join(""):`<div class="empty-panel"><p>${globalTaskQuery?"Keine passenden Aufgaben.":globalTaskFilter==="done"?"Keine erledigten Aufgaben.":"Keine Aufgaben in dieser Ansicht."}</p></div>`;
    bindTaskActions();
    $$('[data-global-open-plant]').forEach(b=>b.onclick=()=>{if(selectPlantForNavigation(b.dataset.globalOpenPlant))showPlantDashboard("tasks");});
    $$('[data-toggle-action]').forEach(b=>b.onclick=async ()=>{
      const card=b.closest('[data-plant-id]'),p=plants.find(x=>x.id===card?.dataset.plantId);
      const a=p&&(p.actions||[]).find(x=>x.id===b.dataset.toggleAction);
      if(!p||!a)return;
      const wasDone=a.status==="done";
      if(!await commitPlantOperationAsync(p,{kind:"task.toggle",id:a.id},persistPlants))return;
      renderGlobalTasksPage();
      if(!wasDone)showCompletionFollowUpDialog({plant:p,sourceType:"task",source:p.actions.find(x=>x.id===a.id)});
    });
  };
  $$('[data-task-filter]').forEach(b=>b.onclick=()=>{
    globalTaskFilter=b.dataset.taskFilter;
    $$('[data-task-filter]').forEach(item=>item.setAttribute("aria-pressed",String(item===b)));
    render();
  });
  $("#globalTaskSearch").oninput=e=>{globalTaskQuery=e.target.value;render();};
  render();
}

function renderGlobalTaskCard(plant,action,bucket){
  const meta=taskTypeMeta(action.taskType),done=action.status==="done";
  return `<article class="global-task-card task-type-${esc(action.taskType||"general")} ${action.priority==="high"?"high":""} ${bucket==="overdue"?"is-overdue":""}" data-action-id="${esc(action.id)}" data-plant-id="${esc(plant.id)}">
    <div class="task-content">
      <span>${esc(plant.master?.name||"Kläranlage")}</span>
      <strong>${esc(action.title)}</strong>
      <div class="task-meta">
        <span>${esc(meta.label)}</span>
        ${action.priority==="high"?'<span class="task-urgent">Hohe Priorität</span>':""}
        ${action.dueDate?`<span>Fällig: ${esc(formatShortDate(action.dueDate))}</span>`:""}
        ${action.contactName?`<span>${esc(action.contactName)}</span>`:""}
      </div>
    </div>
    <div class="task-card-controls">
      <button type="button" class="task-complete" data-toggle-action="${esc(action.id)}">${done?"Wieder öffnen":"Erledigt"}</button>
      <details class="task-card-details"><summary aria-label="Weitere Aktionen">Weitere Aktionen</summary>
        <div class="global-task-actions">${done?"":renderTaskActions(plant,action,{includeCompletion:false})}<button type="button" data-global-open-plant="${esc(plant.id)}" data-global-plant-page="tasks">Aufgaben der Anlage</button></div>
      </details>
    </div>
  </article>`;
}
function renderPlantTimeline(plant){
  const entries=[];
  (plant.visits||[]).forEach(v=>entries.push({date:v.completedAt||v.start||v.startedAt,type:"visit",title:v.title||"Besuch",text:v.summary||v.purpose||`${v.findings?.length||0} Auffälligkeiten · ${v.photos?.length||0} Fotos`}));
  (plant.actions||[]).filter(a=>a.status==="done").forEach(a=>entries.push({date:a.completedAt||a.createdAt,type:"action",title:"Aufgabe erledigt",text:a.title}));
  (plant.communications||[]).forEach(c=>entries.push({date:communicationEventDate(c),manual:c.source==="manual",type:c.type==="phone"?"phone":"mail",title:`${communicationChannelLabel(c)} · ${communicationLabel(c)}`,text:[c.recipient,c.subject,c.note,c.outcomeNote,c.followUpDate?`Wiedervorlage ${formatShortDate(c.followUpDate)}`:"",c.employee].filter(Boolean).join(" · ")}));
  (plant.productRequests||[]).forEach(r=>{if(r.requestedAt)entries.push({date:r.requestedAt,type:"mail",title:r.type==="order"?"Bestellanforderung bestätigt":"Angebotsanfrage bestätigt",text:[...(r.positions||[]).map(p=>p.productName),r.employee].filter(Boolean).join(" · ")});});
  for(const o of fieldSources().openOffers.filter(o=>o?.plantId===plant.id)){if(o.kind!=="direct-order"&&o.offerNumber&&fieldDayKey(o.offerDate))entries.push({date:o.offerDate,type:"action",title:"Kundenangebot "+o.offerNumber,text:o.productName||""});const c=o.confirmedOrder;if(c?.date)entries.push({date:c.date,type:"action",title:"Bestellung bestätigt",text:[c.productName,Number.isFinite(c.kg)?fmt(c.kg)+" kg":"",c.reference].filter(Boolean).join(" · ")});if(c?.cancelledDate)entries.push({date:c.cancelledDate,type:"action",title:"Bestellung storniert",text:c.reference||""});}
  entries.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  return `<section class="dashboard-section"><div class="section-heading"><div><p class="eyebrow">Entwicklung der Anlage</p><h2>Zeitleiste</h2></div>${currentManualCommunicationScope()?'<button type="button" class="button secondary" id="logPlantCall">Kommunikation erfassen</button>':""}</div><div class="plant-timeline">${entries.length?entries.map(e=>`<article><div class="timeline-dot ${e.type}"></div><div><time>${e.manual&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)?e.date.split("-").reverse().join("."):formatDateTime(e.date)}</time><strong>${esc(e.title)}</strong><p>${esc(e.text)}</p></div></article>`).join(''):`<div class="empty-panel compact"><p>Noch keine Ereignisse vorhanden.</p></div>`}</div></section>`;
}


function hasValue(value){
  if(Array.isArray(value))return value.length>0;
  if(typeof value==="boolean")return value;
  return String(value??"").trim()!=="";
}
function scoreFields(fields){
  const total=fields.length||1;
  const done=fields.filter(([value])=>hasValue(value)).length;
  return {done,total,percent:Math.round(done/total*100),missing:fields.filter(([value])=>!hasValue(value)).map(([,label])=>label)};
}
function plantPassData(plant){
  const completedVisits=(plant.visits||[]).filter(v=>v.modeStatus==="completed"||v.status==="done");
  const visitPhotos=(plant.visits||[]).reduce((sum,v)=>sum+(v.photos?.length||0),0);
  const technicalCount=(plant.sludgeDewatering?.enabled?1:0)+(plant.dosingSystems?.length||0)+(plant.tankSystems?.length||0);
  const technicalDetails=[
    [hasValue(plant.master.mainProcess)||hasValue(plant.master.process),"Hauptverfahren"],
    [technicalCount>0,"Mindestens eine technische Komponente"],
    [!plant.sludgeDewatering?.enabled||hasValue(plant.sludgeDewatering.manufacturer),"Hersteller Schlammentwässerung"],
    [!(plant.dosingSystems||[]).length||(plant.dosingSystems||[]).every(x=>hasValue(x.name)&&hasValue(x.purpose)),"Bezeichnung und Zweck der Dosierstationen"],
    [!(plant.tankSystems||[]).length||(plant.tankSystems||[]).every(x=>hasValue(x.name)&&hasValue(x.capacity)),"Bezeichnung und Volumen der Tankanlagen"]
  ];
  const sections=[
    {key:"master",label:"Stammdaten",weight:24,score:scoreFields([[plant.master.name,"Anlagenname"],[plant.master.internalNumber,"Anlagennummer"],[plant.master.type,"Anlagentyp"],[plant.master.capacityPE,"Ausbaugröße"],[plant.master.actualPE,"tatsächliche Belastung"],[plant.master.mainProcess||plant.master.process,"Hauptverfahren"]])},
    {key:"location",label:"Standort & Zugang",weight:16,score:scoreFields([[plant.address.street,"Straße"],[plant.address.postalCode,"Postleitzahl"],[plant.address.city,"Ort"],[plant.address.latitude||plant.address.gps,"GPS-Koordinaten"],[plant.access.parking,"Parkhinweis"],[plant.access.registration,"Anmeldung vor Ort"]])},
    {key:"contacts",label:"Betreiber & Kontakte",weight:16,score:scoreFields([[plant.operator.name,"Betreiber"],[plant.operator.customerNumber,"Kundennummer"],[plant.operator.phone||plant.operator.email,"Kontakt Betreiber"],[plant.contacts?.[0]?.name,"Hauptansprechpartner"],[plant.contacts?.[0]?.mobile||plant.contacts?.[0]?.phone||plant.contacts?.[0]?.email,"Kontaktdaten Ansprechpartner"]])},
    {key:"technology",label:"Technik",weight:22,score:scoreFields(technicalDetails)},
    {key:"operations",label:"Betriebswerte",weight:12,score:scoreFields([[plant.parameters.flow,"Abwasserzufluss"],[plant.parameters.pOut,"Pges Ablauf"],[plant.parameters.nh4Out,"NH₄-N Ablauf"],[plant.parameters.svi,"Schlammvolumenindex (ISV)"],[plant.parameters.cakeTs,"Trockenrückstand entwässerter Schlamm"],[plant.parameters.polymer,"Flockungsmittelverbrauch"]])},
    {key:"history",label:"Dokumentation",weight:10,score:scoreFields([[completedVisits.length,"abgeschlossener Besuch"],[visitPhotos,"Fotodokumentation"],[(plant.actions||[]).length,"Aufgabenhistorie"]])}
  ];
  const overall=Math.round(sections.reduce((sum,s)=>sum+s.score.percent*s.weight,0)/sections.reduce((sum,s)=>sum+s.weight,0));
  const missing=sections.flatMap(s=>s.score.missing.map(item=>({section:s.label,item}))).slice(0,8);
  const diagnostics=plantDiagnostics(plant);
  return {overall,sections,missing,diagnostics,technicalCount,completedVisits:completedVisits.length,visitPhotos};
}
function passStatus(percent){
  if(percent>=85)return {label:"sehr gut dokumentiert",tone:"green"};
  if(percent>=65)return {label:"gut nutzbar",tone:"blue"};
  if(percent>=40)return {label:"Ausbau empfohlen",tone:"yellow"};
  return {label:"Grunddaten ergänzen",tone:"red"};
}
function renderDigitalPlantPass(plant){
  const pass=plantPassData(plant),status=passStatus(pass.overall);
  return `<section class="plant-pass">
    <div class="section-heading"><div><p class="eyebrow">Digitaler Anlagenpass</p><h2>Dokumentationsstatus</h2><p class="form-note">Bewertet die Vollständigkeit der Anlagenakte, nicht die technische Leistung der Anlage.</p></div><button class="button secondary" id="completePlantPass" type="button">Fehlende Daten ergänzen</button></div>
    <div class="plant-pass-layout">
      <article class="pass-overall ${status.tone}"><div class="pass-ring" style="--pass:${pass.overall}"><span><strong>${pass.overall}%</strong><small>Gesamtstatus</small></span></div><div><span class="status-chip ${status.tone}">${status.label}</span><p>${pass.technicalCount} Technikkomponenten · ${pass.completedVisits} abgeschlossene Besuche · ${pass.visitPhotos} Fotos</p></div></article>
      <div class="pass-sections">${pass.sections.map(s=>`<article class="pass-section"><div><strong>${s.label}</strong><span>${s.score.done}/${s.score.total}</span></div><div class="pass-bar"><i style="width:${s.score.percent}%"></i></div><small>${s.score.percent}% vollständig</small></article>`).join("")}</div>
    </div>
    <div class="pass-detail-grid">
      <article class="pass-missing"><h3>Nächste sinnvolle Ergänzungen</h3>${pass.missing.length?`<ul>${pass.missing.map(x=>`<li><span>${esc(x.section)}</span><strong>${esc(x.item)}</strong></li>`).join("")}</ul>`:"<div class=\"empty-panel compact\"><p>Die wichtigsten Angaben sind vollständig.</p></div>"}</article>
      <article class="pass-diagnostics"><h3>Wartung und Hinweise</h3>${pass.diagnostics.length?`<ul>${pass.diagnostics.slice(0,6).map(x=>`<li class="${x.level}"><span>${esc(x.component)}</span><strong>${esc(x.title)}</strong><small>${esc(x.text)}</small></li>`).join("")}</ul>`:"<div class=\"empty-panel compact\"><p>Aktuell keine automatischen Hinweise.</p></div>"}</article>
    </div>
  </section>`;
}

function plantHeader(plant,page){
  const type=plant.master.type==="industrial"?"Industriell":plant.master.type==="mixed"?"Mischanlage":plant.master.type==="municipal"?"Kommunal":"Anlagentyp offen";
  const contact=plant.contacts?.[0]||{};
  const canCommunicate=communicationAllowed();
  const phone=canCommunicate?normalizeTel(contact.mobile||contact.phone||plant.operator?.phone):"";
  const email=canCommunicate?(contact.email||plant.operator?.email):"";
  const icon=id=>`<svg aria-hidden="true"><use href="#icon-${id}"/></svg>`;
  return `<section class="plant-hero plant-shell-header${page==="overview"?"":" compact-plant-header"}">
    <div class="plant-shell-identity"><h1>${esc(plant.master.name||"Unbenannte Anlage")}</h1>
    <p class="subtitle">${[plant.operator?.name,plant.master.internalNumber,type,plant.master.capacityPE?`${fmtInteger(plant.master.capacityPE)} EW`:""].filter(Boolean).map(esc).join(" · ")}</p></div>
    <div class="hero-actions">
      <button class="button primary visit-start" id="startVisit" type="button">${activeFieldVisit(plant)?"Besuch fortsetzen":"Besuch starten"}</button>
      <div class="plant-quick-actions" role="group" aria-label="Anlagenaktionen">
        ${phone?`<a class="contact-link" href="tel:${esc(phone)}">${icon("phone")}<span>Anrufen</span></a>`:""}
        ${email?`<a class="contact-link" href="mailto:${esc(email)}">${icon("mail")}<span>E-Mail</span></a>`:""}
        <button type="button" id="openNavigation">${icon("navigation")}<span>Route</span></button>
        <button type="button" id="editPlant">${icon("edit")}<span>Bearbeiten</span></button>
      </div>
    </div>
  </section>`;
}
const plantPages=[
  ["overview","Übersicht","home"],["chemicals","Chemikalien","flask"],["technology","Technik","settings"],["sales","Vertrieb","briefcase"],
  ["visits","Historie","calendar"],["record","Stammdaten","folder"],["tasks","Vorgänge","tasks"],["process-engineering","Fachrechner","calculator"]
];
function recordIcon(id){
  return `<svg aria-hidden="true"><use href="#icon-${id}"/></svg>`;
}
function plantPageNavigation(active){
  const label=plantPages.find(([id])=>id===active)?.[1]||plantPages[0][1];
  const buttons=pages=>pages.map(([id,text,icon])=>`<button type="button" data-plant-page="${id}" class="${active===id?'active':''}" aria-current="${active===id?'page':'false'}">${recordIcon(icon)}<span>${text}</span></button>`).join('');
  return `<nav class="plant-subnav plant-record-navigation" aria-label="Bereiche der Anlagenakte">
    <button class="plant-page-toggle" id="plantPageToggle" type="button" aria-expanded="false" aria-haspopup="dialog" aria-controls="plantPageDialog"><span>${label}</span><span class="plant-page-toggle-hint">Bereich wechseln ${recordIcon("chevron-down")}</span></button>
    <div id="plantPageMenu" class="plant-page-menu"><div class="plant-nav-primary">${buttons(plantPages.slice(0,5))}</div><div class="plant-nav-secondary">${buttons(plantPages.slice(5))}</div></div>
    <dialog id="plantPageDialog" class="plant-page-dialog" aria-labelledby="plantPageDialogTitle"><div class="plant-dialog-heading"><h2 id="plantPageDialogTitle">Bereich wechseln</h2><button type="button" class="text-button" id="closePlantPageDialog" aria-label="Bereichsauswahl schließen">${recordIcon("close")}</button></div><div id="plantDialogOptions"></div></dialog>
  </nav>`;
}
function bindPlantPageNavigation(){
  const toggle=$("#plantPageToggle"),menu=$("#plantPageMenu"),dialog=$("#plantPageDialog");
  const restore=()=>{
    if(!toggle.isConnected)return;
    toggle.after(menu);
    toggle.setAttribute("aria-expanded","false");
    toggle.focus();
  };
  toggle.addEventListener("click",()=>{
    if(dialog.open)return;
    $("#plantDialogOptions").append(menu);
    toggle.setAttribute("aria-expanded","true");
    dialog.showModal();
    menu.querySelector('[aria-current="page"]')?.focus();
  });
  $("#closePlantPageDialog").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("close",restore);
  dialog.addEventListener("click",event=>{
    if(event.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
  });
  $$('[data-plant-page]').forEach(button=>button.onclick=event=>{
    const target=button.dataset.plantPage;
    const fromDialog=dialog.open;
    if(fromDialog)dialog.close();
    showPlantDashboard(target);
    if(fromDialog||event.detail===0){
      const next=$("#plantPageToggle");
      if(next?.getClientRects().length)next.focus();
      else appView.querySelector('[data-plant-page][aria-current="page"]')?.focus();
    }
  });
}
function formatShortDate(value){
  const date=new Date(value||"");
  return Number.isNaN(date.getTime())?"–":date.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"});
}
function missingRecordFields(plant){
  const primary=plant.contacts?.[0]||{};
  const checks=[
    [plant.master?.internalNumber,"Anlagennummer"],
    [plant.master?.mainProcess,"Hauptverfahren"],
    [plant.address?.street,"Straße"],
    [plant.address?.postalCode,"Postleitzahl"],
    [plant.address?.city,"Ort"],
    [plant.operator?.name,"Betreibername"],
    [plant.operator?.association,"Zweckverband"],
    [plant.operator?.email,"Betreiber E-Mail"],
    [plant.operator?.phone,"Betreiber Telefon"],
    [primary?.name,"Hauptansprechpartner"],
    [primary?.mobile||primary?.phone,"Ansprechpartner Telefon"],
    [plant.access?.gate,"Tor / Zugang"],
    [plant.access?.openingHours,"Besuchszeiten"],
    [plant.access?.ppe,"PSA Hinweise"]
  ];
  return checks.filter(([value])=>!String(value||"").trim()).map(([,label])=>label);
}
function renderOverviewRecordSnapshot(plant){
  const primary=plant.contacts?.[0]||{};
  const missing=missingRecordFields(plant);
  const mapUrls=googleMapsUrls(plant);
  const hasLocation=Boolean(locationQuery(plant));
  const lookupStatus=plant.operator?.lookupStatus||"IDLE";
  return `<section class="dashboard-section compact-section"><div class="section-heading"><div><p class="eyebrow">Akte-Kompakt</p><h2>Wichtige Stammdaten auf einen Blick</h2><p class="form-note">Kompaktauszug aus der Akte für schnelle Orientierung in der Übersicht.</p></div><div class="plant-overview-actions"><button type="button" class="button secondary" data-jump-page="record">Akte öffnen</button><button type="button" class="button secondary" data-jump-page="tasks">Aufgaben ${openPlantActions(plant).length}</button></div></div>
  <div class="record-grid plant-overview-record-grid">
    <article class="record-card"><h2>Anlage</h2><dl><div><dt>Anlagennummer</dt><dd>${esc(plant.master?.internalNumber||"–")}</dd></div><div><dt>Anlagentyp</dt><dd>${esc(plant.master?.type==="industrial"?"Industriell":plant.master?.type==="mixed"?"Kommunal + Industrie":"Kommunal")}</dd></div><div><dt>Ausbaugröße</dt><dd>${plant.master?.capacityPE?`${fmtInteger(plant.master.capacityPE)} EW`:"–"}</dd></div><div><dt>Hauptverfahren</dt><dd>${esc(processLabel(plant.master?.mainProcess||plant.master?.process))}</dd></div><div><dt>Weitere Stufen</dt><dd>${esc(processStageLabels(plant.master?.processStages).slice(0,2).join(", ")||"–")}</dd></div></dl></article>
    <article class="record-card"><h2>Betreiber & Kontakt</h2><dl><div><dt>Betreiber</dt><dd>${esc(plant.operator?.name||"–")}</dd></div><div><dt>Zweckverband</dt><dd>${esc(plant.operator?.association||"–")}</dd></div><div><dt>Telefon</dt><dd>${telLink(plant.operator?.phone||"")}</dd></div><div><dt>E-Mail</dt><dd>${mailLink(plant.operator?.email||"")}</dd></div><div><dt>Hauptansprechpartner</dt><dd>${esc(primary?.name||"–")}</dd></div><div><dt>Kontakt Person</dt><dd>${telLink(primary?.mobile||primary?.phone||"")} · ${mailLink(primary?.email||"")}</dd></div></dl></article>
    <article class="record-card"><h2>Standort & Zugang</h2><dl><div><dt>Adresse</dt><dd>${esc([plant.address?.street,[plant.address?.postalCode,plant.address?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")||"–")}</dd></div><div><dt>Koordinaten</dt><dd>${plant.address?.latitude&&plant.address?.longitude?`${esc(plant.address.latitude)}, ${esc(plant.address.longitude)}`:"–"}</dd></div><div><dt>Tor / Zugang</dt><dd>${esc(plant.access?.gate||"–")}</dd></div><div><dt>Besuchszeiten</dt><dd>${esc(plant.access?.openingHours||"–")}</dd></div><div><dt>PSA</dt><dd>${esc(plant.access?.ppe||"–")}</dd></div><div><dt>Letzte Aktualisierung</dt><dd>${formatShortDate(plant.updatedAt)}</dd></div></dl>${hasLocation?`<div class="plant-overview-link-row"><a class="button secondary" href="${mapUrls.navigate}" target="_blank" rel="noopener">Navigation</a><a class="button secondary" href="${mapUrls.show}" target="_blank" rel="noopener">Karte</a></div>`:""}</article>
    <article class="record-card"><h2>Datenqualität Akte</h2><p class="form-note">Status Betreiberermittlung: <strong>${esc(lookupStatus)}</strong></p>${missing.length?`<ul class="plant-missing-list">${missing.slice(0,6).map(label=>`<li>${esc(label)}</li>`).join("")}</ul><button type="button" class="button primary" data-jump-page="record">Fehlende Daten ergänzen</button>`:`<div class="empty-panel compact"><p>Die wichtigsten Akte-Daten sind vorhanden.</p></div>`}</article>
  </div></section>`;
}
function renderPlantOverviewPage(plant){
  const access=plant.access||{};
  const address=[plant.address?.street,[plant.address?.postalCode,plant.address?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const hints=[["Zufahrt",access.gate],["Anmeldung",access.registration],["Besuchszeiten",access.openingHours],["PSA",access.ppe]].filter(([,value])=>String(value??"").trim());
  const technicalSnapshot=renderR30TechnicalSnapshot(plant);
  return `${renderTodayCockpit(plant)}
    <section class="plant-quick-location"><h2>Standort & Zugang</h2><p>${esc(address||(locationQuery(plant)?"GPS-Standort hinterlegt":"Noch kein Standort hinterlegt"))}</p>
    ${hints.length?`<dl>${hints.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`:""}
    <details class="plant-overview-detail" id="plantLocationImagery"><summary>Standortkarte & Satellitenbild</summary></details></section>
    <details class="plant-overview-detail"><summary>Besuchsplanung & Rhythmus</summary>${rhythmMarkup(plant)}</details>
    ${technicalSnapshot?`<details class="plant-overview-detail"><summary>Ausbau & Belastung</summary>${technicalSnapshot}</details>`:""}
    <details class="plant-overview-detail"><summary>Weitere Kontaktdaten</summary>${renderPlantMasterDataSummary(plant)}</details>${renderImportSource(plant)}`;
}
function renderImportSource(plant){
  const m=plant.importMeta;if(!m)return "";
  const rows=[["Datei",m.file],["Tabellenblatt",m.sheet],["Zeile",m.row],["Kundenname (Quelle)",m.customerName],["Betreuer (Quelle)",m.representative],["Letzte Bestellung (Quelle)",m.lastOrderDate||m.lastOrderOriginal],["Externe Anlagen-ID",m.externalId],["Bundesland (Quelle)",m.sourceState],["Bundesland (GPS)",m.gpsState]].filter(([,value])=>value);
  return `<details class="plant-overview-detail"><summary>Importierte Quelldaten</summary><dl>${rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl><p class="form-note">Historische Quelldaten, keine bestätigten Bestellungen.</p></details>`;
}
function renderR30TechnicalSnapshot(plant){
  const num=v=>{const s=String(v??"").trim().replace(",",".");return /^\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;};
  const capacity=num(plant.master?.capacityPE),actual=num(plant.master?.actualPE);
  if(!Number.isFinite(capacity)||capacity<=0||!Number.isFinite(actual))return "";
  const percent=actual/capacity*100;
  if(!Number.isFinite(percent))return "";
  return `<section class="r30-tech-snapshot"><div class="r30-section-head"><div><p class="eyebrow">Dokumentierte Anlagenwerte</p><h2>Ausbau & Belastung</h2></div><strong>${fmt(percent,1)} %</strong></div><div class="r30-load-track" role="img" aria-label="Dokumentierte Belastung: ${esc(fmt(percent,1))} Prozent der Ausbaugröße"><span style="width:${Math.min(100,Math.max(0,percent))}%"></span></div><p>${fmt(actual,0)} / ${fmt(capacity,0)} EW</p><p class="form-note">Verhältnis der erfassten Einwohnerwerte, keine Live-Messung oder hydraulische Bewertung.</p><button class="button secondary" type="button" data-jump-page="technology">Technische Daten öffnen</button></section>`;
}
function equipmentRow(icon,title,description,buttonId,actionLabel,editSection){
  return `<button class="record-list-row" type="button" ${buttonId?`id="${buttonId}"`:`data-edit-record="${editSection}"`} aria-label="${esc(title+" – "+actionLabel)}">${recordIcon(icon)}<span><strong>${esc(title)}</strong><small>${esc(description)}</small></span>${recordIcon("chevron-right")}</button>`;
}
function renderRecordEquipment(plant){
  const d=plant.sludgeDewatering||{},systems=plant.dosingSystems||[],tanks=plant.tankSystems||[];
  const description=d.enabled?[dewateringProcessText(d.process),[d.manufacturer,d.model].filter(Boolean).join(" "),d.year,d.status?statusText(d.status):"Status nicht erfasst"].filter(Boolean).join(" · "):"Noch nicht erfasst";
  const dosing=systems.map((item,index)=>equipmentRow("flask",item.name||dosingPurposeText(item.purpose),["Dosierstation",item.productName,item.status?statusText(item.status):"Status nicht erfasst"].filter(Boolean).join(" · "),index?null:"editDosing","Dosiertechnik öffnen","dosingSystems")).join("");
  const storage=tanks.map((item,index)=>equipmentRow("tank",item.name||"Tankanlage",[item.medium,item.volume?`${fmt(item.volume)} l`:"",item.year?`Baujahr ${item.year}`:"",item.status?statusText(item.status):"Status nicht erfasst"].filter(Boolean).join(" · "),index?null:"editTanks","Tankanlagen öffnen","tankSystems")).join("");
  const warnings=tankOfferSignals(plant);
  return `<section class="record-list-section"><h2>Anlagenkomponenten</h2>
    ${equipmentRow("settings","Schlammentwässerung",description,"editDewatering","Schlammentwässerung öffnen")}
    ${dosing||equipmentRow("flask","Dosiertechnik","Keine Station erfasst","editDosing","Dosiertechnik öffnen")}
    ${storage||equipmentRow("tank","Tankanlagen","Keine Tankanlage erfasst","editTanks","Tankanlagen öffnen")}
    ${warnings.length?`<div class="record-warning"><strong>Tankzulassung prüfen</strong><ul>${warnings.map(item=>`<li>${esc(item.name)} · ${esc(item.ruleLabel)} · Baujahr ${esc(item.buildYear)} · ${item.age} Jahre (Grenze ${item.limit} Jahre, +${item.overrun})</li>`).join("")}</ul><button type="button" class="text-button" data-jump-page="sales">Angebot im Vertrieb vorbereiten</button></div>`:""}
  </section>`;
}
function renderPlantChemicalsPage(plant){
  const systems=plant.dosingSystems||[],tanks=plant.tankSystems||[];
  const products=systems.map(item=>`<article class="record-list-entry">${recordIcon("flask")}<div><strong>${esc(item.productName||"Produkt nicht hinterlegt")}</strong><small>${esc([item.name||dosingPurposeText(item.purpose),item.status?statusText(item.status):"Status nicht erfasst"].join(" · "))}</small>${item.consumption?`<small>Dokumentierter Verbrauch: ${esc(item.consumption)}</small>`:""}</div></article>`).join("");
  const storage=tanks.map((item,index)=>equipmentRow("tank",item.name||"Tankanlage",[item.medium,item.volume?`${fmt(item.volume)} l`:""].filter(Boolean).join(" · "),index?null:"editTanks","Tankanlagen öffnen","tankSystems")).join("");
  return `<section class="record-list-section"><div class="record-list-heading"><h2>Eingesetzte Chemikalien</h2><button type="button" class="text-button" id="editDosing">Bearbeiten</button></div>
    ${products||'<p class="form-note">Noch keine Dosierstation mit Produktangaben erfasst.</p>'}
    <h3 class="record-subheading">Versorgung & Lager</h3>${storage||equipmentRow("tank","Tankanlagen","Keine Tankanlage erfasst","editTanks","Tankanlagen öffnen")}
  </section><section class="record-list-section"><h2>Vertriebswerkzeuge</h2>
    <button type="button" class="record-list-row" data-process-calculator="frachtbilanz">${recordIcon("calculator")}<span><strong>Fällmittel vergleichen</strong></span>${recordIcon("chevron-right")}</button>
    <button type="button" class="record-list-row" data-jump-page="sales">${recordIcon("briefcase")}<span><strong>Bestellprognose & Angebote</strong></span>${recordIcon("chevron-right")}</button>
  </section>`;
}
function renderPlantMasterDataSummary(plant){
  const primary=plant.contacts?.[0]||{};
  const detailRows=(rows)=>rows.filter(([,value])=>String(value||"").trim()).map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
  return `<section class="plant-master-summary"><div class="section-heading"><div><p class="eyebrow">Stammdaten</p><h2>Wichtige Kontaktdaten</h2></div><button type="button" class="button secondary" id="editPlantMasterData">Stammdaten bearbeiten</button></div>
  <div class="plant-master-summary-grid">
    <article class="plant-master-card"><h3>Standort & Zugang</h3><dl>${detailRows([["Straße",esc(plant.address?.street)], ["PLZ & Ort",esc([plant.address?.postalCode,plant.address?.city].filter(Boolean).join(" "))], ["Parkmöglichkeit",esc(plant.access?.parking)], ["Tor / Zufahrt",esc(plant.access?.gate)], ["Anmeldung",esc(plant.access?.registration)]])}</dl></article>
    <article class="plant-master-card"><h3>Betreiber</h3><dl>${detailRows([["Betreiber",esc(plant.operator?.name)], ["Kundennummer",esc(plant.operator?.customerNumber)], ...(plant.operator?.phone?[['Telefon',telLink(plant.operator.phone)]]:[]), ...(plant.operator?.email?[['E-Mail',mailLink(plant.operator.email)]]:[])])}</dl></article>
    <article class="plant-master-card"><h3>Ansprechpartner</h3><dl>${detailRows([["Name",esc(primary.name)], ["Funktion",esc(primary.role)], ...((primary.mobile||primary.phone)?[['Mobil / Telefon',telLink(primary.mobile||primary.phone)]]:[]), ...(primary.email?[['E-Mail',mailLink(primary.email)]]:[])])}</dl></article>
  </div></section>`;
}
function renderPlantTechnologyPage(plant){
  return `${renderRecordEquipment(plant)}<details class="technical-disclosure"><summary>Bewertung</summary>${renderTrafficSummary(plant)}</details><details class="technical-disclosure"><summary>Betriebswerte</summary>${renderOperationsDataSection(plant)}</details>`;
}
const processEngineeringGroups=[
  {title:"Zulauf & Hydraulik",description:"Frachten, Konzentrationen und Aufenthaltszeiten.",ids:["load","concentration","hrt"]},
  {title:"Biologie",description:"Hydraulik, Biomasse, Schlammalter und Nährstoffverhältnis.",ids:["biologie","loading","sludge-age","svi","hrt"]},
  {title:"Phosphor & Chemie",description:"Fällmittel, Dosierströme und Produktbedarf.",ids:["frachtbilanz","precipitation","influent-dosing","dose","tank","cost"]},
  {title:"Schlammentwässerung",description:"Feststofffracht, Feststoffabscheidegrad, Flockungsmittel, entwässerter Schlamm und Kosten.",ids:["dw-throughput","dw-cake","dw-retention","dw-polymer","dw-disposal","dw-compare"]}
];
function renderPlantProcessEngineeringPage(plant){
  const parameters=plant.parameters||{};
  const available=[
    ["Volumenstrom",parameters.flow,"m³/d"],
    ["Pges Ablauf",parameters.pOut,"mg/l"],
    ["Schlammvolumenindex (ISV)",parameters.svi,"ml/g"],
    ["Trockenrückstand entwässerter Schlamm",parameters.cakeTs,"% TR"],
    ["Flockungsmittelverbrauch",parameters.polymer,"kg WS/Mg TS"]
  ].filter(([,value])=>String(value??"").trim());
  return `<section class="process-engineering-intro"><div><h2>Fachrechner</h2><p>Berechnungen mit den vorhandenen Anlagenwerten.</p></div><button type="button" class="button secondary" data-process-all>Alle Rechner öffnen</button></section>
  <details class="plant-overview-detail"><summary>Verfügbare Betriebswerte</summary><section class="process-data-basis"><div class="section-heading"><div><h3>Datenbasis dieser Anlage</h3><p class="form-note">Die automatische Feldzuordnung wird je Rechner schrittweise ergänzt.</p></div><button type="button" class="button secondary" data-process-edit>Betriebswerte bearbeiten</button></div>${available.length?`<dl>${available.map(([label,value,unit])=>`<div><dt>${label}</dt><dd>${esc(value)} ${unit}</dd></div>`).join("")}</dl>`:`<div class="empty-panel compact"><p>Noch keine zentralen Betriebswerte hinterlegt.</p></div>`}</section></details>
  <div class="process-engineering-groups">${processEngineeringGroups.map(group=>`<details class="plant-overview-detail process-engineering-group"><summary>${group.title}</summary><div class="process-calculator-list">${group.ids.filter(id=>!replacedCalculators.has(id)).map(id=>{const item=calculators.find(calculator=>calculator.id===id);return item?`<button type="button" data-process-calculator="${item.id}" aria-label="${esc(item.name)} öffnen"><span><strong>${item.name}</strong><small>${item.short}</small></span>${recordIcon("chevron-right")}</button>`:""}).join("")}</div></details>`).join("")}</div>`;
}
function requestProductFilterOptions(query="",productType=""){
  const q=String(query||"").trim().toLowerCase();
  return products.filter(p=>{
    if(!p.isActive) return false;
    if(productType&&p.productType!==productType) return false;
    if(!q) return true;
    return [p.name,p.materialNumber,p.category,p.shortDescription,...p.applications,...p.problems].join(" ").toLowerCase().includes(q);
  });
}
function formatRequestProductType(type){
  return type==="technical"?"Technisches Produkt":"Chemisches Produkt";
}
function detectPackageSizeType(size=""){
  const label=String(size||"").toLowerCase();
  if(/ibc/.test(label)) return "ibc";
  if(/tank(last)?zug|tankwagen|tanker|tank truck/.test(label)) return "tanker";
  if(/fass|drum|barrel/.test(label)) return "drum";
  if(/kanister|jerry|kanister/.test(label)) return "jerrycan";
  if(/sack|bag/.test(label)) return "bag";
  return "box";
}
function packageSizeIconSvg(type){
  const icons={
    bag:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v1h1.5c.83 0 1.5.67 1.5 1.5v2.5c0 3.03-2.47 5.5-5.5 5.5h-3c-3.03 0-5.5-2.47-5.5-5.5V8.5c0-.83.67-1.5 1.5-1.5H8V7z"/><path d="M9 8h6"/></svg>`,
    drum:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 8c0 1.1 3.58 2 8 2s8-.9 8-2"/><path d="M4 16c0-1.1 3.58-2 8-2s8 .9 8 2"/></svg>`,
    jerrycan:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 5v4"/><path d="M15 5v4"/><path d="M9 14h6"/><path d="M7 9h2"/><path d="M17 9h2"/></svg>`,
    ibc:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20h12V8H6v12z"/><path d="M6 8l6-4 6 4"/><path d="M9 8v12"/><path d="M15 8v12"/><path d="M6 12h12"/></svg>`,
    tanker:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15h13l4 4v-8l-4-4H3v8z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M9 5V3h6v2"/></svg>`,
    box:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l8-4 8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4"/><path d="M12 3v14"/></svg>`
  };
  return icons[type]||icons.box;
}
function renderPackageSizePreview(size,imageUrl=""){
  if(!size) return "";
  const type=detectPackageSizeType(size);
  const visual=imageUrl?`<img src="${esc(imageUrl)}" alt="Produktbild">`:packageSizeIconSvg(type);
  return `<div class="package-size-preview"><span class="package-size-icon">${visual}</span><span>${esc(size)}</span></div>`;
}
function productPreviewVisual(p,contextClass=""){
  return renderProductImage(p,{contextClass});
}
function renderRequestPositionList(positions=[]){
  if(!positions.length) return `<div class="empty-panel compact"><p>Keine Positionen hinzugefügt.</p></div>`;
  return `<div class="request-position-list">${positions.map((position,index)=>{
    const visual=productPreviewVisual({
      name:position.productName,
      productName:position.productName,
      productType:position.productType,
      imageUrl:position.productImageUrl
    },"request-position");
    return `<article><div class="request-position-heading"><span class="request-position-icon">${visual}</span><div><strong>${esc(position.productName)}</strong><p>${position.productType==="chemical"?`Gebinde: ${esc(position.packageSize||"–")}`:"Technisches Produkt"}</p></div></div><div class="request-position-meta"><span>${esc(String(position.quantity))}${position.productType==="technical"?" Stück":""}</span><button class="button compact secondary" type="button" data-remove-request-position="${index}">Entfernen</button></div></article>`;
  }).join("")}</div>`;
}
function savedMolarComparison(plant){
  try{
    const mode=localStorage.getItem("vta-workspace-mode-v01")==="demo"?"demo":"production";
    const saved=JSON.parse(localStorage.getItem("vta-frachtbilanz-v1:"+mode+":"+encodeURIComponent(plant.id))||"null");
    return saved?.schemaVersion===1&&saved.plantId===String(plant.id)&&saved.inputs?.molarComparison?{...saved.inputs.molarComparison,savedAt:saved.savedAt}:null;
  }catch{return null;}
}
let productRequestDirty=false,productRequestStep=1,requestCloseTimer=null,requestRecovery=null,requestSaving=false;
function requestDraft(plant,record=null,recovery=null){
  productRequestDirty=false;productRequestStep=1;requestRecovery=recovery;requestSaving=false;
  productRequestState={...requestModule.normalizeRequestRecord(record||{type:"offer"}),plantId:plant.id,search:"",productTypeFilter:"",selectedProductId:"",packageSize:"",quantity:1};
}
async function persistRequest(plant,record,options={}){
  const before=plant.productRequests||[];
  plant.productRequests=[record,...before.filter(item=>item.id!==record.id)];
  if(!await persistPlants(options)){plant.productRequests=before;return false;}
  return true;
}
function recoveryScopeAllowed(plant){
  return !r44RuntimeTest&&currentManualCommunicationScope()==="production"&&plants.includes(plant)&&activePlant()?.id===plant.id;
}
function requestRecoveryExport(plant,record){
  const filename="PlantAI-Angebotsentwurf-"+record.id+".json";
  const data={schema:"plantai-request-draft-export-v1",plantId:plant.id,plantName:plant.master?.name||"",record};
  const file=new File([JSON.stringify(data,null,2)],filename,{type:"application/json"});
  const download=()=>{const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);};
  // iOS standalone: offer the native share/save sheet only on this explicit tap.
  if(navigator.share&&navigator.canShare?.({files:[file]})){
    navigator.share({files:[file]}).catch(error=>{if(error?.name!=="AbortError")download();});
  }else download();
}
async function refreshRequestRecovery(plant,{reveal=false}={}){
  const host=document.querySelector("#requestRecoveryDrafts");
  if(!host||!recoveryScopeAllowed(plant))return false;
  let rows;
  try{rows=await listRecoveryDrafts(plant.id);}catch(error){console.warn("Entwurfspuffer nicht lesbar",error);return false;}
  if(!host.isConnected||!recoveryScopeAllowed(plant))return false;
  host.hidden=!rows.length;
  // A buffer may hold an edited version of an ordinary draft. While the
  // ordinary copy is unchanged, route the user to the more recent buffer.
  document.querySelectorAll("[data-request-history-id]").forEach(card=>{
    const primary=(plant.productRequests||[]).find(r=>r.id===card.dataset.requestHistoryId);
    card.hidden=Boolean(primary?.status==="draft"&&rows.some(row=>row.record.id===primary.id&&row.baseUpdatedAt===primary.updatedAt));
  });
  if(!rows.length){host.textContent="";return true;}
  host.innerHTML='<h3>Lokal zwischengespeicherte Entwürfe</h3><p class="form-note">Sicher auf diesem Gerät im Entwurfspuffer. Noch nicht in die Anlagenakte übernommen, nicht versendet. Beim nächsten Speichern wird die Übernahme erneut versucht.</p><div class="request-position-list">'+rows.map((row,index)=>'<article><div><strong>'+esc(row.record.type==="offer"?"Angebotsanfrage":"Bestellanforderung")+'</strong><p>'+esc(row.record.positions.map(p=>p.productName+" · "+p.quantity+" "+(p.packageSize||"Stück")).join(", ")||"Ohne Position")+'</p><small>'+esc(row.record.updatedAt?new Date(row.record.updatedAt).toLocaleString("de-DE"):"")+'</small></div><div class="section-actions"><button type="button" class="button secondary compact" data-recovery-edit="'+index+'">Bearbeiten</button><button type="button" class="button secondary compact" data-recovery-export="'+index+'">Entwurf exportieren</button></div></article>').join("")+'</div>';
  host.querySelectorAll("[data-recovery-edit]").forEach(b=>b.onclick=()=>{if(recoveryScopeAllowed(plant)){const row=rows[Number(b.dataset.recoveryEdit)];if(row)openProductRequestModal(plant,row.record,row);}});
  host.querySelectorAll("[data-recovery-export]").forEach(b=>b.onclick=()=>{if(recoveryScopeAllowed(plant)){const row=rows[Number(b.dataset.recoveryExport)];if(row)requestRecoveryExport(plant,row.record);}});
  if(reveal)host.scrollIntoView({block:"start"});
  return true;
}
function requestSaveMessage(form,message,{exportDraft=false}={}){
  form.querySelector("[data-request-step-message]").textContent=message;
  const button=form.querySelector("[data-request-export]");
  if(button)button.hidden=!exportDraft;
}
async function saveRequestDraftSafely(plant,form){
  if(requestSaving)return;
  // A selected, but not yet added product must not disappear on save.
  if(productRequestState.selectedProductId){requestSaveMessage(form,"Bitte die gewählte Position hinzufügen oder die Produktauswahl zurücksetzen.");return;}
  const now=new Date().toISOString();
  const r=requestModule.normalizeRequestRecord({...productRequestState,status:"draft",snapshot:null,createdAt:productRequestState.createdAt||now,updatedAt:now,employee:productRequestState.employee||employeeDisplayName()});
  const recovery=requestRecovery;
  const previous=(plant.productRequests||[]).find(item=>item.id===r.id);
  const baseUpdatedAt=previous?previous.updatedAt:null;
  // Do not overwrite a newer ordinary draft from a separate session.
  if(recovery&&recovery.baseUpdatedAt!==baseUpdatedAt){
    requestSaveMessage(form,"Die Version in der Anlagenakte wurde inzwischen geändert. Der gesicherte Entwurf bleibt erhalten. Bitte exportieren und Änderungen abgleichen.",{exportDraft:true});
    return;
  }
  requestSaving=true;
  const controls=[...form.querySelectorAll("input,select,textarea,button"),...document.querySelectorAll("#requestModal [data-request-step],#closeRequestModal")].filter(el=>!el.disabled);
  controls.forEach(el=>el.disabled=true);
  requestSaveMessage(form,"Entwurf wird gespeichert …");
  let failure=null;
  try{
    if(await persistRequest(plant,r,{quiet:true,onError:error=>{failure=error;}})){
      if(recovery){
        try{await removeRecoveredDraft(recovery);}catch(error){console.warn("Alter Entwurfspuffer bleibt erhalten",error);}
      }
      closeProductRequestModal();
      try{showPlantDashboard("sales");}catch(error){console.warn("Entwurf gespeichert, Anlagenansicht nicht aktualisiert",error);alert("Entwurf wurde gespeichert. Die Anlagenansicht konnte nicht aktualisiert werden.");}
      return;
    }
    // Only fall back when the original plant snapshot is still intact.
    // Never bypass conflict, corruption or workspace guards.
    let unchanged=false;
    try{unchanged=localStorage.getItem(STORAGE_PLANTS)===loadedPlantPayload;}catch{}
    if(failure instanceof PlantStorageError&&failure.code==="write"&&unchanged&&recoveryScopeAllowed(plant)){
      const row=await writeRecoveryDraft(plant.id,r,{expectedRevision:recovery?.revision||0,baseUpdatedAt});
      if(!recoveryScopeAllowed(plant)){requestSaveMessage(form,"Entwurf wurde lokal im bisherigen Arbeitsbereich gesichert. Bitte zum persönlichen Arbeitsbereich zurückkehren.");return;}
      requestRecovery=row;
      if(!await refreshRequestRecovery(plant)){
        requestSaveMessage(form,"Entwurf ist im lokalen Puffer gespeichert; die Anlagenanzeige konnte nicht aktualisiert werden. Bitte Entwurf zusätzlich exportieren.",{exportDraft:true});
        return;
      }
      closeProductRequestModal();
      document.querySelector("#requestRecoveryDrafts")?.scrollIntoView({block:"start"});
      return;
    }
    requestSaveMessage(form,failure?.message||"Entwurf konnte nicht gespeichert werden. Die Eingaben bleiben offen.",{exportDraft:true});
  }catch(error){
    console.warn("Entwurf konnte nicht vollständig gespeichert werden",error);
    requestSaveMessage(form,"Entwurf konnte nicht sicher in der Anlagenakte gespeichert werden. Bitte Eingaben offen lassen oder den Entwurf exportieren.",{exportDraft:true});
  }finally{requestSaving=false;controls.forEach(el=>el.disabled=false);}
}
function requestHistoryMarkup(plant){
  const rows=plant.productRequests||[];
  return '<section id="requestRecoveryDrafts" class="dashboard-section request-recovery-drafts" hidden></section><section class="dashboard-section"><div class="section-heading"><div><h2>Interne Anfragen</h2><p class="form-note">Entwürfe und bestätigte Anfragen sind keine fertigen Kundenangebote oder Bestellungen.</p></div></div>'+
    (rows.length?'<div class="request-position-list">'+rows.map(r=>'<article data-request-history-id="'+esc(r.id)+'"><div><strong>'+esc(r.type==="offer"?(r.purpose==="trial"?"Versuchsangebot":"Angebotsanfrage"):"Bestellanforderung")+'</strong><p>'+esc(r.positions.map(p=>p.productName).join(", ")||"Ohne Position")+'</p><small>'+esc(requestModule.REQUEST_STATUSES[r.status])+(r.followUpDate?' · Wiedervorlage '+esc(r.followUpDate):'')+'</small><small>'+esc(r.id)+'</small></div><div class="section-actions">'+(r.status==="draft"?'<button type="button" class="button secondary compact" data-request-edit="'+esc(r.id)+'">Bearbeiten</button>':'')+(r.status==="prepared"?'<button type="button" class="button secondary compact" data-request-reopen="'+esc(r.id)+'">Mailvorlage öffnen</button><button type="button" class="button primary compact" data-request-confirm="'+esc(r.id)+'">Versand bestätigen</button>':'')+(r.status==="requested"&&r.followUpDate?'<button type="button" class="button secondary compact" data-request-followup="'+esc(r.id)+'">Wiedervorlage anlegen</button>':'')+(r.status!=="cancelled"?'<button type="button" class="button secondary compact" data-request-cancel="'+esc(r.id)+'">Zurückziehen</button>':'')+'</div></article>').join("")+'</div>':'<p class="form-note">Noch keine internen Anfragen gespeichert.</p>')+'</section>';
}
function requestWizardTitle(){return productRequestState.type==="order"?"Interne Bestellung anfordern":"Angebot anfordern";}
function renderProductRequestSection(plant){
  const filteredProducts=requestProductFilterOptions(productRequestState.search,productRequestState.productTypeFilter);
  const selectedProduct=productById(productRequestState.selectedProductId);
  const availableProducts=selectedProduct&&selectedProduct.id&&!filteredProducts.some(p=>p.id===selectedProduct.id)?[selectedProduct,...filteredProducts]:filteredProducts;
  const productOptions='<option value="">Produkt auswählen</option>'+availableProducts.map(p=>`<option value="${esc(p.id)}" ${p.id===productRequestState.selectedProductId?"selected":""}>${esc(p.name)}${p.materialNumber?` · ${esc(p.materialNumber)}`:""}</option>`).join("");
  const packageSizeField=selectedProduct&&selectedProduct.productType==="chemical"?`<label class="field-label">Gebinde<select name="requestPackageSize" id="requestPackageSize"><option value="">Bitte wählen</option>${selectedProduct.packageSizes.map(size=>`<option value="${esc(size)}" ${size===productRequestState.packageSize?"selected":""}>${esc(size)}</option>`).join("")}</select></label>`:"";
  const recipient=requestModule.requestRecipient(employeeProfile,productRequestState.type);
  const comparison=savedMolarComparison(plant);
  const trialOptions=(plant.visits||[]).map(v=>requestModule.requestTrial(plant,v.id)).filter(Boolean);
  const argumentPreview=requestModule.eligibleArgument(productRequestState,comparison);
  const offer=productRequestState.type==="offer";
  const step=productRequestStep;
  const positionCount=productRequestState.positions.length;
  const purpose=offer&&productRequestState.purpose==="trial"?"Betriebsversuch":offer?"Reguläres Angebot":"Interne Bestellanforderung";
  return `<section class="request-builder request-wizard">
    <nav class="request-wizard-steps" aria-label="Anfrage bearbeiten">${["Produkte","Details","Prüfen"].map((label,i)=>`<button type="button" class="request-step ${step===i+1?"active":""}" data-request-step="${i+1}" ${step===i+1?'aria-current="step"':""}><span>${i+1}</span> ${label}</button>`).join("")}</nav>
    <form id="productRequestForm" class="request-wizard-form" novalidate>
      <div class="request-wizard-scroll" data-request-scroll>
        <section data-request-panel="1" ${step===1?"":"hidden"} aria-labelledby="request-step-products">
          <h3 id="request-step-products" tabindex="-1">Produkte & Mengen</h3>
          ${requestRecovery?'<p class="form-note request-recovery-note">Dieser Entwurf ist lokal zwischengespeichert. Speichern versucht erneut die Übernahme in die Anlagenakte.</p>':""}
          <div class="request-wizard-grid">${selectField("requestType","Vorgang",productRequestState.type,Object.entries(requestModule.REQUEST_TYPES).map(([k,v])=>[k,v.label]))}${offer?selectField("requestPurpose","Angebotsart",productRequestState.purpose,[["regular","Reguläres Angebot"],["trial","Betriebsversuch"]]):""}
          ${offer&&productRequestState.purpose==="trial"?`<div class="request-wide">${selectField("requestTrialVisit","Vorhandener Betriebsversuch",productRequestState.trialVisitId,[["","Bitte auswählen"],...trialOptions.map(t=>[esc(t.visitId),esc(t.product+" · "+t.days+" Tage · "+t.kg.toLocaleString("de-DE",{maximumFractionDigits:2})+" kg")])])}</div>`:""}</div>
          <div class="request-choice-card">
            <label class="field-label">Produkt suchen<input name="requestSearch" type="search" value="${esc(productRequestState.search)}" placeholder="Name oder Materialnummer" autocomplete="off"></label>
            <div class="request-choice-results"><small>${filteredProducts.length} passende Produkte</small><details id="requestProductFilter"><summary>Produktart filtern</summary>${productTypeFilterField(productRequestState.productTypeFilter)}</details></div>
            <label class="field-label">Produkt<select name="requestProductId" id="requestProductId">${productOptions}</select></label>
            ${selectedProduct?`<div class="request-selected-product"><strong>${esc(selectedProduct.name)}</strong><small>${esc(formatRequestProductType(selectedProduct.productType))}</small></div>`:""}
            <div class="request-wizard-grid">${packageSizeField}${field("requestQuantity",selectedProduct?.productType==="technical"?"Stückzahl":"Anzahl Gebinde",productRequestState.quantity,"number")}</div>
            <button class="button secondary request-add-position" type="button" id="addRequestPosition">+ Position hinzufügen</button>
          </div>
          <section class="request-positions"><h3>Hinzugefügte Positionen (${positionCount})</h3>${renderRequestPositionList(productRequestState.positions)}</section>
        </section>
        <section data-request-panel="2" ${step===2?"":"hidden"} aria-labelledby="request-step-details">
          <h3 id="request-step-details" tabindex="-1">Details der Anfrage</h3>
          <div class="request-wizard-grid">${selectField("requestUrgency","Dringlichkeit",productRequestState.urgency,requestModule.URGENCIES.map(v=>[v,v]))}${field("requestDesiredDate","Gewünschter Termin (optional)",productRequestState.desiredDate,"date")}</div>
          <label class="field-label">Bemerkung (optional)<textarea name="requestRemark" id="requestRemark" rows="3">${esc(productRequestState.remark)}</textarea></label>
          ${offer?`<details id="requestMoreOptions" class="commercial-details"><summary>Weitere Angaben · Wiedervorlage & Verkaufsargumentation</summary><div class="commercial-details-body">${field("requestFollowUp","Wiedervorlage (optional)",productRequestState.followUpDate,"date")}<p class="form-note">Nur aus einem gespeicherten passenden Fällmittelvergleich derselben Anlage. Interne Preise werden nicht übernommen.</p><label class="check-field"><input type="checkbox" name="requestMassArgument" ${productRequestState.massArgument?"checked":""}> Mengenpotenzial übernehmen</label><label class="check-field"><input type="checkbox" name="requestCostArgument" ${productRequestState.costArgument?"checked":""}> Kostenpotenzial übernehmen</label><p class="form-note" id="requestArgumentPreview">${esc(argumentPreview||"Kein ausgewähltes passendes Potenzial.")}</p></div></details>`:""}
          <details id="requestRecipientSettings" class="commercial-details"><summary>Interne Empfänger ${recipient?"konfiguriert":"noch nicht konfiguriert"}</summary><div class="commercial-details-body"><div class="request-wizard-grid">${field("offerRequestEmail","Angebote – Österreich",employeeProfile.offerRequestEmail,"email")}${field("orderRequestEmail","Bestellungen – Customer Service",employeeProfile.orderRequestEmail,"email")}</div><button type="button" class="button secondary" id="saveRequestRecipients">Empfänger speichern</button><small>Gilt für alle Anlagen auf diesem Gerät.</small></div></details>
        </section>
        <section data-request-panel="3" ${step===3?"":"hidden"} aria-labelledby="request-step-review">
          <h3 id="request-step-review" tabindex="-1">Anfrage prüfen</h3>
          ${requestRecovery?'<p class="form-note request-recovery-note">Vor dem Vorbereiten der E-Mail muss der Entwurf in die Anlagenakte übernommen werden. Bitte Entwurf speichern.</p>':""}
          <div class="request-review"><div><span>Vorgang</span><strong>${esc(purpose)}</strong></div><div><span>Empfänger</span><strong>${esc(recipient||"Noch nicht konfiguriert")}</strong></div><div><span>Dringlichkeit</span><strong>${esc(productRequestState.urgency)}</strong></div><div><span>Gewünschter Termin</span><strong>${esc(productRequestState.desiredDate||"Nicht angegeben")}</strong></div></div>
          <h3>Positionen (${positionCount})</h3><div class="request-review-positions">${productRequestState.positions.map(pos=>`<article><strong>${esc(pos.productName)}</strong><span>${esc(pos.quantity)} ${esc(pos.productType==="chemical"?pos.packageSize:"Stück")}</span></article>`).join("")||"<p>Noch keine Positionen.</p>"}</div>
          ${productRequestState.remark?`<p><strong>Bemerkung:</strong> ${esc(productRequestState.remark)}</p>`:""}
          ${offer&&productRequestState.followUpDate?`<p><strong>Wiedervorlage:</strong> ${esc(productRequestState.followUpDate)}</p>`:""}
          ${argumentPreview?`<p><strong>Verkaufsargumentation:</strong> ${esc(argumentPreview)}</p>`:""}
          <p class="form-note">Eine E-Mail-Vorlage ist kein Versandnachweis und kein Lieferauftrag. Erst einen tatsächlichen Versand separat bestätigen.</p>
        </section>
      </div>
      <div class="request-wizard-footer"><p role="status" data-request-step-message></p><div class="request-wizard-actions">
        <button class="button secondary" type="button" data-request-back ${step===1?"hidden":""}>Zurück</button>
        <button class="button secondary" type="button" id="saveRequestDraft">Entwurf speichern</button>
        <button class="button secondary" type="button" data-request-export hidden>Entwurf exportieren</button>
        <button class="button primary" type="button" data-request-next ${step===3?"hidden":""}>${step===1?"Weiter zu Details":"Anfrage prüfen"}</button>
        <button class="button primary" type="submit" ${step!==3?"hidden":""} ${requestRecovery?"disabled":""}>E-Mail-Vorlage vorbereiten</button>
      </div></div>
    </form></section>`;
}
function productTypeFilterField(value=""){return selectField("requestProductTypeFilter","Produktart",value,[["","Alle"],["chemical","Chemie"],["technical","Technik"]]);}
function bindProductRequestForm(plant){
  const form=document.querySelector("#productRequestForm");
  if(!form) return;
  form.addEventListener('input',()=>{productRequestDirty=true;});
  form.addEventListener('change',()=>{productRequestDirty=true;});
  const updateModal=({stepChanged=false}={})=>{
    const content=document.querySelector("#requestModalContent");
    if(!content)return;
    const active=document.activeElement,focusName=active?.name;
    const selection=focusName==="requestSearch"?[active.selectionStart,active.selectionEnd]:null;
    const scroll=content.querySelector("[data-request-scroll]")?.scrollTop||0;
    const openDetails=[...content.querySelectorAll("details[open][id]")].map(el=>el.id);
    const recipientDraft=["offerRequestEmail","orderRequestEmail"].map(name=>[name,form.elements.namedItem(name)?.value]);
    content.innerHTML=renderProductRequestSection(plant);
    document.querySelector("#requestModalTitle").textContent=requestWizardTitle();
    const nextForm=content.querySelector("#productRequestForm");
    for(const [name,value] of recipientDraft)if(value!==undefined&&nextForm.elements.namedItem(name))nextForm.elements.namedItem(name).value=value;
    for(const id of openDetails){const details=content.querySelector("#"+CSS.escape(id));if(details)details.open=true;}
    bindProductRequestForm(plant);
    const scrollArea=content.querySelector("[data-request-scroll]");
    if(stepChanged){scrollArea.scrollTop=0;content.querySelector("[data-request-panel]:not([hidden]) h3")?.focus({preventScroll:true});}
    else{
      scrollArea.scrollTop=scroll;
      const focus=focusName&&nextForm.elements.namedItem(focusName);
      if(focus){focus.focus({preventScroll:true});if(selection)focus.setSelectionRange(...selection);}
    }
  };
  const gotoStep=target=>{
    if(target>1&&!productRequestState.positions.length){form.querySelector("[data-request-step-message]").textContent="Bitte zuerst mindestens eine Position hinzufügen.";return;}
    if(target>1&&productRequestState.selectedProductId){form.querySelector("[data-request-step-message]").textContent="Bitte gewählte Position hinzufügen oder die Produktauswahl zurücksetzen.";return;}
    productRequestStep=target;updateModal({stepChanged:true});
  };
  document.querySelectorAll("#requestModalContent [data-request-step]").forEach(button=>button.onclick=()=>gotoStep(Number(button.dataset.requestStep)));
  form.querySelector("[data-request-next]").onclick=()=>gotoStep(Math.min(3,productRequestStep+1));
  form.querySelector("[data-request-back]").onclick=()=>gotoStep(Math.max(1,productRequestStep-1));
  form.querySelector("[name=requestType]")?.addEventListener("change",event=>{productRequestState.type=event.target.value;if(productRequestState.type==="order"){productRequestState.purpose="regular";productRequestState.massArgument=false;productRequestState.costArgument=false;}updateModal();});
  form.querySelector("[name=requestPurpose]")?.addEventListener("change",event=>{productRequestState.purpose=event.target.value;updateModal();});
  form.querySelector("[name=requestTrialVisit]")?.addEventListener("change",event=>{productRequestState.trialVisitId=event.target.value;const t=requestModule.requestTrial(plant,event.target.value);const p=t&&products.find(p=>p.isActive&&p.productType==="chemical"&&String(p.name).trim().toLowerCase()===t.product.toLowerCase());if(p){productRequestState.selectedProductId=p.id;productRequestState.packageSize="";}updateModal();});
  for(const [name,key] of [["requestMassArgument","massArgument"],["requestCostArgument","costArgument"]])form.querySelector(`[name="${name}"]`)?.addEventListener("change",event=>{productRequestState[key]=event.target.checked;form.querySelector("#requestArgumentPreview").textContent=requestModule.eligibleArgument(productRequestState,savedMolarComparison(plant))||"Kein ausgewähltes passendes Potenzial.";});
  form.querySelector("[name=requestFollowUp]")?.addEventListener("change",event=>{productRequestState.followUpDate=event.target.value;});
  document.querySelector("#saveRequestRecipients").onclick=()=>{const before=employeeProfile;const offer=String(document.querySelector("#requestModalContent [name=offerRequestEmail]")?.value||"").trim(),order=String(document.querySelector("#requestModalContent [name=orderRequestEmail]")?.value||"").trim();if([offer,order].some(value=>value&&!requestModule.validRequestEmail(value))){alert("Bitte gültige interne E-Mail-Adressen eingeben.");return;}employeeProfile={...employeeProfile,offerRequestEmail:offer,orderRequestEmail:order};if(!saveEmployeeProfile()){employeeProfile=before;return;}updateModal();};
  form.querySelector("#saveRequestDraft").onclick=()=>saveRequestDraftSafely(plant,form);
  form.querySelector("[data-request-export]").onclick=()=>requestRecoveryExport(plant,requestModule.normalizeRequestRecord({...productRequestState,status:"draft",snapshot:null}));
  form.querySelector("[name=requestUrgency]")?.addEventListener("change",event=>{productRequestState.urgency=event.target.value;});
  form.querySelector("[name=requestDesiredDate]")?.addEventListener("change",event=>{productRequestState.desiredDate=event.target.value;});
  form.querySelector("[name=requestSearch]")?.addEventListener("input",event=>{productRequestState.search=event.target.value;updateModal();});
  form.querySelector("[name=requestProductTypeFilter]")?.addEventListener("change",event=>{productRequestState.productTypeFilter=event.target.value;updateModal();});
  form.querySelector("[name=requestProductId]")?.addEventListener("change",event=>{productRequestState.selectedProductId=event.target.value;productRequestState.packageSize="";updateModal();});
  form.querySelector("[name=requestPackageSize]")?.addEventListener("change",event=>{productRequestState.packageSize=event.target.value;});
  form.querySelector("[name=requestQuantity]")?.addEventListener("input",event=>{productRequestState.quantity=Math.max(1,Number(event.target.value)||1);});
  form.querySelector("#requestRemark")?.addEventListener("input",event=>{productRequestState.remark=event.target.value;});
  form.querySelector("#addRequestPosition")?.addEventListener("click",()=>{
    const productId=String(form.querySelector("[name=requestProductId]")?.value||"").trim();
    const product=productById(productId);
    if(!product){alert("Bitte ein Produkt auswählen.");return;}
    const position=requestModule.normalizeRequestPosition({
      productId,productName:product.name,productType:product.productType,packageSize:productRequestState.packageSize,quantity:productRequestState.quantity,productImageUrl:product.imageUrl
    });
    const validation=requestModule.validateRequestPosition(position);
    if(!validation.valid){alert(validation.errors.join("\n"));return;}
    productRequestDirty=true;registerFieldEditor(document.querySelector('#requestModal')).mark();
    productRequestState.positions=[...productRequestState.positions,position];
    productRequestState.quantity=1;productRequestState.packageSize="";productRequestState.selectedProductId="";productRequestState.search="";
    updateModal();
  });
  form.addEventListener("submit",async event=>{event.preventDefault();
    if(requestSaving||requestRecovery)return;
    if(productRequestStep!==3){gotoStep(Math.min(3,productRequestStep+1));return;}
    if(!communicationAllowed()){alert("In diesem Arbeitsbereich werden keine externen Mailvorlagen geöffnet.");return;}
    const result=requestModule.prepareRequest(productRequestState,{plant,profile:employeeProfile,comparison:savedMolarComparison(plant),employee:employeeDisplayName()});
    if(result.errors.length){alert(result.errors.join("\n"));return;}
    const r=result.record,mail=r.snapshot.mail;
    if(mailtoHref(mail).length>12000){alert("Die Mailvorlage ist zu lang. Bitte Positionen auf mehrere Anfragen aufteilen.");return;}
    if(!await persistRequest(plant,r))return;
    closeProductRequestModal();
    showPlantDashboard("sales");
    openMailClient(mail);
  });
  form.querySelectorAll('[data-remove-request-position]').forEach(button=>button.addEventListener("click",()=>{
    const index=Number(button.dataset.removeRequestPosition);
    if(Number.isNaN(index)) return;
    productRequestDirty=true;registerFieldEditor(document.querySelector('#requestModal')).mark();
    productRequestState.positions=productRequestState.positions.filter((_,i)=>i!==index);
    updateModal();
  }));
}
function renderProductRequestModal(){
  return `<div class="request-modal-backdrop" id="requestModalBackdrop" hidden></div>
    <section class="request-modal" id="requestModal" role="dialog" aria-modal="true" aria-labelledby="requestModalTitle" hidden>
      <header class="request-modal-header"><div><h2 id="requestModalTitle">Angebot anfordern</h2><p id="requestModalPlant" class="form-note"></p></div><button type="button" class="button secondary compact" id="closeRequestModal">Schließen</button></header>
      <div id="requestModalContent"></div>
    </section>`;
}
function openProductRequestModal(plant,record=null,recovery=null){
  clearTimeout(requestCloseTimer);requestDraft(plant,record,recovery);
  const backdrop=document.querySelector("#requestModalBackdrop");
  const modal=document.querySelector("#requestModal");
  const content=document.querySelector("#requestModalContent");
  if(!backdrop||!modal||!content) return;
  content.innerHTML=renderProductRequestSection(plant);
  document.querySelector("#requestModalTitle").textContent=requestWizardTitle();
  document.querySelector("#requestModalPlant").textContent=plant.master?.name||"Unbenannte Anlage";
  bindProductRequestForm(plant);
  modal.hidden=false;backdrop.hidden=false;
  registerFieldEditor(modal,{isDirty:()=>productRequestDirty,onDiscard:()=>closeProductRequestModal()});
  requestAnimationFrame(()=>{backdrop.classList.add("open");modal.classList.add("open");});
  document.body.classList.add("modal-open");
  const closeButton=document.querySelector("#closeRequestModal");
  const closeDraft=()=>{if(!requestSaving&&discardFieldEdits(modal))closeProductRequestModal();};
  if(closeButton) closeButton.onclick = closeDraft;
  backdrop.onclick = closeDraft;
}
function closeProductRequestModal(){
  const backdrop=document.querySelector("#requestModalBackdrop");
  const modal=document.querySelector("#requestModal");
  if(!backdrop||!modal||modal.hidden) return;
  productRequestDirty=false;
  registerFieldEditor(modal).clean();
  modal.classList.remove("open");backdrop.classList.remove("open");
  document.body.classList.remove("modal-open");
  backdrop.onclick = null;
  requestCloseTimer=setTimeout(()=>{modal.hidden=true;backdrop.hidden=true;},220);
}
function bindProductRequestActions(plant){
  void refreshRequestRecovery(plant);
  $$('[data-sales-quick]').forEach(button=>button.onclick=()=>{const action=button.dataset.salesQuick;if(action==='request')return;if(action==='report')return showGlobalPage('reports');if(action==='supply'){const section=$('#commercialSupplySection');if(!section){alert('Versorgungsprognose nicht verfügbar.');return;}const details=section.querySelectorAll('[data-supply-details]');if(details.length===1){details[0].open=true;details[0].scrollIntoView({block:'start'});}else section.scrollIntoView({block:'start'});return;}const selector={order:'[data-direct-order]',offer:'[data-new-offer]'}[action];const target=selector&&$(selector);if(target)target.click();else alert('Diese Funktion ist im aktuellen Arbeitsmodus nicht verfügbar.');});
  bindContractSection(document.querySelector('[data-contract-section]'),plant,products,employeeProfile,{save:persistPlants,onChange:()=>showPlantDashboard('sales'),makeId});
  const openButtons=$$("#openRequestModal");
  openButtons.forEach(button=>button.addEventListener("click",()=>openProductRequestModal(plant)));
  const find=id=>(plant.productRequests||[]).find(r=>r.id===id);
  $$("[data-request-edit]").forEach(b=>b.onclick=()=>{const r=find(b.dataset.requestEdit);if(r?.status==="draft")openProductRequestModal(plant,r);});
  $$("[data-request-reopen]").forEach(b=>b.onclick=()=>{const r=find(b.dataset.requestReopen);if(!communicationAllowed())return alert("Keine externe Mailvorlage in diesem Arbeitsbereich.");if(r?.status==="prepared"&&requestModule.validRequestEmail(r.snapshot?.mail?.to))openMailClient(r.snapshot.mail);});
  const transition=async (id,status)=>{const r=find(id);if(!r)return;const next=requestModule.transitionRequest(r,status,{employee:employeeDisplayName()});if(next&&await persistRequest(plant,next))showPlantDashboard("sales");};
  $$("[data-request-confirm]").forEach(b=>b.onclick=()=>{if(confirm("Wurde diese interne Anfrage tatsächlich versendet?"))transition(b.dataset.requestConfirm,"requested");});
  $$("[data-request-cancel]").forEach(b=>b.onclick=()=>{if(confirm("Anfrage lokal als zurückgezogen kennzeichnen? Bereits gesendete E-Mails werden dadurch nicht widerrufen."))transition(b.dataset.requestCancel,"cancelled");});
  $$("[data-request-followup]").forEach(b=>b.onclick=async ()=>{const r=find(b.dataset.requestFollowup);if(r?.status!=="requested"||!r.followUpDate)return;const exists=(plant.actions||[]).some(a=>a.followUpType==="internal-request"&&a.followUpSourceId===r.id);if(exists){alert("Eine Wiedervorlage ist bereits vorhanden.");return;}const before=plant.actions;plant.actions=[...(before||[]),{id:makeId(),title:"Interne Anfrage nachfassen: "+r.positions.map(p=>p.productName).join(", "),status:"open",priority:"normal",dueDate:r.followUpDate,component:"Vertrieb",createdAt:new Date().toISOString(),taskType:"commercial",followUpType:"internal-request",followUpSourceId:r.id,autoGenerated:false}];if(await persistPlants())showPlantDashboard("tasks");else plant.actions=before;});
}
function salesStageLabel(stage){
  return SALES_FUNNEL_STAGES.find(([id])=>id===stage)?.[1]||stage;
}
function parsePotentialValue(value=""){
  const normalized=String(value||"").replace(/\./g,"").replace(",", ".").replace(/[^0-9.-]/g,"");
  const num=Number(normalized);
  return Number.isFinite(num)?num:0;
}
function moneyLabel(value){
  return Number(value||0).toLocaleString("de-DE",{maximumFractionDigits:0});
}
function validDate(value){
  const date=new Date(value||"");
  return Number.isNaN(date.getTime())?null:date;
}
function daysSinceDate(value){
  const date=validDate(value);
  if(!date) return null;
  const now=new Date();
  return Math.max(0,Math.floor((now.getTime()-date.getTime())/86400000));
}
function salesReminderAlerts(limit=4){
  const reminders=[];
  plants.forEach(plant=>{
    const pipeline=normalizeSalesPipeline(plant.salesPipeline||{},plant.salesFunnel||{});
    (pipeline.opportunities||[]).forEach(opportunity=>{
      const orderAge=daysSinceDate(opportunity.lastOrderDate);
      const deliveryAge=daysSinceDate(opportunity.lastDeliveryDate);
      const maxAge=Math.max(orderAge??-1,deliveryAge??-1);
      if(maxAge<SALES_REMINDER_WARNING_DAYS) return;
      const orderDominant=orderAge!==null&&(deliveryAge===null||orderAge>=deliveryAge);
      const referenceLabel=orderDominant?"Bestellung":"Belieferung";
      const referenceDate=orderDominant?opportunity.lastOrderDate:opportunity.lastDeliveryDate;
      const referenceDays=orderDominant?orderAge:deliveryAge;
      reminders.push({
        level:maxAge>=SALES_REMINDER_CRITICAL_DAYS?"red":"yellow",
        maxAge,
        plantId:plant.id,
        plantName:plant.master?.name||"Unbenannte Anlage",
        opportunityTitle:opportunity.title||"Unbenannte Chance",
        referenceLabel,
        referenceDateLabel:formatShortDate(referenceDate),
        referenceDaysLabel:`vor ${referenceDays} Tagen`
      });
    });
  });
  return reminders
    .sort((a,b)=>{
      const levelWeight=x=>x.level==="red"?2:1;
      return levelWeight(b)-levelWeight(a)||b.maxAge-a.maxAge;
    })
    .slice(0,limit);
}
function salesRecencySnapshot(value){
  const date=validDate(value);
  if(!date) return {dateLabel:"–",ageLabel:"Noch nicht erfasst",toneClass:"gray",statusLabel:"Unbekannt"};
  const days=daysSinceDate(value);
  if(days<=35) return {dateLabel:formatShortDate(value),ageLabel:`vor ${days} Tagen`,toneClass:"green",statusLabel:"Aktuell"};
  if(days<=70) return {dateLabel:formatShortDate(value),ageLabel:`vor ${days} Tagen`,toneClass:"yellow",statusLabel:"Beobachten"};
  return {dateLabel:formatShortDate(value),ageLabel:`vor ${days} Tagen`,toneClass:"red",statusLabel:"Abwanderungsrisiko"};
}
function latestPipelineDate(opportunities,key){
  const entries=(opportunities||[])
    .map(item=>item?.[key])
    .map(value=>({value,date:validDate(value)}))
    .filter(entry=>entry.date)
    .sort((a,b)=>b.date.getTime()-a.date.getTime());
  return entries[0]?.value||"";
}
function suggestedSalesStage(plant,opportunity){
  const communications=plant.communications||[];
  const offers=communications.filter(entry=>/angebot/i.test(entry.title||"")).length;
  const orders=communications.filter(entry=>/bestell|auftrag/i.test(entry.title||"")).length;
  const doneVisits=(plant.visits||[]).filter(visit=>visit.status==="done").length;
  const orderAge=daysSinceDate(opportunity?.lastOrderDate);
  if(orderAge!==null&&orderAge>120){
    return {stage:"offer",reason:`Letzte Bestellung liegt ${orderAge} Tage zurück. Reaktivierung über neues Angebot empfohlen.`};
  }
  if(orders>0) return {stage:"order",reason:"Mindestens ein Auftrag/Bestellkontakt dokumentiert."};
  if(offers>0) return {stage:"offer",reason:"Mindestens ein Angebotskontakt dokumentiert."};
  if(doneVisits>0) return {stage:"trial",reason:"Abgeschlossene Einsätze deuten auf eine aktive Erprobung hin."};
  if(communications.length>0) return {stage:"analysis",reason:"Es gibt Kommunikation, aber noch keine Angebots-/Auftragsaktivität."};
  if(String(opportunity?.nextStep||"").trim()) return {stage:"analysis",reason:"Nächster Schritt ist gesetzt, die Chance ist in Bearbeitung."};
  return {stage:"analysis",reason:"Keine verwertbaren Vertriebssignale erkannt."};
}
function salesFunnelMetrics(plant,pipeline){
  const opportunities=Array.isArray(pipeline?.opportunities)?pipeline.opportunities:[];
  const openDeals=opportunities.filter(item=>item.stage!=="aftercare").length;
  const totalPotential=opportunities.reduce((sum,item)=>sum+parsePotentialValue(item.potentialValue),0);
  const weightedForecast=opportunities.reduce((sum,item)=>sum+parsePotentialValue(item.potentialValue)*(SALES_STAGE_PROBABILITY[item.stage]||0),0);
  const atRiskDeals=opportunities.filter(item=>{
    const age=daysSinceDate(item.lastOrderDate);
    return age===null||age>70;
  }).length;
  const latestOrderDate=latestPipelineDate(opportunities,"lastOrderDate");
  const latestDeliveryDate=latestPipelineDate(opportunities,"lastDeliveryDate");
  const communications=plant.communications||[];
  const offers=communications.filter(entry=>/angebot/i.test(entry.title||"")).length;
  const orders=communications.filter(entry=>/bestell|auftrag/i.test(entry.title||"")).length;
  const lastVisit=(plant.visits||[]).filter(v=>v.start).sort((a,b)=>new Date(b.start).getTime()-new Date(a.start).getTime())[0];
  return {
    opportunities:opportunities.length,
    openDeals,
    totalPotential,
    weightedForecast,
    atRiskDeals,
    communications:communications.length,
    offers,
    orders,
    latestOrderDate:latestOrderDate?formatShortDate(latestOrderDate):"–",
    latestDeliveryDate:latestDeliveryDate?formatShortDate(latestDeliveryDate):"–",
    lastVisitDate:lastVisit?.start?formatShortDate(lastVisit.start):"–"
  };
}
function notifyActiveSalesRemindersOnStartup(){
  const reminders=salesReminderAlerts(3);
  if(!reminders.length) return;
  const dayKey=new Date().toISOString().slice(0,10);
  try{
    const previous=JSON.parse(localStorage.getItem(STORAGE_SALES_REMINDER_NOTICE)||"null");
    if(previous?.dayKey===dayKey&&previous?.count===reminders.length) return;
  }catch{}
  localStorage.setItem(STORAGE_SALES_REMINDER_NOTICE,JSON.stringify({dayKey,count:reminders.length}));
  const top=reminders[0];
  const shouldOpen=confirm(`${reminders.length} Wiederbestell-Reminder aktiv.\n\nDringend: ${top.plantName} · ${top.opportunityTitle}\nLetzte ${top.referenceLabel}: ${top.referenceDateLabel} (${top.referenceDaysLabel})\n\nJetzt im Vertrieb öffnen?`);
  if(!shouldOpen) return;
  if(selectPlantForNavigation(top.plantId))showPlantDashboard("sales");
}
function renderSalesFunnelSection(plant){
  const pipeline=normalizeSalesPipeline(plant.salesPipeline||{},plant.salesFunnel||{});
  const opportunities=pipeline.opportunities;
  const active=opportunities.find(item=>item.id===pipeline.activeOpportunityId)||opportunities[0];
  const activeIndex=Math.max(0,SALES_FUNNEL_STAGES.findIndex(([id])=>id===active.stage));
  const history=(active.history||[]).slice(-5).reverse();
  const suggestion=suggestedSalesStage(plant,active);
  const metrics=salesFunnelMetrics(plant,pipeline);
  const orderRecency=salesRecencySnapshot(active.lastOrderDate);
  const deliveryRecency=salesRecencySnapshot(active.lastDeliveryDate);
  return `<section class="dashboard-section sales-funnel-section"><div class="section-heading"><div><p class="eyebrow">Pipeline</p><h2>Sales Funnel</h2><p class="form-note">Mehrere Chancen pro Anlage inklusive Forecast und Stage-Empfehlung.</p></div><span class="status-chip blue">Aktuell: ${esc(salesStageLabel(active.stage))}</span></div>
    <div class="sales-opportunity-bar"><div class="sales-opportunity-list">${opportunities.map((item,index)=>`<button type="button" class="sales-opportunity-chip ${item.id===active.id?"active":""}" data-sales-opp="${esc(item.id)}"><strong>${esc(item.title||`Chance ${index+1}`)}</strong><small>${esc(salesStageLabel(item.stage))}</small></button>`).join("")}</div><div class="sales-opportunity-actions"><button type="button" class="button secondary compact" id="addSalesOpportunity">+ Chance</button><button type="button" class="button secondary compact" id="duplicateSalesOpportunity">Duplizieren</button><button type="button" class="button secondary compact" id="deleteSalesOpportunity" ${opportunities.length<=1?"disabled":""}>Löschen</button></div></div>
    <div class="sales-funnel-track">${SALES_FUNNEL_STAGES.map(([id,label],index)=>`<button type="button" class="sales-funnel-step ${index===activeIndex?"active":""} ${index<activeIndex?"done":""}" data-funnel-stage="${id}" aria-pressed="${index===activeIndex?"true":"false"}"><small>Stufe ${index+1}</small><strong>${esc(label)}</strong></button>`).join("")}</div>
    <div class="info-box"><strong>Automatische Empfehlung:</strong> ${esc(salesStageLabel(suggestion.stage))} · ${esc(suggestion.reason)} ${suggestion.stage!==active.stage?`<button type="button" class="button secondary compact" id="applySuggestedStage" data-suggested-stage="${esc(suggestion.stage)}">Vorschlag übernehmen</button>`:""}</div>
    <div class="sales-funnel-metrics"><article><span>Chancen gesamt</span><strong>${metrics.opportunities}</strong></article><article><span>Offene Chancen</span><strong>${metrics.openDeals}</strong></article><article><span>Pipeline-Wert</span><strong>${moneyLabel(metrics.totalPotential)} EUR</strong></article><article><span>Gewichteter Forecast</span><strong>${moneyLabel(metrics.weightedForecast)} EUR</strong></article><article><span>Reaktivierung nötig</span><strong>${metrics.atRiskDeals}</strong></article><article><span>Kommunikation</span><strong>${metrics.communications}</strong></article><article><span>Angebote</span><strong>${metrics.offers}</strong></article><article><span>Aufträge</span><strong>${metrics.orders}</strong></article><article><span>Letzte Bestellung</span><strong>${esc(metrics.latestOrderDate)}</strong></article><article><span>Letzte Belieferung</span><strong>${esc(metrics.latestDeliveryDate)}</strong></article><article><span>Letzter Besuch</span><strong>${esc(metrics.lastVisitDate)}</strong></article></div>
    <div class="sales-recency-grid"><article class="sales-recency-card"><span>Aktive Chance: letzte Bestellung</span><strong>${esc(orderRecency.dateLabel)}</strong><small>${esc(orderRecency.ageLabel)}</small><div class="status-chip ${orderRecency.toneClass}">${esc(orderRecency.statusLabel)}</div></article><article class="sales-recency-card"><span>Aktive Chance: letzte Belieferung</span><strong>${esc(deliveryRecency.dateLabel)}</strong><small>${esc(deliveryRecency.ageLabel)}</small><div class="status-chip ${deliveryRecency.toneClass}">${esc(deliveryRecency.statusLabel)}</div></article></div>
    <form id="salesFunnelForm" class="record-form"><input type="hidden" name="salesOpportunityId" value="${esc(active.id)}"><div class="form-grid">${field("salesOpportunityTitle","Chancentitel",active.title)}${field("salesFunnelPotentialValue","Potenzialwert (EUR)",active.potentialValue,"number")}${field("salesFunnelNextStep","Nächster Schritt",active.nextStep)}${field("salesFunnelLastContact","Letzter Kontakt",active.lastContactDate,"date")}${field("salesFunnelLastOrder","Letzte Bestellung",active.lastOrderDate,"date")}${field("salesFunnelLastDelivery","Letzte Belieferung",active.lastDeliveryDate,"date")}${field("salesFunnelTargetClose","Zielabschluss",active.targetCloseDate,"date")}<label class="field-label span-2">Notizen zum Stand<textarea name="salesFunnelNotes">${esc(active.notes||"")}</textarea></label></div><div class="section-actions"><button type="submit" class="button primary">Chance speichern</button><button type="button" class="button secondary" id="openRequestModal">Anfrage vorbereiten</button></div></form>
    <article class="record-card sales-funnel-history"><h2>Letzte Phasenwechsel (${esc(active.title||"Chance")})</h2>${history.length?`<ul>${history.map(item=>`<li><strong>${esc(salesStageLabel(item.stage))}</strong><span>${esc(formatShortDate(item.changedAt))}</span><small>${esc(item.note||"Phasenwechsel")}</small></li>`).join("")}</ul>`:`<div class="empty-panel compact"><p>Noch keine Phasenwechsel dokumentiert.</p></div>`}</article>
  </section>`;
}
function bindSalesFunnelActions(plant){
  const pipeline=normalizeSalesPipeline(plant.salesPipeline||{},plant.salesFunnel||{});
  const getActiveOpportunity=()=>pipeline.opportunities.find(item=>item.id===pipeline.activeOpportunityId)||pipeline.opportunities[0];
  const persist=async ()=>{
    plant.salesPipeline=pipeline;
    const active=getActiveOpportunity();
    // Legacy mirror keeps backward compatibility for previously stored single-funnel consumers.
    plant.salesFunnel=normalizeSalesFunnel(active||{});
    plant.updatedAt=new Date().toISOString();
    return await persistPlants();
  };
  $$('[data-sales-opp]').forEach(button=>button.addEventListener('click',async ()=>{
    const id=button.dataset.salesOpp;
    if(!id||id===pipeline.activeOpportunityId) return;
    pipeline.activeOpportunityId=id;
    if(await persist())showPlantDashboard("sales");
  }));
  $("#addSalesOpportunity")?.addEventListener("click",async ()=>{
    const nextIndex=pipeline.opportunities.length+1;
    const created=normalizeSalesOpportunity({title:`Chance ${nextIndex}`});
    pipeline.opportunities=[...pipeline.opportunities,created];
    pipeline.activeOpportunityId=created.id;
    if(await persist())showPlantDashboard("sales");
  });
  $("#duplicateSalesOpportunity")?.addEventListener("click",async ()=>{
    const active=getActiveOpportunity();
    if(!active) return;
    const duplicate=normalizeSalesOpportunity({...active,id:makeId(),title:`${active.title} (Kopie)`,history:[]});
    pipeline.opportunities=[...pipeline.opportunities,duplicate];
    pipeline.activeOpportunityId=duplicate.id;
    if(await persist())showPlantDashboard("sales");
  });
  $("#deleteSalesOpportunity")?.addEventListener("click",async ()=>{
    if(pipeline.opportunities.length<=1){alert("Mindestens eine Chance muss erhalten bleiben.");return;}
    const active=getActiveOpportunity();
    if(!active) return;
    if(!confirm(`Chance „${active.title}“ wirklich löschen?`)) return;
    pipeline.opportunities=pipeline.opportunities.filter(item=>item.id!==active.id);
    pipeline.activeOpportunityId=pipeline.opportunities[0]?.id||"";
    if(await persist())showPlantDashboard("sales");
  });
  $$('[data-funnel-stage]').forEach(button=>button.addEventListener('click',async ()=>{
    const active=getActiveOpportunity();
    if(!active) return;
    const nextStage=button.dataset.funnelStage;
    if(!nextStage||nextStage===active.stage) return;
    active.history=[...(active.history||[]),{stage:nextStage,changedAt:new Date().toISOString(),note:`Wechsel von ${salesStageLabel(active.stage)} zu ${salesStageLabel(nextStage)}`}].slice(-20);
    active.stage=nextStage;
    active.updatedAt=new Date().toISOString();
    if(await persist())showPlantDashboard("sales");
  }));
  $("#applySuggestedStage")?.addEventListener("click",async event=>{
    const stage=event.currentTarget.dataset.suggestedStage;
    const active=getActiveOpportunity();
    if(!stage||!active||stage===active.stage) return;
    active.history=[...(active.history||[]),{stage,changedAt:new Date().toISOString(),note:`Vorschlag übernommen: ${salesStageLabel(stage)}`}].slice(-20);
    active.stage=stage;
    active.updatedAt=new Date().toISOString();
    if(await persist())showPlantDashboard("sales");
  });
  const form=$("#salesFunnelForm");
  if(!form) return;
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    const active=getActiveOpportunity();
    if(!active) return;
    const fd=new FormData(form);
    active.title=String(fd.get("salesOpportunityTitle")||"").trim()||active.title;
    active.potentialValue=String(fd.get("salesFunnelPotentialValue")||"").trim();
    active.nextStep=String(fd.get("salesFunnelNextStep")||"").trim();
    active.lastContactDate=String(fd.get("salesFunnelLastContact")||"").trim();
    active.lastOrderDate=String(fd.get("salesFunnelLastOrder")||"").trim();
    active.lastDeliveryDate=String(fd.get("salesFunnelLastDelivery")||"").trim();
    active.targetCloseDate=String(fd.get("salesFunnelTargetClose")||"").trim();
    active.notes=String(fd.get("salesFunnelNotes")||"").trim();
    active.updatedAt=new Date().toISOString();
    if(await persist())showPlantDashboard("sales");
  });
}
function renderPlantVisitsPage(plant){return `${renderVisits(plant)}${renderPlantTimeline(plant)}`;}
function renderPlantTasksPage(plant){return renderActionCenter(plant);}
function renderPlantSalesPage(plant){
  return `<section class="sales-quick-actions" aria-label="Vertrieb Schnellzugriff"><h2>Vertriebsaktionen</h2><div class="sales-quick-grid"><button type="button" class="button primary" data-sales-quick="order">Bestellung erfassen</button><button type="button" class="button secondary" id="openRequestModal" data-sales-quick="request">Angebot anfragen</button><button type="button" class="button secondary" data-sales-quick="offer">Kundenangebot erfassen</button><button type="button" class="button secondary" data-sales-quick="supply">Bestand aktualisieren</button><button type="button" class="button secondary" data-sales-quick="report">Freitagsauswertung</button></div></section><details class="plant-overview-detail sales-pipeline-detail"><summary>Vertriebsstatus & Chancen</summary>${renderSalesFunnelSection(plant)}</details>
    ${requestHistoryMarkup(plant)}
    ${contractSection(plant,products,employeeProfile)}
    ${renderProductRequestModal()}`;
}
function renderPlantRecordPage(plant){
  const primary=plant.contacts?.[0],mapUrls=googleMapsUrls(plant);
  const operatorLookupNote = plant.operatorLookup?.status
    ? plant.operatorLookup.status === "found"
      ? `Betreiber/Verband automatisch gefunden${plant.operatorLookup.operator?.name?`: ${plant.operatorLookup.operator.name}`:""}`
      : plant.operatorLookup.status === "not-found"
        ? "Kein Betreiber/Verband automatisch gefunden."
        : plant.operatorLookup.status === "error"
          ? `Betreiber-Suche fehlgeschlagen: ${plant.operatorLookup.error||"Bitte manuell prüfen."}`
          : "Betreiber-Suche ausgeführt."
    : "Automatische Betreiber-Suche noch nicht ausgeführt.";
  return `<section class="map-section"><div class="map-frame-wrap">${locationQuery(plant)?`<iframe class="map-frame" title="Standort der Anlage" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapUrls.embed}"></iframe>`:`<div class="map-placeholder"><strong>Kein Standort hinterlegt</strong><span>Adresse oder GPS-Koordinaten ergänzen.</span></div>`}</div>
  <article class="map-info-card"><p class="eyebrow">Standort und Anfahrt</p><h2>${esc([plant.address.street,[plant.address.postalCode,plant.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")||"Adresse fehlt")}</h2><p>${plant.address.latitude&&plant.address.longitude?`Breitengrad: ${esc(plant.address.latitude)} · Längengrad: ${esc(plant.address.longitude)}`:plant.address.gps?`GPS: ${esc(plant.address.gps)}`:"Navigation erfolgt über die hinterlegte Anlagenadresse."}</p>${locationQuery(plant)?mapsButtons(plant):""}<p class="form-note">${esc(operatorLookupNote)}</p><div class="access-quick"><div><span>Parken</span><strong>${esc(plant.access?.parking||"–")}</strong></div><div><span>Zufahrt</span><strong>${esc(plant.access?.gate||"–")}</strong></div><div><span>Anmeldung</span><strong>${esc(plant.access?.registration||"–")}</strong></div><div><span>PSA</span><strong>${esc(plant.access?.ppe||"–")}</strong></div></div></article></section>
  <div class="record-grid"><article class="record-card"><h2>Anlage</h2><dl><div><dt>Anlagennummer</dt><dd>${esc(plant.master.internalNumber||"–")}</dd></div><div><dt>Adresse</dt><dd>${esc([plant.address.street,[plant.address.postalCode,plant.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")||"–")}</dd></div><div><dt>Ausbaugröße</dt><dd>${plant.master.capacityPE?`${fmtInteger(plant.master.capacityPE)} EW`:"–"}</dd></div><div><dt>Tatsächliche Belastung</dt><dd>${plant.master.actualPE?`${fmtInteger(plant.master.actualPE)} EW`:"–"}</dd></div><div><dt>Hauptverfahren</dt><dd>${esc(processLabel(plant.master.mainProcess||plant.master.process))}</dd></div><div><dt>Weitere Stufen</dt><dd>${esc(processStageLabels(plant.master.processStages).join(", ")||"–")}</dd></div></dl></article>
  <article class="record-card"><h2>Betreiber</h2><dl><div><dt>Name</dt><dd>${esc(plant.operator.name||"–")}</dd></div><div><dt>Zweckverband</dt><dd>${esc(plant.operator.association||"–")}</dd></div><div><dt>Kundennummer</dt><dd>${esc(plant.operator.customerNumber||"–")}</dd></div><div><dt>Gemeinde</dt><dd>${esc(plant.operator.municipality||"–")}</dd></div><div><dt>Landkreis</dt><dd>${esc(plant.operator.district||"–")}</dd></div><div><dt>Bundesland</dt><dd>${esc(plant.operator.state||"–")}</dd></div><div><dt>Gemeindeschlüssel</dt><dd>${esc(plant.operator.municipalityKey||"–")}</dd></div><div><dt>Telefon</dt><dd>${telLink(plant.operator.phone)}</dd></div><div><dt>E-Mail</dt><dd>${mailLink(plant.operator.email)}</dd></div><div><dt>Quelle</dt><dd>${esc(plant.operator.lookupSource||"–")}</dd></div><div><dt>Ermittelt am</dt><dd>${esc(plant.operator.lookupDate||"–")}</dd></div><div><dt>Status</dt><dd>${esc(plant.operator.lookupStatus||"IDLE")}</dd></div></dl></article>
  <article class="record-card"><h2>Hauptansprechpartner</h2><dl><div><dt>Name</dt><dd>${esc(primary?.name||"–")}</dd></div><div><dt>Funktion</dt><dd>${esc(primary?.role||"–")}</dd></div><div><dt>Telefon</dt><dd>${telLink(primary?.mobile||primary?.phone||"")}</dd></div><div><dt>E-Mail</dt><dd>${mailLink(primary?.email||"")}</dd></div></dl></article>
  <article class="record-card"><h2>Zufahrt und Besuch</h2><dl><div><dt>Parken</dt><dd>${esc(plant.access?.parking||"–")}</dd></div><div><dt>Tor / Zugang</dt><dd>${esc(plant.access?.gate||"–")}</dd></div><div><dt>Zugangscode</dt><dd>${esc(plant.access?.accessCode||"–")}</dd></div><div><dt>Besuchszeiten</dt><dd>${esc(plant.access?.openingHours||"–")}</dd></div><div><dt>Hinweise</dt><dd>${esc(plant.access?.siteNotes||"–")}</dd></div></dl></article></div>`;
}
function renderPlantSystemPage(plant){
  const visits=(plant.visits||[]).length,actions=(plant.actions||[]).length;
  return `<section class="dashboard-section system-page"><div class="section-heading"><div><p class="eyebrow">Info & System</p><h2>Abwasser-Rechner</h2></div></div>
  <div class="system-grid"><article><span>Version</span><strong>${VERSION}</strong><small>Foundation Release · Beta</small></article><article><span>Datenbestand</span><strong>${plants.length} Anlagen</strong><small>${visits} Besuche · ${actions} Aufgaben in dieser Anlage</small></article><article><span>Offline-Modus</span><strong>${navigator.onLine?'Online / offlinefähig':'Offline'}</strong><small>Lokale Speicherung im Browser</small></article><article><span>Datenmodell</span><strong>Schema ${plant.schemaVersion||'–'}</strong><small>Bestehende Daten werden weiterverwendet</small></article></div>
  <div class="record-grid"><article class="record-card"><h2>Copyright</h2><p><strong>© 2026 Mirco Krause & Sebastian Steinkohl</strong></p><p>Alle Rechte vorbehalten.</p><p>Diese Software wurde für den professionellen Einsatz im technischen Außendienst der Wasser- und Abwassertechnik entwickelt.</p></article><article class="record-card"><h2>Datenschutz</h2><p>Anlagen-, Kontakt- und Profildaten werden lokal im Browser gespeichert. Eine Übertragung an Dritte oder Cloud-Synchronisation findet in dieser Version nicht statt.</p><p>Exporte erfolgen ausschließlich durch eine bewusste Benutzeraktion.</p></article></div>
  <article class="release-notes"><h2>Release Notes 0.9.1a</h2><h3>Neu</h3><ul><li>Unterseiten für Übersicht, Technik, Einsätze, Vertrieb, Aufgaben und Akte</li><li>Persistente Anlagen-Navigation mit mobilem horizontalem Scrollen</li><li>Info-&-System-Bereich mit Copyright und Datenschutz</li></ul><h3>Verbessert</h3><ul><li>Deutlich kürzere Seiten und weniger Scrollen</li><li>Klare Trennung von Überblick, Bearbeitung und Historie</li><li>Vorbereitung für Dokumenten- und Produktbibliothek</li></ul></article></section>`;
}
function renderPlantPage(plant,page){
  const renderers={overview:renderPlantOverviewPage,chemicals:renderPlantChemicalsPage,technology:renderPlantTechnologyPage,"process-engineering":renderPlantProcessEngineeringPage,visits:renderPlantVisitsPage,sales:renderPlantSalesPage,tasks:renderPlantTasksPage,record:plant=>renderPlantRecordSections(plant,{processLabel,processStageLabels,allowExternalContact:communicationAllowed()})};
  return (renderers[page]||renderers.overview)(plant);
}
function showPlantDashboard(page){
  const plant=activePlant();if(!plant)return showPlantForm();
  if(!r44RuntimeTest){const createdTankFollowUps=ensureTankOfferFollowUps(plant);if(createdTankFollowUps)savePlants();}
  const valid=new Set(plantPages.map(([id])=>id));
  const storedPage=localStorage.getItem(STORAGE_PLANT_PAGE);
  page=valid.has(page)?page:(valid.has(storedPage)?storedPage:"overview");
  localStorage.setItem(STORAGE_PLANT_PAGE,page);
  setView("plantDashboard");setBreadcrumb("Anlagen");
  appView.innerHTML=`${plantHeader(plant,page)}${plantPageNavigation(page)}<div class="plant-page" data-current-page="${page}">${renderPlantPage(plant,page)}</div>`;
  bindPlantPageNavigation();
  $$('[data-jump-page]').forEach(b=>b.onclick=()=>showPlantDashboard(b.dataset.jumpPage));
  $$('[data-process-calculator]').forEach(button=>button.onclick=()=>selectCalculator(button.dataset.processCalculator));
  $('[data-process-all]')?.addEventListener('click',showAllCalculators);
  $('[data-process-edit]')?.addEventListener('click',()=>showPlantForm(plant.id));
  $$('[data-edit-record]').forEach(button=>button.onclick=()=>{
    const section=button.dataset.editRecord;
    if(section==="sludgeDewatering")return showDewateringForm();
    if(section==="dosingSystems")return showDosingForm();
    if(section==="tankSystems")return showTankForm();
    showPlantForm(plant.id,section);
  });
  $("#editPlant")?.addEventListener("click",()=>showPlantForm(plant.id));
  $("#editPlantMasterData")?.addEventListener("click",()=>showPlantForm(plant.id));
  $("#startVisit")?.addEventListener("click",()=>showVisitMode());
  $("#openNavigation")?.addEventListener("click",()=>{const url=googleMapsUrls(plant).navigate;if(locationQuery(plant))window.open(url,"_blank","noopener");else alert("Bitte zuerst eine Adresse oder GPS-Koordinaten hinterlegen.");});
  $("#startVisitCockpit")?.addEventListener("click",()=>showVisitMode());
  $("#completePlantPass")?.addEventListener("click",()=>showPlantForm(plant.id));
  $("#editDewatering")?.addEventListener("click",showDewateringForm);$("#editDosing")?.addEventListener("click",showDosingForm);$("#editTanks")?.addEventListener("click",showTankForm);
  $("#editParameters")?.addEventListener("click",()=>showPlantForm(plant.id));
  $("#addVisit")?.addEventListener("click",()=>showVisitForm());
  $("#startVisitMain")?.addEventListener("click",()=>showVisitMode());
  $("#quickActionForm")?.addEventListener("submit",async e=>{e.preventDefault();const fd=new FormData(e.currentTarget),title=String(fd.get("title")||"").trim();if(!title)return;if(await commitPlantOperationAsync(plant,{kind:"task.create",entry:{...Object.fromEntries(fd),id:makeId(),title}},persistPlants))showPlantDashboard("tasks");});
  $$(`[data-toggle-action]`).forEach(b=>b.onclick=async ()=>{const a=(plant.actions||[]).find(x=>x.id===b.dataset.toggleAction);if(!a)return;const wasDone=a.status==="done";if(!await commitPlantOperationAsync(plant,{kind:"task.toggle",id:a.id},persistPlants))return;showPlantDashboard("tasks");if(!wasDone)showCompletionFollowUpDialog({plant,sourceType:"task",source:plant.actions.find(x=>x.id===a.id)});});
  $$(`[data-delete-action]`).forEach(b=>b.onclick=async ()=>{if(!confirm("Aufgabe wirklich löschen?"))return;if(await commitPlantOperationAsync(plant,{kind:"task.delete",id:b.dataset.deleteAction},persistPlants))showPlantDashboard("tasks");});
  bindTaskActions();
  $$('[data-open-visit]').forEach(b=>b.onclick=()=>showVisitMode(b.dataset.openVisit));$$('[data-edit-visit]').forEach(b=>b.onclick=()=>showVisitForm(b.dataset.editVisit));
  $$('[data-visit-followup]').forEach(button=>button.onclick=()=>{
    if(!currentManualCommunicationScope()||activePlant()!==plant)return;
    const source=(plant.visits||[]).find(v=>v.id===button.dataset.visitFollowup&&v.status==="done");
    if(source)showCompletionFollowUpDialog({plant,sourceType:"visit",source,onClose:changed=>{if(changed&&button.isConnected&&activePlant()===plant&&currentManualCommunicationScope())showPlantDashboard("visits");}});
  });
  $$('[data-ics-visit]').forEach(b=>b.onclick=()=>{const v=(plant.visits||[]).find(x=>x.id===b.dataset.icsVisit);if(v)exportVisitIcs(plant,v)});
  $$('[data-delete-visit]').forEach(b=>b.onclick=async ()=>{const v=(plant.visits||[]).find(x=>x.id===b.dataset.deleteVisit);if(v&&confirm(`Termin „${v.title||"Besuch"}“ wirklich löschen?`)&&await commitPlantOperationAsync(plant,{kind:"visit.delete",id:v.id},persistPlants))showPlantDashboard("visits");});
  if(page==="overview"){bindCommercialMailActions(plant);bindRhythm(appView,plant,{save:async ()=>await persistPlants(),onChange:()=>showPlantDashboard("overview"),openTour:()=>showGlobalPage("tour")});}
  if(page==="sales"){bindSalesFunnelActions(plant);bindProductRequestActions(plant);} 
  $("#logPlantCall")?.addEventListener("click",()=>{
    if(!currentManualCommunicationScope())return alert("Arbeitsbereich geändert. Bitte Seite neu öffnen.");
    showGlobalPage("activity",{manualCall:{plantId:plant.id}});
  });
  bindCommunicationLinks(plant);
  bindDashboardActions();
}

function showLimits(){
  const plant=activePlant();if(!plant)return showPlantForm();
  setView("limits");setBreadcrumb("Grenz- und Zielwerte");
  const limits=plant.limits||structuredClone(defaultLimits);
  appView.innerHTML=`<section class="page-header"><div><p class="eyebrow">Bewertungslogik</p><h1>Grenz- und Zielwerte</h1><p class="subtitle">Anlagenspezifische Ampelgrenzen. Rechtliche Werte sind vom Nutzer anhand des Bescheids zu prüfen.</p></div></section>
  <form id="limitsForm" class="limits-list">${limits.map((l,i)=>`<article class="limit-card">
    <div><h3>${l.label}</h3><p>${l.unit} · ${l.direction==="max"?"kleiner ist besser":l.direction==="min"?"größer ist besser":"Zielbereich"}</p></div>
    ${l.direction==="range"?`
      ${field(`limit.${i}.greenMin`,"Grün von",l.greenMin,"number")}${field(`limit.${i}.greenMax`,"Grün bis",l.greenMax,"number")}
      ${field(`limit.${i}.warningMin`,"Warnbereich von",l.warningMin,"number")}${field(`limit.${i}.warningMax`,"Warnbereich bis",l.warningMax,"number")}
    `:`
      ${field(`limit.${i}.target`,"Betriebsziel",l.target,"number")}${field(`limit.${i}.warning`,"Warnschwelle",l.warning,"number")}
      ${field(`limit.${i}.legal`,"Genehmigungswert optional",l.legal??"","number")}
    `}
  </article>`).join("")}<div class="sticky-form-actions"><button type="button" class="button secondary" id="resetLimits">Standardwerte</button><button class="button primary" type="submit">Grenzen speichern</button></div></form>`;
  enableDecimalInputs(appView);
  $("#resetLimits").onclick=async ()=>{plant.limits=structuredClone(defaultLimits);await persistPlants();showLimits()};
  $("#limitsForm").onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.currentTarget);
    limits.forEach((l,i)=>{
      const props=l.direction==="range"?["greenMin","greenMax","warningMin","warningMax"]:["target","warning","legal"];
      props.forEach(prop=>{const v=fd.get(`limit.${i}.${prop}`);l[prop]=v===""?null:Number(v)});
    });
    plant.limits=limits;plant.updatedAt=new Date().toISOString();await persistPlants();showTraffic();
  };
}
function showTraffic(){
  const plant=activePlant();if(!plant)return showPlantForm();
  setView("traffic");setBreadcrumb("Ampelübersicht");
  const evals=evaluations(plant);
  appView.innerHTML=`<section class="page-header"><div><p class="eyebrow">Anlagenbewertung</p><h1>Ampelübersicht</h1><p class="subtitle">${esc(plant.master.name||"Unbenannte Anlage")} · Bewertung anhand der hinterlegten anlagenspezifischen Grenzen.</p></div><button class="button secondary" id="configureLimits">Grenzen konfigurieren</button></section>
  ${renderTechnicalAssets(plant)}
  ${renderTrafficSummary(plant)}
  <div class="traffic-grid">${evals.map(item=>`<article class="traffic-card ${item.evaluation.level}">
    <div class="traffic-card-head"><span class="traffic-light ${item.evaluation.level}"></span><span>${item.label}</span></div>
    <strong>${fmt(item.value)} <small>${item.unit}</small></strong>
    <p>${item.evaluation.label}</p><small>${item.evaluation.reason}</small>
  </article>`).join("")}</div>
  <div class="info-box"><strong>Hinweis:</strong> Die Ampel ist eine betriebliche Orientierung. Genehmigungswerte, Messunsicherheiten, Messstellen, Temperatur, Verfahren und weitere Randbedingungen sind separat zu berücksichtigen.</div>`;
  $("#configureLimits").onclick=showLimits;
}

function showProfile(){
  setView("profile");setBreadcrumb("Mitarbeiterprofil");
  const p=employeeProfile,full=employeeDisplayName();
  appView.innerHTML=`<section class="page-header"><div><p class="eyebrow">Außendienst</p><h1>Mitarbeiterprofil</h1><p class="subtitle">Persönliche Kontaktdaten, digitale Visitenkarte und lokale Datensicherung.</p></div><button class="button primary" id="editEmployeeProfile">Profil bearbeiten</button></section>
  <section class="employee-profile-layout"><article class="employee-card"><div class="employee-card-head"><div class="employee-large-avatar">${esc((p.firstName?.[0]||p.lastName?.[0]||"P").toUpperCase())}</div><div><h2>${esc(full)}</h2><p>${esc(p.jobTitle||"Funktion nicht hinterlegt")}</p><strong>${esc(p.company||"")}</strong></div></div>
  <dl class="employee-contact-list"><div><dt>Mobil</dt><dd>${telLink(p.mobile)}</dd></div><div><dt>Telefon</dt><dd>${telLink(p.phone)}</dd></div><div><dt>E-Mail</dt><dd>${mailLink(p.email)}</dd></div><div><dt>Region</dt><dd>${esc(p.region||"–")}</dd></div><div><dt>Niederlassung</dt><dd>${esc(p.branch||"–")}</dd></div><div><dt>Personalnummer</dt><dd>${esc(p.employeeNumber||"–")}</dd></div></dl></article>
  <article class="qr-profile-card"><p class="eyebrow">Digitale Visitenkarte</p><h2>Kontakt-QR-Code</h2><div class="qr-code">${qrSvg(employeeVCard())}</div><p>Der QR-Code enthält eine vCard und kann mit der Smartphone-Kamera gescannt werden.</p><button class="button secondary" id="downloadVCard">Kontaktdatei herunterladen</button></article></section>
  <section class="profile-dashboard-grid"><article class="cockpit-panel"><div class="panel-title"><div><p class="eyebrow">Arbeitsübersicht</p><h2>Mein Dashboard</h2></div></div><div class="cockpit-metrics"><div><strong>${plants.length}</strong><span>Anlagen lokal</span></div><div><strong>${upcomingVisits(99).length}</strong><span>Kommende Termine</span></div><div><strong>${plants.reduce((n,x)=>n+(x.visits||[]).filter(v=>v.status!=="done"&&v.status!=="cancelled").length,0)}</strong><span>Offene Besuche</span></div></div></article>
  <article class="cockpit-panel"><div class="panel-title"><div><p class="eyebrow">Datenschutz & Offline</p><h2>Lokales Teilbackup</h2></div></div><p>Das bisherige JSON-Format enthält Profil, Anlagen und Produktstammdaten, jedoch nicht alle Berechnungen, IndexedDB und Originaldateien. Es ist unverschlüsselt.</p><div class="profile-backup-actions"><button class="button secondary" id="exportFullBackup">Teilbackup exportieren</button><label class="button secondary file-label-inline">Teilbackup auswählen (Alt-Import)<input id="importFullBackup" type="file" accept=".json,application/json"></label></div><p class="muted-small">Der bisherige Teilimport kann vorhandene Daten nach Bestätigung ersetzen. Er ist keine vollständige Wiederherstellung. Die lesende Archivprüfung befindet sich unter Datensicherung.</p></article></section>`;
  $("#editEmployeeProfile").onclick=showProfileForm;$("#downloadVCard").onclick=downloadVCard;$("#exportFullBackup").onclick=()=>downloadJson(`abwasser-rechner-sicherung-${new Date().toISOString().slice(0,10)}.json`,{schema:"abwasser-rechner-backup-v1",version:VERSION,exportedAt:new Date().toISOString(),employeeProfile,plants:plants.map(serializeStoredPlant),products,activePlantId});
  $("#importFullBackup").onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.plants)||!data.employeeProfile)throw new Error("Keine gültige Sicherung im bisherigen Teilbackup-Format");if(!confirm("Vorhandene Profil- und Anlagendaten durch diese Sicherung ersetzen?"))return;if(r44RuntimeTest)throw Error("Teilbackup ist im IndexedDB-Testbereich nicht als Restore freigegeben.");requireWritablePlants();parsePlantSnapshot(JSON.stringify(data.plants));plants=data.plants.map(hydrateStoredPlant);products=Array.isArray(data.products)?data.products.map(normalizeProduct):products;saveProducts();employeeProfile=normalizeEmployeeProfile(data.employeeProfile);activePlantId=data.activePlantId&&plants.some(x=>x.id===data.activePlantId)?data.activePlantId:plants[0]?.id||"";if(await persistPlants()&&saveEmployeeProfile())showProfile();}catch(err){alert(`Import nicht möglich: ${err.message}`)}finally{e.target.value="";}};
}
function showProfileForm(){
  setView("profileForm");setBreadcrumb("Mitarbeiterprofil › Bearbeiten");const p=employeeProfile;
  appView.innerHTML=`<form id="employeeProfileForm" class="record-form"><section class="page-header"><div><p class="eyebrow">Außendienst</p><h1>Profil bearbeiten</h1><p class="subtitle">Diese Daten werden lokal gespeichert und für die digitale Visitenkarte verwendet.</p></div></section><section class="form-section"><div class="form-grid">${field("firstName","Vorname",p.firstName)}${field("lastName","Nachname",p.lastName)}${field("jobTitle","Funktion",p.jobTitle)}${field("company","Unternehmen",p.company)}${field("department","Abteilung",p.department)}${field("employeeNumber","Personalnummer",p.employeeNumber)}${field("region","Vertriebsgebiet / Region",p.region)}${field("branch","Niederlassung",p.branch)}${field("email","E-Mail",p.email,"email")}${field("offerRequestEmail","Interner Angebotsempfänger Österreich",p.offerRequestEmail,"email")}${field("orderRequestEmail","Interner Bestellempfänger Customer Service",p.orderRequestEmail,"email")}${phoneField("mobile","Mobiltelefon",p.mobile)}${phoneField("phone","Festnetz",p.phone)}${field("website","Webseite",p.website,"url")}${field("street","Straße und Hausnummer",p.street)}${field("postalCode","PLZ",p.postalCode)}${field("city","Ort",p.city)}${field("country","Land",p.country)}<label class="field-label span-2">Bemerkungen<textarea name="notes">${esc(p.notes)}</textarea></label></div></section><div class="sticky-form-actions"><button type="button" class="button secondary" id="cancelEmployeeProfile">Abbrechen</button><button type="submit" class="button primary">Profil speichern</button></div></form>`;
  const form=$("#employeeProfileForm");$("#cancelEmployeeProfile").onclick=showProfile;form.onsubmit=e=>{e.preventDefault();const fd=new FormData(form),next=normalizeEmployeeProfile();for(const key of Object.keys(next)){if(key==="schemaVersion"||key==="mobile"||key==="phone")continue;if(fd.has(key))next[key]=String(fd.get(key)||"").trim();}next.mobile=combinePhone(fd,"mobile");next.phone=combinePhone(fd,"phone");if([next.offerRequestEmail,next.orderRequestEmail].some(value=>value&&!requestModule.validRequestEmail(value))){alert("Bitte gültige interne Empfängeradressen eingeben.");return;}employeeProfile=next;if(saveEmployeeProfile())showProfile();};
}

function openMobileSidebar(){$("#sidebar").classList.add("mobile-open");$("#sidebarBackdrop").classList.add("visible");document.body.classList.add("menu-open")}
function closeMobileSidebar(){$("#sidebar").classList.remove("mobile-open");$("#sidebarBackdrop").classList.remove("visible");document.body.classList.remove("menu-open")}
function downloadJson(filename,data){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}

// Recheck at activation, including markup that was rendered before a workspace switch.
for(const type of ["click","auxclick"])document.addEventListener(type,event=>{
  const link=event.target.closest?.('a[href^="tel:" i],a[href^="mailto:" i]');
  if(link&&!communicationAllowed()){event.preventDefault();event.stopImmediatePropagation();}
},true);
$$('[data-primary-view]').forEach(button=>button.onclick=()=>{
  const target=button.dataset.primaryView;
  if(target==="plants")showApplication("plants");
  else if(target==="calculators")showAllCalculators();
  closeMobileSidebar();
});
$$('[data-global-view]').forEach(button=>button.onclick=()=>{showGlobalPage(button.dataset.globalView);closeMobileSidebar();});
const showAllButton=$("#showAllCalculators");if(showAllButton)showAllButton.onclick=()=>{showAllCalculators();closeMobileSidebar()};
$("#homeButton").onclick=()=>showGlobalPage("today");
$("#breadcrumbHome").onclick=()=>showGlobalPage("today");$("#profileButton").onclick=showProfile;$("#profileMenuButton").onclick=()=>{showProfile();closeMobileSidebar()};$("#sidebarOpen").onclick=openMobileSidebar;$("#sidebarClose").onclick=closeMobileSidebar;$("#sidebarBackdrop").onclick=closeMobileSidebar;$("#printButton").onclick=()=>window.print();
$("#workspaceNavButton").onclick=()=>{closeMobileSidebar();$("#profileButton").click()};
$("#activePlantSelect").onchange=e=>{if(selectPlantForNavigation(e.target.value))showPlantDashboard();else renderPlantSelector()};
$("#managePlantsButton").onclick=()=>{showApplication("plants");closeMobileSidebar()};
$("#newPlantButton").onclick=()=>{showPlantForm();closeMobileSidebar()};
$$("[data-view]").forEach(b=>b.onclick=()=>{showApplication(b.dataset.view);closeMobileSidebar()});
$$("[data-static-toggle]").forEach(b=>b.onclick=()=>{
  const group=b.closest(".menu-group");group.classList.toggle("open");b.setAttribute("aria-expanded",group.classList.contains("open"));
});
$("#searchInput").oninput=e=>{state.query=e.target.value;if(state.query)showSearchResults();else if(state.view==="calculators")showSearchResults()};
$("#clearSearch").onclick=()=>{$("#searchInput").value="";state.query="";showGlobalPage("today")};
$("#favoriteFilter").onclick=()=>{state.favoritesOnly?showHome():showFavorites();closeMobileSidebar()};
$("#exportPlantButton").onclick=()=>{
  const plant=activePlant();if(!plant)return alert("Bitte zuerst eine Anlage auswählen.");
  const safe=(plant.master.name||"klaeranlage").toLowerCase().replace(/[^a-z0-9äöüß]+/gi,"-").replace(/^-|-$/g,"");
  downloadJson(`${safe||"klaeranlage"}-anlagenakte.json`,{schema:"abwasser-rechner-plant-v1",exportedAt:new Date().toISOString(),plant});
};
$("#importPlantInput").onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text());const imported=parsed.plant||parsed;
    if(!imported.master||!imported.address||!imported.operator)throw new Error("Ungültige Anlagenakte");
    imported.id=crypto.randomUUID();imported.createdAt=new Date().toISOString();imported.updatedAt=new Date().toISOString();
    imported.limits=imported.limits||structuredClone(defaultLimits);imported.contacts=imported.contacts||[];imported.parameters=imported.parameters||{};imported.access=imported.access||{};imported.visits=imported.visits||[];
    const previousPlants=plants,previousActive=activePlantId;
    plants=[...plants,imported];activePlantId=imported.id;
    if(await persistPlants())showPlantDashboard();
    else{plants=previousPlants;activePlantId=previousActive;}
  }catch(err){alert(`Import nicht möglich: ${err.message}`)}
  e.target.value="";
};

let deferredPrompt=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;$("#installButton").classList.remove("hidden")});
$("#installButton").onclick=async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;$("#installButton").classList.add("hidden")};
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("service-worker.js",{updateViaCache:"none"}));
window.addEventListener("popstate",event=>restoreNavigationFromHistory(event.state));

async function bootstrap(){
  if(r44RuntimeTest){
    try{
      const repository=createPlantRepository();
      if(![STORAGE_TEST_SCOPE,"production","demo"].includes(r44Scope))throw Error("Unbekannter Test-Arbeitsbereich.");
      if(r44Scope===STORAGE_TEST_SCOPE)await repository.initializeWriteTest();
      const snapshot=await repository.readWorkspace(r44Scope);
      if(!snapshot||snapshot.marker.state!=="active")throw Error("Test-Arbeitsbereich noch nicht verifiziert und aktiviert.");
      plants=snapshot.rows.map(row=>hydrateStoredPlant(row.plant));
      plantRuntime=createPlantRuntime({repository,scope:r44Scope,rows:snapshot.rows,viewRecords:plants.map(serializeStoredPlant)});
      activePlantId=plants.some(p=>p.id===activePlantId)?activePlantId:plants[0]?.id||"";
      plantCommittedView=structuredClone(plants);
      window.PlantAIPlantView={ready:true,read:()=>structuredClone(plantCommittedView)};
      const testNotice=document.createElement("p");testNotice.className="info-box";testNotice.textContent="Isolierter IndexedDB-Test – ausschließlich fiktive Anlagen ("+r44Scope+").";document.querySelector(".topbar")?.insertAdjacentElement("afterend",testNotice);
    }catch(error){
      plantStorageReadError=error;
      alert("IndexedDB-Testdaten konnten nicht geöffnet werden. Keine Legacy-Daten werden verwendet.");
      return;
    }
  }
  try{
    const migration=await documentRepository.migrateLegacy(normalizeDocument);
    await loadDocumentsFromDatabase();
    if(migration.migrated) console.info(`Migration: ${migration.migrated} Dokumente, ${migration.files||0} PDFs`);
  }catch(error){console.error("Datenbankstart fehlgeschlagen",error);alert("Die lokale Datenbank konnte nicht initialisiert werden: "+(error?.message||error));}
  renderPlantSelector();renderCategoryMenu();updateProfileButton();
  // Die persönliche Anlagenliste kann schon während der asynchronen
  // Dokumentmigration geöffnet worden sein. Der Start darf sie nicht
  // durch den gespeicherten globalen Bereich verdecken.
  if(state.view!=="plants")showGlobalPage(localStorage.getItem(STORAGE_GLOBAL_PAGE)||"today");
  document.documentElement.dataset.plantaiReady="true";
  if(plantStorageReadError)alert(plantStorageReadError.message);
  notifyActiveSalesRemindersOnStartup();
  refreshGlobalNavigationBadges();
  tenderScanService.runAutoSyncIfDue().then(refreshGlobalNavigationBadges).catch(error=>console.warn("Tender auto-sync fehlgeschlagen",error));
}
bootstrap();
