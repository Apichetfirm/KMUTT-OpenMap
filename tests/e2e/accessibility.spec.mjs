import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {fixture} from './fixture.mjs';

async function start(page,width,height,theme='light') {
  const errors=await fixture(page);
  await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
  await page.setViewportSize({width,height});
  await page.goto('/');
  await expect(page.locator('#toggle3d')).toBeEnabled({timeout:15000});
  await page.evaluate(()=>document.fonts.ready);
  return errors;
}

async function tabTo(page,selector,key='Tab') {
  const target=page.locator(selector);
  for(let i=0;i<55;i++){
    if(await target.evaluate(node=>node===document.activeElement))return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

test('keyboard search, navigation, dismissals, dialogs and map controls',async({page},info)=>{
  const mobile=info.project.name==='mobile';
  await start(page,mobile?390:1440,mobile?844:900);
  const search=page.locator('#search'),announcer=page.locator('#announcer');
  const rows=page.locator('#places .place');
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await page.keyboard.press('ArrowDown');await expect(rows.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');await expect(rows.first()).toBeFocused();
  await page.keyboard.press('ArrowUp');await expect(search).toBeFocused();
  await page.keyboard.type('N9');
  await expect(announcer).toHaveText('พบ 1 อาคาร');
  await expect(page.locator('[role=status], [aria-live]')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
  const heading=page.getByRole('heading',{name:'N9 อาคารสถาบันวิทยาการหุ่นยนต์ภาคสนาม, ตำแหน่งโดยประมาณ'});
  await expect(heading).toBeFocused();
  await expect(page.locator('#detail-en')).toHaveAttribute('lang','en');
  await expect.poll(()=>page.evaluate(()=>window.__cameraMethod)).toBe('jumpTo');
  await tabTo(page,'#directions');
  const popup=page.waitForEvent('popup');
  await page.keyboard.press('Enter');await (await popup).close();
  await page.keyboard.press('Shift+Tab');await expect(page.locator('#open-explainer')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');await expect(page.locator('#open-explainer')).toBeFocused();
  await page.keyboard.press('Escape');await expect(rows.first()).toBeFocused();
  await page.keyboard.press('/');
  await tabTo(page,'#open-legend');await page.keyboard.press('Enter');
  await expect(page.locator('#legend-heading')).toHaveCSS('font-size','18px');
  await expect(page.locator('#legend-dialog h3').first()).toHaveCSS('font-size','17px');
  const closeLegend=page.locator('#legend-dialog [data-dismiss]');
  await expect(closeLegend).toBeFocused();
  await page.keyboard.press('Tab');await expect(closeLegend).toBeFocused();
  await page.keyboard.press('Escape');await expect(page.locator('#open-legend')).toBeFocused();
  await page.keyboard.press('/');
  await page.keyboard.press('Shift+Tab');await expect(page.locator('#open-about')).toBeFocused();
  await page.keyboard.press('Enter');
  await tabTo(page,'[data-theme-choice=dark]');await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.keyboard.press('Escape');await expect(page.locator('#open-about')).toBeFocused();
  await expect(page.locator('#toggle3d')).toBeEnabled({timeout:15000});
  await expect(page.locator('.maplibregl-canvas')).toHaveAccessibleName('แผนที่ 3D วิทยาเขตบางมด');
  if(mobile){
    const handle=page.locator('#sheet-handle');
    await tabTo(page,'#sheet-handle');await page.keyboard.press('Home');
    await expect(handle).toHaveAttribute('aria-expanded','false');
    await page.keyboard.press('End');await expect(page.locator('#detail')).toHaveAttribute('data-snap','full');
    await page.keyboard.press('ArrowDown');await expect(page.locator('#detail')).toHaveAttribute('data-snap','half');
  }
  await tabTo(page,'.maplibregl-canvas','Shift+Tab');
  const zoom=await page.evaluate(()=>window.__map.getZoom());
  await page.keyboard.press('+');
  await expect.poll(()=>page.evaluate(()=>window.__map.getZoom())).toBeGreaterThan(zoom);
});

for(const theme of ['light','dark']){
  test(`${theme} primary screens pass axe and show a distinct service toggle`,async({page},info)=>{
    test.setTimeout(120000);
    const mobile=info.project.name==='mobile';
    await start(page,mobile?390:1440,mobile?844:900,theme);
    const scan=async state=>{
      const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      expect(violations.filter(item=>['serious','critical'].includes(item.impact))
        .map(({id,nodes})=>({id,targets:nodes.map(node=>node.target)})),state).toEqual([]);
    };
    await scan('overview');
    const chip=page.locator('#mobile-services');
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#announcer')).toHaveText('แสดงร้านและบริการบนแผนที่');
    expect(await chip.evaluate(el=>getComputedStyle(el).backgroundColor))
      .not.toBe(await page.locator('[data-filter=all]').evaluate(el=>getComputedStyle(el).backgroundColor));
    if(mobile){
      await page.locator('#sheet-handle').press('End');
      await page.locator('#campus-services summary').click();
    }else await page.locator('#open-services').click();
    await scan('service directory');
    await page.locator('.poi-result').first().click();await scan('service details');
    if(mobile){
      const handle=page.locator('#poi-detail .sheet-resize');
      await expect(handle).toHaveAccessibleName('ขยายรายละเอียดบริการ');
      await handle.press('End');await expect(handle).toHaveAccessibleName('ย่อรายละเอียดบริการ');
      await handle.press('Home');await expect(handle).toHaveAttribute('aria-expanded','false');
    }
    await page.keyboard.press('Escape');await expect(page.locator('.poi-result').first()).toBeFocused();
    if(mobile)await page.locator('#campus-services summary').click();
    else await page.keyboard.press('Escape');
    await chip.click();await expect(page.locator('#announcer')).toHaveText('ซ่อนร้านและบริการ');
    const search=page.locator('#search');await search.fill('N9');await search.press('Enter');
    await scan('building');
    await page.locator('#open-explainer').click();await scan('explainer');await page.keyboard.press('Escape');
    await page.locator('#close-detail').click();
    await page.locator('#map-legend').click();await scan('legend');await page.keyboard.press('Escape');
    await page.locator('#open-about').click();await scan('about');
    await page.locator('#open-community').click();await scan('community form');
    await page.keyboard.press('Escape');await expect(page.locator('#open-community')).toBeFocused();
    await page.keyboard.press('Escape');
    await search.fill('S1');await search.press('Enter');
    await expect(page.locator('#announcer')).toHaveText('อาคารนี้ยังไม่มีหมุดบนแผนที่');
  });
}

async function touchFailures(page) {
  return page.evaluate(()=>{
    const modal=[...document.querySelectorAll('dialog[open]')].at(-1);
    const controls=[...(modal||document).querySelectorAll('button, a[href], input, select, textarea, summary')]
      .filter(node=>!node.closest('[inert]'))
      .flatMap(node=>{
        const target=node.matches('[type=checkbox],[type=radio]')?node.labels[0]:node;
        const r=target.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        if(!r.width||!r.height||!target.contains(document.elementFromPoint(x,y)))return [];
        const extra=target.matches('a')?parseFloat(getComputedStyle(target,'::before').height)||0:0;
        const h=Math.max(r.height,extra);
        return [{name:node.id||node.textContent.trim().slice(0,50),w:r.width,h,x,y}];
      });
    return controls.filter(a=>{
      if(a.w>=44&&a.h>=44)return false;
      if(a.w<24||a.h<24)return true;
      return controls.some(b=>b!==a&&Math.hypot(
        Math.max(0,Math.abs(a.x-b.x)-b.w/2),Math.max(0,Math.abs(a.y-b.y)-b.h/2)
      )<24);
    });
  });
}

test('touch targets, local Thai fonts and reflow preserve the normal flow',async({page},info)=>{
  const mobile=info.project.name==='mobile';
  const fonts=[];page.on('request',request=>{if(request.resourceType()==='font')fonts.push(request.url());});
  const widths=mobile?[360,390,320]:[1440,768,640,768];
  const errors=await start(page,widths[0],mobile?844:900);
  const search=page.locator('#search');
  for(const width of widths){
    await page.setViewportSize({width,height:width===640?450:844});
    await search.fill('N9');await search.press('Enter');
    await expect(page.locator('#detail-name'),`width ${width}`).toBeInViewport({ratio:1});
    await expect(page.locator('#directions'),`width ${width}`).toBeInViewport({ratio:1});
    expect(await page.locator('#map-legend').evaluate(node=>{
      const r=node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),`map tools at width ${width}`).toBe(true);
    expect(await page.evaluate(()=>{
      const walker=document.createTreeWalker(document.getElementById('app'),NodeFilter.SHOW_TEXT),small=[];
      while(walker.nextNode()){
        const node=walker.currentNode,el=node.parentElement;
        if(!/[\u0e00-\u0e7f]/.test(node.textContent)||!el.getClientRects().length||el.closest('.sr-only,script'))continue;
        if(getComputedStyle(el).visibility!=='visible')continue;
        if(parseFloat(getComputedStyle(el).fontSize)<(el.closest('.tier')?12:14))small.push(node.textContent.trim());
      }
      return {small,overflow:document.documentElement.scrollWidth>innerWidth};
    }),`width ${width}`).toEqual({small:[],overflow:false});
    if(width===390||width===1440){
      expect(await touchFailures(page),'building targets').toEqual([]);
      if(mobile)await page.locator('#sheet-handle').press('End');
      await page.locator('.navigation-panel summary').click();
      const label=page.locator('label:has(#route-accessible)');
      await expect(label).toHaveCSS('min-height','44px');
      await expect(page.locator('#route-accessible')).toHaveCSS('min-width','20px');
    }
    await page.keyboard.press('Escape');
    if(width===390||width===1440){
      expect(await touchFailures(page),'directory targets').toEqual([]);
      await page.locator('#open-about').click();
      expect(await touchFailures(page),'about targets').toEqual([]);
      await page.keyboard.press('Escape');
    }
  }
  const loaded=await page.evaluate(async()=>{
    const faces=await Promise.all([400,600,700].map(weight=>document.fonts.load(`${weight} 16px "Noto Sans Thai"`,'ผู้ใช้ Aa')));
    return faces.every(face=>face.length===2&&face.every(font=>font.status==='loaded'));
  });
  expect(loaded).toBe(true);
  expect(fonts.some(url=>url.includes('/vendor/fonts/noto-sans-thai-thai-'))).toBe(true);
  expect(fonts.some(url=>url.includes('/vendor/fonts/noto-sans-thai-latin-'))).toBe(true);
  expect(fonts.some(url=>url.includes('fonts.googleapis.com'))).toBe(false);
  expect(errors).toEqual([]);
});
