import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {fixture,openAbout,closeAbout} from './fixture.mjs';

const polygon=(x,y)=>[[[x,y],[x+.0001,y],[x+.0001,y+.0001],[x,y+.0001],[x,y]]];
const buildingFeatures=Array.from({length:14},(_,i)=>({id:100+i,properties:{render_height:18},
 geometry:{type:'Polygon',coordinates:polygon(100.49345+i*.00008,13.65148)}}));

async function waitForMapToSettle(page) {
 // Camera animations can request more tiles even when the current tiles are loaded.
 await page.waitForFunction(()=>{
  const map=window.__map;
  return map?.loaded()&&map.areTilesLoaded()&&!map.isMoving();
 },null,{timeout:20000});
}

function collectConsoleErrors(page) {
 const errors=[];
 page.on('console',message=>{
  if(message.type()==='error')errors.push(message.text());
 });
 return errors;
}

test('shared time, keyboard controls and local storage are independent of the UI theme',async({page})=>{
 test.setTimeout(120000);
 const errors=await fixture(page);
 await page.emulateMedia({colorScheme:'light'});
 await page.goto('/?time=night&services=1');
 await expect(page.locator('#toggle3d')).toBeEnabled();
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await openAbout(page);
 await expect(page.locator('[data-time-choice=night]')).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('group',{name:'ช่วงเวลาแผนที่'}).getByRole('button',{name:'กลางคืน'})).toBeVisible();
 const disclosure='ผนัง หน้าต่าง และต้นไม้เป็นภาพประกอบ ไม่ได้มาจากการสำรวจ';
 await expect(page.locator('#about-dialog').getByText(disclosure,{exact:true})).toBeVisible();
 await expect(page.locator('#about-dialog .appearance-note')).toHaveText('ความสูงและสีบางอาคารประมาณจากภาพถ่ายสาธารณะ ดูที่มาได้ในการ์ดอาคาร');
 const dusk=page.locator('[data-time-choice=dusk]');
 await dusk.focus();await page.keyboard.press('Enter');
 await expect(dusk).toHaveAttribute('aria-pressed','true');
 await expect(page).toHaveURL(/time=dusk&services=1/);
 await page.locator('[data-theme-choice=dark]').click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await expect(dusk).toHaveAttribute('aria-pressed','true');
 await closeAbout(page);
 await expect(page.locator('#toggle3d')).toBeEnabled();
 await waitForMapToSettle(page);
 await page.goto('/');
 await openAbout(page);
 await expect(dusk).toHaveAttribute('aria-pressed','true');
 await closeAbout(page);
 await page.locator('#map-legend').click();
 await expect(page.locator('#legend-dialog').getByText(disclosure,{exact:true})).toBeVisible();
 await expect(page.locator('#legend-dialog .appearance-note')).toBeVisible();
 expect(errors).toEqual([]);
});

test('real MapLibre scene keeps facade assignments on reload and uses flat caps',async({page})=>{
 test.setTimeout(120000);
 const errors=await fixture(page,{buildingFeatures});
 const consoleErrors=collectConsoleErrors(page);
 await page.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4}));
 const read=async()=>{
  await expect.poll(()=>page.evaluate(async()=>(await window.__map?.getSource('campus-building-parts')?.getData())?.features.length),{timeout:20000}).toBe(14);
  return page.evaluate(async()=>{
   const map=window.__map,parts=await map.getSource('campus-building-parts').getData();
   return {material:parts.features.map(f=>[f.id,f.properties.material,f.properties.facade]),
    pattern:map.getPaintProperty('campus-3d','fill-extrusion-pattern'),
    cap:map.getPaintProperty('campus-roofs','fill-extrusion-height'),
    base:map.getPaintProperty('campus-roofs','fill-extrusion-base'),
    trees:map.getLayoutProperty('campus-tree-canopies','visibility'),
    shadow:map.getLayoutProperty('campus-grounding','visibility'),
    context:map.getPaintProperty('campus-context-wash','fill-opacity'),
    ratio:map.getImage('facade-night-white-0').pixelRatio,
    grid:(()=>{
     const {width,height,data}=map.getImage('facade-night-white-0').data;
     const pixel=(x,y)=>{
      const index=4*(Math.floor(y*height/8)*width+Math.floor(x*width/32));
      return Array.from(data.slice(index,index+3));
     };
     return [pixel(4,3),pixel(0,3),pixel(4,7),pixel(4,1.3)];
    })()};
  });
 };
 await page.goto('/?time=night');const first=await read();
 await waitForMapToSettle(page);
 await page.reload();expect(await read()).toEqual(first);
 expect(new Set(first.material.map(([,material])=>material)).size).toBe(4);
 expect(first.pattern[1][2]).toContain('facade-night-');
 expect(first.grid[0]).not.toEqual(first.grid[1]);
 expect(first.grid[0]).not.toEqual(first.grid[2]);
 expect(first.grid[0]).not.toEqual(first.grid[3]);
 expect(first.cap).toEqual(first.base);
 expect(first.context).toBe(0.35);
 expect(first.trees).toBe('none');expect(first.shadow).toBe('none');
 expect(first.ratio).toBe(await page.evaluate(()=>devicePixelRatio));
 await page.evaluate(feature=>{
  window.__buildingFeatures=[feature];
  window.__map.jumpTo({center:[100.4944,13.6519]});
 },{id:999,properties:{render_height:18},geometry:{type:'Polygon',coordinates:polygon(100.4944,13.6519)}});
 await expect.poll(()=>page.evaluate(async()=>(await window.__map.getSource('campus-building-parts').getData()).features.length)).toBe(15);
 expect(errors).toEqual([]);expect(consoleErrors).toEqual([]);
});

test('only a matched source-backed landmark uses custom colors and a wall sign from zoom 18',async({page})=>{
 test.setTimeout(120000);
 const {features}=JSON.parse(readFileSync(new URL('../../data/building-footprint-candidates.geojson',import.meta.url)));
 const parts=features.filter(feature=>['N10','N17'].includes(feature.properties.building_code)).map(feature=>({
  id:Number(feature.id.split('-').at(-1))*10+2,geometry:feature.geometry,properties:{render_height:18}
 }));
 const example={id:'N10',facade:'#f2dec2',roof:'#829394',accent:'#824e38',sign_text:'ป้ายทดสอบ',
  floors:6,estimated_height_m:21.6,height_source:'photo_estimate',
  source:['https://example.org/photo.jpg','https://example.org/floors'],checked_on:'2026-12-14',confidence:'high',method:'stated_in_source'};
 const errors=await fixture(page,{buildingFeatures:parts,appearances:[example,{...example,id:'N17',source:null}]});
 const csp=[],consoleErrors=collectConsoleErrors(page);
 await page.exposeFunction('recordCSP',directive=>csp.push(directive));
 await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',event=>window.recordCSP(event.violatedDirective)));
 await page.goto('/?time=day');
 await expect.poll(()=>page.evaluate(async()=>(await window.__map?.getSource('campus-wall-signs')?.getData())?.features.length),{timeout:20000}).toBe(1);
 const result=await page.evaluate(async()=>{
  const map=window.__map,sign=(await map.getSource('campus-wall-signs').getData()).features[0];
  const parts=(await map.getSource('campus-building-parts').getData()).features;
  const custom=parts.filter(part=>part.properties.appearanceId).map(part=>part.properties);
  const rows=(await map.getSource('campus-facade-bands').getData()).features.filter(feature=>feature.properties.band==='glass');
  const roof=map.getPaintProperty('campus-roofs','fill-extrusion-color');
  const altitude=map.getLayoutProperty('campus-wall-signs','symbol-height-offset');
  map.jumpTo({center:sign.geometry.coordinates,zoom:17.9,pitch:45});
  return {id:sign.id,text:sign.properties.sign_text,custom,rows:rows.length,texture:map.hasImage(rows[0].properties.image),roof,altitude};
 });
 expect(result).toMatchObject({id:'N10',text:example.sign_text,rows:6,texture:true,
  custom:[{appearanceId:'N10',landmarkRoof:example.roof,render_height:21.6,facadeFloors:6}]});
 expect(result.roof[1]).toEqual(['has','landmarkRoof']);
 expect(result.altitude[0]).toBe('+');
 const signCount=()=>page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['campus-wall-signs']}).length);
 expect(await signCount()).toBe(0);
 await page.evaluate(()=>window.__map.jumpTo({zoom:18.2}));
 await expect.poll(signCount,{timeout:15000}).toBe(1);
 await page.locator('#toggle3d').click();
 await expect.poll(signCount).toBe(0);
 await waitForMapToSettle(page);
 await page.goto('/?building=N10');
 for(const [index,href] of example.source.entries()){
  await expect(page.getByRole('link',{name:`แหล่งอ้างอิง ${index+1}`,exact:true})).toHaveAttribute('href',href);
 }
 // The accent shape replaces the ordinary walls and roof of the selected building.
 await expect.poll(()=>page.evaluate(async()=>{
  const map=window.__map,parts=(await map?.getSource('campus-building-parts')?.getData())?.features;
  if(!parts||!map.getLayer('campus-selected-3d')||!map.getLayer('campus-roofs'))return null;
  const drawn=layer=>map.queryRenderedFeatures({layers:[layer]});
  return {loaded:parts.some(part=>part.properties.appearanceId==='N10'),accent:drawn('campus-selected-3d').length>0,
   roofs:drawn('campus-roofs').filter(part=>part.properties.appearanceId==='N10').length};
 }),{timeout:20000}).toEqual({loaded:true,accent:true,roofs:0});
 await waitForMapToSettle(page);
 await page.goto('/?building=N17');
 await expect(page.getByRole('link',{name:'แหล่งอ้างอิง 1',exact:true})).toHaveCount(0);
 expect(errors).toEqual([]);expect(consoleErrors).toEqual([]);expect(csp).toEqual([]);
});
