import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {SCENES} from '../../src/campus-scene.mjs';
import {fixture,openAbout,openServices,changeTheme,expandCard,closeAbout} from './fixture.mjs';
const placeCount=JSON.parse(await readFile('data/places.geojson','utf8')).features.length;
const legacy={building_code:'N9',coordinates:[100.49433,13.65439],capture_method:'clicked-map',review_status:'needs-field-verification',created_at:'2026-11-01T00:00:00Z',evidence:'Legacy proposal'};
async function searchSelect(page,q='N9') {
 await page.locator('#search').fill(q);await expect(page.locator('.place').first()).toHaveAttribute('data-code',q==='FIBO'?'N9':q);
 await page.locator('#search').press('Enter');await expect(page.locator('#detail')).toBeVisible();
}
test('directory, shared URLs, keyboard selection and camera target',async({page})=>{
 const errors=await fixture(page);await page.goto('/KMUTT-OpenMap/?keep=1');
 await expect(page).toHaveTitle('KMUTT OpenMap · Explore Bangmod');await expect(page.locator('.place')).toHaveCount(35);
 await expect(page.locator('#toggle3d')).toBeEnabled();await searchSelect(page,'FIBO');
 await expect(page).toHaveURL(/\/KMUTT-OpenMap\/\?keep=1&building=N9/);await expect(page.locator('#detail-name')).toBeFocused();
 expect(await page.evaluate(()=>window.__camera.center)).toEqual([100.49433,13.65439]);
 await page.reload();await expect(page.locator('#detail-code')).toHaveText('N9');
 await page.locator('#close-detail').click();await searchSelect(page,'N16');
 await expect(page.locator('#detail-facts')).toContainText('15 ชั้น');expect(errors).toEqual([]);
});
test('style reloads preserve selection with one extrusion and working height/2D modes',async({page})=>{
 const errors=await fixture(page);await page.goto('/?building=N9');await expect(page.locator('#toggle3d')).toBeEnabled();
 for(let i=0;i<2;i++){
  await changeTheme(page);
  expect(await page.evaluate(()=>window.__map.getStyle().layers.filter(l=>l.id==='campus-3d'&&l.layout?.visibility!=='none').length)).toBe(1);
 }
 await openAbout(page);await page.locator('#height-mode [value=osm]').click();await closeAbout(page);await page.locator('#toggle3d').click();
 expect(await page.evaluate(()=>window.__map.getLayoutProperty('campus-3d','visibility'))).toBe('none');
 await page.locator('#toggle3d').click();await expect(page.locator('.selected-pin')).toHaveCount(1);expect(errors).toEqual([]);
});
test('proposal preview, confirmation, reload, export and deletion preserve official point',async({page})=>{
 const errors=await fixture(page);await page.addInitScript(p=>{if(!localStorage.getItem('seeded')){localStorage.setItem('kmutt-openmap-proposals-v02',JSON.stringify([p]));localStorage.setItem('seeded','1');}},legacy);
 await page.goto('/?building=N9');await expect(page.locator('#toggle3d')).toBeEnabled();
 await expandCard(page);await page.locator('.contribution-detail summary').click();await page.locator('#propose-correction').click();
 await page.locator('#proposal-lat').fill('13.6541');await page.locator('#proposal-lng').fill('100.4941');await page.locator('#preview-coordinates').click();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('kmutt-openmap-proposals-v02'))[0].coordinates)).toEqual(legacy.coordinates);
 await page.locator('#proposal-evidence').fill('Observed sign; independent review requested');await page.locator('#confirm-mapping').click();
 await expect(page.locator('#map-editor-banner')).toBeHidden();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('kmutt-openmap-proposals-v02'))[0].coordinates)).toEqual([100.4941,13.6541]);
 expect(await page.evaluate(()=>window.__camera.center)).toEqual(legacy.coordinates);
 await page.reload();await expandCard(page);await page.locator('.contribution-detail summary').click();await expect(page.locator('#draft-info')).toContainText('13.6541');
 await page.locator('#close-detail').click();await page.locator('#search').focus();
 const download=page.waitForEvent('download');await openAbout(page);await page.locator('#export-drafts').click();expect((await download).suggestedFilename()).toContain('unverified');
 await closeAbout(page);
 await searchSelect(page);await expandCard(page);await page.locator('.contribution-detail summary').click();await page.locator('#map-delete').click();await expect(page.locator('#map-delete')).toBeHidden();expect(errors).toEqual([]);
});
test('catalog survives runtime/storage failures, invalid URLs and POI empty filters',async({page})=>{
 const errors=await fixture(page,{cdnFailure:true});await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Denied','SecurityError')}}));
 await page.goto('/?building=UNKNOWN');await expect(page.locator('.place')).toHaveCount(35);if(await page.locator('#open-about').isVisible())await page.locator('#open-about').click();
 await expect(page.locator('#retry-map')).toBeVisible();
 await closeAbout(page);
 await searchSelect(page);await expect(page.locator('#propose-correction')).toBeDisabled();await expect(page.locator('#directions')).toBeEnabled();
 await page.locator('#close-detail').click();await page.locator('#search').focus();await openServices(page);await expect(page.locator('.poi-result')).toHaveCount(placeCount);
 await page.locator('#poi-category').selectOption('water');await expect(page.locator('.poi-result')).toHaveCount(0);await expect(page.locator('#poi-empty')).toBeVisible();
 await page.locator('#poi-category').selectOption('all');await page.locator('#poi-open').check();await expect(page.locator('.poi-result')).toHaveCount(0);expect(errors).toEqual([]);
});
test('data failure is actionable and mobile details/search remain reachable',async({page})=>{
 const errors=await fixture(page,{dataFailure:true});await page.goto('/');await expect(page.locator('#retry-data')).toBeVisible();await expect(page.locator('#empty')).toContainText('โหลดรายชื่อไม่สำเร็จ');expect(errors).toEqual([]);
});
test('reduced motion, responsive panels and denied geolocation',async({page,isMobile})=>{
 const errors=await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>navigator.geolocation.getCurrentPosition=(_ok,fail)=>fail({code:1}));
 await page.goto('/');await expect(page.locator('#toggle3d')).toBeEnabled();await searchSelect(page);
 expect(await page.evaluate(()=>window.__camera.duration)).toBe(0);
 if(isMobile){
  await expect(page.locator('#zoom-in')).toBeHidden();
  const detail=await page.locator('#detail').boundingBox();
  expect(detail.y+detail.height).toBe((await page.viewportSize()).height);
  await expect.poll(async()=>{const pin=await page.locator('.selected-pin').boundingBox();return pin&&pin.y>=60&&pin.y+pin.height<detail.y;}).toBe(true);
  await page.locator('#search').focus();
  await expect(page.locator('#detail')).toHaveAttribute('data-mode','browse');
 }else{
  const zoom=await page.evaluate(()=>window.__map.getZoom());
  await page.locator('#zoom-in').click();
  await expect.poll(()=>page.evaluate(()=>window.__map.getZoom())).toBeGreaterThan(zoom);
  await page.locator('#close-detail').click();
 }
 await page.locator('#locate').click();await expect(page.locator('#toast')).toContainText('ไม่ได้รับอนุญาต');
 await page.setViewportSize({width:844,height:390});await searchSelect(page,'N10');
 const search=await page.locator('#search').boundingBox();expect(search.y).toBeGreaterThanOrEqual(66);expect(search.y+search.height).toBeLessThan(355);
 const tools=await page.locator('.map-tools').boundingBox(),detail=await page.locator('#detail').boundingBox();expect(tools.x).toBeGreaterThanOrEqual(detail.x+detail.width);expect(errors).toEqual([]);
});

test('stale tabs cannot overwrite newer local proposals',async({page,context})=>{
 await fixture(page);await page.goto('/?building=N9');await expect(page.locator('#toggle3d')).toBeEnabled();
 await expandCard(page);await page.locator('.contribution-detail summary').click();await page.locator('#propose-correction').click();
 await page.locator('#proposal-lat').fill('13.6541');await page.locator('#proposal-lng').fill('100.4941');await page.locator('#preview-coordinates').click();
 const other=await context.newPage();await other.goto('/');
 await other.evaluate(p=>localStorage.setItem('kmutt-openmap-proposals-v02',JSON.stringify([{...p,building_code:'N10'}])),legacy);
 await page.locator('#confirm-mapping').click();
 await expect(page.locator('#toast')).toContainText('บันทึกไม่สำเร็จ');
 expect(await other.evaluate(()=>JSON.parse(localStorage.getItem('kmutt-openmap-proposals-v02')).map(p=>p.building_code))).toEqual(['N10']);
 await expect(page.locator('#map-editor-banner')).toBeVisible();
});

test('map recovery preserves the selected theme',async({page})=>{
 await fixture(page);await page.goto('/?building=N9');await expect(page.locator('#toggle3d')).toBeEnabled();
 await changeTheme(page);
 await page.locator('#toggle3d').click();
 await page.evaluate(()=>window.__map.fire('error',{error:new Error('Temporary tile failure')}));
 if(await page.locator('#open-about').isVisible())await page.locator('#open-about').click();
 await page.locator('#retry-map').click();
 await closeAbout(page);await expect(page.locator('#toggle3d')).toBeEnabled();
 expect(await page.evaluate(()=>window.__map.getStyle().layers.find(l=>l.id==='background').paint['background-color'])).toBe(SCENES.night.background);
 await expect(page.locator('[data-time-choice=night]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-theme-choice=dark]')).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>window.__map.getPitch())).toBe(0);
 expect(await page.evaluate(()=>window.__map.getLayoutProperty('campus-3d','visibility'))).toBe('none');
});

test('unavailable optional data cannot stall the map or catalog',async({page})=>{
 await fixture(page);
 await page.route('**/data/places.geojson',()=>new Promise(()=>{}));
 await page.goto('/');await expect(page.locator('.place')).toHaveCount(35);
 await expect(page.locator('#toggle3d')).toBeEnabled();
});

test('selected markers remain clear of panels on short portrait and landscape screens',async({page})=>{
 await fixture(page);await page.emulateMedia({reducedMotion:'reduce'});
 for(const viewport of [{width:360,height:640},{width:844,height:390},{width:667,height:375},{width:700,height:900}]){
  await page.setViewportSize(viewport);await page.goto('/?building=N10');await expect(page.locator('#toggle3d')).toBeEnabled();
  await expect.poll(()=>page.evaluate(()=>{
   const pin=document.querySelector('.selected-pin')?.getBoundingClientRect();if(!pin)return false;
   return ['.map-tools','#detail','.sidebar','.mobile-search'].every(selector=>{
    const r=document.querySelector(selector).getBoundingClientRect();
    return pin.right<=r.left||pin.left>=r.right||pin.bottom<=r.top||pin.top>=r.bottom;
   });
  })).toBe(true);
  const attribution=page.locator('.maplibregl-ctrl-attrib-button');
  const copyright=page.locator('.maplibregl-ctrl-attrib a[href="https://www.openstreetmap.org/copyright"]');
  await expect(copyright).toHaveCount(1);
  if(!await copyright.isVisible())await attribution.click();
  await copyright.click({trial:true,timeout:2000});
 }
});

test('expanded desktop contribution details keep map controls reachable',async({page})=>{
 await fixture(page);await page.setViewportSize({width:1440,height:1000});
 await page.goto('/?building=N9');await expect(page.locator('#toggle3d')).toBeEnabled();
 await page.locator('.contribution-detail summary').click();
 await page.locator('#locate').click({trial:true,timeout:2000});
 await openAbout(page);
 await page.locator('[data-theme-choice=dark]').click({trial:true,timeout:2000});
});
