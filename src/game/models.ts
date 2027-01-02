import * as THREE from 'three';
import { BuildingType, MONSTER_TYPES, MonsterType, TROOP_TYPES, TroopType } from './types';
import { SHRINE_TIER_META, ShrineTier } from './worldSearch';
import { buildMagarInfantryRig } from './magarRig';
import { buildLimbuArcherRig } from './limbuRig';
import { buildThakuriCavalryRig } from './thakuriRig';
import { createSurfaceTextures, type SurfaceKind } from './surfaceTextures';
import { makeMonsterTemplate, cloneMonsterTemplate } from './monsterVisuals';
import { heritageRoofGeometry } from './heritageGeometry';
import { buildResourceAsset, buildSettlementAsset } from './worldAssets';
import { ensureBarrierDome } from './castleSkinVisual';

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
  private monsterTemplates = new Map<MonsterType, THREE.Group>();
  private resourceTemplates = new Map<string, THREE.Group>();
  private settlementTemplates = new Map<string, THREE.Group>();
  private surfaceDetail = true;
  private surfaceBumps = new Map<THREE.MeshStandardMaterial, THREE.Texture>();
  readonly glowing: GlowingEntry[] = [];

  stdMat(key: string, opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const existing = this.matCache.get(key);
    if (existing) return existing;
    // Reuse a tiny procedural albedo/height pair across all assets of each surface type.
    // Explicit art textures (for example the citadel masonry and roof tiles) take precedence.
    const surface: SurfaceKind | undefined = /dragScale/i.test(key) ? 'scales'
      : /monsterFur/i.test(key) ? 'fur'
      : /monsterSkin|monsterLeather|monsterBone/i.test(key) ? 'leather'
      : /trunk|rootFlare/i.test(key) ? 'bark'
      : /leaf|pine|bush|wheat|cactus|foliage/i.test(key) ? 'foliage'
      : /stone|rock|plinth|brick|terra|stucco/i.test(key) ? 'stone'
      : /wood|timber|fence/i.test(key) ? 'timber'
      : /steel|goldOre|bGold|citGold|lmGold|metal/i.test(key) ? 'metal'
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
        bumpScale: surface === 'metal' ? 0.016 : surface === 'foliage' ? 0.028 : surface === 'leather' || surface === 'fur' ? 0.025 : 0.055 };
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
    for (const template of [...this.resourceTemplates.values(),...this.settlementTemplates.values(),...this.monsterTemplates.values()]) template.traverse(obj => {
      if (obj instanceof THREE.Mesh) geometries.add(obj.geometry);
    });
    geometries.forEach(g => g.dispose());
    this.resourceTemplates.clear();
    this.settlementTemplates.clear();
    this.monsterTemplates.clear();
    this.matCache.forEach((m) => m.dispose());
    this.matCache.clear();
    this.surfaceBumps.clear();
    this.texCache.forEach((t) => t.dispose());
    this.texCache.clear();
  }

  createResourceMesh(kind:string):THREE.Group {
    let template=this.resourceTemplates.get(kind);
    if(!template){
      template=buildResourceAsset(kind,this.stdMat.bind(this));
      this.resourceTemplates.set(kind,template);
    }
    return template.clone(true);
  }

  /** Static architecture is shared; spinner, floating crystal and flag state belong to each instance. */
  private createSettlementModel(type:BuildingType,isEnemy:boolean):THREE.Group{
    const key=type+':'+isEnemy;
    let template=this.settlementTemplates.get(key);
    if(!template){
      const roof=this.stdMat('settlementRoof'+isEnemy,{color:0xdad3bd,map:this.getHistoricRoofTexture(isEnemy),roughness:.88,side:THREE.DoubleSide});
      const brick=this.stdMat('settlementHeritageBrick',{color:0xffffff,map:this.getHistoricBrickTexture(),roughness:.94});
      const plaster=this.stdMat('settlementStucco',{color:0xd5c7b0,roughness:.96});
      template=buildSettlementAsset(type,this.stdMat.bind(this),{roof,brick,plaster});
      const spinner=template.userData.spinner as THREE.Object3D|undefined;
      const floater=template.userData.floater as THREE.Object3D|undefined;
      if(spinner)spinner.name='settlementSpinner';
      if(floater)floater.name='settlementFloater';
      const flags=template.userData.flags as THREE.Object3D[]|undefined;
      flags?.forEach((f,i)=>f.name='settlementFlag'+i);
      // Clone only serializable metadata, never a circular live Object3D reference.
      template.userData={floaterBaseY:template.userData.floaterBaseY,flagCount:flags?.length??0};
      this.enableShadow(template,true,true);
      this.settlementTemplates.set(key,template);
    }
    const clone=template.clone(true);
    clone.userData.spinner=clone.getObjectByName('settlementSpinner');
    clone.userData.floater=clone.getObjectByName('settlementFloater');
    clone.userData.flags=Array.from({length:clone.userData.flagCount??0},(_,i)=>clone.getObjectByName('settlementFlag'+i)).filter(Boolean);
    return clone;
  }

  createBuildingMesh(type: BuildingType, isEnemy = false): THREE.Group {
    if(type!=='citadel')return this.createSettlementModel(type,isEnemy);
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
      const plinthDark = this.stdMat('citPlinthDark', { color: 0x646962, roughness: 0.88, metalness: 0.06 });
      const apronMat = this.stdMat('citApron', {
        color: 0xffffff,
        map: this.getSandstoneApronTexture(),
        roughness: 0.85,
        metalness: 0.02,
      });
      const apronRimMat = this.stdMat('citApronStoneRim', { color: 0x7c7865, roughness: 0.96, metalness: 0.03 });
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

      // 3. Ivory curtain walls enclosing the courtyard (front wall split cleanly around gate passage) & upper terracotta gallery peek
      const wallFL = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.92, 0.24), ivoryMat);
      wallFL.position.set(-0.675, 0.78, 0.96);
      const wallFR = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.92, 0.24), ivoryMat);
      wallFR.position.set(0.675, 0.78, 0.96);
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(2.06, 1.15, 0.24), ivoryMat);
      wallB.position.set(0, 0.9, -0.96);
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 2.02), ivoryMat);
      wallL.position.set(-0.98, 0.85, 0);
      const wallR = wallL.clone();
      wallR.position.x = 0.98;
      g.add(wallFL, wallFR, wallB, wallL, wallR);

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

      // 4. Ornate Front Gatehouse (True hollow arched passage, hinged double doors, crown crest, buttresses & twin banners)
      const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.32), ivoryMat);
      gateLintel.position.set(0, 1.10, 1.04);
      const gateLeftPier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.32), ivoryMat);
      gateLeftPier.position.set(-0.41, 0.68, 1.04);
      const gateRightPier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.32), ivoryMat);
      gateRightPier.position.set(0.41, 0.68, 1.04);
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
      g.add(gateLintel, gateLeftPier, gateRightPier, gateGoldTop, crestMid, crestPlaque);

      // Arched grey stone door surround, deep shaded interior passage & articulated hinged double wooden doors
      const archFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.14, 14, 1, false, 0, Math.PI), plinthDark);
      archFrame.rotation.z = Math.PI / 2;
      archFrame.rotation.y = Math.PI / 2;
      archFrame.position.set(0, 0.78, 1.18);
      const interiorMat = new THREE.MeshStandardMaterial({ color: 0x120d0c, roughness: 0.96, metalness: 0.02 });
      const gateInteriorBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.08), interiorMat);
      gateInteriorBack.position.set(0, 0.62, 0.72);
      const gateInteriorLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.52), interiorMat);
      gateInteriorLeft.position.set(-0.29, 0.62, 0.96);
      const gateInteriorRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.52), interiorMat);
      gateInteriorRight.position.set(0.29, 0.62, 0.96);
      const gateThresholdFloor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.05, 0.74), plinthDark);
      gateThresholdFloor.position.set(0, 0.24, 1.00);
      const gateLanternGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.045, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xf5b858 }),
      );
      gateLanternGlow.position.set(0, 0.93, 0.94);
      g.add(archFrame, gateInteriorBack, gateInteriorLeft, gateInteriorRight, gateThresholdFloor, gateLanternGlow);

      const ironMat = this.stdMat('citDoorIron', { color: 0x3b3532, roughness: 0.48, metalness: 0.65 });
      const buildDoorLeaf = (side: -1 | 1): THREE.Group => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.265, 0.54, 1.20);
        const dir = -side; // left (-1) extends +X; right (+1) extends -X
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.56, 0.055), doorWood);
        leaf.position.set(dir * 0.13, 0, 0);
        const topPanel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.05), doorWood);
        topPanel.position.set(dir * 0.12, 0.34, 0);
        const strapHi = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.032, 0.068), ironMat);
        strapHi.position.set(dir * 0.125, 0.12, 0);
        const strapLo = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.032, 0.068), ironMat);
        strapLo.position.set(dir * 0.125, -0.14, 0);
        const seamEdge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.62, 0.065), doorSlit);
        seamEdge.position.set(dir * 0.255, 0.04, 0);
        const ringHandle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), goldTrim);
        ringHandle.position.set(dir * 0.21, -0.01, 0.042);
        pivot.add(leaf, topPanel, strapHi, strapLo, seamEdge, ringHandle);
        return pivot;
      };
      const leftDoorPivot = buildDoorLeaf(-1);
      const rightDoorPivot = buildDoorLeaf(1);
      g.add(leftDoorPivot, rightDoorPivot);
      g.userData.gateDoors = { leftPivot: leftDoorPivot, rightPivot: rightDoorPivot, openness: 0 };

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
    if (typeId !== 'dragon') {
      let template = this.monsterTemplates.get(typeId);
      if (!template) {
        template = makeMonsterTemplate(typeId, this.stdMat.bind(this));
        this.monsterTemplates.set(typeId, template);
      }
      const clone = cloneMonsterTemplate(template);
      clone.scale.setScalar(info.scale);
      return clone;
    }
    const g = new THREE.Group();
    const bodyGroup = new THREE.Group();
    g.add(bodyGroup);
    g.userData.bodyGroup = bodyGroup;
    {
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
    const marble = this.stdMat('lmHeritageBrick', { color: 0xffffff, map:this.getHistoricBrickTexture(),roughness:.94 });
    const slate = this.stdMat('lmSlateStone', { color: 0x70776d, roughness: .96,metalness:.04 });
    const gold = this.stdMat('lmGold', { color: 0xb39a58, metalness: .62,roughness:.46 });
    const crimson = this.stdMat('lmCrimsonWood', { color: 0x75483b, roughness: .89 });
    const royalBlue = this.stdMat('lmHeritageRoof', { color: 0xbfc4bd,map:this.getHistoricRoofTexture(false),roughness:.88,side:THREE.DoubleSide });
    const carvedWood = this.stdMat('lmWood', { color: 0x5c341d, roughness: 0.82 });

    const crystalMat = this.stdMat(`lmCrys_${tier}`, {
      color: meta.colorNum,
      emissive: meta.beamColor,
      emissiveIntensity: tier === 'congress' ? .76 : .80,
      roughness: 0.12,
      metalness: 0.35,
    });
    const runeMat = new THREE.MeshBasicMaterial({
      color: meta.colorNum,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: meta.beamColor,
      transparent: true,
      opacity: tier === 'congress' ? .12 : tier === 'A' ? .14 : .10,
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
      const eave = new THREE.Mesh(heritageRoofGeometry(5.35,5.35,.70,.4,.20),royalBlue);
      eave.position.y=3.27;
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

      // Multi-tier Newar-inspired senate roof rather than a glossy fantasy dome.
      const upperRoof=new THREE.Mesh(heritageRoofGeometry(3.65,3.65,1.06,.30,.17),royalBlue);
      upperRoof.position.y=5.38;
      const topRoof=new THREE.Mesh(heritageRoofGeometry(2.10,2.10,.63,.16,.10),royalBlue);
      topRoof.position.y=6.35;
      const capTrim=new THREE.Mesh(new THREE.CylinderGeometry(.64,.71,.11,12),gold);capTrim.position.y=6.96;
      g.add(upperRoof,topRoof,capTrim);
      for(const x of [-1.55,1.55])for(const z of [-1.55,1.55]){
        const corner=new THREE.Mesh(new THREE.BoxGeometry(.21,.26,.21),gold);corner.position.set(x,5.45,z);g.add(corner);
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
        const tr1=new THREE.Mesh(heritageRoofGeometry(1.25,1.25,.43,.10,.08),royalBlue);
        tr1.position.y=2.37;
        const tr2=new THREE.Mesh(heritageRoofGeometry(.83,.83,.43,.08,.06),royalBlue);
        tr2.position.y=2.83;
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
        this.stdMat('lmWater'+tier,{color:meta.colorNum,roughness:.38,metalness:.17,emissive:meta.beamColor,emissiveIntensity:.09}),
      );
      pool.position.y = 0.38;
      g.add(dais,daisTrim,pool);
      for(let i=0;i<3;i++){
        const step=new THREE.Mesh(new THREE.BoxGeometry((.78+i*.16)*rScale,.105,.22*rScale),slate);
        step.position.set(0,.305-i*.10,(1.00+i*.15)*rScale);g.add(step);
      }
      // Temple pillars
      for (let i = 0; i < cols; i++) {
        const a = (i / cols) * Math.PI * 2 + Math.PI / cols;
        const p = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.12, 1.45 * rScale, 8),
          tier === 'A' ? crimson : carvedWood,
        );
        p.position.set(Math.cos(a) * 0.78 * rScale, 0.38 + 0.72 * rScale, Math.sin(a) * 0.78 * rScale);
        const pillarBase=new THREE.Mesh(new THREE.BoxGeometry(.28*rScale,.13,.28*rScale),slate);
        pillarBase.position.set(p.position.x,.45,p.position.z);
        const pillarCap=new THREE.Mesh(new THREE.BoxGeometry(.27*rScale,.15,.27*rScale),gold);
        pillarCap.position.set(p.position.x,.39+1.39*rScale,p.position.z);
        g.add(p,pillarBase,pillarCap);
      }

      // Roof tiers
      const roofColor=this.stdMat('lmRoofTile'+tier,{color:tier==='A'?0xe1b3a0:tier==='B'?0xc9b9d9:0xc0d2d7,map:this.getHistoricRoofTexture(tier==='A'),roughness:.89,side:THREE.DoubleSide});
      const roof1=new THREE.Mesh(heritageRoofGeometry(2.25*rScale,2.25*rScale,.65*rScale,.13,.1*rScale),roofColor);
      roof1.position.y=.38+1.43*rScale;g.add(roof1);
      if(tier==='A'||tier==='B'){
        const roof2=new THREE.Mesh(heritageRoofGeometry(1.45*rScale,1.45*rScale,.52*rScale,.08,.07*rScale),roofColor);
        roof2.position.y=.38+2.04*rScale;g.add(roof2);
      }
      const finial=new THREE.Mesh(new THREE.CylinderGeometry(.06,.15,.25,8),gold);
      finial.position.y=.38+(tier==='C'?2.11:2.64)*rScale;g.add(finial);
      for(const side of [-1,1]){
        const lintel=new THREE.Mesh(new THREE.BoxGeometry(1.54*rScale,.105,.115),carvedWood);
        lintel.position.set(0,.38+1.40*rScale,side*.78*rScale);g.add(lintel);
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

    // Symbolic 3D Honor Guard Ring representing the 100,000 T1–T4 garrison inside
    // Balanced 45% Infantry / 35% Archers / 20% Cavalry composition
    const guardGroup = new THREE.Group();
    guardGroup.name = 'landmark_guard_ring';
    const guardRoster: Array<'magar' | 'limbu' | 'thakuri'> =
      tier === 'congress'
        ? ['magar', 'limbu', 'thakuri', 'magar', 'limbu', 'magar', 'thakuri', 'limbu', 'magar']
        : ['magar', 'limbu', 'thakuri', 'magar', 'limbu', 'magar'];
    const guardRingR = tier === 'congress' ? 3.88 : tier === 'A' ? 2.02 : tier === 'B' ? 1.78 : 1.38;
    const guardAccentMat = new THREE.MeshStandardMaterial({
      color: meta.colorNum,
      emissive: meta.beamColor,
      emissiveIntensity: 0.28,
      roughness: 0.45,
      metalness: 0.35,
    });
    const guardDarkMat = this.stdMat('lmGuardSteel', { color: 0x3f4752, metalness: 0.55, roughness: 0.4 });
    const guardSkinMat = this.stdMat('lmGuardSkin', { color: 0xd6a67e, roughness: 0.78 });
    const guardHorseMat = this.stdMat('lmGuardHorse', { color: 0x6b442a, roughness: 0.85 });
    const guardScale = tier === 'congress' ? 1.05 : tier === 'A' ? 0.92 : tier === 'B' ? 0.86 : 0.8;
    const guardEntries: Array<{
      obj: THREE.Object3D;
      threshold: number;
      baseY: number;
      phase: number;
    }> = [];

    for (let i = 0; i < guardRoster.length; i++) {
      const kind = guardRoster[i];
      const ang = (i / guardRoster.length) * Math.PI * 2 + 0.35;
      const fig = new THREE.Group();

      if (kind === 'thakuri') {
        // Mounted Cavalry guard with tier-accented banner lance
        const horse = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.48), guardHorseMat);
        horse.position.y = 0.24;
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.14), guardHorseMat);
        neck.position.set(0, 0.38, 0.22);
        neck.rotation.x = -0.35;
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 6), guardAccentMat);
        torso.position.y = 0.48;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), guardSkinMat);
        head.position.y = 0.67;
        const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.82, 5), guardDarkMat);
        lance.position.set(0.14, 0.64, 0.08);
        const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.018), guardAccentMat);
        pennant.position.set(0.23, 0.94, 0.08);
        fig.add(horse, neck, torso, head, lance, pennant);
      } else if (kind === 'limbu') {
        // Archer guard with bow silhouette & quiver
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.36, 6), guardAccentMat);
        torso.position.y = 0.26;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), guardSkinMat);
        head.position.y = 0.5;
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 5, 10, Math.PI), guardDarkMat);
        bow.position.set(0.1, 0.34, 0.12);
        bow.rotation.z = -Math.PI / 2;
        fig.add(torso, head, bow);
      } else {
        // Infantry warrior with shield & khukuri blade
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.38, 6), guardAccentMat);
        torso.position.y = 0.27;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), guardSkinMat);
        head.position.y = 0.52;
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.04), guardDarkMat);
        shield.position.set(-0.12, 0.3, 0.1);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.05), gold);
        blade.position.set(0.13, 0.38, 0.08);
        blade.rotation.z = -0.35;
        fig.add(torso, head, shield, blade);
      }

      fig.scale.setScalar(guardScale);
      fig.position.set(Math.cos(ang) * guardRingR, 0.02, Math.sin(ang) * guardRingR);
      fig.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
      guardGroup.add(fig);
      guardEntries.push({
        obj: fig,
        threshold: i / guardRoster.length,
        baseY: 0.02,
        phase: i * 1.13,
      });
    }
    g.add(guardGroup);
    g.userData.guardEntries = guardEntries;
    g.userData.guardAccentMat = guardAccentMat;
    g.userData.guardBaseColor = meta.colorNum;
    g.userData.guardBaseBeam = meta.beamColor;

    // Protective barrier shield dome (golden for Congress 28d, tier-colored for Shrines 14d)
    const domeRadius = tier === 'congress' ? 5.2 : tier === 'A' ? 2.9 : tier === 'B' ? 2.55 : 2.15;
    const domeHeightScale = tier === 'congress' ? 1.85 : tier === 'A' ? 1.55 : tier === 'B' ? 1.45 : 1.35;
    ensureBarrierDome(g, domeRadius, meta.colorNum, domeHeightScale);

    return this.enableShadow(g, true, true);
  }
}
