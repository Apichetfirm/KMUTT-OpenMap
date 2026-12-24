export const SERVICE_GROUPS={
  food:'ร้านอาหาร / คาเฟ่ / โรงอาหาร',
  shop:'ร้านสะดวกซื้อ / ร้านยา',
  transit:'ป้ายรถ / ขนส่ง',
  park:'ที่จอดรถ',
  health:'คลินิก / พยาบาล',
  info:'ห้องสมุด / จุดบริการ / ห้องน้ำ'
};
const categories=new Map([
  ['restaurant','food'],['cafe','food'],['canteen','food'],['convenience','shop'],['pharmacy','shop'],
  ['transport','transit'],['parking','park'],['clinic','health'],['library','info'],['visitor','info'],['restroom','info']
]);
export const serviceGroup=category=>categories.get(category)??'info';

export const PIN_CENTER_Y=-20;
export const RING_OPACITY=0.04;
export const RING_WIDTH=1.5;
export const RING_DASH=[2,2];

// Draw the SVG path geometry directly into the same high-resolution images used by the map and legend.
const serviceGlyphs={
  food:{stroke:'M-3.2-4.5v3.2a1.6 1.6 0 0 0 3.2 0v-3.2M-1.6-4.5V4.5M2.6-4.5c1.2 0 1.6 1.6 1.6 3.2s-.8 2-1.6 2V4.5'},
  shop:{stroke:'M-4-1.5h8l-.8 6h-6.4zM-2-1.5v-1.3a2 2 0 0 1 4 0v1.3'},
  transit:{stroke:'M-2.4-4.6h4.8A1.6 1.6 0 0 1 4-3v4.2a1.6 1.6 0 0 1-1.6 1.6h-4.8A1.6 1.6 0 0 1-4 1.2V-3a1.6 1.6 0 0 1 1.6-1.6zM-4-.6h8M-2.4 4.4v-1.4M2.4 4.4v-1.4'},
  park:{stroke:'M-2.1 4V-3.8H.8a2.2 2.2 0 0 1 0 4.4h-2.9'},
  health:{fill:'M-1.4-4.5h2.8v3.1h3.1v2.8h-3.1v3.1h-2.8v-3.1h-3.1v-2.8h3.1z'},
  info:{stroke:'M0-1v5',fill:'M.95-3.6a.95.95 0 1 0-1.9 0 .95.95 0 1 0 1.9 0'}
};

function circle(ctx,x,y,radius,fill,stroke,width) {
  ctx.beginPath();
  ctx.arc(x,y,radius,0,2*Math.PI);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}

export const MAP_PIN_EDGES={dark:'#202624',light:'#fdfbf5'};

export function createMapSymbols(time='day') {
  const style=getComputedStyle(document.documentElement);
  const color=token=>style.getPropertyValue(token).trim();
  const palette={surface:color('--surface'),ink:color('--ink'),selected:color('--accent'),
    selectedInk:color('--selected-ink'),poi:color('--poi'),poiInk:color('--poi-ink'),
    uncertaintyLine:color('--focus')};
  // Two contrasting edges protect symbols wherever they cross a roof, a shadow or a pond.
  const outer=time==='night'?MAP_PIN_EDGES.light:MAP_PIN_EDGES.dark;
  const inner=time==='night'?MAP_PIN_EDGES.dark:MAP_PIN_EDGES.light;
  const pixelRatio=Math.max(2,window.devicePixelRatio);
  const rasterLength=length=>Math.round(length*pixelRatio);
  const images=new Map();
  function image(id,width,height,draw,metadata={}) {
    const canvas=document.createElement('canvas');
    canvas.width=rasterLength(width);
    canvas.height=rasterLength(height);
    const ctx=canvas.getContext('2d');
    ctx.scale(pixelRatio,pixelRatio);
    draw(ctx);
    images.set(id,{canvas,width,height,metadata:{pixelRatio,...metadata}});
  }
  for(const kind of ['osm','approx','selected']){
    image(`pin-${kind}`,38,28,ctx=>{
      const selected=kind==='selected';
      ctx.fillStyle=selected?palette.selected:palette.surface;
      ctx.lineJoin='round';
      const edge=path=>{
        for(const [color,width] of [[outer,3],[inner,1.25]]){
          ctx.strokeStyle=color;ctx.lineWidth=width;
          if(path)ctx.stroke(path);else ctx.stroke();
        }
      };
      const tail=new Path2D('M15 21l4 5 4-5');
      ctx.fill(tail);
      edge(tail);
      ctx.beginPath();
      ctx.roundRect(2,1,34,20,6);
      ctx.fill();
      if(kind==='approx')ctx.setLineDash([3,2.5]);
      edge();
      ctx.fillRect(16,20,6,2);
    },{stretchX:[[9,14],[24,29]].map(range=>range.map(rasterLength)),
      stretchY:[[5,17].map(rasterLength)],content:[2,1,36,21].map(rasterLength)});
  }

  for(const [group,glyph] of Object.entries(serviceGlyphs)){
    for(const selected of [false,true]){
      image(`${selected?'poi-selected':'poi'}-${group}`,26,26,ctx=>{
        circle(ctx,13,13,11,selected?palette.selected:palette.poi,outer,2.5);
        circle(ctx,13,13,10,undefined,inner,1);
        ctx.translate(13,13);
        ctx.fillStyle=ctx.strokeStyle=selected?palette.selectedInk:palette.poiInk;
        ctx.lineWidth=1.5;
        ctx.lineCap=ctx.lineJoin='round';
        if(glyph.stroke)ctx.stroke(new Path2D(glyph.stroke));
        if(glyph.fill)ctx.fill(new Path2D(glyph.fill));
      });
    }
  }
  image('poi-cluster',36,36,ctx=>{
    circle(ctx,18,18,16.5,palette.surface,outer,2.5);
    circle(ctx,18,18,15.5,undefined,inner,1);
    circle(ctx,18,18,13,palette.poi);
  });
  image('uncertainty-sample',24,24,ctx=>{
    ctx.setLineDash(RING_DASH.map(length=>length*RING_WIDTH));
    ctx.globalAlpha=RING_OPACITY;
    circle(ctx,12,12,9,palette.selected);
    ctx.globalAlpha=1;
    ctx.strokeStyle=palette.uncertaintyLine;
    ctx.lineWidth=RING_WIDTH;
    ctx.stroke();
  });
  return {images,palette};
}

export function addSymbolImages(map,{images}) {
  for(const [id,{canvas,metadata}] of images){
    if(id==='uncertainty-sample'||map.hasImage(id))continue;
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    map.addImage(id,pixels,metadata);
  }
}

export function symbolSample(symbols,id,text='') {
  const {canvas,width,height}=symbols.images.get(id);
  const sample=document.createElement('span');
  sample.className='symbol-sample';
  sample.dataset.symbol=id;
  sample.setAttribute('aria-hidden','true');
  const image=document.createElement('img');
  image.alt='';
  image.width=width;
  image.height=height;
  image.src=canvas.toDataURL();
  sample.append(image);
  if(text){
    const label=document.createElement('span');
    label.textContent=text;
    sample.append(label);
  }
  return sample;
}
