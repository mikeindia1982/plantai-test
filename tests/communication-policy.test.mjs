import test from 'node:test';
import assert from 'node:assert/strict';
import {outboundCommunicationAllowed} from '../js/communication-policy.js';

const storage=(mode=null,organization=null)=>({getItem:key=>key==='vta-workspace-mode-v01'?mode:key==='vta-demo-organization-active-v01'?organization:null});

test('R65 only the known personal workspace permits external telephone and mail handoffs',()=>{
  assert.equal(outboundCommunicationAllowed(storage()),true);
  assert.equal(outboundCommunicationAllowed(storage('production','0')),true);
  for(const mode of ['demo','unknown',''])assert.equal(outboundCommunicationAllowed(storage(mode)),false);
  for(const flag of ['1','unknown'])assert.equal(outboundCommunicationAllowed(storage('production',flag)),false);
  assert.equal(outboundCommunicationAllowed(storage('production'),{runtimeTest:true}),false);
  assert.equal(outboundCommunicationAllowed({getItem(){throw Error('storage unavailable')}}),false);
  let mode='production';
  const live={getItem:key=>key==='vta-workspace-mode-v01'?mode:null};
  assert.equal(outboundCommunicationAllowed(live),true);
  mode='demo';
  assert.equal(outboundCommunicationAllowed(live),false);
});
