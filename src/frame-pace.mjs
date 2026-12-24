const SLOW_FRAME_MS=40;
const MIN_FRAMES=20;

/** True when a camera movement ran below about 25 frames per second. */
export function isSlowMovement(times) {
 // A resting finger pauses rendering, so long gaps are not slow frames.
 const gaps=times.slice(1).map((time,i)=>time-times[i]).filter(gap=>gap<250).sort((a,b)=>a-b);
 return gaps.length>=MIN_FRAMES&&gaps[Math.floor(gaps.length/2)]>SLOW_FRAME_MS;
}

/** Call onSlow once, after two consecutive slow movements. */
export function watchFramePace(map,onSlow,now=()=>performance.now()) {
 let times=[],slow=0;
 const start=()=>{times=[];};
 const render=()=>{if(map.isMoving())times.push(now());};
 const end=()=>{
   if(times.length<=MIN_FRAMES)return;
   slow=isSlowMovement(times)?slow+1:0;
   if(slow<2)return;
   map.off('movestart',start);map.off('render',render);map.off('moveend',end);
   onSlow();
 };
 map.on('movestart',start);map.on('render',render);map.on('moveend',end);
}
