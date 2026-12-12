import {test,expect} from '@playwright/test';
import {fixture,openGIS,closeAbout,changeTheme,expandCard} from './fixture.mjs';

test('all 35 detail cards retain canonical identities, uncertainty and safe actions',async({page})=>{
 test.setTimeout(120000);
 const {readFile}=await import('node:fs/promises');const rows=JSON.parse(await readFile('data/buildings.json','utf8')).buildings;
 const errors=await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:1440,height:900});await page.goto('/');
 await expect(page.locator('#toggle3d')).toBeEnabled();expect(rows).toHaveLength(35);
 const actual=await page.evaluate(rows=>rows.map(b=>{
  const input=document.getElementById('search');input.focus();input.value=b.id;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  const text=id=>document.getElementById(id).textContent;
  return {id:text('detail-code'),name:text('detail-name'),english:text('detail-en'),location:text('detail-location'),facts:text('detail-facts'),
   source:document.querySelector('#detail-provenance a').href,missing:text('detail-missing'),hasMedia:!document.getElementById('building-visual').classList.contains('hidden'),
   directionsHidden:document.getElementById('directions').classList.contains('hidden'),street:document.getElementById('street-view').getAttribute('href'),
   streetHidden:document.getElementById('street-view-row').classList.contains('hidden'),routeDisabled:document.getElementById('route-plan').disabled};
 }),rows);
 for(const [i,b] of rows.entries()){
  const card=actual[i];expect(card.id).toBe(b.id);expect(card.name).toBe(b.name_th);expect(card.english).toBe(b.name_en);expect(card.source).toBe(b.name_source);
  expect(card.location).toContain(!b.coordinates?'ไม่มีตำแหน่ง':b.location_quality==='osm-centroid'?'จาก OSM':'โดยประมาณ');
  expect(card.hasMedia).toBe(false);expect(card.missing).toContain('รูปภาพ');
  expect(card.directionsHidden).toBe(!b.coordinates);expect(card.streetHidden).toBe(!b.coordinates);
  if(b.coordinates)expect(card.street).toContain('map_action=pano');
  if(b.floor_count)expect(card.facts).toContain(String(b.floor_count));
  else expect(card.missing).toContain('จำนวนชั้น');
  expect(card.routeDisabled).toBe(true);
 }
 expect(errors).toEqual([]);
});

test('daylight UI, GIS disclosure, theme and home camera survive style changes',async({page})=>{
 const errors=await fixture(page);await page.goto('/KMUTT-OpenMap/');await expect(page.locator('#toggle3d')).toBeEnabled();
 await expect(page.locator('.place').first()).toHaveAttribute('data-code','N9');
 await expect(page.locator('#height-mode')).toBeHidden();await openGIS(page);await expect(page.locator('#height-mode')).toBeVisible();
 await page.locator('#height-mode').selectOption('osm');await closeAbout(page);await changeTheme(page);await expect(page.locator('#theme-toggle')).toBeEnabled();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 expect(await page.evaluate(()=>window.__map.getPaintProperty('campus-3d','fill-extrusion-opacity'))).toBe(1);
 await changeTheme(page);await expect(page.locator('#theme-toggle')).toBeEnabled();await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#reset-view').click();
 expect(await page.evaluate(()=>window.__map.getBearing())).toEqual(await page.locator('#open-about').isVisible()?0:-24);
 expect(errors).toEqual([]);
});

test('unknown geometry and media stay honest through selection and candidate preview',async({page})=>{
 const errors=await fixture(page);await page.goto('/?building=N9');await expect(page.locator('#toggle3d')).toBeEnabled();
 await expect(page.locator('#building-visual')).toBeHidden();
 expect(await page.evaluate(async()=>(await window.__map.getSource('campus-footprints').getData()).features.length)).toBe(0);
 await expandCard(page);await page.locator('.contribution-detail summary').click();await page.locator('#propose-correction').click();await page.locator('#candidate-footprint').selectOption('osm-way-346450376');
 expect(await page.evaluate(()=>window.__map.getPaintProperty('campus-candidate-3d','fill-extrusion-opacity'))).toBe(0.42);
 expect(await page.evaluate(async()=>(await window.__map.getSource('campus-footprints').getData()).features.length)).toBe(0);
 await page.locator('#cancel-mapping').click();await expect(page.locator('.selected-pin')).toHaveCount(1);expect(errors).toEqual([]);
});
