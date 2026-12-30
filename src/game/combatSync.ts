import { MOTION } from './motionTiming';
import type { TroopType, MonsterType } from './types';

export type StrikeTarget = { kind:'monster'; id:number } | { kind:'landmark'; id:string };
export interface AttackAction {
  type:TroopType;
  target:StrikeTarget;
  elapsed:number;
  emitted:boolean;
}
export function createAttack(type:TroopType,target:StrikeTarget):AttackAction {
  return {type,target,elapsed:0,emitted:false};
}
/** One authoritative timeline drives both pose and the one-shot impact/release event.
 * On a frame crossing the contact marker, render the precise contact pose. */
export function advanceAttack(action:AttackAction,dt:number) {
  const m=MOTION[action.type];
  action.elapsed=Math.min(m.duration,action.elapsed+Math.max(0,dt));
  const impact=!action.emitted&&action.elapsed>=m.duration*m.impact;
  if(impact)action.emitted=true;
  return {impact,progress:impact?m.impact:action.elapsed/m.duration,done:action.elapsed>=m.duration};
}
export function canCommitAttack(alive:boolean,hostile:boolean,distance:number,reach:number) {
  return alive&&hostile&&distance<=reach+.28;
}
export interface Point3 {x:number;y:number;z:number}
/** Earliest continuous segment/sphere contact, not a horizontal proximity check.
 * Returns null for a genuine miss and [0,1] for the collision time within the frame. */
export function segmentSphereContact(a:Point3,b:Point3,c:Point3,r:number):number|null {
  const x=a.x-c.x,y=a.y-c.y,z=a.z-c.z,dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const cc=x*x+y*y+z*z-r*r;
  if(cc<=0)return 0;
  const aa=dx*dx+dy*dy+dz*dz;
  if(aa<1e-12)return null;
  const bb=x*dx+y*dy+z*dz,disc=bb*bb-aa*cc;
  if(disc<0)return null;
  const t=(-bb-Math.sqrt(disc))/aa;
  return t>=0&&t<=1?t:null;
}
export function monsterBodyVolume(type:MonsterType,scale:number,x:number,z:number,bob=0) {
  const h=type==='slime'?.29:type==='dragon'?1.45:type==='golem'||type==='yeti'?.75:.63;
  const r=type==='dragon'?.78:type==='golem'||type==='yeti'?.63:type==='slime'?.46:.44;
  return {center:{x,y:h*scale+bob,z},radius:r*scale};
}
export const HIT_REACTION_SECONDS=.28;
export function hitReaction(remaining:number) {
  const p=Math.max(0,Math.min(1,remaining/HIT_REACTION_SECONDS));
  return p*p;
}
