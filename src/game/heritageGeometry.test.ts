import test from 'node:test';import assert from 'node:assert/strict';
import {heritageRoofGeometry,canopyGeometry} from './heritageGeometry';
test('curved roof keeps specified footprint and height with indexed UVs',()=>{
 const g=heritageRoofGeometry(2.4,2,0.8,.45,.13);const p=g.getAttribute('position');const b=g.boundingBox!;
 assert.ok(p.count>100&&g.index!.count>100);assert.equal(p.count,g.getAttribute('uv').count);
 assert.ok(Math.abs(b.max.x-1.2)<1e-6&&Math.abs(b.max.z-1)<1e-6);assert.ok(Math.abs(b.max.y-.8)<1e-6);g.dispose();
});
test('organic canopy vertices differ in radial distance without enlarging the asset excessively',()=>{
 const g=canopyGeometry(.5,2),p=g.getAttribute('position');let min=Infinity,max=0;
 for(let i=0;i<p.count;i++){const r=Math.hypot(p.getX(i),p.getY(i),p.getZ(i));min=Math.min(min,r);max=Math.max(max,r);}
 assert.ok(max-min>.04&&max<.7&&min>.3);assert.equal(p.count,g.getAttribute('color').count);g.dispose();
});
