import {validCoordinates} from './search.mjs';

export const LOCATION_TIERS = {
  surveyed: {
    label:'สำรวจแล้ว',
    description:'สำรวจหน้างานแล้ว ยืนยันตำแหน่งและทางเข้า',
    explanation:'ตำแหน่งและทางเข้าอ้างอิงจากการสำรวจหน้างาน',
    icon:'<path d="m5 12.5 4.5 4.5L19 7" stroke-width="3"/>'
  },
  osm: {
    label:'จาก OSM',
    description:'จุดกลางรูปอาคารจาก OpenStreetMap ใช้เป็นจุดอ้างอิงของอาคาร',
    explanation:'จุดนี้คือจุดกึ่งกลางของรูปอาคารใน OpenStreetMap ใกล้เคียงของจริง แต่ไม่ใช่ทางเข้า เมื่อเดินไปถึงให้ดูป้ายอาคารอีกครั้ง',
    icon:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>'
  },
  approx: {
    label:'โดยประมาณ',
    description:'เทียบชื่อจาก OSM หรือเว็บภายนอก อาจคลาดหลายสิบเมตร',
    explanation:'เทียบชื่ออาคารกับข้อมูล OpenStreetMap อาจจับคู่ผิดหรือคลาดหลายสิบเมตร วงประบนแผนที่คือบริเวณที่น่าจะอยู่',
    icon:'<circle cx="12" cy="12" r="8" stroke-dasharray="3.4 3"/>'
  },
  none: {
    label:'ไม่มีตำแหน่ง',
    description:'ยังหาตำแหน่งที่เชื่อถือได้ไม่เจอ จึงไม่แสดงบนแผนที่',
    explanation:'เรายังหาตำแหน่งที่เชื่อถือได้ของอาคารนี้ไม่เจอ จึงไม่ปักหมุดเพื่อไม่ให้พาไปผิดที่ ถ้าคุณรู้ว่าอยู่ตรงไหน ช่วยระบุตำแหน่งได้',
    icon:'<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5 17.5 6.5"/>'
  }
};

export function locationTier(building) {
  if(!validCoordinates(building?.coordinates))return 'none';
  if(building.site_surveyed===true&&building.entrances?.length)return 'surveyed';
  switch(building.location_quality) {
    case 'osm-centroid': return 'osm';
    case 'approximate-osm-name-match':
    case 'approximate-third-party': return 'approx';
    default: return 'none';
  }
}

export function locationReference(building) {
  const tier=locationTier(building);
  if(tier==='surveyed')return {source:'สำรวจหน้างาน',explanation:LOCATION_TIERS.surveyed.explanation};
  if(tier==='osm')return {source:'OpenStreetMap (จุดกลางรูปอาคาร)',explanation:LOCATION_TIERS.osm.explanation};
  if(tier==='none')return {source:'ยังไม่มีแหล่งที่เชื่อถือได้',explanation:LOCATION_TIERS.none.explanation};
  if(building.location_quality==='approximate-third-party')return {
    source:'เว็บไซต์รวมสถานที่ภายนอก',
    explanation:'พิกัดมาจากเว็บไซต์รวมสถานที่ภายนอก ยังไม่ได้เทียบกับรูปอาคารจริง อาจคลาดหลายสิบเมตร วงประบนแผนที่คือบริเวณที่น่าจะอยู่'
  };
  return {source:'OpenStreetMap (เทียบจากชื่อ)',explanation:LOCATION_TIERS.approx.explanation};
}

export function tierBadge(tier,{iconOnly=false,large=false}={}) {
  const {label,icon}=LOCATION_TIERS[tier];
  const badge=document.createElement('span');
  badge.className='tier tier-'+tier+(iconOnly?' tier-icon':large?' tier-large':'');
  badge.dataset.tier=tier;
  badge.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true">'+icon+'</svg>';
  if(iconOnly){
    badge.setAttribute('role','img');
    badge.setAttribute('aria-label','ตำแหน่ง'+label);
    badge.title=label;
  }else badge.append(label);
  return badge;
}
