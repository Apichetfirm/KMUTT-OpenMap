import {setupBuildingSheet,setupPoiSheet} from './sheets.mjs';
import {searchBuildings,validCoordinates} from './search.mjs';
import {validateCandidateFootprints,validateCatalog,validateFootprints,safeURL,coverage} from './data.mjs';
import {candidateRendering,HEIGHT_PRESETS} from './heights.mjs';
import {readDraftState,saveDrafts,putDraft,proposalFor,exportPackage,DRAFT_STORAGE_KEY,RECOVERY_STORAGE_KEY} from './mapping.mjs';
import {placeURL,sharedPlace,buildingURL,sharedBuilding} from './sharing.mjs';
import {PLACE_CATEGORIES,validatePlaces,filterPlaces,openingStatus} from './places.mjs';
import {HOME,OVERVIEW,STYLES,installMapLayers,applyHeights,updateSelection,selectionShape,cameraOptions,setServicesVisibility,syncBuildingLabelText} from './map.mjs';
import {watchFramePace} from './frame-pace.mjs';
import {TIME_STORAGE_KEY,landscapeFeatures,reducedMapDetails,timePreference,timeURL} from './campus-scene.mjs';
import {sourcedBuildingAppearances} from './building-appearance.mjs';
import {PIN_CENTER_Y,SERVICE_GROUPS,addSymbolImages,createMapSymbols,symbolSample} from './map-symbols.mjs';

import {setupCommunity} from './community-ui.mjs';
import {reviewIssueURL} from './contributions.mjs';
import {validateGraph,navigationAvailability,routeToBuilding} from './navigation.mjs';

import {BuildingDetail,appearanceSourceRow,detailRow} from './building-detail.mjs';
import {LOCATION_TIERS,locationTier,locationReference,tierBadge} from './location-tier.mjs';
import {validateMedia,streetViewURL} from './building-evidence.mjs';
import {desktopMapPadding} from './desktop-layout.mjs';
const $=id=>document.getElementById(id);
const emptyCollection=()=>({type:'FeatureCollection',features:[]});
const servicesFromURL=()=>new URL(location.href).searchParams.get('services')==='1';
const state={official:[],drafts:[],results:[],selected:null,filter:'all',map:null,maplibre:null,mapReady:false,
  selectedMarker:null,previewMarker:null,locationMarker:null,is3d:true,dark:false,theme:'auto',time:'day',preferredTime:null,landscape:null,appearances:[],heightMode:'guarded',servicesVisible:servicesFromURL(),symbols:null,
  selectedPlace:null,candidates:emptyCollection(),candidatePreview:emptyCollection(),graph:{nodes:[],edges:[]},route:emptyCollection(),mapping:null,pending:null,footprints:emptyCollection(),places:[],visiblePlaces:[],storage:null,draftRevision:null,returnFocus:null};
const codes=()=>state.official.map(b=>b.id);
const mobileLayout=matchMedia('(width < 670px)');
const tabletLayout=matchMedia('(670px <= width < 960px)');
const preferredDark=matchMedia('(prefers-color-scheme:dark)');
const mobile=()=>mobileLayout.matches;
const dataSaver=matchMedia('(prefers-reduced-data: reduce)');
const mapPixelRatio=()=>Math.min(state.slowRendering?1:mobile()?1.5:Infinity,window.devicePixelRatio);
const currentBasemap=()=>state.time==='night'?STYLES.dark:STYLES.light;
const currentTime=()=>state.preferredTime??(state.dark?'night':'day');
const useReducedMapDetails=()=>reducedMapDetails(navigator.hardwareConcurrency,navigator.connection?.saveData,dataSaver.matches);
const app=$('app'),sheet=$('detail'),sheetContent=$('sheet-content'),card=$('building-card'),browse=$('mobile-browse');
const tools=document.querySelector('.map-tools');
const directoryResults=document.querySelector('.directory-results');
const mobileSearch=document.querySelector('.mobile-search');
const serviceChip=$('mobile-services'),allChip=document.querySelector('[data-filter=all]');
const placements=[
  [$('open-about'),mobileSearch,mobileLayout],
  [document.querySelector('.search-wrap'),mobileSearch,mobileLayout],
  [$('symbols-hint'),mobileSearch,mobileLayout],
  [$('directory-body'),browse,mobileLayout],
  [$('service-directory'),$('services-dialog'),mobileLayout,false],
  ...[sheet,$('poi-detail'),$('map-editor-banner')].map(node=>[node,$('tablet-card-slot'),tabletLayout])
].map(([node,destination,query,matches=true])=>{
  const anchor=document.createComment('');
  node.before(anchor);
  return {node,anchor,destination,query,matches};
});
const buildingSheet=setupBuildingSheet({sheet,handle:$('sheet-handle'),headings:[$('browse-heading'),card.querySelector('.card-title')],app,onChange:()=>{
  if(['peek','card'].includes(sheet.dataset.snap))sheetContent.scrollTop=0;
  syncPanels();focusSelection();
}});
const poiSheet=setupPoiSheet($('poi-detail'),()=>{syncPanels();focusSelection();});
let browseScroll=0,attribution=null,attributionObserver=null;
const reducedMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
let toastTimer,searchAnnouncement,mapPromise,mapAttempt=0;
const announcer=$('announcer');
function announce(message) {
  clearTimeout(searchAnnouncement);
  announcer.textContent=message;
}
function announceResults() {
  clearTimeout(searchAnnouncement);
  searchAnnouncement=setTimeout(()=>announce(`พบ ${state.results.length} อาคาร`),400);
}
let mediaIndex=null;const visualDetail=new BuildingDetail($('building-visual'));
function element(tag,cls,text) {
  const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;
}
function toast(message) {
  announce(message);
  $('toast').textContent=message;$('toast').classList.remove('hidden');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),6000);
}
function download(text,name) {
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=element('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function syncPanels() {
  const poiOpen=!!state.selectedPlace,buildingOpen=!!state.selected&&!state.mapping;
  const full=mobile()&&!state.mapping&&(poiOpen?$('poi-detail').dataset.snap==='full':sheet.dataset.snap==='full');
  sheet.dataset.mode=buildingOpen?'card':'browse';
  sheet.classList.toggle('card-active',buildingOpen);
  card.classList.toggle('hidden',!buildingOpen);
  browse.classList.toggle('hidden',buildingOpen);
  app.classList.toggle('poi-active',poiOpen);
  app.classList.toggle('sheet-full',full);
  $('map').inert=full;
  tools.inert=full;
  const tabletCard=tabletLayout.matches&&(buildingOpen||poiOpen||!!state.mapping);
  app.classList.toggle('tablet-card',tabletCard);
  directoryResults.inert=tabletCard||(mobile()&&!buildingOpen&&sheet.dataset.snap==='peek');
  $('card-more').inert=mobile()&&buildingOpen&&sheet.dataset.snap==='card';
  syncPadding();
}
function relocateControls() {
  if(mobile()&&$('services-dialog').open)$('services-dialog').close();
  // Unnest the tablet card or mobile directory before moving either into the other.
  for(const {node,anchor,query,matches} of placements){
    if(query.matches!==matches&&anchor.nextSibling!==node)anchor.after(node);
  }
  for(const {node,destination,query,matches} of placements){
    if(query.matches===matches&&node.parentNode!==destination)destination.append(node);
  }
  const serviceDetails=$('campus-services');
  serviceDetails.hidden=!mobile();
  if(mobile()&&serviceDetails.parentNode!==directoryResults)directoryResults.prepend(serviceDetails);
  else if(!mobile()&&serviceDetails.parentNode===directoryResults)$('services-dialog').before(serviceDetails);
  if(mobile()&&allChip.nextElementSibling!==serviceChip)allChip.after(serviceChip);
  else if(!mobile()&&serviceChip.nextElementSibling)serviceChip.parentNode.append(serviceChip);
  state.map?.setPixelRatio(mapPixelRatio());
  installAttribution();
  syncPanels();
}
function updateTheme() {
  const dark=state.theme==='dark'||(state.theme==='auto'&&preferredDark.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  document.querySelector('meta[name="theme-color"]').content=dark?'#172b35':'#f4f1ea';
  for(const button of $('theme-toggle').querySelectorAll('button'))button.setAttribute('aria-pressed',String(state.theme===button.dataset.themeChoice));
  const themeChanged=dark!==state.dark;
  state.dark=dark;
  updateTime(themeChanged);
}
function updateTime(themeChanged=false) {
  const time=currentTime(),changed=time!==state.time;
  state.time=time;
  $('map').dataset.time=time;
  for(const button of $('time-toggle').querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(time===button.dataset.timeChoice));
  }
  if(!state.symbols||(!changed&&!themeChanged))return;
  state.symbols=createMapSymbols(time);renderLegend();
  if(!state.map)return;
  state.mapReady=false;setMapControls(false);state.map.setStyle(currentBasemap(),{diff:false});
}
function installAttribution() {
  if(!state.map)return;
  attributionObserver?.disconnect();
  if(attribution)state.map.removeControl(attribution);
  attribution=new state.maplibre.AttributionControl({compact:true});
  state.map.addControl(attribution,mobile()?'bottom-left':'bottom-right');
  const details=$('map').querySelector('.maplibregl-ctrl-attrib');
  details.querySelector('summary').setAttribute('aria-label','ที่มาแผนที่');
  const collapse=()=>{
    if(!details.classList.contains('maplibregl-compact'))return;
    details.classList.remove('maplibregl-compact-show');
    details.open=false;
    attributionObserver.disconnect();
  };
  // The provider credit can arrive after MapLibre has created the control.
  attributionObserver=new MutationObserver(collapse);
  attributionObserver.observe(details,{attributeFilter:['class']});
  collapse();
}
function syncMap() {
  if(!state.mapReady)return;
  installMapLayers(state.map,state);syncBuildingLabelText(state.map);updateSelection(state.map,state.selected,state);
}
function focusSelection() {
  if(state.selectedPlace)focusBuilding({coordinates:state.selectedPlace.geometry.coordinates});
  else if(state.selected&&locationTier(state.selected)!=='none')focusBuilding(state.selected);
}
function openDirectory(snap='half') {
  const restore=!!state.selected||!!state.selectedPlace;
  if(state.mapping)cancelMapping();
  state.selected=null;state.selectedPlace=null;state.route=emptyCollection();
  $('poi-detail').classList.add('hidden');
  syncPanels();
  buildingSheet.set(snap);
  if(restore&&mobile())sheetContent.scrollTop=browseScroll;
  renderSelectedMarker();syncMap();renderList();
}
function renderList() {
  state.results=searchBuildings(state.official,$('search').value,state.filter).filter(b=>state.filter!=='mapped'||locationTier(b)!=='none');
  if(!$('search').value.trim()&&state.filter==='all'){
    const featured=['N9','N10','N11','N16','N17','N20'];
    state.results.sort((a,b)=>(featured.includes(a.id)?featured.indexOf(a.id):featured.length)-(featured.includes(b.id)?featured.indexOf(b.id):featured.length));
  }
  $('results-label').textContent=state.results.length+' อาคาร';
  $('empty').classList.toggle('hidden',!!state.results.length);
  const fragment=document.createDocumentFragment();
  for(const b of state.results) {
    const button=element('button','place'+(state.selected?.id===b.id?' active':''));button.type='button';button.dataset.code=b.id;
    if(state.selected?.id===b.id)button.setAttribute('aria-current','true');
    const text=element('span','place-text'),english=element('small','',b.name_en);
    english.lang='en';text.append(element('strong','',b.name_th),english);
    button.append(element('span','place-code',b.id),text,tierBadge(locationTier(b),{iconOnly:true}));
    button.addEventListener('click',()=>select(b,{from:button}));fragment.append(button);
  }
  $('places').replaceChildren(fragment);
}
function renderDraftStatus() {
  $('draft-count').textContent=String(state.drafts.length);$('export-drafts').disabled=!state.drafts.length;
  try {$('export-recovery').classList.toggle('hidden',!state.storage?.getItem(RECOVERY_STORAGE_KEY));}catch{}
}
async function persistDrafts(next) {
  // Serialize snapshot comparison and write across tabs; never fall back to an unsafe write.
  if(!navigator.locks)throw Error('การบันทึกอย่างปลอดภัยต้องใช้เบราว์เซอร์ที่รองรับ Web Locks บน HTTPS หรือ localhost');
  const revision=state.draftRevision;
  await navigator.locks.request(DRAFT_STORAGE_KEY,()=>{
    saveDrafts(state.storage,next,codes(),revision);
    state.drafts=next;state.draftRevision=JSON.stringify(next);
  });
}
function showSource(container,label,url) {
  const link=element('a','',label),href=safeURL(url);
  if(href){link.href=href;link.target='_blank';link.rel='noopener noreferrer';container.append(link);}
}
function renderDetail() {
  const b=state.selected;if(!b)return;
  const tier=locationTier(b),mapped=tier!=='none',reference=locationReference(b);
  const draft=state.drafts.find(d=>d.building_code===b.id);
  const hasPhoto=visualDetail.render(b,mediaIndex?.buildings.find(m=>m.building_code===b.id));
  $('detail-code').textContent=b.id;$('detail-name').textContent=b.name_th;$('detail-en').textContent=b.name_en;
  $('detail-name').setAttribute('aria-label',`${b.id} ${b.name_th}, ${tier==='none'?'ไม่มีตำแหน่ง':`ตำแหน่ง${LOCATION_TIERS[tier].label}`}`);
  $('detail-tier').replaceChildren(tierBadge(tier,{large:true}));
  $('explainer-heading').textContent=LOCATION_TIERS[tier].label;
  $('explainer-text').textContent=reference.explanation;
  $('directions').classList.toggle('hidden',!mapped);
  $('map-propose').classList.toggle('hidden',mapped);
  $('map-propose').disabled=$('propose-correction').disabled=!state.mapReady;
  $('share-building').classList.toggle('icon-only',!mapped);
  $('copy-building-id').textContent='?building='+b.id;
  $('street-view-row').classList.toggle('hidden',!mapped);
  $('street-view').href=mapped?streetViewURL(b.coordinates):'';
  const shape=selectionShape(b,state.footprints,state.candidates);
  $('detail-location').replaceChildren(
    detailRow('ความแม่นยำ',LOCATION_TIERS[tier].label),
    detailRow('ที่มา',reference.source,mapped?b.location_source:null),
    detailRow('ทางเข้า',b.entrances.length?b.entrances.length+' ทางเข้าในข้อมูล':'ยังไม่มีข้อมูล')
  );
  if(shape?.properties.review_status==='candidate-needs-independent-review'){
    $('detail-location').append(detailRow('รูปทรงบนแผนที่','รูปทรงอ้างอิงจาก OSM · รอตรวจสอบ',shape.properties.evidence.source));
  }
  const missing=[],facts=[];
  for(const [label,value,source] of [
    ['จำนวนชั้น',b.floor_count===null?null:b.floor_count+' ชั้น',b.floor_count_source],
    ['ความสูง',b.building_height_m===null?null:b.building_height_m+' เมตร',b.height_evidence?.source],
    ['หน่วยงานในอาคาร',[...new Set([b.faculty,b.department].filter(Boolean))].join(' · '),b.department_evidence?.source],
    ...b.entrances.map((entrance,index)=>['ทางเข้า '+(index+1),entrance.label||entrance.coordinates.join(', '),entrance.evidence.source]),
    ['ชื่อย่อ',b.aliases.join(' · ')],
    ['คำอธิบาย',b.description,b.description_evidence?.source]
  ])if(value)facts.push(detailRow(label,value,source));
  const appearance=state.appearances.find(entry=>entry.id===b.id);
  if(appearance)facts.push(appearanceSourceRow(appearance.source));
  for(const [label,present] of [
    ['จำนวนชั้น',b.floor_count!==null],['ความสูง',b.building_height_m!==null],
    ['หน่วยงานในอาคาร',b.faculty||b.department],['ทางเข้า',b.entrances.length],['รูปภาพ',hasPhoto]
  ])if(!present)missing.push(element('li','',label));
  $('detail-facts').replaceChildren(...facts);
  $('detail-facts').classList.toggle('hidden',!facts.length);
  $('facts-section').classList.toggle('hidden',!facts.length&&!hasPhoto);
  $('detail-missing').replaceChildren(...missing);
  $('missing-section').classList.toggle('hidden',!missing.length);
  $('detail-footer-source').textContent=mapped?'มจธ. (ชื่ออาคาร) · '+reference.source:'มจธ. (ชื่ออาคาร)';
  $('detail-conflict').classList.toggle('hidden',!b.name_conflict);
  renderNavigation();
  $('detail-provenance').replaceChildren();
  showSource($('detail-provenance'),'ชื่ออาคาร: มจธ.',b.name_source);
  if(b.mapping.evidence)$('detail-provenance').append(element('span','',`ตรวจแหล่งพิกัด ${b.mapping.evidence.checked_on} · ${b.mapping.confidence}`));
  if(b.mapping.unresolved_reason)$('detail-provenance').append(element('span','',b.mapping.unresolved_reason));
  $('detail-provenance').append(element('span','',`ตรวจชื่อ ${b.name_checked_on} · สำรวจตำแหน่ง: ${b.mapping.last_verified_on||'ยังไม่ยืนยัน'}`));
  $('draft-info').textContent=draft?`◇ ข้อเสนอในเครื่อง: ${draft.coordinates[1]}, ${draft.coordinates[0]} · ยังไม่ยืนยัน`:'ยังไม่มีข้อเสนอในเครื่องสำหรับอาคารนี้';
  $('map-delete').classList.toggle('hidden',!draft);$('view-proposal').classList.toggle('hidden',!draft);
}
function select(b,{from=null,updateURL=true}={}) {
  if(!b)return;
  if(!state.selected&&!state.selectedPlace)browseScroll=sheetContent.scrollTop;
  if(state.mapping)cancelMapping();
  if($('about-dialog').open)$('about-dialog').close();
  for(const disclosure of card.querySelectorAll('details[open]'))disclosure.open=false;
  $('share-url').classList.add('hidden');
  state.selectedPlace=null;$('poi-detail').classList.add('hidden');state.route=emptyCollection();
  clearTimeout(searchAnnouncement);
  state.selected=b;state.returnFocus=from?.dataset.code?{code:from.dataset.code}:from;
  renderList();renderDetail();syncPanels();buildingSheet.set('card');
  renderSelectedMarker();syncMap();
  if(updateURL)history.pushState({},'',buildingURL(location.href,b.id));
  $('detail-name').focus({preventScroll:true});
  sheetContent.scrollTop=0;
  if(locationTier(b)==='none')toast('อาคารนี้ยังไม่มีหมุดบนแผนที่');
}
function closeDetail({restoreFocus=true}={}) {
  if(!state.selected&&!state.selectedPlace)return;
  const opener=state.returnFocus;
  openDirectory();
  const url=new URL(location.href);url.searchParams.delete('building');url.searchParams.delete('poi');history.pushState({},'',url);
  if(restoreFocus){
    if(opener?.place&&!mobile())$('open-services').click();
    const button=opener?.code?document.querySelector(`#places [data-code="${opener.code}"]`):
      opener?.place?[...$('poi-results').children].find(row=>row.dataset.poi===opener.place):opener;
    const target=button?.getClientRects().length?button:mobile()?$('sheet-handle'):$('search');
    target.focus({preventScroll:true});
    if(target===button)target.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  state.returnFocus=null;
}
function mapPadding() {
  const overlay=state.mapping?$('map-editor-banner'):state.selectedPlace?$('poi-detail'):null;
  if(!mobile()){
    return desktopMapPadding({tablet:tabletLayout.matches,cardOpen:sheet.classList.contains('card-active'),panelWidth:overlay?.offsetWidth});
  }
  const {width,height,bottom}=$('map').getBoundingClientRect();
  if(overlay)return {left:20,right:76,top:68,bottom:Math.min(bottom-overlay.getBoundingClientRect().top+12,Math.max(0,height-140))};
  const shortCard=width>height&&height<=540&&sheet.dataset.snap==='card';
  return {left:shortCard?94:18,right:18,top:shortCard?0:68,bottom:buildingSheet.height()};
}
function syncPadding() {
  if(!state.map)return;
  const padding=mapPadding(),current=state.map.getPadding();
  if(Object.keys(padding).some(edge=>padding[edge]!==current[edge]))state.map.setPadding(padding);
}
function focusBuilding(b) {
  if(!state.mapReady||!validCoordinates(b?.coordinates))return;
  const options=cameraOptions(b.coordinates,{is3d:state.is3d,reducedMotion:reducedMotion(),mobile:mobile()});
  if(state.mapping){options.zoom=16.8;options.pitch=state.is3d?40:0;}
  options.padding=mapPadding();
  if(reducedMotion())state.map.jumpTo(options);
  else state.map.flyTo(options);
}
function renderSelectedMarker() {
  state.selectedMarker?.remove();state.selectedMarker=null;
  const b=state.selected,place=state.selectedPlace;
  const tier=locationTier(b);
  if(!state.mapReady||state.mapping||(!place&&tier==='none'))return;
  const coordinates=b?.coordinates||place.geometry.coordinates;
  const el=element('button','selected-pin');el.type='button';
  el.append(element('span','sr-only',b?`${b.id} · ตำแหน่ง${LOCATION_TIERS[tier].label} · แสดงรายละเอียด`:`${place.properties.name} · แสดงรายละเอียด`));
  el.addEventListener('click',event=>{event.stopPropagation();place?showPlace(place,{updateURL:false}):select(b,{updateURL:false});});
  state.selectedMarker=new state.maplibre.Marker({element:el,offset:[0,place?0:PIN_CENTER_Y]}).setLngLat(coordinates).addTo(state.map);
}
function syncServices() {
  $('mobile-services').setAttribute('aria-pressed',String(state.servicesVisible));
  $('open-services').hidden=!state.servicesVisible;
  if(state.mapReady)setServicesVisibility(state.map,state.servicesVisible);
}
function refreshPlaces() {
  const focused=document.activeElement?.closest('#poi-results .poi-result')?.dataset.poi;
  state.visiblePlaces=filterPlaces(state.places,{category:$('poi-category').value,query:$('poi-search').value,likelyOpen:$('poi-open').checked});
  $('poi-count').textContent=`${state.visiblePlaces.length} จาก ${state.places.length} บริการ · ข้อมูล OSM ยังไม่สำรวจยืนยัน`;
  $('poi-results').replaceChildren();
  for(const feature of state.visiblePlaces) {
    const p=feature.properties,status=openingStatus(p.opening_hours),button=element('button','poi-result');button.type='button';button.dataset.poi=feature.id;
    button.append(element('strong','',p.name),element('small','',`${PLACE_CATEGORIES[p.category]} · ${p.confidence==='verified'?'ยืนยันแล้ว':'โดยประมาณ'} · ${status.label}${status.stale?' · เวลาทำการเก่าเกิน 90 วัน':''}`));
    button.addEventListener('click',()=>showPlace(feature,{fromDirectory:true}));$('poi-results').append(button);
    if(focused===String(feature.id))button.focus({preventScroll:true});
  }
  $('poi-empty').classList.toggle('hidden',!!state.visiblePlaces.length);syncMap();
}
function showPlace(feature,{updateURL=true,fromDirectory=false,from=null}={}) {
  if(!feature?.properties)return;
  if($('services-dialog').open)$('services-dialog').close();
  if(!state.selected&&!state.selectedPlace)browseScroll=sheetContent.scrollTop;
  if(state.mapping)cancelMapping();state.selected=null;state.selectedPlace=feature;state.route=emptyCollection();
  state.returnFocus=fromDirectory?{place:String(feature.id)}:from;
  $('poi-detail').classList.remove('hidden');
  const p=feature.properties,hours=openingStatus(p.opening_hours);
  $('poi-name').textContent=p.name;$('poi-category-label').textContent=PLACE_CATEGORIES[p.category]+' · โดยประมาณ';
  $('poi-description').textContent=p.description||'จุดบริการจากข้อมูล OSM';
  $('poi-hours').textContent=hours.label+(hours.stale?' · ตารางเก่าเกิน 90 วัน โปรดตรวจสอบอีกครั้ง':'')+' · วันหยุดอาจต่างจากตาราง';
  const days=['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
  $('poi-schedule').textContent=p.opening_hours?days.map((day,i)=>day+' '+(p.opening_hours.weekly[i]===undefined?'ไม่ทราบ':p.opening_hours.weekly[i].length?p.opening_hours.weekly[i].map(pair=>pair.join('–')).join(', '):'ปิด')).join('\n'):'ยังไม่มีตารางเวลาที่ตีความได้';
  $('poi-provenance').replaceChildren();showSource($('poi-provenance'),'ข้อมูลสถานที่: OpenStreetMap',p.evidence.source);
  $('poi-provenance').append(element('span','',`ดึงแหล่งข้อมูล ${p.evidence.checked_on} · แหล่งข้อมูลลงวันที่ ${p.evidence.source_date||p.evidence.source_timestamp?.slice(0,10)||'ไม่ระบุ'} · ยังไม่สำรวจยืนยัน`));
  $('poi-share-url').classList.add('hidden');$('poi-focus').disabled=!state.mapReady;
  poiSheet.set('half');renderList();renderSelectedMarker();syncMap();
  if(updateURL)history.pushState({},'',placeURL(location.href,feature.id));$('poi-name').focus({preventScroll:true});
}
function renderNavigation() {
  const availability=navigationAvailability(state.graph,state.selected);
  $('navigation-status').textContent=availability.status==='available'?'มีข้อมูลเส้นทางที่ผ่านการตรวจสอบแล้ว · ตรวจเงื่อนไขในเส้นทาง':'ยังไม่มีทางเข้าและเครือข่ายที่สำรวจยืนยัน ใช้ Google Maps ตามพิกัดอ้างอิงได้';
  $('route-origin').replaceChildren();
  for(const node of availability.origins){const option=element('option','',node.label||node.id);option.value=node.id;$('route-origin').append(option);}
  if(!availability.origins.length)$('route-origin').append(element('option','','ยังไม่มีข้อมูลที่ยืนยัน'));
  $('route-origin').disabled=availability.status!=='available';$('route-plan').disabled=availability.status!=='available';
  $('route-accessible').disabled=availability.status!=='available';$('route-result').textContent='';
}
function externalDirections(coordinates) {
  if(!validCoordinates(coordinates))return;const [lng,lat]=coordinates,url=new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api','1');url.searchParams.set('destination',`${lat},${lng}`);url.searchParams.set('travelmode','walking');window.open(url.href,'_blank','noopener,noreferrer');
}
async function copyLink(url,input) {
  try {await navigator.clipboard.writeText(url);toast('คัดลอกลิงก์แล้ว');}
  catch {input.value=url;input.classList.remove('hidden');input.select();toast('คัดลอกลิงก์จากช่องข้อความได้');}
}
function renderQuality(report) {
  const labels={total_buildings:'อาคารทั้งหมด',buildings_with_coordinates:'พิกัดอ้างอิง',buildings_without_coordinates:'ยังไม่มีพิกัด',candidate_footprints:'รูปทรงรอตรวจ',accepted_footprints:'รูปทรงรับรอง',field_verified_footprints:'รูปทรงสำรวจยืนยัน',documented_floor_counts:'จำนวนชั้นมีเอกสาร',measured_heights:'ความสูงวัดจริง',estimated_render_heights:'ความสูงประมาณ (รูปทรงรับรอง)',candidate_render_estimates:'ภาพร่างความสูงประมาณ',candidate_visual_fallbacks:'ภาพร่างค่าจำลองทั่วไป',verified_entrances:'ทางเข้าสำรวจยืนยัน',candidate_pedestrian_paths:'เส้นทางรอสำรวจ',verified_pedestrian_paths:'เส้นทางยืนยัน',total_pois:'บริการ OSM',verified_pois:'บริการสำรวจยืนยัน',pois_with_recorded_hours:'บริการมีตารางเวลา'};
  $('quality-metrics').replaceChildren();for(const [key,label] of Object.entries(labels)){const row=element('div','quality-metric');row.append(element('span','',label),element('strong','',String(report[key])));$('quality-metrics').append(row);}
  $('unresolved-buildings').replaceChildren(element('p','','อาคารที่ยังมีข้อสงสัยด้านตำแหน่ง / ชื่อ'));
  for(const item of report.unresolved_buildings){const b=state.official.find(b=>b.id===item.id);if(!b)continue;const button=element('button','',item.id+' · '+b.name_th);button.type='button';button.title=item.reason;button.addEventListener('click',()=>select(b));$('unresolved-buildings').append(button);}
  $('unresolved-count').textContent=$('unresolved-buildings').querySelectorAll('button').length+' อาคาร';
}
function cancelMapping() {
  $('app').classList.remove('mapping-active');state.mapping=null;renderSelectedMarker();state.pending=null;state.candidatePreview=emptyCollection();syncMap();state.previewMarker?.remove();state.previewMarker=null;
  $('map-editor-banner').classList.add('hidden');$('map').style.cursor='';$('confirm-mapping').disabled=true;
  syncPanels();
}
function previewPoint(coordinates,feature) {
  if(!state.mapping)return;
  try {
    const b=state.official.find(b=>b.id===state.mapping);
    state.pending=proposalFor(b,coordinates,feature,new Date(),$('proposal-evidence').value);
    if(feature?.properties?.review_status==='candidate-needs-independent-review'){state.pending.candidate_footprint_id=feature.id;state.pending.source_url=feature.properties.evidence.source;const rendering=candidateRendering(feature,b);state.candidatePreview={type:'FeatureCollection',features:[{...feature,properties:{...feature.properties,preview_height:rendering.render_height_m}}]};$('candidate-source').append(element('span','',`ภาพร่าง: ${rendering.render_height_m.toFixed(1)} ม. · ${rendering.kind} · ${rendering.levels?rendering.levels+' ชั้น × 3.2 ม. (สมมติฐาน)':'ค่าจำลอง 4 ม.'} · ไม่ใช่ความสูงวัดจริง`));}
    else {state.candidatePreview=emptyCollection();$('candidate-footprint').value='';$('candidate-source').replaceChildren();}
    syncMap();
    $('proposal-lng').value=state.pending.coordinates[0];$('proposal-lat').value=state.pending.coordinates[1];
    $('proposal-preview').textContent=`ดูตัวอย่าง ${b.id}: ${state.pending.coordinates[1]}, ${state.pending.coordinates[0]} · ยังไม่ได้บันทึก`;
    announce($('proposal-preview').textContent);
    state.previewMarker?.remove();
    const el=element('div','preview-pin','◇ '+b.id+' ข้อเสนอ');
    state.previewMarker=new state.maplibre.Marker({element:el}).setLngLat(state.pending.coordinates).addTo(state.map);
    $('confirm-mapping').disabled=false;
  }catch(error){state.pending=null;$('confirm-mapping').disabled=true;toast(error.message);}
}
function onMapClick(event) {
  if(state.mapping) {
    const features=state.map.getLayer('campus-building-hit')?state.map.queryRenderedFeatures(event.point,{layers:['campus-building-hit']}):[];
    previewPoint([event.lngLat.lng,event.lngLat.lat],features[0]);return;
  }
  const map=state.map,{x,y}=event.point;
  const layers=['campus-selected','campus-labels','campus-poi-selected','campus-poi','campus-poi-clusters'].filter(id=>map.getLayer(id));
  const buildings=layers.filter(id=>id==='campus-selected'||id==='campus-labels');
  const hit=map.queryRenderedFeatures(event.point,{layers})[0]||map.queryRenderedFeatures(
    [[x-12,y-12],[x+12,y+12]],{layers:buildings}
  ).map(feature=>{
    const anchor=map.project(feature.geometry.coordinates);
    return {feature,distance:Math.hypot(anchor.x-x,anchor.y+PIN_CENTER_Y-y)};
  }).sort((a,b)=>a.distance-b.distance)[0]?.feature;
  if(!hit)return;
  if(hit.layer.id==='campus-poi-clusters') {
    map.getSource('campus-places').getClusterExpansionZoom(hit.properties.cluster_id).then(zoom=>{
      if(state.map!==map)return;
      const camera={center:hit.geometry.coordinates,zoom};
      if(reducedMotion())map.jumpTo(camera);
      else map.easeTo({...camera,duration:300});
    }).catch(()=>toast('ไม่สามารถขยายกลุ่มสถานที่ได้'));return;
  }
  const from=map.getCanvas();
  if(buildings.includes(hit.layer.id))select(state.official.find(b=>b.id===hit.properties.building_code),{from});
  else {const place=state.places.find(f=>String(f.id)===String(hit.properties.place_id||hit.id));if(place)showPlace(place,{from});}
}
async function initMap() {
  if(mapPromise)return mapPromise;
  const attempt=mapAttempt++;
  const watchdog=setTimeout(()=>{if(attempt===mapAttempt-1&&!state.mapReady){$('map-status').textContent='แผนที่ใช้เวลาโหลดนาน · ยังค้นหารายชื่อได้';$('retry-map').classList.remove('hidden');}},15000);
  mapPromise=(async()=>{
    try {
      const landscape=fetchJSON('./data/campus-landscape.geojson')
        .then(landscapeFeatures).catch(()=>null);
      const runtime=await import(`../vendor/maplibre-gl/maplibre-gl.mjs${attempt?'?retry='+attempt:''}`);
      const campusLandscape=await landscape;
      if(attempt!==mapAttempt-1)return;
      state.landscape=campusLandscape;state.maplibre=runtime;
      const map=new state.maplibre.Map({container:'map',style:currentBasemap(),center:HOME,...OVERVIEW,zoom:mobile()?16.1:OVERVIEW.zoom,pitch:state.is3d?OVERVIEW.pitch:0,minZoom:11,maxZoom:20,
        pixelRatio:mapPixelRatio(),canvasContextAttributes:{antialias:!mobile()},attributionControl:false});state.map=map;
      map.getCanvas().setAttribute('aria-label','แผนที่ 3D วิทยาเขตบางมด');
      syncPadding();installAttribution();
      map.on('click',onMapClick);
      if(!state.slowRendering)watchFramePace(map,()=>{state.slowRendering=true;map.setPixelRatio(mapPixelRatio());});
      map.on('zoom',()=>{if(state.mapReady)syncBuildingLabelText(map);});
      map.on('style.load',()=>{
        if(state.map!==map)return;
        try {clearTimeout(watchdog);addSymbolImages(map,state.symbols);state.mapReady=true;syncMap();renderDetail();renderSelectedMarker();setMapControls(true);focusSelection();if(state.selectedPlace)$('poi-focus').disabled=false;
          $('map-status').textContent='แผนที่พร้อมใช้ · ตำแหน่งยังรอตรวจสอบ';$('retry-map').classList.add('hidden');
        }catch(error){state.mapReady=false;setMapControls(false);$('map-status').textContent='การแสดงแผนที่ยังไม่พร้อม';$('retry-map').classList.remove('hidden');toast('ค้นหารายชื่อยังใช้ได้ โปรดลองโหลดแผนที่ใหม่');}
      });
      map.on('error',()=>{$('map-status').textContent='บางส่วนของแผนที่โหลดไม่ได้ · รายชื่อยังค้นหาได้';$('retry-map').classList.remove('hidden');});
      map.once('load',()=>{performance.mark('openmap-map-loaded');});
    }catch {
      if(attempt!==mapAttempt-1)return;state.mapReady=false;setMapControls(false);$('map-status').textContent='โหลดแผนที่ไม่ได้ · ยังค้นหาและแชร์อาคารได้';$('retry-map').classList.remove('hidden');
    }
    finally {if(state.mapReady||!state.map)clearTimeout(watchdog);}
  })();return mapPromise;
}
function setMapControls(enabled) {
  for(const id of ['toggle3d','reset-view','overview-view','locate','height-mode','zoom-in','zoom-out'])$(id).disabled=!enabled;
  $('poi-focus').disabled=!enabled;renderDetail();
}
async function fetchJSON(path) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try {const response=await fetch(path,{cache:'no-cache',signal:controller.signal});if(!response.ok)throw Error(`HTTP ${response.status}`);return await response.json();}
  finally {clearTimeout(timer);}
}
async function loadData() {
  $('retry-data').classList.add('hidden');
  try {
    const data=await fetchJSON('./data/buildings.json'),errors=validateCatalog(data.buildings);
    if(errors.length)throw Error(errors.join('; '));state.official=data.buildings;
    try {state.storage=localStorage;}catch{state.storage=null;}
    const saved=readDraftState(state.storage,codes());state.drafts=saved.drafts;state.draftRevision=saved.raw;
    if(saved.warning||!state.storage){$('storage-warning').textContent='ข้อเสนอในเครื่องอ่านไม่ได้ ข้อมูลเดิมจะถูกเก็บไว้เมื่อบันทึกใหม่ หรือส่งออกสำเนากู้คืนได้';$('storage-warning').classList.remove('hidden');}
    $('count-total').textContent=String(state.official.length);$('peek-count').textContent=state.official.length+' อาคาร';renderLegend();renderList();renderDraftStatus();performance.mark('openmap-catalog-ready');
    const shared=sharedBuilding(location.href,state.official);
    if(shared.building)select(shared.building,{updateURL:false});else if(shared.requested)toast('ไม่พบรหัสอาคารในลิงก์: '+shared.requested);
    const report=coverage(state.official,state.footprints);$('coverage').textContent=`${report.total} อาคาร · ${report.coordinates} พิกัดโดยประมาณ · ${report.unmapped} ยังไม่ทราบตำแหน่ง`;
    $('about-mapped').textContent=[report.coordinates,report.total].join('/');
    $('about-surveyed').textContent=String(state.official.filter(b=>b.site_surveyed===true).length);
    // Optional collections must never block the core map, or each other.
    initMap();
    fetchJSON('./data/building-appearance.json').then(data=>{
      state.appearances=sourcedBuildingAppearances(data,codes());
      if(state.appearances.length){syncMap();renderDetail();}
    }).catch(()=>{});
    fetchJSON('./data/building-media.json').then(data=>{if(validateMedia(data,codes()).length)throw Error('Invalid image evidence');mediaIndex=data;renderDetail();}).catch(()=>{});
    fetchJSON('./data/building-footprints.geojson').then(data=>{
      if(validateFootprints(data,state.official).length)throw Error('Invalid footprints');
      state.footprints=data;syncMap();renderDetail();
    }).catch(()=>toast('ข้อมูลรูปทรงอาคารไม่พร้อม จึงยังไม่แสดงรูปทรงที่จับคู่กับรหัส'));
    fetchJSON('./data/places.geojson').then(data=>{
      if(validatePlaces(data,codes()).length)throw Error('Invalid places');
      state.places=data.features;$('about-services').textContent=String(state.places.length);refreshPlaces();const shared=sharedPlace(location.href,state.places);if(shared.place)showPlace(shared.place,{updateURL:false});else if(shared.requested)toast('ไม่พบบริการในลิงก์: '+shared.requested);
    }).catch(()=>{$('poi-empty').textContent='โหลดข้อมูลบริการไม่ได้ โปรดลองใหม่ภายหลัง';$('poi-empty').classList.remove('hidden');});
    fetchJSON('./data/building-footprint-candidates.geojson').then(data=>{if(validateCandidateFootprints(data,codes()).length)throw Error('Invalid candidates');state.candidates=data;syncMap();renderDetail();}).catch(()=>toast('รูปทรงรอตรวจโหลดไม่ได้ ยังเสนอพิกัดได้'));
    fetchJSON('./data/coverage-report.json').then(renderQuality).catch(()=>$('quality-metrics').textContent='รายงานไม่พร้อม ลองโหลดหน้าใหม่');
    fetchJSON('./data/pedestrian-graph.json').then(graph=>{if(validateGraph(graph,{footprints:state.footprints.features}).length)throw Error('Invalid graph');state.graph=graph;renderNavigation();}).catch(()=>{state.graph={nodes:[],edges:[]};renderNavigation();});
  }catch(error) {
    if(mobile())buildingSheet.set('half');
    $('map-status').textContent='โหลดข้อมูลอาคารไม่ได้';$('empty').textContent='โหลดรายชื่อไม่สำเร็จ โปรดตรวจการเชื่อมต่อแล้วลองใหม่';$('empty').classList.remove('hidden');$('retry-data').classList.remove('hidden');
  }
}
function renderLegend() {
  const counts={surveyed:0,osm:0,approx:0,none:0};
  for(const b of state.official)counts[locationTier(b)]++;
  const sample=(id,label)=>symbolSample(state.symbols,id,label);
  const rowFor=(id,label,description,count)=>{
    const row=element('div','legend-row'),text=element('p','',description);
    if(count!==undefined&&state.official.length)text.append(element('span','legend-count',` · ${count} อาคาร`));
    row.append(sample(id,label),text);
    return row;
  };
  const buildings=[
    rowFor('pin-osm','N10','ตำแหน่งจาก OpenStreetMap',counts.osm),
    rowFor('pin-approx','N9','ตำแหน่งโดยประมาณ อาจคลาดหลายสิบเมตร',counts.approx),
    rowFor('pin-selected','N9','อาคารที่กำลังดู'),
    rowFor('uncertainty-sample','','บริเวณที่อาคารน่าจะอยู่ (แสดงเมื่อเลือกอาคารที่ตำแหน่งโดยประมาณ)')
  ];
  if(counts.surveyed)buildings.splice(1,0,rowFor('pin-osm','N10','ตำแหน่งจากการสำรวจหน้างาน',counts.surveyed));
  $('legend-buildings').replaceChildren(...buildings);
  $('legend-unmapped').textContent=state.official.length?`อีก ${counts.none} อาคารยังไม่มีตำแหน่ง จึงไม่แสดงบนแผนที่ ดูได้ในรายการ`:'';
  $('legend-services').replaceChildren(...Object.entries(SERVICE_GROUPS).map(([group,label])=>rowFor(`poi-${group}`,'',label)),
    rowFor('poi-cluster','6','ตัวเลข = จำนวนร้านหรือบริการในบริเวณนั้น แตะเพื่อซูมเข้า'));
  $('hint-sample').replaceChildren(sample('pin-approx'));
}
const hintKey='openmap.hint.symbols';
function dismissSymbolsHint() {
  try {localStorage.setItem(hintKey,'1');}catch{}
  $('symbols-hint').hidden=true;
}
function setupEvents() {
  const hint=$('symbols-hint');
  try {hint.hidden=localStorage.getItem(hintKey)==='1';}catch{hint.hidden=false;}
  $('dismiss-symbols-hint').addEventListener('click',()=>{dismissSymbolsHint();$('map-legend').focus({preventScroll:true});});
  hint.addEventListener('focusout',event=>{
    if(hint.classList.contains('hint-seen')&&!hint.contains(event.relatedTarget))hint.hidden=true;
  });
  const dialogs=[
    [['open-about','open-about-sources'],'about-dialog'],
    [['open-services'],'services-dialog'],
    [['open-legend','map-legend','hint-legend'],'legend-dialog'],
    [['open-explainer'],'explainer-dialog']
  ];
  for(const [triggers,id] of dialogs){
    const dialog=$(id),close=dialog.querySelector('[data-dismiss]');
    let opener,backdropDown=false;
    for(const trigger of triggers)$(trigger).addEventListener('click',event=>{
      opener=event.currentTarget;
      opener.focus({preventScroll:true});
      if(id==='legend-dialog'){
        dismissSymbolsHint();
        if(trigger==='hint-legend')hint.hidden=false;
      }
      dialog.showModal();
      close.focus({preventScroll:true});
      dialog.scrollTop=0;
    });
    close.addEventListener('click',()=>dialog.close());
    const outside=event=>{
      const {left,right,top,bottom}=dialog.getBoundingClientRect();
      return event.target===dialog&&(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom);
    };
    dialog.addEventListener('pointerdown',event=>{backdropDown=outside(event);});
    dialog.addEventListener('click',event=>{if(backdropDown&&outside(event))dialog.close();backdropDown=false;});
    dialog.addEventListener('close',()=>{
      if(!document.querySelector('dialog[open]')&&opener&&!opener.closest('[inert],.hidden')&&opener.getClientRects().length){
        if([document.body,opener].includes(document.activeElement))opener.focus({preventScroll:true});
        if(opener.id==='hint-legend')hint.classList.add('hint-seen');
      }
    });
  }
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('focusin',()=>{
      if(announcer.parentElement!==dialog){announcer.textContent='';dialog.append(announcer);}
    });
    dialog.addEventListener('close',()=>{
      if(announcer.parentElement===dialog){announcer.textContent='';(document.querySelector('dialog[open]')||app).append(announcer);}
    });
    dialog.addEventListener('keydown',event=>{
      if(event.key!=='Tab')return;
      const focusable=[...dialog.querySelectorAll('button:not(:disabled), a[href], summary, input:not(:disabled), select:not(:disabled)')]
        .filter(control=>control.tabIndex>=0&&control.getClientRects().length&&getComputedStyle(control).visibility==='visible');
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey?document.activeElement!==first:document.activeElement!==last)return;
      event.preventDefault();
      (event.shiftKey?last:first).focus();
    });
  }
  $('directory-body').querySelector('.filters').addEventListener('focusin',event=>{
    if(!mobile())return;
    const track=event.currentTarget,chip=event.target.getBoundingClientRect(),bounds=track.getBoundingClientRect();
    if(chip.left<bounds.left)track.scrollLeft+=chip.left-bounds.left-8;
    if(chip.right>bounds.right)track.scrollLeft+=chip.right-bounds.right+8;
  });
  $('mobile-services').addEventListener('click',()=>{
    state.servicesVisible=!state.servicesVisible;
    const url=new URL(location.href);
    if(state.servicesVisible)url.searchParams.set('services','1');else url.searchParams.delete('services');
    history.replaceState(history.state,'',url);
    syncServices();
    announce(state.servicesVisible?'แสดงร้านและบริการบนแผนที่':'ซ่อนร้านและบริการ');
  });
  $('search').addEventListener('input',()=>{
    if(mobile()&&sheet.dataset.snap!=='half')buildingSheet.set('half');
    if(mobile())sheetContent.scrollTop=0;
    renderList();
    announceResults();
  });
  $('search').addEventListener('focus',()=>{
    if(!mobile()&&!tabletLayout.matches)return;
    if(state.selected||state.selectedPlace)closeDetail({restoreFocus:false});
    else if(mobile())buildingSheet.set('half');
  });
  for(const button of document.querySelectorAll('[data-filter]'))button.addEventListener('click',()=>{
    state.filter=button.dataset.filter;
    for(const b of document.querySelectorAll('[data-filter]')){b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));}renderList();announceResults();
  });
  $('close-poi').addEventListener('click',closeDetail);
  $('poi-focus').addEventListener('click',()=>focusBuilding({coordinates:state.selectedPlace?.geometry.coordinates}));
  $('poi-directions').addEventListener('click',()=>externalDirections(state.selectedPlace?.geometry.coordinates));
  $('poi-share').addEventListener('click',()=>{if(state.selectedPlace)copyLink(placeURL(location.href,state.selectedPlace.id),$('poi-share-url'));});
  $('route-plan').addEventListener('click',()=>{
    const route=routeToBuilding(state.graph,$('route-origin').value,state.selected,{accessible:$('route-accessible').checked,footprints:state.footprints.features});
    state.route=route.status==='ok'?{type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:route.geometry}]}:emptyCollection();syncMap();
    $('route-result').textContent=route.status==='ok'?`${Math.round(route.distance_m)} เมตร · ประมาณ ${Math.ceil(route.estimated_seconds/60)} นาที · ${route.confidence} · ${$('route-accessible').checked?'มีหลักฐานตรวจเงื่อนไขวีลแชร์':'ยังไม่ได้ประเมินวีลแชร์สำหรับเส้นทางนี้'}`:({'already-there':'จุดเริ่มต้นคือทางเข้าปลายทางแล้ว',unreachable:'ไม่พบเส้นทางที่ผ่านเงื่อนไขการเข้าถึงและหลักฐาน',unverified:'ข้อมูลเส้นทางหรือทางเข้ายังไม่ผ่านการยืนยัน','invalid-graph':'ข้อมูลเครือข่ายไม่ผ่านการตรวจสอบ จึงไม่แสดงเส้นทาง'})[route.status]||'ไม่มีเส้นทางที่ผ่านเงื่อนไขและหลักฐานเพียงพอ';
    announce($('route-result').textContent);
  });
  $('close-detail').addEventListener('click',closeDetail);
  $('share-building').addEventListener('click',async()=>{
    if(!state.selected)return;
    const url=buildingURL(location.href,state.selected.id);
    if(navigator.share){
      try {await navigator.share({title:state.selected.name_th,url});return;}
      catch(error){if(error.name==='AbortError')return;}
    }
    copyLink(url,$('share-url'));
  });
  $('copy-building').addEventListener('click',()=>{
    if(state.selected)copyLink(buildingURL(location.href,state.selected.id),$('share-url'));
  });
  $('directions').addEventListener('click',()=>{
    if(locationTier(state.selected)!=='none')externalDirections(state.selected.coordinates);
  });
  for(const id of ['map-propose','propose-correction'])$(id).addEventListener('click',()=>{
    if(!state.selected||!state.mapReady)return;
    const b=state.selected;$('app').classList.add('mapping-active');state.mapping=b.id;state.pending=null;$('mapping-code').textContent=b.id;
    const old=state.drafts.find(d=>d.building_code===b.id);$('proposal-evidence').value=old?.evidence||'';
    $('candidate-footprint').replaceChildren(element('option','','เลือกจุดบนแผนที่หรือกรอกพิกัด'));
    for(const f of state.candidates.features.filter(f=>f.properties.building_code===b.id)){const o=element('option','',f.properties.osm_name+' · รอตรวจสอบ');o.value=f.id;$('candidate-footprint').append(o);}
    $('candidate-source').replaceChildren();$('proposal-lng').value=old?.coordinates[0]??'';$('proposal-lat').value=old?.coordinates[1]??'';$('proposal-preview').textContent='แตะบนแผนที่ หรือกรอกพิกัด แล้วดูตัวอย่างก่อนยืนยัน';
    $('confirm-mapping').disabled=true;$('map-editor-banner').classList.remove('hidden');$('map').style.cursor='crosshair';
    syncPanels();renderSelectedMarker();syncMap();focusSelection();
    $('proposal-lat').focus({preventScroll:true});
  });
  $('candidate-footprint').addEventListener('change',()=>{
    const f=state.candidates.features.find(f=>f.id===$('candidate-footprint').value);$('candidate-source').replaceChildren();
    if(!f){state.candidatePreview=emptyCollection();state.pending=null;$('confirm-mapping').disabled=true;syncMap();return;}
    showSource($('candidate-source'),'แหล่งรูปทรง OSM · ยังไม่รับรอง',f.properties.evidence.source);
    $('proposal-evidence').value=`Candidate ${f.id}; ${f.properties.evidence.association_basis}`;previewPoint(f.properties.reference_point,f);focusBuilding({coordinates:f.properties.reference_point});
  });
  $('mapping-github').addEventListener('click',()=>{
    const draft=state.drafts.find(d=>d.building_code===state.selected?.id);if(!draft){toast('บันทึกข้อเสนอในเครื่องก่อนเตรียมส่ง');return;}
    window.open(reviewIssueURL({title:`[Mapping] ${draft.building_code} location proposal`,body:exportPackage([draft])}),'_blank','noopener,noreferrer');
  });
  $('preview-coordinates').addEventListener('click',()=>previewPoint([Number($('proposal-lng').value),Number($('proposal-lat').value)]));
  $('cancel-mapping').addEventListener('click',()=>{cancelMapping();if(state.selected){syncPanels();focusSelection();(locationTier(state.selected)==='none'?$('map-propose'):$('propose-correction')).focus({preventScroll:true});}});
  $('proposal-form').addEventListener('submit',async event=>{
    event.preventDefault();if(!state.pending)return;
    try {
      // Changing inputs after preview must require another preview.
      if(Number($('proposal-lng').value)!==state.pending.coordinates[0]||Number($('proposal-lat').value)!==state.pending.coordinates[1])throw Error('โปรดดูตัวอย่างพิกัดใหม่ก่อนยืนยัน');
      const proposal={...state.pending,evidence:$('proposal-evidence').value.trim().slice(0,2000)||state.pending.evidence};
      const next=putDraft(state.drafts,proposal,codes());await persistDrafts(next);
      cancelMapping();renderDraftStatus();syncMap();renderDetail();syncPanels();focusSelection();toast('บันทึกข้อเสนอในเครื่องแล้ว · ตำแหน่งเผยแพร่ยังรอตรวจสอบ');
    }catch(error){toast('บันทึกไม่สำเร็จ: '+error.message);}
  });
  for(const id of ['proposal-lng','proposal-lat'])$(id).addEventListener('input',()=>{$('confirm-mapping').disabled=true;});
  $('map-delete').addEventListener('click',async()=>{
    try {const next=state.drafts.filter(d=>d.building_code!==state.selected?.id);await persistDrafts(next);renderDraftStatus();renderDetail();syncMap();toast('ลบข้อเสนอในเครื่องแล้ว');}
    catch(error){toast('ลบไม่สำเร็จ: '+error.message);}
  });
  $('view-proposal').addEventListener('click',()=>{
    const p=state.drafts.find(d=>d.building_code===state.selected?.id);if(p)focusBuilding({coordinates:p.coordinates});
  });
  $('export-drafts').addEventListener('click',()=>download(exportPackage(state.drafts),'kmutt-openmap-unverified-proposals.json'));
  $('export-recovery').addEventListener('click',()=>{try {download(state.storage.getItem(RECOVERY_STORAGE_KEY)||'','kmutt-openmap-storage-recovery.json');}catch{toast('อ่านสำเนากู้คืนไม่ได้');}});
  for(const button of $('height-mode').querySelectorAll('button'))button.addEventListener('click',()=>{
    if(!HEIGHT_PRESETS[button.value])return;
    state.heightMode=button.value;
    for(const option of $('height-mode').querySelectorAll('button'))option.setAttribute('aria-pressed',String(option===button));
    applyHeights(state.map,state.heightMode);
  });
  $('zoom-in').addEventListener('click',()=>state.map?.zoomIn({duration:reducedMotion()?0:300}));
  $('zoom-out').addEventListener('click',()=>state.map?.zoomOut({duration:reducedMotion()?0:300}));
  $('toggle3d').addEventListener('click',()=>{
    state.is3d=!state.is3d;$('toggle3d').setAttribute('aria-pressed',String(state.is3d));$('toggle3d').textContent=state.is3d?'3D':'2D';
    state.map?.easeTo({pitch:state.is3d?OVERVIEW.pitch:0,duration:reducedMotion()?0:600});syncMap();
  });
  $('reset-view').addEventListener('click',()=>{
    state.map?.easeTo({bearing:0,duration:reducedMotion()?0:350});
  });
  $('overview-view').addEventListener('click',()=>{
    $('about-dialog').close();
    const camera={...cameraOptions(HOME,{is3d:state.is3d,reducedMotion:reducedMotion()}),...OVERVIEW,
      zoom:mobile()?16.1:OVERVIEW.zoom,pitch:state.is3d?OVERVIEW.pitch:0,padding:mapPadding()};
    if(reducedMotion())state.map?.jumpTo(camera);
    else state.map?.flyTo(camera);
  });
  for(const button of $('theme-toggle').querySelectorAll('button'))button.addEventListener('click',()=>{
    state.theme=button.dataset.themeChoice;
    try{localStorage.setItem('kmutt-openmap-theme',state.theme);}catch{}
    updateTheme();
  });
  for(const button of $('time-toggle').querySelectorAll('button'))button.addEventListener('click',()=>{
    state.preferredTime=button.dataset.timeChoice;
    try{localStorage.setItem(TIME_STORAGE_KEY,state.preferredTime);}catch{}
    history.replaceState(null,'',timeURL(location.href,state.preferredTime));
    updateTime();
  });
  const updateDetails=()=>{state.reducedMapDetails=useReducedMapDetails();syncMap();};
  dataSaver.addEventListener('change',updateDetails);
  navigator.connection?.addEventListener('change',updateDetails);
  preferredDark.addEventListener('change',updateTheme);
  $('locate').addEventListener('click',()=>{
    if(!state.mapReady||!state.maplibre)return;
    if(!navigator.geolocation){toast('เบราว์เซอร์ไม่รองรับ GPS');return;}
    navigator.geolocation.getCurrentPosition(position=>{
      const coordinates=[position.coords.longitude,position.coords.latitude];
      if(!validCoordinates(coordinates)){toast('ตำแหน่งอยู่นอกพื้นที่บางมด หรือ GPS คลาดเคลื่อน');return;}
      if(!state.mapReady)return;
      state.locationMarker?.remove();state.locationMarker=new state.maplibre.Marker({element:element('div','user-location')}).setLngLat(coordinates).addTo(state.map);
      focusBuilding({coordinates});toast('GPS โดยประมาณ · ไม่บันทึกหรือส่งตำแหน่งไปยังโครงการ');
    },error=>toast(error.code===1?'ไม่ได้รับอนุญาตให้เข้าถึง GPS':'ไม่สามารถระบุตำแหน่งได้'),{enableHighAccuracy:true,timeout:10000,maximumAge:20000});
  });
  $('retry-map').addEventListener('click',()=>{
    state.mapReady=false;setMapControls(false);
    attributionObserver?.disconnect();
    if(state.map)state.map.remove();state.map=null;attribution=null;state.mapReady=false;state.selectedMarker=null;state.previewMarker=null;state.locationMarker=null;cancelMapping();syncPanels();mapPromise=null;initMap();
  });
  $('retry-data').addEventListener('click',loadData);
  const updateServiceResults=()=>{refreshPlaces();announce($('poi-count').textContent);};
  $('poi-search').addEventListener('input',updateServiceResults);$('poi-category').addEventListener('change',updateServiceResults);$('poi-open').addEventListener('change',updateServiceResults);
  $('suggest-place').addEventListener('click',()=>{
    const url=new URL('https://github.com/Apichetfirm/KMUTT-OpenMap/issues/new');url.searchParams.set('template','place-data.yml');window.open(url,'_blank','noopener,noreferrer');
  });
  function resize() {
    buildingSheet.resize();state.map?.resize();
    syncPadding();
    if(state.mapping&&state.pending)focusBuilding({coordinates:state.pending.coordinates});
    else focusSelection();
  }
  const relayout=()=>{relocateControls();resize();};
  mobileLayout.addEventListener('change',relayout);
  tabletLayout.addEventListener('change',relayout);
  window.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);
  $('locate').classList.toggle('hidden',!navigator.geolocation);
  navigator.permissions?.query({name:'geolocation'}).then(permission=>{
    const update=()=>$('locate').classList.toggle('geo-denied',permission.state==='denied');
    update();permission.addEventListener('change',update);
  }).catch(()=>{});
  window.addEventListener('popstate',()=>{
    state.servicesVisible=servicesFromURL();syncServices();
    const poi=sharedPlace(location.href,state.places);if(poi.place){showPlace(poi.place,{updateURL:false});return;}
    const shared=sharedBuilding(location.href,state.official);
    if(shared.building)select(shared.building,{updateURL:false});
    else {openDirectory();if(shared.requested)toast('ไม่พบรหัสอาคารในลิงก์');}
  });
  window.addEventListener('offline',()=>{$('map-status').textContent='ออฟไลน์ · ค้นหารายชื่อที่โหลดแล้วได้';});
  window.addEventListener('online',()=>toast('เชื่อมต่อแล้ว · หากแผนที่ขาดหายให้กดโหลดใหม่'));
  document.addEventListener('focusin',event=>{
    const target=event.target;
    if(target.closest('.sheet-content,.directory-results,#poi-detail,.map-editor-banner')){
      target.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  });
  document.addEventListener('keydown',event=>{
    if(document.querySelector('dialog[open]'))return;
    if(event.isComposing||event.ctrlKey||event.metaKey||event.altKey)return;
    const active=document.activeElement,search=$('search');
    const typing=active?.matches('input,textarea,select')||active?.isContentEditable;
    if(event.key==='/'&&!typing){event.preventDefault();search.focus();}
    if(event.key==='Escape'&&(state.mapping||state.selected||state.selectedPlace)){
      event.preventDefault();
      if(state.mapping)$('cancel-mapping').click();else closeDetail();
    }
    const rows=$('places'),row=active?.closest('#places .place');
    if(event.key==='Enter'&&active===search&&state.results[0]){event.preventDefault();select(state.results[0],{from:search});}
    if(!['ArrowDown','ArrowUp'].includes(event.key)||(active!==search&&!row))return;
    event.preventDefault();
    const next=event.key==='ArrowDown'?(row?row.nextElementSibling:rows.firstElementChild):
      (row?row.previousElementSibling||search:rows.lastElementChild);
    next?.focus();
  });
}
for(const [value,label] of Object.entries(PLACE_CATEGORIES)){const o=element('option','',label);o.value=value;$('poi-category').append(o);}
setupCommunity({announce,toast,download,getContext:()=>({type:state.selectedPlace?'opening-hours':'building-correction',target:state.selectedPlace?.id||state.selected?.id||'',title:state.selectedPlace?.properties.name||state.selected?.name_th||''})});
setInterval(()=>{if(!document.hidden&&state.places.length)refreshPlaces();},60000);
try{
  const savedTheme=localStorage.getItem('kmutt-openmap-theme');
  if(['auto','light','dark'].includes(savedTheme))state.theme=savedTheme;
}catch{}
let savedTime;
try{savedTime=localStorage.getItem(TIME_STORAGE_KEY);}catch{}
state.preferredTime=timePreference(location.href,savedTime);
state.reducedMapDetails=useReducedMapDetails();
updateTheme();
state.symbols=createMapSymbols(state.time);renderLegend();syncServices();relocateControls();setupEvents();setMapControls(false);loadData();
