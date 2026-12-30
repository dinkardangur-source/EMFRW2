import * as THREE from 'three';
import { hash2 } from './terrain';
import { createSurfaceTextures } from './surfaceTextures';

const peaks: Array<[number, number, number, number]> = [
  [-67,-56,32,24],[-24,-76,38,30],[28,-69,34,26],[69,-42,30,23],
  [-77,6,33,21],[75,19,31,20],[-60,62,31,18],[51,71,38,27],
];
const mix = THREE.MathUtils.lerp;
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x,a,b);
function noise(x: number, z: number, seed: number): number {
  const i=Math.floor(x), j=Math.floor(z), a=smooth(0,1,x-i), b=smooth(0,1,z-j);
  return mix(mix(hash2(i,j,seed),hash2(i+1,j,seed),a),mix(hash2(i,j+1,seed),hash2(i+1,j+1,seed),a),b);
}
/** Smooth valley safe zone around the entire rotated fortress and causeway. */
export function highlandHeight(x: number, z: number): number {
  const distance = Math.hypot(x,z);
  const mask = smooth(35, 54, distance);
  if(mask===0) return -0.14;
  let mountain=0;
  for(const [px,pz,r,h] of peaks){
    const d=Math.hypot(x-px,z-pz)/r;
    const weight=Math.max(0,1-d);
    mountain+=h*Math.pow(weight,1.28);
  }
  const folds=(noise(x*.095,z*.095,1205)-.5)*3.3 + (noise(x*.22,z*.22,804)-.5)*1.6;
  const ridge = 4 * noise(x*.032,z*.032,271);
  return -0.14 + mask*Math.max(0.2, mountain+ridge+folds);
}
export function createHighlandTerrain(): {mesh: THREE.Mesh; texture: THREE.Texture; bump: THREE.Texture} {
  const geo=new THREE.PlaneGeometry(200,200,100,100);
  geo.rotateX(-Math.PI/2);
  const positions=geo.getAttribute('position');
  const colors:number[]=[];
  const grass=new THREE.Color(0x4b6134), meadow=new THREE.Color(0x74834b), pine=new THREE.Color(0x3a4f31), rock=new THREE.Color(0x77736b), snow=new THREE.Color(0xd1d9d7), shade=new THREE.Color();
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i), z=positions.getZ(i), h=highlandHeight(x,z);
    positions.setY(i,h);
    const variation=noise(x*.17,z*.17,12);
    const slope=Math.hypot(highlandHeight(x+.7,z)-highlandHeight(x-.7,z),highlandHeight(x,z+.7)-highlandHeight(x,z-.7))/1.4;
    shade.copy(grass).lerp(meadow,variation*.72);
    shade.lerp(pine,smooth(3,10,h)*.66);
    shade.lerp(rock,Math.max(smooth(.40,1.2,slope)*.87,smooth(11,20,h)*.8));
    shade.lerp(snow,smooth(18.5,26,h)*(.8+variation*.2));
    colors.push(shade.r,shade.g,shade.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  const { color: texture,bump } = createSurfaceTextures('soil');
  texture.repeat.set(36,36); bump.repeat.set(36,36);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,map:texture,bumpMap:bump,bumpScale:.08, roughness:.98,metalness:0});
  const mesh=new THREE.Mesh(geo,mat);mesh.receiveShadow=true;mesh.name='Himalayan highland terrain';
  return {mesh,texture,bump};
}
/** Dense silhouettes of distant Himalayan conifers, 2 instanced draws for the entire forest. */
export function createHighlandForest(): {group: THREE.Group; meshes: THREE.InstancedMesh[]} {
  const capacity=160;
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.055,.095,1,6),new THREE.MeshStandardMaterial({color:0x76533a, roughness:.95}),capacity);
  // Individual branch whorls in one geometry, with varying widths and angles.
  const crownGeo=new THREE.BufferGeometry(); const vertices:number[]=[], normals:number[]=[], colors:number[]=[];
  const shades=[new THREE.Color(0x153e26),new THREE.Color(0x255437),new THREE.Color(0x356144)];
  for(let layer=0;layer<5;layer++){
    const cone=new THREE.ConeGeometry(.53-layer*.083,.67,9,1);
    cone.translate(0,.68+layer*.285,0);cone.rotateY(layer*.39);
    const non=cone.toNonIndexed(), p=non.getAttribute('position'), n=non.getAttribute('normal');
    for(let i=0;i<p.count;i++){
      vertices.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));
      const c=shades[(layer+(i%9===0?1:0))%3]; colors.push(c.r,c.g,c.b);
    }
    cone.dispose();non.dispose();
  }
  crownGeo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));crownGeo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));crownGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const crowns=new THREE.InstancedMesh(crownGeo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93}),capacity);
  const temp=new THREE.Object3D();let k=0;
  for(let i=0;i<capacity*3&&k<capacity;i++){
    const a=hash2(i,19,604)*Math.PI*2, r=39+hash2(i,71,816)*42;
    const x=Math.sin(a)*r,z=Math.cos(a)*r,h=highlandHeight(x,z);
    if(h>14||noise(x*.09,z*.09,555)<.42)continue;
    // Do not block south approach corridors; forest is purely decorative.
    const scale=.9+hash2(i,13,777)*1.65;
    temp.position.set(x,h+scale*.48,z);temp.rotation.set(0,a,0);temp.scale.set(scale,scale,scale);temp.updateMatrix();trunk.setMatrixAt(k,temp.matrix);
    temp.position.set(x,h,z);temp.updateMatrix();crowns.setMatrixAt(k,temp.matrix);k++;
  }
  trunk.count=crowns.count=k;trunk.instanceMatrix.needsUpdate=crowns.instanceMatrix.needsUpdate=true;
  trunk.computeBoundingSphere();crowns.computeBoundingSphere();trunk.receiveShadow=crowns.receiveShadow=true;
  const group=new THREE.Group();group.add(trunk,crowns);return {group,meshes:[trunk,crowns]};
}
