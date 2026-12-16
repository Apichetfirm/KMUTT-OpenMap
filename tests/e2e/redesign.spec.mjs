import {test,expect} from '@playwright/test';
import {fixture,openAbout,openGIS,closeAbout,changeTheme,expandCard} from './fixture.mjs';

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
 await page.locator('#height-mode [value=osm]').click();await closeAbout(page);await changeTheme(page);
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 expect(await page.evaluate(()=>window.__map.getPaintProperty('campus-3d','fill-extrusion-opacity'))).toBe(1);
 await changeTheme(page);await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#reset-view').click();
 expect(await page.evaluate(()=>window.__map.getBearing())).toBe(0);
 await openAbout(page);await page.locator('#overview-view').click();
 expect(await page.evaluate(()=>window.__map.getBearing())).toBe(-24);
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

test('short landscape keeps attribution, map tools and primary actions clear',async({page})=>{
 await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:667,height:375});await page.goto('/?building=N16');
 await expect(page.locator('#toggle3d')).toBeEnabled();
 for(const selector of ['#directions','#share-building','#reset-view','#locate']){
  const target=page.locator(selector).first();await expect(target).toBeInViewport({ratio:1});
  expect(await target.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
 }
 // Small screens collapse the credit behind its own button; it must still open and stay clickable.
 const attribution=page.locator('.maplibregl-ctrl-attrib-button'),copyright=page.locator('.maplibregl-ctrl-attrib a[href="https://www.openstreetmap.org/copyright"]');
 await expect(copyright).toHaveCount(1);
 if(!await copyright.isVisible()){await expect(attribution).toBeInViewport({ratio:1});await attribution.click();}
 await expect(copyright).toBeInViewport({ratio:1});await copyright.click({trial:true,timeout:2000});
 for(const code of ['N9','N10','N11','N17','N20']){
  await page.locator('#search').fill(code);await page.locator('#search').press('Enter');
  await expect(page.locator('#detail-code')).toHaveText(code);
  await expect.poll(()=>page.locator('#detail').evaluate(e=>({top:e.scrollTop,left:e.scrollLeft})),{message:`${code}: new card starts at both scroll origins`}).toEqual({top:0,left:0});
  const widths=await page.locator('#detail').evaluate(e=>({scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,children:[...e.querySelectorAll('.building-media,.detail-title-line,.detail-actions,#street-view')].map(n=>({class:n.className,id:n.id,width:n.getBoundingClientRect().width,scrollWidth:n.scrollWidth}))}));
  expect(widths.scrollWidth<=widths.clientWidth,`${code}: card has no horizontal overflow; ${JSON.stringify(widths)}`).toBe(true);
  for(const selector of ['#directions','#share-building']){
   const geometry=await page.locator(selector).evaluate(e=>{const p=e.closest('.detail'),r=e.getBoundingClientRect(),box=p.getBoundingClientRect();return {target:{x:r.x,y:r.y,width:r.width,height:r.height},panel:{x:box.x,y:box.y,width:box.width,height:box.height},scrollTop:p.scrollTop,scrollLeft:p.scrollLeft,scrollWidth:p.scrollWidth,clientWidth:p.clientWidth};});
   await expect(page.locator(selector),`${code} ${selector} must remain fully visible; ${JSON.stringify(geometry)}`).toBeInViewport({ratio:1});
   await page.locator(selector).click({trial:true});
  }
 }
});
