import type { TroopType } from './types';

export const MOTION = {
  magar: {duration:.56,impact:.42,stride:2.05},
  limbu: {duration:.72,impact:.58,stride:2.05},
  thakuri: {duration:.64,impact:.48,stride:2.8},
} as const;
export const attackImpactTime=(type:TroopType)=>MOTION[type].duration*MOTION[type].impact;
export const attackProgress=(type:TroopType,remaining:number)=>Math.max(0,Math.min(1,1-remaining/MOTION[type].duration));
export const travelPhase=(phase:number,distance:number,strideLength:number)=>((phase+Math.max(0,distance)*Math.PI*2/strideLength)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);

/** Deterministic local work positions packed tightly into the resource node, not around the wagon. */
export function workerPosition(index:number,total:number,localTargetX:number,localTargetZ:number){
  const a=(index/Math.max(1,total))*Math.PI*2+.22;
  const radius=total>6?(index%2===0?.44:.76):total>3?.56:.44;
  const x=localTargetX+Math.sin(a)*radius,z=localTargetZ+Math.cos(a)*radius;
  return {x,z,yaw:Math.atan2(localTargetX-x,localTargetZ-z)};
}
