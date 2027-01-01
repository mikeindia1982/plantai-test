import test from 'node:test';
import assert from 'node:assert/strict';
import {visitRhythm,normalizeVisitPolicy,visitPriority,normalizeCommunication,communicationLabel,communicationEventDate,communicationChannelLabel,prepareManualCall,prepareManualCommunication,manualCommunicationOutcomes,contactDirectoryEntries,coordinates,airKm,routeProposal,routeMapsUrl} from '../js/field-planning-core.js';
import {activityMetrics,pendingActivities} from '../js/field-planning-ui.js';
const today='2026-12-30';
const visit=(d,extra={})=>({id:d,start:d+'T10:00',end:d+'T11:00',status:'done',appointmentType:'visit',...extra});
const plant=(id,lat='52.5',lon='13.4',extra={})=>({id,master:{name:id},address:{latitude:lat,longitude:lon},visits:[],actions:[],...extra});
const history=[visit('2026-09-02'),visit('2026-09-29'),visit('2026-10-28'),visit('2026-11-26')];

test('R30 cadence uses completed onsite visit days, robust median and no duplicate days',()=>{
  const p=plant('A','52','13',{visits:[...history,visit('2026-11-26'),visit('2026-12-29',{appointmentType:'call'}),visit('2026-12-29',{status:'cancelled'}),visit('2027-01-03')]});
  const h=visitRhythm(p,{today});
  assert.equal(h.count,4);
  assert.equal(h.interval,29);
  assert.equal(h.due,'2026-12-25');
  assert.equal(h.daysUntil,-5);
  assert.equal(h.source,'history');
  assert.equal(visitRhythm(plant('B','52','13',{visits:history.slice(0,2)}),{today}).interval,null);
});

test('R30 explicit target supersedes history and planned dates stay separate',()=>{
  const p=plant('A','52','13',{visits:[...history,visit('2027-01-05',{status:'planned'})],visitPolicy:{intervalDays:'14',durationMinutes:'45',priority:'strategic'}});
  const h=visitRhythm(p,{today});
  assert.equal(h.interval,14);assert.equal(h.inferred,29);assert.equal(h.scheduled,'2027-01-05');assert.equal(h.due,'2026-12-10');
  assert.deepEqual(normalizeVisitPolicy({intervalDays:0,durationMinutes:481,priority:'invalid'}),{intervalDays:null,durationMinutes:null,priority:'normal'});
});

test('R30 priorities explain due tasks, supply risks and open offers without treating all history as emergencies',()=>{
  const p=plant('A','52','13',{visits:history,actions:[{status:'open',priority:'high',dueDate:today}]});
  const r=visitPriority(p,{today,supplyAlerts:[{plantId:'A',severity:'orange'}],openOffers:[{plantId:'A',status:'open',kind:'offer'}]});
  assert.equal(r.score,85);assert.ok(r.reasons.some(v=>v.includes('Aufgabe')));assert.ok(r.reasons.some(v=>v.includes('Nachbestellung')));assert.ok(r.reasons.some(v=>v.includes('Angebot')));
  assert.equal(visitPriority(plant('X'),{today}).score,0);
});

test('R30 valid coordinates, explicit travel assumptions and bounded route preserve fixed dates',()=>{
  const origin={latitude:52.5,longitude:13.4};
  assert.equal(coordinates({latitude:'',longitude:'13'}),null);
  assert.equal(coordinates({latitude:92,longitude:13}),null);
  assert.equal(airKm(origin,origin),0);
  const a=plant('A','52.51','13.41',{visits:history});
  const b=plant('B','52.52','13.42',{visits:[visit('2027-01-04',{status:'planned',start:'2027-01-04T11:00',end:'2027-01-04T12:00'})]});
  const c=plant('C','52.53','13.43',{visitPolicy:{intervalDays:14},visits:[visit('2027-01-05',{status:'planned'})]});
  const bad=plant('No GPS','','',{visitPolicy:{intervalDays:7}});
  const r=routeProposal([a,b,c,bad],{today,date:'2027-01-04',origin,start:'08:00',end:'16:00'});
  assert.deepEqual(r.errors,[]);
  assert.deepEqual(r.rows.map(x=>x.plantId),['A','B']);
  assert.equal(r.rows[1].startTime,'11:00');assert.equal(r.rows[1].endTime,'12:00');assert.equal(r.rows[1].fixed,true);
  assert.ok(r.rows[0].end<=r.rows[1].start);
  assert.ok(r.warnings.some(x=>x.includes('ohne GPS')));
  assert.ok(routeMapsUrl(origin,r.rows).startsWith('https://www.google.com/maps/dir/?'));
});

test('R30 overlapping, missing-GPS or unreachable fixed appointments fail closed',()=>{
  const origin={latitude:52.5,longitude:13.4};
  const fixed=(id,lat,lon,start,end)=>plant(id,lat,lon,{visits:[visit(today,{status:'planned',start:today+'T'+start,end:today+'T'+end})]});
  const opts={today,date:today,origin,start:'08:00',end:'16:00'};
  for(const rows of [[fixed('A','52','13','10:00','12:00'),fixed('B','52','13','11:00','13:00')],[fixed('A','','','10:00','11:00')],[fixed('A','54','12','08:05','09:00')]]){
    const r=routeProposal(rows,opts);assert.ok(r.errors.length);assert.deepEqual(r.rows,[]);
  }
  assert.ok(routeProposal([],{...opts,nowMinute:600}).errors.length);
  assert.ok(routeProposal([],{...opts,date:'2026-12-31junk'}).errors.length);
});

test('R30 communications distinguish attempted calls and manually confirmed results; no retroactive invented outcomes',()=>{
  const createdAt=today+'T09:00:00Z';
  const base={id:'a',type:'phone',title:'Anruf gestartet',createdAt,employee:'Test'};
  const p=plant('A','52','13',{communications:[
    normalizeCommunication({...base,reviewPending:true}),
    normalizeCommunication({...base,id:'b',outcome:'reached'}),
    normalizeCommunication({...base,id:'c',outcome:'not_reached'}),
    normalizeCommunication({...base,id:'d',type:'mail',outcome:'sent'}),
    normalizeCommunication({...base,id:'e',type:'mail',outcome:'reached'}),
    normalizeCommunication({...base,id:'f',outcome:'callback'}),
  ],productRequests:[{type:'offer',requestedAt:createdAt,employee:'Test'}]});
  assert.equal(communicationLabel(p.communications[0]),'Anruf gestartet');
  assert.equal(communicationLabel(p.communications[1]),'Gespräch geführt');
  assert.equal(p.communications[4].outcome,'');
  assert.equal(pendingActivities([p]).length,1);
  assert.deepEqual(activityMetrics([p],{from:today,to:today,employeeName:'Test'}),{calls:2,mails:1,receivedMails:0,unconfirmed:2,requests:1});
});

test('R41 candidate region restriction never removes cross-region fixed appointments',()=>{
  const a=plant('A','52.51','13.41',{visits:history});
  const b=plant('B','52.52','13.42',{visits:[visit('2027-01-04',{status:'planned',start:'2027-01-04T11:00',end:'2027-01-04T12:00'})]});
  const c=plant('C','52.53','13.43',{visits:history});
  const opts={today,date:'2027-01-04',origin:{latitude:52.5,longitude:13.4},start:'08:00',end:'16:00'};
  const r=routeProposal([a,b,c],{...opts,candidatePlantIds:['A']});
  assert.deepEqual(r.errors,[]);
  assert.deepEqual(r.rows.map(x=>x.plantId),['A','B']);
  assert.ok(r.rows.find(x=>x.plantId==='B').fixed);
  assert.deepEqual(routeProposal([a,b,c],{...opts,candidatePlantIds:[]}).rows.map(x=>x.plantId),['B']);
});

test('R63 contact directory retains unique operator channels without changing plant records',()=>{
  const plants=[
    {id:'a',master:{name:'A'},operator:{name:'Zentrale A',phone:'+49 30 123',email:'zentrale@example.invalid'},contacts:[{name:'Person A',mobile:'+4930123',email:'person@example.invalid'}]},
    {id:'b',master:{name:'B'},operator:{name:'Zentrale B',phone:'030 456',email:'shared@EXAMPLE.INVALID'},contacts:[{name:'Person B',phone:'030 999',email:'shared@example.invalid'}]},
    {id:'c',master:{name:'C'},operator:{name:'Zentrale C',phone:'030 789',email:'c@example.invalid'},contacts:[{name:'Person C',phone:'030789',email:'c@example.invalid'}]},
    {id:'d',master:{name:'D'},operator:{name:'Zentrale D',phone:'030 789',email:'d@example.invalid'},contacts:[]}
  ];
  const before=JSON.stringify(plants),rows=contactDirectoryEntries(plants);
  const operatorRows=rows.filter(({c})=>c.role==='Betreiber / Zentrale').map(({plant,c})=>[plant.id,c.phone,c.email]).sort();
  assert.deepEqual(operatorRows,[['a','','zentrale@example.invalid'],['b','030 456',''],['d','030 789','d@example.invalid']]);
  assert.equal(rows.length,6);
  assert.equal(JSON.stringify(plants),before);
  assert.equal(rows.find(({c})=>c.name==='Person A').plant,plants[0]);
});

const manualNow=new Date(2027,0,1,14,30,0);
const manualRaw={plantId:'A',direction:'incoming',outcome:'reached',occurredOn:'2026-12-30',occurredTime:'',contactName:' Betriebsleitung ',outcomeNote:' Rückmeldung zur Dosierung ',followUpDate:'2027-01-04'};
const manualOptions={plantId:'A',id:'manual-entry',followUpId:'manual-task',employee:'Test',now:manualNow};

test('R66 manual conversation records actual date, explicit outcome and exactly one linked follow-up without external handoff',()=>{
  const {entry,task,error}=prepareManualCall(manualRaw,manualOptions);
  assert.equal(error,undefined);
  assert.deepEqual({type:entry.type,source:entry.source,direction:entry.direction,outcome:entry.outcome,reviewPending:entry.reviewPending,contactName:entry.contactName,outcomeNote:entry.outcomeNote,occurredOn:entry.occurredOn,occurredTime:entry.occurredTime,createdAt:entry.createdAt,employee:entry.employee},{type:'phone',source:'manual',direction:'incoming',outcome:'reached',reviewPending:false,contactName:'Betriebsleitung',outcomeNote:'Rückmeldung zur Dosierung',occurredOn:'2026-12-30',occurredTime:'',createdAt:manualNow.toISOString(),employee:'Test'});
  assert.equal(communicationEventDate(entry),'2026-12-30','No invented time when it is unknown');
  assert.equal(communicationChannelLabel(entry),'Telefon · Eingehend');
  assert.deepEqual({id:task.id,type:task.followUpType,source:task.followUpSourceId,due:task.dueDate,contact:task.contactName,status:task.status,taskType:task.taskType},{id:'manual-task',type:'communication',source:'manual-entry',due:'2027-01-04',contact:'Betriebsleitung',status:'open',taskType:'commercial'});
  assert.equal(pendingActivities([plant('A','52','13',{communications:[entry]})]).length,0);
  assert.equal(prepareManualCall({...manualRaw,followUpDate:''},{...manualOptions,followUpId:null}).task,null);
  assert.equal(communicationEventDate(normalizeCommunication({...entry,occurredTime:'09:15'})),'2026-12-30T09:15');
});

test('R66 invalid, future or wrongly attributed conversations are rejected without generating records or tasks',()=>{
  for(const patch of [{plantId:'B'},{plantId:''},{direction:'unknown'},{outcome:''},{outcome:'sent'},{occurredOn:'2026-02-30'},{occurredOn:'2027-01-02'},{occurredOn:'2027-01-01',occurredTime:'15:00'},{occurredTime:'24:00'},{followUpDate:'2026-12-31'},{followUpDate:'2027-02-30'},{contactName:'x'.repeat(161)},{outcomeNote:'x'.repeat(2001)}]){
    const rejected=prepareManualCall({...manualRaw,...patch},manualOptions);
    assert.ok(rejected.error,JSON.stringify(patch));assert.equal(rejected.entry,undefined);assert.equal(rejected.task,undefined);
  }
  assert.ok(prepareManualCall(manualRaw,{...manualOptions,followUpId:manualOptions.id}).error);
});

test('R66 backdated manual calls count on the actual local calendar day, never on capture day or as unconfirmed',()=>{
  const {entry}=prepareManualCall(manualRaw,manualOptions);
  const missed=prepareManualCall({...manualRaw,outcome:'not_reached',followUpDate:''},{...manualOptions,id:'missed'}).entry;
  const legacy=normalizeCommunication({id:'legacy',type:'phone',outcome:'reached',createdAt:'2027-01-01T10:00:00Z',employee:'Test',reviewPending:false});
  assert.equal(communicationEventDate(legacy),legacy.createdAt);
  const p=plant('A','52','13',{communications:[entry,missed,legacy]});
  assert.deepEqual(activityMetrics([p],{from:'2026-12-30',to:'2026-12-30',employeeName:'Test'}),{calls:1,mails:0,receivedMails:0,unconfirmed:0,requests:0});
  assert.deepEqual(activityMetrics([p],{from:'2027-01-01',to:'2027-01-01',employeeName:'Test'}),{calls:1,mails:0,receivedMails:0,unconfirmed:0,requests:0});
});

test('R67 received mail is explicit, preserves its real date and subject, and links a single follow-up',()=>{
  const {entry,task,error}=prepareManualCommunication({...manualRaw,type:'mail',outcome:'received',subject:' Rückfrage zum Angebot ',occurredTime:'09:15'},manualOptions);
  assert.equal(error,undefined);
  assert.deepEqual({type:entry.type,source:entry.source,direction:entry.direction,outcome:entry.outcome,subject:entry.subject,createdAt:entry.createdAt,recipient:entry.recipient,reviewPending:entry.reviewPending},{type:'mail',source:'manual',direction:'incoming',outcome:'received',subject:'Rückfrage zum Angebot',createdAt:manualNow.toISOString(),recipient:'',reviewPending:false});
  assert.equal(communicationLabel(normalizeCommunication(entry)),'E-Mail erhalten');
  assert.equal(communicationChannelLabel(entry),'E-Mail · Eingehend');
  assert.equal(communicationEventDate(entry),'2026-12-30T09:15');
  assert.equal(task.followUpSourceId,entry.id);
  assert.equal(task.dueDate,'2027-01-04');
  assert.equal(pendingActivities([plant('A','52','13',{communications:[entry]})]).length,0);
});

test('R67 outcome domains separate incoming and outgoing mail without changing legacy review or phone',()=>{
  const raw={...manualRaw,type:'mail',outcome:'received',followUpDate:''};
  assert.deepEqual(Object.keys(manualCommunicationOutcomes('mail','incoming')),['received']);
  assert.deepEqual(Object.keys(manualCommunicationOutcomes('mail','outgoing')),['sent','cancelled']);
  for(const patch of [{type:'fax'},{outcome:'sent'},{outcome:'cancelled'},{outcome:'reached'},{direction:'outgoing'},{subject:'x'.repeat(241)},{occurredOn:'2027-01-02'},{plantId:'B'}]){
    const rejected=prepareManualCommunication({...raw,...patch},manualOptions);
    assert.ok(rejected.error,JSON.stringify(patch));assert.equal(rejected.entry,undefined);
  }
  for(const outcome of ['sent','cancelled']){
    const {entry,task}=prepareManualCommunication({...raw,direction:'outgoing',outcome},manualOptions);
    assert.equal(entry.outcome,outcome);assert.equal(entry.direction,'outgoing');assert.equal(task,null);
  }
  assert.equal(normalizeCommunication({type:'mail',outcome:'received',reviewPending:true}).outcome,'');
  assert.equal(normalizeCommunication({type:'mail',source:'manual',direction:'incoming',outcome:'sent'}).outcome,'');
  assert.equal(normalizeCommunication({type:'mail',source:'manual',direction:'outgoing',outcome:'received'}).outcome,'');
  assert.equal(prepareManualCall({...manualRaw,subject:'stale'},manualOptions).entry.subject,'');
});

test('R67 metrics count confirmed sent and received separately by actual date, employee and plant',()=>{
  const manual=(id,direction,outcome,overrides={})=>prepareManualCommunication({...manualRaw,type:'mail',direction,outcome,followUpDate:''},{...manualOptions,id,...overrides}).entry;
  const incoming=manual('rx','incoming','received'),outgoing=manual('tx','outgoing','sent'),cancelled=manual('cancel','outgoing','cancelled'),otherEmployee=manual('o','incoming','received',{employee:'Other'});
  const legacy=normalizeCommunication({type:'mail',outcome:'sent',createdAt:'2027-01-01T10:00:00Z',employee:'Test'});
  const p=plant('A','52','13',{communications:[incoming,outgoing,cancelled,otherEmployee,legacy,{...incoming,id:'invalid',outcome:'sent'}]});
  const q=plant('B','52','13',{communications:[incoming]});
  assert.deepEqual(activityMetrics([p,q],{from:'2026-12-30',to:'2026-12-30',employeeName:'Test',plantId:'A'}),{calls:0,mails:1,receivedMails:1,unconfirmed:0,requests:0});
  assert.deepEqual(activityMetrics([p],{from:'2027-01-01',to:'2027-01-01',employeeName:'Test'}),{calls:0,mails:1,receivedMails:0,unconfirmed:0,requests:0});
});
