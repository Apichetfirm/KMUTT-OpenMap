import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pointInGeometry} from '../src/data.mjs';
import {facadeMaterial,landscapeFeatures,reducedMapDetails,selectedFacadePart,splitCampusBuildings,timePreference,timeURL} from '../src/campus-scene.mjs';

const landscape=JSON.parse(readFileSync(new URL('../data/campus-landscape.geojson',import.meta.url)));
const {boundary,geojson}=landscapeFeatures(landscape);
const rectangle=(x,y)=>[[[x,y],[x+.0001,y],[x+.0001,y+.0001],[x,y+.0001],[x,y]]];

test('a link overrides local time while invalid time values fall back to preferences',()=>{
 const url='https://example.org/KMUTT-OpenMap/?building=N9&services=1#map';
 assert.equal(timePreference(timeURL(url,'night'),'dusk'),'night');
 assert.equal(timePreference(url,'dusk'),'dusk');
 assert.equal(timePreference(timeURL(url,'invalid'),'invalid'),null);
 assert.equal(timeURL(url,'day'),url.replace('#map','&time=day#map'));
});

test('provider colour and material take precedence over the stable four-material assignment',()=>{
 assert.equal(facadeMaterial({colour:'white'},12),'white');
 assert.equal(facadeMaterial({'building:colour':'#95513b',material:'concrete'},12),'brick');
 assert.equal(facadeMaterial({'building:material':'wood'},12),'cream');
 assert.equal(facadeMaterial({material:'constructor'},12),facadeMaterial({},12));
 const ids=Array.from({length:64},(_,i)=>i);
 assert.deepEqual(new Set(ids.map(id=>facadeMaterial({},id))),new Set(['white','cream','concrete','brick']));
});

test('merged provider parts split into stable facade identities with neutral context and no catalog codes',()=>{
 const one=rectangle(100.4934,13.6515),two=rectangle(100.4942,13.6515),outside=rectangle(100.486,13.649);
 const merged={id:123,properties:{render_height:15},geometry:{type:'MultiPolygon',coordinates:[one,two,outside]}};
 const first=splitCampusBuildings([merged],boundary);
 const second=splitCampusBuildings([{...merged,geometry:{...merged.geometry,coordinates:[two,outside,one]}}],boundary);
 assert.deepEqual(first.replaced,[123]);
 assert.deepEqual(first.buildings.features.sort((a,b)=>a.id.localeCompare(b.id)),second.buildings.features.sort((a,b)=>a.id.localeCompare(b.id)));
 assert.equal(first.buildings.features.filter(f=>f.properties.campus).length,2);
 assert.ok(first.buildings.features.every(f=>f.properties.render_height===15&&!f.properties.building_code));
});

test('canopies and trunks use only OSM trees or seeded locations inside sourced green areas',()=>{
 const original=landscape.features;
 const areas=new Map(original.filter(f=>f.properties.kind==='green').map(f=>[f.id,f.geometry]));
 const trees=original.filter(f=>f.properties.kind==='tree');
 assert.equal(original.find(f=>f.properties.kind==='boundary').id,'way/420312611');
 assert.equal(geojson.features.filter(f=>f.properties.kind==='outside')[0].geometry.coordinates.length,2);
 for(const tree of trees){
   assert.ok(pointInGeometry(tree.geometry.coordinates,boundary));
   if(tree.properties.placement==='illustration')assert.ok(pointInGeometry(tree.geometry.coordinates,areas.get(tree.properties.osm)));
   else assert.match(tree.properties.osm,/^node\/\d+$/);
 }
 for(const kind of ['canopy','trunk'])assert.equal(geojson.features.filter(f=>f.properties.kind===kind).length,trees.length);
 assert.equal(reducedMapDetails(4,false,false),true);
 assert.equal(reducedMapDetails(12,true,false),true);
 assert.equal(reducedMapDetails(12,false,true),true);
 assert.equal(reducedMapDetails(12,false,false),false);
});

test('selection identifies the part containing its reference point when shapes overlap',()=>{
 const first={id:'main',geometry:{type:'Polygon',coordinates:rectangle(100.4934,13.6515)},properties:{campus:true,sourceId:123}};
 const adjoining={id:'adjoining',geometry:{type:'Polygon',coordinates:rectangle(100.49348,13.6515)},properties:{campus:true,sourceId:123}};
 const shape={id:'osm-way-42',geometry:first.geometry,properties:{reference_point:[100.49344,13.65155]}};
 assert.equal(selectedFacadePart([first,adjoining],shape)?.id,'main');
 assert.equal(selectedFacadePart([first,{...first,id:'duplicate'}],shape),null);
});
