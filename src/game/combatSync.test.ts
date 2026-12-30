import test from 'node:test';import assert from 'node:assert/strict';
import {createAttack,advanceAttack,canCommitAttack,segmentSphereContact,monsterBodyVolume,hitReaction} from './combatSync';
import { MOTION } from './motionTiming';
test('all classes render the exact strike/release marker once, even across a long frame',()=>{
 for(const type of ['magar','limbu','thakuri'] as const){
   const a=createAttack(type,{kind:'monster',id:7}),m=MOTION[type];
   assert.equal(advanceAttack(a,m.duration*m.impact-.001).impact,false);
   const hit=advanceAttack(a,.016);assert.equal(hit.impact,true);assert.equal(hit.progress,m.impact);
   assert.equal(advanceAttack(a,.2).impact,false);assert.equal(advanceAttack(a,1).done,true);
 }
});
test('landmark HP and ownership cannot change before contact or after an ally captures it',()=>{
 const a=createAttack('magar',{kind:'landmark',id:'C1'});let hp=22,owner='neutral',events=0;
 const step=(dt:number)=>{const frame=advanceAttack(a,dt);if(frame.impact&&canCommitAttack(hp>0,owner!=='player',3.4,3.8)){hp-=22;events++;if(hp<=0)owner='player';}};
 step(.1);assert.equal(hp,22);step(.3);assert.equal(hp,0);assert.equal(owner,'player');step(.4);assert.equal(events,1);
 const b=createAttack('limbu',{kind:'landmark',id:'C1'});assert.equal(advanceAttack(b,.5).impact,true);assert.equal(canCommitAttack(true,owner!=='player',3.4,6.3),false);
});
test('commit range and removal are checked again at release',()=>{
 assert.equal(canCommitAttack(true,true,1.5,1.6),true);
 assert.equal(canCommitAttack(true,true,2.1,1.6),false);
 assert.equal(canCommitAttack(false,true,.5,1.6),false);
});
test('projectile hits continuous 3D target volume, not air above or below it',()=>{
 const c={x:2,y:1,z:0};
 assert.equal(segmentSphereContact({x:0,y:1,z:0},{x:4,y:1,z:0},c,.5),.375);
 assert.equal(segmentSphereContact({x:0,y:3,z:0},{x:4,y:3,z:0},c,.5),null);
 assert.equal(segmentSphereContact({x:0,y:.1,z:0},{x:4,y:.1,z:0},c,.5),null);
 assert.equal(segmentSphereContact(c,c,c,.5),0);
 assert.ok(monsterBodyVolume('dragon',1.75,0,0).center.y>2);
});
test('hit reaction peaks at impact then relaxes smoothly without changing logical position',()=>{
 assert.equal(hitReaction(.28),1);assert.equal(hitReaction(.14),.25);assert.equal(hitReaction(0),0);
});
