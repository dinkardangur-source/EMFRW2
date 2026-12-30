import test from 'node:test';import assert from 'node:assert/strict';
import { MOTION, attackImpactTime, attackProgress, travelPhase, workerPosition } from './motionTiming';
import { TROOP_TYPES } from './types';
test('impact timers match the three rig keyframe markers and preserve attack cooldowns',()=>{
 for(const type of ['magar','limbu','thakuri'] as const){
  const m=MOTION[type];assert.ok(m.duration<TROOP_TYPES[type].attackSpeed);
  assert.ok(Math.abs(attackProgress(type,m.duration-attackImpactTime(type))-m.impact)<1e-9);
 }
});
test('march cycle advances by traveled distance instead of frame count',()=>{
 assert.ok(Math.abs(travelPhase(0,1.025,2.05)-Math.PI)<1e-9);
 assert.ok(Math.abs(travelPhase(.8,0,2.05)-.8)<1e-9);
 assert.ok(Math.abs(travelPhase(travelPhase(0,.5,2.05),.5,2.05)-travelPhase(0,1,2.05))<1e-9);
});
test('gather workers pack tightly inside the node and face inward',()=>{
 for(let i=0;i<12;i++){
  const p=workerPosition(i,12,3,4);
  const expectedR=i%2===0?.44:.76;
  assert.ok(Math.abs(Math.hypot(p.x-3,p.z-4)-expectedR)<1e-9);
  assert.ok(Math.abs(p.x+Math.sin(p.yaw)*expectedR-3)<1e-9);
 }
});
