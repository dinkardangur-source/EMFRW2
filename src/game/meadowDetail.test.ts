import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';import { MeadowDetail } from './meadowDetail';
test('meadow is deterministic, bounded and excludes blocked tiles',()=>{
 const meadow=new MeadowDetail(),matrix=new THREE.Matrix4(),p=new THREE.Vector3();
 const allowed=(x:number,z:number)=>x%2===0;
 meadow.populate(1024,1024,20,150,allowed);const count=meadow.mesh.count;assert.ok(count>0&&count<=150);
 const before=Array.from(meadow.mesh.instanceMatrix.array.slice(0,count*16));
 for(let i=0;i<count;i++){meadow.mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);assert.ok(allowed(Math.floor(p.x),Math.floor(p.z)));}
 meadow.populate(1024,1024,20,150,allowed);assert.deepEqual(Array.from(meadow.mesh.instanceMatrix.array.slice(0,count*16)),before);
 meadow.dispose();
});
