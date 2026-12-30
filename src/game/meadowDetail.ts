import * as THREE from 'three';
import { hash2 } from './terrain';

const MAX=430;
/** One batched, deterministic layer of subtle grass clumps. No collisions or game-state changes. */
export class MeadowDetail {
  readonly mesh:THREE.InstancedMesh;
  private time={value:0};
  private matrix=new THREE.Object3D();
  private tint=new THREE.Color();
  private leafTint=new THREE.Color(0x9da66f);
  constructor(){
    const vertices:number[]=[],colors:number[]=[];
    for(let i=0;i<6;i++){
      const a=i*2.399, x=Math.sin(a)*.045,z=Math.cos(a)*.045;
      const width=.022+(i%3)*.006,h=.11+(i%4)*.028;
      const dx=Math.cos(a)*width,dz=-Math.sin(a)*width;
      vertices.push(x-dx,0,z-dz,x+dx,0,z+dz,x+Math.sin(a)*.075,h,z+Math.cos(a)*.075);
      colors.push(.46,.53,.29,.46,.53,.29,.80,.87,.56);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color:0x55733a,vertexColors:true,side:THREE.DoubleSide,roughness:1});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.meadowTime=this.time;
      shader.vertexShader='uniform float meadowTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
        float phase = dot(instanceMatrix[3].xz, vec2(.62,.41));
        transformed.x += sin(meadowTime * 1.7 + phase) * transformed.y * .27;
        transformed.z += cos(meadowTime * 1.3 + phase) * transformed.y * .12;
      #endif`);
    };
    this.mesh=new THREE.InstancedMesh(geo,mat,MAX);this.mesh.frustumCulled=false;
    this.mesh.count=0;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0,this.tint.set(0xffffff));this.mesh.name='Wind animated meadow detail';
  }
  update(time:number){this.time.value=time;}
  populate(cx:number,cz:number,seed:number,limit:number,allowed:(x:number,z:number)=>boolean){
    let count=0;
    const radius=19;
    // Hash at integer world tile coordinates so panning never changes an existing tuft.
    for(let z=Math.floor(cz)-radius;z<=Math.floor(cz)+radius;z++)for(let x=Math.floor(cx)-radius;x<=Math.floor(cx)+radius;x++){
      if(count>=Math.min(MAX,limit)||Math.hypot(x-cx,z-cz)>radius||hash2(x,z,seed+391)>.92*limit/(Math.PI*radius*radius)||!allowed(x,z))continue;
      const jitterX=.18+hash2(x,z,seed+528)*.64,jitterZ=.18+hash2(x,z,seed+663)*.64;
      this.matrix.position.set(x+jitterX,.012,z+jitterZ);
      this.matrix.rotation.y=hash2(x,z,seed+789)*Math.PI*2;
      this.matrix.scale.setScalar(.75+hash2(x,z,seed+284)*.58);
      this.matrix.updateMatrix();this.mesh.setMatrixAt(count,this.matrix.matrix);
      this.tint.set(0xffffff).lerp(this.leafTint,hash2(x,z,seed+631)*.5);
      this.mesh.setColorAt(count,this.tint);count++;
    }
    this.mesh.count=count;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
  }
  dispose(){this.mesh.geometry.dispose();(this.mesh.material as THREE.Material).dispose();this.mesh.dispose();}
}
