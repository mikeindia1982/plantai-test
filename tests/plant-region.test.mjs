import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {GERMAN_STATES,germanStateCode,plantRegion,regionPlants,regionOptions,validRegionFilter,suggestedStateFromCoordinates} from "../js/plant-region.js";
import {matchesPlantListFilter} from "../js/plant-list.js";

test("all 16 states, abbreviations, source aliases and unknown values",()=>{
  assert.equal(GERMAN_STATES.length,16);
  for(const [code,name,short] of GERMAN_STATES){
    assert.equal(germanStateCode(name),code);
    assert.equal(germanStateCode(short),code);
    assert.equal(germanStateCode("DE-"+short),code);
  }
  assert.equal(germanStateCode("BaWue"),"08");
  assert.equal(germanStateCode("Baden-Wuerttemberg"),"08");
  assert.equal(germanStateCode("NRW"),"05");
  assert.equal(germanStateCode(""),"unknown");
  assert.equal(plantRegion({address:{state:"Bayern",country:"Österreich"}}),"unknown");
  assert.equal(validRegionFilter("invalid"),"all");
});

test("shared scope uses plant address, includes unknown separately and combines list filters",()=>{
  const plants=[{id:"a",address:{state:"Bayern"}},{id:"b",address:{state:"Brandenburg"}},{id:"c",operator:{state:"Bayern"}}];
  assert.deepEqual(regionPlants(plants,"09").map(p=>p.id),["a"]);
  assert.deepEqual(regionPlants(plants,"unknown").map(p=>p.id),["c"]);
  assert.equal(regionOptions(plants).find(([key])=>key==="all")[2],3);
  assert.equal(regionOptions(plants).find(([key])=>key==="12")[2],1);
  const row={plantRegion:"09",customerStatus:"existing",plantType:"municipal",search:"kläranlage münchen"};
  const filters={region:"09",status:"existing",type:"municipal",terms:["münchen"]};
  assert.ok(matchesPlantListFilter(row,filters));
  assert.ok(!matchesPlantListFilter(row,{...filters,region:"08"}));
  assert.ok(!matchesPlantListFilter(row,{...filters,status:"target"}));
  assert.ok(!matchesPlantListFilter(row,{...filters,terms:["berlin"]}));
});

test("local boundary dataset suggests states without changing source records",async()=>{
  const data=JSON.parse(await readFile(new URL("../assets/data/bundeslaender-vg250.geojson",import.meta.url),"utf8"));
  for(const [lat,lng,code] of [[48.137,11.575,"09"],[48.7758,9.1829,"08"],[52.52,13.405,"11"],[52.39,13.06,"12"],[53.55,9.99,"02"]]){
    assert.equal(suggestedStateFromCoordinates(data,lat,lng),code);
  }
  assert.equal(suggestedStateFromCoordinates(data,"",11),null);
  assert.equal(suggestedStateFromCoordinates(data,0,0),null);
  assert.equal(suggestedStateFromCoordinates(data,91,11),null);
});
