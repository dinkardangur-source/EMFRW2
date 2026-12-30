import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type MagarAnimState = 'idle' | 'walk' | 'attack' | 'mine';

export interface MagarRigOptions {
  /** Shared cache so World Map squads reuse textures and materials across units. */
  texCache?: Map<string, THREE.CanvasTexture>;
  matCache?: Map<string, THREE.MeshStandardMaterial>;
  /** Include the ground selection ring (used on World Map, hidden in preview stage). */
  includeSelectionRing?: boolean;
}

export interface MagarRigRefs {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  sashFlap: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  shieldPivot: THREE.Group;
  shieldBackGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  khukuriGroup: THREE.Group;
  pickaxeGroup: THREE.Group;
  slashArcMesh: THREE.Mesh;
  slashArcMat: THREE.MeshBasicMaterial;
  impactLocalPos: THREE.Vector3;
  // Runtime animation state stored per instance
  prevMinePhase: number;
  mineImpactFired: boolean;
  prevAttackPhase: number;
  attackArcGlow: number;
  mineBlend: number;
  attackBlend: number;
}

export interface MagarPoseUpdateOptions {
  /** Normalized stride phase (radians). If omitted, uses `time * 7.8`. */
  strideAngle?: number;
  /** Override attack cycle progress (0..1) when synchronized with combat timer. */
  attackProgress?: number;
  /** Override mining cycle progress (0..1) when synchronized with gather timer. */
  mineProgress?: number;
  /** Show slash arc trail during attacking. */
  enableSlashVfx?: boolean;
  /** Override recoil tilt when taking a hit. */
  recoil?: boolean;
  contactFrame?: boolean;
}

export interface MagarPoseResult {
  /** True on the exact animation frame the pickaxe strikes the rock node. */
  mineImpactTriggered: boolean;
  /** True on the peak slash hit frame during an attack swing. */
  attackHitFrame: boolean;
  /** Normalized mining phase (0..1). */
  minePhase: number;
  /** Normalized attack phase (0..1). */
  attackPhase: number;
}

export function getOrCreateTex(
  cache: Map<string, THREE.CanvasTexture> | undefined,
  key: string,
  factory: () => THREE.CanvasTexture,
): THREE.CanvasTexture {
  if (cache) {
    const hit = cache.get(key);
    if (hit) return hit;
  }
  const tex = factory();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  if (cache) cache.set(key, tex);
  return tex;
}

export function getOrCreateMat(
  cache: Map<string, THREE.MeshStandardMaterial> | undefined,
  key: string,
  params: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  if (cache) {
    const hit = cache.get(key);
    if (hit) return hit;
  }
  const mat = new THREE.MeshStandardMaterial(params);
  if (cache) cache.set(key, mat);
  return mat;
}

/** Deterministic PRNG for procedural fabric/wood grain */
export function makeRng(seedStart: number): () => number {
  let seed = seedStart;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Traditional Nepalese Dhaka geometric diamond weave texture (red/pink/blue/ivory/gold) */
export function createDhakaTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(4201);

  ctx.fillStyle = '#a82230';
  ctx.fillRect(0, 0, size, size);

  const cell = 32;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const alt = ((x / cell + y / cell) & 1) === 0;
      const cx = x + cell / 2;
      const cy = y + cell / 2;

      // Outer diamond band
      ctx.fillStyle = alt ? '#e8d7ce' : '#2f3d68';
      ctx.beginPath();
      ctx.moveTo(cx, y + 2);
      ctx.lineTo(x + cell - 2, cy);
      ctx.lineTo(cx, y + cell - 2);
      ctx.lineTo(x + 2, cy);
      ctx.closePath();
      ctx.fill();

      // Inner pink/crimson stepped diamond
      ctx.fillStyle = alt ? '#d94862' : '#f2ede6';
      ctx.beginPath();
      ctx.moveTo(cx, y + 7);
      ctx.lineTo(x + cell - 7, cy);
      ctx.lineTo(cx, y + cell - 7);
      ctx.lineTo(x + 7, cy);
      ctx.closePath();
      ctx.fill();

      // Core accent dot
      ctx.fillStyle = alt ? '#233158' : '#b81d2c';
      ctx.beginPath();
      ctx.moveTo(cx, y + 12);
      ctx.lineTo(x + cell - 12, cy);
      ctx.lineTo(cx, y + cell - 12);
      ctx.lineTo(x + 12, cy);
      ctx.closePath();
      ctx.fill();

      // Corner chevrons
      ctx.fillStyle = alt ? '#e2a944' : '#d65d78';
      ctx.fillRect(x, y, 5, 5);
      ctx.fillRect(x + cell - 5, y, 5, 5);
      ctx.fillRect(x, y + cell - 5, 5, 5);
      ctx.fillRect(x + cell - 5, y + cell - 5, 5, 5);
    }
  }

  // Fine woven horizontal & vertical thread grain
  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.04})`;
    ctx.fillRect(0, i, size, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.05})`;
    ctx.fillRect(i, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/** Crimson patuka sash with wrapped horizontal folds */
export function createPatukaWrapTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(3319);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#961e1c');
  grad.addColorStop(0.25, '#c42e29');
  grad.addColorStop(0.5, '#a8221e');
  grad.addColorStop(0.75, '#ce352e');
  grad.addColorStop(1, '#811817');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Horizontal fold creases
  for (let y = 14; y < size; y += 22) {
    ctx.fillStyle = 'rgba(42,6,6,0.38)';
    ctx.fillRect(0, y, size, 4);
    ctx.fillStyle = 'rgba(255,140,120,0.16)';
    ctx.fillRect(0, y + 4, size, 3);
  }
  for (let i = 0; i < size; i += 3) {
    ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.035})`;
    ctx.fillRect(i, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Checkered kachhad / lungi wrap shorts texture (plum-grey with crimson/gold/blue stripes) */
export function createKachhadPlaidTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(8821);

  ctx.fillStyle = '#534959';
  ctx.fillRect(0, 0, size, size);

  // Broad slate-blue & crimson woven bands
  const stripes = [
    { pos: 0, w: 28, col: 'rgba(130, 55, 65, 0.55)' },
    { pos: 46, w: 12, col: 'rgba(196, 156, 86, 0.45)' },
    { pos: 72, w: 32, col: 'rgba(58, 72, 110, 0.55)' },
    { pos: 122, w: 10, col: 'rgba(182, 50, 54, 0.65)' },
    { pos: 148, w: 26, col: 'rgba(165, 132, 76, 0.4)' },
    { pos: 192, w: 36, col: 'rgba(65, 76, 112, 0.5)' },
    { pos: 236, w: 14, col: 'rgba(155, 42, 48, 0.55)' },
  ];
  for (const s of stripes) {
    ctx.fillStyle = s.col;
    ctx.fillRect(s.pos, 0, s.w, size);
    ctx.fillRect(0, s.pos, size, s.w * 0.72);
  }

  // Subtle dark gold woven border near hem
  ctx.fillStyle = '#8b7454';
  ctx.fillRect(0, size - 36, size, 24);
  ctx.fillStyle = '#b99c6d';
  ctx.fillRect(0, size - 29, size, 4);
  ctx.fillStyle = '#543c2c';
  ctx.fillRect(0, size - 19, size, 3);

  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.04})`;
    ctx.fillRect(0, i, size, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Wrapped cloth puttee texture for lower legs */
export function createPutteeTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(7117);

  ctx.fillStyle = '#c4b49c';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 16) {
    const shade = Math.floor((rnd() - 0.5) * 14);
    ctx.fillStyle = `rgb(${194 + shade},${178 + shade},${152 + shade})`;
    ctx.fillRect(0, y, size, 14);

    // Overlap shadow seam
    ctx.strokeStyle = 'rgba(72, 56, 38, 0.52)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 14);
    ctx.lineTo(size, y + 10);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 236, 220, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(size, y - 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Carved dark wooden Dhaal shield with concentric bands, rivets, and 4 floral rosette medallions */
export function createDhaalShieldTexture(): THREE.CanvasTexture {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rnd = makeRng(5509);

  // Dark walnut hardwood base radial gradient
  const base = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.5);
  base.addColorStop(0, '#5a3d28');
  base.addColorStop(0.55, '#4c3220');
  base.addColorStop(0.84, '#362215');
  base.addColorStop(1, '#26170e');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Vertical subtle wood grain fibers
  for (let i = 0; i < 110; i++) {
    const gx = rnd() * size;
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? '20,10,5' : '115,82,56'},${0.08 + rnd() * 0.1})`;
    ctx.lineWidth = 1 + rnd() * 1.5;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.quadraticCurveTo(gx + (rnd() - 0.5) * 14, size * 0.5, gx + (rnd() - 0.5) * 8, size);
    ctx.stroke();
  }

  // Concentric carved rings
  const rings = [
    { r: 120, w: 7, col: '#2b1b11' },
    { r: 112, w: 4, col: '#8d6e4c' },
    { r: 98, w: 3, col: '#24150c' },
    { r: 52, w: 4, col: '#23140b' },
    { r: 44, w: 3, col: '#8f7250' },
  ];
  for (const rg of rings) {
    ctx.strokeStyle = rg.col;
    ctx.lineWidth = rg.w;
    ctx.beginPath();
    ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer carved notch / rivet ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 106;
    const ry = cy + Math.sin(a) * 106;
    ctx.fillStyle = i % 2 === 0 ? '#a8895e' : '#3a2517';
    ctx.beginPath();
    ctx.arc(rx, ry, i % 2 === 0 ? 3.2 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4 carved floral rosette medallions matching reference sheet
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const mx = cx + Math.cos(a) * 74;
    const my = cy + Math.sin(a) * 74;

    // Carved shadow recess
    ctx.fillStyle = '#28170d';
    ctx.beginPath();
    ctx.arc(mx, my, 18, 0, Math.PI * 2);
    ctx.fill();

    // 5 carved petals
    for (let p = 0; p < 5; p++) {
      const pa = a + (p / 5) * Math.PI * 2;
      const px = mx + Math.cos(pa) * 8.5;
      const py = my + Math.sin(pa) * 8.5;
      ctx.fillStyle = '#7c5838';
      ctx.beginPath();
      ctx.ellipse(px, py, 7, 4.5, pa, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#331e11';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Medallion center boss
    ctx.fillStyle = '#b49567';
    ctx.beginPath();
    ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle metallic rim sheen at central boss mounting circle
  const bossGrad = ctx.createRadialGradient(cx - 4, cy - 4, 4, cx, cy, 42);
  bossGrad.addColorStop(0, '#c8d0d8');
  bossGrad.addColorStop(0.55, '#6d757e');
  bossGrad.addColorStop(1, '#31363c');
  ctx.fillStyle = bossGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(c);
}

/** Silver-white crescent slash arc trail texture */
export function createSlashArcTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Horizontal head-to-tail fade (sharp bright leading edge near u=0.88)
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const alphaLen = u < 0.85 ? Math.pow(u / 0.85, 1.8) : Math.max(0, 1 - (u - 0.85) / 0.15);
    const grad = ctx.createLinearGradient(x, 0, x, h);
    const coreA = Math.min(1, alphaLen * 0.95);
    grad.addColorStop(0, 'rgba(220,238,255,0)');
    grad.addColorStop(0.32, `rgba(215,232,250,${coreA * 0.35})`);
    grad.addColorStop(0.72, `rgba(245,250,255,${coreA * 0.88})`);
    grad.addColorStop(0.88, `rgba(255,255,255,${coreA})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 1, h);
  }

  return new THREE.CanvasTexture(c);
}

/** Builds a curved crescent strip geometry for the khukuri slash arc VFX sweeping cleanly in front of the warrior */
export function createSlashArcGeometry(): THREE.BufferGeometry {
  const segs = 32;
  const innerR = 0.34;
  const outerR = 0.62;
  // Arc sweeps around front (+Z) from warrior's right (+X) across front to left (-X)
  const startA = -Math.PI * 0.22;
  const endA = Math.PI * 1.12;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = startA + (endA - startA) * t;
    const wScale = 0.14 + Math.sin(t * Math.PI) * 0.86;
    const rIn = outerR - (outerR - innerR) * wScale;
    const rOut = outerR;
    // Gentle diagonal lift sweeping upward across chest
    const yLift = -0.1 + t * 0.28;

    const ix = Math.cos(ang) * rIn;
    const iz = Math.sin(ang) * rIn;
    const ox = Math.cos(ang) * rOut;
    const oz = Math.sin(ang) * rOut;

    positions.push(ix, yLift, iz, ox, yLift + 0.02, oz);
    uvs.push(t, 0, t, 1);

    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds the curved steel Khukuri / saber-like blade inspired by the reference sheet */
function createKhukuriBladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  // Spine curve rising forward and sweeping upward
  shape.bezierCurveTo(0.03, 0.12, 0.1, 0.24, 0.2, 0.35);
  shape.bezierCurveTo(0.26, 0.41, 0.34, 0.45, 0.39, 0.46);
  // Sharp forward tip returning along belly edge
  shape.bezierCurveTo(0.33, 0.39, 0.23, 0.3, 0.15, 0.2);
  shape.bezierCurveTo(0.09, 0.12, 0.05, 0.06, 0.048, 0.0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.007);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds the forged curved iron pickaxe head (spike pointing cleanly forward-downward along -Y/+Z in shaft frame) */
export function createPickaxeHeadGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, -0.035);
  shape.quadraticCurveTo(-0.08, 0.042, 0.0, 0.042);
  shape.quadraticCurveTo(0.11, 0.04, 0.26, -0.075);
  shape.lineTo(0.25, -0.09);
  shape.quadraticCurveTo(0.11, -0.005, 0.0, -0.005);
  shape.quadraticCurveTo(-0.08, -0.004, -0.21, -0.052);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.005,
    bevelSegments: 1,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.017);
  // Orient curved arms vertically along Y (so when shaft points forward along +Z, sharp pick point arcs downward toward rock)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Stylized focused warrior face texture (warm skin, brow, dark eyes, mouth line) */
export function createMagarFaceTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#c4865b');
  bg.addColorStop(0.55, '#cf9468');
  bg.addColorStop(1, '#ae744c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle cheekbone blush/contour
  ctx.fillStyle = 'rgba(130, 62, 36, 0.22)';
  ctx.beginPath();
  ctx.ellipse(26, 76, 16, 10, 0.2, 0, Math.PI * 2);
  ctx.ellipse(102, 76, 16, 10, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Determined slanted eyebrows
  ctx.strokeStyle = '#241814';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(22, 42);
  ctx.lineTo(52, 49);
  ctx.moveTo(106, 42);
  ctx.lineTo(76, 49);
  ctx.stroke();

  // Eyes (focused almond shape)
  for (const ex of [39, 89]) {
    ctx.fillStyle = '#f2ede8';
    ctx.beginPath();
    ctx.ellipse(ex, 58, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#231711';
    ctx.beginPath();
    ctx.arc(ex, 58, 4.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.6, 56.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nose bridge shadow
  ctx.strokeStyle = 'rgba(110, 62, 36, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.lineTo(64, 78);
  ctx.stroke();

  // Firm warrior mouth
  ctx.strokeStyle = '#6c392a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(50, 96);
  ctx.quadraticCurveTo(64, 92, 78, 96);
  ctx.stroke();

  return new THREE.CanvasTexture(c);
}

/**
 * Builds the articulated 3D Magar Infantry warrior rig matching the reference sheet:
 * - Dhaka topi geometric weave
 * - Cream rolled-sleeve daura shirt & charcoal waistcoat with crimson trim
 * - Diagonal brown leather chest strap with brass buckle
 * - Crimson patuka waist sash + patterned hanging flap
 * - Checkered kachhad wrap shorts
 * - Wrapped tan puttees & strapped leather sandals (feet flush at y = 0)
 * - Curved steel khukuri blade + carved dark wooden dhaal shield with 4 rosettes & steel boss
 * - Hidden pickaxe tool group that swaps in during Mining
 * - Curved translucent silver-white slash arc VFX ribbon for Attacks
 */
export function buildMagarInfantryRig(opts: MagarRigOptions = {}): MagarRigRefs {
  const { texCache, matCache, includeSelectionRing = false } = opts;

  const dhakaTex = getOrCreateTex(texCache, 'magarDhakaTex', createDhakaTexture);
  const patukaTex = getOrCreateTex(texCache, 'magarPatukaTex', createPatukaWrapTexture);
  const kachhadTex = getOrCreateTex(texCache, 'magarKachhadTex', createKachhadPlaidTexture);
  const putteeTex = getOrCreateTex(texCache, 'magarPutteeTex', createPutteeTexture);
  const shieldTex = getOrCreateTex(texCache, 'magarDhaalTex', createDhaalShieldTexture);
  const faceTex = getOrCreateTex(texCache, 'magarFaceTex', createMagarFaceTexture);
  const slashTex = getOrCreateTex(texCache, 'magarSlashTex', createSlashArcTexture);

  const skinMat = getOrCreateMat(matCache, 'magarSkin', { color: 0xc99064, roughness: 0.62 });
  const faceMat = getOrCreateMat(matCache, 'magarFace', { map: faceTex, roughness: 0.6 });
  const hairMat = getOrCreateMat(matCache, 'magarHair', { color: 0x1e1817, roughness: 0.88 });
  const dauraMat = getOrCreateMat(matCache, 'magarDaura', { color: 0xebe0cf, roughness: 0.86 });
  const vestMat = getOrCreateMat(matCache, 'magarVest', { color: 0x35353c, roughness: 0.84 });
  const trimRedMat = getOrCreateMat(matCache, 'magarTrimRed', { color: 0x9b2422, roughness: 0.78 });
  const topiMat = getOrCreateMat(matCache, 'magarTopi', { map: dhakaTex, roughness: 0.88 });
  const patukaMat = getOrCreateMat(matCache, 'magarPatuka', { map: patukaTex, roughness: 0.85 });
  const flapMat = getOrCreateMat(matCache, 'magarFlap', {
    map: dhakaTex,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const kachhadMat = getOrCreateMat(matCache, 'magarKachhad', { map: kachhadTex, roughness: 0.9 });
  const putteeMat = getOrCreateMat(matCache, 'magarPuttee', { map: putteeTex, roughness: 0.92 });
  const leatherMat = getOrCreateMat(matCache, 'magarLeather', { color: 0x5c341f, roughness: 0.72 });
  const woodMat = getOrCreateMat(matCache, 'magarWood', { color: 0x614027, roughness: 0.82 });
  const shieldWoodMat = getOrCreateMat(matCache, 'magarShieldWood', { map: shieldTex, roughness: 0.74 });
  const shieldRimMat = getOrCreateMat(matCache, 'magarShieldRim', { color: 0x3a2416, roughness: 0.68 });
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

  // Whole-body torso root (bobs during stride / breathing)
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  // ---------- Articulated Legs (Hip at y = 0.38, Knee at y = -0.18, Sandal bottom at y = -0.38 => world y = 0.0) ----------
  const makeLeg = (sx: number): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0.38, 0);

    // Checkered kachhad wrap thigh cuff
    const thighWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.096, 0.14, 10), kachhadMat);
    thighWrap.position.y = -0.05;
    // Bare thigh / knee transition
    const kneeSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.09, 10), skinMat);
    kneeSkin.position.y = -0.14;
    hip.add(thighWrap, kneeSkin);

    const knee = new THREE.Group();
    knee.position.set(0, -0.18, 0);
    // Wrapped tan cloth shin puttee
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.155, 10), putteeMat);
    shin.position.y = -0.08;
    const putteeCap = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 6, 12), putteeMat);
    putteeCap.rotation.x = Math.PI / 2;
    putteeCap.position.y = -0.015;

    // Ankle + Strapped Leather Sandal (sole flush at y = -0.20 => world y = 0.0)
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.036, 8), skinMat);
    ankle.position.set(0, -0.165, 0.004);
    const footSkin = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.032, 0.15), skinMat);
    footSkin.position.set(0, -0.172, 0.036);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.165), leatherMat);
    sole.position.set(0, -0.191, 0.038);
    const strapFront = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.016, 0.022), leatherMat);
    strapFront.position.set(0, -0.165, 0.072);
    const strapMid = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.018, 0.024), leatherMat);
    strapMid.position.set(0, -0.16, 0.02);

    knee.add(shin, putteeCap, ankle, footSkin, sole, strapFront, strapMid);
    hip.add(knee);
    return { hip, knee };
  };

  const leftLegParts = makeLeg(-0.088);
  const rightLegParts = makeLeg(0.088);
  torsoGroup.add(leftLegParts.hip, rightLegParts.hip);

  // ---------- Lower Garment Skirt (Kachhad wrap + Cream Daura hem) ----------
  const kachhadSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.15, 14), kachhadMat);
  kachhadSkirt.scale.set(1.06, 1, 0.84);
  kachhadSkirt.position.y = 0.36;

  // Flared cream daura shirt skirt peeking above kachhad
  const dauraSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.188, 0.145, 14), dauraMat);
  dauraSkirt.scale.set(1.06, 1, 0.84);
  dauraSkirt.position.y = 0.435;
  torsoGroup.add(kachhadSkirt, dauraSkirt);

  // ---------- Upper Torso: Cream Daura Shirt + Charcoal Waistcoat + Trim ----------
  const shirtChest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.19), dauraMat);
  shirtChest.position.y = 0.625;

  // Charcoal waistcoat sides/back wrapping shirt
  const vestBack = new THREE.Mesh(new RoundedBoxGeometry(.296,.29,.095,1,.014), vestMat);
  vestBack.position.set(0, 0.625, -0.056);
  const vestLeft = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.285, 0.14), vestMat);
  vestLeft.position.set(-0.104, 0.625, 0.038);
  const vestRight = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.285, 0.14), vestMat);
  vestRight.position.set(0.104, 0.625, 0.038);
  // Subtle crimson trim piping along front inner edges of waistcoat
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.282, 0.018), trimRedMat);
  trimL.position.set(-0.052, 0.625, 0.104);
  const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.282, 0.018), trimRedMat);
  trimR.position.set(0.052, 0.625, 0.104);
  // Cross-wrap daura collar
  const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.02), trimRedMat);
  collarL.position.set(-0.02, 0.72, 0.098);
  collarL.rotation.z = -0.35;

  // Diagonal brown leather chest strap with brass buckle
  const strapDiag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.35, 0.022), leatherMat);
  strapDiag.position.set(0.0, 0.63, 0.108);
  strapDiag.rotation.z = 0.68;
  const strapBack = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34, 0.02), leatherMat);
  strapBack.position.set(0.0, 0.63, -0.106);
  strapBack.rotation.z = -0.68;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.044, 0.028), brassMat);
  buckle.position.set(0.018, 0.65, 0.114);
  buckle.rotation.z = 0.68;

  // Crimson Patuka waist sash wrap
  const patuka = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.158, 0.088, 16), patukaMat);
  patuka.scale.set(1.06, 1, 0.85);
  patuka.position.y = 0.495;
  const patukaKnot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), patukaMat);
  patukaKnot.scale.set(1.2, 0.85, 0.8);
  patukaKnot.position.set(0.0, 0.495, 0.13);

  // Hanging Dhaka-patterned patuka front flap (pivots at knot)
  const sashFlap = new THREE.Group();
  sashFlap.position.set(0.0, 0.475, 0.145);
  const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.215, 0.016), flapMat);
  flapMesh.position.y = -0.105;
  const flapTrim = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.02, 0.019), brassMat);
  flapTrim.position.y = -0.21;
  sashFlap.add(flapMesh, flapTrim);

  torsoGroup.add(
    shirtChest,
    vestBack,
    vestLeft,
    vestRight,
    trimL,
    trimR,
    collarL,
    strapDiag,
    strapBack,
    buckle,
    patuka,
    patukaKnot,
    sashFlap,
  );

  // ---------- Head & Traditional Dhaka Topi ----------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.785, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.075, 10), skinMat);
  neck.position.y = 0.01;

  // Sculpted head with painted face texture on front (+Z) face
  const headMats = [skinMat, skinMat, hairMat, skinMat, faceMat, hairMat];
  const headBox = new THREE.Mesh(new RoundedBoxGeometry(0.185,0.205,0.185,2,.034), headMats);
  headBox.position.y = 0.125;

  // Subtle nose bridge geometry
  const nose = new THREE.Mesh(new RoundedBoxGeometry(.028,.048,.028,1,.011), skinMat);
  nose.position.set(0, 0.115, 0.098);

  // Ears
  const earL = new THREE.Mesh(new RoundedBoxGeometry(.026,.058,.04,1,.012), skinMat);
  earL.position.set(-0.1, 0.125, -0.005);
  const earR = earL.clone();
  earR.position.x = 0.1;

  // Dark hair fringe / back hair
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.095, 0.105), hairMat);
  hairBack.position.set(0, 0.165, -0.05);
  const hairSideL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.08), hairMat);
  hairSideL.position.set(-0.094, 0.175, 0.01);
  const hairSideR = hairSideL.clone();
  hairSideR.position.x = 0.094;

  // Traditional Nepalese Dhaka Topi (slightly tapered & snug crown)
  const topiCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.132, 0.132, 12), topiMat);
  topiCrown.scale.set(0.95, 1, 1.12);
  topiCrown.position.set(0, 0.246, -0.008);
  topiCrown.rotation.x = -0.14;
  // Slightly creased top peak
  const topiRidge = new THREE.Mesh(new RoundedBoxGeometry(.112,.034,.16,1,.011), topiMat);
  topiRidge.position.set(0, 0.302, -0.022);
  topiRidge.rotation.x = -0.14;

  headGroup.add(neck, headBox, nose, earL, earR, hairBack, hairSideL, hairSideR, topiCrown, topiRidge);
  torsoGroup.add(headGroup);

  // ---------- Left Arm + Carved Wooden Dhaal Shield ----------
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.185, 0.725, 0.0);

  const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), dauraMat);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.145, 8), dauraMat);
  lSleeve.position.y = -0.075;
  const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.016, 6, 10), dauraMat);
  lCuff.rotation.x = Math.PI / 2;
  lCuff.position.y = -0.142;
  leftArmPivot.add(lShoulder, lSleeve, lCuff);

  const leftElbowPivot = new THREE.Group();
  leftElbowPivot.position.set(0, -0.15, 0);
  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.145, 8), skinMat);
  lForearm.position.y = -0.07;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), skinMat);
  lHand.position.y = -0.15;
  leftElbowPivot.add(lForearm, lHand);
  leftArmPivot.add(leftElbowPivot);

  const makeDhaalShield = (): THREE.Group => {
    const sh = new THREE.Group();
    const shieldDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.032, 22), shieldWoodMat);
    shieldDisc.rotation.x = Math.PI / 2;
    const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.018, 8, 22), shieldRimMat);
    shieldRim.position.z = 0.008;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.014, 8), brassMat);
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0.016);
      sh.add(rosette);
    }
    const bossBase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.022, 14), steelMat);
    bossBase.rotation.x = Math.PI / 2;
    bossBase.position.z = 0.02;
    const bossSpike = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.062, 14), steelMat);
    bossSpike.rotation.x = Math.PI / 2;
    bossSpike.position.z = 0.055;
    sh.add(shieldDisc, shieldRim, bossBase, bossSpike);
    return sh;
  };

  // Carved Dhaal Round Shield on left forearm (Idle / Walk / Attack)
  const shieldPivot = makeDhaalShield();
  shieldPivot.position.set(-0.085, -0.14, 0.08);
  leftElbowPivot.add(shieldPivot);

  // Stowed Dhaal Shield slung on left-back flank during two-handed Mining
  const shieldBackGroup = makeDhaalShield();
  shieldBackGroup.position.set(-0.18, 0.56, -0.14);
  shieldBackGroup.rotation.set(0.25, -Math.PI * 0.72, 0.12);
  shieldBackGroup.visible = false;
  torsoGroup.add(shieldBackGroup);

  torsoGroup.add(leftArmPivot);

  // ---------- Right Arm + Khukuri Blade + Hidden Mining Pickaxe ----------
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.185, 0.725, 0.0);

  const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), dauraMat);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.145, 8), dauraMat);
  rSleeve.position.y = -0.075;
  const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.016, 6, 10), dauraMat);
  rCuff.rotation.x = Math.PI / 2;
  rCuff.position.y = -0.142;
  rightArmPivot.add(rShoulder, rSleeve, rCuff);

  const rightElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(0, -0.15, 0);
  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.145, 8), skinMat);
  rForearm.position.y = -0.07;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), skinMat);
  rHand.position.y = -0.15;
  rightElbowPivot.add(rForearm, rHand);
  rightArmPivot.add(rightElbowPivot);

  // 1. Khukuri / Curved Warrior Blade Group
  const khukuriGroup = new THREE.Group();
  khukuriGroup.position.set(0, -0.155, 0.02);
  const kGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.14, 8), woodMat);
  kGrip.rotation.x = Math.PI / 2;
  kGrip.position.z = 0.01;
  const kPommel = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), brassMat);
  kPommel.position.z = -0.062;
  const kGuard = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.088, 0.026), brassMat);
  kGuard.position.z = 0.075;
  const kBlade = new THREE.Mesh(createKhukuriBladeGeometry(), steelMat);
  kBlade.position.set(0, -0.015, 0.078);
  kBlade.rotation.x = Math.PI / 2 - 0.18;
  khukuriGroup.add(kGrip, kPommel, kGuard, kBlade);
  rightElbowPivot.add(khukuriGroup);

  // 2. Mining Pickaxe Group (swapped in during Mining state — crisp forged head, no detached tips)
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

  // ---------- Curved Silver-White Slash Arc VFX Ribbon (clean horizontal/diagonal arc above plinth) ----------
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
  slashArcMesh.position.set(0.0, 0.56, 0.14);
  slashArcMesh.rotation.set(0.14, 0.0, -0.18);
  slashArcMesh.visible = false;
  slashArcMesh.castShadow = false;
  slashArcMesh.receiveShadow = false;
  torsoGroup.add(slashArcMesh);

  // Enable shadow casting/receiving on all solid meshes (skip VFX / selRing)
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    if (m === slashArcMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
      return;
    }
    if (includeSelectionRing && m === root.userData.selRing) {
      m.castShadow = false;
      m.receiveShadow = false;
      return;
    }
    m.castShadow = true;
    m.receiveShadow = true;
  });

  const refs: MagarRigRefs = {
    root,
    torsoGroup,
    headGroup,
    sashFlap,
    leftHip: leftLegParts.hip,
    leftKnee: leftLegParts.knee,
    rightHip: rightLegParts.hip,
    rightKnee: rightLegParts.knee,
    leftArmPivot,
    leftElbowPivot,
    shieldPivot,
    shieldBackGroup,
    rightArmPivot,
    rightElbowPivot,
    khukuriGroup,
    pickaxeGroup,
    slashArcMesh,
    slashArcMat,
    impactLocalPos: new THREE.Vector3(0.0, 0.14, 0.84),
    prevMinePhase: 0,
    mineImpactFired: false,
    prevAttackPhase: 0,
    attackArcGlow: 0,
    mineBlend: 0,
    attackBlend: 0,
  };

  // Expose full rig & backward-compatible userData slots
  root.userData.magarRig = refs;
  root.userData.torsoGroup = torsoGroup;
  root.userData.leftLeg = leftLegParts.hip;
  root.userData.rightLeg = rightLegParts.hip;
  root.userData.weaponPivot = rightArmPivot;
  root.userData.shieldPivot = shieldPivot;

  return refs;
}

export function lerpKey(a: number, b: number, t: number): number {
  return a + (b - a) * THREE.MathUtils.clamp(t, 0, 1);
}

/**
 * Updates the Magar Infantry rig pose with smooth blending across:
 * - idle: calm breathing stance, swaying Dhaka flap, poised khukuri & angled shield
 * - walk: alternating hip + knee stride, torso lean, arm swing
 * - attack: 5-beat lunge slash combo with glowing silver-white slash arc ribbon
 * - mine: pickaxe gear swap, tucked shield brace, overhead raise -> downward strike with impact signal
 */
export function updateMagarRigPose(
  refs: MagarRigRefs,
  state: MagarAnimState,
  time: number,
  dt: number,
  opts: MagarPoseUpdateOptions = {},
): MagarPoseResult {
  const dampSpeed = state === 'attack' || state === 'mine' ? 23 : 15;
  const isMine = state === 'mine';
  const isAttack = state === 'attack';
  const isWalk = state === 'walk';

  // Swap weapon & shield mount visibility cleanly (Pickaxe + stowed back shield for Mining)
  refs.khukuriGroup.visible = !isMine;
  refs.pickaxeGroup.visible = isMine;
  refs.shieldPivot.visible = !isMine;
  refs.shieldBackGroup.visible = isMine;

  // Target joint angles
  let torsoY = Math.sin(time * 2.5) * 0.012;
  let torsoRotX = 0.03;
  let torsoRotY = -0.14;
  let torsoZ = 0;

  let headRotX = 0.0;
  let headRotY = 0.14;
  let sashRotX = -0.06 + Math.sin(time * 2.3) * 0.05;
  let sashRotZ = Math.sin(time * 1.6) * 0.04;

  let lHipX = -0.04;
  let lKneeX = 0.08;
  let rHipX = 0.04;
  let rKneeX = 0.06;

  let lArmX = -0.25;
  let lArmY = 0.25;
  let lArmZ = 0.12;
  let lElbowX = -0.58;
  let shieldRotX = 0;
  let shieldRotY = 0.48;
  let shieldRotZ = 0;
  let shieldPosX = -0.085;
  let shieldPosZ = 0.08;

  let rArmX = -0.08;
  let rArmY = -0.15;
  let rArmZ = -0.22;
  let rElbowX = -0.28;
  let rElbowY = 0.0;
  let rElbowZ = 0.0;

  let mineImpactTriggered = false;
  let attackHitFrame = false;
  let minePhase = 0;
  let attackPhase = 0;
  let slashAlpha = 0;
  let slashRotY = -0.35;
  let slashRotZ = -0.2;
  let slashScale = 1.0;

  if (isWalk) {
    const angle = opts.strideAngle ?? time * 8.4;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const liftL = Math.max(0, c);
    const liftR = Math.max(0, -c);

    torsoY = Math.abs(s) * 0.042;
    torsoRotX = 0.10;
    torsoRotY = s * 0.1;
    headRotX = -0.08;
    headRotY = -s * 0.06;
    sashRotX = -0.22 - Math.abs(s) * 0.18;
    sashRotZ = s * 0.12;

    lHipX = s * 0.62;
    lKneeX = liftL * 0.65 + 0.08;
    rHipX = -s * 0.62;
    rKneeX = liftR * 0.65 + 0.08;

    lArmX = -s * 0.28 - 0.18;
    lArmY = 0.2;
    lArmZ = 0.1;
    lElbowX = -0.62;
    shieldRotY = 0.56;

    rArmX = s * 0.42 - 0.12;
    rArmY = -0.08;
    rArmZ = -0.18;
    rElbowX = -0.52;
  } else if (isAttack) {
    // 5-beat lunge & sweeping khukuri combo matching reference sheet
    attackPhase = opts.attackProgress !== undefined
      ? THREE.MathUtils.clamp(opts.attackProgress, 0, 1)
      : (time * 0.92) % 1;

    if (attackPhase < refs.prevAttackPhase) {
      // Loop reset
    }
    if (refs.prevAttackPhase < 0.42 && attackPhase >= 0.42) {
      attackHitFrame = true;
    }
    refs.prevAttackPhase = attackPhase;

    if (attackPhase < 0.22) {
      // Beat 1: deep lunge wind-up coil, blade pulled low-back right
      const t = attackPhase / 0.22;
      torsoRotX = lerpKey(0.08, 0.34, t);
      torsoRotY = lerpKey(-0.14, -0.58, t);
      torsoZ = lerpKey(0, -0.08, t);
      torsoY = lerpKey(0, -0.06, t);
      lHipX = lerpKey(-0.08, -0.62, t);
      lKneeX = lerpKey(0.1, 0.58, t);
      rHipX = lerpKey(0.08, 0.52, t);
      rKneeX = lerpKey(0.08, 0.2, t);
      rArmX = lerpKey(-0.1, 0.55, t);
      rArmY = lerpKey(-0.15, -0.65, t);
      rArmZ = lerpKey(-0.22, -0.62, t);
      rElbowX = lerpKey(-0.3, -0.22, t);
      lArmX = lerpKey(-0.25, -0.45, t);
      shieldRotY = lerpKey(0.48, 0.85, t);
      sashRotX = lerpKey(-0.06, -0.48, t);
      slashAlpha = t * 0.28;
      slashRotY = -0.95;
    } else if (attackPhase < 0.52) {
      // Beat 2-3: explosive forward lunge + sweeping diagonal slash across body
      const t = (attackPhase - 0.22) / 0.3;
      const e = 1 - Math.pow(1 - t, 3);
      torsoRotX = lerpKey(0.34, 0.44, e);
      torsoRotY = lerpKey(-0.58, 0.62, e);
      torsoZ = lerpKey(-0.08, 0.14, e);
      torsoY = lerpKey(-0.06, -0.09, e);
      lHipX = lerpKey(-0.62, -0.78, e);
      lKneeX = lerpKey(0.58, 0.72, e);
      rHipX = lerpKey(0.52, 0.68, e);
      rKneeX = lerpKey(0.2, 0.16, e);
      rArmX = lerpKey(0.55, -1.28, e);
      rArmY = lerpKey(-0.65, 0.52, e);
      rArmZ = lerpKey(-0.62, 0.35, e);
      rElbowX = lerpKey(-0.22, -0.32, e);
      lArmX = lerpKey(-0.45, 0.15, e);
      shieldRotY = lerpKey(0.85, 0.95, e);
      sashRotX = lerpKey(-0.48, -0.62, e);
      slashAlpha = opts.enableSlashVfx === false ? 0 : Math.sin(t * Math.PI) * 0.92;
      slashRotY = lerpKey(-0.42, 0.35, e);
      slashRotZ = lerpKey(-0.28, 0.16, e);
      slashScale = lerpKey(0.92, 1.12, e);
    } else if (attackPhase < 0.78) {
      // Beat 4: extended follow-through thrust & reverse flourish
      const t = (attackPhase - 0.52) / 0.26;
      torsoRotX = lerpKey(0.44, 0.38, t);
      torsoRotY = lerpKey(0.62, 0.22, t);
      torsoZ = lerpKey(0.14, 0.1, t);
      torsoY = lerpKey(-0.09, -0.05, t);
      lHipX = lerpKey(-0.78, -0.58, t);
      lKneeX = lerpKey(0.72, 0.54, t);
      rHipX = lerpKey(0.68, 0.48, t);
      rKneeX = lerpKey(0.16, 0.18, t);
      rArmX = lerpKey(-1.28, -0.65, t);
      rArmY = lerpKey(0.52, -0.18, t);
      rArmZ = lerpKey(0.35, -0.28, t);
      rElbowX = lerpKey(-0.32, -0.18, t);
      shieldRotY = lerpKey(0.95, 0.62, t);
      sashRotX = lerpKey(-0.62, -0.35, t);
      slashAlpha = opts.enableSlashVfx === false ? 0 : (1 - t) * 0.48;
      slashRotY = lerpKey(0.35, 0.62, t);
      slashRotZ = lerpKey(0.16, 0.32, t);
      slashScale = lerpKey(1.12, 0.96, t);
    } else {
      // Beat 5: crisp recovery back to guard stance
      const t = (attackPhase - 0.78) / 0.22;
      torsoRotX = lerpKey(0.38, 0.04, t);
      torsoRotY = lerpKey(0.22, -0.14, t);
      torsoZ = lerpKey(0.1, 0, t);
      torsoY = lerpKey(-0.05, 0, t);
      lHipX = lerpKey(-0.58, -0.06, t);
      lKneeX = lerpKey(0.54, 0.1, t);
      rHipX = lerpKey(0.48, 0.06, t);
      rKneeX = lerpKey(0.18, 0.08, t);
      rArmX = lerpKey(-0.65, -0.08, t);
      rArmY = lerpKey(-0.18, -0.15, t);
      rArmZ = lerpKey(-0.28, -0.22, t);
      rElbowX = lerpKey(-0.18, -0.28, t);
      shieldRotY = lerpKey(0.62, 0.48, t);
      sashRotX = lerpKey(-0.35, -0.06, t);
    }
    headRotY = -torsoRotY * 0.85;
    headRotX = -torsoRotX * 0.45;
  } else if (isMine) {
    // 5-beat Mining pickaxe overhead raise & downward impact cycle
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

    // Tuck shield cleanly to left/back flank during two-handed mining
    shieldPosX = -0.14;
    shieldPosZ = -0.05;
    shieldRotY = 1.42;
    shieldRotX = 0.2;

    if (minePhase < 0.42) {
      // Raise pickaxe high overhead
      const t = minePhase / 0.42;
      const e = t * t * (3 - 2 * t);
      torsoRotX = lerpKey(0.14, -0.14, e);
      torsoRotY = lerpKey(0.0, -0.18, e);
      torsoY = lerpKey(-0.02, 0.02, e);
      lHipX = lerpKey(-0.34, -0.24, e);
      lKneeX = lerpKey(0.32, 0.24, e);
      rHipX = lerpKey(0.28, 0.22, e);
      rKneeX = lerpKey(0.18, 0.14, e);

      rArmX = lerpKey(-0.55, -2.55, e);
      rArmY = lerpKey(-0.18, -0.12, e);
      rArmZ = lerpKey(-0.08, -0.1, e);
      rElbowX = lerpKey(-0.45, -0.58, e);

      // Left hand grips handle forward with right hand
      lArmX = lerpKey(-0.58, -2.1, e);
      lArmY = lerpKey(0.32, 0.36, e);
      lArmZ = lerpKey(0.08, -0.08, e);
      lElbowX = lerpKey(-0.55, -0.42, e);
      sashRotX = lerpKey(-0.18, -0.02, e);
    } else if (minePhase < 0.65) {
      // Forceful downward strike onto rock node
      const t = (minePhase - 0.42) / 0.23;
      const e = t * t;
      torsoRotX = lerpKey(-0.14, 0.56, e);
      torsoRotY = lerpKey(-0.18, 0.08, e);
      torsoY = lerpKey(0.02, -0.09, e);
      torsoZ = lerpKey(0, 0.08, e);
      lHipX = lerpKey(-0.24, -0.64, e);
      lKneeX = lerpKey(0.24, 0.64, e);
      rHipX = lerpKey(0.22, 0.46, e);
      rKneeX = lerpKey(0.14, 0.26, e);

      rArmX = lerpKey(-2.55, -0.42, e);
      rArmY = lerpKey(-0.12, -0.22, e);
      rArmZ = lerpKey(-0.1, 0.06, e);
      rElbowX = lerpKey(-0.58, -0.18, e);

      lArmX = lerpKey(-2.1, -0.45, e);
      lArmY = lerpKey(0.36, 0.44, e);
      lArmZ = lerpKey(-0.08, -0.14, e);
      lElbowX = lerpKey(-0.42, -0.22, e);
      sashRotX = lerpKey(-0.02, -0.58, e);
    } else if (minePhase < 0.8) {
      // Impact recoil hold
      const t = (minePhase - 0.65) / 0.15;
      torsoRotX = lerpKey(0.56, 0.42, t);
      torsoY = lerpKey(-0.09, -0.06, t);
      torsoZ = lerpKey(0.08, 0.05, t);
      lHipX = lerpKey(-0.64, -0.52, t);
      lKneeX = lerpKey(0.64, 0.52, t);
      rHipX = lerpKey(0.46, 0.36, t);
      rKneeX = lerpKey(0.26, 0.22, t);
      rArmX = lerpKey(-0.42, -0.58, t);
      rElbowX = lerpKey(-0.18, -0.35, t);
      lArmX = lerpKey(-0.45, -0.58, t);
      lArmY = 0.42;
      lElbowX = lerpKey(-0.22, -0.4, t);
      sashRotX = lerpKey(-0.58, -0.36, t);
    } else {
      // Reset to braced ready stance
      const t = (minePhase - 0.8) / 0.2;
      torsoRotX = lerpKey(0.42, 0.14, t);
      torsoY = lerpKey(-0.06, -0.02, t);
      torsoZ = lerpKey(0.05, 0, t);
      lHipX = lerpKey(-0.52, -0.34, t);
      lKneeX = lerpKey(0.52, 0.32, t);
      rHipX = lerpKey(0.36, 0.28, t);
      rKneeX = lerpKey(0.22, 0.18, t);
      rArmX = lerpKey(-0.58, -0.55, t);
      rArmY = lerpKey(-0.22, -0.18, t);
      rElbowX = lerpKey(-0.35, -0.45, t);
      lArmX = lerpKey(-0.58, -0.58, t);
      lArmY = lerpKey(0.42, 0.32, t);
      lElbowX = lerpKey(-0.4, -0.55, t);
      sashRotX = lerpKey(-0.36, -0.18, t);
    }
    headRotX = -torsoRotX * 0.42;
    headRotY = -torsoRotY * 0.65;
  }

  if (opts.recoil) {
    torsoRotX -= 0.28;
    shieldRotY = 0.72;
  }

  // Smooth damping across all articulated joints
  const k = dt > 0 && !opts.contactFrame ? dampSpeed : 100000;
  refs.torsoGroup.position.y = THREE.MathUtils.damp(refs.torsoGroup.position.y, torsoY, k, Math.max(dt, 0.001));
  refs.torsoGroup.position.z = THREE.MathUtils.damp(refs.torsoGroup.position.z, torsoZ, k, Math.max(dt, 0.001));
  refs.torsoGroup.rotation.x = THREE.MathUtils.damp(refs.torsoGroup.rotation.x, torsoRotX, k, Math.max(dt, 0.001));
  refs.torsoGroup.rotation.y = THREE.MathUtils.damp(refs.torsoGroup.rotation.y, torsoRotY, k, Math.max(dt, 0.001));

  refs.headGroup.rotation.x = THREE.MathUtils.damp(refs.headGroup.rotation.x, headRotX, k, Math.max(dt, 0.001));
  refs.headGroup.rotation.y = THREE.MathUtils.damp(refs.headGroup.rotation.y, headRotY, k, Math.max(dt, 0.001));

  refs.sashFlap.rotation.x = THREE.MathUtils.damp(refs.sashFlap.rotation.x, sashRotX, k, Math.max(dt, 0.001));
  refs.sashFlap.rotation.z = THREE.MathUtils.damp(refs.sashFlap.rotation.z, sashRotZ, k, Math.max(dt, 0.001));

  refs.leftHip.rotation.x = THREE.MathUtils.damp(refs.leftHip.rotation.x, lHipX, k, Math.max(dt, 0.001));
  refs.leftKnee.rotation.x = THREE.MathUtils.damp(refs.leftKnee.rotation.x, lKneeX, k, Math.max(dt, 0.001));
  refs.rightHip.rotation.x = THREE.MathUtils.damp(refs.rightHip.rotation.x, rHipX, k, Math.max(dt, 0.001));
  refs.rightKnee.rotation.x = THREE.MathUtils.damp(refs.rightKnee.rotation.x, rKneeX, k, Math.max(dt, 0.001));

  refs.leftArmPivot.rotation.set(
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.x, lArmX, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.y, lArmY, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.leftArmPivot.rotation.z, lArmZ, k, Math.max(dt, 0.001)),
  );
  refs.leftElbowPivot.rotation.x = THREE.MathUtils.damp(refs.leftElbowPivot.rotation.x, lElbowX, k, Math.max(dt, 0.001));

  refs.shieldPivot.position.x = THREE.MathUtils.damp(refs.shieldPivot.position.x, shieldPosX, k, Math.max(dt, 0.001));
  refs.shieldPivot.position.z = THREE.MathUtils.damp(refs.shieldPivot.position.z, shieldPosZ, k, Math.max(dt, 0.001));
  refs.shieldPivot.rotation.set(
    THREE.MathUtils.damp(refs.shieldPivot.rotation.x, shieldRotX, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.shieldPivot.rotation.y, shieldRotY, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.shieldPivot.rotation.z, shieldRotZ, k, Math.max(dt, 0.001)),
  );

  refs.rightArmPivot.rotation.set(
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.x, rArmX, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.y, rArmY, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.rightArmPivot.rotation.z, rArmZ, k, Math.max(dt, 0.001)),
  );
  refs.rightElbowPivot.rotation.set(
    THREE.MathUtils.damp(refs.rightElbowPivot.rotation.x, rElbowX, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.rightElbowPivot.rotation.y, rElbowY, k, Math.max(dt, 0.001)),
    THREE.MathUtils.damp(refs.rightElbowPivot.rotation.z, rElbowZ, k, Math.max(dt, 0.001)),
  );

  // Slash arc trail visibility & transform (kept cleanly above plinth surface)
  if (slashAlpha > 0.03) {
    refs.slashArcMesh.visible = true;
    refs.slashArcMat.opacity = slashAlpha;
    refs.slashArcMesh.position.set(0.02, 0.56, 0.12);
    refs.slashArcMesh.rotation.set(0.14, slashRotY, slashRotZ);
    refs.slashArcMesh.scale.setScalar(slashScale);
  } else {
    refs.slashArcMesh.visible = false;
    refs.slashArcMat.opacity = 0;
  }

  return {
    mineImpactTriggered,
    attackHitFrame,
    minePhase,
    attackPhase,
  };
}

/** Disposes geometries, materials, and textures owned by an isolated preview rig (meshes & lines). */
export function disposeRigObject(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh & THREE.Line;
    if (!m.isMesh && !m.isLine) return;
    m.geometry?.dispose();
    if (Array.isArray(m.material)) {
      m.material.forEach((mat) => mats.add(mat));
    } else if (m.material) {
      mats.add(m.material);
    }
  });
  mats.forEach((mat) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map) texs.add(std.map);
    mat.dispose();
  });
  texs.forEach((t) => t.dispose());
}

/** Disposes geometries and local resources created for an isolated preview rig. */
export function disposeMagarRig(refs: MagarRigRefs): void {
  disposeRigObject(refs.root);
}
