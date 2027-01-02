import * as THREE from 'three';
import { animateWaveFlags, ModelLibrary, WaveFlagEntry } from './models';
import { createHighlandTerrain, createHighlandForest, highlandHeight } from './himalayanLandscape';
import { GroundingShadows } from './groundingShadows';
import { CastleSkinDef } from './castleSkins';
import {
  applyCastleSkinToGroup,
  ensureBarrierDome,
  updateBarrierDome,
  updateCastleAuraGroup,
} from './castleSkinVisual';
import {
  CASTLE_ROTATION_RAD,
  KINGDOM_LANDMARKS,
  KINGDOM_PLOT_SLOTS,
  KingdomLandmarkId,
  KingdomPlotBuildingType,
  KingdomPlotState,
} from './types';

interface WaterDrop {
  angle: number;
  phase: number;
  speed: number;
  isJet: boolean;
  mesh: THREE.Mesh;
}

interface FloatingLotusItem {
  obj: THREE.Object3D;
  baseY: number;
  baseRotZ: number;
  phase: number;
}

interface SoundWaveRing {
  mesh: THREE.Mesh;
  age: number;
  active: boolean;
}

interface PlotVisual {
  slotId: number;
  unlockLevel: number;
  root: THREE.Group;
  openFrame: THREE.Group;
  lockGroup: THREE.Group;
  buildingMount: THREE.Group;
  builtType: KingdomPlotBuildingType | null;
  builtLevel: number;
}

interface CourtyardNPC {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  waypoints: Array<[number, number]>;
  wpIdx: number;
  speed: number;
  phase: number;
  waitTimer: number;
}

interface CourtyardCart {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  waypoints: Array<[number, number]>;
  wpIdx: number;
  speed: number;
  waitTimer: number;
}

export class KingdomScene {
  readonly group = new THREE.Group();
  private courtyardGroup = new THREE.Group();
  private contactShadows!: GroundingShadows;
  private forestInstances: THREE.InstancedMesh[] = [];
  private models: ModelLibrary;
  private texturesToDispose: THREE.Texture[] = [];
  private geosToDispose: THREE.BufferGeometry[] = [];
  private matsToDispose: THREE.Material[] = [];

  private castleMount = new THREE.Group();
  private centralCitadel: THREE.Group | null = null;
  private selRing!: THREE.Mesh;
  private astrolabeOuter!: THREE.Mesh;
  private astrolabeInner!: THREE.Mesh;
  private labPrism!: THREE.Mesh;
  private summonChest!: THREE.Group;
  private summonCrystalCrown: THREE.Mesh | null = null;
  private allianceBrazier!: THREE.Mesh;
  private lotusCrownHalo: THREE.Mesh | null = null;
  private lotusCrownGroup: THREE.Group | null = null;
  private lanternPivots: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private fountainSurface!: THREE.Mesh;
  private fountainWaterfallTex: THREE.CanvasTexture | null = null;
  private fountainJetPlume: THREE.Mesh | null = null;
  private fountainSplashes: THREE.Group[] = [];
  private fountainRipples: THREE.Mesh[] = [];
  private fountainDrops: WaterDrop[] = [];
  private fountainFlora: FloatingLotusItem[] = [];
  private fountainSurge = 0;
  private bellPivot!: THREE.Group;
  private bellSwingAmp = 0.04;
  private bellSwingPhase = 0;
  private bellWaves: SoundWaveRing[] = [];
  private wallTorches: THREE.Mesh[] = [];
  private bannerFlags: THREE.Mesh[] = [];
  private hangingBanners: Array<{ mesh: THREE.Object3D; dir: number }> = [];
  private npcActors: CourtyardNPC[] = [];
  private cartActors: CourtyardCart[] = [];
  private plots: PlotVisual[] = [];
  private stoneWallMat!: THREE.MeshStandardMaterial;
  private stoneCapMat!: THREE.MeshStandardMaterial;
  private blueTileMat!: THREE.MeshStandardMaterial;
  private terraTileMat!: THREE.MeshStandardMaterial;
  private crimsonTileMat!: THREE.MeshStandardMaterial;
  private ivoryStuccoMat!: THREE.MeshStandardMaterial;
  private winWarmMat!: THREE.MeshStandardMaterial;
  private winCyanMat!: THREE.MeshStandardMaterial;
  private goldMatShared!: THREE.MeshStandardMaterial;
  private timberDarkMat!: THREE.MeshStandardMaterial;
  private crimsonWoodMat!: THREE.MeshStandardMaterial;

  constructor(models: ModelLibrary, maxAnisotropy: number) {
    this.models = models;
    this.group.visible = false;
    this.courtyardGroup.rotation.y = CASTLE_ROTATION_RAD;
    this.group.add(this.courtyardGroup);
    this.buildMaterials(maxAnisotropy);
    this.buildGroundAndHills();
    this.contactShadows = new GroundingShadows(32);
    this.contactShadows.setAnchors(KINGDOM_LANDMARKS.map(l => ({x:l.x,z:l.z,rx:l.hitRadius*1.25,rz:l.hitRadius*1.20,y:.022})));
    this.courtyardGroup.add(this.contactShadows.mesh);
    this.buildBorderWallAndBastions();
    this.buildMainGate();
    this.buildCentralCastle();
    this.buildLandmarks();
    this.buildPlotPads();
    this.buildLivingCourtyardNPCs();
    this.buildSelectionRing();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geosToDispose.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.matsToDispose.push(m);
    return m;
  }

  private buildStoneWallTextures(maxAnisotropy: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const size = 256;
    const cCan = document.createElement('canvas');
    cCan.width = size;
    cCan.height = size;
    const ctx = cCan.getContext('2d')!;

    const bCan = document.createElement('canvas');
    bCan.width = size;
    bCan.height = size;
    const bCtx = bCan.getContext('2d')!;

    // Mortar base
    ctx.fillStyle = '#53514b';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, 0, size, size);

    const rows = 8;
    const rowH = size / rows;
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = (r % 2) * (size / 8);
      const cols = 4;
      const blockW = size / cols;
      for (let c = -1; c <= cols; c++) {
        const x = c * blockW + offset;
        const pad = 2.5;
        const lum = Math.round(136 + rnd() * 34);
        const warm = Math.round((rnd() - 0.5) * 14);
        const greenMoss = r >= rows - 2 ? Math.round(rnd() * 16) : 0;
        ctx.fillStyle = `rgb(${lum + warm - greenMoss * 0.4}, ${lum + Math.floor(warm * 0.5) + greenMoss * 0.35}, ${lum - 8})`;
        ctx.fillRect(x + pad, y + pad, blockW - pad * 2, rowH - pad * 2);

        // Chiseled top highlight & bottom shade
        ctx.fillStyle = 'rgba(255,250,235,0.12)';
        ctx.fillRect(x + pad, y + pad, blockW - pad * 2, 3);
        ctx.fillStyle = 'rgba(20,18,16,0.22)';
        ctx.fillRect(x + pad, y + rowH - pad - 3, blockW - pad * 2, 3);

        // Bump map raised stone face
        const bLum = Math.round(180 + rnd() * 55);
        bCtx.fillStyle = `rgb(${bLum},${bLum},${bLum})`;
        bCtx.fillRect(x + pad, y + pad, blockW - pad * 2, rowH - pad * 2);
      }
    }

    const colorTex = new THREE.CanvasTexture(cCan);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.wrapS = THREE.RepeatWrapping;
    colorTex.wrapT = THREE.RepeatWrapping;
    colorTex.anisotropy = maxAnisotropy;

    const bumpTex = new THREE.CanvasTexture(bCan);
    bumpTex.wrapS = THREE.RepeatWrapping;
    bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.anisotropy = maxAnisotropy;

    this.texturesToDispose.push(colorTex, bumpTex);
    return { color: colorTex, bump: bumpTex };
  }

  private buildCourtyardCobbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const size = 256;
    const can = document.createElement('canvas');
    can.width = size;
    can.height = size;
    const ctx = can.getContext('2d')!;

    ctx.fillStyle = '#5c5850';
    ctx.fillRect(0, 0, size, size);

    const step = 32;
    let seed = 4099;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let y = 0; y < size; y += step) {
      const off = ((y / step) % 2) * (step / 2);
      for (let x = -step; x < size + step; x += step) {
        const lum = Math.round(138 + rnd() * 28);
        const warm = Math.round(rnd() * 14);
        ctx.fillStyle = `rgb(${lum + warm}, ${lum + Math.floor(warm * 0.65)}, ${lum - 10})`;
        ctx.fillRect(x + off + 2, y + 2, step - 4, step - 4);
      }
    }
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 8);
    tex.anisotropy = maxAnisotropy;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private buildRoofTileTextures(
    baseHex: string,
    darkHex: string,
    hiHex: string,
    maxAnisotropy: number,
  ): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const size = 256;
    const cCan = document.createElement('canvas');
    cCan.width = size;
    cCan.height = size;
    const ctx = cCan.getContext('2d')!;
    const bCan = document.createElement('canvas');
    bCan.width = size;
    bCan.height = size;
    const bCtx = bCan.getContext('2d')!;

    ctx.fillStyle = darkHex;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, 0, size, size);

    const cols = 12;
    const rows = 10;
    const cw = size / cols;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const g = ctx.createLinearGradient(x, y, x + cw, y);
        g.addColorStop(0, darkHex);
        g.addColorStop(0.28, baseHex);
        g.addColorStop(0.55, hiHex);
        g.addColorStop(0.85, baseHex);
        g.addColorStop(1, darkHex);
        ctx.fillStyle = g;
        ctx.fillRect(x + 0.6, y + 1, cw - 1.2, rh - 2);
        // Overlapping curved tile lip shadow
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.arc(x + cw / 2, y + rh - 2, cw * 0.48, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = hiHex;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(x + cw * 0.35, y + 1.5, cw * 0.24, rh - 5);
        ctx.globalAlpha = 1;

        const bg = bCtx.createLinearGradient(x, y, x + cw, y);
        bg.addColorStop(0, '#222');
        bg.addColorStop(0.5, '#e8e8e8');
        bg.addColorStop(1, '#222');
        bCtx.fillStyle = bg;
        bCtx.fillRect(x + 0.5, y + 1, cw - 1, rh - 2.5);
      }
    }

    const color = new THREE.CanvasTexture(cCan);
    color.colorSpace = THREE.SRGBColorSpace;
    color.wrapS = THREE.RepeatWrapping;
    color.wrapT = THREE.RepeatWrapping;
    color.repeat.set(3, 2);
    color.anisotropy = maxAnisotropy;

    const bump = new THREE.CanvasTexture(bCan);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 2);
    bump.anisotropy = maxAnisotropy;

    this.texturesToDispose.push(color, bump);
    return { color, bump };
  }

  private buildStuccoTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const size = 128;
    const can = document.createElement('canvas');
    can.width = size;
    can.height = size;
    const ctx = can.getContext('2d')!;
    ctx.fillStyle = '#f0e6d2';
    ctx.fillRect(0, 0, size, size);
    let seed = 3137;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,244,0.18)' : 'rgba(170,152,126,0.13)';
      ctx.fillRect(rnd() * size, rnd() * size, 3 + rnd() * 7, 3 + rnd() * 7);
    }
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private buildMaterials(maxAnisotropy: number): void {
    const wallTex = this.buildStoneWallTextures(maxAnisotropy);
    this.stoneWallMat = this.trackMat(new THREE.MeshStandardMaterial({
      map: wallTex.color,
      bumpMap: wallTex.bump,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.06,
    }));
    this.stoneCapMat = this.trackMat(new THREE.MeshStandardMaterial({
      color: 0xbcb5a6,
      roughness: 0.82,
      metalness: 0.08,
    }));

    const blueT = this.buildRoofTileTextures('#3d5663', '#233640', '#80949a', maxAnisotropy);
    this.blueTileMat = this.trackMat(new THREE.MeshStandardMaterial({
      map: blueT.color,
      bumpMap: blueT.bump,
      bumpScale: 0.11,
      roughness: 0.36,
      metalness: 0.28,
      side: THREE.DoubleSide,
    }));

    const terraT = this.buildRoofTileTextures('#9e5537', '#512a20', '#c68660', maxAnisotropy);
    this.terraTileMat = this.trackMat(new THREE.MeshStandardMaterial({
      map: terraT.color,
      bumpMap: terraT.bump,
      bumpScale: 0.11,
      roughness: 0.56,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }));

    const crimT = this.buildRoofTileTextures('#934638', '#50291d', '#c37750', maxAnisotropy);
    this.crimsonTileMat = this.trackMat(new THREE.MeshStandardMaterial({
      map: crimT.color,
      bumpMap: crimT.bump,
      bumpScale: 0.11,
      roughness: 0.42,
      metalness: 0.22,
      side: THREE.DoubleSide,
    }));

    const stuccoTex = this.buildStuccoTexture(maxAnisotropy);
    this.ivoryStuccoMat = this.trackMat(new THREE.MeshStandardMaterial({
      map: stuccoTex,
      roughness: 0.84,
      metalness: 0.02,
    }));

    this.winWarmMat = this.models.stdMat('kWinWarmGlow', {
      color: 0xffe89e,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.1,
    });
    this.winCyanMat = this.models.stdMat('kWinCyanGlow', {
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.05,
      roughness: 0.15,
      metalness: 0.2,
    });
    this.goldMatShared = this.models.stdMat('kGold', { color: 0xc4a16b, metalness: 0.75, roughness: 0.36 });
    this.timberDarkMat = this.models.stdMat('kWoodDark', { color: 0x5c361e, roughness: 0.86, metalness: 0.04 });
    this.crimsonWoodMat = this.models.stdMat('kLacquerRed', { color: 0x784332, roughness: 0.79, metalness: 0.04 });
  }

  private makeTiledWallMaterial(repeatX: number, repeatY: number): THREE.MeshStandardMaterial {
    const clone = this.stoneWallMat.clone();
    if (clone.map) {
      const m = clone.map.clone();
      m.needsUpdate = true;
      m.repeat.set(repeatX, repeatY);
      this.texturesToDispose.push(m);
      clone.map = m;
    }
    if (clone.bumpMap) {
      const b = clone.bumpMap.clone();
      b.needsUpdate = true;
      b.repeat.set(repeatX, repeatY);
      this.texturesToDispose.push(b);
      clone.bumpMap = b;
    }
    this.trackMat(clone);
    return clone;
  }

  private buildMeadowTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const size = 256;
    const can = document.createElement('canvas');
    can.width = size;
    can.height = size;
    const ctx = can.getContext('2d')!;
    ctx.fillStyle = '#538a3b';
    ctx.fillRect(0, 0, size, size);
    let seed = 8821;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 420; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 4 + rnd() * 14;
      const tones = ['#4a7f34', '#5c9742', '#649e46', '#467432', '#6ea64d'];
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
      ctx.globalAlpha = 0.28 + rnd() * 0.22;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.anisotropy = maxAnisotropy;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private buildBannerTexture(bgHex: string, emblem: 'royal' | 'summon' | 'alliance'): THREE.CanvasTexture {
    const can = document.createElement('canvas');
    can.width = 64;
    can.height = 128;
    const ctx = can.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 64, 128);
    // Gold trim border
    ctx.strokeStyle = '#f2c85b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 56, 118);
    ctx.fillStyle = '#f2c85b';
    if (emblem === 'alliance') {
      // Ornate golden shield framing clasped golden hands emblem (Hall of Alliance)
      ctx.beginPath();
      ctx.moveTo(32, 16);
      ctx.lineTo(54, 28);
      ctx.lineTo(50, 74);
      ctx.lineTo(32, 102);
      ctx.lineTo(14, 74);
      ctx.lineTo(10, 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#19417d';
      ctx.beginPath();
      ctx.moveTo(32, 24);
      ctx.lineTo(47, 34);
      ctx.lineTo(43, 70);
      ctx.lineTo(32, 92);
      ctx.lineTo(21, 70);
      ctx.lineTo(17, 34);
      ctx.closePath();
      ctx.fill();
      // Left & right sleeves + clasped golden hands
      ctx.fillStyle = '#f8da7c';
      ctx.strokeStyle = '#9c6e18';
      ctx.lineWidth = 2;
      // Left wrist
      ctx.save();
      ctx.translate(22, 54);
      ctx.rotate(0.42);
      ctx.fillRect(-10, -5, 16, 10);
      ctx.restore();
      // Right wrist
      ctx.save();
      ctx.translate(42, 54);
      ctx.rotate(-0.42);
      ctx.fillRect(-6, -5, 16, 10);
      ctx.restore();
      // Clasped palm + fingers
      ctx.beginPath();
      ctx.ellipse(32, 60, 11, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let f = -1.5; f <= 1.5; f += 1) {
        ctx.beginPath();
        ctx.moveTo(32 + f * 4, 57);
        ctx.lineTo(32 + f * 4 - 1, 66);
        ctx.stroke();
      }
    } else if (emblem === 'summon') {
      // Radiant golden crystal star with sparkles
      ctx.beginPath();
      ctx.moveTo(32, 22);
      ctx.lineTo(49, 58);
      ctx.lineTo(32, 96);
      ctx.lineTo(15, 58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff5b8';
      ctx.beginPath();
      ctx.moveTo(32, 36);
      ctx.lineTo(41, 58);
      ctx.lineTo(32, 80);
      ctx.lineTo(23, 58);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(30, 12, 4, 10);
      ctx.fillRect(27, 15, 10, 4);
    } else {
      // Royal heraldic lotus crown & fleur finial
      ctx.beginPath();
      ctx.moveTo(32, 24);
      ctx.lineTo(45, 52);
      ctx.lineTo(32, 68);
      ctx.lineTo(19, 52);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(16, 73, 32, 7);
      ctx.beginPath();
      ctx.arc(32, 42, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(20, 72);
      ctx.lineTo(14, 52);
      ctx.lineTo(26, 62);
      ctx.moveTo(44, 72);
      ctx.lineTo(50, 52);
      ctx.lineTo(38, 62);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texturesToDispose.push(tex);
    return tex;
  }

  private buildStripedAwningTexture(): THREE.CanvasTexture {
    const can = document.createElement('canvas');
    can.width = 128;
    can.height = 64;
    const ctx = can.getContext('2d')!;
    const stripes = 8;
    const sw = can.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#c42e28' : '#f7f1e3';
      ctx.fillRect(i * sw, 0, sw, can.height);
    }
    // Warm shaded scallop border shadow along lower edge
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#961e1a' : '#dfd4bd';
      ctx.beginPath();
      ctx.arc(i * sw + sw / 2, can.height - 8, sw * 0.52, 0, Math.PI);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texturesToDispose.push(tex);
    return tex;
  }

  /**
   * Builds a curved upturned Asian pagoda roof with concave slope, flared corners,
   * raised golden hip ribs, optional top ridge bar & upturned chīwěn end finials.
   */
  private createCurvedPagodaRoof(opts: {
    widthX: number;
    depthZ: number;
    height: number;
    sides?: 4 | 8;
    topRidgeLen?: number;
    cornerLift?: number;
    mat: THREE.Material;
    trimMat?: THREE.Material;
    addCornerFinials?: boolean;
    hasEaveSkirt?: boolean;
  }): THREE.Group {
    const {
      widthX,
      depthZ,
      height,
      sides = 4,
      topRidgeLen = 0,
      cornerLift = 0.28,
      mat,
      trimMat = this.goldMatShared,
      addCornerFinials = true,
      hasEaveSkirt = true,
    } = opts;
    const g = new THREE.Group();
    const rx = widthX * 0.5;
    const rz = depthZ * 0.5;
    const segU = sides;
    const segV = 7;

    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const corners: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < segU; i++) {
      const a = sides === 4 ? (i / 4) * Math.PI * 2 + Math.PI / 4 : (i / 8) * Math.PI * 2 + Math.PI / 8;
      const sx = sides === 4 ? Math.sign(Math.cos(a)) : Math.cos(a);
      const sz = sides === 4 ? Math.sign(Math.sin(a)) : Math.sin(a);
      corners.push({ x: sx * rx, z: sz * rz });
    }

    const samplePoint = (sideIdx: number, edgeT: number, ringT: number): THREE.Vector3 => {
      const c0 = corners[sideIdx];
      const c1 = corners[(sideIdx + 1) % segU];
      const ex = THREE.MathUtils.lerp(c0.x, c1.x, edgeT);
      const ez = THREE.MathUtils.lerp(c0.z, c1.z, edgeT);
      // Top ridge line for rectangular hipped roofs
      const apexX = topRidgeLen > 0 ? THREE.MathUtils.clamp(ex, -topRidgeLen * 0.5, topRidgeLen * 0.5) : 0;
      const px = THREE.MathUtils.lerp(apexX, ex, ringT);
      const pz = THREE.MathUtils.lerp(0, ez, ringT);
      // Concave pagoda curve (steep near top, gracefully swept flat at eave)
      let py = height * Math.pow(1 - ringT, 1.55);
      // Upturn sweep concentrated at corners
      const cornerFactor = Math.pow(Math.abs(edgeT * 2 - 1), 2.1);
      py += cornerLift * cornerFactor * Math.pow(ringT, 2.2);
      return new THREE.Vector3(px, py, pz);
    };

    for (let s = 0; s < segU; s++) {
      const subE = 6;
      const baseIdx = verts.length / 3;
      for (let v = 0; v <= segV; v++) {
        const ringT = v / segV;
        for (let e = 0; e <= subE; e++) {
          const edgeT = e / subE;
          const p = samplePoint(s, edgeT, ringT);
          verts.push(p.x, p.y, p.z);
          uvs.push(edgeT * (widthX / 3), ringT * 1.1);
        }
      }
      const stride = subE + 1;
      for (let v = 0; v < segV; v++) {
        for (let e = 0; e < subE; e++) {
          const i0 = baseIdx + v * stride + e;
          const i1 = i0 + 1;
          const i2 = i0 + stride;
          const i3 = i2 + 1;
          indices.push(i0, i2, i1, i1, i2, i3);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.trackGeo(geo);

    const roofMesh = new THREE.Mesh(geo, mat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    g.add(roofMesh);

    // Golden hip ridge tubes tracing every corner curve from apex/ridge to upturned tip
    for (let s = 0; s < segU; s++) {
      const pts: THREE.Vector3[] = [];
      for (let v = 0; v <= 6; v++) {
        const p = samplePoint(s, 0, v / 6);
        p.y += 0.03;
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const rib = new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(curve, 10, 0.055, 6, false)), trimMat);
      rib.castShadow = true;
      g.add(rib);

      if (addCornerFinials) {
        const tip = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        const dir = tip.clone().sub(prev).normalize();
        const orn = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.085, 0.28, 6)), trimMat);
        orn.position.copy(tip).addScaledVector(dir, 0.07);
        orn.position.y += 0.08;
        orn.rotation.z = -dir.x * 0.65;
        orn.rotation.x = dir.z * 0.65;
        g.add(orn);
      }
    }

    // Thick sculpted dark timber underside eave skirt so roof looks solid from low angles
    if (hasEaveSkirt) {
      const skirt = new THREE.Mesh(
        this.trackGeo(
          sides === 4
            ? new THREE.BoxGeometry(widthX * 0.86, 0.14, depthZ * 0.86)
            : new THREE.CylinderGeometry(rx * 0.86, rx * 0.88, 0.14, 8),
        ),
        this.timberDarkMat,
      );
      skirt.position.y = 0.04;
      g.add(skirt);
    }

    // Top horizontal golden ridge bar & upturned chīwěn dragon-end horns for rectangular hipped roofs
    if (topRidgeLen > 0.15) {
      const bar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(topRidgeLen + 0.24, 0.17, 0.19)), trimMat);
      bar.position.y = height + 0.06;
      bar.castShadow = true;
      g.add(bar);
      for (const sx of [-1, 1]) {
        const horn = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.11, 0.34, 6)), trimMat);
        horn.position.set(sx * (topRidgeLen * 0.5 + 0.12), height + 0.21, 0);
        horn.rotation.z = -sx * 0.38;
        g.add(horn);
      }
    }

    return g;
  }

  /** Hanging forked swallowtail cloth banner mounted beneath a gilded crossbar rod. */
  private createSwallowtailBanner(w: number, h: number, tex: THREE.CanvasTexture): THREE.Group {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, 0);
    shape.lineTo(w * 0.5, 0);
    shape.lineTo(w * 0.5, -h * 0.8);
    shape.lineTo(0, -h);
    shape.lineTo(-w * 0.5, -h * 0.8);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    // Normalize UVs cleanly across (0..1)
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + w * 0.5) / w, (pos.getY(i) + h) / h);
    }
    uv.needsUpdate = true;
    this.trackGeo(geo);

    const bMat = this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide }));
    const cloth = new THREE.Mesh(geo, bMat);
    cloth.castShadow = true;

    const rod = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.036, 0.036, w + 0.2, 6)), this.goldMatShared);
    rod.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.06, 6, 6)), this.goldMatShared);
      cap.position.x = sx * (w * 0.5 + 0.1);
      g.add(cap);
    }
    g.add(rod, cloth);
    return g;
  }

  private createArchedWindow(w: number, h: number, isCyan = false): THREE.Group {
    const g = new THREE.Group();
    const frameMat = this.goldMatShared;
    const glassMat = isCyan ? this.winCyanMat : this.winWarmMat;
    const pane = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, h, 0.06)), glassMat);
    const frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w + 0.12, h + 0.1, 0.045)), this.timberDarkMat);
    frame.position.z = -0.015;
    const arch = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(w * 0.54, w * 0.54, 0.075, 10, 1, false, 0, Math.PI)),
      frameMat,
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = h * 0.5;
    const mullV = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.04, h, 0.085)), this.timberDarkMat);
    const mullH = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, 0.04, 0.085)), this.timberDarkMat);
    const sill = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w + 0.18, 0.07, 0.14)), frameMat);
    sill.position.y = -h * 0.52;
    g.add(frame, pane, arch, mullV, mullH, sill);
    return g;
  }

  private createArchedDoor(w: number, h: number, leafHex = 0x5c341d, isBrassStudded = true): THREE.Group {
    const g = new THREE.Group();
    const leafMat = this.models.stdMat(`kDoorLeaf_${leafHex}`, { color: leafHex, roughness: 0.78 });
    const surround = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w + 0.28, h + 0.14, 0.18)), this.goldMatShared);
    surround.position.y = h * 0.5;
    const archTop = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(w * 0.62, w * 0.62, 0.2, 12, 1, false, 0, Math.PI)),
      this.goldMatShared,
    );
    archTop.rotation.z = Math.PI / 2;
    archTop.rotation.y = Math.PI / 2;
    archTop.position.y = h;
    g.add(surround, archTop);

    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w * 0.48, h, 0.22)), leafMat);
      leaf.position.set(sx * w * 0.25, h * 0.5, 0.02);
      g.add(leaf);
      if (isBrassStudded) {
        for (const ry of [0.25, 0.72]) {
          const strap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w * 0.46, 0.07, 0.24)), this.goldMatShared);
          strap.position.set(sx * w * 0.25, h * ry, 0.02);
          g.add(strap);
        }
        const ring = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(w * 0.08, 0.02, 6, 12)), this.goldMatShared);
        ring.position.set(sx * w * 0.12, h * 0.48, 0.15);
        g.add(ring);
      }
    }
    return g;
  }

  private createPaperLantern(colorHex = 0xff4b3a): THREE.Group {
    const g = new THREE.Group();
    const lMat = this.models.stdMat(`kLantern_${colorHex}`, {
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    const body = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.14, 10, 8)), lMat);
    body.scale.set(0.9, 1.25, 0.9);
    const capTop = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.05, 8)), this.timberDarkMat);
    capTop.position.y = 0.16;
    const capBot = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.07, 0.06, 0.05, 8)), this.goldMatShared);
    capBot.position.y = -0.16;
    const tassel = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.035, 0.18, 6)), this.goldMatShared);
    tassel.position.y = -0.26;
    const wire = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 4)), this.goldMatShared);
    wire.position.y = 0.27;
    g.add(wire, capTop, body, capBot, tassel);
    this.lanternPivots.push({ obj: g, phase: this.lanternPivots.length * 1.13 });
    return g;
  }

  private createBlossomShrub(colorHex = 0xf472b6, scale = 1): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.07, 0.11, 0.65, 6)), this.timberDarkMat);
    trunk.position.y = 0.32;
    const leaf = this.models.stdMat(`kBlossom_${colorHex}`, { color: colorHex, roughness: 0.68 });
    const leafLight = this.models.stdMat(`kBlossomL_${colorHex}`, { color: 0xfce7f3, roughness: 0.65 });
    const spots: Array<[number, number, number, number, boolean]> = [
      [0, 0.92, 0, 0.42, false],
      [-0.28, 0.78, 0.16, 0.3, true],
      [0.28, 0.8, -0.14, 0.31, false],
      [0.14, 1.12, 0.18, 0.25, true],
    ];
    for (const [bx, by, bz, br, isLight] of spots) {
      const m = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(br, 1)), isLight ? leafLight : leaf);
      m.position.set(bx, by, bz);
      m.castShadow = true;
      g.add(m);
    }
    g.add(trunk);
    g.scale.setScalar(scale);
    return g;
  }

  private createBalustrade(len: number, alongX = true): THREE.Group {
    const g = new THREE.Group();
    const posts = Math.max(2, Math.round(len / 0.85) + 1);
    for (let i = 0; i < posts; i++) {
      const off = -len * 0.5 + (i / (posts - 1)) * len;
      const post = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 0.42, 0.16)), this.stoneCapMat);
      post.position.set(alongX ? off : 0, 0.21, alongX ? 0 : off);
      const knob = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.09, 6, 6)), this.stoneCapMat);
      knob.position.set(alongX ? off : 0, 0.46, alongX ? 0 : off);
      g.add(post, knob);
    }
    const rail = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(alongX ? len : 0.1, 0.1, alongX ? 0.1 : len)),
      this.stoneCapMat,
    );
    rail.position.y = 0.32;
    g.add(rail);
    return g;
  }

  private createLionStatue(scale = 1): THREE.Group {
    const g = new THREE.Group();
    const stone = this.models.stdMat('kStatueStone', { color: 0xd4d0c6, roughness: 0.8, metalness: 0.06 });
    const stoneDark = this.models.stdMat('kStatueDark', { color: 0x918d83, roughness: 0.88, metalness: 0.05 });
    const base = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.0, 0.34, 1.14)), stoneDark);
    base.position.y = 0.17;
    base.castShadow = true;
    base.receiveShadow = true;
    const molding = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.84, 0.18, 0.96)), stone);
    molding.position.y = 0.42;
    molding.castShadow = true;
    const haunch = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.28, 8, 7)), stone);
    haunch.scale.set(1.08, 0.9, 1.1);
    haunch.position.set(0, 0.72, -0.14);
    const body = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.56, 8)), stone);
    body.position.set(0, 0.92, 0.02);
    body.rotation.x = 0.24;
    body.castShadow = true;
    const chest = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.28, 8, 7)), stone);
    chest.position.set(0, 1.05, 0.16);
    const mane = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.32, 0)), stoneDark);
    mane.scale.set(1.08, 1.05, 0.92);
    mane.position.set(0, 1.36, 0.16);
    mane.castShadow = true;
    const head = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.3, 0.26, 0.32)), stone);
    head.position.set(0, 1.36, 0.28);
    const muzzle = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.2, 0.12, 0.12)), stone);
    muzzle.position.set(0, 1.29, 0.44);
    const orb = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.11, 8, 6)), stoneDark);
    orb.position.set(0.17, 0.62, 0.32);
    for (const px of [-0.18, 0.18]) {
      const paw = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.095, 0.46, 6)), stone);
      paw.position.set(px, 0.74, 0.26);
      const ear = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.07, 6, 5)), stone);
      ear.position.set(px * 0.95, 1.54, 0.24);
      g.add(paw, ear);
    }
    g.add(base, molding, haunch, body, chest, mane, head, muzzle, orb);
    g.scale.setScalar(scale);
    return g;
  }

  private createBrazierPedestal(): THREE.Group {
    const g = new THREE.Group();
    const stone = this.models.stdMat('kStatueDark', { color: 0x8e8b82, roughness: 0.9 });
    const bronze = this.models.stdMat('kBronze', { color: 0xc99642, metalness: 0.82, roughness: 0.28 });
    const emberMat = this.models.stdMat('kTorchGlow', {
      color: 0xffc668,
      emissive: 0xff7b1c,
      emissiveIntensity: 1.0,
      roughness: 0.3,
    });
    const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.95, 6)), stone);
    post.position.y = 0.475;
    post.castShadow = true;
    const bowl = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.28, 0.16, 0.22, 8)), bronze);
    bowl.position.y = 1.0;
    const flame = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.17, 0)), emberMat);
    flame.scale.set(0.85, 1.35, 0.85);
    flame.position.y = 1.22;
    this.wallTorches.push(flame);
    g.add(post, bowl, flame);
    return g;
  }

  private createFlowerBed(length: number, alongX: boolean, seedBase: number): THREE.Group {
    const g = new THREE.Group();
    const hedgeMat = this.models.stdMat('kHedge', { color: 0x356e2d, roughness: 0.92 });
    const shrub = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(alongX ? length : 0.72, 0.38, alongX ? 0.72 : length)),
      hedgeMat,
    );
    shrub.position.y = 0.19;
    shrub.castShadow = true;
    shrub.receiveShadow = true;
    g.add(shrub);

    const colors = [0xef4444, 0xfbbf24, 0xf472b6, 0xfef3c7, 0xf97316];
    const count = Math.max(3, Math.floor(length / 0.65));
    for (let i = 0; i < count; i++) {
      const off = -length * 0.44 + (i / Math.max(1, count - 1)) * length * 0.88;
      const lat = (((seedBase + i * 7) % 5) - 2) * 0.1;
      const col = colors[(seedBase + i * 3) % colors.length];
      const fMat = this.models.stdMat(`kFlw_${col}`, { color: col, roughness: 0.6 });
      const blossom = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.13 + ((i % 2) * 0.04), 0)), fMat);
      blossom.position.set(alongX ? off : lat, 0.42 + (i % 2) * 0.06, alongX ? lat : off);
      g.add(blossom);
    }
    return g;
  }

  private createBoulder(scale = 1): THREE.Group {
    const g = new THREE.Group();
    const rMat = this.models.stdMat('kBoulder', { color: 0x7b8085, roughness: 0.92, flatShading: true });
    const mMat = this.models.stdMat('kMoss', { color: 0x4b7d39, roughness: 0.95 });
    const main = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.95, 0)), rMat);
    main.scale.set(1.25, 0.72, 1.0);
    main.position.y = 0.42;
    main.castShadow = true;
    main.receiveShadow = true;
    const side = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.56, 0)), rMat);
    side.position.set(0.75, 0.25, 0.4);
    const moss = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.45, 0)), mMat);
    moss.scale.set(1.2, 0.3, 0.9);
    moss.position.set(-0.2, 0.72, 0.15);
    g.add(main, side, moss);
    g.scale.setScalar(scale);
    return g;
  }

  private createTreeStump(scale = 1): THREE.Group {
    const g = new THREE.Group();
    const bark = this.models.stdMat('kWoodDark', { color: 0x5c361e, roughness: 0.94 });
    const cut = this.models.stdMat('kStumpTop', { color: 0xc29b68, roughness: 0.85 });
    const trunk = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.36, 0.52, 0.52, 8)), bark);
    trunk.position.y = 0.24;
    trunk.castShadow = true;
    const top = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 8)), cut);
    top.position.y = 0.51;
    g.add(trunk, top);
    g.scale.setScalar(scale);
    return g;
  }

  private buildGroundAndHills(): void {
    // One smooth, textured height field replaces the cone-shaped hills and flat ground.
    const terrain = createHighlandTerrain();
    this.trackGeo(terrain.mesh.geometry);this.trackMat(terrain.mesh.material as THREE.Material);
    this.texturesToDispose.push(terrain.texture,terrain.bump);
    this.group.add(terrain.mesh);
    const forest = createHighlandForest();
    this.forestInstances = forest.meshes;
    this.group.add(forest.group);

    // Cobblestone courtyard interior floor expanded for spacious gaps between all buildings (45.6 × 36.0)
    const cobbleTex = this.buildCourtyardCobbleTexture(6);
    const courtyard = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(45.6, 36.0)),
      this.trackMat(new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.88, metalness: 0.04 })),
    );
    courtyard.rotation.x = -Math.PI / 2;
    courtyard.position.y = -0.02;
    courtyard.receiveShadow = true;
    this.courtyardGroup.add(courtyard);

    // Ceremonial stone avenues framed around the spacious courtyard
    const roadMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc2b093, roughness: 0.82 }));
    const nsRoad = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(3.6, 35.4)), roadMat);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(0, 0.005, 0.0);
    nsRoad.receiveShadow = true;
    this.courtyardGroup.add(nsRoad);

    // Twin inner north-south walkways separating the landmark court from the West & East 10-slot wings
    for (const wx of [-12.6, 12.6]) {
      const wingWalk = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1.8, 33.4)), roadMat);
      wingWalk.rotation.x = -Math.PI / 2;
      wingWalk.position.set(wx, 0.006, 0.0);
      wingWalk.receiveShadow = true;
      this.courtyardGroup.add(wingWalk);
    }

    // Southern gatehouse forecourt boulevard linking Caravan Shop (left), Main Gate & Bell Tower (right)
    const gatePlaza = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(26.6, 2.5)), roadMat);
    gatePlaza.rotation.x = -Math.PI / 2;
    gatePlaza.position.set(0, 0.006, 15.8);
    gatePlaza.receiveShadow = true;
    this.courtyardGroup.add(gatePlaza);

    // Fountain east-west cross avenue
    const ewFountain = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(26.6, 1.9)), roadMat);
    ewFountain.rotation.x = -Math.PI / 2;
    ewFountain.position.set(0, 0.005, 8.4);
    ewFountain.receiveShadow = true;
    this.courtyardGroup.add(ewFountain);

    // Upper cross walkway linking Research Lab & Hospital behind the Castle
    const ewNorth = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(26.6, 1.6)), roadMat);
    ewNorth.rotation.x = -Math.PI / 2;
    ewNorth.position.set(0, 0.005, -11.4);
    ewNorth.receiveShadow = true;
    this.courtyardGroup.add(ewNorth);

    // Mid cross walkways between Castle and flanking Summon House & Hall of Alliance
    for (const sx of [-8.2, 8.2]) {
      const ewMid = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(9.0, 1.4)), roadMat);
      ewMid.rotation.x = -Math.PI / 2;
      ewMid.position.set(sx, 0.005, -3.4);
      ewMid.receiveShadow = true;
      this.courtyardGroup.add(ewMid);
    }

    // Outer approach causeway leading straight out from the Main Gate
    const causeway = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(4.4, 24)), roadMat);
    causeway.rotation.x = -Math.PI / 2;
    causeway.position.set(0, -0.08, 30.0);
    causeway.receiveShadow = true;
    this.courtyardGroup.add(causeway);

    // Courtyard ornamental grass lawn beds framing the spacious 20 plot slots
    const lawnTex = this.buildMeadowTexture(4); lawnTex.repeat.set(2.5,8);
    const grassMat = this.trackMat(new THREE.MeshStandardMaterial({ map:lawnTex,color:0x9da783, roughness:0.97 }));
    for (const sx of [-17.7, 17.7]) {
      const wingLawn = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(8.2, 28.6)), grassMat);
      wingLawn.rotation.x = -Math.PI / 2;
      wingLawn.position.set(sx, -0.005, 0.0);
      wingLawn.receiveShadow = true;
      this.courtyardGroup.add(wingLawn);
    }

    // Golden-trimmed royal plaza ring & 4 glowing guardian lantern pedestals around the Lotus Fountain (0, 8.4)
    const plazaRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(2.38, 2.72, 32)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe0be70, roughness: 0.62, metalness: 0.25 })),
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.set(0, 0.015, 8.4);
    this.courtyardGroup.add(plazaRing);

    // 4 Corner stone brazier/lantern pedestals framing the Lotus Water Fountain plaza
    for (const [fx, fz] of [[-2.58, 5.95], [2.58, 5.95], [-2.58, 10.85], [2.58, 10.85]]) {
      const br = this.createBrazierPedestal();
      br.position.set(fx, 0, fz);
      this.courtyardGroup.add(br);
    }

    // Avenue flaming braziers flanking the Main Gate inner causeway & north approach
    for (const [bx, bz] of [[-2.3, 14.8], [2.3, 14.8], [-3.2, 21.0], [3.2, 21.0], [-5.4, -11.4], [5.4, -11.4]]) {
      const br = this.createBrazierPedestal();
      br.position.set(bx, 0, bz);
      this.courtyardGroup.add(br);
    }

    // Colorful flowerbeds hugging the outer & inner base of the expanded stone fortress walls
    const outerBeds: Array<[number, number, number, boolean]> = [
      [-12.8, 19.25, 13.4, true], [12.8, 19.25, 13.4, true],
      [-12.8, -19.25, 13.4, true], [12.8, -19.25, 13.4, true],
      [-24.1, -7.8, 12.6, false], [-24.1, 7.8, 12.6, false],
      [24.1, -7.8, 12.6, false], [24.1, 7.8, 12.6, false],
    ];
    outerBeds.forEach(([fx, fz, len, ax], idx) => {
      const bed = this.createFlowerBed(len, ax, idx * 11 + 3);
      bed.position.set(fx, -0.06, fz);
      this.courtyardGroup.add(bed);
    });
    const innerBeds: Array<[number, number, number, boolean]> = [
      [-12.8, 16.8, 11.4, true], [12.8, 16.8, 11.4, true],
      [-13.4, -16.8, 10.6, true], [13.4, -16.8, 10.6, true],
      [-4.6, 3.8, 2.0, true], [4.6, 3.8, 2.0, true],
    ];
    innerBeds.forEach(([fx, fz, len, ax], idx) => {
      const bed = this.createFlowerBed(len, ax, idx * 17 + 9);
      bed.position.set(fx, 0, fz);
      this.courtyardGroup.add(bed);
    });

    // Lush mixed outer forest framing the expanded fortress walls cleanly outside corner bastions
    const forestTrees: Array<[number, number, 'pine' | 'oak', number]> = [
      [-34, -27, 'pine', 1.45], [-40, -17, 'oak', 1.55], [-38, -5, 'pine', 1.65], [-42, 5, 'oak', 1.5],
      [-38, 14, 'pine', 1.45], [-35, 25, 'oak', 1.6], [-30, 33, 'pine', 1.4], [-44, 30, 'pine', 1.55],
      [34, -27, 'oak', 1.5], [40, -16, 'pine', 1.6], [38, -4, 'oak', 1.45], [42, 7, 'pine', 1.55],
      [38, 16, 'oak', 1.5], [35, 26, 'pine', 1.65], [30, 34, 'oak', 1.45], [44, 31, 'pine', 1.5],
      [-20, -37, 'pine', 1.6], [-7, -40, 'oak', 1.55], [7, -41, 'pine', 1.5], [20, -37, 'oak', 1.55],
      [-17, 38, 'oak', 1.45], [-9, 43, 'pine', 1.55], [9, 43, 'oak', 1.5], [18, 38, 'pine', 1.45],
      [-28, -35, 'oak', 1.35], [28, -34, 'pine', 1.45],
    ];
    for (const [tx, tz, kind, sc] of forestTrees) {
      const tr = this.models.createResourceMesh(kind);
      tr.position.set(tx, highlandHeight(tx,tz), tz);
      tr.scale.setScalar(sc);
      this.group.add(tr);
    }

    // Scattered mossy boulders & cut timber stumps encircling the outer meadow
    const rockCoords: Array<[number, number, number]> = [
      [-33, -18, 1.1], [-39, 3, 1.35], [-32, 26, 1.0], [33, -17, 1.2], [39, 4, 1.05],
      [32, 27, 1.3], [-14, -35, 1.0], [14, -35, 1.15], [-14, 35, 0.95], [13, 36, 1.2],
    ];
    for (const [rx, rz, rs] of rockCoords) {
      const b = this.createBoulder(rs);
      b.position.set(rx, highlandHeight(rx,rz), rz);
      b.rotation.y = rx * 0.41;
      this.group.add(b);
    }
    const stumpCoords: Array<[number, number]> = [
      [-35, -13], [-34, 20], [34, -10], [35, 20], [-23, 34], [23, 34],
    ];
    for (const [sx, sz] of stumpCoords) {
      const st = this.createTreeStump(1.0);
      st.position.set(sx, highlandHeight(sx,sz), sz);
      this.group.add(st);
    }
  }

  private addWallSegment(x: number, z: number, width: number, depth: number, height = 3.2): void {
    const repX = Math.max(1, Math.round(Math.max(width, depth) / 2.2));
    const mat = this.makeTiledWallMaterial(repX, 1.4);
    const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(width, height, depth)), mat);
    body.position.set(x, height / 2 - 0.08, z);
    body.castShadow = true;
    body.receiveShadow = true;
    this.courtyardGroup.add(body);

    // Stone walkway ledge
    const ledge = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(width + 0.28, 0.26, depth + 0.28)),
      this.stoneCapMat,
    );
    ledge.position.set(x, height - 0.06, z);
    ledge.castShadow = true;
    ledge.receiveShadow = true;
    this.courtyardGroup.add(ledge);

    // Repeating battlements/merlons along the top
    const alongX = width >= depth;
    const span = alongX ? width : depth;
    const count = Math.max(1, Math.floor(span / 1.8));
    for (let i = 0; i < count; i++) {
      const off = -span / 2 + (i + 0.5) * (span / count);
      const merlon = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(alongX ? 0.95 : 0.42, 0.62, alongX ? 0.42 : 0.95)),
        this.stoneCapMat,
      );
      merlon.position.set(
        alongX ? x + off : x + (x < 0 ? -depth * 0.35 : depth * 0.35),
        height + 0.34,
        alongX ? z + (z < 0 ? -depth * 0.35 : depth * 0.35) : z + off,
      );
      merlon.castShadow = true;
      this.courtyardGroup.add(merlon);
    }
  }

  private addCornerBastion(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const baseMat = this.makeTiledWallMaterial(2.6, 2.0);
    const arrowMat = this.models.stdMat('kArrowSlit', { color: 0x16191f, roughness: 0.96 });

    // Flared fortified stone plinth skirt
    const skirt = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.62, 2.95, 1.05, 16)), baseMat);
    skirt.position.y = 0.525;
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    g.add(skirt);

    // Tall tapered circular masonry watchtower
    const tower = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.3, 2.6, 3.85, 16)), baseMat);
    tower.position.y = 2.95;
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    // Vertical dark arrow-slit loopholes around the exterior face
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const slit = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 0.72, 0.22)), arrowMat);
      slit.position.set(Math.cos(a) * 2.42, 3.35, Math.sin(a) * 2.42);
      slit.rotation.y = -a + Math.PI / 2;
      g.add(slit);
    }

    // Corbelled stone overhang ring + crenellated battlement walkway
    const corbel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.74, 2.28, 0.45, 12)), this.stoneCapMat);
    corbel.position.y = 4.92;
    g.add(corbel);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const merlon = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.75, 0.48, 0.36)), this.stoneCapMat);
      merlon.position.set(Math.cos(a) * 2.58, 5.26, Math.sin(a) * 2.58);
      merlon.rotation.y = -a + Math.PI / 2;
      merlon.castShadow = true;
      g.add(merlon);
    }

    // Lower curved octagonal terracotta pagoda eave skirt
    const lowerRoof = this.createCurvedPagodaRoof({
      widthX: 6.4,
      depthZ: 6.4,
      height: 0.95,
      sides: 8,
      cornerLift: 0.34,
      mat: this.terraTileMat,
    });
    lowerRoof.position.y = 5.42;
    g.add(lowerRoof);

    // Upper timber watch lantern room with warm lit arched windows
    const lanternRoom = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.48, 1.56, 1.15, 8)), this.crimsonWoodMat);
    lanternRoom.position.y = 6.2;
    lanternRoom.castShadow = true;
    g.add(lanternRoom);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const win = this.createArchedWindow(0.45, 0.52, false);
      win.position.set(Math.cos(a) * 1.48, 6.18, Math.sin(a) * 1.48);
      win.rotation.y = -a + Math.PI / 2;
      g.add(win);
    }

    // Upper steep curved octagonal terracotta pagoda roof + gilded stupa spire
    const upperRoof = this.createCurvedPagodaRoof({
      widthX: 4.5,
      depthZ: 4.5,
      height: 1.85,
      sides: 8,
      cornerLift: 0.28,
      mat: this.terraTileMat,
    });
    upperRoof.position.y = 6.62;
    g.add(upperRoof);

    const spireBase = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), this.goldMatShared);
    spireBase.position.y = 8.55;
    const spire = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.13, 0.72, 8)), this.goldMatShared);
    spire.position.y = 9.02;
    g.add(spireBase, spire);

    // Draped swallowtail royal-blue heraldic banner on the outward-facing facade
    const bannerTex = this.buildBannerTexture('#1c4e99', 'royal');
    const ban = this.createSwallowtailBanner(1.05, 2.25, bannerTex);
    ban.position.set(0, 4.45, z > 0 ? 2.68 : -2.68);
    if (z < 0) ban.rotation.y = Math.PI;
    this.hangingBanners.push({ mesh: ban, dir: z > 0 ? -1 : 1 });
    g.add(ban);

    // Corner flame brazier perched on the inner parapet corner
    const braz = this.createBrazierPedestal();
    braz.scale.setScalar(0.82);
    braz.position.set(x > 0 ? -1.8 : 1.8, 5.05, z > 0 ? -1.8 : 1.8);
    g.add(braz);

    this.courtyardGroup.add(g);
  }

  private buildBorderWallAndBastions(): void {
    const wx = 22.8;
    const wz = 18.0;
    // North continuous wall
    this.addWallSegment(0, -wz, wx * 2, 1.5, 3.4);
    // West & East continuous walls
    this.addWallSegment(-wx, 0, 1.5, wz * 2, 3.4);
    this.addWallSegment(wx, 0, 1.5, wz * 2, 3.4);
    // South wall split around Main Gate opening (width 6.4 gap at center)
    this.addWallSegment(-13.0, wz, 19.6, 1.5, 3.4);
    this.addWallSegment(13.0, wz, 19.6, 1.5, 3.4);

    // Four corner octagonal watch bastions
    this.addCornerBastion(-wx, -wz);
    this.addCornerBastion(wx, -wz);
    this.addCornerBastion(-wx, wz);
    this.addCornerBastion(wx, wz);
  }

  private buildMainGate(): void {
    const g = new THREE.Group();
    g.position.set(0, 0, 18.0);

    const stoneMat = this.makeTiledWallMaterial(1.8, 1.8);
    const arrowMat = this.models.stdMat('kArrowSlit', { color: 0x16191f, roughness: 0.96 });
    const bannerTex = this.buildBannerTexture('#1c4e99', 'royal');

    // Extruded central stone wall with a crisp semicircular arched portal cutout
    const archShape = new THREE.Shape();
    archShape.moveTo(-2.3, 0);
    archShape.lineTo(2.3, 0);
    archShape.lineTo(2.3, 4.9);
    archShape.lineTo(-2.3, 4.9);
    archShape.closePath();
    const archHole = new THREE.Path();
    archHole.moveTo(-1.55, 0);
    archHole.lineTo(-1.55, 2.05);
    archHole.absarc(0, 2.05, 1.55, Math.PI, 0, true);
    archHole.lineTo(1.55, 0);
    archHole.closePath();
    archShape.holes.push(archHole);
    const archGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 2.3,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    archGeo.translate(0, 0, -1.15);
    this.trackGeo(archGeo);
    const archWall = new THREE.Mesh(archGeo, stoneMat);
    archWall.castShadow = true;
    archWall.receiveShadow = true;
    g.add(archWall);

    // Recessed gilded arch ring accent outlining the portal curve
    const archTrim = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(1.58, 0.09, 8, 22, Math.PI)), this.goldMatShared);
    archTrim.position.set(0, 2.05, 1.24);
    g.add(archTrim);

    // Twin tall square stone flanking gatehouse towers
    for (const sx of [-3.15, 3.15]) {
      const skirt = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.75, 0.9, 3.25)), stoneMat);
      skirt.position.set(sx, 0.45, 0);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      const pier = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.45, 4.85, 2.95)), stoneMat);
      pier.position.set(sx, 3.25, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      const cap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.92, 0.36, 3.4)), this.stoneCapMat);
      cap.position.set(sx, 5.72, 0);
      g.add(skirt, pier, cap);

      // Vertical arrow slit on outer tower face
      const slit = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 0.65, 0.14)), arrowMat);
      slit.position.set(sx, 4.25, 1.5);
      g.add(slit);

      // Curved upturned square terracotta pagoda roof on each gatehouse tower
      const pRoof = this.createCurvedPagodaRoof({
        widthX: 3.9,
        depthZ: 4.1,
        height: 1.48,
        sides: 4,
        topRidgeLen: 0.6,
        cornerLift: 0.36,
        mat: this.terraTileMat,
      });
      pRoof.position.set(sx, 5.86, 0);
      g.add(pRoof);

      const pole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6)), this.goldMatShared);
      pole.position.set(sx, 8.05, 0);
      const flag = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.95, 0.45, 0.05)),
        this.models.stdMat('kBannerRed', { color: 0xc92c2c, roughness: 0.72 }),
      );
      flag.position.set(sx + 0.48, 8.6, 0);
      this.bannerFlags.push(flag);
      g.add(pole, flag);

      // Twin draped royal-blue swallowtail banners flanking the gate piers
      const ban = this.createSwallowtailBanner(0.92, 2.2, bannerTex);
      ban.position.set(sx, 4.05, 1.6);
      this.hangingBanners.push({ mesh: ban, dir: -1 });
      g.add(ban);

      const innerBan = this.createSwallowtailBanner(0.72, 1.75, bannerTex);
      innerBan.position.set(sx > 0 ? sx - 1.15 : sx + 1.15, 3.7, 1.56);
      this.hangingBanners.push({ mesh: innerBan, dir: -1 });
      g.add(innerBan);
    }

    // Upper crimson watch chamber & grand sweeping curved terracotta bridge roof
    const upperHall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.0, 1.45, 2.35)), this.crimsonWoodMat);
    upperHall.position.set(0, 5.65, 0);
    upperHall.castShadow = true;
    g.add(upperHall);
    for (const wx of [-1.05, 0, 1.05]) {
      const win = this.createArchedWindow(0.52, 0.62, false);
      win.position.set(wx, 5.62, 1.2);
      g.add(win);
    }

    const bridgeLower = this.createCurvedPagodaRoof({
      widthX: 5.5,
      depthZ: 3.6,
      height: 0.75,
      sides: 4,
      topRidgeLen: 2.2,
      cornerLift: 0.28,
      mat: this.terraTileMat,
    });
    bridgeLower.position.set(0, 4.92, 0);
    g.add(bridgeLower);

    const bridgeUpper = this.createCurvedPagodaRoof({
      widthX: 5.8,
      depthZ: 3.9,
      height: 1.55,
      sides: 4,
      topRidgeLen: 2.6,
      cornerLift: 0.38,
      mat: this.terraTileMat,
    });
    bridgeUpper.position.set(0, 6.28, 0);
    g.add(bridgeUpper);

    // Ornate central gold sun medallion on the gate ridge
    const medallion = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.32, 0)), this.goldMatShared);
    medallion.position.set(0, 8.05, 0);
    g.add(medallion);

    // Recessed heavy arched brass-studded double timber doors with lion ring knockers
    const doors = this.createArchedDoor(3.05, 2.75, 0x5d351d, true);
    doors.position.set(0, 0, 0.25);
    g.add(doors);

    // Twin warm glowing lantern sconces on the gatehouse cheeks
    for (const lx of [-1.95, 1.95]) {
      const l = this.createPaperLantern(0xff9b38);
      l.position.set(lx, 3.05, 1.48);
      g.add(l);
    }

    // Twin detailed seated stone guardian lions flanking the outer causeway
    for (const lx of [-2.45, 2.45]) {
      const lion = this.createLionStatue(1.12);
      lion.position.set(lx, 0, 2.25);
      g.add(lion);
    }

    this.courtyardGroup.add(g);
  }

  private buildCentralCastle(): void {
    const cZ = 0.0;
    const royalBannerTex = this.buildBannerTexture('#1c4e99', 'royal');
    const crimBannerTex = this.buildBannerTexture('#8c1d28', 'summon');
    const flagRedMat = this.models.stdMat('kBannerRed', { color: 0xc92c2c, roughness: 0.65 });

    // 1. Raised circular royal sandstone terrace + grand stepped staircase descending to the Lotus Fountain
    const outerDais = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(3.38, 3.68, 0.28, 28)),
      this.models.stdMat('citTerraceStone', { color: 0xcab892, roughness: 0.84 }),
    );
    outerDais.position.set(0, 0.14, cZ);
    outerDais.receiveShadow = true;
    this.courtyardGroup.add(outerDais);

    const trim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(3.42, 0.085, 8, 32)),
      this.goldMatShared,
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.set(0, 0.28, cZ);
    this.courtyardGroup.add(trim);

    for (let s = 0; s < 4; s++) {
      const stair = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(2.35 + s * 0.18, 0.08, 0.42)),
        this.stoneCapMat,
      );
      stair.position.set(0, 0.24 - s * 0.06, cZ + 3.02 + s * 0.36);
      stair.receiveShadow = true;
      this.courtyardGroup.add(stair);
    }

    // Flanking stone balustrade posts & twin detailed guardian lions framing the Castle entrance
    for (const sx of [-1.88, 1.88]) {
      const gLion = this.createLionStatue(0.95);
      gLion.position.set(sx, 0, cZ + 3.55);
      this.courtyardGroup.add(gLion);
    }

    // 2. Asian Imperial Palace Castle assembly (crimson walls, royal-blue curved roofs, gold trim & banners)
    const palace = new THREE.Group();
    palace.position.y = 0.28;

    // Fortified ashlar stone foundation skirt
    const skirt = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.55, 0.86, 4.45)), this.stoneWallMat);
    skirt.position.y = 0.43;
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    palace.add(skirt);

    const skirtCap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.78, 0.16, 4.68)), this.stoneCapMat);
    skirtCap.position.y = 0.9;
    palace.add(skirtCap);

    // Rich crimson-lacquered main lower palace body + golden pilasters
    const mainBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.1, 1.48, 3.95)), this.crimsonWoodMat);
    mainBody.position.y = 1.66;
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    palace.add(mainBody);

    for (const px of [-2.48, -1.32, 1.32, 2.48]) {
      const pil = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.56, 8)), this.goldMatShared);
      pil.position.set(px, 1.68, 2.0);
      palace.add(pil);
    }

    // Grand gilded arched entrance doorway framing heavy brass-studded timber doors
    const mainDoor = this.createArchedDoor(1.62, 1.52, 0x5d351d, true);
    mainDoor.position.set(0, 0.88, 2.0);
    palace.add(mainDoor);

    // Glowing arched ground-floor windows + warm hanging silk lanterns under the eaves
    for (const wx of [-1.88, 1.88]) {
      const fWin = this.createArchedWindow(0.56, 0.68, false);
      fWin.position.set(wx, 1.68, 2.0);
      palace.add(fWin);
      const lan = this.createPaperLantern(0xff5232);
      lan.position.set(wx, 2.02, 2.48);
      palace.add(lan);
    }
    for (const sx of [-2.58, 2.58]) {
      const sWin = this.createArchedWindow(0.62, 0.72, false);
      sWin.position.set(sx, 1.68, 0.0);
      sWin.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      palace.add(sWin);
    }

    // Draped vertical royal-blue & crimson heraldic banners flanking the main portal
    for (const bx of [-1.22, 1.22]) {
      const ban = this.createSwallowtailBanner(0.68, 1.48, royalBannerTex);
      ban.position.set(bx, 2.34, 2.24);
      this.hangingBanners.push({ mesh: ban, dir: -1 });
      palace.add(ban);
    }

    // Twin projecting corner pagoda turrets flanking the grand palace facade
    for (const tx of [-2.68, 2.68]) {
      const tBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.42, 1.58, 1.52)), this.stoneWallMat);
      tBase.position.set(tx, 0.79, 1.42);
      tBase.castShadow = true;
      tBase.receiveShadow = true;
      const tRoom = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.26, 1.25, 1.32)), this.crimsonWoodMat);
      tRoom.position.set(tx, 2.18, 1.42);
      tRoom.castShadow = true;
      const tWin = this.createArchedWindow(0.4, 0.52, false);
      tWin.position.set(tx, 2.16, 2.1);
      const tRoof = this.createCurvedPagodaRoof({
        widthX: 2.35,
        depthZ: 2.35,
        height: 1.05,
        sides: 4,
        topRidgeLen: 0.25,
        cornerLift: 0.34,
        mat: this.blueTileMat,
      });
      tRoof.position.set(tx, 2.75, 1.42);
      const tBan = this.createSwallowtailBanner(0.56, 1.28, crimBannerTex);
      tBan.position.set(tx, 1.65, 2.26);
      this.hangingBanners.push({ mesh: tBan, dir: -1 });
      const tPole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 1.45, 6)), this.goldMatShared);
      tPole.position.set(tx, 4.3, 1.42);
      const tFlag = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.76, 0.38, 0.04)), flagRedMat);
      tFlag.position.set(tx + (tx > 0 ? 0.36 : -0.36), 4.78, 1.42);
      this.bannerFlags.push(tFlag);
      palace.add(tBase, tRoom, tWin, tRoof, tBan, tPole, tFlag);
    }

    // Tier 1: Massive sweeping curved upturned royal-blue imperial hall roof
    const tier1Roof = this.createCurvedPagodaRoof({
      widthX: 6.45,
      depthZ: 5.15,
      height: 1.22,
      sides: 4,
      topRidgeLen: 2.45,
      cornerLift: 0.42,
      mat: this.blueTileMat,
    });
    tier1Roof.position.y = 2.36;
    palace.add(tier1Roof);

    // Tier 2: Upper imperial council chamber with glowing arched windows & golden corner posts
    const tier2Body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.65, 1.24, 2.95)), this.crimsonWoodMat);
    tier2Body.position.y = 3.82;
    tier2Body.castShadow = true;
    palace.add(tier2Body);
    for (const wx of [-1.05, 0, 1.05]) {
      const w2 = this.createArchedWindow(0.48, 0.62, false);
      w2.position.set(wx, 3.82, 1.5);
      palace.add(w2);
    }
    for (const sx of [-1.85, 1.85]) {
      const ws2 = this.createArchedWindow(0.48, 0.58, false);
      ws2.position.set(sx, 3.82, 0);
      ws2.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      palace.add(ws2);
    }

    const tier2Roof = this.createCurvedPagodaRoof({
      widthX: 4.95,
      depthZ: 4.05,
      height: 1.15,
      sides: 4,
      topRidgeLen: 1.65,
      cornerLift: 0.38,
      mat: this.blueTileMat,
    });
    tier2Roof.position.y = 4.38;
    palace.add(tier2Roof);

    // Tier 3: Soaring crown keep lantern chamber + steep top pagoda roof + tall gilded stupa spire
    const tier3Body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.25, 1.02, 1.95)), this.ivoryStuccoMat);
    tier3Body.position.y = 5.66;
    tier3Body.castShadow = true;
    palace.add(tier3Body);
    for (const wx of [-0.52, 0.52]) {
      const w3 = this.createArchedWindow(0.36, 0.48, true);
      w3.position.set(wx, 5.66, 1.0);
      palace.add(w3);
    }

    const tier3Roof = this.createCurvedPagodaRoof({
      widthX: 3.45,
      depthZ: 3.0,
      height: 1.38,
      sides: 4,
      topRidgeLen: 0.92,
      cornerLift: 0.38,
      mat: this.blueTileMat,
    });
    tier3Roof.position.y = 6.12;
    palace.add(tier3Roof);

    // Multi-tier gilded imperial stupa spire finial crowning the summit
    const spireBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 0.3, 8)), this.goldMatShared);
    spireBase.position.y = 7.62;
    const spireOrb = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.26, 10, 8)), this.goldMatShared);
    spireOrb.position.y = 7.98;
    const spirePin = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.14, 0.96, 8)), this.goldMatShared);
    spirePin.position.y = 8.58;
    palace.add(spireBase, spireOrb, spirePin);

    this.castleMount.position.set(0, 0, cZ);
    this.centralCitadel = palace;
    this.castleMount.add(palace);
    this.courtyardGroup.add(this.castleMount);
  }

  private buildResearchLab(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const cyanGlow = this.models.stdMat('kLabGlow', {
      color: 0x7ef3ff,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.2,
      roughness: 0.12,
      metalness: 0.25,
    });
    const orbHaloMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    }));

    // Raised octagonal carved marble dais with front steps
    const dais = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.15, 2.38, 0.34, 8)), this.stoneCapMat);
    dais.position.y = 0.17;
    dais.receiveShadow = true;
    const daisTrim = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(2.18, 0.06, 6, 8)), this.goldMatShared);
    daisTrim.rotation.x = Math.PI / 2;
    daisTrim.rotation.z = Math.PI / 8;
    daisTrim.position.y = 0.34;
    const step = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.4, 0.18, 0.5)), this.stoneCapMat);
    step.position.set(0, 0.09, 2.28);
    g.add(dais, daisTrim, step);

    // Lower circular ivory stucco observatory rotunda with pilasters & glowing cyan arched windows
    const hall = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.58, 1.72, 1.75, 16)), this.ivoryStuccoMat);
    hall.position.y = 1.22;
    hall.castShadow = true;
    hall.receiveShadow = true;
    g.add(hall);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pil = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 1.78, 6)), this.goldMatShared);
      pil.position.set(Math.cos(a) * 1.66, 1.22, Math.sin(a) * 1.66);
      g.add(pil);
      if (i !== 2) {
        // Skip front south angle where door sits
        const wa = a + Math.PI / 8;
        const win = this.createArchedWindow(0.46, 0.72, true);
        win.position.set(Math.cos(wa) * 1.63, 1.28, Math.sin(wa) * 1.63);
        win.rotation.y = -wa + Math.PI / 2;
        g.add(win);
      }
    }

    // Ornate arched wooden laboratory doorway facing courtyard
    const door = this.createArchedDoor(0.95, 1.18, 0x3b4d63, true);
    door.position.set(0, 0.34, 1.64);
    g.add(door);

    // Sweeping octagonal royal-blue curved pagoda eave skirt with gold hip ridges
    const eave = this.createCurvedPagodaRoof({
      widthX: 4.55,
      depthZ: 4.55,
      height: 0.92,
      sides: 8,
      cornerLift: 0.32,
      mat: this.blueTileMat,
    });
    eave.position.y = 2.02;
    g.add(eave);

    // Upper glowing arcane collar + curved blue glass dome ribs cradling the sphere
    const collar = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.18, 1.28, 0.45, 12)), this.ivoryStuccoMat);
    collar.position.y = 2.75;
    const goldBand = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(1.22, 0.065, 8, 24)), this.goldMatShared);
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 2.98;
    g.add(collar, goldBand);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      const rib = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(1.12, 0.055, 8, 20, Math.PI)), this.goldMatShared);
      rib.position.y = 2.98;
      rib.rotation.y = a;
      g.add(rib);
    }

    // Subtle translucent cyan energy halo ring around the floating arcane core
    const energyRing = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.95, 1.12, 28)), orbHaloMat);
    energyRing.rotation.x = -Math.PI / 2;
    energyRing.position.y = 3.04;
    g.add(energyRing);

    // Spinning golden astrolabe rings & large radiant cyan crystal orb
    this.astrolabeOuter = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.92, 0.062, 8, 28)), this.goldMatShared);
    this.astrolabeOuter.position.y = 3.85;
    g.add(this.astrolabeOuter);

    this.astrolabeInner = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.64, 0.05, 8, 24)), this.goldMatShared);
    this.astrolabeInner.position.y = 3.85;
    g.add(this.astrolabeInner);

    this.labPrism = new THREE.Mesh(this.trackGeo(new THREE.IcosahedronGeometry(0.42, 1)), cyanGlow);
    this.labPrism.position.y = 3.85;
    g.add(this.labPrism);

    // Flanking pink cherry blossom shrubs matching reference Research Lab garden
    const bL = this.createBlossomShrub(0xf472b6, 0.92);
    bL.position.set(-2.05, 0, 1.25);
    const bR = this.createBlossomShrub(0xf9a8d4, 0.85);
    bR.position.set(2.05, 0, 1.1);
    const bBack = this.createBlossomShrub(0xf472b6, 0.78);
    bBack.position.set(-1.95, 0, -1.35);
    g.add(bL, bR, bBack);

    return g;
  }

  private buildSummonHouse(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const sumBanTex = this.buildBannerTexture('#6b21a8', 'summon');
    const goldCrysMat = this.models.stdMat('kSummonGlow', {
      color: 0xffe45e,
      emissive: 0xd97706,
      emissiveIntensity: 1.2,
      roughness: 0.14,
      metalness: 0.35,
    });

    // Raised stone terrace plinth with front steps & golden corner bollards
    const plinth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.1, 0.42, 3.8)), this.stoneCapMat);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    const step = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.75, 0.21, 0.56)), this.stoneCapMat);
    step.position.set(0, 0.105, 2.08);
    g.add(plinth, step);

    // Rich crimson-lacquered main palace hall walls
    const hall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.35, 2.05, 2.85)), this.crimsonWoodMat);
    hall.position.y = 1.44;
    hall.castShadow = true;
    hall.receiveShadow = true;
    g.add(hall);

    // Heavy gilded palace columns across the facade
    for (const px of [-1.62, -0.78, 0.78, 1.62]) {
      const col = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.15, 8)), this.goldMatShared);
      col.position.set(px, 1.48, 1.46);
      col.castShadow = true;
      g.add(col);
    }

    // Ornate glowing windows on side walls
    for (const sx of [-1.69, 1.69]) {
      const w = this.createArchedWindow(0.58, 0.78, false);
      w.position.set(sx, 1.5, 0.1);
      w.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(w);
    }

    // Grand golden entrance archway framing the floating glowing treasure chest
    const portalArch = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.75, 0.11, 8, 20, Math.PI)), this.goldMatShared);
    portalArch.position.set(0, 1.4, 1.48);
    const portalDark = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.38, 1.55, 0.22)),
      this.models.stdMat('kPortalRecess', { color: 0x2a0f18, roughness: 0.9 }),
    );
    portalDark.position.set(0, 1.18, 1.38);
    g.add(portalArch, portalDark);

    // Lower wide curved upturned crimson-magenta pagoda roof with heavy gold hip ribs
    const r1 = this.createCurvedPagodaRoof({
      widthX: 5.1,
      depthZ: 4.5,
      height: 1.05,
      sides: 4,
      topRidgeLen: 1.5,
      cornerLift: 0.38,
      mat: this.crimsonTileMat,
    });
    r1.position.y = 2.42;
    g.add(r1);

    // Upper crimson clerestory lantern chamber
    const upperHall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.35, 0.88, 2.05)), this.crimsonWoodMat);
    upperHall.position.y = 3.32;
    upperHall.castShadow = true;
    g.add(upperHall);

    // Upper curved upturned crimson pagoda roof
    const r2 = this.createCurvedPagodaRoof({
      widthX: 3.65,
      depthZ: 3.15,
      height: 0.95,
      sides: 4,
      topRidgeLen: 0.95,
      cornerLift: 0.32,
      mat: this.crimsonTileMat,
    });
    r2.position.y = 3.72;
    g.add(r2);

    // Golden lotus petal cradle crowning the roof ridge + towering glowing golden diamond crystal!
    const cradle = new THREE.Group();
    cradle.position.y = 4.68;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pet = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.18, 0.48, 5)), this.goldMatShared);
      pet.position.set(Math.cos(a) * 0.34, 0.14, Math.sin(a) * 0.34);
      pet.rotation.z = -Math.cos(a) * 0.58;
      pet.rotation.x = Math.sin(a) * 0.58;
      cradle.add(pet);
    }
    g.add(cradle);

    this.summonCrystalCrown = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.58, 0)), goldCrysMat);
    this.summonCrystalCrown.scale.set(0.76, 1.55, 0.76);
    this.summonCrystalCrown.position.y = 5.42;
    g.add(this.summonCrystalCrown);

    // Three draped purple-and-gold swallowtail summon banners (center hero + twin sides)
    const midBan = this.createSwallowtailBanner(0.86, 1.48, sumBanTex);
    midBan.position.set(0, 3.05, 1.82);
    this.hangingBanners.push({ mesh: midBan, dir: -1 });
    g.add(midBan);
    for (const sx of [-1.26, 1.26]) {
      const sideBan = this.createSwallowtailBanner(0.54, 1.05, sumBanTex);
      sideBan.position.set(sx, 2.38, 1.62);
      this.hangingBanners.push({ mesh: sideBan, dir: -1 });
      g.add(sideBan);
    }

    // Warm silk hanging paper lanterns under the main eaves
    for (const lx of [-2.05, 2.05]) {
      const lan = this.createPaperLantern(0xff5a2c);
      lan.position.set(lx, 2.15, 1.82);
      g.add(lan);
    }

    // Floating enchanted treasure chest visible inside the open golden entrance
    this.summonChest = new THREE.Group();
    this.summonChest.position.set(0, 1.15, 1.56);
    const chestBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.82, 0.48, 0.56)), this.timberDarkMat);
    const chestBand = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.86, 0.12, 0.6)), this.goldMatShared);
    chestBand.position.y = 0.06;
    const chestGem = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.15, 0)), goldCrysMat);
    chestGem.position.set(0, 0.08, 0.31);
    this.summonChest.add(chestBody, chestBand, chestGem);
    g.add(this.summonChest);

    return g;
  }

  private buildHospital(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const crossRed = this.models.stdMat('kHospCrossRed', {
      color: 0xe02626,
      emissive: 0x821010,
      emissiveIntensity: 0.4,
      roughness: 0.36,
    });
    const whiteFrame = this.models.stdMat('kHospWhite', { color: 0xfbf9f4, roughness: 0.65 });

    // Wide stepped stone plinth
    const plinth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.2, 0.34, 3.2)), this.stoneCapMat);
    plinth.position.y = 0.17;
    plinth.receiveShadow = true;
    const step = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.5, 0.17, 0.48)), this.stoneCapMat);
    step.position.set(0, 0.085, 1.72);
    g.add(plinth, step);

    // Main central ivory-stucco & timber-framed two-story infirmary hall
    const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.65, 2.15, 2.45)), this.ivoryStuccoMat);
    body.position.y = 1.41;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Timber framing corner posts & mid floor band
    const midTrim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.74, 0.12, 2.54)), this.crimsonWoodMat);
    midTrim.position.y = 1.42;
    g.add(midTrim);
    for (const cx of [-1.32, 1.32]) {
      for (const cz of [-1.22, 1.22]) {
        const post = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 2.2, 0.14)), this.crimsonWoodMat);
        post.position.set(cx, 1.42, cz);
        g.add(post);
      }
    }

    // Twin lower flanking ward wings matching reference Hospital silhouette
    for (const sx of [-1.62, 1.62]) {
      const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.0, 1.38, 2.05)), this.ivoryStuccoMat);
      wing.position.set(sx, 1.03, -0.05);
      wing.castShadow = true;
      wing.receiveShadow = true;
      const wingRoof = this.createCurvedPagodaRoof({
        widthX: 1.55,
        depthZ: 2.55,
        height: 0.72,
        sides: 4,
        topRidgeLen: 0.35,
        cornerLift: 0.18,
        mat: this.terraTileMat,
      });
      wingRoof.position.set(sx, 1.72, -0.05);
      const wWin = this.createArchedWindow(0.42, 0.52, false);
      wWin.position.set(sx, 1.05, 1.02);
      g.add(wing, wingRoof, wWin);
    }

    // Main sweeping curved terracotta pagoda roof with gold ridge
    const mainRoof = this.createCurvedPagodaRoof({
      widthX: 3.65,
      depthZ: 3.25,
      height: 1.28,
      sides: 4,
      topRidgeLen: 1.45,
      cornerLift: 0.28,
      mat: this.terraTileMat,
    });
    mainRoof.position.y = 2.48;
    g.add(mainRoof);

    // Bold bright white arched front dormer gable carrying a crisp sculpted 3D Red Cross
    const gable = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.26, 0.96, 0.52)), whiteFrame);
    gable.position.set(0, 2.66, 1.08);
    const gablePeak = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.95, 0.52, 4)), this.terraTileMat);
    gablePeak.position.set(0, 3.38, 1.08);
    gablePeak.rotation.y = Math.PI / 4;
    gablePeak.scale.set(1.18, 1, 0.65);
    const cV = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.68, 0.14)), crossRed);
    cV.position.set(0, 2.66, 1.38);
    const cH = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.24, 0.14)), crossRed);
    cH.position.set(0, 2.66, 1.38);
    g.add(gable, gablePeak, cV, cH);

    // Warm arched infirmary doorway + flanking glowing ground windows
    const door = this.createArchedDoor(0.86, 1.1, 0x7c2d23, false);
    door.position.set(0, 0.34, 1.24);
    g.add(door);
    for (const wx of [-0.88, 0.88]) {
      const wTop = this.createArchedWindow(0.38, 0.44, false);
      wTop.position.set(wx, 1.9, 1.25);
      g.add(wTop);
    }

    // Medicinal flower shrubs framing the front steps
    const hL = this.createBlossomShrub(0x4ade80, 0.55);
    hL.position.set(-1.35, 0, 1.48);
    const hR = this.createBlossomShrub(0xf472b6, 0.55);
    hR.position.set(1.35, 0, 1.48);
    g.add(hL, hR);

    return g;
  }

  private buildAllianceHall(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const crestTex = this.buildBannerTexture('#1c4e99', 'alliance');
    const crestMat = this.trackMat(new THREE.MeshStandardMaterial({ map: crestTex, roughness: 0.45, side: THREE.DoubleSide }));

    // Wide grand stone terrace plinth with front stairs & balustrades
    const plinth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.6, 0.4, 3.6)), this.stoneCapMat);
    plinth.position.y = 0.2;
    plinth.receiveShadow = true;
    const step = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 0.2, 0.55)), this.stoneCapMat);
    step.position.set(0, 0.1, 1.98);
    g.add(plinth, step);

    // Balustrade segments flanking front staircase
    for (const bx of [-1.62, 1.62]) {
      const bal = this.createBalustrade(1.2, true);
      bal.position.set(bx, 0.4, 1.72);
      g.add(bal);
    }

    // Central grand two-story hall
    const hall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.1, 2.4, 2.65)), this.stoneWallMat);
    hall.position.y = 1.6;
    hall.castShadow = true;
    hall.receiveShadow = true;
    g.add(hall);

    // Twin projecting side wing towers giving the iconic wide Alliance Citadel silhouette
    for (const sx of [-1.75, 1.75]) {
      const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.15, 2.05, 2.2)), this.stoneWallMat);
      wing.position.set(sx, 1.42, 0.15);
      wing.castShadow = true;
      const wRoof = this.createCurvedPagodaRoof({
        widthX: 1.95,
        depthZ: 2.9,
        height: 0.88,
        sides: 4,
        topRidgeLen: 0.35,
        cornerLift: 0.26,
        mat: this.blueTileMat,
      });
      wRoof.position.set(sx, 2.44, 0.15);
      const wWin = this.createArchedWindow(0.4, 0.58, false);
      wWin.position.set(sx, 1.5, 1.28);
      g.add(wing, wRoof, wWin);
    }

    // Lower grand curved royal-blue pagoda roof spanning the main hall
    const roof1 = this.createCurvedPagodaRoof({
      widthX: 4.35,
      depthZ: 3.65,
      height: 1.05,
      sides: 4,
      topRidgeLen: 1.6,
      cornerLift: 0.34,
      mat: this.blueTileMat,
    });
    roof1.position.y = 2.75;
    g.add(roof1);

    // Second-story guild council clerestory with glowing arched windows
    const upper = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.25, 0.82, 1.95)), this.ivoryStuccoMat);
    upper.position.y = 3.68;
    upper.castShadow = true;
    g.add(upper);

    // Upper curved upturned royal-blue pagoda crown roof
    const roof2 = this.createCurvedPagodaRoof({
      widthX: 3.25,
      depthZ: 2.75,
      height: 0.96,
      sides: 4,
      topRidgeLen: 1.0,
      cornerLift: 0.3,
      mat: this.blueTileMat,
    });
    roof2.position.y = 4.05;
    g.add(roof2);

    // Prominent sculpted gold-rimmed royal-blue shield crest with golden clasped hands
    const shieldFrame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.36, 1.68, 0.18)), this.goldMatShared);
    shieldFrame.position.set(0, 1.78, 1.38);
    const shieldFace = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1.22, 1.56)), crestMat);
    shieldFace.position.set(0, 1.78, 1.49);
    g.add(shieldFrame, shieldFace);

    // Flanking gilded banner poles with royal-blue flags + twin detailed stone lions
    for (const sx of [-1.72, 1.72]) {
      const pole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 2.75, 6)), this.goldMatShared);
      pole.position.set(sx, 1.78, 1.65);
      const flag = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.55, 0.92, 0.05)), crestMat);
      flag.position.set(sx, 2.55, 1.69);
      this.bannerFlags.push(flag);
      g.add(pole, flag);

      const lion = this.createLionStatue(0.7);
      lion.position.set(sx * 0.78, 0.4, 1.52);
      g.add(lion);
    }

    this.allianceBrazier = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.28, 12, 10)),
      this.models.stdMat('kSapphireGlow', {
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 1.1,
        roughness: 0.18,
      }),
    );
    this.allianceBrazier.position.set(0, 5.26, 0);
    g.add(this.allianceBrazier);

    return g;
  }

  private buildFountainWaterfallTexture(): THREE.CanvasTexture {
    const can = document.createElement('canvas');
    can.width = 64;
    can.height = 128;
    const ctx = can.getContext('2d')!;
    // Translucent cyan water body
    ctx.fillStyle = 'rgba(135, 224, 248, 0.72)';
    ctx.fillRect(0, 0, 64, 128);
    // Vertical flowing white foam streaks that scroll downward via offset.y
    const streaks = [
      [8, 12, 6, 44], [24, 48, 7, 52], [40, 8, 6, 38], [52, 66, 5, 42],
      [16, 92, 6, 30], [34, 96, 8, 28], [48, 24, 5, 28],
    ];
    for (const [sx, sy, sw, sh] of streaks) {
      const grad = ctx.createLinearGradient(0, sy, 0, sy + sh);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(244,253,255,0.92)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx, sy, sw, sh);
    }
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    this.texturesToDispose.push(tex);
    return tex;
  }

  private buildWaterFountain(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const sandstoneRim = this.models.stdMat('ftnApronRim', { color: 0xcfaa68, roughness: 0.78, metalness: 0.08 });
    const sandstoneTop = this.models.stdMat('ftnApronTop', { color: 0xe3d5b7, roughness: 0.84, metalness: 0.02 });
    const marbleLight = this.models.stdMat('ftnMarble', { color: 0xe6e1d6, roughness: 0.68, metalness: 0.06 });
    const marbleShade = this.models.stdMat('ftnMarbleShade', { color: 0xc9c2b4, roughness: 0.76, metalness: 0.05 });
    const goldMat = this.models.stdMat('kGold', { color: 0xf0c252, metalness: 0.85, roughness: 0.24 });
    const leafMat = this.models.stdMat('ftnLilyPad', { color: 0x4ca64a, roughness: 0.62, side: THREE.DoubleSide });
    const petalOuterMat = this.models.stdMat('ftnLotusPink', { color: 0xf4a4b8, roughness: 0.45 });
    const petalInnerMat = this.models.stdMat('ftnLotusCream', { color: 0xffe4ec, roughness: 0.4 });
    const lotusCoreMat = this.models.stdMat('ftnLotusGold', { color: 0xf5c542, roughness: 0.5 });

    // 1. Circular warm sandstone paver apron with beveled tan curb rim
    const apronRim = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.38, 2.46, 0.12, 24)), sandstoneRim);
    apronRim.position.y = 0.06;
    apronRim.receiveShadow = true;
    const apronRing = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.18, 2.22, 0.13, 24)), sandstoneTop);
    apronRing.position.y = 0.07;
    apronRing.receiveShadow = true;
    g.add(apronRim, apronRing);

    // Radial paver joint grooves on the sandstone apron
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const seam = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.03, 0.02, 0.46)),
        sandstoneRim,
      );
      seam.position.set(Math.cos(a) * 1.98, 0.135, Math.sin(a) * 1.98);
      seam.rotation.y = -a + Math.PI / 2;
      g.add(seam);
    }

    // 2. Carved 12-sided pale-limestone basin with recessed relief wall panels & beveled coping lip
    const sides = 12;
    const outerR = 1.82;
    const basinFloor = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(outerR - 0.16, outerR - 0.14, 0.24, sides)), marbleShade);
    basinFloor.position.y = 0.2;
    g.add(basinFloor);

    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2 + Math.PI / sides;
      const wallSegW = 2 * outerR * Math.sin(Math.PI / sides) + 0.04;
      const seg = new THREE.Group();
      seg.position.set(Math.cos(ang) * (outerR - 0.14), 0.13, Math.sin(ang) * (outerR - 0.14));
      seg.rotation.y = -ang + Math.PI / 2;

      const wall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(wallSegW, 0.54, 0.28)), marbleLight);
      wall.position.y = 0.27;
      wall.castShadow = true;
      wall.receiveShadow = true;
      const lip = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(wallSegW + 0.06, 0.12, 0.38)), marbleLight);
      lip.position.y = 0.58;
      lip.castShadow = true;
      lip.receiveShadow = true;
      const relief = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(wallSegW * 0.66, 0.28, 0.06)), marbleShade);
      relief.position.set(0, 0.28, 0.14);
      const reliefInner = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(wallSegW * 0.42, 0.14, 0.05)), marbleLight);
      reliefInner.position.set(0, 0.28, 0.16);
      seg.add(wall, lip, relief, reliefInner);
      g.add(seg);
    }

    // 3. Bright cerulean sky-blue shimmering water pool
    this.fountainSurface = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.62, 1.62, 0.08, 24)),
      this.trackMat(new THREE.MeshStandardMaterial({
        color: 0x5dc1e0,
        emissive: 0x0c6e94,
        emissiveIntensity: 0.28,
        roughness: 0.1,
        metalness: 0.28,
        transparent: true,
        opacity: 0.88,
      })),
    );
    this.fountainSurface.position.y = 0.55;
    g.add(this.fountainSurface);

    // 4. Sculpted Central Pedestal & Two-Tier Blooming Lotus Stone Bowls
    const pedBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.46, 0.58, 0.36, 12)), marbleShade);
    pedBase.position.y = 0.6;
    const pedStem = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 0.86, 12)), marbleLight);
    pedStem.position.y = 1.04;
    pedStem.castShadow = true;
    g.add(pedBase, pedStem);

    // Lower wide fluted petal bowl
    const lowerBowlCore = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.76, 0.34, 0.34, 12)), marbleLight);
    lowerBowlCore.position.y = 1.32;
    lowerBowlCore.castShadow = true;
    g.add(lowerBowlCore);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const petal = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.32, 8, 6)), marbleLight);
      petal.scale.set(0.88, 0.42, 1.32);
      petal.position.set(Math.cos(a) * 0.52, 1.36, Math.sin(a) * 0.52);
      petal.rotation.y = -a + Math.PI / 2;
      petal.rotation.x = 0.38;
      petal.castShadow = true;
      g.add(petal);
    }

    // Upper scalloped smaller lotus bowl
    const upperBowl = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.56, 0.24, 0.28, 10)), marbleShade);
    upperBowl.position.y = 1.62;
    upperBowl.castShadow = true;
    g.add(upperBowl);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const uPetal = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.22, 8, 6)), marbleLight);
      uPetal.scale.set(0.85, 0.4, 1.25);
      uPetal.position.set(Math.cos(a) * 0.38, 1.66, Math.sin(a) * 0.38);
      uPetal.rotation.y = -a + Math.PI / 2;
      uPetal.rotation.x = 0.48;
      g.add(uPetal);
    }

    // Upper inner water dish & golden-bronze fountain nozzle
    const upperWater = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x7ce0f5, transparent: true, opacity: 0.85 })),
    );
    upperWater.position.y = 1.75;
    const goldSpout = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.13, 0.24, 8)), goldMat);
    goldSpout.position.y = 1.82;
    g.add(upperWater, goldSpout);

    // 5. Four Lush Curved Cascading Water Curtains with Scrolling Foam Texture
    this.fountainWaterfallTex = this.buildFountainWaterfallTexture();
    const cascadeMat = this.trackMat(new THREE.MeshBasicMaterial({
      map: this.fountainWaterfallTex,
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));

    this.fountainSplashes = [];
    this.fountainRipples = [];
    const impactAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    const foamMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf4fdff, transparent: true, opacity: 0.88 }));

    for (let i = 0; i < impactAngles.length; i++) {
      const ang = impactAngles[i];
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);

      // Build a wide curved ribbon sheet pouring gracefully out of the lotus bowl into the pool
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cos * 0.38, 1.74, sin * 0.38),
        new THREE.Vector3(cos * 0.76, 1.62, sin * 0.76),
        new THREE.Vector3(cos * 1.02, 1.15, sin * 1.02),
        new THREE.Vector3(cos * 1.14, 0.56, sin * 1.14),
      ]);
      const segs = 12;
      const pts = curve.getPoints(segs);
      const ribbonGeo = new THREE.BufferGeometry();
      const verts: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const sideX = -sin;
      const sideZ = cos;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const p = pts[s];
        const halfW = 0.14 + t * 0.16; // widens gracefully as water falls
        verts.push(p.x - sideX * halfW, p.y, p.z - sideZ * halfW);
        verts.push(p.x + sideX * halfW, p.y, p.z + sideZ * halfW);
        uvs.push(0, t);
        uvs.push(1, t);
        if (s < segs) {
          const base = s * 2;
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }
      ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      ribbonGeo.setIndex(indices);
      ribbonGeo.computeVertexNormals();
      this.trackGeo(ribbonGeo);
      const ribbon = new THREE.Mesh(ribbonGeo, cascadeMat);
      g.add(ribbon);

      // Splash foam cluster where the curtain strikes the water pool
      const splashGrp = new THREE.Group();
      splashGrp.position.set(cos * 1.14, 0.6, sin * 1.14);
      for (let k = 0; k < 5; k++) {
        const a2 = (k / 5) * Math.PI * 2;
        const puff = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.08 + (k % 2) * 0.04, 6, 6)), foamMat);
        puff.position.set(Math.cos(a2) * 0.12, (k % 2) * 0.06, Math.sin(a2) * 0.12);
        splashGrp.add(puff);
      }
      this.fountainSplashes.push(splashGrp);
      g.add(splashGrp);

      // Concentric expanding ripple ring anchored at each cascade impact
      const rip = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(0.18, 0.25, 20)),
        this.trackMat(new THREE.MeshBasicMaterial({ color: 0xebfbff, transparent: true, opacity: 0.62, side: THREE.DoubleSide })),
      );
      rip.rotation.x = -Math.PI / 2;
      rip.position.set(cos * 1.14, 0.6, sin * 1.14);
      this.fountainRipples.push(rip);
      g.add(rip);
    }

    // Center bonus ripple ring
    const centerRip = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.38, 0.44, 24)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f9ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide })),
    );
    centerRip.rotation.x = -Math.PI / 2;
    centerRip.position.y = 0.595;
    this.fountainRipples.push(centerRip);
    g.add(centerRip);

    // 6. Central Pulsing Vertical Upward Water Jet Plume
    this.fountainJetPlume = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.14, 0.06, 0.72, 10, 1, true)),
      this.trackMat(new THREE.MeshBasicMaterial({
        map: this.fountainWaterfallTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })),
    );
    this.fountainJetPlume.position.y = 2.18;
    g.add(this.fountainJetPlume);

    // 7. Animated Droplets (14 central jet spray beads + 34 four-way cascade droplets)
    const dropGeo = this.trackGeo(new THREE.SphereGeometry(0.052, 6, 6));
    const dropMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf0fcff, transparent: true, opacity: 0.88 }));
    this.fountainDrops = [];
    for (let i = 0; i < 48; i++) {
      const isJet = i < 14;
      const dm = new THREE.Mesh(dropGeo, dropMat);
      this.fountainDrops.push({
        angle: isJet
          ? (i / 14) * Math.PI * 2
          : impactAngles[i % 4] + ((Math.floor(i / 4) % 3) - 1) * 0.16,
        phase: (i * 0.17) % 1,
        speed: isJet ? 1.35 + (i % 4) * 0.18 : 1.05 + (i % 5) * 0.14,
        isJet,
        mesh: dm,
      });
      g.add(dm);
    }

    // 8. Floating Emerald Lily Pads & Sculpted Pink-and-Cream Lotus Flowers
    this.fountainFlora = [];
    const padSpots: Array<[number, number, number, boolean]> = [
      [0.2, 1.18, 0.24, true],
      [0.86, 0.92, 0.22, true],
      [-0.75, 1.05, 0.21, true],
      [-1.18, -0.35, 0.23, false],
      [1.18, -0.45, 0.2, false],
    ];
    padSpots.forEach(([px, pz, rad, hasFlower], idx) => {
      const fg = new THREE.Group();
      fg.position.set(px, 0.605, pz);
      const pad = new THREE.Mesh(
        this.trackGeo(new THREE.CircleGeometry(rad, 14, 0.2, Math.PI * 2 - 0.42)),
        leafMat,
      );
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = idx * 1.4;
      fg.add(pad);

      if (hasFlower) {
        const flower = new THREE.Group();
        flower.position.y = 0.04;
        for (let p = 0; p < 6; p++) {
          const pa = (p / 6) * Math.PI * 2;
          const pet = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.085, 6, 5)), petalOuterMat);
          pet.scale.set(0.75, 0.45, 1.4);
          pet.position.set(Math.cos(pa) * 0.09, 0.03, Math.sin(pa) * 0.09);
          pet.rotation.y = -pa + Math.PI / 2;
          pet.rotation.x = -0.35;
          flower.add(pet);
        }
        for (let p = 0; p < 4; p++) {
          const pa = (p / 4) * Math.PI * 2 + 0.4;
          const pet = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.065, 6, 5)), petalInnerMat);
          pet.scale.set(0.75, 0.6, 1.2);
          pet.position.set(Math.cos(pa) * 0.05, 0.075, Math.sin(pa) * 0.05);
          pet.rotation.y = -pa + Math.PI / 2;
          pet.rotation.x = -0.6;
          flower.add(pet);
        }
        const core = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.045, 6, 6)), lotusCoreMat);
        core.position.y = 0.09;
        flower.add(core);
        fg.add(flower);
      }

      this.fountainFlora.push({ obj: fg, baseY: 0.605, baseRotZ: idx * 0.5, phase: idx * 1.25 });
      g.add(fg);
    });

    return g;
  }

  private buildStorageHouse(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const woodMat = this.timberDarkMat;
    const crateMat = this.models.stdMat('kCrate', { color: 0xa26c3b, roughness: 0.86 });
    const sackMat = this.models.stdMat('kSack', { color: 0xcab082, roughness: 0.92 });
    const blueBaleMat = this.models.stdMat('kBlueBale', { color: 0x2c64a8, roughness: 0.85 });

    const plinth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.8, 0.32, 3.2)), this.stoneCapMat);
    plinth.position.y = 0.16;
    plinth.receiveShadow = true;
    g.add(plinth);

    const vault = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.9, 1.9, 2.35)), this.stoneWallMat);
    vault.position.y = 1.26;
    vault.castShadow = true;
    vault.receiveShadow = true;
    g.add(vault);

    // Timber corner beams framing the royal vault warehouse
    for (const cx of [-1.45, 1.45]) {
      for (const cz of [-1.17, 1.17]) {
        const post = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 1.96, 0.18)), woodMat);
        post.position.set(cx, 1.28, cz);
        g.add(post);
      }
    }

    // Sweeping curved upturned royal-blue hipped roof with gold ridge bar & dormer
    const roof = this.createCurvedPagodaRoof({
      widthX: 3.95,
      depthZ: 3.35,
      height: 1.38,
      sides: 4,
      topRidgeLen: 1.35,
      cornerLift: 0.3,
      mat: this.blueTileMat,
    });
    roof.position.y = 2.18;
    g.add(roof);

    // Cute front peaked dormer gable housing a high loft hatch
    const dormer = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.92, 0.56, 0.55)), this.ivoryStuccoMat);
    dormer.position.set(0, 2.58, 0.92);
    const dormerRoof = this.createCurvedPagodaRoof({
      widthX: 1.25,
      depthZ: 0.95,
      height: 0.42,
      sides: 4,
      topRidgeLen: 0.18,
      cornerLift: 0.12,
      mat: this.blueTileMat,
      addCornerFinials: false,
    });
    dormerRoof.position.set(0, 2.86, 0.92);
    const loftWin = this.createArchedWindow(0.32, 0.32, false);
    loftWin.position.set(0, 2.55, 1.21);
    g.add(dormer, dormerRoof, loftWin);

    // Heavy arched brass-strapped double timber doors + flanking lanterns
    const door = this.createArchedDoor(1.25, 1.32, 0x5c341d, true);
    door.position.set(0, 0.32, 1.19);
    g.add(door);
    for (const lx of [-0.95, 0.95]) {
      const lan = this.createPaperLantern(0xffa73b);
      lan.scale.setScalar(0.82);
      lan.position.set(lx, 1.55, 1.35);
      g.add(lan);
    }

    // Side lean-to cargo awning overhanging wooden barrels
    const leanTo = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, 0.08, 1.7)), this.blueTileMat);
    leanTo.position.set(-1.75, 1.38, -0.05);
    leanTo.rotation.z = 0.34;
    leanTo.castShadow = true;
    g.add(leanTo);

    // Rich cargo cluster: hooped barrels, crates, burlap grain sacks, & blue cloth bale
    for (const [bx, bz] of [[-1.25, 1.25], [-0.92, 1.32], [-1.52, 0.4]]) {
      const barrel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.48, 8)), woodMat);
      barrel.position.set(bx, 0.56, bz);
      barrel.castShadow = true;
      const hoop = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.19, 0.02, 5, 10)), this.goldMatShared);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(bx, 0.68, bz);
      g.add(barrel, hoop);
    }
    const crate1 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.56, 0.5, 0.52)), crateMat);
    crate1.position.set(1.05, 0.57, 1.24);
    crate1.castShadow = true;
    const crate2 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.38, 0.42)), crateMat);
    crate2.position.set(1.05, 1.0, 1.24);
    crate2.rotation.y = 0.28;
    const sack1 = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.22, 8, 7)), sackMat);
    sack1.scale.set(1.1, 0.85, 1.0);
    sack1.position.set(0.68, 0.48, 1.36);
    const bale = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.52, 8)), blueBaleMat);
    bale.rotation.z = Math.PI / 2;
    bale.position.set(1.32, 0.44, 0.85);
    g.add(crate1, crate2, sack1, bale);

    return g;
  }

  private buildCaravanShop(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const woodMat = this.timberDarkMat;
    const clothMat = this.models.stdMat('kCanvas', { color: 0xf4eddc, roughness: 0.85 });
    const stripeTex = this.buildStripedAwningTexture();
    const awningMat = this.trackMat(new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.68 }));

    const stallDeck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.2, 0.24, 2.55)), this.stoneCapMat);
    stallDeck.position.set(-0.35, 0.12, -0.1);
    stallDeck.receiveShadow = true;
    g.add(stallDeck);

    // Cream & timber market pavilion shopfront
    const shopBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.35, 1.68, 1.62)), this.ivoryStuccoMat);
    shopBack.position.set(-0.62, 1.08, -0.35);
    shopBack.castShadow = true;
    shopBack.receiveShadow = true;
    g.add(shopBack);

    const shopBand = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.44, 0.12, 1.7)), this.crimsonWoodMat);
    shopBand.position.set(-0.62, 1.88, -0.35);
    g.add(shopBand);

    // Curved upturned crimson clay pagoda roof + gold ridge bar
    const shopRoof = this.createCurvedPagodaRoof({
      widthX: 3.15,
      depthZ: 2.38,
      height: 1.05,
      sides: 4,
      topRidgeLen: 1.15,
      cornerLift: 0.28,
      mat: this.crimsonTileMat,
    });
    shopRoof.position.set(-0.62, 1.9, -0.35);
    g.add(shopRoof);

    // Open wooden trading counter stocked with colorful spice jars & bowls
    const counter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.1, 0.56, 0.52)), woodMat);
    counter.position.set(-0.62, 0.52, 0.56);
    counter.castShadow = true;
    g.add(counter);
    const spiceColors = [0xf59e0b, 0xef4444, 0xeab308, 0x8b5cf6];
    spiceColors.forEach((col, i) => {
      const jar = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 8)),
        this.models.stdMat(`kSpice_${col}`, { color: col, roughness: 0.55 }),
      );
      jar.position.set(-1.32 + i * 0.45, 0.88, 0.56);
      g.add(jar);
    });

    // Vivid red-and-white scalloped striped slanted awning held by timber posts
    const awning = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.42, 0.1, 1.38)), awningMat);
    awning.position.set(-0.62, 1.62, 0.72);
    awning.rotation.x = 0.3;
    awning.castShadow = true;
    g.add(awning);

    for (const px of [-1.62, 0.38]) {
      const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.07, 1.52, 6)), woodMat);
      post.position.set(px, 0.94, 1.15);
      const lan = this.createPaperLantern(0xff4c38);
      lan.scale.setScalar(0.84);
      lan.position.set(px, 1.32, 1.24);
      g.add(post, lan);
    }

    // Colorful burlap spice sacks on the front deck
    for (const [sx, sz, col] of [[-1.35, 1.05, 0xe2b14a], [-0.95, 1.12, 0xc95238], [-0.62, 1.08, 0xefe7d5]]) {
      const sack = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.21, 8, 7)),
        this.models.stdMat(`kShopSack_${col}`, { color: col, roughness: 0.88 }),
      );
      sack.scale.set(1.05, 0.85, 1.0);
      sack.position.set(sx, 0.38, sz);
      g.add(sack);
    }

    // Detailed spoked-wheel covered merchant caravan wagon parked alongside
    const cart = new THREE.Group();
    cart.position.set(1.12, 0.36, 0.42);
    cart.rotation.y = -0.35;
    const bed = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.12, 0.24, 1.68)), woodMat);
    bed.castShadow = true;
    cart.add(bed);
    const canopy = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 1.56, 12, 1, false, 0, Math.PI)),
      clothMat,
    );
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.position.y = 0.1;
    canopy.castShadow = true;
    cart.add(canopy);
    // Wooden canopy hoop ribs & pull tongue shafts
    for (const hz of [-0.62, 0, 0.62]) {
      const hoop = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.57, 0.03, 5, 12, Math.PI)), woodMat);
      hoop.position.set(0, 0.1, hz);
      cart.add(hoop);
    }
    for (const sx of [-0.32, 0.32]) {
      const shaft = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.06, 0.85)), woodMat);
      shaft.position.set(sx, -0.02, 1.18);
      cart.add(shaft);
    }
    // Spoked wooden wagon wheels
    for (const wx of [-0.62, 0.62]) {
      for (const wz of [-0.46, 0.46]) {
        const wGrp = new THREE.Group();
        wGrp.position.set(wx, -0.08, wz);
        wGrp.rotation.y = Math.PI / 2;
        const rim = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.28, 0.045, 6, 12)), woodMat);
        const hub = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8)), this.goldMatShared);
        hub.rotation.x = Math.PI / 2;
        wGrp.add(rim, hub);
        for (let sp = 0; sp < 4; sp++) {
          const spoke = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.04, 0.52, 0.04)), woodMat);
          spoke.rotation.z = (sp / 4) * Math.PI;
          wGrp.add(spoke);
        }
        cart.add(wGrp);
      }
    }
    g.add(cart);

    return g;
  }

  private buildBigBellTower(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bronzeMat = this.models.stdMat('kBronze', { color: 0xc99642, metalness: 0.86, roughness: 0.25 });
    const flagRedMat = this.models.stdMat('kBannerRed', { color: 0xc92c2c, roughness: 0.65 });

    // Raised carved stone watchtower terrace + stepped front stairs + balustrade railings
    const base = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.5, 1.45, 3.5)), this.stoneWallMat);
    base.position.y = 0.725;
    base.castShadow = true;
    base.receiveShadow = true;
    const ledge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.85, 0.26, 3.85)), this.stoneCapMat);
    ledge.position.y = 1.56;
    g.add(base, ledge);

    for (let s = 0; s < 3; s++) {
      const st = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.5, 0.44, 0.45)), this.stoneCapMat);
      st.position.set(0, 0.22 + (2 - s) * 0.44, 1.88 + s * 0.36);
      st.receiveShadow = true;
      g.add(st);
    }
    // Perimeter stone balustrade framing the bell terrace
    const bN = this.createBalustrade(3.5, true);
    bN.position.set(0, 1.69, -1.72);
    const bW = this.createBalustrade(3.4, false);
    bW.position.set(-1.72, 1.69, 0);
    const bE = this.createBalustrade(3.4, false);
    bE.position.set(1.72, 1.69, 0);
    g.add(bN, bW, bE);
    for (const bx of [-1.25, 1.25]) {
      const bS = this.createBalustrade(0.95, true);
      bS.position.set(bx, 1.69, 1.72);
      g.add(bS);
    }

    // Four thick lacquered crimson belfry pillars with golden flared base collars & dougong brackets
    for (const px of [-1.18, 1.18]) {
      for (const pz of [-1.18, 1.18]) {
        const collar = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 0.32, 8)), this.goldMatShared);
        collar.position.set(px, 1.84, pz);
        const col = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 3.35, 10)), this.crimsonWoodMat);
        col.position.set(px, 3.55, pz);
        col.castShadow = true;
        const bracket = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.56, 0.24, 0.56)), this.goldMatShared);
        bracket.position.set(px, 5.15, pz);
        g.add(collar, col, bracket);
      }
    }

    // Upper crimson crossbeams supporting the giant bell & striker
    for (const bz of [-1.18, 1.18]) {
      const tie = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.65, 0.22, 0.2)), this.crimsonWoodMat);
      tie.position.set(0, 4.96, bz);
      g.add(tie);
    }
    const beam = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.75, 0.28, 0.34)), this.timberDarkMat);
    beam.position.set(0, 4.95, 0);
    g.add(beam);

    // Suspended giant ribbed bronze temple bell + wooden swinging striker log
    this.bellPivot = new THREE.Group();
    this.bellPivot.position.set(0, 4.92, 0);
    const yoke = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.45, 0.22, 0.45)), bronzeMat);
    yoke.position.y = -0.18;
    const bellTop = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.36, 0.48, 0.46, 16)), bronzeMat);
    bellTop.position.y = -0.45;
    const bellBody = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.48, 0.92, 1.38, 20)), bronzeMat);
    bellBody.position.y = -1.25;
    bellBody.castShadow = true;
    const ribMid = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.68, 0.055, 8, 20)), this.goldMatShared);
    ribMid.rotation.x = Math.PI / 2;
    ribMid.position.y = -1.2;
    const bellRim = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.9, 0.095, 8, 24)), bronzeMat);
    bellRim.rotation.x = Math.PI / 2;
    bellRim.position.y = -1.92;
    this.bellPivot.add(yoke, bellTop, bellBody, ribMid, bellRim);
    g.add(this.bellPivot);

    // Suspended horizontal wooden bell striker log visible alongside the bell
    const striker = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 1.25, 8)), this.timberDarkMat);
    striker.rotation.z = Math.PI / 2;
    striker.position.set(1.22, 3.05, 0.25);
    g.add(striker);

    // Sweeping curved upturned royal-blue pagoda belfry roof with multi-tier gilded stupa spire
    const r1 = this.createCurvedPagodaRoof({
      widthX: 4.55,
      depthZ: 4.55,
      height: 1.72,
      sides: 4,
      topRidgeLen: 0.2,
      cornerLift: 0.44,
      mat: this.blueTileMat,
    });
    r1.position.y = 5.22;
    g.add(r1);

    const spireBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.28, 0.4, 0.28, 8)), this.goldMatShared);
    spireBase.position.y = 7.02;
    const spireOrb = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), this.goldMatShared);
    spireOrb.position.y = 7.36;
    const spirePin = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.14, 0.92, 8)), this.goldMatShared);
    spirePin.position.y = 7.98;
    g.add(spireBase, spireOrb, spirePin);

    // Flanking crimson banner flags & glowing corner braziers framing the watchtower
    for (const sx of [-1.98, 1.98]) {
      const pole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.55, 6)), this.goldMatShared);
      pole.position.set(sx, 1.28, 1.45);
      const fl = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.55, 0.9, 0.04)), flagRedMat);
      fl.position.set(sx + (sx > 0 ? 0.25 : -0.25), 2.1, 1.45);
      this.bannerFlags.push(fl);
      g.add(pole, fl);
    }

    for (let i = 0; i < 3; i++) {
      const wave = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(0.9, 1.12, 32)),
        this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide })),
      );
      wave.rotation.x = -Math.PI / 2;
      wave.position.y = 3.2;
      wave.visible = false;
      this.bellWaves.push({ mesh: wave, age: 0, active: false });
      g.add(wave);
    }

    return g;
  }

  private buildLandmarks(): void {
    const byId = new Map(KINGDOM_LANDMARKS.map((d) => [d.id, d]));
    const lab = byId.get('research_lab')!;
    this.courtyardGroup.add(this.buildResearchLab(lab.x, lab.z));
    const sum = byId.get('summon_house')!;
    this.courtyardGroup.add(this.buildSummonHouse(sum.x, sum.z));
    const hosp = byId.get('hospital')!;
    this.courtyardGroup.add(this.buildHospital(hosp.x, hosp.z));
    const all = byId.get('alliance_hall')!;
    this.courtyardGroup.add(this.buildAllianceHall(all.x, all.z));
    const ftn = byId.get('fountain')!;
    const ftnGrp = this.buildWaterFountain(ftn.x, ftn.z);

    // Towering luminous multi-tier cyan-and-gold crystal lotus crown rising from the fountain!
    const cyanPetal = this.models.stdMat('ftnGlowCyan', {
      color: 0x70efff,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.25,
    });
    const goldPetal = this.models.stdMat('ftnGlowGold', {
      color: 0xffe478,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.45,
    });
    const crown = new THREE.Group();
    crown.position.y = 1.92;
    // Outer wide cupped cyan-and-gold petal ring (8 petals)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lp = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.28, 7, 6)), i % 2 === 0 ? cyanPetal : goldPetal);
      lp.scale.set(0.62, 0.36, 1.75);
      lp.position.set(Math.cos(a) * 0.48, 0.08, Math.sin(a) * 0.48);
      lp.rotation.y = -a + Math.PI / 2;
      lp.rotation.x = -0.34;
      crown.add(lp);
    }
    // Mid upturned glowing sky-cyan lotus petal ring (6 petals)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const mp = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.24, 7, 6)), cyanPetal);
      mp.scale.set(0.58, 0.38, 1.65);
      mp.position.set(Math.cos(a) * 0.29, 0.32, Math.sin(a) * 0.29);
      mp.rotation.y = -a + Math.PI / 2;
      mp.rotation.x = -0.82;
      crown.add(mp);
    }
    // Inner upright radiant golden lotus core petals (4 petals) + glowing heart jewel
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const ip = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.16, 0.62, 6)), goldPetal);
      ip.position.set(Math.cos(a) * 0.14, 0.56, Math.sin(a) * 0.14);
      ip.rotation.z = -Math.cos(a) * 0.34;
      ip.rotation.x = Math.sin(a) * 0.34;
      crown.add(ip);
    }
    const heart = new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.22, 0)), cyanPetal);
    heart.scale.set(0.85, 1.25, 0.85);
    heart.position.y = 0.62;
    crown.add(heart);

    this.lotusCrownHalo = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.88, 0.032, 6, 32)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.62 })),
    );
    this.lotusCrownHalo.rotation.x = Math.PI / 2;
    this.lotusCrownHalo.position.y = 0.18;
    crown.add(this.lotusCrownHalo);

    this.lotusCrownGroup = crown;
    ftnGrp.add(crown);
    this.courtyardGroup.add(ftnGrp);

    const sto = byId.get('storage_house')!;
    this.courtyardGroup.add(this.buildStorageHouse(sto.x, sto.z));
    const car = byId.get('caravan_shop')!;
    this.courtyardGroup.add(this.buildCaravanShop(car.x, car.z));
    const bell = byId.get('bell_tower')!;
    this.courtyardGroup.add(this.buildBigBellTower(bell.x, bell.z));
  }

  private buildPlotPads(): void {
    const curbMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xbcb39f, roughness: 0.85 }));
    const openGrassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x6ba647, roughness: 0.92 }));
    const lockPadMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5159, roughness: 0.94 }));
    const bollardMat = this.models.stdMat('kGold', { color: 0xf0c252, metalness: 0.85, roughness: 0.24 });
    const lanternMat = this.models.stdMat('kTorchGlow', {
      color: 0xffc668,
      emissive: 0xff7b1c,
      emissiveIntensity: 1.0,
      roughness: 0.3,
    });
    const ironMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2f3640, metalness: 0.65, roughness: 0.5 }));

    for (const def of KINGDOM_PLOT_SLOTS) {
      const root = new THREE.Group();
      root.position.set(def.x, 0, def.z);

      const openFrame = new THREE.Group();
      const pad = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.65, 0.14, 2.65)), curbMat);
      pad.position.y = 0.06;
      pad.receiveShadow = true;
      const grassInner = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.15, 2.15)), openGrassMat);
      grassInner.rotation.x = -Math.PI / 2;
      grassInner.position.y = 0.135;
      grassInner.receiveShadow = true;
      openFrame.add(pad, grassInner);
      for (const cx of [-1.18, 1.18]) {
        for (const cz of [-1.18, 1.18]) {
          const post = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 0.3, 0.18)), bollardMat);
          post.position.set(cx, 0.2, cz);
          const cap = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.065, 6, 6)), lanternMat);
          cap.position.set(cx, 0.4, cz);
          openFrame.add(post, cap);
        }
      }

      const lockGroup = new THREE.Group();
      const lockPad = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.65, 0.12, 2.65)), lockPadMat);
      lockPad.position.y = 0.05;
      lockPad.receiveShadow = true;
      lockGroup.add(lockPad);
      for (const rot of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.9, 0.08, 0.12)), ironMat);
        bar.position.y = 0.18;
        bar.rotation.y = rot;
        lockGroup.add(bar);
      }
      const lockStone = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.5, 0.42, 0.24)), bollardMat);
      lockStone.position.y = 0.34;
      lockGroup.add(lockStone);

      const buildingMount = new THREE.Group();
      root.add(openFrame, lockGroup, buildingMount);
      this.courtyardGroup.add(root);

      this.plots.push({
        slotId: def.slotId,
        unlockLevel: def.unlockLevel,
        root,
        openFrame,
        lockGroup,
        buildingMount,
        builtType: null,
        builtLevel: 0,
      });
    }
  }

  private buildSelectionRing(): void {
    this.selRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(1.4, 1.65, 32)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })),
    );
    this.selRing.rotation.x = -Math.PI / 2;
    this.selRing.position.y = 0.14;
    this.selRing.visible = false;
    this.courtyardGroup.add(this.selRing);
  }

  syncState(citadelLevel: number, plotStates: KingdomPlotState[]): void {
    // Scale central Royal Castle slightly with Citadel level
    this.castleMount.scale.setScalar(1 + Math.min(0.35, (citadelLevel - 1) * 0.06));

    const byId = new Map(plotStates.map((p) => [p.slotId, p]));
    for (const pv of this.plots) {
      const unlocked = citadelLevel >= pv.unlockLevel;
      const st = byId.get(pv.slotId);
      const bType = unlocked && st ? st.buildingType : null;
      const bLv = unlocked && st ? st.level : 0;

      pv.openFrame.visible = unlocked;
      pv.lockGroup.visible = !unlocked;

      if (pv.builtType !== bType) {
        while (pv.buildingMount.children.length) {
          pv.buildingMount.remove(pv.buildingMount.children[0]);
        }
        pv.builtType = bType;
        if (bType) {
          const mesh = this.models.createBuildingMesh(bType, false);
          mesh.position.y = 0.12;
          const floater = mesh.userData.floater as THREE.Object3D | undefined;
          if (floater && typeof mesh.userData.floaterBaseY !== 'number') {
            mesh.userData.floaterBaseY = floater.position.y;
          }
          pv.buildingMount.add(mesh);
        }
      }
      if (bType && pv.buildingMount.children.length > 0 && pv.builtLevel !== bLv) {
        pv.builtLevel = bLv;
        pv.buildingMount.children[0].scale.setScalar(Math.min(1.8, 1.25 + (bLv - 1) * 0.08));
      } else if (bType && pv.buildingMount.children.length > 0) {
        pv.buildingMount.children[0].scale.setScalar(Math.min(1.8, 1.25 + (bLv - 1) * 0.08));
      }
    }
  }

  setSelection(landmarkId: KingdomLandmarkId | null, slotId: number | null): void {
    if (landmarkId) {
      const def = KINGDOM_LANDMARKS.find((l) => l.id === landmarkId);
      if (def) {
        this.selRing.visible = true;
        this.selRing.position.set(def.x, 0.14, def.z);
        this.selRing.scale.setScalar(def.hitRadius * 0.7);
        (this.selRing.material as THREE.MeshBasicMaterial).color.setHex(0xfde047);
        return;
      }
    }
    if (slotId !== null) {
      const def = KINGDOM_PLOT_SLOTS.find((p) => p.slotId === slotId);
      if (def) {
        this.selRing.visible = true;
        this.selRing.position.set(def.x, 0.16, def.z);
        this.selRing.scale.setScalar(1.02);
        (this.selRing.material as THREE.MeshBasicMaterial).color.setHex(0x5eead4);
        return;
      }
    }
    this.selRing.visible = false;
  }

  triggerBellRing(): void {
    this.bellSwingAmp = 0.56;
    this.bellSwingPhase = 0;
    for (let i = 0; i < this.bellWaves.length; i++) {
      const w = this.bellWaves[i];
      w.active = true;
      w.age = -i * 0.28;
      w.mesh.visible = false;
    }
  }

  triggerFountainSurge(): void {
    this.fountainSurge = 1.4;
  }

  applyCastleSkin(skin: CastleSkinDef, enchantLevel: number): void {
    applyCastleSkinToGroup(this.castleMount, skin, enchantLevel, 5.1, 8.8);
    ensureBarrierDome(this.castleMount, 6.2, 0x34d399, 1.35);
  }

  update(dt: number, time: number, emissiveBoost: number, castleShieldActive = false): void {
    updateCastleAuraGroup(this.castleMount, time);
    ensureBarrierDome(this.castleMount, 6.2, 0x34d399, 1.35);
    updateBarrierDome(this.castleMount, time, castleShieldActive, 0x34d399, dt);
    // 1. Research Lab astrolabe spin & prism bob
    if (this.astrolabeOuter) {
      this.astrolabeOuter.rotation.x = time * 0.9;
      this.astrolabeOuter.rotation.y = time * 0.65;
    }
    if (this.astrolabeInner) {
      this.astrolabeInner.rotation.y = -time * 1.4;
      this.astrolabeInner.rotation.z = time * 0.8;
    }
    if (this.labPrism) {
      this.labPrism.rotation.y = time * 1.8;
      this.labPrism.position.y = 3.85 + Math.sin(time * 2.5) * 0.12;
    }

    // 2. Treasure Summon chest & crowning golden crystal spire float & spin
    if (this.summonChest) {
      this.summonChest.position.y = 1.15 + Math.sin(time * 2.2) * 0.08;
      this.summonChest.rotation.y = time * 0.9;
    }
    if (this.summonCrystalCrown) {
      this.summonCrystalCrown.position.y = 5.42 + Math.sin(time * 2.0) * 0.14;
      this.summonCrystalCrown.rotation.y = time * 0.75;
    }

    // 3. Alliance brazier pulse & Lotus Fountain crown shimmer
    if (this.allianceBrazier) {
      this.allianceBrazier.position.y = 5.26 + Math.sin(time * 3.0) * 0.09;
    }
    if (this.lotusCrownGroup) {
      this.lotusCrownGroup.rotation.y = time * 0.25;
      this.lotusCrownGroup.position.y = 1.92 + Math.sin(time * 2.2) * 0.04;
    }
    if (this.lotusCrownHalo) {
      const hs = 1 + Math.sin(time * 3.4) * 0.08;
      this.lotusCrownHalo.scale.setScalar(hs);
    }
    for (let i = 0; i < this.lanternPivots.length; i++) {
      const lp = this.lanternPivots[i];
      lp.obj.rotation.z = Math.sin(time * 2.2 + lp.phase) * 0.08;
    }

    // 0. Central Royal Castle crystal snowflake rotation & waving pennant flags
    if (this.centralCitadel) {
      const floater = this.centralCitadel.userData.floater as THREE.Object3D | undefined;
      if (floater) {
        const baseY = (this.centralCitadel.userData.floaterBaseY as number) || 4.46;
        floater.rotation.y += dt * 1.15;
        floater.position.y = baseY + Math.sin(time * 2.4) * 0.08;
      }
      const waveFlags = this.centralCitadel.userData.waveFlags as WaveFlagEntry[] | undefined;
      animateWaveFlags(waveFlags, time, 4.6);
    }

    // 4. Multi-Layer Flowing Lotus Water Fountain animation
    if (this.fountainSurge > 0) this.fountainSurge = Math.max(0, this.fountainSurge - dt * 0.8);
    const surgeBoost = 1 + this.fountainSurge;
    if (this.fountainWaterfallTex) {
      this.fountainWaterfallTex.offset.y -= dt * 1.75 * surgeBoost;
    }
    if (this.fountainSurface) {
      this.fountainSurface.position.y = 0.55 + Math.sin(time * 3.8) * 0.012;
    }
    if (this.fountainJetPlume) {
      const pulse = 0.92 + Math.sin(time * 9.5) * 0.14;
      this.fountainJetPlume.scale.set(
        1 + Math.sin(time * 7.2) * 0.08,
        pulse * (1 + this.fountainSurge * 0.42),
        1 + Math.cos(time * 7.2) * 0.08,
      );
      this.fountainJetPlume.position.y = 2.08 + this.fountainSurge * 0.16;
    }
    for (let i = 0; i < this.fountainSplashes.length; i++) {
      const sp = this.fountainSplashes[i];
      const s = 0.86 + Math.sin(time * 10.5 + i * 1.7) * 0.18 + this.fountainSurge * 0.25;
      sp.scale.set(s, 0.85 + Math.cos(time * 12.0 + i * 2.1) * 0.22, s);
      sp.rotation.y += dt * 1.6 * (i % 2 === 0 ? 1 : -1);
    }
    for (let i = 0; i < this.fountainRipples.length; i++) {
      const isCenter = i === this.fountainRipples.length - 1;
      const p = ((time * (isCenter ? 0.52 : 0.82) * surgeBoost + i * 0.27) % 1);
      const rip = this.fountainRipples[i];
      rip.scale.setScalar(isCenter ? 0.8 + p * 2.5 : 0.65 + p * 1.9);
      (rip.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (isCenter ? 0.42 : 0.62);
    }
    for (const d of this.fountainDrops) {
      d.phase = (d.phase + dt * d.speed * surgeBoost) % 1;
      const t = d.phase;
      if (d.isJet) {
        const r = 0.04 + t * (0.34 + this.fountainSurge * 0.12);
        const y = 1.88 + Math.sin(t * Math.PI) * (0.68 + this.fountainSurge * 0.45);
        d.mesh.position.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
        d.mesh.scale.setScalar(1 - Math.abs(t - 0.5) * 0.55);
      } else {
        const r = 0.38 + t * (0.8 + this.fountainSurge * 0.22);
        const y = 1.74 + Math.sin(t * Math.PI) * (0.28 + this.fountainSurge * 0.18) - t * 1.18;
        d.mesh.position.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
        d.mesh.scale.setScalar(0.85 + Math.sin(t * Math.PI) * 0.35);
      }
    }
    for (const fl of this.fountainFlora) {
      fl.obj.position.y = fl.baseY + Math.sin(time * 2.1 + fl.phase) * 0.014;
      fl.obj.rotation.x = Math.sin(time * 1.7 + fl.phase) * 0.04;
      fl.obj.rotation.z = Math.cos(time * 1.5 + fl.phase) * 0.04;
    }

    // 5. Big Bell Watchtower swinging bronze bell & expanding golden soundwaves
    this.bellSwingPhase += dt * 4.6;
    if (this.bellPivot) {
      this.bellSwingAmp = THREE.MathUtils.damp(this.bellSwingAmp, 0.035, 0.85, dt);
      this.bellPivot.rotation.z = Math.sin(this.bellSwingPhase) * this.bellSwingAmp;
    }
    for (const w of this.bellWaves) {
      if (!w.active) continue;
      w.age += dt;
      if (w.age < 0) continue;
      if (w.age > 1.8) {
        w.active = false;
        w.mesh.visible = false;
      } else {
        const f = w.age / 1.8;
        w.mesh.visible = true;
        w.mesh.scale.setScalar(1 + f * 12);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.72;
      }
    }

    // 6. Banners waving & wall torches flickering at Dusk/Night
    for (let i = 0; i < this.bannerFlags.length; i++) {
      this.bannerFlags[i].rotation.y = Math.sin(time * 3.1 + i * 1.2) * 0.18;
    }
    for (let i = 0; i < this.hangingBanners.length; i++) {
      const hb = this.hangingBanners[i];
      hb.mesh.rotation.x = hb.dir * (0.035 + Math.sin(time * 2.4 + i * 1.1) * 0.03);
    }
    for (let i = 0; i < this.wallTorches.length; i++) {
      const flick = 0.9 + Math.sin(time * 12 + i * 2.3) * 0.12;
      this.wallTorches[i].scale.setScalar(emissiveBoost > 0.7 ? flick * 1.15 : flick * 0.7);
    }

    // 7. Animate windmill blades & crystals inside built plot buildings
    for (const pv of this.plots) {
      if (!pv.builtType || pv.buildingMount.children.length === 0) continue;
      const bm = pv.buildingMount.children[0];
      const blades = bm.userData.blades as THREE.Object3D | undefined;
      if (blades) blades.rotation.z += dt * 1.45;
      const floater = bm.userData.floater as THREE.Object3D | undefined;
      if (floater) {
        const baseY =
          typeof bm.userData.floaterBaseY === 'number'
            ? (bm.userData.floaterBaseY as number)
            : floater.position.y;
        floater.rotation.y += dt * 1.3;
        floater.position.y = baseY + Math.sin(time * 2.5 + pv.slotId) * 0.08;
      }
      const spinner = bm.userData.spinner as THREE.Object3D | undefined;
      if (spinner) spinner.rotation.z += dt * 1.05;
    }

    // 8. Animate patrolling royal guards & walking villagers along paved courtyard avenues
    for (const npc of this.npcActors) {
      if (npc.waitTimer > 0) {
        npc.waitTimer -= dt;
        npc.leftLeg.rotation.x = THREE.MathUtils.damp(npc.leftLeg.rotation.x, 0, 10, dt);
        npc.rightLeg.rotation.x = THREE.MathUtils.damp(npc.rightLeg.rotation.x, 0, 10, dt);
        npc.leftArm.rotation.x = THREE.MathUtils.damp(npc.leftArm.rotation.x, 0, 10, dt);
        npc.rightArm.rotation.x = THREE.MathUtils.damp(npc.rightArm.rotation.x, 0, 10, dt);
        npc.body.position.y = THREE.MathUtils.damp(npc.body.position.y, 0, 10, dt);
        continue;
      }
      const [tx, tz] = npc.waypoints[npc.wpIdx];
      const dx = tx - npc.root.position.x;
      const dz = tz - npc.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.14) {
        npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
        npc.waitTimer = 0.65 + (npc.phase % 1.1);
        continue;
      }
      const step = Math.min(dist, npc.speed * dt);
      npc.root.position.x += (dx / dist) * step;
      npc.root.position.z += (dz / dist) * step;
      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - npc.root.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      npc.root.rotation.y += dYaw * Math.min(1, dt * 8);

      npc.phase += dt * npc.speed * 4.4;
      const swing = Math.sin(npc.phase) * 0.55;
      npc.leftLeg.rotation.x = swing;
      npc.rightLeg.rotation.x = -swing;
      npc.leftArm.rotation.x = -swing * 0.7;
      npc.rightArm.rotation.x = swing * 0.7;
      npc.body.position.y = Math.abs(Math.sin(npc.phase)) * 0.045;
    }

    // 9. Animate rolling wooden supply carts along causeway & gatehouse boulevard
    for (const cart of this.cartActors) {
      if (cart.waitTimer > 0) {
        cart.waitTimer -= dt;
        continue;
      }
      const [tx, tz] = cart.waypoints[cart.wpIdx];
      const dx = tx - cart.root.position.x;
      const dz = tz - cart.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.2) {
        cart.wpIdx = (cart.wpIdx + 1) % cart.waypoints.length;
        cart.waitTimer = 1.4;
        continue;
      }
      const step = Math.min(dist, cart.speed * dt);
      cart.root.position.x += (dx / dist) * step;
      cart.root.position.z += (dz / dist) * step;
      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - cart.root.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      cart.root.rotation.y += dYaw * Math.min(1, dt * 5);

      const spin = step / 0.26;
      for (const w of cart.wheels) w.rotation.x += spin;
    }
  }

  private buildLivingCourtyardNPCs(): void {
    const skinMat = this.models.stdMat('npcSkin', { color: 0xd9a77e, roughness: 0.78 });
    const legMat = this.models.stdMat('npcPants', { color: 0x3b332b, roughness: 0.88 });
    const woodMat = this.models.stdMat('kWoodDark', { color: 0x5c361e, roughness: 0.88 });
    const bronzeMat = this.models.stdMat('kBronze', { color: 0xc99642, metalness: 0.82, roughness: 0.28 });
    const clothMat = this.models.stdMat('kCanvas', { color: 0xe6dac0, roughness: 0.85 });
    const basketMat = this.models.stdMat('npcBasket', { color: 0xb88948, roughness: 0.9 });

    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 0.34, 0.11));
    const armGeo = this.trackGeo(new THREE.BoxGeometry(0.09, 0.28, 0.09));
    const torsoGeo = this.trackGeo(new THREE.BoxGeometry(0.28, 0.36, 0.18));
    const headGeo = this.trackGeo(new THREE.SphereGeometry(0.125, 8, 8));

    const spawnPerson = (
      tunicColor: number,
      isGuard: boolean,
      hasBasket: boolean,
      waypoints: Array<[number, number]>,
      speed: number,
      phaseOffset: number,
    ) => {
      const root = new THREE.Group();
      root.position.set(waypoints[0][0], 0.01, waypoints[0][1]);
      const body = new THREE.Group();
      const tunicMat = this.models.stdMat(`npcTunic_${tunicColor}`, { color: tunicColor, roughness: 0.78 });

      const leftLeg = new THREE.Mesh(legGeo, legMat);
      leftLeg.position.set(-0.075, 0.17, 0);
      leftLeg.castShadow = true;
      const rightLeg = new THREE.Mesh(legGeo, legMat);
      rightLeg.position.set(0.075, 0.17, 0);
      rightLeg.castShadow = true;

      const torso = new THREE.Mesh(torsoGeo, tunicMat);
      torso.position.y = 0.5;
      torso.castShadow = true;

      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 0.8;
      head.castShadow = true;

      const leftArm = new THREE.Mesh(armGeo, tunicMat);
      leftArm.position.set(-0.19, 0.5, 0);
      const rightArm = new THREE.Mesh(armGeo, tunicMat);
      rightArm.position.set(0.19, 0.5, 0);

      body.add(leftLeg, rightLeg, torso, head, leftArm, rightArm);

      if (isGuard) {
        const helm = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.16, 0.18, 6)), bronzeMat);
        helm.position.y = 0.94;
        const spear = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 1.35, 5)), woodMat);
        spear.position.set(0.24, 0.75, 0.08);
        const shield = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 8)), bronzeMat);
        shield.rotation.x = Math.PI / 2;
        shield.position.set(-0.22, 0.48, 0.1);
        body.add(helm, spear, shield);
      } else {
        const hat = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 7)), clothMat);
        hat.position.y = 0.91;
        body.add(hat);
        if (hasBasket) {
          const basket = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.12, 0.22, 7)), basketMat);
          basket.position.set(0, 0.56, -0.19);
          body.add(basket);
        }
      }

      root.add(body);
      this.courtyardGroup.add(root);
      this.npcActors.push({
        root,
        body,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        waypoints,
        wpIdx: 1 % waypoints.length,
        speed,
        phase: phaseOffset,
        waitTimer: 0,
      });
    };

    // 4 Royal Palace Guards patrolling the Main Gate, Bell Tower, Caravan Shop & North promenade
    spawnPerson(0xa62626, true, false, [[-9.8, 15.8], [-1.8, 15.8]], 1.45, 0.2);
    spawnPerson(0xa62626, true, false, [[1.8, 15.8], [10.4, 15.8]], 1.45, 1.4);
    spawnPerson(0x9b2c2c, true, false, [[-11.2, -11.4], [11.2, -11.4]], 1.35, 2.3);
    spawnPerson(0x9b2c2c, true, false, [[12.6, -10.8], [12.6, 8.4]], 1.5, 3.1);

    // 6 Himalayan Villagers walking strictly on the paved avenues between spaced buildings
    spawnPerson(0x2a7f62, false, true, [[-12.6, 13.6], [-12.6, -11.4], [-4.6, -11.4], [-12.6, -11.4]], 1.55, 0.4);
    spawnPerson(0xd97706, false, true, [[12.6, 14.8], [12.6, 8.4], [0, 8.4], [-12.6, 8.4]], 1.65, 1.8);
    spawnPerson(0x3b6cb8, false, false, [[-10.8, 8.4], [10.8, 8.4], [12.6, 15.8], [0, 15.8], [0, 8.4]], 1.5, 2.7);
    spawnPerson(0xc24a2e, false, true, [[0, 13.6], [0, 15.8], [-9.2, 15.8], [-12.6, 15.8], [-12.6, 8.4]], 1.6, 0.9);
    spawnPerson(0x7c5a3c, false, true, [[0, -6.5], [0, -11.4], [12.6, -11.4], [12.6, -3.4]], 1.45, 3.5);
    spawnPerson(0x4b7f52, false, false, [[-12.6, -3.4], [-4.8, -3.4], [-12.6, -3.4], [-12.6, 8.4], [-4.2, 8.4]], 1.5, 4.2);

    // 2 Rolling Timber Caravan Supply Carts
    const spawnCart = (waypoints: Array<[number, number]>, speed: number) => {
      const root = new THREE.Group();
      root.position.set(waypoints[0][0], 0.28, waypoints[0][1]);
      const bed = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.95, 0.18, 1.38)), woodMat);
      bed.castShadow = true;
      bed.receiveShadow = true;
      root.add(bed);

      const canopy = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 1.26, 9, 1, false, 0, Math.PI)),
        clothMat,
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.rotation.y = Math.PI / 2;
      canopy.position.y = 0.08;
      canopy.castShadow = true;
      root.add(canopy);

      const cargo = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.38, 0.28, 0.36)), basketMat);
      cargo.position.set(0, 0.22, -0.35);
      root.add(cargo);

      const wheels: THREE.Mesh[] = [];
      for (const wx of [-0.52, 0.52]) {
        const wheel = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10)), woodMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, -0.06, 0);
        wheel.castShadow = true;
        wheels.push(wheel);
        root.add(wheel);
      }

      this.courtyardGroup.add(root);
      this.cartActors.push({
        root,
        wheels,
        waypoints,
        wpIdx: 1 % waypoints.length,
        speed,
        waitTimer: 0,
      });
    };

    // Cart 1: Outer approach causeway shuttling up to the Main Gate
    spawnCart([[0, 31.6], [0, 21.8]], 1.8);
    // Cart 2: Southern gatehouse boulevard shuttling between Caravan Shop & Bell Tower entrance
    spawnCart([[-10.2, 15.8], [10.4, 15.8]], 1.55);
  }

  dispose(): void {
    this.contactShadows?.dispose();
    for(const mesh of this.forestInstances){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.dispose();}
    for (const g of this.geosToDispose) g.dispose();
    for (const m of this.matsToDispose) m.dispose();
    for (const t of this.texturesToDispose) t.dispose();
    this.geosToDispose = [];
    this.matsToDispose = [];
    this.texturesToDispose = [];
  }
}
