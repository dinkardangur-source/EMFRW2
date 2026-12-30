import * as THREE from 'three';
import { BuildingType, MONSTER_TYPES, MonsterType, TROOP_TYPES, TroopType } from './types';
import { SHRINE_TIER_META, ShrineTier } from './worldSearch';
import { buildMagarInfantryRig } from './magarRig';
import { buildLimbuArcherRig } from './limbuRig';
import { buildThakuriCavalryRig } from './thakuriRig';
import { createSurfaceTextures, type SurfaceKind } from './surfaceTextures';
import { heritageRoofGeometry, canopyGeometry } from './heritageGeometry';

export interface GlowingEntry {
  mat: THREE.MeshStandardMaterial;
  base: number;
}

export interface WaveFlagEntry {
  mesh: THREE.Mesh;
  basePos: Float32Array;
  width: number;
  phase: number;
  amp: number;
  freq: number;
  vertical?: boolean;
}

/**
 * Updates subdivided flag vertices with a smooth traveling wind ripple
 * while keeping the pole edge (x ≈ 0, or top edge when vertical) pinned.
 */
export function animateWaveFlags(
  entries: WaveFlagEntry[] | undefined,
  time: number,
  speed = 4.2,
): void {
  if (!entries || entries.length === 0) return;
  for (let e = 0; e < entries.length; e++) {
    const f = entries[e];
    const geo = f.mesh.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) continue;
    const base = f.basePos;
    const w = f.width || 1;
    const arr = pos.array as Float32Array;
    if (f.vertical) {
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i];
        const by = base[i + 1];
        const bz = base[i + 2];
        // Vertical banner pinned at top (by = 0 -> bottom by = -w)
        const factor = Math.min(1, Math.max(0, -by / w));
        const wave = Math.sin(time * (speed * 0.72) + by * 4.5 + f.phase) * f.amp * factor * factor;
        const twist = Math.cos(time * (speed * 0.55) + bx * 3.0 + f.phase) * (f.amp * 0.35) * factor;
        arr[i] = bx;
        arr[i + 1] = by;
        arr[i + 2] = bz + wave + twist;
      }
    } else {
      for (let i = 0; i < arr.length; i += 3) {
        const bx = base[i];
        const by = base[i + 1];
        const bz = base[i + 2];
        // Horizontal pennant pinned at pole edge (bx = 0 -> tip bx = w)
        const factor = Math.min(1, Math.max(0, bx / w));
        const wave = Math.sin(time * speed - bx * f.freq + f.phase) * f.amp * factor;
        const droop = Math.sin(time * (speed * 0.5) + f.phase) * 0.015 * factor;
        arr[i] = bx;
        arr[i + 1] = by + droop;
        arr[i + 2] = bz + wave;
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

export class ModelLibrary {
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  private texCache = new Map<string, THREE.CanvasTexture>();
  private resourceTemplates = new Map<string, THREE.Group>();
  private surfaceDetail = true;
  private surfaceBumps = new Map<THREE.MeshStandardMaterial, THREE.Texture>();
  readonly glowing: GlowingEntry[] = [];

  stdMat(key: string, opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const existing = this.matCache.get(key);
    if (existing) return existing;
    // Reuse a tiny procedural albedo/height pair across all assets of each surface type.
    // Explicit art textures (for example the citadel masonry and roof tiles) take precedence.
    const surface: SurfaceKind | undefined = /trunk|rootFlare/i.test(key) ? 'bark'
      : /leaf|pine|bush|wheat|cactus/i.test(key) ? 'foliage'
      : /stone|rock|plinth|brick|terra|stucco/i.test(key) ? 'stone'
      : /wood|timber|fence/i.test(key) ? 'timber'
      : /steel|goldOre|bGold|citGold|lmGold/i.test(key) ? 'metal'
      : /soil/i.test(key) ? 'soil' : undefined;
    let relief: THREE.Texture | undefined;
    if (surface && !opts.map && !opts.bumpMap && !opts.normalMap) {
      const colorKey = `surface-${surface}-color`, bumpKey = `surface-${surface}-bump`;
      if (!this.texCache.has(colorKey)) {
        const textures = createSurfaceTextures(surface);
        this.texCache.set(colorKey, textures.color);
        this.texCache.set(bumpKey, textures.bump);
      }
      relief = this.texCache.get(bumpKey);
      opts = { ...opts, map: this.texCache.get(colorKey), bumpMap: this.surfaceDetail ? relief : null,
        bumpScale: surface === 'metal' ? 0.016 : surface === 'foliage' ? 0.045 : 0.075 };
    }
    const mat = new THREE.MeshStandardMaterial(opts);
    if (relief) this.surfaceBumps.set(mat, relief);
    if (opts.emissive && opts.emissive !== 0x000000) {
      this.glowing.push({ mat, base: opts.emissiveIntensity ?? 0.7 });
    }
    this.matCache.set(key, mat);
    return mat;
  }

  /** Low graphics retains painted albedo but skips extra per-fragment bump sampling. */
  setSurfaceDetail(enabled: boolean): void {
    if (this.surfaceDetail === enabled) return;
    this.surfaceDetail = enabled;
    for (const [mat, bump] of this.surfaceBumps) {
      mat.bumpMap = enabled ? bump : null;
      mat.needsUpdate = true;
    }
  }

  private enableShadow(obj: THREE.Object3D, cast = true, receive = true): THREE.Group {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = cast;
        child.receiveShadow = receive;
      }
    });
    return obj as THREE.Group;
  }

  private getHistoricBrickTexture(): THREE.CanvasTexture {
    const key='heritageBrick';const cached=this.texCache.get(key);if(cached)return cached;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d')!;
    let seed=1889; const rnd=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
    ctx.fillStyle='#514536';ctx.fillRect(0,0,256,256);
    for(let r=0;r<12;r++)for(let c=-1;c<7;c++){
      const x=c*44+(r%2)*22,y=r*22;const shade=100+Math.floor(rnd()*38);
      ctx.fillStyle=`rgb(${shade+37},${shade-11},${shade-27})`;ctx.fillRect(x+1.5,y+1.5,41,18.2);
      ctx.fillStyle='rgba(245,190,139,.22)';ctx.fillRect(x+2,y+1.5,40,1.6);
      ctx.fillStyle='rgba(37,24,15,.28)';ctx.fillRect(x+2,y+17.8,40,1.7);
      for(let i=0;i<24;i++){ctx.fillStyle=rnd()>.5?'rgba(35,22,14,.14)':'rgba(245,198,140,.12)';ctx.fillRect(x+2+rnd()*40,y+3+rnd()*14,1+rnd()*3,1);}
    }
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(1.4,1.2);tex.anisotropy=4;this.texCache.set(key,tex);return tex;
  }

  private getHistoricRoofTexture(enemy:boolean):THREE.CanvasTexture {
    const key=`heritageRoof-${enemy}`;const cached=this.texCache.get(key);if(cached)return cached;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d')!;
    let seed=2719; const rnd=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
    ctx.fillStyle=enemy?'#422922':'#243138';ctx.fillRect(0,0,256,256);
    for(let r=0;r<13;r++)for(let c=-1;c<13;c++){
      const x=c*22+(r%2)*11,y=r*20;const v=Math.floor(rnd()*19);
      const grad=ctx.createLinearGradient(x,y,x+20,y);grad.addColorStop(0,enemy?'#56352b':'#26393d');
      grad.addColorStop(.4,enemy?`rgb(${106+v},${66+v},${44+v})`:`rgb(${50+v},${70+v},${77+v})`);grad.addColorStop(1,enemy?'#583328':'#24363b');
      ctx.fillStyle=grad;ctx.fillRect(x+1,y+1,20,18);
      ctx.fillStyle='rgba(0,0,0,.34)';ctx.fillRect(x+1,y+17,20,2);ctx.fillStyle='rgba(230,215,171,.17)';ctx.fillRect(x+2,y+2,18,1);
    }
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;this.texCache.set(key,tex);return tex;
  }

  private getCastleMasonryTexture(): THREE.CanvasTexture {
    const key = 'castleMasonryTex';
    const hit = this.texCache.get(key);
    if (hit) return hit;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    // Crisp pale ivory plaster base
    ctx.fillStyle = '#e5e7ec';
    ctx.fillRect(0, 0, size, size);

    // Scattered subtle pale-grey ashlar stone brick accents matching reference tower texture
    let seed = 9187;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const rows = 10;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const off = (r % 2) * 26;
      for (let col = -1; col < 6; col++) {
        if (rnd() > 0.36) continue;
        const x = col * 52 + off;
        const w = 34 + rnd() * 14;
        const h = rowH - 6;
        const lum = Math.round(202 + rnd() * 20);
        ctx.fillStyle = `rgba(${lum - 2}, ${lum}, ${lum + 5}, 0.72)`;
        ctx.fillRect(x, y + 3, w, h);
        ctx.strokeStyle = 'rgba(138, 146, 160, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y + 3, w, h);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    this.texCache.set(key, tex);
    return tex;
  }

  private getSandstoneApronTexture(): THREE.CanvasTexture {
    const key = 'castleApronTex';
    const hit = this.texCache.get(key);
    if (hit) return hit;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c8b693';
    ctx.fillRect(0, 0, size, size);

    const step = 32;
    let seed = 2027;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let y = 0; y < size; y += step) {
      const off = ((y / step) % 2) * (step / 2);
      for (let x = -step; x < size + step; x += step) {
        const lum = Math.round(218 + rnd() * 18);
        ctx.fillStyle = `rgb(${lum}, ${lum - 14}, ${lum - 38})`;
        ctx.fillRect(x + off + 2, y + 2, step - 4, step - 4);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    this.texCache.set(key, tex);
    return tex;
  }

  private getStainedGlassTexture(isEnemy: boolean): THREE.CanvasTexture {
    const key = isEnemy ? 'stainedGlassEnemy' : 'stainedGlassRoyal';
    const hit = this.texCache.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    // Deep glass background
    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    if (isEnemy) {
      grad.addColorStop(0, '#ff8e52');
      grad.addColorStop(0.5, '#b82520');
      grad.addColorStop(1, '#581111');
    } else {
      grad.addColorStop(0, '#62b6ff');
      grad.addColorStop(0.45, '#2b6cb0');
      grad.addColorStop(1, '#1e3a6d');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 192);

    // Ornate golden diamond latticework matching the center keep window
    ctx.strokeStyle = isEnemy ? '#f5b942' : '#f4cf5d';
    ctx.lineWidth = 7;
    for (let y = -64; y < 256; y += 52) {
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.lineTo(118, y + 26);
      ctx.lineTo(64, y + 52);
      ctx.lineTo(10, y + 26);
      ctx.closePath();
      ctx.stroke();
    }
    // Center bright gem medallion
    ctx.fillStyle = isEnemy ? '#ffe28a' : '#d6f4ff';
    ctx.beginPath();
    ctx.moveTo(64, 62);
    ctx.lineTo(86, 94);
    ctx.lineTo(64, 126);
    ctx.lineTo(42, 94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texCache.set(key, tex);
    return tex;
  }

  private createWavingPennantFlag(
    length: number,
    height: number,
    mat: THREE.Material,
    phase: number,
  ): { mesh: THREE.Mesh; entry: WaveFlagEntry } {
    const segX = 10;
    const segY = 3;
    const geo = new THREE.PlaneGeometry(length, height, segX, segY);
    // Shift so left edge sits at x = 0 (pinned to flagpole) and tapers into a sleek pennant notch
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + length * 0.5;
      const y = pos.getY(i);
      const t = x / length; // 0 at pole, 1 at tail tip
      const taper = 1 - t * 0.38;
      // Swallowtail V-notch cutout at the trailing end
      const ny = y / (height * 0.5);
      const notch = t > 0.78 ? (1 - Math.abs(ny)) * 0.14 * ((t - 0.78) / 0.22) * length : 0;
      pos.setXYZ(i, x - notch, y * taper, 0);
    }
    geo.computeVertexNormals();
    const basePos = new Float32Array((pos.array as Float32Array).length);
    basePos.set(pos.array as Float32Array);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return {
      mesh,
      entry: { mesh, basePos, width: length, phase, amp: length * 0.14, freq: 6.2 },
    };
  }

  private createVerticalBanner(
    width: number,
    height: number,
    mat: THREE.Material,
    phase: number,
  ): { mesh: THREE.Mesh; entry: WaveFlagEntry } {
    const geo = new THREE.PlaneGeometry(width, height, 3, 7);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i) - height * 0.5; // top pinned at y = 0
      // Subtle shield-point tip at the bottom of the hanging banner
      const t = -y / height;
      const nx = Math.abs(x) / (width * 0.5);
      const pointDrop = t > 0.78 ? (1 - nx) * height * 0.18 * ((t - 0.78) / 0.22) : 0;
      pos.setXYZ(i, x, y - pointDrop, 0);
    }
    geo.computeVertexNormals();
    const basePos = new Float32Array((pos.array as Float32Array).length);
    basePos.set(pos.array as Float32Array);

    const mesh = new THREE.Mesh(geo, mat);
    return {
      mesh,
      entry: { mesh, basePos, width: height, phase, amp: 0.032, freq: 5.0, vertical: true },
    };
  }

  private createSnowflakeCrystal(mat: THREE.Material): THREE.Group {
    const cg = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat);
    core.scale.set(1, 1, 0.55);
    cg.add(core);
    // 6-ray ornate crystalline snowflake starburst matching the reference spire finial
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), mat);
      arm.scale.set(0.55, 4.9, 0.45);
      arm.rotation.z = (i * Math.PI) / 3;
      cg.add(arm);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const rx = Math.cos(a) * 0.16;
      const ry = Math.sin(a) * 0.16;
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat);
      node.position.set(rx, ry, 0);
      node.rotation.z = a;
      node.scale.set(0.7, 1.35, 0.55);
      cg.add(node);
    }
    // Cross perpendicular crystal vane so the finial sparkles from every camera angle
    const perp = cg.clone();
    perp.rotation.y = Math.PI / 2;
    const wrap = new THREE.Group();
    wrap.add(cg, perp);
    return wrap;
  }

  dispose(): void {
    // Resource instances share template geometries. Dispose each exactly once at shutdown.
    const geometries = new Set<THREE.BufferGeometry>();
    for (const template of this.resourceTemplates.values()) template.traverse(obj => {
      if (obj instanceof THREE.Mesh) geometries.add(obj.geometry);
    });
    geometries.forEach(g => g.dispose());
    this.resourceTemplates.clear();
    this.matCache.forEach((m) => m.dispose());
    this.matCache.clear();
    this.surfaceBumps.clear();
    this.texCache.forEach((t) => t.dispose());
    this.texCache.clear();
  }

  createResourceMesh(kind: string): THREE.Group {
    const cached = this.resourceTemplates.get(kind);
    if (cached) return cached.clone(true);
    const g = new THREE.Group();
    if (kind === 'oak') {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.18, 0.95, 10, 3),
        this.stdMat('trunk', { color: 0x6b4728, roughness: 0.94, metalness: 0.02 }),
      );
      trunk.position.y = 0.475;
      const rootFlare = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.2, 6),
        this.stdMat('trunk', { color: 0x6b4728, roughness: 0.94 }),
      );
      rootFlare.position.y = 0.08;
      const leafMat = this.stdMat('oakLeaf', { color: 0x45633a, roughness: 0.88, vertexColors:true });
      const c1 = new THREE.Mesh(canopyGeometry(0.46,1), leafMat);
      c1.position.set(0, 1.05, 0);
      const c2 = new THREE.Mesh(
        canopyGeometry(0.32,2),
        this.stdMat('oakLeaf2', { color: 0x68804b, roughness: 0.88, vertexColors:true }),
      );
      c2.position.set(0.22, 1.24, 0.15);
      const c3 = new THREE.Mesh(canopyGeometry(0.30,3), leafMat);
      c3.position.set(-0.22, 0.96, -0.14);
      c1.scale.set(1.22, 0.82, 1.05);
      c2.scale.set(0.95, 0.9, 1.15);
      c3.scale.set(1.15, 0.85, 0.9);
      g.add(trunk, rootFlare, c1, c2, c3);
      const crownTip=new THREE.Mesh(canopyGeometry(.26,4),leafMat);crownTip.position.set(-.08,1.43,-.08);g.add(crownTip);
      const flankLobe=new THREE.Mesh(canopyGeometry(.23,5),leafMat);flankLobe.position.set(.33,.99,-.08);g.add(flankLobe);
      // Forked branches break the toy-like silhouette while keeping the original footprint.
      for (const side of [-1, 1]) {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 0.43, 7), trunk.material);
        branch.position.set(side * 0.16, 0.72, 0.02);
        branch.rotation.z = -side * 0.62;
        g.add(branch);
      }
    } else if (kind === 'pine' || kind === 'snowpine') {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.14, 0.72, 6),
        this.stdMat('trunk', { color: 0x6b4728, roughness: 0.94 }),
      );
      trunk.position.y = 0.36;
      g.add(trunk);
      const pMat = this.stdMat(`pine_${kind}`, {
        color: kind === 'snowpine' ? 0xd3e0dc : 0x305a38,
        roughness: kind === 'snowpine' ? 0.65 : 0.88,
      });
      for (let i = 0; i < 5; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.49 - i * 0.076, 0.62, 12, 2), pMat);
        cone.position.y = 0.68 + i * 0.265;
        cone.rotation.y = i * 0.62;
        cone.scale.set(1, 1, 0.91 + i * 0.04);
        g.add(cone);
      }
      if (kind === 'snowpine') {
        const inner = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 0.52, 6),
          this.stdMat('pine_under', { color: 0x26523b, roughness: 0.92 }),
        );
        inner.position.y = 0.54;
        g.add(inner);
      }
    } else if (kind === 'cactus') {
      const cMat = this.stdMat('cactus', { color: 0x438e46, roughness: 0.78 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 7), cMat);
      stem.position.y = 0.575;
      const a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.45, 6), cMat);
      a1.position.set(0.22, 0.68, 0);
      a1.rotation.z = -0.35;
      const a2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.38, 6), cMat);
      a2.position.set(-0.2, 0.54, 0);
      a2.rotation.z = 0.4;
      const flower = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08, 0),
        this.stdMat('cFlower', { color: 0xff6b8b, roughness: 0.5 }),
      );
      flower.position.set(0, 1.18, 0);
      g.add(stem, a1, a2, flower);
    } else if (kind === 'stone') {
      const r1 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.36, 0),
        this.stdMat('rockRes', { color: 0x8d959e, roughness: 0.9, flatShading: true }),
      );
      r1.position.set(0, 0.24, 0);
      r1.scale.set(1.15, 0.85, 1.0);
      const r2 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.22, 0),
        this.stdMat('rockDark', { color: 0x626a73, roughness: 0.94, flatShading: true }),
      );
      r2.position.set(0.26, 0.14, 0.15);
      const r3 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.16, 0),
        this.stdMat('rockRes', { color: 0x8d959e, roughness: 0.9, flatShading: true }),
      );
      r3.position.set(-0.22, 0.11, 0.18);
      g.add(r1, r2, r3);
    } else if (kind === 'gold') {
      const base = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.35, 0),
        this.stdMat('goldRock', { color: 0x4b4e57, roughness: 0.92, flatShading: true }),
      );
      base.position.y = 0.22;
      base.scale.set(1.12, 0.82, 1.0);
      g.add(base);
      const gm = this.stdMat('goldOre', {
        color: 0xffcb42,
        metalness: 0.88,
        roughness: 0.2,
        emissive: 0x6b4200,
        emissiveIntensity: 0.35,
      });
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const nug = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), gm);
        nug.position.set(Math.cos(ang) * 0.22, 0.34 + (i % 2) * 0.08, Math.sin(ang) * 0.22);
        nug.rotation.set(i, i * 0.7, 0);
        g.add(nug);
      }
    } else if (kind === 'crystal') {
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.4, 0.12, 6),
        this.stdMat('rockDark', { color: 0x626a73, roughness: 0.94, flatShading: true }),
      );
      plinth.position.y = 0.06;
      g.add(plinth);
      const cm = this.stdMat('manaCrys', {
        color: 0x42e9ff,
        emissive: 0x0b7da8,
        emissiveIntensity: 0.95,
        roughness: 0.12,
        metalness: 0.35,
      });
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 + (i === 0 ? 0.08 : 0), 0), cm);
        sp.scale.set(0.72, 2.25 - i * 0.32, 0.72);
        const a = (i / 4) * Math.PI * 2;
        sp.position.set(i === 0 ? 0 : Math.cos(a) * 0.18, 0.46 - i * 0.05, i === 0 ? 0 : Math.sin(a) * 0.18);
        sp.rotation.z = i === 0 ? 0 : (i - 2) * 0.22;
        g.add(sp);
      }
    } else if (kind === 'berry') {
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 0),
        this.stdMat('bush', { color: 0x3b8036, roughness: 0.88 }),
      );
      bush.position.y = 0.22;
      bush.scale.set(1.1, 0.8, 1.1);
      g.add(bush);
      const bm = this.stdMat('berryRed', { color: 0xe63946, roughness: 0.32 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), bm);
        dot.position.set(Math.cos(a) * 0.24, 0.28 + (i % 2) * 0.1, Math.sin(a) * 0.24);
        g.add(dot);
      }
    } else if (kind === 'wheat') {
      // Rich golden terraced Farm plot resource deposit
      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.06, 0.88),
        this.stdMat('farmSoil', { color: 0x6b4725, roughness: 0.96 }),
      );
      soil.position.y = 0.03;
      const wood = this.stdMat('farmFence', { color: 0x8d6338, roughness: 0.88 });
      const wheatMat = this.stdMat('farmWheat', { color: 0xebb93d, roughness: 0.86 });
      const hayMat = this.stdMat('farmHay', { color: 0xf4ce63, roughness: 0.9 });
      g.add(soil);
      for (const sx of [-0.3, 0, 0.3]) {
        for (const sz of [-0.28, 0, 0.28]) {
          const clump = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24 + ((sx + sz) === 0 ? 0.08 : 0), 0.14), wheatMat);
          clump.position.set(sx, 0.16, sz);
          g.add(clump);
        }
      }
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 8), hayMat);
      bale.rotation.z = Math.PI / 2;
      bale.position.set(0.18, 0.19, 0.14);
      const railN = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.05), wood);
      railN.position.set(0, 0.22, -0.42);
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.06), wood);
      postL.position.set(-0.4, 0.14, -0.42);
      const postR = postL.clone();
      postR.position.x = 0.4;
      g.add(bale, railN, postL, postR);
    }
    this.enableShadow(g, true, true);
    this.resourceTemplates.set(kind, g);
    return g.clone(true);
  }

  createBuildingMesh(type: BuildingType, isEnemy = false): THREE.Group {
    const g = new THREE.Group();
    const stone = this.stdMat('bStone', { color: 0xb5bcc4, roughness: 0.86, metalness: 0.04 });
    const darkStone = this.stdMat('bDarkStone', { color: 0x626a75, roughness: 0.92, metalness: 0.06 });
    const carvedWood = this.stdMat('bCarvedWood', { color: 0x6e3f23, roughness: 0.82 });
    const timber = this.stdMat('bWood', { color: 0x8a5d34, roughness: 0.86 });
    const brick = this.stdMat('bBrick', { color: 0x9c4835, roughness: 0.82 });
    const gold = this.stdMat('bGold', { color: 0xe8b948, metalness: 0.9, roughness: 0.22 });
    const roofCol = isEnemy ? 0x9b2c2c : 0x2a5f9e;
    const roof = this.stdMat(`bRoof_${roofCol}`, { color: roofCol, roughness: 0.55, metalness: 0.15 });
    const terra = this.stdMat('bTerra', { color: 0xb85239, roughness: 0.72 });
    const winGlow = this.stdMat('bWinGlow', {
      color: 0xffe48c,
      emissive: 0xffb326,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const cyanCrys = this.stdMat('bCyanCrys', {
      color: 0x5eeeff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.12,
      metalness: 0.35,
    });
    const arcaneCrys = this.stdMat('arcaneOrb', {
      color: 0xc07dff,
      emissive: 0x8b2cf5,
      emissiveIntensity: 1.4,
      roughness: 0.1,
      metalness: 0.35,
    });
    const fireMat = this.stdMat('brazierFire', {
      color: 0xff9b26,
      emissive: 0xff5a00,
      emissiveIntensity: 1.5,
      roughness: 0.4,
    });

    if (type === 'citadel') {
      // Newar heritage castle: hand-weathered brick, timber, stone foundations and curved slate roofs.
      const ivoryMat = this.stdMat('citIvory', {
        color: 0xffffff,
        map: this.getHistoricBrickTexture(),
        roughness: 0.92,
        metalness: 0.04,
      });
      const stepGrey = this.stdMat('citStepGrey', { color: 0xbac0ca, roughness: 0.84, metalness: 0.05 });
      const plinthDark = this.stdMat('citPlinthDark', { color: 0x8e95a0, roughness: 0.88, metalness: 0.06 });
      const apronMat = this.stdMat('citApron', {
        color: 0xffffff,
        map: this.getSandstoneApronTexture(),
        roughness: 0.85,
        metalness: 0.02,
      });
      const apronRimMat = this.stdMat('citApronRim', { color: 0xd4b97c, roughness: 0.72, metalness: 0.14 });
      const roofTone = isEnemy ? 0x85503c : 0x3c565f;
      const royalRoof = this.stdMat(`citRoof_${roofTone}`, {
        color: 0xffffff, map:this.getHistoricRoofTexture(isEnemy),
        roughness: 0.86,
        metalness: 0.04, side:THREE.DoubleSide,
      });
      const royalRoofDark = this.stdMat(`citRoofDark_${roofTone}`, {
        color: isEnemy ? 0x5e3628 : 0x34454a, map:this.getHistoricRoofTexture(isEnemy),
        roughness: 0.88,
        metalness: 0.04, side:THREE.DoubleSide,
      });
      const goldTrim = this.stdMat('citGold', { color: 0xb99450, metalness: 0.7, roughness: 0.39 });
      const warmTerra = this.stdMat('citTerra', { color: isEnemy ? 0x73322a : 0xc05c3e, roughness: 0.82 });
      const doorWood = this.stdMat('citDoorWood', { color: 0x9b5531, roughness: 0.78 });
      const doorSlit = this.stdMat('citDoorSlit', { color: 0x623018, roughness: 0.9 });
      const winDark = this.stdMat('citWinDark', { color: 0x283241, roughness: 0.35, metalness: 0.2 });
      const flagMat = this.stdMat(`citFlag_${roofTone}`, {
        color: isEnemy ? 0xd93838 : 0x2569c9,
        roughness: 0.62,
        side: THREE.DoubleSide,
      });
      const iceCrystalMat = this.stdMat(isEnemy ? 'citCrysEnemy' : 'citCrysIce', {
        color: isEnemy ? 0xff925e : 0xd4f4ff,
        emissive: isEnemy ? 0xe03d14 : 0x4cc9f0,
        emissiveIntensity: isEnemy ? 1.15 : 0.78,
        roughness: 0.14,
        metalness: 0.32,
      });
      const stainedGlassMat = this.stdMat(isEnemy ? 'citGlassEnemy' : 'citGlassRoyal', {
        color: 0xffffff,
        map: this.getStainedGlassTexture(isEnemy),
        emissive: isEnemy ? 0xc23c1a : 0x2f7dd1,
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.18,
      });

      const waveFlags: WaveFlagEntry[] = [];

      // 1. Rounded cobblestone sandstone apron & beveled golden-tan perimeter rim
      const apronRim = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.84, 0.1, 28), apronRimMat);
      apronRim.scale.set(1.06, 1, 1.0);
      apronRim.position.y = 0.05;
      const apronTop = new THREE.Mesh(new THREE.CylinderGeometry(1.64, 1.66, 0.04, 28), apronMat);
      apronTop.scale.set(1.06, 1, 1.0);
      apronTop.position.y = 0.11;
      g.add(apronRim, apronTop);

      // 2. Stepped cool-grey stone foundation plinth & front entrance steps
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.14, 2.38), plinthDark);
      step1.position.set(0, 0.18, 0.04);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.12, 2.2), stepGrey);
      step2.position.set(0, 0.29, 0.0);
      const stairFront = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.11, 0.32), stepGrey);
      stairFront.position.set(0, 0.175, 1.26);
      const stairFront2 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.46), plinthDark);
      stairFront2.position.set(0, 0.145, 1.32);
      g.add(step1, step2, stairFront, stairFront2);

      // 3. Ivory curtain walls enclosing the courtyard & upper terracotta gallery peek
      const wallF = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.92, 0.24), ivoryMat);
      wallF.position.set(0, 0.78, 0.96);
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(2.06, 1.15, 0.24), ivoryMat);
      wallB.position.set(0, 0.9, -0.96);
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 2.02), ivoryMat);
      wallL.position.set(-0.98, 0.85, 0);
      const wallR = wallL.clone();
      wallR.position.x = 0.98;
      g.add(wallF, wallB, wallL, wallR);

      // Warm terracotta inner wall visible behind front battlements
      const galleryWall = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.68, 1.48), warmTerra);
      galleryWall.position.set(0, 1.22, -0.05);
      g.add(galleryWall);

      // White stone crenellations along front & side curtain walls
      for (let i = -3; i <= 3; i++) {
        if (Math.abs(i) < 2) continue;
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.18, 0.28), ivoryMat);
        merlon.position.set(i * 0.26, 1.33, 0.97);
        g.add(merlon);
      }
      for (const sx of [-0.98, 0.98]) {
        for (const sz of [-0.34, 0.0, 0.34]) {
          const sm = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.18, 0.21), ivoryMat);
          sm.position.set(sx, 1.46, sz);
          g.add(sm);
        }
      }

      // Lower sloped cerulean-blue gallery roof wrapping in front of the central keep
      const lowerGalleryRoof = new THREE.Mesh(heritageRoofGeometry(2.48,2.18,.66,.65,.12), royalRoof);
      lowerGalleryRoof.position.set(0, 1.49, 0.04);
      g.add(lowerGalleryRoof);

      // 4. Ornate Front Gatehouse (Arched wooden double door, crown crest, buttresses & twin banners)
      const gateOuter = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.88, 0.32), ivoryMat);
      gateOuter.position.set(0, 0.78, 1.04);
      const gateGoldTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.36), goldTrim);
      gateGoldTop.position.set(0, 1.24, 1.05);
      // Crenellated gold-trimmed crown crest above gatehouse
      for (const mx of [-0.38, 0.38]) {
        const gm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.28), ivoryMat);
        gm.position.set(mx, 1.4, 1.05);
        g.add(gm);
      }
      const crestMid = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.32, 4), goldTrim);
      crestMid.position.set(0, 1.44, 1.1);
      crestMid.rotation.y = Math.PI / 4;
      crestMid.scale.set(1.05, 1, 0.52);
      const crestPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.08), stepGrey);
      crestPlaque.position.set(0, 1.06, 1.22);
      g.add(gateOuter, gateGoldTop, crestMid, crestPlaque);

      // Arched grey stone door surround & recessed vertical-plank double wooden doors
      const archFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12, 1, false, 0, Math.PI), plinthDark);
      archFrame.rotation.z = Math.PI / 2;
      archFrame.rotation.y = Math.PI / 2;
      archFrame.position.set(0, 0.76, 1.18);
      const doorBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.1), doorWood);
      doorBase.position.set(0, 0.54, 1.18);
      const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.1, 12, 1, false, 0, Math.PI), doorWood);
      doorArch.rotation.z = Math.PI / 2;
      doorArch.rotation.y = Math.PI / 2;
      doorArch.position.set(0, 0.76, 1.18);
      const doorSplit = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.64, 0.12), doorSlit);
      doorSplit.position.set(0, 0.62, 1.19);
      const doorBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.035, 0.12), doorSlit);
      doorBar.position.set(0, 0.52, 1.19);
      g.add(archFrame, doorBase, doorArch, doorSplit, doorBar);

      // Twin flanking stepped stone & gold gatehouse buttresses
      for (const sx of [-0.46, 0.46]) {
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.26), plinthDark);
        b1.position.set(sx, 0.52, 1.19);
        const bCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 4), stepGrey);
        bCap.position.set(sx, 0.85, 1.19);
        bCap.rotation.y = Math.PI / 4;
        const bTrim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.2), goldTrim);
        bTrim.position.set(sx * 1.32, 0.48, 1.14);
        g.add(b1, bCap, bTrim);
      }

      // Twin hanging vertical banners flanking the gatehouse archway
      for (let i = 0; i < 2; i++) {
        const sx = i === 0 ? -0.44 : 0.44;
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.05), goldTrim);
        rod.position.set(sx, 1.12, 1.24);
        const ban = this.createVerticalBanner(0.13, 0.27, flagMat, i * 1.7 + 0.4);
        ban.mesh.position.set(sx, 1.11, 1.25);
        waveFlags.push(ban.entry);
        g.add(rod, ban.mesh);
      }

      // 5. Tall Ivory Central Keep with signature 3-Window Stained-Glass Facade & Hipped Blue Roof
      const keepBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.18, 1.06), ivoryMat);
      keepBody.position.set(0, 2.18, -0.14);
      g.add(keepBody);
      // Carved wood columns, horizontal cornices and diagonal timber struts under the eaves.
      for(const x of [-.54,.54])for(const z of [-.65,.38]){
        const post=new THREE.Mesh(new THREE.BoxGeometry(.09,1.18,.09),carvedWood);post.position.set(x,2.18,z);g.add(post);
      }
      for(const y of [1.65,2.71]){
        const band=new THREE.Mesh(new THREE.BoxGeometry(1.23,.07,1.11),carvedWood);band.position.set(0,y,-.14);g.add(band);
      }
      for(const x of [-.38,0,.38])for(const side of [-1,1]){
        const rafter=new THREE.Mesh(new THREE.BoxGeometry(.055,.28,.065),carvedWood);rafter.position.set(x,2.67,-.14+side*.58);rafter.rotation.x=side*.64;g.add(rafter);
      }

      // Center ornate gold-framed stained-glass window + 2 flanking lancet windows on front & back
      for (const faceZ of [0.4, -0.68]) {
        const zSign = faceZ > 0 ? 1 : -1;
        const midFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.06), goldTrim);
        midFrame.position.set(0, 2.24, faceZ);
        const midGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.42), stainedGlassMat);
        midGlass.position.set(0, 2.24, faceZ + zSign * 0.034);
        if (zSign < 0) midGlass.rotation.y = Math.PI;
        const midArch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10, 1, false, 0, Math.PI), goldTrim);
        midArch.rotation.z = Math.PI / 2;
        midArch.rotation.y = Math.PI / 2;
        midArch.position.set(0, 2.47, faceZ);
        g.add(midFrame, midGlass, midArch);

        for (const wx of [-0.34, 0.34]) {
          const sf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.05), plinthDark);
          sf.position.set(wx, 2.22, faceZ);
          const sg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.06), winDark);
          sg.position.set(wx, 2.21, faceZ + zSign * 0.008);
          g.add(sf, sg);
        }
      }

      // Main wide hipped royal-blue keep roof
      const keepRoof = new THREE.Mesh(heritageRoofGeometry(1.95,1.70,.86,.42,.14), royalRoof);
      keepRoof.position.set(0, 2.73, -0.14);
      const keepEave = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.24), royalRoofDark);
      keepEave.position.set(0, 2.76, -0.14);
      g.add(keepEave, keepRoof);

      // Golden octagonal lantern cupola atop the main roof
      const cupolaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.32, 6), goldTrim);
      cupolaBase.position.set(0, 3.64, -0.14);
      const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 6), goldTrim);
      cupolaCap.position.set(0, 3.92, -0.14);
      const cupolaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.28, 6), goldTrim);
      cupolaStem.position.set(0, 4.14, -0.14);
      g.add(cupolaBase, cupolaCap, cupolaStem);

      // Gleaming rotating pale-ice snowflake crystal finial!
      const snowflake = this.createSnowflakeCrystal(iceCrystalMat);
      snowflake.position.set(0, 4.46, -0.14);
      g.add(snowflake);
      g.userData.floater = snowflake;
      g.userData.floaterBaseY = 4.46;

      // 6. Four Cylindrical Corner Towers (Front 2 stout, Back 2 taller & slimmer) with Waving Pennant Flags
      const towerSpecs: Array<{ x: number; z: number; r: number; h: number; roofH: number; flagDir: number }> = [
        { x: -1.08, z: 0.96,  r: 0.42, h: 1.56, roofH: 0.96, flagDir: -1 },
        { x:  1.08, z: 0.96,  r: 0.42, h: 1.56, roofH: 0.96, flagDir:  1 },
        { x: -1.02, z: -0.96, r: 0.36, h: 2.18, roofH: 0.92, flagDir: -1 },
        { x:  1.02, z: -0.96, r: 0.36, h: 2.18, roofH: 0.92, flagDir:  1 },
      ];
      const legacyFlags: THREE.Mesh[] = [];
      towerSpecs.forEach((ts, idx) => {
        const tg = new THREE.Group();
        tg.position.set(ts.x, 0, ts.z);

        const baseBand = new THREE.Mesh(new THREE.CylinderGeometry(ts.r * 1.08, ts.r * 1.14, 0.28, 14), stepGrey);
        baseBand.position.y = 0.26;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(ts.r * 0.96, ts.r * 1.02, ts.h, 16), ivoryMat);
        shaft.position.y = 0.32 + ts.h * 0.5;
        const goldCollar = new THREE.Mesh(new THREE.CylinderGeometry(ts.r * 1.12, ts.r * 1.03, 0.14, 16), goldTrim);
        goldCollar.position.y = 0.32 + ts.h + 0.03;
        const tRoof = new THREE.Mesh(heritageRoofGeometry(ts.r*2.55,ts.r*2.55,ts.roofH,ts.r*.44,ts.r*.20), royalRoof);
        tRoof.position.y = 0.32 + ts.h + 0.08;
        const peakY = 0.32 + ts.h + 0.08 + ts.roofH;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), goldTrim);
        orb.position.y = peakY + 0.04;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.72, 6), goldTrim);
        pole.position.y = peakY + 0.38;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), goldTrim);
        tip.position.y = peakY + 0.78;

        // Small arched dark lancet windows facing outward
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.06), stepGrey);
        winFrame.position.set(0, 0.32 + ts.h * 0.68, ts.z > 0 ? ts.r * 0.95 : -ts.r * 0.95);
        const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.2, 0.075), winDark);
        winPane.position.copy(winFrame.position);

        // Subdivided animated waving pennant flag pinned to the golden spire pole
        const flag = this.createWavingPennantFlag(0.56, 0.22, flagMat, idx * 1.35);
        flag.mesh.position.set(0, peakY + 0.56, 0);
        flag.mesh.rotation.y = ts.flagDir > 0 ? 0.15 : -0.15;
        waveFlags.push(flag.entry);
        legacyFlags.push(flag.mesh);

        tg.add(baseBand, shaft, goldCollar, tRoof, orb, pole, tip, winFrame, winPane, flag.mesh);
        g.add(tg);
      });

      g.userData.waveFlags = waveFlags;
      g.userData.flags = legacyFlags;
    } else if (type === 'crystal_tower') {
      // One-Star Crystal Tower (Nepalese Pagoda + Starlight Crystal)
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.86), darkStone);
      base.position.y = 0.12;
      const mid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.62), brick);
      mid.position.y = 0.7;
      const eave = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.34, 4), roof);
      eave.position.y = 1.24;
      eave.rotation.y = Math.PI / 4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 12), gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.48;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), cyanCrys);
      star.scale.set(0.85, 1.35, 0.85);
      star.position.y = 1.92;
      g.add(base, mid, eave, ring, star);
      g.userData.floater = star;
      g.userData.floaterBaseY = 1.92;
    } else if (type === 'arcane_tower') {
      // Arcane Crystal Fortress Tower
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.26, 8), darkStone);
      plinth.position.y = 0.13;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.5, 8), this.stdMat('wizStone', { color: 0x56487a, roughness: 0.68 }));
      shaft.position.y = 1.0;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 6, 14), gold);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.72;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), arcaneCrys);
      orb.position.y = 2.15;
      orb.scale.set(0.85, 1.4, 0.85);
      const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 6, 16), arcaneCrys);
      orbitRing.position.y = 2.15;
      orbitRing.rotation.x = 0.6;
      g.add(plinth, shaft, collar, orb, orbitRing);
      g.userData.floater = orb;
      g.userData.floaterBaseY = 2.15;
      g.userData.spinner = orbitRing;
    } else if (type === 'blue_shrine') {
      // Mystical Blue Crystal Shrine
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.54, 0.2, 8), stone);
      dais.position.y = 0.1;
      const pool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16),
        this.stdMat('shrineWater', { color: 0x22d3ee, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.15 }),
      );
      pool.position.y = 0.21;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.95, 6), carvedWood);
        p.position.set(Math.cos(a) * 0.34, 0.65, Math.sin(a) * 0.34);
        g.add(p);
      }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.38, 4), gold);
      cap.position.y = 1.28;
      cap.rotation.y = Math.PI / 4;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), cyanCrys);
      gem.scale.set(0.75, 1.5, 0.75);
      gem.position.y = 0.78;
      g.add(dais, pool, cap, gem);
      g.userData.floater = gem;
      g.userData.floaterBaseY = 0.78;
    } else if (type === 'house') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.72), this.stdMat('plaster', { color: 0xefe3ca, roughness: 0.86 }));
      base.position.y = 0.26;
      const r = new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.5, 4), terra);
      r.position.y = 0.76;
      r.rotation.y = Math.PI / 4;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.06), carvedWood);
      door.position.set(0, 0.14, 0.37);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.06), winGlow);
      win.position.set(0.21, 0.3, 0.37);
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.14), darkStone);
      chim.position.set(-0.2, 0.82, -0.15);
      g.add(base, r, door, win, chim);
    } else if (type === 'lumber') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.48, 0.62), timber);
      cab.position.set(0, 0.24, -0.06);
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.76), this.stdMat('lumbRoof', { color: 0x5c422a, roughness: 0.85 }));
      r.position.set(0, 0.52, -0.06);
      r.rotation.x = 0.14;
      g.add(cab, r);
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.48, 6),
          this.stdMat('trunk', { color: 0x6b4728, roughness: 0.94 }),
        );
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.09 + (i === 2 ? 0.11 : 0), 0.32 + (i % 2) * 0.11);
        g.add(log);
      }
      const blade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.04, 10),
        this.stdMat('steel', { color: 0xd1d5db, metalness: 0.88, roughness: 0.22 }),
      );
      blade.position.set(0.42, 0.32, 0);
      blade.rotation.z = Math.PI / 2;
      blade.userData.spinX = true;
      g.add(blade);
      g.userData.spinner = blade;
    } else if (type === 'mine') {
      const hill = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), darkStone);
      hill.position.set(0, 0.28, -0.08);
      hill.scale.set(1.1, 0.85, 0.9);
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.24), timber);
      arch.position.set(0, 0.22, 0.24);
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.14), this.stdMat('mineDark', { color: 0x0f1218, roughness: 1 }));
      hole.position.set(0, 0.18, 0.32);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), winGlow);
      lamp.position.set(0.2, 0.4, 0.38);
      g.add(hill, arch, hole, lamp);
    } else if (type === 'farm') {
      const soil = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.92), this.stdMat('soil', { color: 0x6b4e2e, roughness: 0.95 }));
      soil.position.y = 0.025;
      g.add(soil);
      const wheat = this.stdMat('wheat', { color: 0xe6be46, roughness: 0.9 });
      for (let x = -0.28; x <= 0.04; x += 0.16) {
        for (let z = -0.32; z <= 0.32; z += 0.2) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.11), wheat);
          st.position.set(x, 0.14, z);
          g.add(st);
        }
      }
      const mill = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.95, 7), this.stdMat('plaster', { color: 0xefe3ca, roughness: 0.86 }));
      mill.position.set(0.26, 0.48, -0.18);
      const mRoof = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.26, 7), terra);
      mRoof.position.set(0.26, 1.06, -0.18);
      const rotor = new THREE.Group();
      rotor.position.set(0.26, 0.82, -0.02);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.03), timber);
        b.rotation.z = (i * Math.PI) / 2;
        b.position.set(Math.sin((i * Math.PI) / 2) * 0.22, Math.cos((i * Math.PI) / 2) * 0.22, 0);
        rotor.add(b);
      }
      g.add(mill, mRoof, rotor);
      g.userData.spinner = rotor;
    } else if (type === 'barracks') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.62, 0.8), brick);
      hall.position.y = 0.31;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.88), darkStone);
      top.position.y = 0.68;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.08), carvedWood);
      door.position.set(0, 0.2, 0.41);
      const ban = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.38, 0.04), this.stdMat('barFlag', { color: 0xc23b3b, roughness: 0.5 }));
      ban.position.set(-0.28, 0.44, 0.42);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 5), darkStone);
      pole.position.set(0.32, 1.08, 0.26);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.03), this.stdMat('barFlag2', { color: 0xffd166, roughness: 0.5 }));
      flag.position.set(0.5, 1.32, 0.26);
      g.add(hall, top, door, ban, pole, flag);
      g.userData.flags = [flag];
    } else if (type === 'watchtower') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.25, 8), stone);
      base.position.y = 0.625;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.76), timber);
      plat.position.y = 1.26;
      const rW = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.48, 4), roof);
      rW.position.y = 1.78;
      rW.rotation.y = Math.PI / 4;
      for (const sx of [-0.3, 0.3]) {
        for (const sz of [-0.3, 0.3]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.07), timber);
          post.position.set(sx, 1.46, sz);
          g.add(post);
        }
      }
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), winGlow);
      lan.position.set(0, 1.48, 0);
      g.add(base, plat, rW, lan);
    } else if (type === 'wall') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.74, 0.44), stone);
      body.position.y = 0.37;
      g.add(body);
      for (let i = -1; i <= 1; i += 2) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.46), stone);
        m.position.set(i * 0.28, 0.85, 0);
        g.add(m);
      }
    }

    return this.enableShadow(g, true, true);
  }

  /** Composite articulated 3D troop models for Magar Infantry, Limbu Archers & Thakuri Cavalry */
  createTroopMesh(type: TroopType): THREE.Group {
    if (type === 'magar') {
      return buildMagarInfantryRig({
        texCache: this.texCache,
        matCache: this.matCache,
        includeSelectionRing: true,
      }).root;
    }
    if (type === 'limbu') {
      return buildLimbuArcherRig({
        texCache: this.texCache,
        matCache: this.matCache,
        includeSelectionRing: true,
      }).root;
    }
    return buildThakuriCavalryRig({
      texCache: this.texCache,
      matCache: this.matCache,
      includeSelectionRing: true,
    }).root;
  }

  createMonsterMesh(typeId: MonsterType): THREE.Group {
    const info = MONSTER_TYPES[typeId];
    const g = new THREE.Group();
    const bodyGroup = new THREE.Group();
    g.add(bodyGroup);
    g.userData.bodyGroup = bodyGroup;

    const eyeMat = this.stdMat('mEyeRed', { color: 0xff3b3b, emissive: 0xaa0000, emissiveIntensity: 1.0 });
    const darkEye = this.stdMat('mEyeBlk', { color: 0x111111, roughness: 0.2 });

    if (typeId === 'slime') {
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 10, 8),
        this.stdMat('slimeMat', { color: info.color, roughness: 0.18, transparent: true, opacity: 0.9 }),
      );
      body.scale.set(1.1, 0.8, 1.1);
      body.position.y = 0.26;
      const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), darkEye);
      e1.position.set(-0.14, 0.32, 0.32);
      const e2 = e1.clone();
      e2.position.x = 0.14;
      bodyGroup.add(body, e1, e2);
    } else if (typeId === 'goblin' || typeId === 'orc') {
      const skin = this.stdMat(`mSkin_${typeId}`, { color: info.color, roughness: 0.8 });
      const armor = this.stdMat('mArmor', { color: 0x4f3b28, roughness: 0.86 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.28), armor);
      torso.position.y = 0.42;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.3), skin);
      head.position.y = 0.82;
      const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), eyeMat);
      e1.position.set(-0.08, 0.84, 0.16);
      const e2 = e1.clone();
      e2.position.x = 0.08;
      if (typeId === 'goblin') {
        const l = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), skin);
        l.rotation.z = Math.PI / 2;
        l.position.set(-0.26, 0.84, 0);
        const r = l.clone();
        r.rotation.z = -Math.PI / 2;
        r.position.x = 0.26;
        bodyGroup.add(l, r);
      } else {
        const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), this.stdMat('ivory', { color: 0xf4eee0, roughness: 0.4 }));
        t.position.set(-0.08, 0.72, 0.18);
        const t2 = t.clone();
        t2.position.x = 0.08;
        bodyGroup.add(t, t2);
      }
      const wPivot = new THREE.Group();
      wPivot.position.set(0.28, 0.5, 0.1);
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.12), this.stdMat('bWood', { color: 0x6b4728, roughness: 0.9 }));
      w.position.set(0.02, 0.12, 0.12);
      w.rotation.x = 0.6;
      wPivot.add(w);
      bodyGroup.add(torso, head, e1, e2, wPivot);
      g.userData.weaponPivot = wPivot;
    } else if (typeId === 'skeleton') {
      const bone = this.stdMat('ivory', { color: 0xf0eadb, roughness: 0.6 });
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.2), bone);
      rib.position.y = 0.46;
      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.28), bone);
      skull.position.y = 0.84;
      const e1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.07, 0.05),
        this.stdMat('skelEye', { color: 0x63f2ff, emissive: 0x00b4d8, emissiveIntensity: 1.2 }),
      );
      e1.position.set(-0.07, 0.86, 0.15);
      const e2 = e1.clone();
      e2.position.x = 0.07;
      const wPivot = new THREE.Group();
      wPivot.position.set(0.26, 0.5, 0.12);
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.08), this.stdMat('steel', { color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 }));
      sw.position.set(0.02, 0.16, 0.12);
      sw.rotation.x = 0.5;
      wPivot.add(sw);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 6), this.stdMat('mArmor', { color: 0x4f3b28, roughness: 0.86 }));
      sh.rotation.x = Math.PI / 2;
      sh.position.set(-0.24, 0.5, 0.16);
      bodyGroup.add(rib, skull, e1, e2, wPivot, sh);
      g.userData.weaponPivot = wPivot;
    } else if (typeId === 'yeti') {
      const fur = this.stdMat('yetiFur', { color: 0xe6f3fc, roughness: 0.95 });
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), fur);
      body.scale.set(1.0, 1.18, 0.9);
      body.position.y = 0.56;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), fur);
      head.position.set(0, 1.05, 0.06);
      const e1 = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 5, 5),
        this.stdMat('yetiEye', { color: 0x00d9ff, emissive: 0x0096c7, emissiveIntensity: 1.2 }),
      );
      e1.position.set(-0.09, 1.08, 0.28);
      const e2 = e1.clone();
      e2.position.x = 0.09;
      const armL = new THREE.Group();
      armL.position.set(-0.52, 0.82, 0.08);
      const aL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), fur);
      aL.position.y = -0.26;
      armL.add(aL);
      const armR = new THREE.Group();
      armR.position.set(0.52, 0.82, 0.08);
      const aR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), fur);
      aR.position.y = -0.26;
      armR.add(aR);
      bodyGroup.add(body, head, e1, e2, armL, armR);
      g.userData.armL = armL;
      g.userData.armR = armR;
    } else if (typeId === 'golem') {
      const rm = this.stdMat('golemRock', { color: 0x6c7480, roughness: 0.92, flatShading: true });
      const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), rm);
      torso.position.y = 0.72;
      torso.scale.set(1.2, 1.0, 0.95);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        this.stdMat('golemCore', { color: 0xffaa00, emissive: 0xff6a00, emissiveIntensity: 1.5 }),
      );
      core.position.set(0, 0.74, 0.36);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.3), rm);
      head.position.set(0, 1.24, 0.04);
      const armL = new THREE.Group();
      armL.position.set(-0.62, 0.92, 0.06);
      const aL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.32), rm);
      aL.position.y = -0.32;
      armL.add(aL);
      const armR = new THREE.Group();
      armR.position.set(0.62, 0.92, 0.06);
      const aR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.32), rm);
      aR.position.y = -0.32;
      armR.add(aR);
      bodyGroup.add(torso, core, head, armL, armR);
      g.userData.armL = armL;
      g.userData.armR = armR;
    } else {
      // Anatomical fire dragon. Ellipsoid body, sweeping tail, plated spine and articulated membrane wings.
      const scales=this.stdMat('dragScale', {color:0x733326,roughness:.74,metalness:.06});
      const belly=this.stdMat('dragBelly',{color:0xb88d54,roughness:.83});
      const horn=this.stdMat('dragHorn',{color:0xc9b28b,roughness:.8});
      const membrane=this.stdMat('dragMembrane',{color:0xffffff,vertexColors:true,side:THREE.DoubleSide,roughness:.93});
      const eye=this.stdMat('dragEye',{color:0xffba38,emissive:0xe58a19,emissiveIntensity:.7,roughness:.3});
      const ellipsoid=(mat:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{
        const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,12,9),mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);bodyGroup.add(mesh);return mesh;
      };
      const bone=(parent:THREE.Group,a:THREE.Vector3,b:THREE.Vector3,r1:number,r2:number,mat:THREE.Material)=>{
        const d=b.clone().sub(a);const m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),7),mat);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(m);
      };
      ellipsoid(scales,0,1.45,0,.37,.30,.67);ellipsoid(belly,0,1.29,.05,.29,.17,.55);
      bone(bodyGroup,new THREE.Vector3(0,1.5,.41),new THREE.Vector3(0,1.90,.72),.23,.15,scales);
      ellipsoid(scales,0,1.91,.83,.24,.205,.31);ellipsoid(scales,0,1.84,1.04,.17,.125,.25);ellipsoid(belly,0,1.75,.96,.155,.08,.23);
      for(const side of [-1,1]){
        ellipsoid(eye,side*.195,1.95,.98,.046,.052,.044);
        bone(bodyGroup,new THREE.Vector3(side*.17,2.0,.70),new THREE.Vector3(side*.26,2.24,.47),.07,.005,horn);
        bone(bodyGroup,new THREE.Vector3(side*.24,1.38,.32),new THREE.Vector3(side*.39,1.10,.17),.105,.06,scales);
        bone(bodyGroup,new THREE.Vector3(side*.39,1.10,.17),new THREE.Vector3(side*.30,.99,.35),.06,.03,scales);
        bone(bodyGroup,new THREE.Vector3(side*.26,1.35,-.42),new THREE.Vector3(side*.43,1.06,-.51),.12,.06,scales);
        bone(bodyGroup,new THREE.Vector3(side*.43,1.06,-.51),new THREE.Vector3(side*.32,.96,-.26),.06,.025,scales);
        for(let digit=-1;digit<=1;digit++) bone(bodyGroup,new THREE.Vector3(side*.31+digit*.035,.99,-.24),new THREE.Vector3(side*.31+digit*.047,.93,-.15),.024,.003,horn);
        const wing=new THREE.Group();wing.position.set(side*.27,1.63,.16);
        const outline=[new THREE.Vector3(0,0,0),new THREE.Vector3(side*.55,.12,.38),new THREE.Vector3(side*1.47,.05,.34),new THREE.Vector3(side*1.25,-.04,-.17),new THREE.Vector3(side*.90,-.02,-.56),new THREE.Vector3(side*.73,-.04,-.36),new THREE.Vector3(side*.41,-.035,-.66),new THREE.Vector3(side*.18,0,-.48)];
        const c=new THREE.Vector3(side*.43,.055,-.03),verts:number[]=[],cols:number[]=[];
        const shades=[new THREE.Color(0x783d32),new THREE.Color(0xa56746),new THREE.Color(0x60332b)];
        for(let k=0;k<outline.length;k++){
          for(const [p,shade] of [[c,shades[1]],[outline[k],shades[0]],[outline[(k+1)%outline.length],shades[2]]] as Array<[THREE.Vector3,THREE.Color]>) {verts.push(p.x,p.y,p.z);cols.push(shade.r,shade.g,shade.b);}
        }
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.computeVertexNormals();wing.add(new THREE.Mesh(geo,membrane));
        bone(wing,outline[0],outline[1],.09,.055,scales);bone(wing,outline[1],outline[2],.055,.012,scales);
        for(const tip of [outline[3],outline[4],outline[6],outline[7]]) bone(wing,outline[1],tip,.030,.008,scales);
        bone(wing,outline[1],new THREE.Vector3(side*.55,.17,.53),.042,.005,horn);
        bodyGroup.add(wing); g.userData[side<0?'wingL':'wingR']=wing;
      }
      const tail=new THREE.Group();tail.position.set(0,1.46,-.48);let prev=new THREE.Vector3(0,0,0);
      for(let i=1;i<=6;i++){
        const next=new THREE.Vector3(Math.sin(i*.5)*.10,-i*.026,-i*.20);
        bone(tail,prev,next,.18*(7-i)/6,.18*(6-i)/6+.01,scales);prev=next;
      }
      bodyGroup.add(tail);g.userData.tail=tail;
      for(let i=0;i<8;i++){
        const spine=new THREE.Mesh(new THREE.ConeGeometry(.075,.17,5),horn);spine.position.set(0,1.73+Math.max(0,i-4)*.05,-.52+i*.16);spine.rotation.x=-.3;bodyGroup.add(spine);
      }
    }

    g.scale.setScalar(info.scale);
    return this.enableShadow(g, true, true);
  }

  /**
   * Builds iconic World Map strategic monuments:
   * - C Shrine: Blue-light sapphire crystal sanctum
   * - B Shrine: Purple-light amethyst pagoda sanctum
   * - A Shrine: Red-light crimson war fortress shrine
   * - Congress: Towering 7x7 Imperial Grand Congress Palace (biggest building!)
   */
  createWorldLandmarkMesh(tier: ShrineTier): THREE.Group {
    const g = new THREE.Group();
    const meta = SHRINE_TIER_META[tier];
    const marble = this.stdMat('lmMarble', { color: 0xebeef2, roughness: 0.72, metalness: 0.06 });
    const slate = this.stdMat('lmSlate', { color: 0x4b5563, roughness: 0.88, metalness: 0.08 });
    const gold = this.stdMat('lmGold', { color: 0xebb942, metalness: 0.86, roughness: 0.22 });
    const crimson = this.stdMat('lmCrimson', { color: 0x991b1b, roughness: 0.62, metalness: 0.1 });
    const royalBlue = this.stdMat('lmRoyalBlue', { color: 0x1e40af, roughness: 0.48, metalness: 0.22 });
    const carvedWood = this.stdMat('lmWood', { color: 0x5c341d, roughness: 0.82 });

    const crystalMat = this.stdMat(`lmCrys_${tier}`, {
      color: meta.colorNum,
      emissive: meta.beamColor,
      emissiveIntensity: tier === 'congress' ? 1.1 : 1.35,
      roughness: 0.12,
      metalness: 0.35,
    });
    const runeMat = new THREE.MeshBasicMaterial({
      color: meta.colorNum,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: meta.beamColor,
      transparent: true,
      opacity: tier === 'congress' ? 0.2 : tier === 'A' ? 0.24 : 0.19,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const waveFlags: WaveFlagEntry[] = [];

    if (tier === 'congress') {
      // ===== IMPERIAL CONGRESS — THE BIGGEST BUILDING IN THE GAME =====
      // Outer grand ground glow ring
      const outerRune = new THREE.Mesh(new THREE.RingGeometry(3.45, 3.85, 36), runeMat);
      outerRune.rotation.x = -Math.PI / 2;
      outerRune.position.y = 0.04;
      g.add(outerRune);

      // Stepped monumental plaza base (7x7 scale)
      const base1 = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.85, 0.36, 8), slate);
      base1.position.y = 0.18;
      const trim1 = new THREE.Mesh(new THREE.CylinderGeometry(3.58, 3.6, 0.08, 8), gold);
      trim1.position.y = 0.38;
      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.95, 0.45, 8), marble);
      base2.position.y = 0.62;
      const trim2 = new THREE.Mesh(new THREE.CylinderGeometry(2.74, 2.74, 0.1, 8), gold);
      trim2.position.y = 0.86;
      g.add(base1, trim1, base2, trim2);

      // 4 grand axial staircases facing N, E, S, W
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const stair = new THREE.Group();
        const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 1.0), marble);
        s1.position.set(0, 0.12, 3.25);
        const s2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 0.65), marble);
        s2.position.set(0, 0.24, 2.78);
        const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 1.3), crimson);
        carpet.position.set(0, 0.26, 2.95);
        stair.add(s1, s2, carpet);
        stair.rotation.y = a;
        g.add(stair);
      }

      // Main grand palace drum hall with crimson colonnades
      const hall = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.22, 2.15, 16), marble);
      hall.position.y = 1.94;
      const cornice = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.25, 0.32, 16), crimson);
      cornice.position.y = 3.12;
      const eave = new THREE.Mesh(new THREE.ConeGeometry(2.85, 0.62, 16), royalBlue);
      eave.position.y = 3.56;
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(2.16, 0.08, 8, 24), gold);
      goldBand.rotation.x = Math.PI / 2;
      goldBand.position.y = 3.04;
      g.add(hall, cornice, eave, goldBand);

      // 12 imperial pillars ringing the hall
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.15, 8), crimson);
        col.position.set(Math.cos(a) * 2.18, 1.94, Math.sin(a) * 2.18);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.3), gold);
        cap.position.set(Math.cos(a) * 2.18, 2.98, Math.sin(a) * 2.18);
        g.add(col, cap);
      }

      // Second upper senate rotunda
      const upperHall = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.54, 1.65, 12), marble);
      upperHall.position.y = 4.58;
      const upperTrim = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.075, 8, 20), gold);
      upperTrim.rotation.x = Math.PI / 2;
      upperTrim.position.y = 5.4;
      g.add(upperHall, upperTrim);

      // Towering golden & royal-blue imperial dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        royalBlue,
      );
      dome.position.y = 5.42;
      dome.scale.set(1, 1.15, 1);
      g.add(dome);

      // Golden meridian ribs over the dome
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(1.47, 0.045, 6, 20, Math.PI), gold);
        rib.position.y = 5.42;
        rib.scale.set(1, 1.15, 1);
        rib.rotation.y = (i * Math.PI) / 4;
        g.add(rib);
      }

      // Crown cupola & floating golden Imperial Star crystal
      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.6, 8), gold);
      cupola.position.y = 7.15;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 8), gold);
      spire.position.y = 7.85;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), crystalMat);
      orb.position.y = 8.95;
      orb.scale.set(0.85, 1.35, 0.85);
      const astroRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 8, 28), gold);
      astroRing.position.y = 8.95;
      astroRing.rotation.x = 0.72;
      g.add(cupola, spire, orb, astroRing);
      g.userData.floater = orb;
      g.userData.floaterBaseY = 8.95;
      g.userData.spinner = astroRing;

      // 4 corner pagoda guard towers flying blue, purple, red, and gold flags
      const cornerColors = [0x38bdf8, 0xa855f7, 0xef4444, 0xfacc15];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const tx = Math.cos(a) * 2.95;
        const tz = Math.sin(a) * 2.95;
        const tg = new THREE.Group();
        tg.position.set(tx, 0.36, tz);
        const ts = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.54, 2.35, 8), marble);
        ts.position.y = 1.18;
        const tr1 = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.55, 4), crimson);
        tr1.position.y = 2.58;
        tr1.rotation.y = Math.PI / 4;
        const tr2 = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.5, 4), gold);
        tr2.position.y = 3.05;
        tr2.rotation.y = Math.PI / 4;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.0, 6), gold);
        pole.position.y = 3.65;
        const fMat = this.stdMat(`congFlag_${i}`, {
          color: cornerColors[i],
          emissive: cornerColors[i],
          emissiveIntensity: 0.25,
          side: THREE.DoubleSide,
          roughness: 0.48,
        });
        const flag = this.createWavingPennantFlag(0.85, 0.4, fMat, i * 1.4);
        flag.mesh.position.set(0.02, 3.92, 0);
        waveFlags.push(flag.entry);
        tg.add(ts, tr1, tr2, pole, flag.mesh);
        g.add(tg);
      }

      // Monumental sky-piercing golden light beam
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.92, 16, 16, 1, true), beamMat);
      beam.position.y = 12.2;
      beam.renderOrder = 3;
      g.add(beam);
      g.userData.beam = beam;
    } else {
      // ===== C (Blue), B (Purple), A (Red) Shrines =====
      const rScale = tier === 'A' ? 1.45 : tier === 'B' ? 1.24 : 1.02;
      const beamH = tier === 'A' ? 12 : tier === 'B' ? 9.5 : 7.5;
      const cols = tier === 'A' ? 6 : tier === 'B' ? 6 : 4;

      const runeRing = new THREE.Mesh(new THREE.RingGeometry(1.18 * rScale, 1.42 * rScale, 28), runeMat);
      runeRing.rotation.x = -Math.PI / 2;
      runeRing.position.y = 0.04;
      g.add(runeRing);

      const dais = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05 * rScale, 1.25 * rScale, 0.34, 8),
        tier === 'A' ? slate : marble,
      );
      dais.position.y = 0.17;
      const daisTrim = new THREE.Mesh(new THREE.CylinderGeometry(1.08 * rScale, 1.08 * rScale, 0.08, 8), gold);
      daisTrim.position.y = 0.35;
      const pool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84 * rScale, 0.84 * rScale, 0.06, 20),
        crystalMat,
      );
      pool.position.y = 0.38;
      g.add(dais, daisTrim, pool);

      // Temple pillars
      for (let i = 0; i < cols; i++) {
        const a = (i / cols) * Math.PI * 2 + Math.PI / cols;
        const p = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.12, 1.45 * rScale, 8),
          tier === 'A' ? crimson : carvedWood,
        );
        p.position.set(Math.cos(a) * 0.78 * rScale, 0.38 + 0.72 * rScale, Math.sin(a) * 0.78 * rScale);
        g.add(p);
      }

      // Roof tiers
      const roofColor = tier === 'A' ? crimson : tier === 'B' ? this.stdMat('shrineRoofB', { color: 0x581c87, roughness: 0.48, metalness: 0.25 }) : royalBlue;
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(1.22 * rScale, 0.62 * rScale, 8), roofColor);
      roof1.position.y = 0.38 + 1.62 * rScale;
      g.add(roof1);

      if (tier === 'A' || tier === 'B') {
        const roof2 = new THREE.Mesh(new THREE.ConeGeometry(0.86 * rScale, 0.56 * rScale, 8), gold);
        roof2.position.y = 0.38 + 2.18 * rScale;
        g.add(roof2);
      }

      // Floating glowing shrine crystal core
      const coreY = tier === 'A' ? 2.15 : tier === 'B' ? 1.85 : 1.45;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36 * rScale, 0), crystalMat);
      core.scale.set(0.75, 1.65, 0.75);
      core.position.y = coreY;
      g.add(core);
      g.userData.floater = core;
      g.userData.floaterBaseY = coreY;

      // Orbiting golden/energy ring
      const orbRing = new THREE.Mesh(new THREE.TorusGeometry(0.68 * rScale, 0.045, 6, 20), gold);
      orbRing.position.y = coreY;
      orbRing.rotation.x = 0.85;
      g.add(orbRing);
      g.userData.spinner = orbRing;

      // Waving banners on A & B Shrines
      if (tier === 'A' || tier === 'B') {
        for (let i = 0; i < 2; i++) {
          const sx = i === 0 ? -1.05 * rScale : 1.05 * rScale;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.85, 6), gold);
          pole.position.set(sx, 1.25, 0.82 * rScale);
          const fMat = this.stdMat(`shrineFlag_${tier}`, {
            color: meta.colorNum,
            emissive: meta.beamColor,
            emissiveIntensity: 0.3,
            side: THREE.DoubleSide,
            roughness: 0.5,
          });
          const flag = this.createWavingPennantFlag(0.65, 0.32, fMat, i * 1.9);
          flag.mesh.position.set(sx + 0.02, 1.92, 0.82 * rScale);
          waveFlags.push(flag.entry);
          g.add(pole, flag.mesh);
        }
      }

      // Corner glowing braziers for C Shrines
      if (tier === 'C') {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const bx = Math.cos(a) * 1.08;
          const bz = Math.sin(a) * 1.08;
          const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.52, 6), slate);
          stand.position.set(bx, 0.26, bz);
          const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), crystalMat);
          flame.position.set(bx, 0.58, bz);
          g.add(stand, flame);
        }
      }

      // Skyward glowing colored light beam (Blue for C, Purple for B, Red for A)
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * rScale, 0.42 * rScale, beamH, 12, 1, true),
        beamMat,
      );
      beam.position.y = coreY + beamH * 0.46;
      beam.renderOrder = 3;
      g.add(beam);
      g.userData.beam = beam;
    }

    // Dynamic owner ring (turns emerald/gold when held by player!)
    const ownerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ownerRadius = tier === 'congress' ? 4.15 : tier === 'A' ? 2.25 : tier === 'B' ? 1.95 : 1.55;
    const ownerRing = new THREE.Mesh(new THREE.RingGeometry(ownerRadius - 0.16, ownerRadius, 32), ownerRingMat);
    ownerRing.rotation.x = -Math.PI / 2;
    ownerRing.position.y = 0.055;
    g.add(ownerRing);
    g.userData.ownerRingMat = ownerRingMat;
    g.userData.waveFlags = waveFlags;
    g.userData.runeMat = runeMat;
    g.userData.beamMat = beamMat;

    return this.enableShadow(g, true, true);
  }
}
