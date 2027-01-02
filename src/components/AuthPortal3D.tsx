import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Castle,
  ChevronDown,
  ChevronUp,
  Code2,
  Crown,
  Gem,
  LogIn,
  Shield,
  Smartphone,
  Sparkles,
  Swords,
} from 'lucide-react';
import { ModelLibrary } from '../game/models';
import { buildMagarInfantryRig, updateMagarRigPose } from '../game/magarRig';
import { buildLimbuArcherRig, updateLimbuRigPose } from '../game/limbuRig';
import { buildThakuriCavalryRig, updateThakuriRigPose } from '../game/thakuriRig';
import { createSafeWebGLRenderer, disposeSafeWebGLRenderer } from '../game/webglSupport';

export type AuthPortalMode = 'login' | 'signed_off' | 'loading_cloud';

interface AuthPortal3DProps {
  mode: AuthPortalMode;
  busy?: boolean;
  errorMsg?: string | null;
  lastSignedOffName?: string | null;
  isNativeApk?: boolean;
  onSignIn: () => void;
  onPlayOffline?: () => void;
  onOpenAdmin?: () => void;
}

interface EraMeta {
  id: number;
  tag: string;
  title: string;
  yearCode: string;
  summary: string;
  codeLine: string;
}

const HISTORY_ERAS: EraMeta[] = [
  {
    id: 0,
    tag: '01 · GENESIS',
    title: 'Era of Genesis Code',
    yearCode: 'build.v1.0',
    summary: 'Procedural terrain lattices and starlight runes forge a 2048×2048 Himalayan valley.',
    codeLine: 'const world = generateRealm({ seed: 204877, peaks: true });',
  },
  {
    id: 1,
    tag: '02 · TOWERS',
    title: 'Rise of the Crystal Towers',
    yearCode: 'build.v2.0',
    summary: 'Level 1 Royal Castle, One-Star Crystal Tower, Arcane Fortress, and Blue Shrine ascend.',
    codeLine: 'spawnCastle({ level: 1, res: 50000, blueCrystal: 100 });',
  },
  {
    id: 2,
    tag: '03 · CLANS',
    title: 'Awakening of the Three Clans',
    yearCode: 'build.v3.0',
    summary: '100 Magar Infantry, 100 Limbu Archers, and 100 Thakuri Cavalry answer the horn.',
    codeLine: 'garrison = { magar: 100, limbu: 100, thakuri: 100 }; // T1',
  },
  {
    id: 3,
    tag: '04 · CHRONICLE',
    title: 'Eternal Rising Empire',
    yearCode: 'build.v4.0',
    summary: 'Cloud-linked royal chronicles preserve every battle, shrine, and tower across logins.',
    codeLine: 'cloud.syncKingdom(user.uid, { status: "IMMORTAL" });',
  },
];

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3(0, 2.2, 0);
const _lookDesired = new THREE.Vector3(0, 2.2, 0);

function createCodeMonolithTexture(title: string, lines: string[], accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(8, 15, 28, 0.94)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle scanline grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 1;
  for (let y = 24; y < canvas.height; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Ornate border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.strokeStyle = 'rgba(255, 228, 156, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Header bar
  ctx.fillStyle = 'rgba(18, 32, 56, 0.95)';
  ctx.fillRect(24, 24, canvas.width - 48, 52);
  ctx.fillStyle = '#ffe49c';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(title, 40, 58);

  // Code lines
  ctx.font = '20px monospace';
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx === lines.length - 1 ? '#6ee7b7' : idx % 2 === 0 ? '#bae6fd' : '#fde68a';
    ctx.fillText(line, 38, 118 + idx * 38);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCodeRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(247, 210, 114, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(canvas.width, 10);
  ctx.moveTo(0, 86);
  ctx.lineTo(canvas.width, 86);
  ctx.stroke();

  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(
    'RES=50000  //  BLUE_CRYSTAL=100  //  CASTLE_LV=1  //  MAGAR_T1=100  //  LIMBU_T1=100  //  THAKURI_T1=100  //',
    16,
    56,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function AuthPortal3D({
  mode,
  busy = false,
  errorMsg,
  lastSignedOffName,
  isNativeApk = false,
  onSignIn,
  onPlayOffline,
  onOpenAdmin,
}: AuthPortal3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const eraRef = useRef(0);
  const modeRef = useRef<AuthPortalMode>(mode);
  const [activeEra, setActiveEra] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const [uiCollapsed, setUiCollapsed] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    eraRef.current = activeEra;
  }, [activeEra]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (!autoCycle) return;
    const id = window.setInterval(() => {
      setActiveEra((prev) => (prev + 1) % HISTORY_ERAS.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const created = createSafeWebGLRenderer({ preferHighPerf: true, antialias: true });
    if (!created) {
      setWebglFallback(true);
      return;
    }

    const { renderer, isSoftwareGl } = created;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const loginSky = new THREE.Color(0x0b1528);
    const duskSky = new THREE.Color(0x161124);
    scene.background = loginSky.clone();
    scene.fog = new THREE.FogExp2(0x0b1528, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      44,
      (mount.clientWidth || window.innerWidth) / Math.max(1, mount.clientHeight || window.innerHeight),
      0.2,
      180,
    );
    camera.position.set(11, 8, 15);
    _camTarget.copy(camera.position);

    // 3-point Himalayan chronicle lighting
    const hemi = new THREE.HemisphereLight(0x9bd0ff, 0x2a241e, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffdfb0, 2.3);
    keyLight.position.set(14, 22, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-16, 12, -14);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(0x38bdf8, 3.2, 22, 1.6);
    coreLight.position.set(0, 4.5, 0);
    scene.add(coreLight);

    // ─── Grounded Terrain Disc & Wireframe Genesis Lattice ───
    const disposables: Array<{ dispose: () => void }> = [];
    const registerMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };
    const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };

    const gridHelper = new THREE.GridHelper(64, 40, 0x38bdf8, 0x1e3a5f);
    gridHelper.position.y = -0.08;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.52;
    scene.add(gridHelper);

    const terraceMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.86, metalness: 0.14 }),
    );
    const goldTrimMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0xe6b552, roughness: 0.28, metalness: 0.88 }),
    );
    const runeGlowMat = registerMat(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );

    const daisBase = new THREE.Mesh(registerGeo(new THREE.CylinderGeometry(8.6, 9.8, 0.55, 16)), terraceMat);
    daisBase.position.y = -0.28;
    daisBase.receiveShadow = true;
    scene.add(daisBase);

    const daisTop = new THREE.Mesh(registerGeo(new THREE.CylinderGeometry(6.8, 7.4, 0.35, 12)), terraceMat);
    daisTop.position.y = 0.12;
    daisTop.receiveShadow = true;
    scene.add(daisTop);

    const outerRuneRing = new THREE.Mesh(registerGeo(new THREE.RingGeometry(8.2, 8.65, 48)), runeGlowMat);
    outerRuneRing.rotation.x = -Math.PI / 2;
    outerRuneRing.position.y = 0.04;
    scene.add(outerRuneRing);

    const goldCollar = new THREE.Mesh(registerGeo(new THREE.TorusGeometry(6.85, 0.09, 10, 48)), goldTrimMat);
    goldCollar.rotation.x = Math.PI / 2;
    goldCollar.position.y = 0.29;
    scene.add(goldCollar);

    // Distant sculpted Himalayan mountain ring (natural outdoor horizon)
    const peakMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x1d2b45, roughness: 0.94, metalness: 0.04 }),
    );
    const snowMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0xcbe4fa, roughness: 0.72, metalness: 0.08 }),
    );
    const peakGeo = registerGeo(new THREE.ConeGeometry(7.5, 17, 6));
    const snowGeo = registerGeo(new THREE.ConeGeometry(3.2, 6.2, 6));
    const peakGroup = new THREE.Group();
    const peakCount = 14;
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2;
      const dist = 32 + (i % 3) * 6;
      const sc = 0.75 + ((i * 37) % 10) * 0.09;
      const p = new THREE.Group();
      const body = new THREE.Mesh(peakGeo, peakMat);
      body.position.y = 8.2;
      const cap = new THREE.Mesh(snowGeo, snowMat);
      cap.position.y = 13.7;
      p.add(body, cap);
      p.position.set(Math.cos(ang) * dist, -0.5, Math.sin(ang) * dist);
      p.scale.set(sc * 1.35, sc, sc * 1.15);
      p.rotation.y = ang + 0.4;
      peakGroup.add(p);
    }
    scene.add(peakGroup);

    // ─── Era II: Composite Rising Towers & Level 1 Castle ───
    const models = new ModelLibrary();
    const towersGroup = new THREE.Group();
    const castleMesh = models.createBuildingMesh('citadel', false);
    castleMesh.position.set(0, 0.3, 0);
    castleMesh.scale.setScalar(1.38);
    castleMesh.rotation.y = Math.PI / 4;
    towersGroup.add(castleMesh);

    const crystalTower = models.createBuildingMesh('crystal_tower', false);
    crystalTower.position.set(-4.3, 0.3, -2.5);
    crystalTower.scale.setScalar(1.15);
    towersGroup.add(crystalTower);

    const arcaneTower = models.createBuildingMesh('arcane_tower', false);
    arcaneTower.position.set(4.3, 0.3, -2.5);
    arcaneTower.scale.setScalar(1.15);
    towersGroup.add(arcaneTower);

    const blueShrine = models.createBuildingMesh('blue_shrine', false);
    blueShrine.position.set(0, 0.3, -4.7);
    blueShrine.scale.setScalar(1.25);
    towersGroup.add(blueShrine);
    scene.add(towersGroup);

    // ─── Era I: Holographic Coding History Monoliths ───
    const monolithGroup = new THREE.Group();
    const monoSpecs = [
      {
        title: '// 01 GENESIS.ts',
        lines: ['seed = 204877;', 'mapSize = 2048 x 2048;', 'biomes = [SNOW, VALLEY];', 'status = "WORLD_READY";'],
        accent: '#38bdf8',
        ang: Math.PI * 0.16,
      },
      {
        title: '// 02 STARTER.ts',
        lines: ['food:    50000,', 'wood:    50000,', 'stone:   50000,', 'gold:    50000, crystal: 100'],
        accent: '#f7d272',
        ang: Math.PI * 0.84,
      },
      {
        title: '// 03 GARRISON.ts',
        lines: ['castleLevel: 1,', 'magar_T1:    100,', 'limbu_T1:    100,', 'thakuri_T1:  100'],
        accent: '#a78bfa',
        ang: Math.PI * 1.5,
      },
    ];
    const monoGeo = registerGeo(new THREE.PlaneGeometry(4.2, 3.1));
    const monolithMeshes: THREE.Mesh[] = [];
    for (const spec of monoSpecs) {
      const tex = createCodeMonolithTexture(spec.title, spec.lines, spec.accent);
      disposables.push(tex);
      const mat = registerMat(
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.86,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const m = new THREE.Mesh(monoGeo, mat);
      const r = 9.2;
      m.position.set(Math.cos(spec.ang) * r, 3.6, Math.sin(spec.ang) * r);
      m.lookAt(0, 3.2, 0);
      monolithGroup.add(m);
      monolithMeshes.push(m);
    }
    scene.add(monolithGroup);

    // ─── Era IV: Orbiting Holographic Code Ribbon Rings ───
    const ribbonTex = createCodeRingTexture();
    disposables.push(ribbonTex);
    const ribbonMat = registerMat(
      new THREE.MeshBasicMaterial({
        map: ribbonTex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const codeRing = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(8.9, 8.9, 0.85, 64, 1, true)),
      ribbonMat,
    );
    codeRing.position.y = 6.2;
    scene.add(codeRing);

    const haloMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xf7d272,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const haloRing = new THREE.Mesh(registerGeo(new THREE.RingGeometry(5.1, 5.38, 64)), haloMat);
    haloRing.rotation.x = Math.PI / 2 - 0.18;
    haloRing.position.y = 4.6;
    scene.add(haloRing);

    // ─── Era III: Real Articulated 3D Magar, Limbu & Thakuri Heroes ───
    const clansGroup = new THREE.Group();
    const plinthGeo = registerGeo(new THREE.CylinderGeometry(1.15, 1.32, 0.36, 8));

    const magarRig = buildMagarInfantryRig({});
    magarRig.root.scale.setScalar(1.32);
    magarRig.root.position.set(-3.4, 0.45, 3.1);
    magarRig.root.rotation.y = 0.45;
    const magarPlinth = new THREE.Mesh(plinthGeo, terraceMat);
    magarPlinth.position.set(-3.4, 0.28, 3.1);

    const limbuRig = buildLimbuArcherRig({});
    limbuRig.root.scale.setScalar(1.32);
    limbuRig.root.position.set(3.4, 0.45, 3.1);
    limbuRig.root.rotation.y = -0.45;
    const limbuPlinth = new THREE.Mesh(plinthGeo, terraceMat);
    limbuPlinth.position.set(3.4, 0.28, 3.1);

    const thakuriRig = buildThakuriCavalryRig({});
    thakuriRig.root.scale.setScalar(1.15);
    thakuriRig.root.position.set(0, 0.45, 4.7);
    thakuriRig.root.rotation.y = 0;
    const thakuriPlinth = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(1.45, 1.65, 0.36, 10)),
      terraceMat,
    );
    thakuriPlinth.position.set(0, 0.28, 4.7);

    clansGroup.add(magarPlinth, limbuPlinth, thakuriPlinth, magarRig.root, limbuRig.root, thakuriRig.root);
    scene.add(clansGroup);

    // ─── Floating Crystal & Code Ember Particles ───
    const partCount = isSoftwareGl ? 90 : 220;
    const partPos = new Float32Array(partCount * 3);
    const partSpd = new Float32Array(partCount);
    for (let i = 0; i < partCount; i++) {
      const ang = (i * 2.3999) % (Math.PI * 2);
      const rad = 2.5 + ((i * 19) % 100) * 0.16;
      partPos[i * 3] = Math.cos(ang) * rad;
      partPos[i * 3 + 1] = ((i * 13) % 100) * 0.13;
      partPos[i * 3 + 2] = Math.sin(ang) * rad;
      partSpd[i] = 0.45 + (i % 7) * 0.14;
    }
    const partGeo = registerGeo(new THREE.BufferGeometry());
    partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
    const partMat = registerMat(
      new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 0.18,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    const particles = new THREE.Points(partGeo, partMat);
    scene.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || window.innerWidth;
      const h = Math.max(1, mount.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Era camera & elevation state (exponentially damped — silky transitions!)
    let towerLift = 0;
    let clanLift = 0;
    let clockTime = 0;
    let lastNow = performance.now();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !('fenceSync' in gl)) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      clockTime += dt;

      const era = eraRef.current;
      const isSignedOff = modeRef.current === 'signed_off';

      // Palette mood shift on Sign-Off
      const targetSky = isSignedOff ? duskSky : loginSky;
      (scene.background as THREE.Color).lerp(targetSky, Math.min(1, dt * 2.5));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(targetSky, Math.min(1, dt * 2.5));
      }

      // Smooth Era staging elevations
      const targetTowerLift = era >= 1 || isSignedOff ? 0 : -1.85;
      const targetClanLift = era >= 2 || isSignedOff ? 0 : -1.35;
      towerLift = THREE.MathUtils.damp(towerLift, targetTowerLift, 3.8, dt);
      clanLift = THREE.MathUtils.damp(clanLift, targetClanLift, 4.2, dt);
      towersGroup.position.y = towerLift;
      clansGroup.position.y = clanLift;
      towersGroup.visible = towerLift > -1.78;
      clansGroup.visible = clanLift > -1.28;

      // Monoliths breathe and spotlight during Era I / Era IV
      const monoBoost = era === 0 ? 0.96 : era === 3 ? 0.72 : 0.42;
      for (let i = 0; i < monolithMeshes.length; i++) {
        const m = monolithMeshes[i];
        m.position.y = 3.55 + Math.sin(clockTime * 1.3 + i * 2.1) * 0.28;
        (m.material as THREE.MeshBasicMaterial).opacity = monoBoost;
      }
      monolithGroup.rotation.y += dt * (era === 0 ? 0.14 : 0.05);

      // Orbiting code rings & aura pulse
      codeRing.rotation.y -= dt * (era === 3 ? 0.26 : 0.12);
      ribbonTex.offset.x += dt * 0.06;
      (codeRing.material as THREE.MeshBasicMaterial).opacity = era === 3 ? 0.85 : era === 0 ? 0.58 : 0.3;
      haloRing.rotation.z += dt * 0.22;
      outerRuneRing.rotation.z -= dt * 0.18;
      coreLight.intensity = 2.6 + Math.sin(clockTime * 2.4) * 0.55;

      // Live articulated 3D troop animations on the dais!
      if (clansGroup.visible) {
        updateMagarRigPose(magarRig, era === 2 ? 'attack' : 'idle', clockTime, dt);
        updateLimbuRigPose(limbuRig, era === 2 ? 'attack' : 'idle', clockTime + 0.8, dt);
        updateThakuriRigPose(thakuriRig, era === 2 ? 'rally' : era === 3 ? 'gallop' : 'idle', clockTime, dt);
      }

      // Drifting crystal/code embers upward
      const posAttr = partGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < partCount; i++) {
        let py = posAttr.getY(i) + partSpd[i] * dt;
        if (py > 12.5) py = 0.2;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
      particles.rotation.y += dt * 0.05;

      // Smooth cinematic orbital camera per Era
      const orbitAngle = clockTime * (isSignedOff ? 0.08 : 0.13);
      if (era === 0) {
        _camDesired.set(Math.cos(orbitAngle) * 16.5, 9.5, Math.sin(orbitAngle) * 16.5);
        _lookDesired.set(0, 3.0, 0);
      } else if (era === 1) {
        _camDesired.set(Math.cos(orbitAngle * 1.1) * 12.8, 6.8, Math.sin(orbitAngle * 1.1) * 12.8);
        _lookDesired.set(0, 2.8, -0.5);
      } else if (era === 2) {
        const sway = Math.sin(clockTime * 0.45) * 4.5;
        _camDesired.set(sway, 4.4, 12.6);
        _lookDesired.set(0, 1.9, 2.8);
      } else {
        _camDesired.set(Math.cos(orbitAngle) * 15.8, 8.2 + Math.sin(clockTime * 0.3) * 1.2, Math.sin(orbitAngle) * 15.8);
        _lookDesired.set(0, 2.7, 0);
      }

      _camTarget.x = THREE.MathUtils.damp(_camTarget.x, _camDesired.x, 2.4, dt);
      _camTarget.y = THREE.MathUtils.damp(_camTarget.y, _camDesired.y, 2.4, dt);
      _camTarget.z = THREE.MathUtils.damp(_camTarget.z, _camDesired.z, 2.4, dt);
      _lookTarget.x = THREE.MathUtils.damp(_lookTarget.x, _lookDesired.x, 2.6, dt);
      _lookTarget.y = THREE.MathUtils.damp(_lookTarget.y, _lookDesired.y, 2.6, dt);
      _lookTarget.z = THREE.MathUtils.damp(_lookTarget.z, _lookDesired.z, 2.6, dt);

      camera.position.copy(_camTarget);
      camera.lookAt(_lookTarget);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      disposables.forEach((d) => d.dispose());
      disposeSafeWebGLRenderer(renderer);
    };
  }, []);

  const era = HISTORY_ERAS[activeEra];
  const isSignedOff = mode === 'signed_off';
  const isLoading = mode === 'loading_cloud';

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#0b1528]">
      {/* Dedicated WebGL Mount */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Pure CSS Fallback when WebGL is disabled */}
      {webglFallback && (
        <div
          className="fixed inset-0 z-0 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, #1d3557 0%, #0b1528 58%, #050a14 100%)',
          }}
        >
          <div className="text-center opacity-20 select-none pointer-events-none">
            <Castle className="w-40 h-40 text-[#f7d272] mx-auto" />
          </div>
        </div>
      )}

      {/* Top Title Header (keeps center 3D scene completely unobstructed!) */}
      <header className="fixed top-2 sm:top-3 [@media(max-height:520px)]:top-1.5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1 pointer-events-none px-3 text-center max-w-[96vw]">
        <div className="hud-surface rounded-xl px-3.5 py-1.5 [@media(max-height:520px)]:py-1 flex flex-col items-center gap-0.5">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-[#fde047] shrink-0" />
            <h1 className="font-display text-sm sm:text-xl [@media(max-height:520px)]:text-sm font-bold text-[#ffe49c] tracking-wide whitespace-nowrap">
              Empire of the Rising Towers
            </h1>
          </div>
          <span className="text-[9.5px] sm:text-[10.5px] font-semibold tracking-widest uppercase text-[#e5cfa8]">
            EMFRW2 · Developed by Dinkar
          </span>
        </div>
        <div className="rounded-lg bg-[#0a1222]/90 border border-[#38bdf8]/40 px-2.5 py-0.5 flex items-center gap-1.5 text-[10px] font-mono-num text-[#bae6fd] max-w-full overflow-hidden [@media(max-height:460px)]:hidden">
          <Code2 className="w-3 h-3 text-[#38bdf8] shrink-0" />
          <span className="truncate">{era.codeLine}</span>
        </div>
      </header>

      {/* Collapsible Unified Bottom Control & Auth Dock (zero side-panel clutter) */}
      <div className="fixed bottom-2 sm:bottom-3 [@media(max-height:520px)]:bottom-1.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 w-[min(920px,96vw)]">
        <button
          type="button"
          onClick={() => setUiCollapsed((v) => !v)}
          className="hud-surface rounded-lg px-2.5 py-0.5 text-[10px] font-semibold text-[#ffe49c] flex items-center gap-1 cursor-pointer hover:border-[#ffe49c]"
        >
          {uiCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span>{uiCollapsed ? 'Show Login & History' : 'Hide Controls'}</span>
        </button>

        {!uiCollapsed && (
          <div className="hud-surface rounded-xl p-2 sm:p-3 [@media(max-height:520px)]:p-2 w-full flex flex-col gap-2 [@media(max-height:520px)]:gap-1.5">
            {/* Era Timeline Selector + Narration */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto dock-scroll">
                {HISTORY_ERAS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAutoCycle(false);
                      setActiveEra(item.id);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[10.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      activeEra === item.id ? 'ornate-btn-active' : 'ornate-btn text-[#c8b08a]'
                    }`}
                  >
                    {item.tag}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-[#e5cfa8] sm:text-right truncate">
                <span className="font-display font-bold text-[#ffe49c]">{era.title}:</span>{' '}
                {era.summary}
              </div>
            </div>

            {/* Starter Kingdom Pack Chips + Primary Auth CTA */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2 border-t border-[#d6a244]/25">
              {/* Starter Pack Summary */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded-lg bg-[#18100a] border border-[#f7d272]/40 px-2.5 py-1 font-mono-num text-[#fde68a] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#facc15]" />
                  50K All Resources
                </span>
                <span className="rounded-lg bg-[#0d1c2e] border border-[#38bdf8]/45 px-2.5 py-1 font-mono-num text-[#9ee8ff] flex items-center gap-1">
                  <Gem className="w-3 h-3 text-[#38bdf8]" />
                  100 Blue Crystal
                </span>
                <span className="rounded-lg bg-[#221214] border border-[#f87171]/40 px-2.5 py-1 font-mono-num text-[#fecaca] flex items-center gap-1">
                  <Swords className="w-3 h-3 text-[#f87171]" />
                  100× Magar · Limbu · Thakuri (Lv.1 T1)
                </span>
                <span className="rounded-lg bg-[#1c160c] border border-[#d6a244]/45 px-2.5 py-1 font-mono-num text-[#ffe49c] flex items-center gap-1">
                  <Castle className="w-3 h-3 text-[#f7d272]" />
                  Castle Lv.1
                </span>
              </div>

              {/* Login / Sign-Off Action Area */}
              <div className="flex flex-col items-stretch sm:items-end gap-1 shrink-0">
                {isSignedOff && (
                  <div className="text-[11px] font-semibold text-[#86efac] flex items-center gap-1 sm:justify-end">
                    <Shield className="w-3.5 h-3.5" />
                    <span>
                      {lastSignedOffName ? `${lastSignedOffName} signed off safely.` : 'Signed off safely.'} Progress saved to cloud.
                    </span>
                  </div>
                )}

                {isLoading ? (
                  <div className="ornate-btn rounded-xl px-5 py-2.5 text-sm font-bold text-[#ffe49c] flex items-center justify-center gap-2">
                    <div className="w-4 h-4 rounded-full border-2 border-[#ffe49c] border-t-transparent animate-spin" />
                    <span>Restoring Kingdom...</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {onPlayOffline && (isNativeApk || !!errorMsg) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onPlayOffline}
                        className={`${
                          isNativeApk ? 'ornate-btn-gold' : 'ornate-btn-active'
                        } rounded-xl px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap`}
                      >
                        <Smartphone className="w-4 h-4" />
                        <span>{isSignedOff ? 'Continue on Device' : 'Play on Device'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={onSignIn}
                      className={`${
                        isNativeApk && onPlayOffline ? 'ornate-btn text-[#e5cfa8]' : 'ornate-btn-gold'
                      } rounded-xl px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap`}
                    >
                      <LogIn className="w-4 h-4" />
                      <span>
                        {busy
                          ? 'Connecting...'
                          : isSignedOff
                            ? 'Log In with Google'
                            : 'Sign In with Google'}
                      </span>
                    </button>
                  </div>
                )}

                {isNativeApk && !errorMsg && (
                  <div className="text-[10px] text-[#bae6fd] font-medium max-w-sm sm:text-right leading-snug">
                    Android APK saves your kingdom directly on this device. Google OAuth is blocked inside embedded WebViews.
                  </div>
                )}

                {errorMsg && (
                  <div className="text-[11px] text-[#fca5a5] font-medium max-w-sm sm:text-right leading-snug">
                    {errorMsg}
                  </div>
                )}

                {onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#d4b67c]/85 hover:text-[#ffe49c] underline-offset-2 hover:underline cursor-pointer"
                  >
                    <Shield className="w-3 h-3" />
                    <span>Admin Portal</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
