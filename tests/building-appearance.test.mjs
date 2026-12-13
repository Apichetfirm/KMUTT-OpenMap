import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appearanceHeight,sourcedBuildingAppearances,validateBuildingAppearance} from '../src/building-appearance.mjs';
import {facadeRows,matchLandmarks,wallSignPoint} from '../src/campus-scene.mjs';

const codes=['N10','N17','N1'];
const sourced={id:'N10',facade:'#8e9da1',roof:'#637075',accent:'#6f443a',sign_text:'ป้ายทดสอบ',
 facade_material:'concrete',distinctive_features:['Recessed entrance'],floors:5,estimated_height_m:18,height_source:'photo_estimate',
 source:['https://example.org/appearance.jpg','https://example.org/floors'],checked_on:'2026-12-14',confidence:'medium',method:'photo_estimate'};

test('only dated photo-backed entries can activate',()=>{
 const production=JSON.parse(readFileSync(new URL('../data/building-appearance.json',import.meta.url)));
 const catalog=JSON.parse(readFileSync(new URL('../data/buildings.json',import.meta.url)));
 assert.deepEqual(validateBuildingAppearance(production,catalog.buildings.map(building=>building.id)),[]);
 const example={...sourced,id:'N17',source:null,checked_on:null};
 assert.deepEqual(validateBuildingAppearance([sourced,example],codes),[]);
 assert.deepEqual(sourcedBuildingAppearances([sourced,example],codes),[sourced]);
 assert.deepEqual(sourcedBuildingAppearances([{...sourced,source:undefined}],codes),[]);
});

test('malformed provenance, display values and duplicate catalog codes fail validation',()=>{
 for(const bad of [
   [{...sourced,source:'javascript:alert(1)'}],
   [{...sourced,source:[]}],
   [{...sourced,source:['https://example.org','javascript:alert(1)']}],
   [{...sourced,source:'https://example.org',checked_on:'2026-02-30'}],
   [{...sourced,checked_on:'2026-02-30'}],
   [{...sourced,confidence:null}],
   [{...sourced,method:'field-survey'}],
   [{...sourced,facade:'red'}],
   [{...sourced,facade_material:'unsupported'}],
   [{...sourced,distinctive_features:['']}],
   [{...sourced,sign_text:'one\ntwo'}],
   [{...sourced,floors:0}],
   [{...sourced,floors:5.5}],
   [{...sourced,estimated_height_m:18.1}],
   [{...sourced,height_source:'measured'}],
   [{...sourced,id:'N99'}],
   [sourced,sourced]
 ]){
   assert.notEqual(validateBuildingAppearance(bad,codes).length,0);
   assert.deepEqual(sourcedBuildingAppearances(bad,codes),[]);
 }
});

test('floor-driven facade bands span the rendered height with exactly one window row per floor',()=>{
 assert.equal(appearanceHeight({building_height_m:null},sourced),18);
 assert.equal(appearanceHeight({building_height_m:22},sourced),22);
 assert.equal(appearanceHeight({building_height_m:null},undefined),undefined);
 for(const floors of [1,5,15]){
   const bands=facadeRows(floors);
   assert.equal(bands[0].start,0);
   assert.equal(bands.at(-1).end,1);
   assert.equal(bands.filter(band=>band.band==='glass').length,floors);
   assert.ok(bands.every((band,i)=>band.end>band.start&&(!i||bands[i-1].end===band.start)));
 }
});

test('landmark appearance requires an existing located match and signs use an exterior wall',()=>{
 const geometry={type:'Polygon',coordinates:[[[100.493,13.652],[100.494,13.652],[100.494,13.6521],[100.493,13.6521],[100.493,13.652]]]};
 const coordinates=[100.4935,13.65205],part={id:'tile-part',geometry,properties:{campus:true}};
 const building={id:'N10',location_quality:'osm-centroid',coordinates};
 const shape={id:'osm-way-1',geometry,properties:{building_code:'N10',association_scope:'named-building',reference_point:coordinates}};
 const footprints={features:[]},candidates={features:[shape]};
 assert.deepEqual(matchLandmarks([part],[sourced],[building],footprints,candidates),new Map([[part.id,sourced]]));
 assert.deepEqual(matchLandmarks([part],[{...sourced,source:null}],[building],footprints,candidates),new Map());
 assert.deepEqual(matchLandmarks([part],[sourced],[{...building,coordinates:null}],footprints,candidates),new Map());
 assert.deepEqual(matchLandmarks([part,{...part,id:'overlap'}],[sourced],[building],footprints,candidates),new Map());
 const missing={...sourced,id:'N1'};
 assert.deepEqual(matchLandmarks([part],[missing],[building],footprints,candidates),new Map());
 const [lng,lat]=wallSignPoint(geometry);
 assert.ok(Math.abs(lng-coordinates[0])<1e-10);
 assert.ok(lat===13.652||lat===13.6521);
});
