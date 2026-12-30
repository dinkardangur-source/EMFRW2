import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeMonsterTemplate, cloneMonsterTemplate } from './monsterVisuals';
import type { MonsterType } from './types';

test('all land monsters have batched textured geometry and independent animated rigs',()=>{
  const mats=new Map<string,THREE.MeshStandardMaterial>();
  const material=(key:string,opts:THREE.MeshStandardMaterialParameters)=>{
    if(!mats.has(key))mats.set(key,new THREE.MeshStandardMaterial(opts));
    return mats.get(key)!;
  };
  for(const type of ['slime','goblin','orc','skeleton','golem','yeti'] as Exclude<MonsterType,'dragon'>[]){
    const template=makeMonsterTemplate(type,material),a=cloneMonsterTemplate(template),b=cloneMonsterTemplate(template);
    let count=0;
    a.traverse(obj=>{if(obj instanceof THREE.Mesh){count++;assert.ok(obj.geometry.attributes.uv.count>0);assert.ok(obj.geometry.attributes.normal.count>0);}});
    assert.ok(count>0&&count<40,`${type}: ${count} draw calls`);
    assert.notEqual(a.userData.bodyGroup,b.userData.bodyGroup);
    if(type!=='slime'){
      assert.ok(a.userData.legL&&a.userData.legR);
      a.userData.legL.rotation.x=.5;
      assert.equal(Math.abs(b.userData.legL.rotation.x),0);
    }
    const bounds=new THREE.Box3().setFromObject(a);
    assert.ok(bounds.max.y>0.5&&bounds.min.y>-.25);
  }
});
