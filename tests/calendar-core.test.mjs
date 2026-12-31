import test from 'node:test';
import assert from 'node:assert/strict';
import {appointmentInterval,appointmentDurations,appointmentFormTime,appointmentSchedule,appointmentConflicts,isAppointmentClosed,calendarEvent,calendarIcs,outlookComposeUrl} from '../js/calendar-core.js';

const visit={id:'a',title:'Termin',start:'2027-01-04T09:00:00+01:00',end:'2027-01-04T10:00:00+01:00',status:'planned',purpose:'Versuch',notes:'intern',contact:'Max'};
const plant={id:'p',master:{name:'Musteranlage'},address:{street:'Musterstraße 1',city:'Musterstadt'},visits:[visit]};

test('calendar detects overlapping appointments across plants, excluding itself and closed appointments',()=>{
  const others={id:'q',master:{name:'Andere Anlage'},visits:[
    {...visit,id:'b',start:'2027-01-04T09:30:00+01:00',end:'2027-01-04T10:30:00+01:00'},
    {...visit,id:'c',start:visit.end,end:'2027-01-04T11:00:00+01:00'},
    {...visit,id:'d',status:'cancelled'},{...visit,id:'e',modeStatus:'completed'},
    {...visit,id:'f',start:'2027-01-03T23:00:00+01:00',end:'2027-01-04T09:01:00+01:00'}]};
  assert.equal(appointmentConflicts([plant,others],plant.id,visit).length,2);
  assert.deepEqual(appointmentConflicts([plant,others],plant.id,{...visit,status:'done'}),[]);
  assert.equal(appointmentInterval({...visit,end:visit.start}),null);
  assert.equal(isAppointmentClosed({...visit,modeStatus:'completed'}),true);
});

test('provider-neutral calendar export excludes internal notes by default and preserves UTC and stable UID',()=>{
  const event=calendarEvent(plant,visit);
  assert.equal(event.description,'');
  assert.equal(event.start,'2027-01-04T08:00:00.000Z');
  const ics=calendarIcs(event,{now:new Date('2027-01-01T00:00:00Z')});
  assert.match(ics,/UID:a@abwasser-rechner/);
  assert.match(ics,/DTSTART:20270104T080000Z/);
  assert.doesNotMatch(ics,/intern|Versuch|Max/);
  assert.match(calendarEvent(plant,visit,{includeDetails:true}).description,/intern/);
  const url=new URL(outlookComposeUrl(event));
  assert.equal(url.hostname,'outlook.office.com');
  assert.equal(url.searchParams.get('body'),'');
  assert.equal(calendarEvent(plant,{...visit,end:''}),null);
  assert.equal(outlookComposeUrl(calendarEvent(plant,{...visit,status:'cancelled'})),'');
});

test('iCalendar encodes line breaks, escaping and UTF-8 line folds without adding injected properties',()=>{
  const event=calendarEvent(plant,{...visit,title:'Titel\r\nATTENDEE:evil@example.com,;\\'+'ä'.repeat(100)});
  const ics=calendarIcs(event);
  assert.doesNotMatch(ics,/\r\nATTENDEE:/);
  assert.match(ics,/Titel\\nATTENDEE:/);
  assert.ok(ics.endsWith('\r\n'));
  for(const line of ics.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75,line);
});

test('appointment duration supports quarter-hour planning and midnight rollover',()=>{
  assert.equal(appointmentDurations[0],15);
  assert.equal(appointmentDurations.at(-1),720);
  assert.ok(appointmentDurations.every((minutes,i)=>minutes===(i+1)*15));
  assert.deepEqual(appointmentSchedule('2027-01-04','09:00',45),{start:'2027-01-04T09:00',end:'2027-01-04T09:45'});
  assert.deepEqual(appointmentSchedule('2027-01-04','23:45',30),{start:'2027-01-04T23:45',end:'2027-01-05T00:15'});
  assert.equal(appointmentSchedule('2027-02-30','09:00',60),null);
  assert.equal(appointmentSchedule('2027-01-04','09:00',20),null);
  assert.equal(appointmentSchedule('2027-01-04','09:00',0),null);
});

test('legacy appointments retain original timestamps and non-quarter-hour durations on edit',()=>{
  const existing={start:'2027-01-04T09:00',end:'2027-01-04T09:20'};
  assert.deepEqual(appointmentFormTime(existing),{date:'2027-01-04',time:'09:00',duration:20});
  assert.deepEqual(appointmentSchedule('2027-01-04','09:00',20,existing),existing);
  assert.deepEqual(appointmentSchedule('2027-01-05','09:00',20,existing),{start:'2027-01-05T09:00',end:'2027-01-05T09:20'});
  assert.deepEqual(appointmentSchedule('2027-01-04','09:00',30,existing),{start:'2027-01-04T09:00',end:'2027-01-04T09:30'});
});
