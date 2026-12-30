import * as THREE from 'three';
/** A small, genuinely curved Newar-style roof mesh with a flat ridge and swept eaves. */
export function heritageRoofGeometry(width:number, depth:number,height:number,ridge:number,cornerLift:number):THREE.BufferGeometry {
  const pos:number[]=[],uv:number[]=[],indices:number[]=[];
  const corners=[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]];
  const along=10,rows=7;
  for(let face=0;face<4;face++){
    const base=pos.length/3, a=corners[face], b=corners[(face+1)%4];
    for(let row=0;row<=rows;row++)for(let col=0;col<=along;col++){
      const t=row/rows,s=col/along;
      const ex=THREE.MathUtils.lerp(a[0],b[0],s),ez=THREE.MathUtils.lerp(a[1],b[1],s);
      const ridgeX=THREE.MathUtils.clamp(ex,-ridge/2,ridge/2);
      // Tiny finite top ring avoids zero-area vertices while retaining a closed-looking ridge.
      const u=.025+.975*t;
      pos.push(THREE.MathUtils.lerp(ridgeX,ex,u),height*Math.pow(1-t,1.55)+cornerLift*Math.pow(Math.abs(2*s-1),2.3)*t*t,ez*u);
      uv.push(s*Math.max(1,width*.7),t);
    }
    for(let row=0;row<rows;row++)for(let col=0;col<along;col++){
      const a=base+row*(along+1)+col,b=a+1,c=a+along+1,d=c+1;
      indices.push(a,c,b,b,c,d);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;
}
/** Organic canopy geometry with continuous relief rather than flat spheres. */
export function canopyGeometry(radius:number,phase:number):THREE.BufferGeometry {
  const g=new THREE.IcosahedronGeometry(radius,2),p=g.getAttribute('position');
  const colors:number[]=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)/radius,y=p.getY(i)/radius,z=p.getZ(i)/radius;
    const n=Math.sin(x*12+phase)*Math.cos(z*10-phase)*Math.sin(y*9+phase);
    const broad=Math.sin(x*4+z*6+phase)*.09;
    const r=1+n*.13+broad;p.setXYZ(i,p.getX(i)*r,p.getY(i)*r,p.getZ(i)*r);
    const shade=.73+(n+1)*.12 + Math.max(0,y)*.13; colors.push(shade,shade,shade);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}
