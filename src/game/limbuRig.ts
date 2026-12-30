import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createMagarFaceTexture,
  createPatukaWrapTexture,
  createPickaxeHeadGeometry,
  createPutteeTexture,
  getOrCreateMat,
  getOrCreateTex,
  lerpKey,
  makeRng,
} from './magarRig';

export type LimbuAnimState = 'idle' | 'walk' | 'attack' | 'mine';

export interface LimbuRigOptions {
  texCache?: Map<string, THREE.CanvasTexture>;
  matCache?: Map<string, THREE.MeshStandardMaterial>;
  includeSelectionRing?: boolean;
}

export interface LimbuRigRefs {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  apronFlap: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  bowGroup: THREE.Group;
  bowStringLine: THREE.Line;
  nockedArrow: THREE.Group;
  arrowStreakMesh: THREE.Mesh;
  arrowStreakMat: THREE.MeshBasicMaterial;
  pickaxeGroup: THREE.Group;
  // Runtime animation tracking
  prevMinePhase: number;
  mineImpactFired: boolean;
  prevAttackPhase: number;
  arrowReleasedFired: boolean;
  streakFlightT: number;
}

export interface LimbuPoseOptions {
  strideAngle?: number;
  attackProgress?: number;
  mineProgress?: number;
  enableArrowVfx?: boolean;
  recoil?: boolean;
  contactFrame?: boolean;
}

export interface LimbuPoseResult {
  mineImpactTriggered: boolean;
  arrowReleased: boolean;
  attackPhase: number;
  minePhase: number;
}

/** Crimson/ivory/indigo geometric Limbu headband & trim weave texture */
export function createLimbuBandTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(6103);

  ctx.fillStyle = '#9f1d28';
  ctx.fillRect(0, 0, w, h);

  // Top & bottom ivory/black geometric borders
  ctx.fillStyle = '#f0e7dc';
  ctx.fillRect(0, 4, w, 5);
  ctx.fillRect(0, h - 9, w, 5);
  ctx.fillStyle = '#242733';
  ctx.fillRect(0, 10, w, 3);
  ctx.fillRect(0, h - 13, w, 3);

  const step = 32;
  for (let x = 0; x < w; x += step) {
    const cx = x + step / 2;
    const cy = h / 2;
    ctx.fillStyle = '#f3ece4';
    ctx.beginPath();
    ctx.moveTo(cx, 15);
    ctx.lineTo(x + step - 4, cy);
    ctx.lineTo(cx, h - 15);
    ctx.lineTo(x + 4, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d3b5c';
    ctx.beginPath();
    ctx.moveTo(cx, 22);
    ctx.lineTo(x + step - 10, cy);
    ctx.lineTo(cx, h - 22);
    ctx.lineTo(x + 10, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d94c5b';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < w; i += 2) {
    ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.06})`;
    ctx.fillRect(i, 0, 1, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Ornate vertical woven Limbu apron panel texture */
export function createLimbuApronTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#232836';
  ctx.fillRect(0, 0, w, h);

  // Crimson outer side borders
  ctx.fillStyle = '#9e2128';
  ctx.fillRect(0, 0, 16, h);
  ctx.fillRect(w - 16, 0, 16, h);
  ctx.fillStyle = '#e7dccb';
  ctx.fillRect(16, 0, 4, h);
  ctx.fillRect(w - 20, 0, 4, h);

  // Stacked geometric diamond medallions
  for (let y = 16; y < h - 24; y += 44) {
    const cx = w / 2;
    const cy = y + 20;
    ctx.fillStyle = '#d64552';
    ctx.beginPath();
    ctx.moveTo(cx, y + 2);
    ctx.lineTo(w - 26, cy);
    ctx.lineTo(cx, y + 38);
    ctx.lineTo(26, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f2e8dc';
    ctx.beginPath();
    ctx.moveTo(cx, y + 9);
    ctx.lineTo(w - 36, cy);
    ctx.lineTo(cx, y + 31);
    ctx.lineTo(36, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#294066';
    ctx.beginPath();
    ctx.moveTo(cx, y + 15);
    ctx.lineTo(cx + 12, cy);
    ctx.lineTo(cx, y + 25);
    ctx.lineTo(cx - 12, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Bottom fringe hem
  ctx.fillStyle = '#a8222a';
  ctx.fillRect(0, h - 18, w, 12);
  ctx.fillStyle = '#dfb253';
  ctx.fillRect(0, h - 10, w, 4);

  return new THREE.CanvasTexture(c);
}

/** Cream daura lower skirt border with black & crimson geometric hem */
function createLimbuHemTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#eae0d0';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#9c2026';
  ctx.fillRect(0, h - 30, w, 8);
  ctx.fillStyle = '#24252d';
  ctx.fillRect(0, h - 22, w, 16);
  ctx.fillStyle = '#e6c57a';
  for (let x = 0; x < w; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x + 8, h - 20);
    ctx.lineTo(x + 14, h - 14);
    ctx.lineTo(x + 8, h - 8);
    ctx.lineTo(x + 2, h - 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#9c2026';
  ctx.fillRect(0, h - 6, w, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Builds a curved striped eagle/pheasant feather geometry */
function createFeatherMesh(mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.028, 0.1, 0.016, 0.22);
  shape.quadraticCurveTo(0, 0.26, -0.016, 0.22);
  shape.quadraticCurveTo(-0.028, 0.1, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 8);
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds the articulated 3D Limbu Archer rig matching the uploaded reference sheet:
 * - Dark topknot bun with two curved striped eagle feathers & crimson geometric headband
 * - Cream rolled-sleeve daura shirt & charcoal waistcoat with patterned trim
 * - Turquoise bead medallion necklace & diagonal leather quiver strap
 * - Crimson patuka sash + ornate woven hanging apron panel
 * - Dark baggy trousers, tan wrapped puttees with crimson bands & leather sandals (feet flush at y = 0)
 * - Back quiver packed with crimson-fletched steel-tipped arrows
 * - Recurve composite bow with live flexing bowstring, nocked arrow & flying arrow streak VFX
 * - Swappable forged iron pickaxe for Mining
 */
export function buildLimbuArcherRig(opts: LimbuRigOptions = {}): LimbuRigRefs {
  const { texCache, matCache, includeSelectionRing = false } = opts;

  const bandTex = getOrCreateTex(texCache, 'limbuBandTex', createLimbuBandTexture);
  const apronTex = getOrCreateTex(texCache, 'limbuApronTex', createLimbuApronTexture);
  const hemTex = getOrCreateTex(texCache, 'limbuHemTex', createLimbuHemTexture);
  const patukaTex = getOrCreateTex(texCache, 'magarPatukaTex', createPatukaWrapTexture);
  const putteeTex = getOrCreateTex(texCache, 'magarPutteeTex', createPutteeTexture);
  const faceTex = getOrCreateTex(texCache, 'magarFaceTex', createMagarFaceTexture);

  const skinMat = getOrCreateMat(matCache, 'magarSkin', { color: 0xc99064, roughness: 0.62 });
  const faceMat = getOrCreateMat(matCache, 'magarFace', { map: faceTex, roughness: 0.6 });
  const hairMat = getOrCreateMat(matCache, 'magarHair', { color: 0x1c1615, roughness: 0.88 });
  const dauraMat = getOrCreateMat(matCache, 'magarDaura', { color: 0xebe0cf, roughness: 0.86 });
  const hemMat = getOrCreateMat(matCache, 'limbuHem', { map: hemTex, roughness: 0.86 });
  const vestMat = getOrCreateMat(matCache, 'limbuVest', { color: 0x2b2c33, roughness: 0.84 });
  const bandMat = getOrCreateMat(matCache, 'limbuBand', { map: bandTex, roughness: 0.82 });
  const patukaMat = getOrCreateMat(matCache, 'magarPatuka', { map: patukaTex, roughness: 0.85 });
  const apronMat = getOrCreateMat(matCache, 'limbuApron', {
    map: apronTex,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const trouserMat = getOrCreateMat(matCache, 'limbuTrouser', { color: 0x2c2b34, roughness: 0.9 });
  const putteeMat = getOrCreateMat(matCache, 'magarPuttee', { map: putteeTex, roughness: 0.92 });
  const crimsonMat = getOrCreateMat(matCache, 'limbuCrimson', { color: 0xa62028, roughness: 0.8 });
  const leatherMat = getOrCreateMat(matCache, 'magarLeather', { color: 0x5c341f, roughness: 0.72 });
  const woodMat = getOrCreateMat(matCache, 'limbuWood', { color: 0x7b4c26, roughness: 0.76 });
  const bowWoodMat = getOrCreateMat(matCache, 'limbuBowWood', { color: 0x8f5b2c, roughness: 0.64 });
  const steelMat = getOrCreateMat(matCache, 'magarSteel', {
    color: 0xd8e1ec,
    metalness: 0.88,
    roughness: 0.22,
  });
  const ironMat = getOrCreateMat(matCache, 'magarIron', {
    color: 0x7b8590,
    metalness: 0.82,
    roughness: 0.36,
  });
  const brassMat = getOrCreateMat(matCache, 'magarBrass', {
    color: 0xdfb14d,
    metalness: 0.88,
    roughness: 0.24,
  });
  const tealGemMat = getOrCreateMat(matCache, 'limbuTealGem', {
    color: 0x2bb8a8,
    metalness: 0.2,
    roughness: 0.25,
  });
  const featherLightMat = getOrCreateMat(matCache, 'limbuFeatherLight', {
    color: 0xf1ece2,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const featherDarkMat = getOrCreateMat(matCache, 'limbuFeatherDark', {
    color: 0x4b382e,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();

  if (includeSelectionRing) {
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.54, 24),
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

  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  // ---------- Articulated Legs (Hip y = 0.38 -> Knee -0.18 -> Sandal sole -0.20 => world y = 0.0) ----------
  const makeLeg = (sx: number): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.38, 0);

    // Baggy dark pleated upper trousers
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.19, 10), trouserMat);
    thigh.position.y = -0.075;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.18, 0);

    // Wrapped tan shin puttees + crimson tie bands
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.047, 0.155, 10), putteeMat);
    shin.position.y = -0.08;
    const redBand = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.011, 6, 12), crimsonMat);
    redBand.rotation.x = Math.PI / 2;
    redBand.position.y = -0.018;

    // Ankle + Strapped Sandal (flush at -0.20 => world y = 0)
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.036, 8), skinMat);
    ankle.position.set(0, -0.165, 0.004);
    const footSkin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.148), skinMat);
    footSkin.position.set(0, -0.172, 0.035);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.162), leatherMat);
    sole.position.set(0, -0.191, 0.038);
    const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.016, 0.022), leatherMat);
    strap1.position.set(0, -0.165, 0.07);
    const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.022), leatherMat);
    strap2.position.set(0, -0.16, 0.018);

    knee.add(shin, redBand, ankle, footSkin, sole, strap1, strap2);
    hip.add(knee);
    return { hip, knee };
  };

  const leftLegParts = makeLeg(-0.088);
  const rightLegParts = makeLeg(0.088);
  torsoGroup.add(leftLegParts.hip, rightLegParts.hip);

  // ---------- Cream Tunic Skirt w/ Geometric Border + Ornate Apron Panel ----------
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.2, 0.18, 14), hemMat);
  skirt.scale.set(1.06, 1, 0.85);
  skirt.position.y = 0.415;
  torsoGroup.add(skirt);

  // Chest & Charcoal Waistcoat with patterned crimson trim
  const shirtChest = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.295, 0.185), dauraMat);
  shirtChest.position.y = 0.625;
  const vestBack = new THREE.Mesh(new RoundedBoxGeometry(.292,.285,.095,1,.014), vestMat);
  vestBack.position.set(0, 0.625, -0.055);
  const vestL = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.282, 0.135), vestMat);
  vestL.position.set(-0.102, 0.625, 0.036);
  const vestR = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.282, 0.135), vestMat);
  vestR.position.set(0.102, 0.625, 0.036);
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.28, 0.022), bandMat);
  trimL.position.set(-0.056, 0.625, 0.1);
  const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.28, 0.022), bandMat);
  trimR.position.set(0.056, 0.625, 0.1);

  // Diagonal leather quiver strap & turquoise necklace pendant
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.02), leatherMat);
  strap.position.set(0, 0.635, 0.108);
  strap.rotation.z = -0.66;
  const strapBack = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.34, 0.02), leatherMat);
  strapBack.position.set(0, 0.635, -0.106);
  strapBack.rotation.z = 0.66;
  const neckCord = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 6, 14), leatherMat);
  neckCord.rotation.x = Math.PI * 0.42;
  neckCord.position.set(0, 0.725, 0.088);
  const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10), brassMat);
  medallion.rotation.x = Math.PI / 2;
  medallion.position.set(0, 0.665, 0.114);
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), tealGemMat);
  gem.position.set(0, 0.665, 0.12);

  // Crimson patuka waist sash + wide ornate woven apron panel
  const patuka = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.158, 0.082, 16), patukaMat);
  patuka.scale.set(1.06, 1, 0.85);
  patuka.position.y = 0.495;

  const apronFlap = new THREE.Group();
  apronFlap.position.set(0, 0.478, 0.145);
  const apronFront = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.25, 0.016), apronMat);
  apronFront.position.y = -0.12;
  apronFlap.add(apronFront);

  // Side crimson sash streamers
  const sashL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.014), crimsonMat);
  sashL.position.set(-0.11, 0.4, 0.108);
  sashL.rotation.z = -0.16;
  const sashR = sashL.clone();
  sashR.position.x = 0.11;
  sashR.rotation.z = 0.16;

  torsoGroup.add(
    shirtChest,
    vestBack,
    vestL,
    vestR,
    trimL,
    trimR,
    strap,
    strapBack,
    neckCord,
    medallion,
    gem,
    patuka,
    apronFlap,
    sashL,
    sashR,
  );

  // ---------- Woven Back Quiver packed with Feathered Arrows ----------
  const quiverGroup = new THREE.Group();
  quiverGroup.position.set(-0.08, 0.68, -0.16);
  quiverGroup.rotation.set(0.12, 0, 0.34);
  const qTube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.34, 12), woodMat);
  const qRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.01, 6, 12), brassMat);
  qRim.rotation.x = Math.PI / 2;
  qRim.position.y = 0.17;
  const qBand = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 12), crimsonMat);
  qBand.rotation.x = Math.PI / 2;
  qBand.position.y = 0.05;
  quiverGroup.add(qTube, qRim, qBand);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.22, 5), dauraMat);
    ar.position.set(Math.cos(a) * 0.032, 0.23 + (i % 2) * 0.025, Math.sin(a) * 0.032);
    ar.rotation.z = (Math.random() - 0.5) * 0.14;
    const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.005), crimsonMat);
    fletch.position.y = 0.08;
    ar.add(fletch);
    quiverGroup.add(ar);
  }
  torsoGroup.add(quiverGroup);

  // ---------- Head, Headband, Topknot & Two Curved Feathers ----------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.785, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.075, 10), skinMat);
  neck.position.y = 0.01;
  const headMats = [skinMat, skinMat, hairMat, skinMat, faceMat, hairMat];
  const headBox = new THREE.Mesh(new RoundedBoxGeometry(0.18,0.2,0.18,2,.034), headMats);
  headBox.position.y = 0.125;
  const nose = new THREE.Mesh(new RoundedBoxGeometry(.026,.046,.026,1,.010), skinMat);
  nose.position.set(0, 0.115, 0.095);
  const earL = new THREE.Mesh(new RoundedBoxGeometry(.024,.056,.038,1,.011), skinMat);
  earL.position.set(-0.098, 0.125, -0.004);
  const earR = earL.clone();
  earR.position.x = 0.098;
  // Subtle feather earring
  const earring = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.042, 0.01), featherLightMat);
  earring.position.set(-0.104, 0.082, 0.006);

  // Hair cap + dark topknot bun
  const hairCap = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.102, 0.08, 12), hairMat);
  hairCap.position.set(0, 0.22, -0.01);
  const topknot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), hairMat);
  topknot.position.set(0, 0.29, -0.03);

  // Patterned crimson/ivory geometric headband
  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.106, 0.058, 14), bandMat);
  headband.position.set(0, 0.19, 0.0);
  headband.scale.set(1.02, 1, 1.04);

  // Two curved eagle/pheasant feathers tucked into headband
  const f1 = createFeatherMesh(featherLightMat);
  f1.position.set(-0.06, 0.23, -0.03);
  f1.rotation.set(-0.2, 0.35, 0.55);
  const f2 = createFeatherMesh(featherDarkMat);
  f2.position.set(-0.075, 0.225, -0.045);
  f2.rotation.set(-0.12, 0.22, 0.78);

  headGroup.add(neck, headBox, nose, earL, earR, earring, hairCap, topknot, headband, f1, f2);
  torsoGroup.add(headGroup);

  // ---------- Left Arm + Recurve Composite Bow ----------
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.18, 0.725, 0.0);
  const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), dauraMat);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.145, 8), dauraMat);
  lSleeve.position.y = -0.075;
  const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.015, 6, 10), dauraMat);
  lCuff.rotation.x = Math.PI / 2;
  lCuff.position.y = -0.142;
  leftArmPivot.add(lShoulder, lSleeve, lCuff);

  const leftElbowPivot = new THREE.Group();
  leftElbowPivot.position.set(0, -0.15, 0);
  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.145, 8), skinMat);
  lForearm.position.y = -0.07;
  const lBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.042, 0.088, 8), leatherMat);
  lBracer.position.y = -0.095;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
  lHand.position.y = -0.15;
  leftElbowPivot.add(lForearm, lBracer, lHand);
  leftArmPivot.add(leftElbowPivot);

  // Recurve composite bow held in left hand
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, -0.155, 0.04);
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.44, -0.04),
    new THREE.Vector3(0, -0.32, 0.08),
    new THREE.Vector3(0, -0.12, 0.14),
    new THREE.Vector3(0, 0.0, 0.15),
    new THREE.Vector3(0, 0.12, 0.14),
    new THREE.Vector3(0, 0.32, 0.08),
    new THREE.Vector3(0, 0.44, -0.04),
  ]);
  const bowLimb = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 22, 0.017, 7, false), bowWoodMat);
  const bowGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.11, 8), crimsonMat);
  bowGrip.position.set(0, 0, 0.148);
  const tipTop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), brassMat);
  tipTop.position.set(0, 0.44, -0.04);
  const tipBot = tipTop.clone();
  tipBot.position.y = -0.44;

  // Dynamic bowstring (3 vertices: top tip -> mid draw point -> bottom tip)
  const stringPos = new Float32Array([0, 0.44, -0.04, 0, 0, -0.04, 0, -0.44, -0.04]);
  const stringGeo = new THREE.BufferGeometry();
  stringGeo.setAttribute('position', new THREE.BufferAttribute(stringPos, 3));
  const bowStringLine = new THREE.Line(
    stringGeo,
    new THREE.LineBasicMaterial({ color: 0xeae2d2 }),
  );

  // Nocked arrow inside bow frame
  const nockedArrow = new THREE.Group();
  const aShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.54, 6), dauraMat);
  aShaft.rotation.x = Math.PI / 2;
  aShaft.position.z = 0.22;
  const aHead = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.068, 5), steelMat);
  aHead.rotation.x = Math.PI / 2;
  aHead.position.z = 0.51;
  const aFletch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.08), crimsonMat);
  aFletch.position.z = -0.02;
  nockedArrow.add(aShaft, aHead, aFletch);
  nockedArrow.visible = false;

  bowGroup.add(bowLimb, bowGrip, tipTop, tipBot, bowStringLine, nockedArrow);
  leftElbowPivot.add(bowGroup);
  torsoGroup.add(leftArmPivot);

  // ---------- Right Arm + Swappable Mining Pickaxe ----------
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.18, 0.725, 0.0);
  const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), dauraMat);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.145, 8), dauraMat);
  rSleeve.position.y = -0.075;
  const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.015, 6, 10), dauraMat);
  rCuff.rotation.x = Math.PI / 2;
  rCuff.position.y = -0.142;
  rightArmPivot.add(rShoulder, rSleeve, rCuff);

  const rightElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(0, -0.15, 0);
  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.145, 8), skinMat);
  rForearm.position.y = -0.07;
  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.042, 0.088, 8), leatherMat);
  rBracer.position.y = -0.095;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
  rHand.position.y = -0.15;
  rightElbowPivot.add(rForearm, rBracer, rHand);
  rightArmPivot.add(rightElbowPivot);

  const pickaxeGroup = new THREE.Group();
  pickaxeGroup.position.set(-0.02, -0.15, 0.04);
  pickaxeGroup.visible = false;
  const pShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.68, 8), woodMat);
  pShaft.rotation.x = Math.PI / 2;
  pShaft.position.z = 0.22;
  const pCollar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.064), ironMat);
  pCollar.position.z = 0.54;
  const pHead = new THREE.Mesh(createPickaxeHeadGeometry(), ironMat);
  pHead.position.z = 0.54;
  pHead.rotation.x = Math.PI / 2;
  pickaxeGroup.add(pShaft, pCollar, pHead);
  rightElbowPivot.add(pickaxeGroup);
  torsoGroup.add(rightArmPivot);

  // ---------- Glowing Silver-White Arrow Flight Streak VFX Ribbon ----------
  const arrowStreakMat = new THREE.MeshBasicMaterial({
    color: 0xeef6ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const arrowStreakMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.92), arrowStreakMat);
  arrowStreakMesh.rotation.x = Math.PI / 2;
  arrowStreakMesh.position.set(0.04, 0.68, 0.85);
  arrowStreakMesh.visible = false;
  root.add(arrowStreakMesh);

  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    if (m === arrowStreakMesh || (includeSelectionRing && m === root.userData.selRing)) {
      m.castShadow = false;
      m.receiveShadow = false;
      return;
    }
    m.castShadow = true;
    m.receiveShadow = true;
  });

  const refs: LimbuRigRefs = {
    root,
    torsoGroup,
    headGroup,
    apronFlap,
    leftHip: leftLegParts.hip,
    leftKnee: leftLegParts.knee,
    rightHip: rightLegParts.hip,
    rightKnee: rightLegParts.knee,
    leftArmPivot,
    leftElbowPivot,
    rightArmPivot,
    rightElbowPivot,
    bowGroup,
    bowStringLine,
    nockedArrow,
    arrowStreakMesh,
    arrowStreakMat,
    pickaxeGroup,
    prevMinePhase: 0,
    mineImpactFired: false,
    prevAttackPhase: 0,
    arrowReleasedFired: false,
    streakFlightT: 0,
  };

  root.userData.limbuRig = refs;
  root.userData.torsoGroup = torsoGroup;
  root.userData.leftLeg = leftLegParts.hip;
  root.userData.rightLeg = rightLegParts.hip;
  root.userData.weaponPivot = leftArmPivot;
  return refs;
}

/** Updates Limbu Archer pose across Idle, Walking, Attacking (draw/release + arrow streak), and Mining (pickaxe + impact flag). */
export function updateLimbuRigPose(
  refs: LimbuRigRefs,
  state: LimbuAnimState,
  time: number,
  dt: number,
  opts: LimbuPoseOptions = {},
): LimbuPoseResult {
  const isMine = state === 'mine';
  const isAttack = state === 'attack';
  const isWalk = state === 'walk';

  refs.bowGroup.visible = !isMine;
  refs.pickaxeGroup.visible = isMine;

  let torsoY = Math.sin(time * 2.4) * 0.012;
  let torsoRotX = 0.02;
  let torsoRotY = 0.14;
  let headRotX = 0;
  let headRotY = -0.14;
  let apronRotX = -0.05 + Math.sin(time * 2.1) * 0.04;

  let lHipX = -0.04;
  let lKneeX = 0.08;
  let rHipX = 0.04;
  let rKneeX = 0.06;

  let lArmX = -0.18;
  let lArmY = -0.2;
  let lArmZ = 0.25;
  let lElbowX = -0.22;
  let bowRotX = 0.35;
  let bowRotY = 0.1;
  let bowRotZ = -0.12;

  let rArmX = -0.05;
  let rArmY = 0.1;
  let rArmZ = -0.14;
  let rElbowX = -0.22;

  let stringPull = 0;
  let showNocked = false;
  let arrowReleased = false;
  let mineImpactTriggered = false;
  let attackPhase = 0;
  let minePhase = 0;

  if (isWalk) {
    const angle = opts.strideAngle ?? time * 8.2;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    torsoY = Math.abs(s) * 0.039;
    torsoRotX = 0.09;
    torsoRotY = s * 0.08;
    headRotX = -0.06;
    headRotY = -s * 0.05;
    apronRotX = -0.22 - Math.abs(s) * 0.14;

    lHipX = s * 0.6;
    lKneeX = Math.max(0, c) * 0.62 + 0.08;
    rHipX = -s * 0.6;
    rKneeX = Math.max(0, -c) * 0.62 + 0.08;

    lArmX = -s * 0.22 - 0.12;
    bowRotX = 0.48;
    rArmX = s * 0.34;
    rElbowX = -0.4;
  } else if (isAttack) {
    attackPhase = opts.attackProgress !== undefined
      ? THREE.MathUtils.clamp(opts.attackProgress, 0, 1)
      : (time * 0.78) % 1;

    if (attackPhase < refs.prevAttackPhase) {
      refs.arrowReleasedFired = false;
    }
    if (!refs.arrowReleasedFired && attackPhase >= 0.58) {
      refs.arrowReleasedFired = true;
      arrowReleased = true;
      refs.streakFlightT = 0.01;
    }
    refs.prevAttackPhase = attackPhase;

    // Wide archer stance facing side-angled with left arm pointing forward (+Z)
    torsoRotY = 0.75;
    headRotY = -0.75;
    lHipX = -0.35;
    lKneeX = 0.38;
    rHipX = 0.34;
    rKneeX = 0.24;
    torsoY = -0.045;

    bowRotX = 0;
    bowRotY = 0.0;
    bowRotZ = 0.0;

    if (attackPhase < 0.24) {
      // Raise bow forward & reach to draw
      const t = attackPhase / 0.24;
      lArmX = lerpKey(-0.2, -1.52, t);
      lArmY = lerpKey(-0.2, 0.72, t);
      lArmZ = lerpKey(0.2, 0.0, t);
      lElbowX = lerpKey(-0.2, -0.04, t);
      rArmX = lerpKey(-0.1, -1.45, t);
      rArmY = lerpKey(0.1, 0.45, t);
      rElbowX = lerpKey(-0.2, -0.3, t);
      showNocked = true;
      stringPull = t * 0.06;
    } else if (attackPhase < 0.58) {
      // Full taut bowstring draw back to cheek
      const t = (attackPhase - 0.24) / 0.34;
      lArmX = -1.52;
      lArmY = 0.72;
      lArmZ = 0.0;
      lElbowX = -0.04;
      rArmX = -1.48;
      rArmY = lerpKey(0.45, -0.35, t);
      rArmZ = lerpKey(0, -0.25, t);
      rElbowX = lerpKey(-0.3, -1.35, t);
      showNocked = true;
      stringPull = 0.06 + t * 0.22;
    } else if (attackPhase < 0.76) {
      // Arrow released! Bowstring snaps forward with crisp recoil
      const t = (attackPhase - 0.58) / 0.18;
      lArmX = -1.52 + Math.sin(t * Math.PI) * 0.08;
      lArmY = 0.72;
      lArmZ = 0;
      lElbowX = -0.04;
      rArmX = -1.48;
      rArmY = lerpKey(-0.35, -0.68, t);
      rElbowX = lerpKey(-1.35, -0.95, t);
      stringPull = (1 - t) * 0.08 * Math.sin(t * Math.PI * 3);
      showNocked = false;
    } else {
      // Follow-through dip & reload reach toward back quiver
      const t = (attackPhase - 0.76) / 0.24;
      lArmX = lerpKey(-1.52, -0.45, t);
      lArmY = lerpKey(0.72, 0.2, t);
      lElbowX = lerpKey(-0.04, -0.28, t);
      rArmX = lerpKey(-1.48, -2.1, Math.sin(t * Math.PI));
      rArmY = lerpKey(-0.68, -0.2, t);
      rElbowX = lerpKey(-0.95, -0.45, t);
      showNocked = false;
    }
  } else if (isMine) {
    minePhase = opts.mineProgress !== undefined
      ? THREE.MathUtils.clamp(opts.mineProgress, 0, 1)
      : (time * 0.82) % 1;

    if (minePhase < refs.prevMinePhase) {
      refs.mineImpactFired = false;
    }
    if (!refs.mineImpactFired && minePhase >= 0.63) {
      refs.mineImpactFired = true;
      mineImpactTriggered = true;
    }
    refs.prevMinePhase = minePhase;

    if (minePhase < 0.42) {
      const t = minePhase / 0.42;
      const e = t * t * (3 - 2 * t);
      torsoRotX = lerpKey(0.14, -0.14, e);
      torsoRotY = lerpKey(0, -0.16, e);
      torsoY = lerpKey(-0.02, 0.02, e);
      lHipX = lerpKey(-0.34, -0.24, e);
      lKneeX = lerpKey(0.32, 0.24, e);
      rHipX = lerpKey(0.28, 0.22, e);
      rKneeX = lerpKey(0.18, 0.14, e);
      rArmX = lerpKey(-0.55, -2.5, e);
      rArmY = -0.14;
      rElbowX = lerpKey(-0.45, -0.58, e);
      lArmX = lerpKey(-0.58, -2.1, e);
      lArmY = lerpKey(0.32, 0.36, e);
      lArmZ = -0.06;
      lElbowX = lerpKey(-0.5, -0.4, e);
      apronRotX = lerpKey(-0.18, -0.02, e);
    } else if (minePhase < 0.65) {
      const t = (minePhase - 0.42) / 0.23;
      const e = t * t;
      torsoRotX = lerpKey(-0.14, 0.56, e);
      torsoRotY = lerpKey(-0.16, 0.06, e);
      torsoY = lerpKey(0.02, -0.085, e);
      lHipX = lerpKey(-0.24, -0.62, e);
      lKneeX = lerpKey(0.24, 0.62, e);
      rHipX = lerpKey(0.22, 0.46, e);
      rKneeX = lerpKey(0.14, 0.26, e);
      rArmX = lerpKey(-2.5, -0.42, e);
      rArmY = -0.18;
      rElbowX = lerpKey(-0.58, -0.18, e);
      lArmX = lerpKey(-2.1, -0.46, e);
      lArmY = lerpKey(0.36, 0.44, e);
      lElbowX = lerpKey(-0.4, -0.22, e);
      apronRotX = lerpKey(-0.02, -0.56, e);
    } else if (minePhase < 0.8) {
      const t = (minePhase - 0.65) / 0.15;
      torsoRotX = lerpKey(0.56, 0.4, t);
      torsoY = lerpKey(-0.085, -0.055, t);
      lHipX = lerpKey(-0.62, -0.5, t);
      lKneeX = lerpKey(0.62, 0.5, t);
      rHipX = lerpKey(0.46, 0.34, t);
      rKneeX = lerpKey(0.26, 0.22, t);
      rArmX = lerpKey(-0.42, -0.56, t);
      rElbowX = lerpKey(-0.18, -0.35, t);
      lArmX = lerpKey(-0.46, -0.56, t);
      lArmY = 0.42;
      lElbowX = lerpKey(-0.22, -0.4, t);
      apronRotX = lerpKey(-0.56, -0.34, t);
    } else {
      const t = (minePhase - 0.8) / 0.2;
      torsoRotX = lerpKey(0.4, 0.14, t);
      torsoY = lerpKey(-0.055, -0.02, t);
      lHipX = lerpKey(-0.5, -0.34, t);
      lKneeX = lerpKey(0.5, 0.32, t);
      rHipX = lerpKey(0.34, 0.28, t);
      rKneeX = lerpKey(0.22, 0.18, t);
      rArmX = lerpKey(-0.56, -0.55, t);
      rElbowX = lerpKey(-0.35, -0.45, t);
      lArmX = lerpKey(-0.56, -0.58, t);
      lArmY = lerpKey(0.42, 0.32, t);
      lElbowX = lerpKey(-0.4, -0.5, t);
      apronRotX = lerpKey(-0.34, -0.18, t);
    }
    headRotX = -torsoRotX * 0.42;
    headRotY = -torsoRotY * 0.6;
  }

  if (opts.recoil) {
    torsoRotX -= 0.22;
  }

  const k = dt > 0 && !opts.contactFrame ? (isAttack || isMine ? 23 : 15) : 100000;
  const safeDt = Math.max(dt, 0.001);
  refs.torsoGroup.position.y = THREE.MathUtils.damp(refs.torsoGroup.position.y, torsoY, k, safeDt);
  refs.torsoGroup.rotation.x = THREE.MathUtils.damp(refs.torsoGroup.rotation.x, torsoRotX, k, safeDt);
  refs.torsoGroup.rotation.y = THREE.MathUtils.damp(refs.torsoGroup.rotation.y, torsoRotY, k, safeDt);
  refs.headGroup.rotation.x = THREE.MathUtils.damp(refs.headGroup.rotation.x, headRotX, k, safeDt);
  refs.headGroup.rotation.y = THREE.MathUtils.damp(refs.headGroup.rotation.y, headRotY, k, safeDt);
  refs.apronFlap.rotation.x = THREE.MathUtils.damp(refs.apronFlap.rotation.x, apronRotX, k, safeDt);

  refs.leftHip.rotation.x = THREE.MathUtils.damp(refs.leftHip.rotation.x, lHipX, k, safeDt);
  refs.leftKnee.rotation.x = THREE.MathUtils.damp(refs.leftKnee.rotation.x, lKneeX, k, safeDt);
  refs.rightHip.rotation.x = THREE.MathUtils.damp(refs.rightHip.rotation.x, rHipX, k, safeDt);
  refs.rightKnee.rotation.x = THREE.MathUtils.damp(refs.rightKnee.rotation.x, rKneeX, k, safeDt);

  refs.leftArmPivot.rotation.set(
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.x, lArmX, k, safeDt),
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.y, lArmY, k, safeDt),
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.z, lArmZ, k, safeDt),
  );
  refs.leftElbowPivot.rotation.x = THREE.MathUtils.damp(refs.leftElbowPivot.rotation.x, lElbowX, k, safeDt);
  refs.bowGroup.rotation.set(bowRotX, bowRotY, bowRotZ);

  refs.rightArmPivot.rotation.set(
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.x, rArmX, k, safeDt),
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.y, rArmY, k, safeDt),
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.z, rArmZ, k, safeDt),
  );
  refs.rightElbowPivot.rotation.x = THREE.MathUtils.damp(refs.rightElbowPivot.rotation.x, rElbowX, k, safeDt);

  // Update dynamic bowstring & nocked arrow
  const attr = refs.bowStringLine.geometry.attributes.position as THREE.BufferAttribute;
  attr.setZ(1, -0.04 - stringPull);
  attr.needsUpdate = true;
  refs.nockedArrow.visible = showNocked && !isMine;
  refs.nockedArrow.position.z = -stringPull;

  // Update glowing silver-white arrow release streak VFX
  if (isAttack && opts.enableArrowVfx !== false) {
    if (refs.streakFlightT > 0) {
      refs.streakFlightT += dt * 3.8;
      if (refs.streakFlightT >= 1) {
        refs.streakFlightT = 0;
        refs.arrowStreakMesh.visible = false;
      } else {
        refs.arrowStreakMesh.visible = true;
        refs.arrowStreakMesh.position.set(
          -0.02,
          0.70,
          0.56 + refs.streakFlightT * 1.05,
        );
        refs.arrowStreakMesh.rotation.set(Math.PI / 2, 0, 0);
        refs.arrowStreakMat.opacity = (1 - refs.streakFlightT) * 0.95;
      }
    } else if (attackPhase >= 0.58 && attackPhase < 0.78) {
      // Deterministic scrubbed pose support for pose slider in viewer
      const sp = (attackPhase - 0.58) / 0.2;
      refs.arrowStreakMesh.visible = true;
      refs.arrowStreakMesh.position.set(-0.02, 0.70, 0.56 + sp * 0.95);
      refs.arrowStreakMesh.rotation.set(Math.PI / 2, 0, 0);
      refs.arrowStreakMat.opacity = (1 - sp) * 0.95;
    } else {
      refs.arrowStreakMesh.visible = false;
    }
  } else {
    refs.streakFlightT = 0;
    refs.arrowStreakMesh.visible = false;
  }

  return {
    mineImpactTriggered,
    arrowReleased,
    attackPhase,
    minePhase,
  };
}
