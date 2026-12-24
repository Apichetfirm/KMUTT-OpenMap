import {pointInGeometry} from './data.mjs';
import {representativePoint} from './geometry.mjs';
import {locationTier} from './location-tier.mjs';

const timeModes=['day','dusk','night'];
export const TIME_STORAGE_KEY='kmutt-openmap-time';

export function timePreference(url,saved) {
 const requested=new URL(url).searchParams.get('time');
 return timeModes.includes(requested)?requested:timeModes.includes(saved)?saved:null;
}

export function timeURL(url,time) {
 const next=new URL(url);
 next.searchParams.set('time',time);
 return next.href;
}

export const SCENES={
 day:{background:'#ecebe2',water:'#91b9bd',green:'#c6d5ac',campus:'#eae6d8',pitch:'#93b772',track:'#b56e55',
  parking:'#d1d0c9',paths:'#fcf2db',outside:'#fff',roof:'#d5d5cc',tree:['#6f9a5b','#5c8a4c','#86ad6a'],trunk:'#69553f',
  sun:'#fff2de',azimuth:252,polar:40,intensity:0.32,sky:'#b0cdde',horizon:'#eee9d9',fog:'#eaeae1'},
 dusk:{background:'#e9e1d9',water:'#8ba7ad',green:'#c6c59e',campus:'#e9decf',pitch:'#a2af77',track:'#ae634f',
  parking:'#d4c9c0',paths:'#fff1d7',outside:'#f4e9e1',roof:'#d8c9bd',tree:['#889558','#75864e','#9ba568'],trunk:'#755340',
  sun:'#ffc48a',azimuth:286,polar:60,intensity:0.32,sky:'#b695a9',horizon:'#f5c3a9',fog:'#e4cdc1'},
 night:{background:'#27343c',water:'#31505f',green:'#3a5149',campus:'#384844',pitch:'#4f7257',track:'#79594f',
  parking:'#4a5351',paths:'#9f9581',outside:'#192735',roof:'#3d4c58',tree:['#527454','#45694e','#658360'],trunk:'#6a5448',
  sun:'#cbdcff',azimuth:316,polar:42,intensity:0.26,sky:'#1c2b42',horizon:'#465b71',fog:'#334454'}
};

const materials=['white','cream','concrete','brick'];
const walls={day:['#eeeae2','#e6d6b8','#c9c6bf','#b8816c'],
 dusk:['#eee8df','#e6d3b5','#cdc7c3','#b78a7f'],night:['#65737e','#746b61','#556671','#79615c']};
const colourAliases={
 white:'white',ivory:'white','off-white':'white','#fff':'white','#ffffff':'white','#eeeeee':'white',
 cream:'cream',beige:'cream',tan:'cream',sand:'cream',yellow:'cream',
 grey:'concrete',gray:'concrete',silver:'concrete','#808080':'concrete',black:'concrete',blue:'concrete',
 red:'brick',brown:'brick',maroon:'brick',terracotta:'brick',orange:'brick','#ff0000':'brick'
};
const materialAliases={brick:'brick',bricks:'brick',concrete:'concrete',stone:'concrete',
  metal:'concrete',steel:'concrete',glass:'concrete',wood:'cream',timber:'cream',sandstone:'cream',plaster:'white'};

export function hash(value) {
 let result=2166136261;
 for(const char of String(value))result=Math.imul(result^char.charCodeAt(0),16777619);
 return (result^(result>>>16))>>>0;
}

export function facadeMaterial(properties,id) {
 const colour=String(properties['building:colour']??properties.colour??'').trim().toLowerCase();
 const material=String(properties['building:material']??properties.material??'').trim().toLowerCase();
 const hex=/^#([a-f0-9]{6})$/.exec(colour);
 if(Object.hasOwn(colourAliases,colour))return colourAliases[colour];
 if(hex){
   const [r,g,b]=hex[1].match(/../g).map(value=>parseInt(value,16));
   if(r>g+28&&r>b+28)return 'brick';
   if(Math.max(r,g,b)-Math.min(r,g,b)<24)return r>=205?'white':'concrete';
   return r>=g&&g>=b?'cream':'concrete';
 }
 return Object.hasOwn(materialAliases,material)?materialAliases[material]:materials[hash(id)%materials.length];
}

const ringKey=ring=>ring.slice(0,-1).map(p=>p.map(n=>n.toFixed(6)).join(',')).sort().join(';');

export function splitCampusBuildings(features,boundary) {
 const buildings=new Map(),replaced=new Set();
 for(const feature of features){
   const {id,geometry,properties}=feature;
   if(id==null||!['Polygon','MultiPolygon'].includes(geometry.type))continue;
   const parts=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
   const campus=parts.map(([ring])=>ring.some(point=>pointInGeometry(point,boundary)));
   if(!campus.some(Boolean))continue;
   replaced.add(id);
   for(const [index,coordinates] of parts.entries()){
     const key=ringKey(coordinates[0]);
     const seed=parts.length===1?id:key;
     const material=facadeMaterial(properties,seed);
     buildings.set(key,{type:'Feature',id:key,geometry:{type:'Polygon',coordinates},
       properties:{...properties,part:key,sourceId:id,campus:campus[index],material,facade:hash(seed)%4}});
   }
 }
 return {replaced:[...replaced],buildings:{type:'FeatureCollection',features:[...buildings.values()]}};
}

const ringBounds=([ring])=>ring.reduce(([w,s,e,n],[x,y])=>[Math.min(w,x),Math.min(s,y),Math.max(e,x),Math.max(n,y)],[Infinity,Infinity,-Infinity,-Infinity]);

/** Return every rendered piece of one building, or nothing when the match is ambiguous. */
export function selectedFacadeParts(parts,shape) {
 if(!shape)return [];
 const campus=parts.filter(part=>part.properties.campus);
 const osmWay=/^osm-way-(\d+)$/.exec(shape.id);
 // OpenFreeMap encodes an unmerged OSM way ID with a trailing 2.
 const exact=osmWay?campus.filter(part=>part.properties.sourceId===Number(osmWay[1])*10+2):[];
 if(exact.length===1)return exact;
 const reference=shape.properties.reference_point??representativePoint(shape.geometry);
 const matches=campus.filter(part=>pointInGeometry(reference,part.geometry));
 if(matches.length<2)return matches;
 // A tile edge cuts one building into overlapping pieces that keep the same source ID.
 // Accept them only when every piece stays inside the documented outline, within about 2 m.
 const {sourceId}=matches[0].properties;
 if(sourceId==null||matches.some(part=>part.properties.sourceId!==sourceId))return [];
 const [west,south,east,north]=ringBounds(shape.geometry.type==='Polygon'?shape.geometry.coordinates:[shape.geometry.coordinates.flatMap(([ring])=>ring)]);
 const slack=2e-5;
 return matches.every(part=>{
   const [w,s,e,n]=ringBounds(part.geometry.coordinates);
   return w>=west-slack&&s>=south-slack&&e<=east+slack&&n<=north+slack;
 })?matches:[];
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

export function matchLandmarks(parts,appearances,buildings,footprints,candidates) {
 const matches=new Map();
 for(const appearance of appearances){
   if(!appearance.source)continue;
   const building=buildings.find(row=>row.id===appearance.id);
   const shape=selectionShape(building,footprints,candidates);
   for(const part of selectedFacadeParts(parts,shape))matches.set(part.id,matches.has(part.id)?null:appearance);
 }
 return matches;
}

export function wallSignPoint({coordinates:[ring]}) {
 // Derive an exterior wall midpoint independently of any inferred entrance.
 let longest=0,midpoint;
 const longitudeScale=Math.cos(ring[0][1]*Math.PI/180);
 for(let i=1;i<ring.length;i++){
   const [x,y]=ring[i-1],[endX,endY]=ring[i];
   const length=Math.hypot((endX-x)*longitudeScale,endY-y);
   if(length<=longest)continue;
   longest=length;
   midpoint=[(x+endX)/2,(y+endY)/2];
 }
 return midpoint;
}

const facadeImage=(time,material,variant)=>`facade-${time}-${material}-${variant}`;
export function facadePattern(time) {
 const fallback=['concat',`facade-${time}-`,['get','material'],'-',['to-string',['get','facade']]];
 return ['image',['coalesce',['get','landmarkPattern'],fallback]];
}

export function roofColor(time) {
 const fallback=['match',['get','material'],...materials.flatMap((material,i)=>[material,walls[time][i]]),SCENES[time].roof];
 return ['case',['has','landmarkRoof'],['to-color',['get','landmarkRoof']],fallback];
}

export function appearanceColor(color,time) {
 if(time!=='night')return color;
 const rgb=color.slice(1).match(/../g).map(value=>parseInt(value,16));
 return '#'+rgb.map((channel,i)=>Math.round(channel*.5+[44,57,71][i]*.5).toString(16).padStart(2,'0')).join('');
}

export function addFacadeImages(map,time,landmark) {
 const pixelRatio=window.devicePixelRatio||1;
 // Power-of-two bitmap dimensions keep the pattern seamless on fractional-DPR displays too.
 const canvas=document.createElement('canvas');
 canvas.width=2**Math.round(Math.log2(32*pixelRatio));
 canvas.height=2**Math.round(Math.log2(8*pixelRatio));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.setTransform(canvas.width/32,0,0,canvas.height/8,0,0);
 const draw=(name,material,variant,facade,accent,band)=>{
   if(map.hasImage(name))return;
   ctx.fillStyle=facade?appearanceColor(facade,time):walls[time][materials.indexOf(material)];
   ctx.fillRect(0,0,32,8);
   if(accent&&band!=='glass'){ctx.fillStyle=appearanceColor(accent,time);ctx.fillRect(0,6,32,0.9);}
   for(let column=0;column<4&&band!=='wall';column++){
     const x=column*8;
     ctx.fillStyle=time==='night'?'#828c92':'#f4f0e7';
     ctx.fillRect(x+0.75,band?0:1,6.5,band?8:4.5);
     const lit=time==='night'&&hash(`${material}-${variant}-${column}`)%100<30;
     ctx.fillStyle=lit?'#efc37f':time==='night'?'#283b4f':'#5f7480';
     ctx.fillRect(x+1.4,band?0:1.65,5.2,band?8:3.2);
     if(!band){
       ctx.fillStyle=lit?'#ffe1a755':'#dbe9ed3d';
       ctx.fillRect(x+1.4,1.65,5.2,0.65);
     }
   }
   map.addImage(name,ctx.getImageData(0,0,canvas.width,canvas.height),{pixelRatio});
 };
 if(landmark){
   const {appearance,material,variant,band}=landmark;
   const name=`facade-${time}-landmark-${appearance.id}${band?`-${band}-${variant}`:''}`;
   draw(name,material,variant,appearance.facade,appearance.accent,band);
   return name;
 }
 for(const material of materials){
   for(let variant=0;variant<4;variant++)draw(facadeImage(time,material,variant),material,variant);
 }
}

/** Cover the elevation with wall and window bands, from base (0) to roof (1). */
export function facadeRows(floors) {
 const bands=[];
 let start=0;
 for(let row=0;row<floors;row++){
   const sill=(row+.22)/floors,lintel=(row+.78)/floors;
   bands.push({start,end:sill,band:'wall'},{start:sill,end:lintel,band:'glass',row});
   start=lintel;
 }
 bands.push({start,end:1,band:'wall'});
 return bands;
}

export function landscapeFeatures(landscape) {
 const boundary=landscape?.features.find(f=>f.properties.kind==='boundary')?.geometry;
 const outer=[[-179.999,-85],[179.999,-85],[179.999,85],[-179.999,85],[-179.999,-85]];
 const features=(landscape?.features||[]).filter(f=>f.properties.kind==='parking');
 if(boundary){
   features.push({type:'Feature',geometry:{type:'Polygon',coordinates:[outer,[...boundary.coordinates[0]].reverse()]},properties:{kind:'outside'}});
   features.push({type:'Feature',geometry:boundary,properties:{kind:'boundary'}});
 }
 for(const tree of landscape?.features.filter(f=>f.properties.kind==='tree')||[]){
   const [lng,lat]=tree.geometry.coordinates,seed=hash(tree.id);
   for(const kind of ['trunk','canopy']){
     const radius=kind==='trunk'?0.45:2.1+(seed%10)*0.13;
     const ring=Array.from({length:8},(_,i)=>[lng+radius*Math.cos(i*Math.PI/4)/108230,lat+radius*Math.sin(i*Math.PI/4)/110650]);
     features.push({type:'Feature',geometry:{type:'Polygon',coordinates:[[...ring,ring[0]]]},
       properties:{kind,shade:seed%3,height:4.3+(seed%21)/10,source:tree.properties.osm,placement:tree.properties.placement}});
   }
 }
 return {boundary,geojson:{type:'FeatureCollection',features}};
}

export function reducedMapDetails(processors,saveData,prefersReducedData) {
 return (processors>0&&processors<=4)||saveData||prefersReducedData;
}
