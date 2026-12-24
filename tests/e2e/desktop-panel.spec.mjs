import {readFileSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {fixture,openAbout,closeAbout} from './fixture.mjs';

const readData=name=>JSON.parse(readFileSync(new URL('../../data/'+name,import.meta.url)));
const {buildings}=readData('buildings.json');
const {features:services}=readData('places.geojson');
const report=readData('coverage-report.json');

test.beforeEach(async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'reduce',colorScheme:'light'});
});

test('desktop uses five directory sections and centers a selected pin between the panels',async({page})=>{
  const errors=await fixture(page);
  await page.goto('/');
  await expect(page.locator('#toggle3d')).toBeEnabled();
  await expect(page.locator('#results-label')).toHaveText(buildings.length+' อาคาร');
  await expect(page.locator('.topbar,.header-status,.eyebrow,.intro,.sidebar-footer,.sidebar .data-gis,.sidebar .campus-services')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveClass('sr-only');
  await expect(page.locator('#search')).toHaveAttribute('aria-describedby','search-hint');
  await expect(page.locator('.sidebar')).toHaveCSS('width','368px');
  await expect(page.locator('.sidebar .search-wrap')).toHaveCSS('height','48px');
  await expect(page.locator('.sidebar .filter')).toHaveCount(5);
  await expect(page.locator('.map-tools > div')).toHaveCount(2);
  await expect(page.locator('.maplibregl-ctrl-bottom-right .maplibregl-compact')).toHaveCount(1);
  expect(await page.locator('.place').evaluateAll(rows=>{
    const viewport=document.querySelector('#places').getBoundingClientRect();
    return rows.filter(row=>row.getBoundingClientRect().bottom<=viewport.bottom).length;
  })).toBeGreaterThanOrEqual(9);
  const padding=()=>page.evaluate(()=>window.__map.getPadding());
  expect(await padding()).toMatchObject({left:400,right:76});
  await page.locator('.place[data-code=N9]').click();
  await expect(page.locator('.place[aria-current=true]')).toHaveAttribute('data-code','N9');
  await expect(page.locator('.place[aria-current=true] .place-code')).toHaveCSS('background-color','rgb(185, 71, 18)');
  await expect(page.locator('#detail')).toHaveCSS('width','380px');
  await expect(page.locator('#detail')).toHaveCSS('right','76px');
  expect(await padding()).toMatchObject({left:400,right:472});
  const n9=buildings.find(building=>building.id==='N9');
  const camera=()=>page.evaluate(coordinates=>{
    const map=window.__map, point=map.project(coordinates);
    const {left,right}=map.getPadding();
    return {x:point.x,midpoint:(innerWidth+left-right)/2,image:map.getLayoutProperty('campus-selected','icon-image')};
  },n9.coordinates);
  const sample=await camera();
  expect(sample.x).toBeCloseTo(sample.midpoint,0);
  expect(sample.image).toBe('pin-selected');
  // One frame of this 3360-pixel-wide canvas takes about 3 seconds on software rendering.
  await page.setViewportSize({width:1280,height:800});
  await expect.poll(async()=>{const {x,midpoint}=await camera();return Math.abs(x-midpoint);},{timeout:20000}).toBeLessThan(1);
  await page.locator('#close-detail').click();
  await expect(page.locator('.place[aria-current=true]')).toHaveCount(0);
  await expect.poll(padding).toMatchObject({left:400,right:76});
  expect(errors).toEqual([]);
});

test('tablet replaces the list with the card and restores row focus and scroll',async({page})=>{
  const errors=await fixture(page);
  await page.setViewportSize({width:768,height:1024});
  await page.goto('/');
  await expect(page.locator('#toggle3d')).toBeEnabled();
  const list=page.locator('#places');
  for(const viewport of [{width:768,height:1024},{width:900,height:700}]){
    await page.setViewportSize(viewport);
    const row=list.locator('.place').nth(18);
    await row.scrollIntoViewIfNeeded();
    const scroll=await list.evaluate(node=>node.scrollTop);
    expect(scroll).toBeGreaterThan(0);
    const id=await row.getAttribute('data-code');
    await row.click();
    await expect(list).toBeHidden();
    await expect(page.locator('.sidebar #detail')).toBeVisible();
    await expect(page.locator('#detail-code')).toHaveText(id);
    await expect(page.locator('.sidebar')).toHaveCSS('width','340px');
    expect(await page.evaluate(()=>window.__map.getPadding())).toMatchObject({left:372,right:76});
    await page.locator('#close-detail').click();
    await expect(row).toBeFocused();
    expect(await list.evaluate(node=>node.scrollTop)).toBe(scroll);
  }
  expect(errors).toEqual([]);
});

test('About opens from both triggers, traps focus and dismisses by Escape, backdrop or close',async({page})=>{
  await fixture(page);
  await page.goto('/');
  const about=page.locator('#about-dialog'),close=about.locator('[data-dismiss]');
  const brand=page.locator('#open-about'),sources=page.locator('#open-about-sources');
  await brand.click();
  await expect(about).toBeVisible();
  await expect(about).toHaveCSS('width','420px');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(about.locator('.github-link')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(brand).toBeFocused();
  await sources.click();
  await page.mouse.click(1200,500);
  await expect(about).toBeHidden();
  await expect(sources).toBeFocused();
  await sources.click();
  await close.click();
  await expect(sources).toBeFocused();
  await page.setViewportSize({width:390,height:844});
  await brand.click();
  await expect(about).toHaveCSS('width','390px');
  await expect(about).toHaveCSS('height','768px');
  await page.mouse.click(200,32);
  await expect(about).toBeHidden();
  await expect(brand).toBeFocused();
  await brand.click();
  await close.click();
  await expect(brand).toBeFocused();
});

test('About shows source totals, quality, disclosures, contribution and recovery',async({page})=>{
  const errors=await fixture(page);
  await page.addInitScript(()=>{
    localStorage.setItem('kmutt-openmap-proposals-v02','{broken');
    localStorage.setItem('kmutt-openmap-proposals-v02-recovery','{broken');
  });
  await page.goto('/');
  await openAbout(page);
  await expect(page.locator('#about-mapped')).toHaveText(buildings.filter(b=>b.coordinates).length+'/'+buildings.length);
  await expect(page.locator('#about-surveyed')).toHaveText(String(buildings.filter(b=>b.site_surveyed).length));
  await expect(page.locator('#about-services')).toHaveText(String(services.length));
  await expect(page.locator('#storage-warning')).toBeVisible();
  await expect(page.locator('#quality-metrics')).toBeHidden();
  await page.locator('.quality-panel summary').click();
  await expect(page.locator('#quality-metrics')).toBeVisible();
  await page.locator('.data-gis summary').click();
  await expect(page.locator('#coverage')).toBeVisible();
  await expect(page.locator('.data-gis a')).toHaveAttribute('href','./data/buildings-geocoded.geojson');
  await expect(page.locator('#about-dialog a[href$="DATA-STATUS.md"]')).toBeVisible();
  await expect(page.locator('#about-dialog .github-link')).toHaveAttribute('href','https://github.com/Apichetfirm/KMUTT-OpenMap');
  const download=page.waitForEvent('download');
  await page.locator('#export-recovery').click();
  const file=await download;
  expect(file.suggestedFilename()).toBe('kmutt-openmap-storage-recovery.json');
  expect(readFileSync(await file.path(),'utf8')).toBe('{broken');
  await page.locator('#open-community').click();
  await expect(page.locator('#community-dialog')).toBeVisible();
  await page.locator('#close-community').click();
  await expect(page.locator('#open-community')).toBeFocused();
  await page.locator('.unresolved-panel summary').click();
  await expect(page.locator('#unresolved-count')).toHaveText(report.unresolved_buildings.length+' อาคาร');
  await page.locator('#unresolved-buildings button').first().click();
  await expect(page.locator('#about-dialog')).toBeHidden();
  await expect(page.locator('#detail-name')).toBeFocused();
  expect(errors).toEqual([]);
});

test('theme modes follow the system or a saved choice and the slash shortcut respects other fields',async({page})=>{
  await fixture(page);
  await page.goto('/');
  await expect(page.locator('#toggle3d')).toBeEnabled();
  await page.keyboard.press('/');
  await expect(page.locator('#search')).toBeFocused();
  await expect(page.locator('.search-wrap')).toHaveCSS('border-top-color','rgb(40, 43, 41)');
  await openAbout(page);
  await expect(page.locator('[data-theme-choice=auto]')).toHaveAttribute('aria-pressed','true');
  await page.emulateMedia({colorScheme:'dark'});
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.locator('[data-theme-choice=light]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await openAbout(page);
  await page.locator('[data-theme-choice=auto]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await closeAbout(page);
  await page.locator('#mobile-services').click();
  await page.locator('#open-services').click();
  await page.locator('#poi-search').press('/');
  await expect(page.locator('#poi-search')).toHaveValue('/');
  await expect(page.locator('#poi-search')).toBeFocused();
});
