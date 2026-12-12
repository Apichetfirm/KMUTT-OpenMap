import {extrusionHeight,extrusionBase,extrusionColor,zoomHeight,candidateRendering} from './heights.mjs';
import {locationTier} from './location-tier.mjs';
export const HOME=[100.4937,13.6520];
export const OVERVIEW={zoom:16.85,pitch:54,bearing:-24};
export const STYLES={light:'https://tiles.openfreemap.org/styles/liberty',dark:'https://tiles.openfreemap.org/styles/dark'};
const collection=features=>({type:'FeatureCollection',features});
export function buildingPoints(rows) {
  return collection(rows.filter(b=>locationTier(b)!=='none').map(b=>({type:'Feature',id:b.id,
    properties:{id:b.id,label:b.name_th,confidence:b.mapping.confidence},geometry:{type:'Point',coordinates:b.coordinates}})));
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
    if(l.type==='background'&&!dark)map.setPaintProperty(l.id,'background-color','#f4f1ea');
    if(l.type==='fill') {
      const color=source==='water'?(dark?'#294856':'#a8c5c6'):
        ['park','landcover'].includes(source)?(dark?'#273e36':'#dce3cd'):
        source==='landuse'?(dark?'#283631':'#e9e6da'):source==='building'?(dark?'#4b5654':'#d5cebf'):null;
      if(color)map.setPaintProperty(l.id,'fill-color',color);
    }
    if(l.type==='line'&&source==='waterway')map.setPaintProperty(l.id,'line-color',dark?'#355866':'#a8c5c6');
    if(l.type==='symbol'&&(source==='poi'||/shield/.test(l.id)))map.setLayoutProperty(l.id,'visibility','none');
    if(l.type==='symbol'&&source==='place')map.setPaintProperty(l.id,'text-opacity',0.65);
  }
}
export function installMapLayers(map,state) {
  const style=map.getStyle();if(!style)return;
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
  layer(map,{id:'campus-labels',type:'symbol',source:'campus-buildings',minzoom:15,
    layout:{'text-field':['step',['zoom'],['get','id'],17.9,['concat',['get','id'],' · ',['get','label']]],
      'text-size':13,'text-font':['Noto Sans Regular'],'text-max-width':15,'text-padding':10,'text-optional':false,'symbol-sort-key':['match',['get','id'],['N9','N10','N11','N16','N17','N20'],0,1]},
    paint:{'text-color':state.dark?'#fff1d9':'#423b2d','text-halo-color':state.dark?'#152630':'#fffdf6','text-halo-width':2.2}});
  source(map,'campus-footprints',state.footprints);
  source(map,'campus-selected-shape',collection([]));
  layer(map,{id:'campus-selected-ground',type:'fill',source:'campus-selected-shape',layout:{visibility:'none'},
    paint:{'fill-color':state.dark?'#e89b69':'#e49a6a','fill-opacity':0.8}},before);
  layer(map,{id:'campus-selected-3d',type:'fill-extrusion',source:'campus-selected-shape',layout:{visibility:'none'},
    paint:{'fill-extrusion-color':state.dark?'#e89b69':'#d77743','fill-extrusion-height':zoomHeight(extrusionHeight(state.heightMode)),
      'fill-extrusion-base':zoomHeight(extrusionBase(state.heightMode)),'fill-extrusion-vertical-gradient':true}},before);
  source(map,'campus-uncertainty',collection([]));
  layer(map,{id:'campus-uncertainty',type:'line',source:'campus-uncertainty',
    paint:{'line-color':state.dark?'#ffb37d':'#b94712','line-width':2,'line-dasharray':[2,2]}});
  source(map,'campus-places',collection(state.visiblePlaces.map(f=>({...f,properties:{...f.properties,place_id:String(f.id)}}))),{cluster:true,clusterRadius:45,clusterMaxZoom:16});
  layer(map,{id:'campus-poi-clusters',type:'circle',source:'campus-places',filter:['has','point_count'],paint:{'circle-color':'#bb6c37','circle-radius':19,'circle-stroke-width':2,'circle-stroke-color':'#fff'}});
  layer(map,{id:'campus-poi-count',type:'symbol',source:'campus-places',filter:['has','point_count'],layout:{'text-field':['to-string',['get','point_count_abbreviated']],'text-font':['Noto Sans Regular'],'text-size':12}});
  layer(map,{id:'campus-poi',type:'circle',source:'campus-places',filter:['!', ['has','point_count']],minzoom:14,
    paint:{'circle-color':'#bb6c37','circle-radius':8,'circle-stroke-color':'#ffffff','circle-stroke-width':2}});
  source(map,'campus-drafts',collection(state.drafts.map(p=>({type:'Feature',properties:{id:p.building_code},geometry:{type:'Point',coordinates:p.coordinates}}))));
  layer(map,{id:'campus-drafts',type:'circle',source:'campus-drafts',paint:{'circle-radius':10,'circle-color':'#d49643','circle-opacity':0.75,'circle-stroke-width':2,'circle-stroke-color':'#fff0b0'}});
  // Route visualization source stays empty until a sufficiently reviewed graph/entrance workflow is available.
  source(map,'campus-route',state.route||collection([]));
  source(map,'campus-candidate-preview',state.candidatePreview||collection([]));
  layer(map,{id:'campus-candidate-3d',type:'fill-extrusion',source:'campus-candidate-preview',paint:{'fill-extrusion-color':'#7da9d0','fill-extrusion-opacity':0.42,'fill-extrusion-height':['get','preview_height'],'fill-extrusion-base':0}});
  map.setLayoutProperty('campus-candidate-3d','visibility',state.is3d&&!!state.candidatePreview?.features.length?'visible':'none');
  map.setLight({anchor:'viewport',color:state.dark?'#dce8ff':'#fff1d7',intensity:state.dark?0.38:0.58,position:[1.35,215,38]});
  layer(map,{id:'campus-candidate-preview',type:'line',source:'campus-candidate-preview',paint:{'line-color':'#547eac','line-width':4,'line-dasharray':[2,2]}});
  layer(map,{id:'campus-route',type:'line',source:'campus-route',paint:{'line-color':'#168da5','line-width':5}});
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
  const radius=35/111320,longitudeRadius=radius/Math.cos(lat*Math.PI/180);
  const ring=Array.from({length:64},(_,i)=>{
    const angle=i*Math.PI/32;
    return [lng+longitudeRadius*Math.cos(angle),lat+radius*Math.sin(angle)];
  });
  ring.push(ring[0]);
  return {type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ring]}};
}

export function updateSelection(map,selected,state) {
  if(!map?.getLayer('campus-labels'))return;
  const building=state.mapping?null:selected;
  map.setFilter('campus-labels',['!=',['get','id'],building?.id||'']);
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
