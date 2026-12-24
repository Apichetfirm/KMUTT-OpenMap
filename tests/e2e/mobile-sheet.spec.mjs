import {test,expect} from '@playwright/test';
import {fixture} from './fixture.mjs';

const overlap=(a,b)=>a&&b&&a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
const covered=target=>target.evaluate(el=>{
  const r=el.getBoundingClientRect();
  return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
});

test('mobile sheet starts at peek, follows a drag, cycles with keyboard and restores directory scroll',async({page})=>{
  const errors=await fixture(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const sheet=page.locator('#detail'),handle=page.locator('#sheet-handle'),tools=page.locator('.map-tools');
  await expect(page.locator('#toggle3d')).toBeEnabled();
  await expect(sheet).toHaveAttribute('data-snap','peek');
  expect((await sheet.boundingBox()).height).toBe(152);
  await expect(page.locator('#mobile-browse h2')).toBeInViewport({ratio:1});
  await expect(page.locator('#peek-count')).toHaveText('35 อาคาร');
  const grip=await handle.boundingBox(),x=grip.x+grip.width/2,y=grip.y+grip.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y-265,{steps:6});await page.mouse.up();
  await expect(sheet).toHaveAttribute('data-snap','half');
  expect((await sheet.boundingBox()).height).toBe(422);
  const scroll=page.locator('#sheet-content');
  await scroll.evaluate(el=>{el.scrollTop=520;});
  const previous=await scroll.evaluate(el=>el.scrollTop);
  await page.locator('.place').filter({visible:true}).evaluateAll(places=>{
    const visible=places.find(el=>{const r=el.getBoundingClientRect();return r.top>470&&r.bottom<innerHeight;});
    visible.click();
  });
  await expect(sheet).toHaveAttribute('data-snap','card');
  await expect(page.locator('#detail-name')).toBeFocused();
  await handle.press('End');
  await scroll.evaluate(el=>{el.scrollTop=500;});
  await handle.press('Enter');
  await expect(sheet).toHaveAttribute('data-snap','card');
  expect(await scroll.evaluate(el=>el.scrollTop)).toBe(0);
  await page.locator('#close-detail').click();
  await expect(sheet).toHaveAttribute('data-snap','half');
  expect(await scroll.evaluate(el=>el.scrollTop)).toBe(previous);
  await handle.press('Enter');
  await expect(sheet).toHaveAttribute('data-snap','full');
  expect((await sheet.boundingBox()).height).toBe(768);
  await expect(tools).toHaveAttribute('inert','');
  await expect(tools).toHaveCSS('opacity','0');
  await expect(page.locator('#search')).toBeInViewport({ratio:1});
  await handle.press('Space');
  await expect(sheet).toHaveAttribute('data-snap','peek');
  await expect(tools).not.toHaveAttribute('inert','');
  expect(errors).toEqual([]);
});

test('mobile cards expose the right actions and map uncertainty without scrolling',async({page})=>{
  const errors=await fixture(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    window.cspViolations=[];
    document.addEventListener('securitypolicyviolation',event=>window.cspViolations.push(event.violatedDirective));
  });
  for(const viewport of [{width:360,height:640},{width:390,height:844},{width:667,height:375}]){
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('#toggle3d')).toBeEnabled();
    const search=page.locator('#search'),sheet=page.locator('#detail'),handle=page.locator('#sheet-handle');
    const credit=page.locator('.maplibregl-ctrl-attrib-button'),tools=page.locator('.map-tools');
    const checkMapControls=async()=>{
      await expect(credit).toBeVisible();
      expect(overlap(await credit.boundingBox(),await search.boundingBox())).toBe(false);
      expect(overlap(await credit.boundingBox(),await tools.boundingBox())).toBe(false);
      expect(overlap(await tools.boundingBox(),await sheet.boundingBox())).toBe(false);
      expect(await covered(credit)).toBe(false);
    };
    await checkMapControls();
    for(const [code,tier,action] of [['N10','osm','#directions'],['N9','approx','#directions'],['S1','none','#map-propose']]){
      await search.fill(code);await search.press('Enter');
      await expect(sheet).toHaveAttribute('data-snap','card');
      expect((await sheet.boundingBox()).height).toBe(304);
      await expect(page.locator('#detail-code')).toHaveText(code);
      await expect(page.locator('#detail-tier .tier')).toHaveAttribute('data-tier',tier);
      for(const selector of ['#detail-name','#detail-tier .tier',action,'#share-building']){
        const target=page.locator(selector);
        await expect(target).toBeInViewport({ratio:1});
        expect(await covered(target)).toBe(false);
      }
      await checkMapControls();
      if(tier!=='none'){
        expect(await page.evaluate(()=>window.__camera.padding.bottom)).toBe(304);
        await expect(page.locator('.selected-pin')).toHaveAccessibleName(new RegExp(`^${code} ·`));
      }else{
        await expect(page.locator('#directions')).toBeHidden();
        await expect(page.locator('#toast')).toContainText('อาคารนี้ยังไม่มีหมุดบนแผนที่');
        await expect(page.locator('.selected-pin')).toHaveCount(0);
      }
      const ring=await page.evaluate(async()=>{
        const source=window.__map.getSource('campus-uncertainty');
        return {dash:window.__map.getPaintProperty('campus-uncertainty','line-dasharray'),count:(await source.getData()).features.length};
      });
      expect(ring).toEqual({dash:[2,2],count:tier==='approx'?1:0});
      await handle.press('Enter');
      await expect(sheet).toHaveAttribute('data-snap','half');
      await checkMapControls();
    }
    await expect(page.locator('#building-visual')).toBeHidden();
    expect(await page.locator('body').innerText()).not.toMatch(/≈|â‰ˆ/);
    expect(await page.evaluate(()=>window.cspViolations)).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('legend and building explainer trap focus, restore it on Escape and show published counts',async({page})=>{
  await fixture(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.locator('#peek-count')).toHaveText('35 อาคาร');
  await page.locator('#sheet-handle').click();
  const legend=page.locator('#legend-dialog'),opener=page.locator('#open-legend');
  await opener.click();
  await expect(legend.locator('[data-dismiss]')).toBeFocused();
  await expect(legend.locator('.legend-count')).toHaveText(['3 อาคาร','17 อาคาร'].map(text=>'· '+text));
  await expect(legend.locator('#legend-unmapped')).toContainText('อีก 15 อาคาร');
  await page.keyboard.press('Tab');
  await expect(legend.locator('[data-dismiss]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(legend).toBeHidden();
  await expect(opener).toBeFocused();
  await page.locator('#search').fill('N9');await page.locator('#search').press('Enter');
  const explain=page.locator('#open-explainer');
  await explain.click();
  await expect(page.locator('#explainer-heading')).toHaveText('โดยประมาณ');
  await expect(page.locator('#explainer-text')).toContainText('เว็บไซต์รวมสถานที่ภายนอก');
  await page.keyboard.press('Escape');
  await expect(explain).toBeFocused();
  await page.locator('#sheet-handle').press('Enter');
  await page.locator('#help-building').click();
  await expect(page.locator('#community-target')).toHaveValue('N9');
});
