import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {changeTheme,fixture} from './fixture.mjs';

const {features:places}=JSON.parse(readFileSync(new URL('../../data/places.geojson',import.meta.url)));

async function mapReady(page) {
  await expect(page.locator('#toggle3d')).toBeEnabled();
}

async function symbolPoint(page,layer,code) {
  let point;
  await expect.poll(async()=>{
    point=await page.evaluate(({layer,code})=>{
      const map=window.__map;
      for(const feature of map.queryRenderedFeatures({layers:[layer]})){
        if(code&&(feature.properties.building_code||feature.properties.place_id)!==code)continue;
        const {x,y}=map.project(feature.geometry.coordinates);
        const building=layer==='campus-labels';
        const rect=map.getCanvas().getBoundingClientRect();
        // For a building, hit past the 20px label body using the padded area.
        const hitY=building?y-37:y;
        if(document.elementFromPoint(rect.left+x,rect.top+hitY)!==map.getCanvas())continue;
        const options={layers:[layer]};
        if(building){
          const exact=map.queryRenderedFeatures([x,hitY],options);
          const nearby=map.queryRenderedFeatures([[x-12,hitY-12],[x+12,hitY+12]],options);
          if(exact.length||!nearby.some(hit=>hit.properties.building_code===code))continue;
        }else if(!map.queryRenderedFeatures([x,hitY],options).length)continue;
        return {x:rect.left+x,y:rect.top+hitY};
      }
      return null;
    },{layer,code});
    return point!==null;
  },{message:`Expected a visible ${layer} symbol${code?' for '+code:''}`}).toBe(true);
  return point;
}

test('service chips toggle rendered layers and preserve the shareable state through theme, reload and navigation',async({page})=>{
  const errors=await fixture(page);
  await page.goto('/');await mapReady(page);
  const chip=page.locator('#mobile-services');
  const visibility=()=>page.evaluate(()=>['campus-poi','campus-poi-clusters'].map(layer=>window.__map.getLayoutProperty(layer,'visibility')));
  await expect(chip).toHaveAttribute('aria-pressed','false');
  expect(await visibility()).toEqual(['none','none']);
  await expect.poll(()=>page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['campus-poi','campus-poi-clusters']}).length)).toBe(0);
  await chip.click();await expect(page).toHaveURL(/services=1/);
  expect(await visibility()).toEqual(['visible','visible']);
  await page.reload();await mapReady(page);
  await expect(chip).toHaveAttribute('aria-pressed','true');
  await changeTheme(page);await mapReady(page);
  expect(await visibility()).toEqual(['visible','visible']);
  await chip.click();await expect(page).not.toHaveURL(/services=/);
  expect(await visibility()).toEqual(['none','none']);
  await page.goto('/?services=1');await mapReady(page);
  await expect(chip).toHaveAttribute('aria-pressed','true');
  await page.goBack();await expect(chip).toHaveAttribute('aria-pressed','false');
  expect(errors).toEqual([]);
});

test('a campus pin responds outside its visible label, a service cluster expands, and a service opens details',async({page})=>{
  const errors=await fixture(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?services=1');await mapReady(page);
  const seeCampus=(zoom,center=[100.49389,13.65278])=>page.evaluate(({zoom,center})=>{
    window.__map.jumpTo({center,zoom,pitch:0,bearing:0});
  },{zoom,center});
  await seeCampus(17.7);
  const building=await symbolPoint(page,'campus-labels','N10');
  await page.mouse.click(building.x,building.y);
  await expect(page.locator('#detail-code')).toHaveText('N10');
  await expect.poll(()=>page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['campus-selected']})[0]?.properties.building_code)).toBe('N10');
  const selectedText=()=>page.evaluate(()=>window.__map.getLayoutProperty('campus-selected','text-field'));
  await seeCampus(17.89);expect(await selectedText()).toBe('{building_code}');
  await seeCampus(17.9);expect(await selectedText()).toBe('{building_code} · {label}');
  await page.locator('#close-detail').click();
  if(await page.locator('#sheet-handle').isVisible())await page.locator('#sheet-handle').press('Home');
  await seeCampus(16.1,[100.4937,13.652]);
  const cluster=await symbolPoint(page,'campus-poi-clusters');
  await page.mouse.click(cluster.x,cluster.y);
  await expect.poll(()=>page.evaluate(()=>window.__map.getZoom())).toBeGreaterThan(16.1);
  const place=places.find(place=>place.id==='osm-node-8027501272');
  await seeCampus(18,place.geometry.coordinates);
  const service=await symbolPoint(page,'campus-poi',place.id);
  await page.mouse.click(service.x,service.y);
  await expect(page.locator('#poi-detail')).toBeVisible();
  await expect(page.locator('#poi-name')).toHaveText(place.properties.name);
  await expect(page).toHaveURL(new RegExp(`poi=${place.id}`));
  expect(errors).toEqual([]);
});

test('legend samples match the registered images, including after theme change, and the hint is remembered',async({page})=>{
  const errors=await fixture(page);
  await page.addInitScript(()=>{
    window.__symbolCsp=[];
    document.addEventListener('securitypolicyviolation',event=>window.__symbolCsp.push(event.violatedDirective));
  });
  await page.goto('/');await mapReady(page);
  const hint=page.locator('#symbols-hint'),dialog=page.locator('#legend-dialog'),hintLink=page.locator('#hint-legend');
  await expect(hint).toBeVisible();
  await hintLink.click();await expect(dialog).toBeVisible();
  const compare=()=>page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d');
    return [...document.querySelectorAll('#legend-dialog .symbol-sample:not([data-symbol=uncertainty-sample])')].map(sample=>{
      const image=sample.querySelector('img');
      if(!image.complete||!image.naturalWidth)return false;
      const registered=window.__map.getImage(sample.dataset.symbol);
      canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      context.drawImage(image,0,0);
      const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;
      const original=registered.data.data;
      // PNG decoding and canvas readback can round translucent RGB differently in each engine.
      let alphaError=0,colorError=0,opaque=0;
      for(let i=0;i<pixels.length;i+=4){
        alphaError+=Math.abs(pixels[i+3]-original[i+3]);
        if(Math.min(pixels[i+3],original[i+3])<250)continue;
        opaque++;
        for(let channel=0;channel<3;channel++)colorError+=Math.abs(pixels[i+channel]-original[i+channel]);
      }
      return registered.pixelRatio>=2&&canvas.width===registered.data.width&&canvas.height===registered.data.height&&
        alphaError/(pixels.length/4)<2&&opaque>0&&colorError/(opaque*3)<2;
    });
  });
  await expect.poll(compare).toEqual(Array(10).fill(true));
  const day=await dialog.locator('[data-symbol=pin-osm] img').getAttribute('src');
  await page.keyboard.press('Escape');await expect(hintLink).toBeFocused();
  const mapLegend=page.locator('#map-legend');await mapLegend.focus();await expect(hint).toBeHidden();
  await changeTheme(page);await mapReady(page);
  await mapLegend.click();await expect(dialog).toBeVisible();
  await expect.poll(compare).toEqual(Array(10).fill(true));
  await expect(dialog.locator('[data-symbol=pin-osm] img')).not.toHaveAttribute('src',day);
  await page.keyboard.press('Escape');await expect(mapLegend).toBeFocused();
  await page.reload();await expect(hint).toBeHidden();
  expect(await page.evaluate(()=>window.__symbolCsp)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the hint dismisses safely when local storage is unavailable',async({page})=>{
  const errors=await fixture(page);
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}}));
  await page.goto('/');await mapReady(page);
  const hint=page.locator('#symbols-hint');await expect(hint).toBeVisible();
  await page.locator('#dismiss-symbols-hint').click();await expect(hint).toBeHidden();
  await expect(page.locator('#map-legend')).toBeFocused();
  await page.reload();await expect(hint).toBeVisible();
  expect(errors).toEqual([]);
});
