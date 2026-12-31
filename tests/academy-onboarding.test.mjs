import test from 'node:test';
import assert from 'node:assert/strict';
import {PHASES,TASKS,progress,transition,dueDate} from '../js/academy-onboarding.js';
test('study has exactly 32 original task IDs in five phases',()=>{
  assert.equal(PHASES.length,5);
  assert.deepEqual(TASKS.map(t=>t.id).sort((a,b)=>a-b),Array.from({length:32},(_,i)=>i+1));
  assert.deepEqual(PHASES.map(p=>p.tasks.length),[3,8,13,6,2]);
  assert.equal(TASKS.find(t=>t.id===8).owner,'Zuständige Fachstelle');
  assert.equal(TASKS.find(t=>t.id===32).owner,'Vertriebsleitung');
});
test('submission is not progress until explicit simulated reviewer confirmation',()=>{
  const base={};const submitted=transition(base,4,'submit','employee');
  assert.equal(progress(submitted).confirmed,0);assert.equal(progress(submitted).pending,1);
  assert.equal(transition(submitted,4,'confirm','employee'),submitted);
  assert.equal(transition(base,4,'confirm','reviewer'),base);
  const returned=transition(submitted,4,'return','reviewer');
  assert.equal(returned[4],'returned');
  const confirmed=transition(transition(returned,4,'submit','employee'),4,'confirm','reviewer');
  assert.equal(progress(confirmed).confirmed,1);
  assert.equal(progress(confirmed).pending,0);
  assert.equal(transition(confirmed,4,'return','reviewer'),confirmed);
});
test('blocked tasks do not count as complete, reopening is explicit',()=>{
  const blocked=transition({},5,'block','employee');
  assert.equal(progress(blocked).confirmed,0);
  assert.equal(transition(blocked,5,'submit','employee'),blocked);
  assert.equal(transition(blocked,5,'reopen','employee')[5],'open');
});
test('date calculation is stable and rejects invalid input',()=>{
  assert.equal(dueDate('2027-01-04',-1),'2027-01-03');
  assert.equal(dueDate('2027-01-04',84),'2027-03-29');
  assert.equal(dueDate('2027-02-31',7),'');
});
