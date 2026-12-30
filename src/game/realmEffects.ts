import * as THREE from 'three';
import type { GraphicsQuality } from './types';

const MAX_SPARKS = 256;
const MAX_RINGS = 24;
const MAX_PUFFS = 192;
const LIMITS = { low: 48, medium: 128, high: MAX_SPARKS } as const;
const PUFF_LIMITS = { low: 48, medium: 112, high: MAX_PUFFS } as const;

interface Spark {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number; size: number; roll: number; color: THREE.Color;
}
interface Pulse { x: number; y: number; z: number; age: number; life: number; radius: number; color: THREE.Color }
interface SmokePuff {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  buoyancy: number;
  drag: number;
  swirl: number;
  age: number;
  life: number;
  startSize: number;
  endSize: number;
  rot: number;
  spin: number;
  opacity: number;
  color: THREE.Color;
  endColor: THREE.Color;
}

const PUFF_VERT = /* glsl */ `
  attribute float aAlpha;
  attribute vec3 aColor;
  attribute float aRot;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float c = cos(aRot);
    float s = sin(aRot);
    vec2 centered = uv - 0.5;
    vUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
    vColor = aColor;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const PUFF_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    // Soft multi-lobe billowing silhouette with zero external texture dependency.
    float lobe1 = length(p - vec2(0.22, 0.14));
    float lobe2 = length(p + vec2(0.20, 0.10));
    float lobe3 = length(p - vec2(-0.08, -0.22));
    float puff = min(d * 0.96, min(lobe1 + 0.14, min(lobe2 + 0.16, lobe3 + 0.18)));
    float mask = smoothstep(0.95, 0.18, puff);
    float shade = 0.78 + 0.22 * clamp(p.y * 0.6 + 0.5, 0.0, 1.0);
    float alpha = mask * vAlpha;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vColor * shade, alpha);
  }
`;

/** Bounded, three-draw-call feedback for sparks, pulses, and billowing dust/smoke plumes. */
export class RealmEffects {
  readonly group = new THREE.Group();
  private sparks: Spark[] = [];
  private rings: Pulse[] = [];
  private puffs: SmokePuff[] = [];
  private quality: GraphicsQuality = 'high';
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly ringMesh: THREE.InstancedMesh;
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly puffAlphaAttr: THREE.InstancedBufferAttribute;
  private readonly puffColorAttr: THREE.InstancedBufferAttribute;
  private readonly puffRotAttr: THREE.InstancedBufferAttribute;
  private readonly camQuat = new THREE.Quaternion();
  private readonly matrix = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  constructor(private readonly random: () => number = Math.random) {
    const sparkGeometry = new THREE.OctahedronGeometry(1, 0);
    const ringGeometry = new THREE.RingGeometry(0.88, 1, 36);
    ringGeometry.rotateX(-Math.PI / 2);
    const puffGeometry = new THREE.PlaneGeometry(1, 1);
    this.puffAlphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1);
    this.puffColorAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 3), 3);
    this.puffRotAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1);
    this.puffAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.puffColorAttr.setUsage(THREE.DynamicDrawUsage);
    this.puffRotAttr.setUsage(THREE.DynamicDrawUsage);
    puffGeometry.setAttribute('aAlpha', this.puffAlphaAttr);
    puffGeometry.setAttribute('aColor', this.puffColorAttr);
    puffGeometry.setAttribute('aRot', this.puffRotAttr);

    this.sparkMesh = new THREE.InstancedMesh(sparkGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);
    this.ringMesh = new THREE.InstancedMesh(ringGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), MAX_RINGS);
    this.puffMesh = new THREE.InstancedMesh(
      puffGeometry,
      new THREE.ShaderMaterial({
        vertexShader: PUFF_VERT,
        fragmentShader: PUFF_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      MAX_PUFFS,
    );

    for (const mesh of [this.sparkMesh, this.ringMesh]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Initialize instance colors before the renderer first compiles the material.
      mesh.setColorAt(0, new THREE.Color(0xffffff));
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
    }
    this.puffMesh.count = 0;
    this.puffMesh.frustumCulled = false;
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.puffMesh.renderOrder = 4;
    this.group.add(this.puffMesh);
    this.ringMesh.renderOrder = 3;
    // Slight default tilt facing isometric viewer if camera quat hasn't been provided yet.
    this.camQuat.setFromEuler(new THREE.Euler(-0.62, 0.72, 0, 'YXZ'));
  }

  setCameraQuaternion(q: THREE.Quaternion): void {
    this.camQuat.copy(q);
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const overflow = this.sparks.length - LIMITS[quality];
    if (overflow > 0) this.sparks.splice(0, overflow);
    const puffOverflow = this.puffs.length - PUFF_LIMITS[quality];
    if (puffOverflow > 0) this.puffs.splice(0, puffOverflow);
    if (quality === 'low') this.rings.length = 0;
    this.syncMeshes();
  }

  get activeCount(): number { return this.sparks.length; }
  get activePulseCount(): number { return this.rings.length; }
  get activePuffCount(): number { return this.puffs.length; }

  private pushPuff(puff: SmokePuff): void {
    const cap = PUFF_LIMITS[this.quality];
    if (this.puffs.length >= cap) this.puffs.shift();
    this.puffs.push(puff);
  }

  burst(x: number, y: number, z: number, color: number, count: number): void {
    const qualityFactor = this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1;
    if (count <= 0) return;
    const amount = Math.min(LIMITS[this.quality], Math.max(1, Math.round(count * qualityFactor)));
    const spill = this.sparks.length + amount - LIMITS[this.quality];
    if (spill > 0) this.sparks.splice(0, spill);
    const major = count >= 10;
    for (let i = 0; i < amount; i++) {
      const angle = this.random() * Math.PI * 2;
      const speed = 0.7 + this.random() * (major ? 3.4 : 2.0);
      const tint = new THREE.Color(color).lerp(new THREE.Color(0xfff3cf), this.random() * 0.45);
      this.sparks.push({ x, y, z,
        vx: Math.cos(angle) * speed, vy: 1.1 + this.random() * (major ? 4.0 : 2.6), vz: Math.sin(angle) * speed,
        age: 0, life: 0.45 + this.random() * 0.35, size: 0.055 + this.random() * 0.055,
        roll: (this.random() - 0.5) * 12, color: tint });
    }
    if (major && this.quality !== 'low') {
      if (this.rings.length >= MAX_RINGS) this.rings.shift();
      this.rings.push({ x, y: Math.max(0.07, y * 0.35), z, age: 0, life: 0.65,
        radius: Math.min(2.4, 0.8 + count * 0.055), color: new THREE.Color(color) });
    }
  }

  /**
   * Layered monster death animation: expanding gray-brown ground dust collar
   * plus rising billowing dark charcoal smoke column scaled to creature size.
   */
  smokeDeath(x: number, y: number, z: number, scale = 1): void {
    const s = Math.max(0.6, Math.min(2.4, scale));
    const qualityFactor = this.quality === 'low' ? 0.42 : this.quality === 'medium' ? 0.72 : 1;
    const dustCount = Math.max(4, Math.round(12 * qualityFactor));
    const smokeCount = Math.max(3, Math.round(10 * qualityFactor));

    // Low expanding gray-brown ground dust collar.
    for (let i = 0; i < dustCount; i++) {
      const baseAngle = (i / dustCount) * Math.PI * 2 + (this.random() - 0.5) * 0.45;
      const radialSpeed = (1.15 + this.random() * 1.65) * s;
      const c0 = new THREE.Color(0x9b8770).lerp(new THREE.Color(0x7c6d5c), this.random());
      const c1 = new THREE.Color(0x5c5044);
      this.pushPuff({
        x: x + Math.cos(baseAngle) * 0.22 * s,
        y: Math.max(0.18, y * 0.35) + this.random() * 0.28 * s,
        z: z + Math.sin(baseAngle) * 0.22 * s,
        vx: Math.cos(baseAngle) * radialSpeed,
        vy: (0.45 + this.random() * 0.75) * s,
        vz: Math.sin(baseAngle) * radialSpeed,
        buoyancy: 0.45 * s,
        drag: 1.9,
        swirl: (this.random() - 0.5) * 0.9,
        age: 0,
        life: 0.85 + this.random() * 0.55,
        startSize: (0.55 + this.random() * 0.3) * s,
        endSize: (1.55 + this.random() * 0.65) * s,
        rot: this.random() * Math.PI * 2,
        spin: (this.random() - 0.5) * 1.4,
        opacity: 0.72 + this.random() * 0.14,
        color: c0,
        endColor: c1,
      });
    }

    // Rising billowing dark smoke column.
    for (let i = 0; i < smokeCount; i++) {
      const angle = this.random() * Math.PI * 2;
      const drift = (0.25 + this.random() * 0.65) * s;
      const c0 = new THREE.Color(0x463f39).lerp(new THREE.Color(0x2d2825), this.random());
      const c1 = new THREE.Color(0x1f1b19);
      this.pushPuff({
        x: x + Math.cos(angle) * 0.3 * s,
        y: Math.max(0.32, y) + (i / smokeCount) * 0.65 * s,
        z: z + Math.sin(angle) * 0.3 * s,
        vx: Math.cos(angle) * drift,
        vy: (1.25 + this.random() * 1.15) * s,
        vz: Math.sin(angle) * drift,
        buoyancy: 0.9 * s,
        drag: 1.1,
        swirl: (this.random() - 0.5) * 1.25,
        age: 0,
        life: 1.15 + this.random() * 0.65,
        startSize: (0.5 + this.random() * 0.32) * s,
        endSize: (1.85 + this.random() * 0.85) * s,
        rot: this.random() * Math.PI * 2,
        spin: (this.random() - 0.5) * 1.1,
        opacity: 0.68 + this.random() * 0.16,
        color: c0,
        endColor: c1,
      });
    }

    // Subtle earthy shockwave ring beneath the collapsing body.
    if (this.quality !== 'low') {
      if (this.rings.length >= MAX_RINGS) this.rings.shift();
      this.rings.push({
        x,
        y: 0.08,
        z,
        age: 0,
        life: 0.72,
        radius: Math.min(3.2, 1.35 * s),
        color: new THREE.Color(0x9b8262),
      });
    }
  }

  /** Lightweight settling dust/smoke wisp emitted during monster collapse or heavy strikes. */
  dustWisp(x: number, y: number, z: number, scale = 1, dark = false): void {
    const s = Math.max(0.45, Math.min(2.2, scale));
    const count = this.quality === 'low' ? 1 : dark ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const angle = this.random() * Math.PI * 2;
      const spd = (0.2 + this.random() * 0.45) * s;
      const startCol = dark ? new THREE.Color(0x3f3934) : new THREE.Color(0x96836d);
      const endCol = dark ? new THREE.Color(0x211e1b) : new THREE.Color(0x5b4e42);
      this.pushPuff({
        x: x + Math.cos(angle) * 0.18 * s,
        y: Math.max(0.14, y),
        z: z + Math.sin(angle) * 0.18 * s,
        vx: Math.cos(angle) * spd,
        vy: (0.55 + this.random() * 0.55) * s,
        vz: Math.sin(angle) * spd,
        buoyancy: 0.55 * s,
        drag: 1.5,
        swirl: (this.random() - 0.5) * 0.8,
        age: 0,
        life: 0.65 + this.random() * 0.45,
        startSize: (0.34 + this.random() * 0.18) * s,
        endSize: (0.95 + this.random() * 0.42) * s,
        rot: this.random() * Math.PI * 2,
        spin: (this.random() - 0.5) * 1.2,
        opacity: dark ? 0.58 : 0.52,
        color: startCol,
        endColor: endCol,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.age += dt;
      if (p.age >= p.life) { this.sparks.splice(i, 1); continue; }
      p.vy -= 7.5 * dt;
      p.x += p.vx * dt; p.y = Math.max(0.06, p.y + p.vy * dt); p.z += p.vz * dt;
      if (p.y === 0.06 && p.vy < 0) { p.vy *= -0.24; p.vx *= 0.72; p.vz *= 0.72; }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].age += dt;
      if (this.rings[i].age >= this.rings[i].life) this.rings.splice(i, 1);
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const f = this.puffs[i];
      f.age += dt;
      if (f.age >= f.life) { this.puffs.splice(i, 1); continue; }
      const damp = Math.max(0, 1 - f.drag * dt);
      f.vx *= damp;
      f.vz *= damp;
      f.vy += (f.buoyancy - f.vy * 0.35) * dt;
      f.x += (f.vx + Math.sin(f.age * 3.1 + f.rot) * f.swirl * 0.35) * dt;
      f.y = Math.max(0.12, f.y + f.vy * dt);
      f.z += (f.vz + Math.cos(f.age * 2.7 + f.rot) * f.swirl * 0.35) * dt;
      f.rot += f.spin * dt;
    }
    this.syncMeshes();
  }

  private syncMeshes(): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i], t = s.age / s.life;
      const scale = s.size * Math.max(0.05, 1 - t * t);
      this.matrix.position.set(s.x, s.y, s.z);
      this.matrix.rotation.set(s.age * s.roll, s.roll * 0.33, -s.age * s.roll * 0.7);
      this.matrix.scale.set(scale * 0.62, scale * (1.7 - t * 0.6), scale * 0.62);
      this.matrix.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.matrix.matrix);
      this.sparkMesh.setColorAt(i, this.tint.copy(s.color).multiplyScalar(1 - t * 0.50));
    }
    this.sparkMesh.count = this.sparks.length;
    if (this.sparks.length) { this.sparkMesh.instanceMatrix.needsUpdate = true; this.sparkMesh.instanceColor!.needsUpdate = true; }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i], t = r.age / r.life;
      const scale = r.radius * (0.18 + 0.82 * (1 - Math.pow(1 - t, 2)));
      this.matrix.position.set(r.x, r.y, r.z);
      this.matrix.rotation.set(0, 0, 0);
      this.matrix.scale.setScalar(scale);
      this.matrix.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.matrix.matrix);
      this.ringMesh.setColorAt(i, this.tint.copy(r.color).multiplyScalar((1 - t) * (1 - t)));
    }
    this.ringMesh.count = this.rings.length;
    if (this.rings.length) { this.ringMesh.instanceMatrix.needsUpdate = true; this.ringMesh.instanceColor!.needsUpdate = true; }

    const alphaArr = this.puffAlphaAttr.array as Float32Array;
    const colorArr = this.puffColorAttr.array as Float32Array;
    const rotArr = this.puffRotAttr.array as Float32Array;
    for (let i = 0; i < this.puffs.length; i++) {
      const f = this.puffs[i];
      const t = f.age / f.life;
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      const size = f.startSize + (f.endSize - f.startSize) * easeOut;
      // Quick bloom-in then smooth long fade-out.
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = Math.pow(1 - t, 1.35);
      this.matrix.position.set(f.x, f.y, f.z);
      this.matrix.quaternion.copy(this.camQuat);
      this.matrix.scale.setScalar(size);
      this.matrix.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.matrix.matrix);
      this.tint.copy(f.color).lerp(f.endColor, t);
      colorArr[i * 3] = this.tint.r;
      colorArr[i * 3 + 1] = this.tint.g;
      colorArr[i * 3 + 2] = this.tint.b;
      alphaArr[i] = f.opacity * fadeIn * fadeOut;
      rotArr[i] = f.rot;
    }
    this.puffMesh.count = this.puffs.length;
    if (this.puffs.length) {
      this.puffMesh.instanceMatrix.needsUpdate = true;
      this.puffAlphaAttr.needsUpdate = true;
      this.puffColorAttr.needsUpdate = true;
      this.puffRotAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of [this.sparkMesh, this.ringMesh, this.puffMesh]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.group.clear();
    this.sparks.length = this.rings.length = this.puffs.length = 0;
  }
}
