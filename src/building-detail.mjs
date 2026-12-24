import {safeURL} from './data.mjs';
import {validPhoto} from './building-evidence.mjs';

const node=(tag,text)=>{
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  return n;
};

export function detailRow(label,value,source) {
  const row=node('div'),data=node('dd'),href=safeURL(source);
  if(href){
    const link=node('a',value);link.href=href;link.target='_blank';link.rel='noopener noreferrer';
    data.append(link);
  }else data.textContent=value;
  row.append(node('dt',label),data);
  return row;
}

export function appearanceSourceRow(sources) {
  const row=node('div'),data=node('dd');
  const links=sources.map(safeURL).filter(Boolean);
  for(const [index,href] of links.entries()){
    if(index)data.append(' · ');
    const link=node('a',`แหล่งอ้างอิง ${index+1}`);
    link.href=href;link.target='_blank';link.rel='noopener noreferrer';
    data.append(link);
  }
  row.append(node('dt','ที่มารูปลักษณ์'),data);
  return row;
}

function photoFigure(photo) {
  const figure=node('figure'),image=node('img');
  figure.className='building-media';
  image.alt=photo.alt;image.width=photo.width;image.height=photo.height;
  image.loading='lazy';image.decoding='async';image.src=photo.src;
  if(photo.variants.length)image.srcset=photo.variants.map(v=>v.src+' '+v.width+'w').join(', ');
  image.sizes='(width < 670px) calc(100vw - 32px), 340px';
  const caption=node('figcaption',photo.attribution+' · '+photo.license+' '),link=node('a','แหล่งภาพ');
  link.href=photo.source;link.target='_blank';link.rel='noopener noreferrer';
  caption.append(link);figure.append(image,caption);
  image.addEventListener('error',()=>{
    image.remove();
    caption.prepend('ภาพไม่พร้อมใช้งาน · ');
  },{once:true});
  return figure;
}

export class BuildingDetail {
  constructor(container){this.container=container;this.key=null;}

  render(building,media) {
    const key=JSON.stringify([building.id,media]);
    const photo=validPhoto(media?.photo)?media.photo:null;
    const gallery=media?.gallery.filter(validPhoto)||[];
    if(key===this.key)return Boolean(photo||gallery.length);
    this.key=key;
    this.container.replaceChildren();
    this.container.classList.toggle('hidden',!photo&&!gallery.length);
    if(photo)this.container.append(photoFigure(photo));
    if(gallery.length){
      const more=node('details');
      more.append(node('summary','ภาพเพิ่มเติม ('+gallery.length+')'));
      more.addEventListener('toggle',()=>{
        if(!more.open||more.dataset.loaded)return;
        more.dataset.loaded='true';
        more.append(...gallery.map(photoFigure));
      });
      this.container.append(more);
    }
    return Boolean(photo||gallery.length);
  }
}
