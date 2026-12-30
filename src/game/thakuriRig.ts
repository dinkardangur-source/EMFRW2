import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createDhaalShieldTexture,
  createDhakaTexture,
  createPickaxeHeadGeometry,
  createSlashArcGeometry,
  createSlashArcTexture,
  getOrCreateMat,
  getOrCreateTex,
  lerpKey,
  makeRng,
} from './magarRig';

export type ThakuriAnimState = 'idle' | 'walk' | 'gallop' | 'attack' | 'rally' | 'defend' | 'mine';

export interface ThakuriRigOptions {
  texCache?: Map<string, THREE.CanvasTexture>;
  matCache?: Map<string, THREE.MeshStandardMaterial>;
  includeSelectionRing?: boolean;
}

interface HorseLegRefs {
  upper: THREE.Group;
  lower: THREE.Group;
}

export interface ThakuriRigRefs {
  root: THREE.Group;
  horseBodyGroup: THREE.Group;
  horseNeckGroup: THREE.Group;
  tailPivot: THREE.Group;
  horseLegs: [HorseLegRefs, HorseLegRefs, HorseLegRefs, HorseLegRefs];
  riderGroup: THREE.Group;
  riderTorso: THREE.Group;
  capeMesh: THREE.Mesh;
  capeBasePos: Float32Array;
  rightArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  saberGroup: THREE.Group;
  rallyFlagGroup: THREE.Group;
  rallyBannerMesh: THREE.Mesh;
  rallyBannerBasePos: Float32Array;
  shieldGroup: THREE.Group;
  pickaxeGroup: THREE.Group;
  slashArcMesh: THREE.Mesh;
  slashArcMat: THREE.MeshBasicMaterial;
  // Runtime animation state
  prevMinePhase: number;
  mineImpactFired: boolean;
  prevAttackPhase: number;
  prevHoofPhase: number;
}

export interface ThakuriPoseOptions {
  strideAngle?: number;
  attackProgress?: number;
  mineProgress?: number;
  enableSlashVfx?: boolean;
  recoil?: boolean;
  contactFrame?: boolean;
}

export interface ThakuriPoseResult {
  mineImpactTriggered: boolean;
  attackHitFrame: boolean;
  hoofDustPulse: boolean;
  attackPhase: number;
  minePhase: number;
}

/** Rich crimson, antique gold & black embroidered Nepalese horse caparison blanket texture */
export function createCaparisonTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(9127);

  ctx.fillStyle = '#991b22';
  ctx.fillRect(0, 0, size, size);

  // Dark inner embroidered panel
  ctx.fillStyle = '#252630';
  ctx.fillRect(26, 26, size - 52, size - 52);

  // Gold borders
  ctx.strokeStyle = '#e5b84f';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, size - 64, size - 64);

  // Ornate center mandala rosette
  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = '#e6bd5c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? '#dfb14d' : '#c02d34';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32, 16, 8, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f2d482';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < size; i += 3) {
    ctx.fillStyle = `rgba(255,230,170,${rnd() * 0.04})`;
    ctx.fillRect(0, i, size, 1);
  }

  return new THREE.CanvasTexture(c);
}

/** Iconic Nepalese double-pennant flag texture (crimson field, deep blue border, white moon & sun) */
export function createNepalFlagTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Blue outer double-triangle border
  ctx.fillStyle = '#18367a';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.88, h * 0.42);
  ctx.lineTo(w * 0.34, h * 0.42);
  ctx.lineTo(w * 0.96, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Crimson inner double-triangle field
  ctx.fillStyle = '#c81d34';
  ctx.beginPath();
  ctx.moveTo(14, 18);
  ctx.lineTo(w * 0.72, h * 0.36);
  ctx.lineTo(w * 0.22, h * 0.36);
  ctx.lineTo(w * 0.8, h - 14);
  ctx.lineTo(14, h - 14);
  ctx.closePath();
  ctx.fill();

  // Upper white crescent moon emblem
  ctx.fillStyle = '#f8f9fc';
  ctx.beginPath();
  ctx.arc(72, 108, 22, 0.15 * Math.PI, 0.85 * Math.PI, false);
  ctx.quadraticCurveTo(72, 114, 72 - 19, 118);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(72, 100, 10, 0, Math.PI * 2);
  ctx.fill();

  // Lower white 12-ray sun emblem
  const sx = 82;
  const sy = 232;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const r = i % 2 === 0 ? 32 : 17;
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const px = sx + Math.cos(a) * r;
    const py = sy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

/** Dark charcoal brocade vest with crimson/gold embroidery & central medallion */
function createThakuriVestTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#25262e';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#dfb14d';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.strokeStyle = '#9e2128';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Brocade gold rosettes
  for (const [x, y] of [[32, 34], [96, 34], [32, 92], [96, 92]]) {
    ctx.fillStyle = '#c89d42';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e5bc5b';
  ctx.beginPath();
  ctx.arc(64, 62, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8222a';
  ctx.beginPath();
  ctx.arc(64, 62, 6, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

/** Determined Thakuri rider face with styled dark mustache */
function createThakuriFaceTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#c88d62');
  bg.addColorStop(0.55, '#d49a6e');
  bg.addColorStop(1, '#b57b52');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#201511';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(22, 42);
  ctx.lineTo(52, 48);
  ctx.moveTo(106, 42);
  ctx.lineTo(76, 48);
  ctx.stroke();

  for (const ex of [39, 89]) {
    ctx.fillStyle = '#f4efea';
    ctx.beginPath();
    ctx.ellipse(ex, 57, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#21150f';
    ctx.beginPath();
    ctx.arc(ex, 57, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex - 1.4, 55.2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nose shadow
  ctx.strokeStyle = 'rgba(110, 62, 36, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.lineTo(64, 77);
  ctx.stroke();

  // Styled noble mustache
  ctx.fillStyle = '#1f1613';
  ctx.beginPath();
  ctx.moveTo(64, 82);
  ctx.quadraticCurveTo(44, 78, 34, 92);
  ctx.quadraticCurveTo(48, 92, 64, 87);
  ctx.quadraticCurveTo(80, 92, 94, 92);
  ctx.quadraticCurveTo(84, 78, 64, 82);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

/** Curved steel Talwar cavalry saber blade geometry */
function createTalwarBladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.02, 0.16, 0.08, 0.34, 0.18, 0.52);
  shape.bezierCurveTo(0.24, 0.62, 0.31, 0.69, 0.34, 0.72);
  shape.bezierCurveTo(0.26, 0.61, 0.17, 0.46, 0.1, 0.28);
  shape.bezierCurveTo(0.05, 0.16, 0.036, 0.08, 0.034, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.006);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the articulated 3D Thakuri Cavalry rig matching all 7 states on the reference sheet:
 * - Bay-chestnut warhorse with white blaze, white ankle socks, dark mane/tail, crimson/gold caparison & chest harness medallions
 * - 4 articulated legs (upper + lower cannon/hoof joints) flush on ground at y = 0
 * - Rider wearing Dhaka topi, flowing dark hair, mustache, cream daura sleeves w/ gold cuffs, brocade vest, riding boots
 * - Subdivided crimson royal cape that ripples dynamically with movement speed
 * - Swappable gear: Talwar saber (+ circular slash arc), tall Nepalese double-pennant Rally banner, Dhaal shield, Mining Pickaxe
 */
export function buildThakuriCavalryRig(opts: ThakuriRigOptions = {}): ThakuriRigRefs {
  const { texCache, matCache, includeSelectionRing = false } = opts;

  const dhakaTex = getOrCreateTex(texCache, 'magarDhakaTex', createDhakaTexture);
  const caparisonTex = getOrCreateTex(texCache, 'thakuriCaparisonTex', createCaparisonTexture);
  const vestTex = getOrCreateTex(texCache, 'thakuriVestTex', createThakuriVestTexture);
  const faceTex = getOrCreateTex(texCache, 'thakuriFaceTex', createThakuriFaceTexture);
  const nepalFlagTex = getOrCreateTex(texCache, 'thakuriNepalFlagTex', createNepalFlagTexture);
  const shieldTex = getOrCreateTex(texCache, 'magarDhaalTex', createDhaalShieldTexture);
  const slashTex = getOrCreateTex(texCache, 'magarSlashTex', createSlashArcTexture);

  const horseCoat = getOrCreateMat(matCache, 'thakuriHorseCoat', { color: 0x6e391f, roughness: 0.72 });
  const horseSock = getOrCreateMat(matCache, 'thakuriHorseSock', { color: 0xebe3d5, roughness: 0.8 });
  const horseMane = getOrCreateMat(matCache, 'thakuriHorseMane', { color: 0x1e1410, roughness: 0.88 });
  const hoofMat = getOrCreateMat(matCache, 'thakuriHoof', { color: 0x26201c, roughness: 0.56 });
  const leatherMat = getOrCreateMat(matCache, 'magarLeather', { color: 0x4d2c19, roughness: 0.68 });
  const caparisonMat = getOrCreateMat(matCache, 'thakuriCaparison', { map: caparisonTex, roughness: 0.8 });
  const crimsonMat = getOrCreateMat(matCache, 'thakuriCrimson', {
    color: 0xa81f24,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const dauraMat = getOrCreateMat(matCache, 'magarDaura', { color: 0xebe0cf, roughness: 0.86 });
  const vestMat = getOrCreateMat(matCache, 'thakuriVest', { map: vestTex, roughness: 0.74 });
  const topiMat = getOrCreateMat(matCache, 'magarTopi', { map: dhakaTex, roughness: 0.88 });
  const skinMat = getOrCreateMat(matCache, 'magarSkin', { color: 0xc99064, roughness: 0.62 });
  const faceMat = getOrCreateMat(matCache, 'thakuriFace', { map: faceTex, roughness: 0.6 });
  const hairMat = getOrCreateMat(matCache, 'magarHair', { color: 0x1c1513, roughness: 0.88 });
  const bootMat = getOrCreateMat(matCache, 'thakuriBoot', { color: 0x3a2417, roughness: 0.58 });
  const woodMat = getOrCreateMat(matCache, 'magarWood', { color: 0x614027, roughness: 0.82 });
  const shieldWoodMat = getOrCreateMat(matCache, 'magarShieldWood', { map: shieldTex, roughness: 0.74 });
  const steelMat = getOrCreateMat(matCache, 'magarSteel', {
    color: 0xd8e1ec,
    metalness: 0.9,
    roughness: 0.2,
  });
  const ironMat = getOrCreateMat(matCache, 'magarIron', {
    color: 0x7b8590,
    metalness: 0.82,
    roughness: 0.36,
  });
  const brassMat = getOrCreateMat(matCache, 'magarBrass', {
    color: 0xe6ba52,
    metalness: 0.9,
    roughness: 0.22,
  });
  const nepalFlagMat = getOrCreateMat(matCache, 'thakuriNepalFlag', {
    map: nepalFlagTex,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();

  if (includeSelectionRing) {
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.7, 26),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, side: THREE.DoubleSide }),
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.045;
    selRing.visible = false;
    selRing.castShadow = false;
    selRing.receiveShadow = false;
    root.add(selRing);
    root.userData.selRing = selRing;
  }

  // ---------- Horse Body Group (centered around barrel y = 0.74) ----------
  const horseBodyGroup = new THREE.Group();
  root.add(horseBodyGroup);

  // Muscular barrel, chest & rump
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.78, 14), horseCoat);
  barrel.rotation.x = Math.PI / 2;
  barrel.scale.set(0.95, 1, 1.04);
  barrel.position.set(0, 0.72, 0.0);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.255, 12, 10), horseCoat);
  chest.scale.set(0.94, 1.02, 1.05);
  chest.position.set(0, 0.73, 0.34);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), horseCoat);
  rump.scale.set(0.96, 1.0, 1.08);
  rump.position.set(0, 0.73, -0.35);

  // Ornate Crimson & Gold Caparison Saddle Blanket draped over flanks
  const blanketTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.62), caparisonMat);
  blanketTop.position.set(0, 0.94, -0.05);
  const blanketL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.58), caparisonMat);
  blanketL.position.set(-0.245, 0.77, -0.06);
  blanketL.rotation.z = -0.14;
  const blanketR = blanketL.clone();
  blanketR.position.x = 0.245;
  blanketR.rotation.z = 0.14;
  // Red decorative tassels along blanket bottom
  for (let i = -2; i <= 2; i++) {
    for (const sx of [-0.265, 0.265]) {
      const tas = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.072, 6), crimsonMat);
      tas.rotation.x = Math.PI;
      tas.position.set(sx, 0.59, -0.06 + i * 0.12);
      horseBodyGroup.add(tas);
    }
  }

  // Breastplate harness with 3 circular gold boss medallions + red chest tassels
  const harnessArc = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.024, 8, 18, Math.PI), leatherMat);
  harnessArc.rotation.set(Math.PI * 0.44, 0, Math.PI);
  harnessArc.position.set(0, 0.73, 0.36);
  const chestBossC = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.024, 12), brassMat);
  chestBossC.rotation.x = Math.PI / 2;
  chestBossC.position.set(0, 0.69, 0.61);
  for (const sx of [-0.14, 0.14]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 10), brassMat);
    b.rotation.set(Math.PI / 2, 0, sx > 0 ? -0.4 : 0.4);
    b.position.set(sx, 0.72, 0.56);
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 6), crimsonMat);
    t.rotation.x = Math.PI;
    t.position.set(sx, 0.62, 0.56);
    horseBodyGroup.add(b, t);
  }
  const chestTasselC = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.095, 6), crimsonMat);
  chestTasselC.rotation.x = Math.PI;
  chestTasselC.position.set(0, 0.58, 0.61);

  // Leather saddle & stirrups
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.4), leatherMat);
  saddle.position.set(0, 0.96, -0.02);
  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.08), brassMat);
  pommel.position.set(0, 1.02, 0.16);
  const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.08), leatherMat);
  cantle.position.set(0, 1.03, -0.2);

  horseBodyGroup.add(
    barrel,
    chest,
    rump,
    blanketTop,
    blanketL,
    blanketR,
    harnessArc,
    chestBossC,
    chestTasselC,
    saddle,
    pommel,
    cantle,
  );

  // ---------- Horse Neck, Head, White Blaze, Ears & Bridle ----------
  const horseNeckGroup = new THREE.Group();
  horseNeckGroup.position.set(0, 0.84, 0.36);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.175, 0.48, 12), horseCoat);
  neck.position.set(0, 0.2, 0.14);
  neck.rotation.x = 0.58;
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.44, 0.12), horseMane);
  mane.position.set(0, 0.25, 0.05);
  mane.rotation.x = 0.58;

  const skull = new THREE.Mesh(new RoundedBoxGeometry(.18,.18,.26,2,.047), horseCoat);
  skull.position.set(0, 0.42, 0.34);
  skull.rotation.x = 0.26;
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.22, 10), horseCoat);
  muzzle.rotation.x = Math.PI / 2 + 0.34;
  muzzle.position.set(0, 0.35, 0.48);
  // White facial blaze stripe down forehead/muzzle
  const blaze = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.34), horseSock);
  blaze.position.set(0, 0.44, 0.44);
  blaze.rotation.x = 0.42;
  // White nose tip
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 8), horseSock);
  noseTip.position.set(0, 0.32, 0.56);

  // Ears & Forelock
  for (const sx of [-0.065, 0.065]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 6), horseCoat);
    ear.position.set(sx, 0.56, 0.28);
    ear.rotation.x = 0.22;
    horseNeckGroup.add(ear);
  }
  const bridleRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 12), leatherMat);
  bridleRing.position.set(0, 0.35, 0.48);
  bridleRing.rotation.x = 0.3;
  const browBrass = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), brassMat);
  browBrass.position.set(0, 0.5, 0.41);

  // Anatomical horse eyes, muzzle nostrils and raised cheek pieces, attached to the animated head.
  const eyeMat=getOrCreateMat(matCache,'thakuriHorseEye',{color:0x211a15,roughness:.31});
  for(const side of [-1,1]){
    const socket=new THREE.Mesh(new THREE.SphereGeometry(.035,9,7),horseCoat);
    socket.scale.set(.55,.85,1);socket.position.set(side*.083,.447,.405);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.019,8,6),eyeMat);
    eye.position.set(side*.102,.45,.411);eye.scale.set(.55,.86,1);
    const nostril=new THREE.Mesh(new THREE.SphereGeometry(.013,7,6),eyeMat);
    nostril.position.set(side*.055,.334,.557);nostril.scale.set(.6,.8,1);
    horseNeckGroup.add(socket,eye,nostril);
  }
  horseNeckGroup.add(neck, mane, skull, muzzle, blaze, noseTip, bridleRing, browBrass);
  horseBodyGroup.add(horseNeckGroup);

  // ---------- Flowing Tail Pivot ----------
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.79, -0.58);
  const tailMain = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.58, 8), horseMane);
  tailMain.rotation.x = Math.PI + 0.36;
  tailMain.position.set(0, -0.24, -0.1);
  tailPivot.add(tailMain);
  horseBodyGroup.add(tailPivot);

  // ---------- 4 Articulated Horse Legs (Upper y=0.58 -> Lower -0.28 -> Hoof bottom -0.30 => world y=0.0) ----------
  const makeHorseLeg = (sx: number, sz: number): HorseLegRefs => {
    const upper = new THREE.Group();
    upper.position.set(sx, 0.58, sz);
    const uMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.3, 10), horseCoat);
    uMesh.position.y = -0.14;
    upper.add(uMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.28, 0);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.14, 10), horseCoat);
    cannon.position.y = -0.07;
    // White ankle sock matching reference sheet
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.12, 10), horseSock);
    sock.position.y = -0.19;
    // Dark hoof flush at y = -0.30 => world y = 0.0
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.06, 10), hoofMat);
    hoof.position.set(0, -0.27, 0.01);
    lower.add(cannon, sock, hoof);
    upper.add(lower);
    horseBodyGroup.add(upper);
    return { upper, lower };
  };

  const legFL = makeHorseLeg(-0.155, 0.36);
  const legFR = makeHorseLeg(0.155, 0.36);
  const legBL = makeHorseLeg(-0.16, -0.34);
  const legBR = makeHorseLeg(0.16, -0.34);

  // ---------- Mounted Thakuri Rider ----------
  const riderGroup = new THREE.Group();
  riderGroup.position.set(0, 0.99, -0.02);
  horseBodyGroup.add(riderGroup);

  // Rider riding legs & tall dark leather boots straddling horse
  for (const sx of [-0.21, 0.21]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.24, 8), dauraMat);
    thigh.position.set(sx * 0.95, 0.0, 0.08);
    thigh.rotation.set(-0.55, 0, sx > 0 ? 0.38 : -0.38);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.26, 8), bootMat);
    boot.position.set(sx * 1.18, -0.18, 0.12);
    const bootTrim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 6, 10), brassMat);
    bootTrim.rotation.x = Math.PI / 2;
    bootTrim.position.set(sx * 1.18, -0.06, 0.12);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.052, 0.14), bootMat);
    foot.position.set(sx * 1.18, -0.3, 0.15);
    riderGroup.add(thigh, boot, bootTrim, foot);
  }

  const riderTorso = new THREE.Group();
  riderGroup.add(riderTorso);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.12, 10), dauraMat);
  pelvis.position.y = 0.08;
  const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.065, 12), crimsonMat);
  waistBelt.position.y = 0.14;
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.052, 0.025), brassMat);
  beltBuckle.position.set(0, 0.14, 0.132);
  const chestVest = new THREE.Mesh(new RoundedBoxGeometry(.275,.28,.18,1,.024), vestMat);
  chestVest.position.y = 0.28;
  // Crimson scarf wrap around rider collar
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.032, 8, 14), crimsonMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.43, 0.0);

  // Flowing Subdivided Crimson Royal Cape pinned at shoulders
  const capeGeo = new THREE.PlaneGeometry(0.38, 0.56, 6, 10);
  // Shift vertices so top edge sits cleanly at y = 0 (shoulder pin) and hangs down along -Y/-Z
  capeGeo.translate(0, -0.28, 0);
  const capeBasePos = new Float32Array((capeGeo.attributes.position.array as Float32Array).slice());
  const capeMesh = new THREE.Mesh(capeGeo, crimsonMat);
  capeMesh.position.set(0, 0.42, -0.1);
  capeMesh.rotation.x = 0.45;

  // Rider Head, Flowing Dark Hair, Mustache & Dhaka Topi
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.46, 0.0);
  const rNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.06, 8), skinMat);
  rNeck.position.y = 0.02;
  const rHeadMats = [skinMat, skinMat, hairMat, skinMat, faceMat, hairMat];
  const rHead = new THREE.Mesh(new RoundedBoxGeometry(0.175,.19,.175,2,.032), rHeadMats);
  rHead.position.y = 0.125;
  const rNose = new THREE.Mesh(new RoundedBoxGeometry(.024,.044,.024,1,.010), skinMat);
  rNose.position.set(0, 0.115, 0.092);
  const rHairBack = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.21, 0.09), hairMat);
  rHairBack.position.set(0, 0.095, -0.065);
  const rTopi = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.122, 0.124, 12), topiMat);
  rTopi.scale.set(0.95, 1, 1.12);
  rTopi.position.set(0, 0.245, -0.008);
  rTopi.rotation.x = -0.14;
  headGroup.add(rNeck, rHead, rNose, rHairBack, rTopi);

  riderTorso.add(pelvis, waistBelt, beltBuckle, chestVest, scarf, capeMesh, headGroup);

  // ---------- Left Arm (Reins / Carved Dhaal Shield in Defend state) ----------
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.175, 0.39, 0.0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.22, 8), dauraMat);
  lSleeve.position.y = -0.11;
  const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.04, 8), brassMat);
  lCuff.position.y = -0.21;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skinMat);
  lHand.position.y = -0.25;
  leftArmPivot.add(lSleeve, lCuff, lHand);

  // Carved Dhaal Shield (hidden except Defend state)
  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(-0.08, -0.2, 0.12);
  shieldGroup.visible = false;
  const shDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.032, 20), shieldWoodMat);
  shDisc.rotation.x = Math.PI / 2;
  const shRim = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.016, 8, 20), brassMat);
  shRim.position.z = 0.008;
  const shBoss = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.062, 12), steelMat);
  shBoss.rotation.x = Math.PI / 2;
  shBoss.position.z = 0.045;
  shieldGroup.add(shDisc, shRim, shBoss);
  leftArmPivot.add(shieldGroup);
  riderTorso.add(leftArmPivot);

  // ---------- Right Arm (Swaps Talwar Saber / Nepal Rally Flag / Mining Pickaxe) ----------
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.175, 0.39, 0.0);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.14, 8), dauraMat);
  rSleeve.position.y = -0.07;
  rightArmPivot.add(rSleeve);

  const rightElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(0, -0.14, 0);
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.13, 8), dauraMat);
  rFore.position.y = -0.065;
  const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.044, 0.04, 8), brassMat);
  rCuff.position.y = -0.125;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
  rHand.position.y = -0.16;
  rightElbowPivot.add(rFore, rCuff, rHand);
  rightArmPivot.add(rightElbowPivot);

  // 1. Curved Talwar Saber
  const saberGroup = new THREE.Group();
  saberGroup.position.set(0, -0.16, 0.02);
  const sGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.13, 8), woodMat);
  sGrip.rotation.x = Math.PI / 2;
  const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.095, 0.026), brassMat);
  sGuard.position.z = 0.07;
  const sPommel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), brassMat);
  sPommel.position.z = -0.068;
  const sBlade = new THREE.Mesh(createTalwarBladeGeometry(), steelMat);
  sBlade.position.set(0, -0.015, 0.072);
  sBlade.rotation.x = Math.PI / 2 - 0.15;
  saberGroup.add(sGrip, sGuard, sPommel, sBlade);
  rightElbowPivot.add(saberGroup);

  // 2. Tall Nepalese Double-Pennant Rally Banner (Rallying state)
  const rallyFlagGroup = new THREE.Group();
  rallyFlagGroup.position.set(0.02, -0.14, 0.03);
  rallyFlagGroup.visible = false;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.18, 8), woodMat);
  pole.position.y = 0.22;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 6), brassMat);
  finial.position.y = 0.84;
  const flagGeo = new THREE.PlaneGeometry(0.62, 0.64, 10, 8);
  // Pin left edge directly on pole at x = 0
  flagGeo.translate(0.31, 0, 0);
  const rallyBannerBasePos = new Float32Array((flagGeo.attributes.position.array as Float32Array).slice());
  const rallyBannerMesh = new THREE.Mesh(flagGeo, nepalFlagMat);
  rallyBannerMesh.position.set(0.01, 0.44, 0);
  // Face the waving double-pennant emblem squarely toward the 3/4 camera
  rallyBannerMesh.rotation.y = Math.PI * 0.1;
  rallyFlagGroup.add(pole, finial, rallyBannerMesh);
  rightElbowPivot.add(rallyFlagGroup);

  // 3. Horseback Mining Pickaxe (Mining state)
  const pickaxeGroup = new THREE.Group();
  pickaxeGroup.position.set(0, -0.16, 0.02);
  pickaxeGroup.visible = false;
  const pShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.88, 8), woodMat);
  pShaft.rotation.x = Math.PI / 2;
  pShaft.position.z = 0.34;
  const pCollar = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.072), ironMat);
  pCollar.position.z = 0.76;
  const pHead = new THREE.Mesh(createPickaxeHeadGeometry(), ironMat);
  pHead.position.z = 0.76;
  pHead.rotation.x = Math.PI / 2;
  pickaxeGroup.add(pShaft, pCollar, pHead);
  rightElbowPivot.add(pickaxeGroup);

  riderTorso.add(rightArmPivot);

  // ---------- Circular Silver-White Cavalry Slash Arc VFX Ribbon ----------
  const slashArcMat = new THREE.MeshBasicMaterial({
    map: slashTex,
    color: 0xeef7ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const slashArcMesh = new THREE.Mesh(createSlashArcGeometry(), slashArcMat);
  slashArcMesh.position.set(0.18, 1.12, 0.56);
  slashArcMesh.scale.setScalar(1.18);
  slashArcMesh.visible = false;
  horseBodyGroup.add(slashArcMesh);

  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    if (m === slashArcMesh || (includeSelectionRing && m === root.userData.selRing)) {
      m.castShadow = false;
      m.receiveShadow = false;
      return;
    }
    m.castShadow = true;
    m.receiveShadow = true;
  });

  const refs: ThakuriRigRefs = {
    root,
    horseBodyGroup,
    horseNeckGroup,
    tailPivot,
    horseLegs: [legFL, legFR, legBL, legBR],
    riderGroup,
    riderTorso,
    capeMesh,
    capeBasePos,
    rightArmPivot,
    rightElbowPivot,
    leftArmPivot,
    saberGroup,
    rallyFlagGroup,
    rallyBannerMesh,
    rallyBannerBasePos,
    shieldGroup,
    pickaxeGroup,
    slashArcMesh,
    slashArcMat,
    prevMinePhase: 0,
    mineImpactFired: false,
    prevAttackPhase: 0,
    prevHoofPhase: 0,
  };

  root.userData.thakuriRig = refs;
  root.userData.torsoGroup = horseBodyGroup;
  root.userData.weaponPivot = rightArmPivot;
  return refs;
}

/** Updates subdivided cloth mesh vertices for billowing cape or waving Nepalese flag banner */
function waveCape(mesh: THREE.Mesh, base: Float32Array, time: number, intensity: number): void {
  const geo = mesh.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < arr.length; i += 3) {
    const bx = base[i];
    const by = base[i + 1];
    const bz = base[i + 2];
    const factor = Math.min(1, Math.max(0, -by / 0.56));
    const wave = Math.sin(time * (4.5 + intensity * 5.0) - factor * 3.8) * (0.04 + intensity * 0.14) * factor;
    const flutter = Math.cos(time * 7.2 + bx * 5.0) * (0.015 + intensity * 0.03) * factor;
    arr[i] = bx;
    arr[i + 1] = by;
    arr[i + 2] = bz + wave + flutter;
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

function waveBanner(mesh: THREE.Mesh, base: Float32Array, time: number): void {
  const geo = mesh.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < arr.length; i += 3) {
    const bx = base[i];
    const by = base[i + 1];
    const bz = base[i + 2];
    const factor = Math.min(1, Math.max(0, bx / 0.58));
    arr[i] = bx;
    arr[i + 1] = by + Math.sin(time * 3.4 - bx * 4.0) * 0.015 * factor;
    arr[i + 2] = bz + Math.sin(time * 5.2 - bx * 6.5) * 0.068 * factor;
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Updates Thakuri Cavalry pose across all 7 animation states:
 * idle | walk | gallop | attack | rally | defend | mine
 */
export function updateThakuriRigPose(
  refs: ThakuriRigRefs,
  state: ThakuriAnimState,
  time: number,
  dt: number,
  opts: ThakuriPoseOptions = {},
): ThakuriPoseResult {
  const isRally = state === 'rally';
  const isDefend = state === 'defend';
  const isMine = state === 'mine';
  const isAttack = state === 'attack';
  const isGallop = state === 'gallop';
  const isWalk = state === 'walk';

  // Gear swap matching exact reference sheet states
  refs.saberGroup.visible = !isRally && !isMine;
  refs.rallyFlagGroup.visible = isRally;
  refs.shieldGroup.visible = isDefend;
  refs.pickaxeGroup.visible = isMine;

  let bodyY = Math.sin(time * 2.2) * 0.01;
  let bodyPitch = 0;
  let neckPitch = Math.sin(time * 1.8) * 0.04;
  let tailPitch = 0.08 + Math.sin(time * 2.0) * 0.08;
  let capeTilt = 0.35;
  let capeWaveAmp = 0.15;

  let legAngles: [number, number, number, number] = [0, 0, 0, 0];
  let kneeAngles: [number, number, number, number] = [0.06, 0.06, 0.08, 0.08];

  let riderPitch = 0.04;
  let riderY = 0.99;

  let lArmX = -0.58;
  let lArmY = 0.25;
  let lArmZ = 0.1;

  let rArmX = -0.82;
  let rArmY = -0.25;
  let rArmZ = -0.28;
  let rElbowX = -0.4;

  let slashAlpha = 0;
  let slashRotY = 0;
  let slashRotZ = 0;
  let attackHitFrame = false;
  let mineImpactTriggered = false;
  let hoofDustPulse = false;
  let attackPhase = 0;
  let minePhase = 0;

  if (isWalk) {
    const a = opts.strideAngle ?? time * 6.8;
    const s = Math.sin(a);
    const sOff = Math.sin(a + Math.PI);
    bodyY = Math.abs(s) * 0.032;
    bodyPitch = Math.sin(a * 2) * 0.025;
    neckPitch = 0.06 + Math.sin(a * 2) * 0.04;
    tailPitch = 0.22 + Math.abs(s) * 0.12;
    capeTilt = 0.65;
    capeWaveAmp = 0.45;
    legAngles = [s * 0.42, sOff * 0.42, sOff * 0.38, s * 0.38];
    kneeAngles = [
      Math.max(0, Math.cos(a)) * 0.45,
      Math.max(0, -Math.cos(a)) * 0.45,
      Math.max(0, -Math.cos(a)) * 0.38,
      Math.max(0, Math.cos(a)) * 0.38,
    ];
    rArmX = -0.65 + s * 0.1;
  } else if (isGallop || isAttack) {
    const a = opts.strideAngle ?? time * 11.5;
    const normHoof = ((a / (Math.PI * 2)) % 1 + 1) % 1;
    if (normHoof < refs.prevHoofPhase) hoofDustPulse = true;
    refs.prevHoofPhase = normHoof;

    bodyY = Math.abs(Math.sin(a)) * 0.085;
    bodyPitch = Math.sin(a) * 0.11;
    neckPitch = 0.22 + Math.sin(a) * 0.08;
    tailPitch = 0.72 + Math.sin(a * 1.4) * 0.15;
    capeTilt = 1.24;
    capeWaveAmp = 1.0;

    // Bounding 4-beat gallop stride
    legAngles = [
      Math.sin(a) * 0.78,
      Math.sin(a + 0.45) * 0.78,
      Math.sin(a + Math.PI) * 0.74,
      Math.sin(a + Math.PI + 0.45) * 0.74,
    ];
    kneeAngles = [
      Math.max(0, Math.cos(a)) * 0.75,
      Math.max(0, Math.cos(a + 0.45)) * 0.75,
      Math.max(0, Math.cos(a + Math.PI)) * 0.52,
      Math.max(0, Math.cos(a + Math.PI + 0.45)) * 0.52,
    ];

    riderPitch = 0.24;
    riderY = 0.99 + Math.sin(a - 0.3) * 0.025;

    if (isAttack) {
      attackPhase = opts.attackProgress !== undefined
        ? THREE.MathUtils.clamp(opts.attackProgress, 0, 1)
        : (time * 0.92) % 1;
      const thrust=Math.sin(attackPhase*Math.PI);
      bodyY=.025*thrust;bodyPitch=-.065*thrust;neckPitch=.16-.13*thrust;
      legAngles=[-.12-.12*thrust,.10,.14,-.10];kneeAngles=[.15,.08,.1,.08];
      tailPitch=.28;capeTilt=.76;capeWaveAmp=.4;
      riderPitch=.12+.21*thrust;riderY=.99+.015*thrust;
      hoofDustPulse=false;
      if (refs.prevAttackPhase < 0.48 && attackPhase >= 0.48) {
        attackHitFrame = true;
      }
      refs.prevAttackPhase = attackPhase;

      if (attackPhase < 0.34) {
        // High overhead saber wind-up
        const t = attackPhase / 0.34;
        rArmX = lerpKey(-0.9, -2.55, t);
        rArmY = lerpKey(-0.2, -0.5, t);
        rArmZ = lerpKey(-0.2, -0.35, t);
        rElbowX = lerpKey(-0.4, -0.18, t);
      } else if (attackPhase < 0.65) {
        // Sweeping downward slash with circular silver-white arc trail
        const t = (attackPhase - 0.34) / 0.31;
        const e = 1 - Math.pow(1 - t, 3);
        rArmX = lerpKey(-2.55, -0.45, e);
        rArmY = lerpKey(-0.5, 0.35, e);
        rArmZ = lerpKey(-0.35, 0.1, e);
        rElbowX = -0.2;
        slashAlpha = opts.enableSlashVfx === false ? 0 : Math.sin(t * Math.PI) * 0.96;
        slashRotY = lerpKey(-0.25, 0.25, e);
        slashRotZ = lerpKey(-0.45, 0.55, e);
      } else {
        // Recover to raised saber charge
        const t = (attackPhase - 0.65) / 0.35;
        rArmX = lerpKey(-0.45, -1.65, t);
        rArmY = lerpKey(0.35, -0.25, t);
        rElbowX = lerpKey(-0.2, -0.35, t);
        slashAlpha = opts.enableSlashVfx === false ? 0 : (1 - t) * 0.38;
      }
    } else {
      // Galloping hero pose: saber raised proudly back-right
      rArmX = -1.78;
      rArmY = -0.32;
      rArmZ = -0.45;
      rElbowX = -0.22;
    }
  } else if (isRally) {
    // Tall Nepalese crimson/blue double-pennant flag hoisted vertically overhead!
    bodyY = Math.sin(time * 3.0) * 0.025;
    bodyPitch = -0.06;
    neckPitch = -0.08;
    capeTilt = 0.78;
    capeWaveAmp = 0.72;
    // Slight noble prance on forelegs
    legAngles = [Math.sin(time * 3.2) * 0.25 + 0.12, -0.08, -0.06, 0.06];
    kneeAngles = [0.28, 0.06, 0.08, 0.08];
    rArmX = -1.25 + Math.sin(time * 2.5) * 0.04;
    rArmY = -0.08;
    rArmZ = -0.14;
    rElbowX = -0.22;
    waveBanner(refs.rallyBannerMesh, refs.rallyBannerBasePos, time);
  } else if (isDefend) {
    // Carved dhaal shield raised forward-left, saber braced defensively
    bodyY = 0;
    capeTilt = 0.55;
    capeWaveAmp = 0.35;
    lArmX = -1.18;
    lArmY = 0.58;
    lArmZ = 0.12;
    rArmX = -1.75;
    rArmY = -0.35;
    rElbowX = -0.35;
  } else if (isMine) {
    // Horseback mining: rider leans down beside horse's right flank swinging iron pickaxe onto rock
    minePhase = opts.mineProgress !== undefined
      ? THREE.MathUtils.clamp(opts.mineProgress, 0, 1)
      : (time * 0.82) % 1;
    if (minePhase < refs.prevMinePhase) refs.mineImpactFired = false;
    if (!refs.mineImpactFired && minePhase >= 0.63) {
      refs.mineImpactFired = true;
      mineImpactTriggered = true;
    }
    refs.prevMinePhase = minePhase;

    neckPitch = 0.36;
    capeTilt = 0.58;
    capeWaveAmp = 0.3;

    if (minePhase < 0.44) {
      const t = minePhase / 0.44;
      riderPitch = lerpKey(0.16, 0.02, t);
      rArmX = lerpKey(-0.75, -2.35, t);
      rArmY = lerpKey(-0.32, -0.38, t);
      rArmZ = lerpKey(-0.42, -0.48, t);
      rElbowX = -0.32;
    } else if (minePhase < 0.65) {
      const t = (minePhase - 0.44) / 0.21;
      const e = t * t;
      riderPitch = lerpKey(0.02, 0.44, e);
      rArmX = lerpKey(-2.35, -0.32, e);
      rArmY = lerpKey(-0.38, -0.22, e);
      rArmZ = lerpKey(-0.48, -0.34, e);
      rElbowX = lerpKey(-0.32, -0.1, e);
    } else {
      const t = (minePhase - 0.65) / 0.35;
      riderPitch = lerpKey(0.44, 0.16, t);
      rArmX = lerpKey(-0.32, -0.75, t);
      rArmY = lerpKey(-0.22, -0.32, t);
      rArmZ = lerpKey(-0.34, -0.42, t);
      rElbowX = lerpKey(-0.1, -0.32, t);
    }
  } else {
    // Idle heroic raised saber pose matching top row of sheet
    rArmX = -2.05 + Math.sin(time * 2.2) * 0.05;
    rArmY = -0.22;
    rArmZ = -0.18;
    rElbowX = -0.18;
  }

  if (opts.recoil) {
    riderPitch -= 0.18;
  }

  const k = dt > 0 && !opts.contactFrame ? (isAttack || isMine ? 22 : 14) : 100000;
  const safeDt = Math.max(dt, 0.001);

  refs.horseBodyGroup.position.y = THREE.MathUtils.damp(refs.horseBodyGroup.position.y, bodyY, k, safeDt);
  refs.horseBodyGroup.rotation.x = THREE.MathUtils.damp(refs.horseBodyGroup.rotation.x, bodyPitch, k, safeDt);
  refs.horseNeckGroup.rotation.x = THREE.MathUtils.damp(refs.horseNeckGroup.rotation.x, neckPitch, k, safeDt);
  refs.tailPivot.rotation.x = THREE.MathUtils.damp(refs.tailPivot.rotation.x, tailPitch, k, safeDt);

  for (let i = 0; i < 4; i++) {
    refs.horseLegs[i].upper.rotation.x = THREE.MathUtils.damp(refs.horseLegs[i].upper.rotation.x, legAngles[i], k, safeDt);
    refs.horseLegs[i].lower.rotation.x = THREE.MathUtils.damp(refs.horseLegs[i].lower.rotation.x, kneeAngles[i], k, safeDt);
  }

  refs.riderGroup.position.y = THREE.MathUtils.damp(refs.riderGroup.position.y, riderY, k, safeDt);
  refs.riderTorso.rotation.x = THREE.MathUtils.damp(refs.riderTorso.rotation.x, riderPitch, k, safeDt);

  refs.capeMesh.rotation.x = THREE.MathUtils.damp(refs.capeMesh.rotation.x, capeTilt, dt > 0 ? 8 : 1000, safeDt);
  waveCape(refs.capeMesh, refs.capeBasePos, time, capeWaveAmp);

  refs.leftArmPivot.rotation.set(
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.x, lArmX, k, safeDt),
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.y, lArmY, k, safeDt),
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.z, lArmZ, k, safeDt),
  );
  refs.rightArmPivot.rotation.set(
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.x, rArmX, k, safeDt),
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.y, rArmY, k, safeDt),
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.z, rArmZ, k, safeDt),
  );
  refs.rightElbowPivot.rotation.x = THREE.MathUtils.damp(refs.rightElbowPivot.rotation.x, rElbowX, k, safeDt);

  // Keep Nepalese rally flagpole strictly vertical in world space regardless of arm pitch
  if (isRally) {
    refs.rallyFlagGroup.rotation.set(
      -(refs.riderTorso.rotation.x + refs.rightArmPivot.rotation.x + refs.rightElbowPivot.rotation.x),
      0,
      -refs.rightArmPivot.rotation.z,
    );
  } else {
    refs.rallyFlagGroup.rotation.set(0, 0, 0);
  }

  // Slash arc trail visibility & transform positioned on horse's front-right flank
  if (slashAlpha > 0.03) {
    refs.slashArcMesh.visible = true;
    refs.slashArcMat.opacity = slashAlpha;
    refs.slashArcMesh.position.set(0.26, 0.98, 0.42);
    refs.slashArcMesh.rotation.set(0.08, Math.PI * 0.42 + slashRotY, slashRotZ);
  } else {
    refs.slashArcMesh.visible = false;
    refs.slashArcMat.opacity = 0;
  }

  return {
    mineImpactTriggered,
    attackHitFrame,
    hoofDustPulse,
    attackPhase,
    minePhase,
  };
}
