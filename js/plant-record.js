const labels={
  name:"Name",internalNumber:"Anlagennummer",type:"Typ",industry:"Branche",capacityPE:"Ausbaugröße [EW]",actualPE:"Belastung [EW]",mainProcess:"Hauptverfahren",processStages:"Weitere Verfahrensstufen",processOther:"Sonstige Verfahren",process:"Verfahren",notes:"Bemerkungen",
  street:"Straße und Hausnummer",postalCode:"Postleitzahl",city:"Ort",state:"Bundesland",country:"Land",gps:"GPS",latitude:"Breitengrad",longitude:"Längengrad",accuracy:"GPS-Genauigkeit",capturedAt:"Erfasst am",geocodedAt:"Adresse ermittelt am",deliveryAddress:"Lieferadresse",
  parking:"Parkmöglichkeit",gate:"Tor / Zufahrt",accessCode:"Zugangscode / Schlüsselhinweis",openingHours:"Besuchszeiten",registration:"Anmeldung / Pförtner",ppe:"Erforderliche PSA",truckAccess:"LKW-Zufahrt",deliveryNotes:"Lieferhinweise",siteNotes:"Besonderheiten vor Ort",
  legalForm:"Rechtsform",customerNumber:"Kundennummer",association:"Zweckverband",owner:"Eigentümer",operatingCompany:"Betriebsführer",municipality:"Gemeinde",district:"Landkreis",municipalityKey:"Gemeindeschlüssel",phone:"Telefon",mobile:"Mobil",email:"E-Mail",website:"Internetseite",lookupSource:"Quelle",lookupDate:"Ermittelt am",lookupStatus:"Ermittlungsstatus",role:"Funktion",department:"Bereich",preferred:"Bevorzugter Kontakt",provider:"Anbieter",checkedAt:"Geprüft am",coordinates:"Koordinaten",error:"Fehler",found:"Treffer gefunden",
  enabled:"Vorhanden",status:"Betriebsstatus",manufacturer:"Hersteller",model:"Typ / Modell",year:"Baujahr",unitCount:"Anzahl Aggregate",operationMode:"Betriebsweise",throughputM3h:"Schlammvolumenstrom [m³/h]",inletTsPercent:"Trockenrückstand Zulauf (TR) [%]",outletTsPercent:"Trockenrückstand entwässerter Schlamm (TRentw) [%]",polymerKgPerTds:"Flockungsmittel [kg WS/Mg TS]",operatingHours:"Betriebsstunden [h/a]",sludgeQuantity:"Schlammmenge",polymerStation:"Flockungsmittelstation",feedPump:"Beschickungspumpe",conveyor:"Fördertechnik",container:"Schlammcontainer",filtrateRouting:"Filtrat-/Zentratführung",
  purpose:"Verwendungszweck",location:"Standort",tankType:"Tankart",tankManufacturer:"Tankhersteller",tankModel:"Tankmodell",tankYear:"Tankbaujahr",tankVolume:"Tankvolumen",tankMaterial:"Tankmaterial",doubleWalled:"Doppelwandig",bundPresent:"Auffangwanne",levelMonitoring:"Füllstandsüberwachung",leakageMonitoring:"Leckageüberwachung",lastInspection:"Letzte Prüfung",nextInspection:"Nächste Prüfung",stationManufacturer:"Stationshersteller",stationModel:"Stationsmodell",stationYear:"Stationsbaujahr",pumpType:"Pumpenart",pumpCount:"Anzahl Pumpen",capacityLh:"Förderleistung [l/h]",maxPressureBar:"Maximaldruck [bar]",controlMode:"Betriebsweise",standbyPump:"Reservepumpe",automaticChangeover:"Automatische Umschaltung",calibrationDevice:"Kalibriereinrichtung",flushConnection:"Spülanschluss",pressureHoldingValve:"Druckhalteventil",overflowValve:"Überströmventil",pulsationDamper:"Pulsationsdämpfer",productName:"Produktname",activeIngredient:"Wirkstoff",concentrationPercent:"Konzentration [%]",densityKgL:"Dichte [kg/l]",hazardous:"Gefahrstoff",safetyDataSheetAvailable:"Sicherheitsdatenblatt vorhanden",consumption:"Verbrauch",flowMeter:"Durchflussmesser",levelSensor:"Füllstandsensor",dryRunProtection:"Trockenlaufschutz",pressureMonitoring:"Drucküberwachung",leakageSensor:"Leckagesensor",plcConnected:"SPS-Anbindung",remoteAlarm:"Fern-/Störmeldung",controlledValue:"Regelgröße",volume:"Volumen [l]",material:"Material",medium:"Medium / Produkt",
  flow:"Abwasserzufluss [m³/d]",pIn:"Pges Zulauf [mg/l]",pOut:"Pges Ablauf [mg/l]",pTarget:"Betriebliches P-Ziel [mg/l]",nh4Out:"NH₄-N Ablauf [mg/l]",basinVolume:"Belebungsbeckenvolumen [m³]",mlss:"Trockensubstanzkonzentration Belebungsbecken [kg TS/m³]",svi:"Schlammvolumenindex (ISV) [ml/g]",sludgeAge:"Schlammalter [d]",sludgeFlow:"Schlammvolumenstrom [m³/h]",sludgeTs:"Trockensubstanzkonzentration Zulauf Entwässerung [g TS/l]",cakeTs:"Trockenrückstand entwässerter Schlamm (TRentw) [%]",retention:"Feststoffabscheidegrad [%]",polymer:"Flockungsmittelverbrauch [kg WS/Mg TS]",disposalPrice:"Entsorgungspreis [€/t]",precipitantPrice:"Fällmittelpreis [€/t]",operatingDays:"Betriebstage pro Jahr"
};
const values={municipal:"Kommunal",industrial:"Industriell",mixed:"Kommunal mit Industrieanteil",active:"In Betrieb",inactive:"Außer Betrieb",reserve:"Reserve",planned:"Geplant",batch:"Chargenweise",continuous:"Kontinuierlich",mobile:"Mobil",email:"E-Mail",phone:"Telefon",polymer:"Polymer",precipitant:"Fällmittel",carbon:"Kohlenstoffquelle",neutralization:"Neutralisationsmittel",defoamer:"Entschäumer",other:"Sonstiges","screw-press":"Schneckenpresse","belt-press":"Siebbandpresse","filter-press":"Kammerfilterpresse",centrifuge:"Zentrifuge",dryingBed:"Trockenbeet","storage-tank":"Lagertank","day-tank":"Tagestank",ibc:"IBC","double-wall":"Doppelwandtank",diaphragm:"Membrandosierpumpe",hose:"Schlauchpumpe","progressive-cavity":"Exzenterschneckenpumpe",piston:"Kolbenpumpe",constant:"Konstant","flow-proportional":"Durchflussproportional","measured-value":"Messwertgeführt",manual:"Manuell"};
const escape=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[char]));
function display(value,key){
  if(typeof value==="boolean")return value?"Ja":"Nein";
  if(Array.isArray(value))return value.map(item=>display(item,key)).join(", ");
  if(value&&typeof value==="object")return JSON.stringify(value);
  if(["type","status","operationMode","purpose","process","tankType","pumpType","controlMode","preferred"].includes(key)&&Object.hasOwn(values,value))return values[value];
  return String(value??"");
}
function rows(data,transforms={},allowExternalContact=true){
  return Object.entries(data||{}).filter(([key,value])=>key!=="id"&&value!==""&&value!=null&&(!Array.isArray(value)||value.length)).map(([key,value])=>{
    const text=display(transforms[key]?transforms[key](value):value,key);
    let content=escape(text);
    if(allowExternalContact&&(key==="phone"||key==="mobile")&&String(value).replace(/[^\d+]/g,""))content=`<a href="tel:${escape(String(value).replace(/[^\d+]/g,""))}">${content}</a>`;
    if(allowExternalContact&&key==="email"&&value)content=`<a href="mailto:${escape(value)}">${content}</a>`;
    return `<div><dt>${escape(labels[key]||key.replace(/([a-z])([A-Z])/g,"$1 $2"))}</dt><dd>${content}</dd></div>`;
  }).join("")||'<div><dd>Keine Angaben vorhanden.</dd></div>';
}
function summary(title,preview=""){
  return `<summary><span class="record-summary-label">${escape(title)}${preview?`<small>${escape(preview)}</small>`:""}</span></summary>`;
}
function block(title,key,data,transforms={},preview="",allowExternalContact=true){
  return `<details class="record-disclosure">${summary(title,preview)}<div class="record-section-body"><dl>${rows(data,transforms,allowExternalContact)}</dl><button type="button" class="button secondary" data-edit-record="${key}">${escape(title)} bearbeiten</button></div></details>`;
}
function collection(title,key,items,allowExternalContact=true){
  const content=items?.length?items.map((item,index)=>`<section class="record-entry"><h3>${escape(item.name||`${title} ${index+1}`)}</h3><dl>${rows(item,{},allowExternalContact)}</dl></section>`).join(""):'<p>Keine Angaben vorhanden.</p>';
  const preview=items?.length?items.length===1?(items[0].name||"1 Eintrag"):`${items.length} Einträge`:"Keine Angaben vorhanden";
  return `<details class="record-disclosure">${summary(title,preview)}<div class="record-section-body">${content}<button type="button" class="button secondary" data-edit-record="${key}">${escape(title)} bearbeiten</button></div></details>`;
}
export function renderPlantRecordSections(plant,{processLabel,processStageLabels,allowExternalContact=true}){
  const group=(title,key,data,transforms={},preview="")=>block(title,key,data,transforms,preview,allowExternalContact);
  const list=(title,key,items)=>collection(title,key,items,allowExternalContact);
  const address=[plant.address?.street,[plant.address?.postalCode,plant.address?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return `<section class="plant-record" aria-label="Stammdaten der Anlage">
    ${group("Stammdaten und Verfahrenstechnik","master",plant.master,{mainProcess:processLabel,processStages:processStageLabels},plant.master?.internalNumber)}
    ${group("Betreiber","operator",plant.operator,{},plant.operator?.name)}
    ${list("Ansprechpartner","contacts",plant.contacts)}
    ${group("Anlagenadresse","address",plant.address,{},address)}
    ${group("Zufahrt und Besuch","access",plant.access)}
    ${group("Betreiberermittlung","operator",plant.operatorLookup)}
    ${group("Schlammentwässerung","sludgeDewatering",plant.sludgeDewatering)}
    ${list("Dosiertechnik","dosingSystems",plant.dosingSystems)}
    ${list("Tankanlagen","tankSystems",plant.tankSystems)}
    ${group("Zentrale Betriebsparameter","parameters",plant.parameters)}
  </section>`;
}
