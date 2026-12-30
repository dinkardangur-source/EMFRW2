import * as THREE from 'three';
export interface GroundAnchor { x:number; z:number; rx:number; rz:number; y?:number }
/** Low-cost contact shading on every graphics tier, even GPUs that disable dynamic shadows. */
export class GroundingShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly tex: THREE.CanvasTexture;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly transform=new THREE.Object3D();
  constructor(private readonly capacity=512){
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d')!; const g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(19,16,12,.8)');g.addColorStop(.35,'rgba(19,16,12,.55)');g.addColorStop(.72,'rgba(19,16,12,.20)');g.addColorStop(1,'rgba(19,16,12,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    this.tex=new THREE.CanvasTexture(canvas);this.tex.colorSpace=THREE.SRGBColorSpace;
    this.mat=new THREE.MeshBasicMaterial({map:this.tex,transparent:true,depthWrite:false,opacity:.64,polygonOffset:true,polygonOffsetFactor:-1});
    const geo=new THREE.PlaneGeometry(2,2);geo.rotateX(-Math.PI/2);
    this.mesh=new THREE.InstancedMesh(geo,this.mat,capacity);this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.renderOrder=1;
  }
  setOpacity(value:number){this.mat.opacity=value;}
  setAnchors(items:GroundAnchor[]){
    this.mesh.count=Math.min(items.length,this.capacity);
    for(let i=0;i<this.mesh.count;i++){
      const p=items[i];this.transform.position.set(p.x,p.y??.018,p.z);this.transform.scale.set(p.rx,1,p.rz);this.transform.updateMatrix();this.mesh.setMatrixAt(i,this.transform.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
  }
  dispose(){this.mesh.geometry.dispose();this.mat.dispose();this.tex.dispose();this.mesh.dispose();}
}
