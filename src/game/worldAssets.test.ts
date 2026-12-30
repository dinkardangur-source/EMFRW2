import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {buildResourceAsset,buildSettlementAsset,type AssetMaterial} from './worldAssets';
import type {BuildingType} from './types';
const mats=new Map<string,THREE.MeshStandardMaterial>();
const mat:AssetMaterial=(k,opts)=>{let m=mats.get(k);if(!m){m=new THREE.MeshStandardMaterial(opts);mats.set(k,m);}return m;};
test('each resource site retains bounded silhouette, UVs, normals and a small draw-call count',()=>{
 for(const kind of ['oak','pine','snowpine','cactus','stone','gold','crystal','berry','wheat']){
   const g=buildResourceAsset(kind,mat);let meshes=0;
   g.traverse(o=>{if(o instanceof THREE.Mesh){meshes++;assert.ok(o.geometry.attributes.uv.count>0);assert.ok(o.geometry.attributes.normal.count>0);}});
   const sz=new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
   assert.ok(meshes>0&&meshes<=7,`${kind}: ${meshes} draws`);
   assert.ok(sz.x<1.55&&sz.z<1.55&&sz.y<2.2,`${kind} footprint ${sz.toArray()}`);
 }
});
test('settlement structures fit their original tiles and retain distinct animation hooks',()=>{
 const roof=mat('testRoof',{}),brick=mat('testBrick',{}),plaster=mat('testPlaster',{});
 for(const type of ['house','lumber','mine','farm','barracks','watchtower','wall','blue_shrine','crystal_tower','arcane_tower'] as BuildingType[]){
   const g=buildSettlementAsset(type,mat,{roof,brick,plaster});
   let count=0;g.traverse(o=>{if(o instanceof THREE.Mesh){count++;assert.ok(o.geometry.attributes.normal.count>0);}});
   const sz=new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
   assert.ok(count>0&&count<20,`${type} draws ${count}`);assert.ok(sz.x<=1.06&&sz.z<=1.06,`${type} width/depth ${sz.toArray()}`);
   if(['lumber','farm','arcane_tower'].includes(type))assert.ok(g.userData.spinner);
   if(['blue_shrine','crystal_tower','arcane_tower'].includes(type))assert.ok(g.userData.floater);
   if(type==='barracks')assert.equal(g.userData.flags.length,1);
 }
});
