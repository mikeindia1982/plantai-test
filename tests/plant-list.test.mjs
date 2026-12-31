import test from 'node:test';
import assert from 'node:assert/strict';
import {plantListType,plantSearchText,plantSearchTerms,matchesPlantListFilter} from '../js/plant-list.js';

const plant={
  master:{name:'Kläranlage Nord',internalNumber:'ANL-0042',type:'industrial',industry:'Papier'},
  operator:{name:'Muster GmbH',customerNumber:'KD-802'},
  address:{street:'Industriestraße 5',postalCode:'16775',city:'Gransee',state:'Brandenburg'}
};
const row={plantType:plantListType(plant.master.type),customerStatus:'existing',search:plantSearchText(plant)};
const filters=(query='',type='all',status='all')=>({terms:plantSearchTerms(query),type,status});

test('anlage type falls back to other for missing and unknown legacy values',()=>{
  for(const type of ['municipal','industrial','mixed','other'])assert.equal(plantListType(type),type);
  for(const type of [undefined,null,'','legacy','constructor'])assert.equal(plantListType(type),'other');
  assert.equal(plantSearchText({}),'sonstige offen');
});

test('search combines case-insensitive terms from plant, operator and address fields',()=>{
  for(const query of ['  GRANSEE   KD-802\tMuster ', '802 ANL-0042', '16775 Brandenburg', 'Papier Industriestraße','Nord Industriell']){
    assert.ok(matchesPlantListFilter(row,filters(query)),query);
  }
  assert.ok(matchesPlantListFilter(row,filters('')));
  assert.ok(!matchesPlantListFilter(row,filters('Nord Rostock')));
});

test('customer status, plant type and search use AND semantics',()=>{
  assert.ok(matchesPlantListFilter(row,filters('Nord','industrial','existing')));
  assert.ok(!matchesPlantListFilter(row,filters('Nord','municipal','existing')));
  assert.ok(!matchesPlantListFilter(row,filters('Nord','industrial','target')));
  assert.ok(!matchesPlantListFilter(row,filters('Süd','industrial','existing')));
  assert.ok(matchesPlantListFilter(row,filters()));
});

test('legacy cards retain customer-status filtering without row search fields',()=>{
  assert.ok(matchesPlantListFilter({customerStatus:'existing'},filters('Nord','industrial','existing')));
  assert.ok(!matchesPlantListFilter({customerStatus:'target'},filters('Nord','industrial','existing')));
});
