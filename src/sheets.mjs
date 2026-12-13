/** The main sheet and the existing POI panel use different snap sizes. */
export function setupBuildingSheet({sheet,handle,headings,app,onChange}) {
  let viewportHeight=0,drag=null,suppressClick=false;
  const levels=()=>sheet.dataset.mode==='card'?['card','half','full']:['peek','half','full'];
  const height=snap=>({
    peek:152,card:304,half:Math.round(viewportHeight/2),full:viewportHeight-76
  })[snap];
  function size(pixels) {
    app.style.setProperty('--sheet-height',Math.max(0,Math.min(pixels,viewportHeight-64))+'px');
  }
  function set(snap) {
    sheet.dataset.snap=snap;
    const title=sheet.dataset.mode==='card'?'รายละเอียดอาคาร':'แถบรายการ';
    handle.setAttribute('aria-label',(snap==='full'?'ย่อ':'ขยาย')+title);
    handle.setAttribute('aria-expanded',String(snap==='half'||snap==='full'));
    size(height(snap));
    onChange();
  }
  function resize() {
    const visual=window.visualViewport;
    viewportHeight=Math.round(visual?.scale===1?visual.height:window.innerHeight);
    app.style.setProperty('--app-height',viewportHeight+'px');
    size(height(sheet.dataset.snap));
  }
  function pointerDown(event) {
    if(!event.isPrimary||event.button!==0||handle.getClientRects().length===0)return;
    suppressClick=false;
    drag={id:event.pointerId,y:event.clientY,initial:sheet.getBoundingClientRect().height,moved:false};
    event.currentTarget.setPointerCapture(event.pointerId);
    app.classList.add('sheet-dragging');
  }
  function pointerMove(event) {
    if(drag?.id!==event.pointerId)return;
    const delta=drag.y-event.clientY;
    if(Math.abs(delta)>4)drag.moved=true;
    if(drag.moved)size(Math.max(96,drag.initial+delta));
  }
  function pointerEnd(event) {
    if(drag?.id!==event.pointerId)return;
    const proposed=drag.initial+drag.y-event.clientY;
    if(drag.moved&&event.type==='pointerup'){
      suppressClick=true;
      set(levels().reduce((best,snap)=>Math.abs(height(snap)-proposed)<Math.abs(height(best)-proposed)?snap:best));
    }else size(height(sheet.dataset.snap));
    drag=null;
    app.classList.remove('sheet-dragging');
  }
  for(const target of [handle,...headings]){
    target.addEventListener('pointerdown',pointerDown);
    target.addEventListener('pointermove',pointerMove);
    target.addEventListener('pointerup',pointerEnd);
    target.addEventListener('pointercancel',pointerEnd);
    target.addEventListener('lostpointercapture',pointerEnd);
  }
  handle.addEventListener('click',event=>{
    if(suppressClick&&event.detail>0){suppressClick=false;return;}
    const snaps=levels();
    set(snaps[(snaps.indexOf(sheet.dataset.snap)+1)%snaps.length]);
  });
  handle.addEventListener('keydown',event=>{
    const snaps=levels(),index=snaps.indexOf(sheet.dataset.snap);
    const target={Home:0,End:snaps.length-1,ArrowUp:Math.min(index+1,snaps.length-1),ArrowDown:Math.max(index-1,0)};
    if(!(event.key in target))return;
    event.preventDefault();set(snaps[target[event.key]]);
  });
  resize();
  return {set,resize,height:()=>Math.max(0,Math.min(height(sheet.dataset.snap),viewportHeight-64))};
}

/** Preserve existing POI sheet behavior. */
export function setupPoiSheet(panel,onChange) {
  const handle=panel.querySelector('.sheet-resize'),levels=['peek','half','full'];
  let start=null,dragged=false;
  const set=snap=>{
    panel.dataset.snap=snap;
    handle.setAttribute('aria-label',(snap==='full'?'ย่อ':'ขยาย')+'รายละเอียดบริการ');
    handle.setAttribute('aria-expanded',String(snap!=='peek'));
    onChange();
  };
  const index=()=>levels.indexOf(panel.dataset.snap);
  handle.addEventListener('click',event=>{
    if(dragged&&event.detail>0){dragged=false;return;}
    set(levels[(index()+1)%levels.length]);
  });
  handle.addEventListener('pointerdown',event=>{start=event.clientY;dragged=false;handle.setPointerCapture(event.pointerId);});
  handle.addEventListener('pointerup',event=>{
    if(start===null)return;
    const delta=event.clientY-start;start=null;
    if(Math.abs(delta)>24){dragged=true;set(levels[Math.max(0,Math.min(2,index()+(delta<0?1:-1)))]);}
  });
  handle.addEventListener('pointercancel',()=>{start=null;dragged=false;});
  handle.addEventListener('keydown',event=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();set(event.key==='Home'?'peek':event.key==='End'?'full':levels[Math.max(0,Math.min(2,index()+(event.key==='ArrowUp'?1:-1)))]);
  });
  return {set};
}
