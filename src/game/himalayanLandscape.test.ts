import test from 'node:test';
import assert from 'node:assert/strict';
import { highlandHeight } from './himalayanLandscape';
test('landscape keeps the fortress, surrounding garden and entrance plateau unchanged',()=>{
  for(let x=-30;x<=30;x+=2) for(let z=-30;z<=30;z+=2) if(Math.hypot(x,z)<=35) assert.equal(highlandHeight(x,z),-.14);
});
test('mountains rise naturally, are bounded and reproducible',()=>{
  assert.ok(highlandHeight(-24,-76)>20);
  for(let x=-100;x<=100;x+=4)for(let z=-100;z<=100;z+=4){
    const h=highlandHeight(x,z);assert.ok(Number.isFinite(h)&&h>=-.14&&h<50);assert.equal(h,highlandHeight(x,z));
    assert.ok(Math.abs(h-highlandHeight(x+.2,z))<1.5);
  }
});
