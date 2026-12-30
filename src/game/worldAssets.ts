import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heritageRoofGeometry } from './heritageGeometry';
import type { BuildingType } from './types';

export type AssetMaterial = (name:string,options:THREE.MeshStandardMaterialParameters)=>THREE.MeshStandardMaterial;
type Material=THREE.Material;
const UP=new THREE.Vector3(0,1,0);
const rnd=(n:number)=>{const x=Math.sin(n*127.1+313.7)*43758.5453;return x-Math.floor(x);};
const BOX=new THREE.BoxGeometry(1,1,1),BALL=new THREE.SphereGeometry(1,9,6),TUBE=new THREE.CylinderGeometry(1,1,1,8),
  TAPER=new THREE.CylinderGeometry(.62,1,1,9),CONE=new THREE.ConeGeometry(1,1,7);
function shapeGeo(phase:number,detail=1){
  const g=new THREE.IcosahedronGeometry(1,detail),p=g.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const r=1+.12*Math.sin(x*7+phase)*Math.cos(z*5-phase)+.07*Math.cos(y*11+x*3);
    p.setXYZ(i,x*r,y*r,z*r);
  }
  g.computeVertexNormals();return g;
}
const ROCKS=[shapeGeo(1),shapeGeo(5),shapeGeo(9)];
/** A reusable low draw-call mesh builder. Each unique material has one rigid mesh. */
class Parts {
  private bins=new Map<Material,THREE.BufferGeometry[]>();
  private obj=new THREE.Object3D();
  at(geo:THREE.BufferGeometry,material:Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,ry=0,rz=0){
    this.obj.position.set(x,y,z);this.obj.scale.set(sx,sy,sz);this.obj.rotation.set(rx,ry,rz);this.obj.updateMatrix();
    const copy=geo.index?geo.toNonIndexed():geo.clone();copy.applyMatrix4(this.obj.matrix);
    const list=this.bins.get(material)??[];list.push(copy);this.bins.set(material,list);
  }
  box(m:Material,x:number,y:number,z:number,w:number,h:number,d:number,ry=0){this.at(BOX,m,x,y,z,w,h,d,0,ry);}
  ball(m:Material,x:number,y:number,z:number,rx:number,ry:number,rz:number){this.at(BALL,m,x,y,z,rx,ry,rz);}
  rock(m:Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,n=0){this.at(ROCKS[n%3],m,x,y,z,sx,sy,sz,0,n*.9,n%2*.22);}
  pole(m:Material,a:THREE.Vector3Tuple,b:THREE.Vector3Tuple,r:number,taper=false){
    const start=new THREE.Vector3(...a),delta=new THREE.Vector3(...b).sub(start);
    this.obj.position.copy(start).addScaledVector(delta,.5);
    this.obj.quaternion.setFromUnitVectors(UP,delta.clone().normalize());
    this.obj.scale.set(r,delta.length(),r);this.obj.updateMatrix();
    const geo=(taper?TAPER:TUBE).toNonIndexed();geo.applyMatrix4(this.obj.matrix);
    const list=this.bins.get(m)??[];list.push(geo);this.bins.set(m,list);
  }
  roof(m:Material,x:number,y:number,z:number,w:number,d:number,h:number,ridge:number){
    const geo=heritageRoofGeometry(w,d,h,ridge,.055*w);
    this.at(geo,m,x,y,z,1,1,1);geo.dispose();
  }
  finish(parent=new THREE.Group()){
    for(const [material,list] of this.bins){
      const geo=mergeGeometries(list);list.forEach(v=>v.dispose());
      if(geo){const mesh=new THREE.Mesh(geo,material);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);}
    }
    this.bins.clear();return parent;
  }
}
function crystal(p:Parts,mat:Material,base:THREE.Vector3Tuple,height:number,r:number,lean=0){
  const [x,y,z]=base,shaftH=height*.68,tipH=height*.32;
  const geo=new THREE.CylinderGeometry(r*.84,r,shaftH,6,1,false);
  p.at(geo,mat,x,y+shaftH*.5,z,1,1,1,0,lean,lean*.12);geo.dispose();
  const tip=new THREE.ConeGeometry(r*.84,tipH,6);
  p.at(tip,mat,x,y+shaftH+tipH*.5,z,1,1,1,0,lean,lean*.12);tip.dispose();
}
function cluster(p:Parts,stem:Material,grain:Material,leaf:Material,x:number,z:number,seed:number){
  const h=.18+rnd(seed)*.10,bend=(rnd(seed+11)-.5)*.05;
  p.pole(stem,[x,.052,z],[x+bend,h,z],.012);
  p.at(TAPER,grain,x+bend,h+.025,z,.024,.091,.024,0,seed*.4,-bend*4);
  for(const s of [-1,1])p.pole(leaf,[x,h*.58,z],[x+s*.045,h*.70,z+.025*s],.009,true);
}
function cropRows(p:Parts,mat:AssetMaterial,x:number,z:number,w:number,d:number,rows=4){
  const earth=mat('assetSoil',{color:0x76553a,roughness:.99}),dark=mat('assetSoilRidge',{color:0x59412c,roughness:1}),
    stems=mat('assetWheatStem',{color:0xa79245,roughness:.9}),grain=mat('assetWheatHeads',{color:0xc7a85b,roughness:.83}),
    leaf=mat('assetWheatLeaf',{color:0x788044,roughness:.96});
  p.box(earth,x,.026,z,w,.05,d);
  for(let r=0;r<rows;r++){
    const xx=x-w*.43+(r+.5)*w*.86/rows;
    p.box(dark,xx,.047,z,w*.67/rows,.045,d*.91);
    for(let c=0;c<5;c++)cluster(p,stems,grain,leaf,xx+(rnd(r*31+c+3)-.5)*.045,z-d*.39+(c+.5)*d*.78/5,r*19+c+3);
  }
}
function stackedLogs(p:Parts,bark:Material,end:Material,x:number,z:number,n=3){
  for(let i=0;i<n;i++){
    const a=x+ (i%2)*.105,d=z+Math.floor(i/2)*.025,y=.06+Math.floor(i/2)*.085;
    p.pole(bark,[a,y,d-.15],[a,y,d+.15],.052);
    p.pole(end,[a,y,d+.149],[a,y,d+.156],.048);
  }
}

export function buildResourceAsset(kind:string,mat:AssetMaterial):THREE.Group {
  const p=new Parts();
  const bark=mat('assetBarkTrunk',{color:0x5b422d,roughness:.98}),wood=mat('assetTimberCut',{color:0xaa8756,roughness:.90});
  const stone=mat('assetStoneWeathered',{color:0x777a73,roughness:.98,flatShading:true}),stoneDark=mat('assetRockDark',{color:0x494e4c,roughness:.99,flatShading:true}),moss=mat('assetFoliageMoss',{color:0x54663c,roughness:.96});
  const soil=mat('assetSoil',{color:0x76553a,roughness:.99});
  if(kind==='oak'){
    const leaves=mat('assetLeafOak',{color:0x3e6037,roughness:.97}),high=mat('assetLeafOakLight',{color:0x5e7847,roughness:.94}),shade=mat('assetLeafOakShade',{color:0x324c2f,roughness:.97});
    p.rock(soil,0,.014,0,.39,.025,.34,2);
    p.pole(bark,[0,.03,0],[.04,.86,-.025],.095,true);
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5;const x=Math.cos(a),z=Math.sin(a);
      p.pole(bark,[0,.14,0],[x*.23,.035,z*.23],.045,true);
      p.pole(bark,[.025,.62,-.015],[x*.30,.96,z*.28],.044,true);
      // Rounded layered crowns, fine asymmetry and smaller leaf clusters.
      for(let j=0;j<2;j++){
        const gg=shapeGeo(i*3+j,1);
        // Smooth radial normals avoid large toy-like flat triangles.
        const pos=gg.getAttribute('position'),norm=gg.getAttribute('normal');
        for(let k=0;k<pos.count;k++){const v=new THREE.Vector3().fromBufferAttribute(pos,k).normalize();norm.setXYZ(k,v.x,v.y,v.z);}
        p.at(gg,j?high:leaves,x*(.29+j*.045),.99+j*.19,z*(.24+j*.035),.26,.22,.28,0,a);
        gg.dispose();
      }
      for(let j=0;j<2;j++){const angle=a+j*.53;p.ball(j%2?high:shade,Math.cos(angle)*.40,1.04+rnd(i*7+j)*.20,Math.sin(angle)*.35,.065,.085,.07);}
    }
    const top=shapeGeo(27,2),pos=top.getAttribute('position'),normal=top.getAttribute('normal');
    for(let i=0;i<pos.count;i++){const n=new THREE.Vector3().fromBufferAttribute(pos,i).normalize();normal.setXYZ(i,n.x,n.y,n.z);}
    p.at(top,high,.03,1.39,-.03,.29,.29,.26);top.dispose();
  }else if(kind==='pine'||kind==='snowpine'){
    const pine=mat('assetPineLeaf',{color:0x31523e,roughness:.97}),tip=mat('assetPineLeafTip',{color:0x5b7551,roughness:.95}),snow=mat('assetSnowStone',{color:0xd6e0dd,roughness:.9});
    p.pole(bark,[0,.02,0],[.025,1.5,0],.082,true);
    for(let row=0;row<6;row++){
      const r=.41-row*.054,y=.47+row*.22;
      for(let i=0;i<7;i++){
        const a=i*2*Math.PI/7+row*.62,x=Math.cos(a)*r,z=Math.sin(a)*r;
        p.pole(bark,[0,y+.16,0],[x,y,z],.019,true);
        const end=kind==='snowpine'?snow:tip;
        p.at(CONE,pine,x*.49,y+.09,z*.49,r*.62,.29,r*.55,0,a,.1);
        p.at(CONE,end,x*.78,y+.12,z*.78,r*.30,.22,r*.29,0,a,.15);
      }
    }
    p.at(CONE,kind==='snowpine'?snow:tip,0,1.71,0,.12,.38,.12);
  }else if(kind==='cactus'){
    const green=mat('assetCactus',{color:0x517747,roughness:.9}),dark=mat('assetCactusDark',{color:0x365c36,roughness:.95});
    p.rock(soil,0,.035,0,.34,.055,.30);
    p.pole(green,[0,.04,0],[0,1.08,0],.105,true);
    for(const side of [-1,1]){
      p.pole(green,[0,.45,0],[side*.19,.56,0],.072,true);p.pole(green,[side*.19,.56,0],[side*.20,.88,0],.063,true);
    }
    for(let j=0;j<7;j++){const a=j*2*Math.PI/7;p.pole(dark,[Math.sin(a)*.09,.1,Math.cos(a)*.09],[Math.sin(a)*.068,.99,Math.cos(a)*.068],.012);}
  }else if(kind==='stone'||kind==='gold'||kind==='crystal'){
    p.rock(soil,0,.028,0,.44,.048,.40,1);
    p.rock(stoneDark,-.14,.15,-.11,.28,.16,.29,2);
    p.rock(stone,0,.26,-.03,.34,.28,.33,0);
    p.rock(stone,.25,.12,.20,.22,.14,.22,1);
    p.rock(stoneDark,-.27,.10,.17,.17,.12,.17,2);
    for(let i=0;i<5;i++){const a=i*2.4;p.rock(i%2?stone:stoneDark,Math.cos(a)*.34,.055,Math.sin(a)*.32,.069,.046,.075,i);}
    if(kind==='stone'){
      p.rock(moss,-.13,.4,-.11,.15,.055,.16,1);
      // Split faces catch the light like stratified slate.
      p.rock(stoneDark,.07,.39,.11,.13,.065,.21,2);
    }else if(kind==='gold'){
      const ore=mat('assetMetalGoldOre',{color:0xc89c44,metalness:.75,roughness:.38});
      for(let i=0;i<9;i++){
        const a=i*1.3,pX=Math.cos(a)*(.13+(i%3)*.04),pZ=Math.sin(a)*.22;
        p.rock(ore,pX,.26+(i%4)*.048,pZ,.073,.064,.054,i);
      }
      p.rock(ore,.02,.50,-.04,.12,.059,.09,2);
    }else{
      const cm=mat('assetCrystalBlue',{color:0x69bcd2,emissive:0x175c74,emissiveIntensity:.38,metalness:.24,roughness:.22});
      const c2=mat('assetCrystalBlueDark',{color:0x3a7ea3,emissive:0x123a61,emissiveIntensity:.18,metalness:.35,roughness:.3});
      crystal(p,cm,[0,.23,-.02],.66,.145,.1);
      for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;crystal(p,i%2?cm:c2,[Math.cos(a)*.22,.12,Math.sin(a)*.22],.28+rnd(i+5)*.19,.084,a);}
    }
  }else if(kind==='berry'){
    const bush=mat('assetLeafBerry',{color:0x426b38,roughness:.96}),bush2=mat('assetLeafBerryLight',{color:0x6e8343,roughness:.94}),fruit=mat('assetBerry',{color:0x9e2c35,roughness:.52});
    for(let i=0;i<6;i++){
      const a=i*2.399,r=.21;const xx=Math.cos(a)*r,zz=Math.sin(a)*r;
      p.pole(bark,[0,.025,0],[xx,.30,zz],.022,true);
      p.ball(i%2?bush:bush2,xx,.27,zz,.19,.17,.18);
      for(let j=0;j<3;j++)p.ball(fruit,xx+.11*Math.cos(j*2+a),.31+rnd(i*7+j)*.09,zz+.11*Math.sin(j*2+a),.035,.035,.035);
    }
    p.ball(bush2,0,.39,0,.20,.18,.21);
  }else if(kind==='wheat'){
    cropRows(p,mat,0,0,.86,.76,4);
    for(const x of [-.42,.42])p.pole(wood,[x,.025,-.4],[x,.21,-.4],.025);
    p.pole(wood,[-.42,.16,-.4],[.42,.16,-.4],.018);
    p.pole(wood,[-.42,.08,-.4],[.42,.08,-.4],.014);
  }
  return p.finish();
}

type BuildingMaterialSet={roof:Material;brick:Material;plaster:Material};
export function buildSettlementAsset(type:BuildingType,mat:AssetMaterial,textures:BuildingMaterialSet):THREE.Group {
  const p=new Parts(),g=new THREE.Group();
  const stone=mat('settlementStone',{color:0x7b817c,roughness:.96}),dark=mat('settlementRockDark',{color:0x454a47,roughness:.98}),
    wood=mat('settlementTimber',{color:0x66422b,roughness:.94}),cut=mat('settlementWoodCut',{color:0xab8455,roughness:.92}),
    bronze=mat('settlementMetalBronze',{color:0xab8a48,metalness:.58,roughness:.5}),
    iron=mat('settlementMetalIron',{color:0x626b69,metalness:.65,roughness:.6}),
    shadow=mat('settlementDarkDoor',{color:0x272521,roughness:.99}),
    cloth=mat('settlementCloth',{color:0x963c30,roughness:.95,side:THREE.DoubleSide}),
    light=mat('settlementLantern',{color:0xe5ac61,emissive:0xa95820,emissiveIntensity:.33,roughness:.56});
  const base=(w=.89,d=.89)=>{p.box(dark,0,.044,0,w,.088,d);p.box(stone,0,.096,0,w*.94,.032,d*.94);};
  const window=(x:number,y:number,z:number,ry=0)=>{p.box(wood,x,y,z,.18,.18,.052,ry);p.box(shadow,x,y,z+.025*Math.cos(ry),.12,.12,.025,ry);p.box(cut,x,y,z+.04*Math.cos(ry),.024,.14,.022,ry);};
  const door=(x:number,y:number,z:number,w=.24,h=.37)=>{p.box(wood,x,y,z,w+.055,h+.06,.064);p.box(shadow,x,y,z+.034,w,h,.024);p.box(cut,x,y,z+.05,.036,h,.022);p.box(bronze,x+.065,y-.05,z+.073,.025,.025,.022);};
  const houseBody=(width:number,depth:number,height:number,centerZ:number,y=.11)=>{p.box(textures.brick,0,y+height*.5,centerZ,width,height,depth);for(const sx of [-1,1])for(const sz of [-1,1])p.box(wood,sx*width*.47,y+height*.5,centerZ+sz*depth*.47,.055,height,.055);p.box(wood,0,y+height,centerZ,width+.055,.055,depth+.055);};
  if(type==='house'||type==='barracks'){
    base();const barr=type==='barracks',h=barr?.64:.53;
    houseBody(.73,.65,h,-.025);
    p.roof(textures.roof,0,.12+h,-.025,.89,.80,barr?.33:.37,.26);
    p.box(wood,0,.1+h,-.025,.88,.043,.79);
    door(0,.27,.316,barr?.25:.20,barr?.40:.32);
    window(-.24,.42,.316);window(.24,.42,.316);
    p.box(stone,0,.075,.405,.33,.09,.13);
    p.box(wood,-.33,.26,.34,.055,.18,.055);p.ball(light,-.33,.35,.38,.034,.045,.034);
    if(barr){
      p.pole(wood,[.39,.11,.34],[.39,1.38,.34],.018);const flag=new THREE.Mesh(new THREE.PlaneGeometry(.29,.18),cloth);
      flag.position.set(.245,1.25,.34);g.add(flag);g.userData.flags=[flag];
      for(const x of [-.31,.31])p.box(wood,x,.19,-.42,.17,.23,.10);
    }else p.box(textures.plaster,-.22,.95,-.20,.105,.27,.105);
  }else if(type==='lumber'){
    base();for(const x of [-.34,.34])for(const z of [-.31,.17])p.pole(wood,[x,.12,z],[x,.60,z],.034);
    p.box(textures.brick,0,.35,-.32,.73,.48,.09);
    p.roof(textures.roof,0,.62,-.06,.88,.69,.27,.28);
    stackedLogs(p,wood,cut,-.28,.23,5);
    const blade=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.029,18),iron);blade.position.set(.26,.28,.29);blade.rotation.z=Math.PI/2;blade.userData.spinX=true;g.add(blade);g.userData.spinner=blade;
    p.box(wood,.25,.17,.26,.33,.13,.28);p.box(cut,.25,.25,.26,.35,.03,.3);
  }else if(type==='mine'){
    base();p.rock(dark,0,.34,-.13,.40,.34,.29,2);p.rock(stone,-.29,.26,-.06,.19,.22,.27,0);p.rock(stone,.28,.26,-.02,.20,.25,.27,1);
    p.box(shadow,0,.29,.25,.30,.38,.06);
    for(const x of [-.20,.20])p.pole(wood,[x,.11,.33],[x,.51,.33],.045);
    p.box(wood,0,.52,.33,.50,.09,.15);p.box(stone,0,.577,.33,.57,.06,.20);
    p.ball(light,.20,.42,.40,.045,.057,.043);
    for(const x of [-.12,.12])p.box(iron,x,.128,.30,.04,.035,.37);
    for(let i=0;i<4;i++)p.box(cut,0,.109,.14+i*.105,.33,.035,.045);
    p.rock(stone,.32,.13,.32,.11,.095,.12,2);
  }else if(type==='farm'){
    cropRows(p,mat,-.22,.02,.45,.78,2);
    p.box(dark,.23,.06,-.16,.33,.12,.44);
    p.box(textures.plaster,.23,.35,-.16,.30,.52,.30);
    p.roof(textures.roof,.23,.61,-.16,.40,.39,.22,.10);
    door(.23,.22,.005,.13,.23);
    const rotor=new THREE.Group();rotor.position.set(.23,.56,.025);
    const parts=new Parts();for(let i=0;i<4;i++){const a=i*Math.PI/2;parts.at(BOX,cut,Math.sin(a)*.17,Math.cos(a)*.17,0,.065,.29,.022,0,0,-a);}
    parts.finish(rotor);g.add(rotor);g.userData.spinner=rotor;
    p.box(wood,.23,.125,.30,.31,.15,.24);
  }else if(type==='watchtower'||type==='crystal_tower'||type==='arcane_tower'){
    base(.81,.81);const tall=type==='watchtower'?1.15:1.30;
    p.at(TAPER,textures.brick,0,.11+tall*.5,0,.33,tall,.33);
    for(const y of [.17,.47,.85,1.23])p.box(stone,0,y,0,.62-y*.16,.075,.62-y*.16);
    door(0,.23,.27,.13,.23);window(0,.85,.25);
    p.box(wood,0,tall+.10,0,.73,.085,.73);
    for(const x of [-.29,.29])for(const z of [-.29,.29])p.pole(wood,[x,tall+.14,z],[x,tall+.53,z],.028);
    for(const side of [-1,1]){p.box(wood,side*.29,tall+.24,0,.038,.05,.60);p.box(wood,0,tall+.24,side*.29,.60,.05,.038);}
    p.roof(textures.roof,0,tall+.52,0,.85,.85,.34,.15);
    if(type!=='watchtower'){
      const color=type==='arcane_tower'?0xa783dd:0x65c4d1,cm=mat('settlementCrystal'+type,{color,metalness:.22,roughness:.2,emissive:color,emissiveIntensity:.38});
      const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.18,0),cm);
      gem.scale.set(.75,1.6,.75);gem.position.y=tall+1.02;g.add(gem);g.userData.floater=gem;g.userData.floaterBaseY=gem.position.y;
      p.box(bronze,0,tall+.85,0,.24,.075,.24);
      if(type==='arcane_tower'){const ring=new THREE.Mesh(new THREE.TorusGeometry(.26,.021,7,20),bronze);ring.position.y=gem.position.y;g.add(ring);g.userData.spinner=ring;}
    }else p.ball(light,0,tall+.37,.24,.06,.07,.06);
  }else if(type==='blue_shrine'){
    base(.88,.88);p.box(textures.brick,0,.17,0,.70,.13,.70);
    for(const x of [-.27,.27])for(const z of [-.27,.27]){p.box(stone,x,.26,z,.13,.16,.13);p.pole(wood,[x,.33,z],[x,.90,z],.038);p.box(bronze,x,.89,z,.10,.05,.10);}
    p.roof(textures.roof,0,.94,0,.85,.85,.34,.15);p.box(bronze,0,1.27,0,.15,.11,.15);
    const cm=mat('settlementCrystalShrine',{color:0x78c9dc,emissive:0x326d88,emissiveIntensity:.55,roughness:.25,metalness:.28});
    const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.15,0),cm);gem.scale.set(.75,1.3,.75);gem.position.y=.60;g.add(gem);g.userData.floater=gem;g.userData.floaterBaseY=.60;
    for(const x of [-.31,.31])p.ball(light,x,.28,.36,.037,.05,.037);
  }else if(type==='wall'){
    p.box(dark,0,.055,0,.99,.11,.49);
    for(let row=0;row<4;row++)for(let i=0;i<3;i++){
      const w=.32;const x=(i-1)*.32; p.box(row%2?stone:textures.brick,x,.17+row*.16,0,w-.014,.15,.37);
    }
    p.box(stone,0,.76,0,1,.11,.48);for(const x of [-.32,.32]){p.box(textures.brick,x,.91,0,.28,.23,.40);p.box(stone,x,1.05,0,.30,.07,.44);}
  }
  return p.finish(g);
}
