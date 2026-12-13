import {extrusionHeight,extrusionBase,extrusionColor,zoomHeight,candidateRendering} from './heights.mjs';
import {locationTier} from './location-tier.mjs';
import {PIN_CENTER_Y,RING_DASH,RING_OPACITY,RING_WIDTH,serviceGroup} from './map-symbols.mjs';
export const HOME=[100.4937,13.6520];
export const OVERVIEW={zoom:16.85,pitch:54,bearing:-24};
export const STYLES={light:'https://tiles.openfreemap.org/styles/liberty',dark:'https://tiles.openfreemap.org/styles/dark'};
const collection=features=>({type:'FeatureCollection',features});
export function buildingPoints(rows) {
  return collection(rows.filter(b=>locationTier(b)!=='none').map(b=>({type:'Feature',id:b.id,
    properties:{id:b.id,building_code:b.id,label:b.name_th,tier:locationTier(b),confidence:b.mapping.confidence},geometry:{type:'Point',coordinates:b.coordinates}})));
}
function placePoint(feature) {
  return {...feature,properties:{place_id:String(feature.id),service_group:serviceGroup(feature.properties.category)}};
}
const serviceLayers=['campus-poi-clusters','campus-poi'];
const buildingLabelLayers=['campus-labels','campus-selected'];
const noOverlap={'icon-allow-overlap':false,'text-allow-overlap':false};
const alwaysVisible={'icon-allow-overlap':true,'text-allow-overlap':true};
const pinText={
  'text-field':'{building_code}',
  'text-size':11,'text-font':['Noto Sans Bold'],'text-max-width':15,'text-line-height':1.5,
  'text-offset':[0,PIN_CENTER_Y/11],'text-padding':3,'icon-padding':2,
  'icon-text-fit':'both','icon-text-fit-padding':[1.75,8,1.75,8]
};
const serviceIcon=prefix=>['concat',prefix,['get','service_group']];
export function setServicesVisibility(map,visible) {
  for(const id of serviceLayers){
    if(map?.getLayer(id))map.setLayoutProperty(id,'visibility',visible?'visible':'none');
  }
}
export function syncBuildingLabelText(map) {
  if(!map.getLayer('campus-labels'))return;
  const text=map.getZoom()<17.9?'{building_code}':'{building_code} · {label}';
  if(map.getLayoutProperty('campus-labels','text-field')===text)return;
  for(const id of buildingLabelLayers)map.setLayoutProperty(id,'text-field',text);
}
function source(map,id,data,options={}) {
  if(map.getSource(id))map.getSource(id).setData(data);else map.addSource(id,{type:'geojson',data,...options});
}
function layer(map,definition,before) {if(!map.getLayer(definition.id))map.addLayer(definition,before);}
export function applyHeights(map,mode) {
  if(!map?.getLayer('campus-3d'))return;
  map.setPaintProperty('campus-3d','fill-extrusion-height',zoomHeight(extrusionHeight(mode)));
  map.setPaintProperty('campus-3d','fill-extrusion-base',zoomHeight(extrusionBase(mode)));
  if(map.getLayer('campus-selected-3d')){
    map.setPaintProperty('campus-selected-3d','fill-extrusion-height',zoomHeight(extrusionHeight(mode)));
    map.setPaintProperty('campus-selected-3d','fill-extrusion-base',zoomHeight(extrusionBase(mode)));
  }
}
/** Reinstall once per style generation; reuse sources/layers within a generation. */
/** Style existing provider geography; no invented campus boundary or polygon associations. */
export function styleBasemap(map,dark=false) {
  for(const l of map.getStyle()?.layers||[]) {
    if(l.id.startsWith('campus-'))continue;
    const source=l['source-layer'];
    if(l.type==='background')map.setPaintProperty(l.id,'background-color',dark?'#172b35':'#f4f1ea');
    if(l.type==='fill') {
      const color=source==='water'?(dark?'#294856':'#a8c5c6'):
        ['park','landcover'].includes(source)?(dark?'#273e36':'#dce3cd'):
        source==='landuse'?(dark?'#283631':'#e9e6da'):source==='building'?(dark?'#4b5654':'#d5cebf'):null;
      if(color)map.setPaintProperty(l.id,'fill-color',color);
    }
    if(l.type==='line'&&source==='waterway')map.setPaintProperty(l.id,'line-color',dark?'#355866':'#a8c5c6');
    if(dark&&l.type==='line'&&source==='transportation'&&/^(road|highway)/.test(l.id)){
      map.setPaintProperty(l.id,'line-color',l.id.endsWith('_casing')?'#172b35':'#49616a');
    }
    if(!dark&&l.type==='line'&&source==='transportation'&&
      /^(road|bridge|tunnel)_(motorway(_link)?|trunk_primary|secondary_tertiary|link)(_casing)?$/.test(l.id)){
      map.setPaintProperty(l.id,'line-color',l.id.endsWith('_casing')?'#ded8cd':'#fffdf8');
    }
    if(l.type==='symbol'&&(source==='poi'||/shield/.test(l.id)))map.setLayoutProperty(l.id,'visibility','none');
    if(l.type==='symbol'&&source==='place')map.setPaintProperty(l.id,'text-opacity',0.65);
    if(dark&&l.type==='symbol'&&source==='transportation_name'){
      map.setPaintProperty(l.id,'text-color','#bdc8c8');
      map.setPaintProperty(l.id,'text-halo-color','#172b35');
    }
  }
}
export function installMapLayers(map,state) {
  const style=map.getStyle();if(!style)return;
  const palette=state.symbols.palette;
  if(!map.getLayer('campus-3d'))styleBasemap(map,state.dark);
  const before=style.layers?.find(l=>l.type==='symbol'&&l.layout?.['text-field'])?.id;
  let tileSource=Object.entries(style.sources||{}).find(([,s])=>s.type==='vector'&&s.url?.includes('tiles.openfreemap.org/planet'))?.[0];
  if(!tileSource) {tileSource='campus-tiles';if(!map.getSource(tileSource))map.addSource(tileSource,{type:'vector',url:'https://tiles.openfreemap.org/planet'});}
  for(const l of style.layers||[])if(l.type==='fill-extrusion'&&!l.id.startsWith('campus-'))map.setLayoutProperty(l.id,'visibility','none');
  layer(map,{id:'campus-building-hit',type:'fill',source:tileSource,'source-layer':'building',minzoom:14.8,paint:{'fill-opacity':0}},before);
  // Ground-contact wash from the very same provider polygons, not a physical sun shadow.
  layer(map,{id:'campus-grounding',type:'fill',source:tileSource,'source-layer':'building',minzoom:14.8,
    paint:{'fill-color':state.dark?'#071b21':'#6f6759','fill-opacity':0.15,'fill-translate':[3,4],'fill-translate-anchor':'viewport'}},before);
  map.setLayoutProperty('campus-grounding','visibility',state.is3d&&!state.candidatePreview?.features.length?'visible':'none');
  layer(map,{id:'campus-3d',type:'fill-extrusion',source:tileSource,'source-layer':'building',minzoom:14.8,
    paint:{'fill-extrusion-color':extrusionColor(state.dark),'fill-extrusion-height':zoomHeight(extrusionHeight(state.heightMode)),
      'fill-extrusion-base':zoomHeight(extrusionBase(state.heightMode)),'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':true}},before);
  map.setLayoutProperty('campus-3d','visibility',state.is3d&&!state.candidatePreview?.features.length?'visible':'none');applyHeights(map,state.heightMode);
  source(map,'campus-buildings',buildingPoints(state.official));
  source(map,'campus-footprints',state.footprints);
  source(map,'campus-selected-shape',collection([]));
  layer(map,{id:'campus-selected-ground',type:'fill',source:'campus-selected-shape',layout:{visibility:'none'},
    paint:{'fill-color':state.dark?'#e89b69':'#e49a6a','fill-opacity':0.8}},before);
  layer(map,{id:'campus-selected-3d',type:'fill-extrusion',source:'campus-selected-shape',layout:{visibility:'none'},
    paint:{'fill-extrusion-color':state.dark?'#e89b69':'#d77743','fill-extrusion-height':zoomHeight(extrusionHeight(state.heightMode)),
      'fill-extrusion-base':zoomHeight(extrusionBase(state.heightMode)),'fill-extrusion-vertical-gradient':true}},before);
  source(map,'campus-uncertainty',collection([]));
  layer(map,{id:'campus-uncertainty-fill',type:'fill',source:'campus-uncertainty',
    paint:{'fill-color':palette.selected,'fill-opacity':['interpolate',['linear'],['zoom'],16,RING_OPACITY,18,0.025,20,0.01],'fill-antialias':false}});
  // Keep each dash legible where the ring crosses roads or bright 3D rooftops.
  const casingWidth=RING_WIDTH+1;
  layer(map,{id:'campus-uncertainty-casing',type:'line',source:'campus-uncertainty',
    paint:{'line-color':palette.surface,'line-width':casingWidth,'line-dasharray':RING_DASH.map(d=>d*RING_WIDTH/casingWidth)}});
  layer(map,{id:'campus-uncertainty',type:'line',source:'campus-uncertainty',
    paint:{'line-color':palette.uncertaintyLine,'line-width':RING_WIDTH,'line-dasharray':RING_DASH}});
  source(map,'campus-drafts',collection(state.drafts.map(p=>({type:'Feature',properties:{id:p.building_code},geometry:{type:'Point',coordinates:p.coordinates}}))));
  layer(map,{id:'campus-drafts',type:'circle',source:'campus-drafts',paint:{'circle-radius':10,'circle-color':'#547eac','circle-opacity':0.75,'circle-stroke-width':2,'circle-stroke-color':palette.surface}});
  // Route visualization source stays empty until a sufficiently reviewed graph/entrance workflow is available.
  source(map,'campus-route',state.route||collection([]));
  source(map,'campus-candidate-preview',state.candidatePreview||collection([]));
  layer(map,{id:'campus-candidate-3d',type:'fill-extrusion',source:'campus-candidate-preview',paint:{'fill-extrusion-color':'#7da9d0','fill-extrusion-opacity':0.42,'fill-extrusion-height':['get','preview_height'],'fill-extrusion-base':0}});
  map.setLayoutProperty('campus-candidate-3d','visibility',state.is3d&&!!state.candidatePreview?.features.length?'visible':'none');
  map.setLight({anchor:'viewport',color:state.dark?'#dce8ff':'#fff1d7',intensity:state.dark?0.38:0.58,position:[1.35,215,38]});
  layer(map,{id:'campus-candidate-preview',type:'line',source:'campus-candidate-preview',paint:{'line-color':'#547eac','line-width':4,'line-dasharray':[2,2]}});
  layer(map,{id:'campus-route',type:'line',source:'campus-route',paint:{'line-color':'#168da5','line-width':5}});
  source(map,'campus-places',collection(state.visiblePlaces.map(placePoint)),{cluster:true,clusterRadius:45,clusterMaxZoom:16});
  layer(map,{id:'campus-poi-clusters',type:'symbol',source:'campus-places',filter:['has','point_count'],
    layout:{...noOverlap,'icon-image':'poi-cluster','text-field':['to-string',['get','point_count_abbreviated']],
      'text-font':['Noto Sans Bold'],'text-size':12},paint:{'text-color':palette.poiInk}});
  layer(map,{id:'campus-poi',type:'symbol',source:'campus-places',minzoom:14,
    layout:{...noOverlap,'icon-image':serviceIcon('poi-')}});
  setServicesVisibility(map,state.servicesVisible);
  source(map,'campus-selected-place',collection([]));
  layer(map,{id:'campus-poi-selected',type:'symbol',source:'campus-selected-place',
    layout:{...alwaysVisible,'icon-image':serviceIcon('poi-selected-')}});
  layer(map,{id:'campus-labels',type:'symbol',source:'campus-buildings',minzoom:15,
    layout:{...pinText,...noOverlap,'icon-image':['match',['get','tier'],'approx','pin-approx','pin-osm'],
      'symbol-sort-key':['match',['get','building_code'],['N9','N10','N11','N16','N17','N20'],0,1]},paint:{'text-color':palette.ink}});
  layer(map,{id:'campus-selected',type:'symbol',source:'campus-buildings',filter:['==',['get','building_code'],''],
    layout:{...pinText,...alwaysVisible,'icon-image':'pin-selected'},paint:{'text-color':palette.selectedInk}});
}
/** Use documented geometry only. A single named candidate can indicate a provisional shape. */
export function selectionShape(building,footprints,candidates) {
  if(locationTier(building)==='none')return null;
  const accepted=footprints.features.find(feature=>feature.properties.building_code===building.id);
  if(accepted)return accepted;
  const matches=candidates?.features.filter(feature=>feature.properties.building_code===building.id&&
    feature.properties.association_scope==='named-building')||[];
  return matches.length===1?matches[0]:null;
}

function uncertaintyRing([lng,lat]) {
  const radians=Math.PI/180,latitude=lat*radians,radius=35/6371008.8;
  const sinLat=Math.sin(latitude),cosLat=Math.cos(latitude),sinRadius=Math.sin(radius),cosRadius=Math.cos(radius);
  const ring=Array.from({length:64},(_,i)=>{
    const bearing=i*Math.PI/32;
    const y=Math.asin(sinLat*cosRadius+cosLat*sinRadius*Math.cos(bearing));
    const x=Math.atan2(Math.sin(bearing)*sinRadius*cosLat,cosRadius-sinLat*Math.sin(y));
    return [lng+x/radians,y/radians];
  });
  ring.push(ring[0]);
  return {type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ring]}};
}

export function updateSelection(map,selected,state) {
  if(!map?.getLayer('campus-labels'))return;
  const building=state.mapping?null:selected;
  const place=state.mapping?null:state.selectedPlace;
  const hasBuilding=['get','building_code'];
  map.setFilter('campus-labels',['!=',hasBuilding,building?.id||'']);
  map.setFilter('campus-selected',['==',hasBuilding,building?.id||'']);
  map.setFilter('campus-poi',['all',['!', ['has','point_count']],['!=',['get','place_id'],String(place?.id??'')]]);
  map.getSource('campus-selected-place').setData(collection(place?[placePoint(place)]:[]));
  const ring=locationTier(building)==='approx'?[uncertaintyRing(building.coordinates)]:[];
  map.getSource('campus-uncertainty').setData(collection(ring));
  const shape=selectionShape(building,state.footprints,state.candidates);
  map.getSource('campus-selected-shape').setData(collection(shape?[{
    ...shape,properties:{
      // Lift the accent surface slightly above the provider's default massing to keep its roof visible.
      render_height:Math.max(5,building.building_height_m??candidateRendering(shape,building).render_height_m)+0.3
    }
  }]:[]));
  for(const [layer,enabled] of [['campus-selected-3d',state.is3d],['campus-selected-ground',!state.is3d]]){
    map.setLayoutProperty(layer,'visibility',shape&&enabled?'visible':'none');
  }
}
export function cameraOptions(coordinates,{is3d=true,reducedMotion=false,mobile=false}={}) {
  return {center:coordinates,zoom:17.8,pitch:is3d?58:0,bearing:-24,duration:reducedMotion?0:1000,
    padding:mobile?{top:20,right:20,bottom:260,left:20}:{top:60,right:380,bottom:50,left:340}};
}
