import * as THREE from 'three';
import type { GraphicsQuality } from './types';

const MAX_SPARKS = 256;
const MAX_RINGS = 24;
const LIMITS = { low: 48, medium: 128, high: MAX_SPARKS } as const;
interface Spark {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number; size: number; roll: number; color: THREE.Color;
}
interface Pulse { x: number; y: number; z: number; age: number; life: number; radius: number; color: THREE.Color }

/** Bounded, two-draw-call feedback for combat, harvesting and reward events. */
export class RealmEffects {
  readonly group = new THREE.Group();
  private sparks: Spark[] = [];
  private rings: Pulse[] = [];
  private quality: GraphicsQuality = 'high';
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly ringMesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  constructor(private readonly random: () => number = Math.random) {
    const sparkGeometry = new THREE.OctahedronGeometry(1, 0);
    const ringGeometry = new THREE.RingGeometry(0.88, 1, 36);
    ringGeometry.rotateX(-Math.PI / 2);
    this.sparkMesh = new THREE.InstancedMesh(sparkGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);
    this.ringMesh = new THREE.InstancedMesh(ringGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), MAX_RINGS);
    for (const mesh of [this.sparkMesh, this.ringMesh]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Initialize instance colors before the renderer first compiles the material.
      mesh.setColorAt(0, new THREE.Color(0xffffff));
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
    }
    this.ringMesh.renderOrder = 3;
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const overflow = this.sparks.length - LIMITS[quality];
    if (overflow > 0) this.sparks.splice(0, overflow);
    if (quality === 'low') this.rings.length = 0;
    this.syncMeshes();
  }

  get activeCount(): number { return this.sparks.length; }
  get activePulseCount(): number { return this.rings.length; }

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
  }

  dispose(): void {
    for (const mesh of [this.sparkMesh, this.ringMesh]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.group.clear();
    this.sparks.length = this.rings.length = 0;
  }
}
