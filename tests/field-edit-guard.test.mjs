import test from 'node:test';
import assert from 'node:assert/strict';
import {registerFieldEditor,hasFieldEdits,discardFieldEdits} from '../js/field-edit-guard.js';
function fakeForm(){
  const form=new EventTarget();
  Object.assign(form,{isConnected:true,tagName:'FORM',dataset:{},hidden:false,resets:0,closest(){return this.hidden?this:null},contains(other){return other===this},reset(){this.resets++}});
  return form;
}
test('R28 dirty form cancellation preserves input until explicit discard',async()=>{
  globalThis.history={state:{appNav:true,view:'plantDashboard'}};
  let consent=false,prompts=0;
  globalThis.window={confirm(){prompts++;return consent}};
  const form=fakeForm(),guard=registerFieldEditor(form);
  form.dispatchEvent(new Event('input'));
  assert.equal(hasFieldEdits(form),true);
  assert.equal(discardFieldEdits(form),false);
  assert.equal(form.resets,0);
  assert.equal(form.dataset.fieldDirty,'true');
  consent=true;
  assert.equal(discardFieldEdits(form),true);
  assert.equal(form.resets,1);
  assert.equal(hasFieldEdits(form),false);
  assert.equal(prompts,2);
  guard.mark();guard.clean();
  assert.equal(hasFieldEdits(form),false);
  form.isConnected=false;
  await Promise.resolve();
});
test('R28 saved or detached forms cannot block unrelated navigation',()=>{
  globalThis.history={state:{appNav:true}};
  globalThis.window={confirm(){throw Error('Clean forms must not prompt')}};
  const form=fakeForm(),guard=registerFieldEditor(form);
  guard.mark();form.hidden=true;
  assert.equal(hasFieldEdits(form),false);
  assert.equal(discardFieldEdits(form),true);
  form.hidden=false;form.isConnected=false;
  assert.equal(hasFieldEdits(),false);
});
