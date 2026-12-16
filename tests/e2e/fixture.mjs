const origin='http://127.0.0.1:8080';
export async function fixture(page,{cdnFailure=false,dataFailure=false,realRuntime=false,buildingFeatures=null,appearances=null}={}) {
 if(buildingFeatures)await page.addInitScript(features=>{window.__buildingFeatures=features;},buildingFeatures);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin) {
   if(url.pathname.includes('/vendor/maplibre-gl/maplibre-gl.mjs')&&!realRuntime) {
    if(cdnFailure)return route.abort();
    return route.fulfill({contentType:'application/javascript',body:`export * from '${origin}/node_modules/maplibre-gl/dist/maplibre-gl.mjs';
      import {Map} from '${origin}/node_modules/maplibre-gl/dist/maplibre-gl.mjs';
      const on=Map.prototype.on;Map.prototype.on=function(...a){window.__map=this;return on.apply(this,a)};
      const query=Map.prototype.querySourceFeatures;
      Map.prototype.querySourceFeatures=function(source,options){
        if(window.__buildingFeatures&&options?.sourceLayer==='building')return window.__buildingFeatures;
        return query.call(this,source,options);
      };
      for(const method of ['flyTo','jumpTo']){
        const move=Map.prototype[method];Map.prototype[method]=function(options){
          if(options?.center){window.__camera=options;window.__cameraMethod=method;}
          return move.call(this,options);
        };
      }`});
   }
   if(dataFailure&&url.pathname.endsWith('/data/buildings.json'))return route.fulfill({status:503,body:'unavailable'});
   if(appearances&&url.pathname.endsWith('/data/building-appearance.json'))return route.fulfill({json:appearances});
   return route.continue();
  }
  if(url.hostname==='tiles.openfreemap.org') {
   if(url.pathname.includes('/styles/'))return route.fulfill({json:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':url.pathname.endsWith('dark')?'#172b35':'#e4eae5'}}]}});
   if(url.pathname==='/planet')return route.fulfill({json:{tilejson:'3.0.0',attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',tiles:['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'],minzoom:0,maxzoom:14,vector_layers:[{id:'building',fields:{render_height:'Number',render_min_height:'Number'}}]}});
   return route.fulfill({status:204,body:''});
  }
  return route.abort();
 });
 return errors;
}

export async function openAbout(page) {
 if(await page.locator('#open-about').isVisible()&&!await page.locator('#about-dialog').evaluate(dialog=>dialog.open))await page.locator('#open-about').click();
}

export async function openGIS(page) {
 await openAbout(page);
 if(await page.locator('.data-gis').getAttribute('open')===null)await page.locator('.data-gis > summary').click();
}

export async function closeAbout(page) {
 if(await page.locator('#about-dialog').evaluate(dialog=>dialog.open))await page.locator('#about-dialog [data-dismiss]').click();
}

export async function changeTheme(page) {
 const theme=await page.locator('html').getAttribute('data-theme')==='dark'?'light':'dark';
 await openAbout(page);
 await page.locator('[data-theme-choice='+theme+']').click();
 await closeAbout(page);
 await page.locator('#toggle3d:enabled').waitFor();
}

export async function openServices(page) {
 const handle=page.locator('#sheet-handle');
 if(await handle.isVisible()){
  if(await page.locator('#detail').getAttribute('data-snap')==='peek')await handle.click();
  await page.locator('.campus-services summary').click();
 }else{
  if(await page.locator('#open-services').isHidden())await page.locator('#mobile-services').click();
  await page.locator('#open-services').click();
 }
}

export async function expandCard(page) {
 const handle=page.locator('#sheet-handle');
 if(await handle.isVisible()&&await page.locator('#detail').getAttribute('data-snap')==='card')await handle.click();
}
