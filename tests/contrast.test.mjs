import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {MAP_PIN_EDGES} from '../src/map-symbols.mjs';

const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const tokens=selector=>Object.fromEntries([...css.split(`${selector} {`)[1].split('}')[0]
  .matchAll(/--([\w-]+):\s*([^;\n]+)/g)].map(([,name,value])=>[name,value.trim()]));
const light=tokens(':root');

function luminance(hex) {
  assert.match(hex,/^#(?:[\da-f]{3}|[\da-f]{6})$/i);
  const rgb=hex.length===4?[...hex.slice(1)].map(char=>char.repeat(2)):hex.slice(1).match(/../g);
  const linear=rgb.map(channel=>{
    const value=parseInt(channel,16)/255;
    return value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4;
  });
  return 0.2126*linear[0]+0.7152*linear[1]+0.0722*linear[2];
}

const dark={...light,...tokens(':root[data-theme=dark]')};
for(const [theme,colors] of Object.entries({light,dark})){
  test(`${theme} Maquette colors meet text and control contrast`,()=>{
    const resolve=name=>colors[name]?.startsWith('var(')?resolve(colors[name].slice(6,-1)):colors[name];
    const check=(fg,bg,minimum)=>{
      const [a,b]=[luminance(resolve(fg)),luminance(resolve(bg))].sort((x,y)=>y-x);
      const ratio=(a+0.05)/(b+0.05);
      assert.ok(ratio>=minimum,`${fg} / ${bg}: ${ratio.toFixed(2)} < ${minimum}`);
    };
    for(const bg of ['surface','surface-soft','canvas','accent-soft']){
      for(const fg of ['ink','muted','link'])check(fg,bg,4.5);
      check('line-strong',bg,3);
      check('focus',bg,3);
    }
    for(const tier of ['surveyed','osm','approx','none'])check(`q-${tier}`,`q-${tier}-bg`,4.5);
    check('accent-ink','surface',4.5);
    check('selected-ink','accent',4.5);
    check('poi-ink','poi',4.5);
    check('notice-ink','notice',4.5);
    for(const fg of ['pin-line','poi','focus'])check(fg,'m-ground',3);
    check('focus','surface',3);
    Object.assign(colors,theme==='dark'?{water:'#294856',park:'#273e36',building:'#4b5654'}:
      {water:'#a8c5c6',park:'#dce3cd',building:'#d5cebf'});
    for(const bg of ['water','park','building'])check('focus',bg,3);
  });
}

test('one outline of each map pin contrasts with any underlying map colour',()=>{
  const darkEdge=luminance(MAP_PIN_EDGES.dark)+0.05;
  const lightEdge=luminance(MAP_PIN_EDGES.light)+0.05;
  // At the geometric mean, the contrast of the two outlines against the background is equal.
  // Any lighter or darker background increases the contrast of one of the two edges.
  const worstCase=Math.sqrt(lightEdge/darkEdge);
  assert.ok(worstCase>=3,`Minimum pin edge contrast ${worstCase.toFixed(2)}:1`);
});
