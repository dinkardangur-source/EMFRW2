import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MONSTER_TYPES, type MonsterType } from './types';

type Mat = (key: string, options: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
const sphere = new THREE.SphereGeometry(1, 12, 9);
const rock = new THREE.IcosahedronGeometry(1, 1);
const cone = new THREE.ConeGeometry(1, 1, 7);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);

function shape(parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x:number,y:number,z:number, sx:number,sy:number,sz:number) {
  const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;
}
function limb(parent:THREE.Group, mat:THREE.Material, a:THREE.Vector3Tuple,b:THREE.Vector3Tuple,r:number) {
  const p=new THREE.Vector3(...a), d=new THREE.Vector3(...b).sub(p), midpoint=p.clone().addScaledVector(d,.5);
  const m=shape(parent,cylinder,mat,midpoint.x,midpoint.y,midpoint.z,r,d.length(),r);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;
}
function pivot(parent:THREE.Group,name:string,x:number,y:number,z:number) {
  const p=new THREE.Group();p.name=name;p.position.set(x,y,z);parent.add(p);return p;
}
/** Bake rigid parts per material per joint; animated joints stay independent. */
function batch(group:THREE.Group) {
  const bins=new Map<THREE.Material,THREE.BufferGeometry[]>();
  for(const child of [...group.children]){
    if(child instanceof THREE.Group){batch(child);continue;}
    if(!(child instanceof THREE.Mesh)||Array.isArray(child.material))continue;
    child.updateMatrix();
    const geo=(child.geometry.index?child.geometry.toNonIndexed():child.geometry.clone()).applyMatrix4(child.matrix);
    const bin=bins.get(child.material)??[];bin.push(geo);bins.set(child.material,bin);group.remove(child);
  }
  for(const [material,geometries] of bins){
    const combined=mergeGeometries(geometries);
    geometries.forEach(g=>g.dispose());
    if(combined){const mesh=new THREE.Mesh(combined,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}
  }
}
export function makeMonsterTemplate(type:Exclude<MonsterType,'dragon'>,mat:Mat):THREE.Group {
  const root=new THREE.Group(), body=pivot(root,'bodyGroup',0,0,0);
  const color=MONSTER_TYPES[type].color;
  const eye=mat('mEyeAmber',{color:0xffbb43,emissive:0xcf5b12,emissiveIntensity:.85,roughness:.3});
  const pupil=mat('mPupil',{color:0x17150d,roughness:.25});
  const bone=mat('monsterBone',{color:0xcfc0a5,roughness:.75});
  const leather=mat('monsterLeather',{color:0x604632,roughness:.91});
  const steel=mat('monsterSteel',{color:0x7d8282,metalness:.65,roughness:.57});
  const wood=mat('monsterTimber',{color:0x6c462c,roughness:.93});
  const e=(p:THREE.Group,m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>shape(p,sphere,m,x,y,z,sx,sy,sz);
  const r=(p:THREE.Group,m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>shape(p,rock,m,x,y,z,sx,sy,sz);
  if(type==='slime'){
    const gel=mat('monsterGel',{color:0x56b85b,roughness:.18,metalness:.08});
    const inner=mat('monsterGelDark',{color:0x315d36,roughness:.32});
    e(body,gel,0,.29,0,.47,.31,.43);
    for(let i=0;i<5;i++){const a=i*2.399;e(body,gel,Math.sin(a)*.30,.13,Math.cos(a)*.28,.19,.13,.17);}
    for(const side of [-1,1]){
      e(body,inner,side*.145,.34,.36,.092,.105,.05);
      e(body,eye,side*.145,.35,.40,.058,.064,.028);
      e(body,pupil,side*.145,.35,.426,.025,.045,.012);
    }
    e(body,inner,0,.20,.399,.11,.032,.025);
  } else if(type==='goblin'||type==='orc'){
    const skin=mat('monsterSkin_'+type,{color,roughness:.83});
    const shade=mat('monsterSkinShade_'+type,{color:new THREE.Color(color).multiplyScalar(.65),roughness:.92});
    const orc=type==='orc';
    const bulk=orc?1.22:1;
    e(body,skin,0,.58,0,.23*bulk,.31,.16*bulk);
    e(body,leather,0,.53,.01,.25*bulk,.20,.18*bulk);
    e(body,steel,0,.43,.174,.085,.05,.026);
    for(const side of [-1,1]){
      const leg=pivot(body,side<0?'legL':'legR',side*.135*bulk,.39,0);
      e(leg,leather,0,-.10,0,.108*bulk,.17,.10);
      e(leg,skin,0,-.25,0,.088,.12,.08);
      e(leg,leather,0,-.34,.07,.106,.078,.15);
      const arm=pivot(body,side<0?'armL':'armR',side*.24*bulk,.70,.02);
      e(arm,skin,side*.05,-.09,0,.105*bulk,.18,.10);
      e(arm,shade,side*.08,-.27,.045,.089*bulk,.14,.09);
      e(arm,skin,side*.08,-.38,.075,.09,.09,.095);
      if(orc)e(arm,steel,side*.03,-.015,0,.143,.10,.13);
      if(side>0){
        const weapon=pivot(arm,'weaponPivot',side*.08,-.36,.09);
        limb(weapon,wood,[0,-.12,0],[0,.48,.075],.048);
        e(weapon,wood,0,.43,.075,orc?.13:.10,.16,.10);
        if(orc)for(let j=0;j<3;j++)shape(weapon,cone,steel,Math.cos(j*2.1)*.12,.45,Math.sin(j*2.1)*.10,.048,.13,.048).rotation.z=j*2.1;
      }
    }
    e(body,skin,0,.91,.035,.19*bulk,.18,.16*bulk);
    e(body,shade,0,.84,.125,.16*bulk,.08,.13);
    e(body,skin,0,.91,.19,.058,.064,.065);
    for(const side of [-1,1]){
      const ear=shape(body,cone,skin,side*.20*bulk,.93,0,.07,.23,.065);ear.rotation.z=-side*1.18;
      e(body,shade,side*.09,.96,.158*bulk,.078,.044,.065);
      e(body,eye,side*.09,.944,.19*bulk,.038,.027,.018);
      e(body,pupil,side*.09,.944,.206*bulk,.013,.022,.008);
      if(orc)shape(body,cone,bone,side*.105,.83,.238,.035,.13,.035).rotation.z=-side*.23;
    }
    if(orc)e(body,steel,0,1.035,0,.19,.10,.17);
  } else if(type==='skeleton'){
    const aura=mat('skelEye',{color:0x84f1ff,emissive:0x00b4d8,emissiveIntensity:1.1,roughness:.5});
    limb(body,bone,[0,.37,0],[0,.82,0],.048);
    e(body,bone,0,.38,0,.16,.09,.12);
    for(let j=0;j<5;j++){
      const y=.49+j*.06, width=.16-Math.abs(j-2)*.013;
      for(const s of [-1,1]){
        limb(body,bone,[0,y,-.025],[s*width,y-.012,.02],.025);
        limb(body,bone,[s*width,y-.012,.02],[s*width*.68,y-.035,.13],.025);
      }
    }
    e(body,bone,0,.91,.02,.16,.16,.145);
    e(body,bone,0,.81,.075,.11,.07,.11);
    for(const s of [-1,1]){
      e(body,pupil,s*.069,.94,.145,.058,.062,.035);e(body,aura,s*.069,.94,.17,.027,.031,.017);
      const leg=pivot(body,s<0?'legL':'legR',s*.10,.38,0);
      limb(leg,bone,[0,0,0],[s*.015,-.17,0],.039);e(leg,bone,s*.015,-.17,0,.05,.05,.05);
      limb(leg,bone,[s*.015,-.18,0],[0,-.34,.025],.026);e(leg,bone,0,-.35,.07,.057,.035,.105);
      const arm=pivot(body,s<0?'armL':'armR',s*.20,.74,0);
      limb(arm,bone,[0,0,0],[s*.045,-.20,0],.04);limb(arm,bone,[s*.045,-.20,0],[s*.03,-.34,.08],.029);
      e(arm,bone,s*.03,-.34,.08,.048,.05,.055);
      if(s>0){
        const w=pivot(arm,'weaponPivot',s*.03,-.34,.08);
        limb(w,steel,[0,.03,0],[0,.59,.04],.036);limb(w,leather,[-.10,.02,0],[.10,.02,0],.025);
      }else{const shield=shape(arm,cylinder,leather,-.04,-.24,.15,.15,.065,.15);shield.rotation.x=Math.PI/2;e(arm,steel,-.04,-.24,.20,.075,.075,.028);}
    }
  } else {
    const yeti=type==='yeti';
    const hide=mat(yeti?'monsterFur':'monsterRock',{color:yeti?0xcbd7d9:0x777e83,roughness:.96,flatShading:!yeti});
    const accent=mat(yeti?'monsterSkinFrost':'monsterRockDark',{color:yeti?0x607f8d:0x41464c,roughness:.88});
    const glow=mat(yeti?'monsterFrost':'golemCore',{color:yeti?0x8deaff:0xffb22e,emissive:yeti?0x357eaa:0xf66c14,emissiveIntensity:1.1,roughness:.47});
    const mass=yeti?e:r;
    mass(body,hide,0,.72,0,.39,.44,.32);
    mass(body,accent,0,.69,.245,.285,.30,.09);
    mass(body,hide,0,1.14,.05,.25,.23,.24);
    mass(body,accent,0,1.13,.215,.18,.15,.10);
    for(const s of [-1,1]){
      e(body,glow,s*.09,1.18,.302,.045,.038,.021);
      const leg=pivot(body,s<0?'legL':'legR',s*.19,.43,0);
      mass(leg,hide,0,-.10,0,.16,.21,.16);mass(leg,accent,0,-.32,.07,.19,.13,.23);
      const arm=pivot(body,s<0?'armL':'armR',s*.40,.92,.01);
      mass(arm,hide,s*.06,-.10,0,.22,.25,.20);
      mass(arm,hide,s*.10,-.37,.03,.18,.22,.18);
      mass(arm,accent,s*.10,-.55,.055,.18,.16,.16);
      for(let j=0;j<4;j++){
        if(yeti){const f=shape(arm,cone,hide,s*(.14+j*.012),-.12-j*.105,.16,.095,.20,.075);f.rotation.z=s*.34;}
        else mass(arm,hide,s*.15,-.06-j*.135,.12,.15,.10,.12);
      }
    }
    if(yeti){
      for(let j=0;j<9;j++){const a=j*2.4;const tuft=shape(body,cone,hide,Math.sin(a)*.29,.87-(j%3)*.16,Math.cos(a)*.25,.12,.26,.10);tuft.rotation.z=Math.sin(a)*.45;}
    }else{
      r(body,glow,0,.72,.33,.13,.16,.07);
      for(let j=0;j<5;j++){const a=j*2.399;r(body,hide,Math.sin(a)*.28,.58+(j%3)*.20,Math.cos(a)*.25,.18,.19,.14);}
    }
  }
  batch(root);
  return root;
}
export function cloneMonsterTemplate(template:THREE.Group):THREE.Group {
  const root=template.clone(true);
  root.traverse(node=>{if(node.name) root.userData[node.name]=node;});
  return root;
}
