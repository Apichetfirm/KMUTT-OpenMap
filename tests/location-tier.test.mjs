import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {locationTier} from '../src/location-tier.mjs';

test('location tier requires a supported coordinate and matches the documented source',()=>{
  const point={coordinates:[100.493,13.652],entrances:[]};
  for(const [quality,tier] of Object.entries({
    'osm-centroid':'osm','approximate-osm-name-match':'approx','approximate-third-party':'approx',
    unverified:'none',unknown:'none'
  }))assert.equal(locationTier({...point,location_quality:quality}),tier);
  assert.equal(locationTier({...point,location_quality:'osm-centroid',site_surveyed:true}),'osm');
  assert.equal(locationTier({...point,site_surveyed:true,entrances:[{}]}),'surveyed');
  assert.equal(locationTier({...point,site_surveyed:false,entrances:[{}]}),'none');
  assert.equal(locationTier({location_quality:'osm-centroid',site_surveyed:true,entrances:[{}]}),'none');
  assert.equal(locationTier({...point,coordinates:[0,0],location_quality:'osm-centroid'}),'none');
});

test('published Bangmod catalog has no surveyed buildings',()=>{
  const {buildings}=JSON.parse(readFileSync(new URL('../data/buildings.json',import.meta.url)));
  const counts={surveyed:0,osm:0,approx:0,none:0};
  for(const building of buildings)counts[locationTier(building)]++;
  assert.deepEqual(counts,{surveyed:0,osm:3,approx:17,none:15});
});
