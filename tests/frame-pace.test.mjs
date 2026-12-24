import test from 'node:test';
import assert from 'node:assert/strict';
import {isSlowMovement,watchFramePace} from '../src/frame-pace.mjs';

const frames=(gap,count=30)=>Array.from({length:count},(_,i)=>i*gap);

test('slow movement needs enough frames and ignores a resting finger',()=>{
 assert.equal(isSlowMovement(frames(16)),false);
 assert.equal(isSlowMovement(frames(60)),true);
 assert.equal(isSlowMovement(frames(60,8)),false);
 assert.equal(isSlowMovement([...frames(16),2000,2016,2032]),false);
});

test('resolution drops once, only after two consecutive slow movements',()=>{
 const handlers={};let clock=0,calls=0;
 const map={isMoving:()=>true,on:(type,fn)=>{handlers[type]=fn;},off:type=>{delete handlers[type];}};
 watchFramePace(map,()=>calls++,()=>clock);
 const move=gap=>{handlers.movestart?.();for(let i=0;i<30;i++){clock+=gap;handlers.render?.();}handlers.moveend?.();};
 move(60);move(16);move(60);assert.equal(calls,0);
 move(60);assert.equal(calls,1);
 move(60);move(60);assert.equal(calls,1);
});
