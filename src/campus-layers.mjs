import {zoomHeight,extrusionHeight,extrusionBase} from './heights.mjs';
import {SCENES,addFacadeImages,appearanceColor,facadePattern,matchLandmarks,roofColor,selectedFacadePart,splitCampusBuildings,wallSignPoint} from './campus-scene.mjs';

export const selectionAccent=time=>time==='night'?'#e89b69':'#d77743';
const context='campus-context-3d';
const roofs='campus-roofs';
const plain='campus-untextured-3d';
const walls='campus-3d';
const shadow='campus-grounding';
const trunks='campus-tree-trunks';
const canopies='campus-tree-canopies';
const signs='campus-wall-signs';
const localSource='campus-building-parts';
const empty={type:'FeatureCollection',features:[]};
const inCampus=['==',['get','campus'],true];
const campusParts=new WeakMap();

export function updateSceneHeights(map,mode) {
 const height=zoomHeight(extrusionHeight(mode)),base=zoomHeight(extrusionBase(mode));
 for(const id of [context,walls,plain]){
   map.setPaintProperty(id,'fill-extrusion-height',height);
   map.setPaintProperty(id,'fill-extrusion-base',base);
 }
 const cap=zoomHeight(['+',extrusionHeight(mode),0.12]);
 map.setPaintProperty(roofs,'fill-extrusion-height',cap);
 map.setPaintProperty(roofs,'fill-extrusion-base',cap);
 map.setLayoutProperty(signs,'symbol-height-offset',['+', ['*',0.68,extrusionHeight(mode)], ['*',0.32,extrusionBase(mode)]]);
}

export function selectSceneBuilding(map,shape) {
 const parts=campusParts.get(map);
 if(!parts)return;
 parts.shape=shape;
 if(!parts.data)return;
 const selected=selectedFacadePart(parts.data.features,shape);
 const key=selected?.id??'';
 if(parts.selected===key)return;
 parts.selected=key;
 const omitted=['!=',['id'],key];
 map.setFilter(walls,['all',inCampus,omitted]);
 map.setFilter(roofs,['all',inCampus,omitted]);
 map.setFilter(plain,['any',['!',inCampus],['!',omitted]]);
}

function signImage(map,{id,sign_text:text}) {
 const name='wall-sign-'+id;
 if(map.hasImage(name))return name;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const ratio=window.devicePixelRatio||1,font='600 12px "Noto Sans Thai", sans-serif';
 ctx.font=font;
 const width=Math.ceil(ctx.measureText(text).width)+14,height=24;
 canvas.width=Math.ceil(width*ratio);canvas.height=Math.ceil(height*ratio);
 ctx.scale(ratio,ratio);
 ctx.fillStyle='#263740';ctx.beginPath();ctx.roundRect(0,0,width,height,3);ctx.fill();
 ctx.font=font;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fffdf6';
 ctx.fillText(text,width/2,height/2);
 map.addImage(name,ctx.getImageData(0,0,canvas.width,canvas.height),{pixelRatio:ratio});
 return name;
}

function refreshLandmarks(map,parts,state,time) {
 if(!parts.data||!state.appearances?.length)return;
 const inputs=[parts.data,state.appearances,state.official,state.footprints,state.candidates];
 if(inputs.every((value,i)=>value===parts.landmarkInputs?.[i]))return;
 parts.landmarkInputs=inputs;
 const matches=matchLandmarks(parts.data.features,state.appearances,state.official,state.footprints,state.candidates);
 const labels=[];
 const features=parts.data.features.map(feature=>{
   const appearance=matches.get(feature.id);
   if(!appearance)return feature;
   const properties={...feature.properties};
   if(appearance.facade||appearance.accent){
     properties.landmarkPattern=addFacadeImages(map,time,{appearance,material:properties.material,variant:properties.facade});
   }
   if(appearance.roof)properties.landmarkRoof=appearanceColor(appearance.roof,time);
   const coordinates=appearance.sign_text&&wallSignPoint(feature.geometry);
   if(coordinates){
     labels.push({type:'Feature',id:appearance.id,geometry:{type:'Point',coordinates},
       properties:{render_height:properties.render_height,render_min_height:properties.render_min_height,
         image:signImage(map,appearance),sign_text:appearance.sign_text}});
   }
   return {...feature,properties};
 });
 map.getSource(localSource).setData({type:'FeatureCollection',features});
 map.getSource(signs).setData({type:'FeatureCollection',features:labels});
}

function loadBuildingParts(map,tileSource,state,time) {
 const boundary=state.landscape?.boundary;
 const parts={shape:null,data:null,selected:null};
 campusParts.set(map,parts);
 if(!boundary)return;
 const original=map.getSource(localSource);
 const known=new Map(),replacedIds=new Set();
 let viewport,revision=0,applied=0;
 const update=async()=>{
   if(map.getSource(localSource)!==original){map.off('idle',update);return;}
   if(map.getZoom()<15.6)return;
   // A deep link can load only part of campus. Retain earlier parts as new tiles come into view.
   const bounds=map.getBounds().toArray().flat().join(',');
   if(bounds===viewport)return;
   viewport=bounds;
   const {buildings,replaced}=splitCampusBuildings(map.querySourceFeatures(tileSource,{sourceLayer:'building'}),boundary);
   const next=buildings.features.filter(feature=>!known.has(feature.id));
   const newIds=replaced.filter(id=>!replacedIds.has(id));
   if(!next.length&&!newIds.length&&revision===applied)return;
   for(const feature of next)known.set(feature.id,feature);
   for(const id of newIds)replacedIds.add(id);
   const data={type:'FeatureCollection',features:[...known.values()]};
   const current=++revision;
   try{await original.setData(data);}catch{viewport=null;return;}
   if(map.getSource(localSource)!==original||current!==revision)return;
   applied=current;
   parts.data=data;
   map.setFilter(context,['!', ['in',['id'],['literal',[...replacedIds]]]]);
   selectSceneBuilding(map,parts.shape);
   refreshLandmarks(map,parts,state,time);
 };
 map.on('idle',update);
}

export function installCampusScene(map,state,tileSource,before) {
 const time=state.time??(state.dark?'night':'day'),scene=SCENES[time];
 if(!map.getLayer(walls)){
   if(state.landscape?.boundary)addFacadeImages(map,time);
   map.setSky({'sky-color':scene.sky,'horizon-color':scene.horizon,'fog-color':scene.fog,
     'sky-horizon-blend':0.55,'horizon-fog-blend':0.47,'fog-ground-blend':0.22});
   map.setLight({anchor:'map',color:scene.sun,intensity:scene.intensity,position:[1.35,scene.azimuth,scene.polar]});
   map.addSource('campus-landscape',{type:'geojson',data:state.landscape?.geojson??empty,maxzoom:16});
   map.addSource(localSource,{type:'geojson',data:empty,maxzoom:17,tolerance:0.1});
   map.addSource(signs,{type:'geojson',data:empty});
   const style=map.getStyle();
   const groundBefore=style.layers.find(l=>l.type==='line'&&l['source-layer']==='transportation')?.id??before;
   const ground=(id,kind,paint,anchor)=>map.addLayer({id,type:'fill',source:'campus-landscape',minzoom:14.8,filter:['==',['get','kind'],kind],paint},anchor);
   const campusBefore=style.layers.find(l=>['park','water','landcover','landuse'].includes(l['source-layer']))?.id??groundBefore;
   ground('campus-boundary-area','boundary',{'fill-color':scene.campus},campusBefore);
   // Some provider styles omit campus and pitch fills even though the source tiles carry them.
   map.addLayer({id:'campus-pitch',type:'fill',source:tileSource,'source-layer':'landuse',minzoom:14.8,
     filter:['==',['get','class'],'pitch'],paint:{'fill-color':scene.pitch}},groundBefore);
   map.addLayer({id:'campus-track',type:'line',source:tileSource,'source-layer':'landuse',minzoom:15.6,
     filter:['==',['get','class'],'track'],paint:{'line-color':scene.track,
       'line-width':['interpolate',['exponential',2],['zoom'],16,2.8,19,14]}},groundBefore);
   ground('campus-parking','parking',{'fill-color':scene.parking,'fill-outline-color':scene.campus},groundBefore);
   ground('campus-context-wash','outside',{'fill-color':scene.outside,'fill-opacity':0.35,'fill-antialias':false},before);
   const radians=scene.azimuth*Math.PI/180,offset=time==='dusk'?7:4;
   map.addLayer({id:shadow,type:'fill',source:tileSource,'source-layer':'building',minzoom:14.8,
     paint:{'fill-color':time==='night'?'#09161f':'#463d33','fill-opacity':0.14,
       'fill-translate':[-offset*Math.sin(radians),offset*Math.cos(radians)],'fill-translate-anchor':'map'}},before);
   const massing={'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':true};
   map.addLayer({id:context,type:'fill-extrusion',source:tileSource,'source-layer':'building',minzoom:14.8,
     paint:{...massing,'fill-extrusion-color':scene.roof}},before);
   map.addLayer({id:plain,type:'fill-extrusion',source:localSource,minzoom:14.8,filter:['!',inCampus],
     paint:{...massing,'fill-extrusion-color':['case',inCampus,selectionAccent(time),scene.roof]}},before);
   map.addLayer({id:walls,type:'fill-extrusion',source:localSource,minzoom:14.8,filter:inCampus,
     paint:{...massing,'fill-extrusion-pattern':facadePattern(time)}},before);
   map.addLayer({id:roofs,type:'fill-extrusion',source:localSource,minzoom:14.8,filter:inCampus,
     paint:{...massing,'fill-extrusion-color':roofColor(time),'fill-extrusion-vertical-gradient':false}},before);
   for(const [id,kind,color,base,height] of [
     [trunks,'trunk',scene.trunk,0,2.4],
     [canopies,'canopy',['match',['get','shade'],0,scene.tree[0],1,scene.tree[1],scene.tree[2]],2.1,['get','height']]
   ]){
     map.addLayer({id,type:'fill-extrusion',source:'campus-landscape',minzoom:16,filter:['==',['get','kind'],kind],
       paint:{'fill-extrusion-color':color,'fill-extrusion-base':base,'fill-extrusion-height':height}},before);
   }
   map.addLayer({id:signs,type:'symbol',source:signs,minzoom:18,
     layout:{'icon-image':['get','image'],'icon-ignore-placement':true,'icon-allow-overlap':false}},before);
   loadBuildingParts(map,tileSource,state,time);
 }
 refreshLandmarks(map,campusParts.get(map),state,time);
 const enabled=state.is3d&&!state.candidatePreview?.features.length;
 const reduced=[trunks,canopies,shadow];
 for(const id of [context,plain,walls,roofs,trunks,canopies,shadow,signs]){
   const visible=enabled&&(!state.reducedMapDetails||!reduced.includes(id));
   map.setLayoutProperty(id,'visibility',visible?'visible':'none');
 }
}
