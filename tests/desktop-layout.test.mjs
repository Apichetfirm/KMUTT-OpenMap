import assert from 'node:assert/strict';
import {test} from 'node:test';
import {desktopMapPadding} from '../src/desktop-layout.mjs';

test('desktop padding reserves the list, tools and visible overlay',()=>{
  assert.deepEqual(desktopMapPadding({}),{left:400,right:76,top:0,bottom:0});
  assert.deepEqual(desktopMapPadding({cardOpen:true}),{left:400,right:472,top:0,bottom:0});
  assert.deepEqual(desktopMapPadding({panelWidth:350}),{left:400,right:442,top:0,bottom:0});
});

test('tablet padding uses one panel whether the active view is a list, a card, or an editor',()=>{
  for(const overlay of [{},{cardOpen:true},{panelWidth:340}]){
    assert.deepEqual(desktopMapPadding({tablet:true,...overlay}),{left:372,right:76,top:0,bottom:0});
  }
});
