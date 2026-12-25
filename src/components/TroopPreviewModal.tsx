import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Flag,
  Footprints,
  Pause,
  Pickaxe,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Swords,
  Wind,
  X,
} from 'lucide-react';
import {
  MagarAnimState,
  MagarRigRefs,
  buildMagarInfantryRig,
  disposeRigObject,
  updateMagarRigPose,
} from '../game/magarRig';
import {
  LimbuAnimState,
  LimbuRigRefs,
  buildLimbuArcherRig,
  updateLimbuRigPose,
} from '../game/limbuRig';
import {
  ThakuriAnimState,
  ThakuriRigRefs,
  buildThakuriCavalryRig,
  updateThakuriRigPose,
} from '../game/thakuriRig';
import { TROOP_TYPES, TroopType } from '../game/types';
import { createSafeWebGLRenderer, disposeSafeWebGLRenderer } from '../game/webglSupport';

interface TroopPreviewModalProps {
  initialTroop?: TroopType;
  onClose: () => void;
}

type AnyAnimState = MagarAnimState | LimbuAnimState | ThakuriAnimState;

interface StateTabDef {
  id: AnyAnimState;
  label: string;
  shortLabel: string;
  icon: typeof Shield;
}

interface TroopMetaDef {
  id: TroopType;
  title: string;
  shortTitle: string;
  subtitle: string;
  sheetUrl: string;
  sheetAlt: string;
  camPos: [number, number, number];
  camTarget: [number, number, number];
  rockPos: [number, number, number];
  sparkOrigin: [number, number, number];
  tabs: StateTabDef[];
}

const TROOP_ORDER: TroopType[] = ['magar', 'limbu', 'thakuri'];

const TROOP_META: Record<TroopType, TroopMetaDef> = {
  magar: {
    id: 'magar',
    title: 'Magar Infantry',
    shortTitle: 'Magar',
    subtitle: 'Dhaka Topi · Curved Khukuri · Carved Dhaal Shield · Mining Pickaxe',
    sheetUrl: '/assets/aistudio/Magar_Infantry_Animation_Sheet_e4a88c7b.png',
    sheetAlt: 'Magar Infantry animation reference sheet',
    camPos: [1.38, 1.04, 2.42],
    camTarget: [0.02, 0.54, 0.14],
    rockPos: [0.14, 0, 0.88],
    sparkOrigin: [0.06, 0.28, 0.68],
    tabs: [
      { id: 'idle', label: 'Idle', shortLabel: 'Idle', icon: Shield },
      { id: 'walk', label: 'Walking', shortLabel: 'Walk', icon: Footprints },
      { id: 'attack', label: 'Attacking', shortLabel: 'Attack', icon: Swords },
      { id: 'mine', label: 'Mining', shortLabel: 'Mine', icon: Pickaxe },
    ],
  },
  limbu: {
    id: 'limbu',
    title: 'Limbu Archer',
    shortTitle: 'Limbu',
    subtitle: 'Feathered Headband · Recurve Bow · Quiver · Arrow Streak · Pickaxe',
    sheetUrl: '/assets/aistudio/Limbu_Archer_Animation_Reference_Sheet_40aad62f.png',
    sheetAlt: 'Limbu Archer animation reference sheet',
    camPos: [1.46, 1.06, 2.52],
    camTarget: [0.02, 0.56, 0.16],
    rockPos: [0.16, 0, 0.88],
    sparkOrigin: [0.08, 0.28, 0.68],
    tabs: [
      { id: 'idle', label: 'Idle', shortLabel: 'Idle', icon: Shield },
      { id: 'walk', label: 'Walking', shortLabel: 'Walk', icon: Footprints },
      { id: 'attack', label: 'Attacking', shortLabel: 'Attack', icon: Swords },
      { id: 'mine', label: 'Mining', shortLabel: 'Mine', icon: Pickaxe },
    ],
  },
  thakuri: {
    id: 'thakuri',
    title: 'Thakuri Cavalry',
    shortTitle: 'Thakuri',
    subtitle: 'Bay Warhorse · Caparison · Talwar Saber · Royal Cape · Nepal Standard',
    sheetUrl: '/assets/aistudio/Thakuri_Cavalry_Animation_Sheet_cef2e83e.png',
    sheetAlt: 'Thakuri Cavalry animation reference sheet',
    camPos: [2.62, 1.72, 3.88],
    camTarget: [0, 0.98, 0.08],
    rockPos: [0.48, 0, 0.96],
    sparkOrigin: [0.42, 0.34, 0.78],
    tabs: [
      { id: 'idle', label: 'Idle', shortLabel: 'Idle', icon: Shield },
      { id: 'walk', label: 'Walking', shortLabel: 'Walk', icon: Footprints },
      { id: 'gallop', label: 'Gallop', shortLabel: 'Gallop', icon: Wind },
      { id: 'attack', label: 'Attack', shortLabel: 'Attack', icon: Swords },
      { id: 'rally', label: 'Rally', shortLabel: 'Rally', icon: Flag },
      { id: 'defend', label: 'Defend', shortLabel: 'Defend', icon: ShieldCheck },
      { id: 'mine', label: 'Mine', shortLabel: 'Mine', icon: Pickaxe },
    ],
  },
};

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: 'spark' | 'dust' | 'hoof';
}

type ActiveRig =
  | { type: 'magar'; refs: MagarRigRefs }
  | { type: 'limbu'; refs: LimbuRigRefs }
  | { type: 'thakuri'; refs: ThakuriRigRefs };

function buildRig(type: TroopType): ActiveRig {
  if (type === 'magar') {
    return { type: 'magar', refs: buildMagarInfantryRig({ includeSelectionRing: false }) };
  }
  if (type === 'limbu') {
    return { type: 'limbu', refs: buildLimbuArcherRig({ includeSelectionRing: false }) };
  }
  return { type: 'thakuri', refs: buildThakuriCavalryRig({ includeSelectionRing: false }) };
}

export function TroopPreviewModal({ initialTroop = 'magar', onClose }: TroopPreviewModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [troopType, setTroopType] = useState<TroopType>(initialTroop);
  const [animState, setAnimState] = useState<AnyAnimState>('idle');
  const [isPlaying, setIsPlaying] = useState(true);
  const [autoRotate, setAutoRotate] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [scrubPct, setScrubPct] = useState(0);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const troopTypeRef = useRef<TroopType>(troopType);
  const animStateRef = useRef<AnyAnimState>(animState);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const resetCamRef = useRef<((targetTroop?: TroopType) => void) | null>(null);
  const scrubPhaseRef = useRef<number | null>(null);

  useEffect(() => {
    troopTypeRef.current = troopType;
    scrubPhaseRef.current = null;
    setScrubPct(0);
    animStateRef.current = 'idle';
    setAnimState('idle');
    resetCamRef.current?.(troopType);
  }, [troopType]);

  useEffect(() => {
    animStateRef.current = animState;
    scrubPhaseRef.current = null;
    setScrubPct(0);
  }, [animState]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1f222a);
    scene.fog = new THREE.Fog(0x1f222a, 6.5, 13.5);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 30);
    const initMeta = TROOP_META[troopTypeRef.current];
    camera.position.set(...initMeta.camPos);

    const created = createSafeWebGLRenderer({ preferHighPerf: false, antialias: true, alpha: false });
    if (!created) {
      setWebglUnavailable(true);
      return;
    }
    const { renderer, isSoftwareGl } = created;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initMeta.camTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.3;
    controls.maxDistance = 6.2;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = 0.22;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.05;
    controls.update();

    resetCamRef.current = (targetTroop?: TroopType) => {
      const m = TROOP_META[targetTroop ?? troopTypeRef.current];
      camera.position.set(...m.camPos);
      controls.target.set(...m.camTarget);
      controls.update();
    };

    // Studio three-point lighting + warm bounce
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x2c3242, 0.98);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3dc, 2.2);
    keyLight.position.set(3.2, 4.8, 2.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.6;
    keyLight.shadow.camera.right = 2.6;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ac6ff, 0.98);
    rimLight.position.set(-2.8, 2.8, -2.8);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xffb566, 0.68, 7);
    fillLight.position.set(-1.6, 1.1, 2.0);
    scene.add(fillLight);

    // Carved dark stone plinth with burnished gold rim (top flush at y = 0)
    const plinthGroup = new THREE.Group();
    const plinthGeo = new THREE.CylinderGeometry(1.38, 1.52, 0.14, 40);
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x2f333d, roughness: 0.78, metalness: 0.12 });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.07;
    plinth.receiveShadow = true;

    const rimGeo = new THREE.TorusGeometry(1.385, 0.02, 10, 56);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd9b057, roughness: 0.28, metalness: 0.88 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.002;

    const floorGeo = new THREE.CircleGeometry(7.5, 40);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x181a21, roughness: 0.94 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.14;
    floor.receiveShadow = true;

    plinthGroup.add(plinth, rim, floor);
    scene.add(plinthGroup);

    // Craggy mining rock boulder cluster positioned dynamically for each class's pickaxe strike zone
    const rockGroup = new THREE.Group();
    rockGroup.position.set(...initMeta.rockPos);
    rockGroup.visible = false;
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7b756f, roughness: 0.92, metalness: 0.06, flatShading: true });
    const rockDarkMat = new THREE.MeshStandardMaterial({ color: 0x4f4a45, roughness: 0.94, flatShading: true });
    const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), rockMat);
    mainRock.scale.set(1.18, 0.86, 0.92);
    mainRock.position.set(0, 0.18, 0);
    mainRock.rotation.set(0.3, 0.8, 0.15);
    mainRock.castShadow = true;
    mainRock.receiveShadow = true;
    const subRock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), rockDarkMat);
    subRock1.position.set(-0.22, 0.09, -0.06);
    subRock1.rotation.set(0.5, 0.2, 0.4);
    subRock1.castShadow = true;
    const subRock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), rockMat);
    subRock2.position.set(0.22, 0.07, -0.1);
    subRock2.rotation.set(0.2, 0.9, 0.1);
    subRock2.castShadow = true;
    const oreVeinMat = new THREE.MeshStandardMaterial({
      color: 0xf1b94e,
      emissive: 0x78440a,
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.22,
    });
    const oreVein = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), oreVeinMat);
    oreVein.position.set(-0.08, 0.22, -0.17);
    const impactGlowLight = new THREE.PointLight(0xff9224, 0, 3.0);
    impactGlowLight.position.set(-0.06, 0.26, -0.22);
    rockGroup.add(mainRock, subRock1, subRock2, oreVein, impactGlowLight);
    scene.add(rockGroup);

    // Active rig inside single WebGL context
    let activeRig: ActiveRig = buildRig(troopTypeRef.current);
    scene.add(activeRig.refs.root);

    // Mini particle pool for fiery orange/gold sparks, rock dust, and cavalry hoof dust puffs
    const sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.12);
    const dustGeo = new THREE.DodecahedronGeometry(0.048, 0);
    const hoofGeo = new THREE.DodecahedronGeometry(0.065, 0);
    const particlePool: Particle[] = [];
    const particleGroup = new THREE.Group();
    scene.add(particleGroup);

    const disposeParticle = (p: Particle) => {
      particleGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    };

    const clearParticles = () => {
      while (particlePool.length > 0) {
        disposeParticle(particlePool.pop()!);
      }
    };

    const spawnMiningImpact = (originCoords: [number, number, number]) => {
      impactGlowLight.intensity = 4.6;
      const origin = new THREE.Vector3(...originCoords);
      for (let i = 0; i < 22; i++) {
        const isSpark = i < 15;
        const mat = new THREE.MeshBasicMaterial({
          color: isSpark ? (i % 3 === 0 ? 0xffef9e : i % 2 === 0 ? 0xff9a2e : 0xffc850) : 0xb3a89d,
          transparent: true,
          opacity: isSpark ? 1.0 : 0.78,
          depthWrite: false,
          blending: isSpark ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
        const mesh = new THREE.Mesh(isSpark ? sparkGeo : dustGeo, mat);
        mesh.position.copy(origin);
        const angle = (Math.random() - 0.5) * Math.PI * 1.5;
        const speed = isSpark ? 1.25 + Math.random() * 1.65 : 0.48 + Math.random() * 0.72;
        const vy = isSpark ? 1.25 + Math.random() * 1.75 : 0.6 + Math.random() * 0.9;
        const vel = new THREE.Vector3(Math.sin(angle) * speed, vy, (Math.random() - 0.45) * speed * 0.85);
        particleGroup.add(mesh);
        particlePool.push({
          mesh,
          vel,
          life: 0,
          maxLife: isSpark ? 0.5 + Math.random() * 0.32 : 0.68 + Math.random() * 0.32,
          kind: isSpark ? 'spark' : 'dust',
        });
      }
    };

    const spawnHoofDust = () => {
      for (let i = 0; i < 5; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xc2b29a : 0x9b8e7b,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(hoofGeo, mat);
        mesh.position.set(
          (Math.random() - 0.5) * 0.48,
          0.06,
          -0.35 - Math.random() * 0.45,
        );
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.38,
          0.32 + Math.random() * 0.35,
          -0.65 - Math.random() * 0.45,
        );
        particleGroup.add(mesh);
        particlePool.push({
          mesh,
          vel,
          life: 0,
          maxLife: 0.58 + Math.random() * 0.25,
          kind: 'hoof',
        });
      }
    };

    const resetRigCounters = () => {
      activeRig.refs.prevMinePhase = 0;
      activeRig.refs.mineImpactFired = false;
      activeRig.refs.prevAttackPhase = 0;
      if (activeRig.type === 'limbu') {
        activeRig.refs.arrowReleasedFired = false;
        activeRig.refs.streakFlightT = 0;
      } else if (activeRig.type === 'thakuri') {
        activeRig.refs.prevHoofPhase = 0;
      }
    };

    let raf = 0;
    let simTime = 0;
    let lastTs = performance.now();
    let prevTroop: TroopType = troopTypeRef.current;
    let prevState: AnyAnimState = animStateRef.current;

    const animate = (ts: number) => {
      raf = requestAnimationFrame(animate);
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const curTroop = troopTypeRef.current;
      const curState = animStateRef.current;
      const meta = TROOP_META[curTroop];

      if (curTroop !== prevTroop) {
        scene.remove(activeRig.refs.root);
        disposeRigObject(activeRig.refs.root);
        activeRig = buildRig(curTroop);
        scene.add(activeRig.refs.root);
        rockGroup.position.set(...meta.rockPos);
        rockGroup.visible = curState === 'mine';
        prevTroop = curTroop;
        prevState = curState;
        impactGlowLight.intensity = 0;
        clearParticles();
      } else if (curState !== prevState) {
        prevState = curState;
        rockGroup.visible = curState === 'mine';
        resetRigCounters();
        impactGlowLight.intensity = 0;
        clearParticles();
      }

      if (isPlayingRef.current) {
        simTime += rawDt;
      }

      let attackOverride: number | undefined;
      let mineOverride: number | undefined;
      let strideOverride: number | undefined;
      if (scrubPhaseRef.current !== null) {
        const sp = scrubPhaseRef.current;
        if (curState === 'attack') attackOverride = sp;
        else if (curState === 'mine') mineOverride = sp;
        else if (curState === 'walk' || curState === 'gallop') strideOverride = sp * Math.PI * 2;
      }

      const effDt = scrubPhaseRef.current !== null ? 0 : isPlayingRef.current ? rawDt : 0.016;
      let mineImpact = false;
      let hoofDust = false;

      if (activeRig.type === 'magar') {
        const res = updateMagarRigPose(
          activeRig.refs,
          (curState as MagarAnimState) || 'idle',
          simTime,
          effDt,
          {
            attackProgress: attackOverride,
            mineProgress: mineOverride,
            strideAngle: strideOverride,
            enableSlashVfx: true,
          },
        );
        mineImpact = res.mineImpactTriggered;
      } else if (activeRig.type === 'limbu') {
        const res = updateLimbuRigPose(
          activeRig.refs,
          (curState as LimbuAnimState) || 'idle',
          simTime,
          effDt,
          {
            attackProgress: attackOverride,
            mineProgress: mineOverride,
            strideAngle: strideOverride,
            enableArrowVfx: true,
          },
        );
        mineImpact = res.mineImpactTriggered;
      } else {
        const res = updateThakuriRigPose(
          activeRig.refs,
          (curState as ThakuriAnimState) || 'idle',
          simTime,
          effDt,
          {
            attackProgress: attackOverride,
            mineProgress: mineOverride,
            strideAngle: strideOverride,
            enableSlashVfx: true,
          },
        );
        mineImpact = res.mineImpactTriggered;
        hoofDust = res.hoofDustPulse;
      }

      if (curState === 'mine' && mineImpact && (isPlayingRef.current || scrubPhaseRef.current !== null)) {
        spawnMiningImpact(meta.sparkOrigin);
        mainRock.position.y = 0.155;
      }
      if (hoofDust && (isPlayingRef.current || scrubPhaseRef.current !== null)) {
        spawnHoofDust();
      }

      mainRock.position.y = THREE.MathUtils.damp(mainRock.position.y, 0.18, 16, rawDt);
      impactGlowLight.intensity = THREE.MathUtils.damp(impactGlowLight.intensity, 0, 5, rawDt);

      // Update sparks, rock dust & hoof dust
      for (let i = particlePool.length - 1; i >= 0; i--) {
        const p = particlePool[i];
        p.life += rawDt;
        if (p.life >= p.maxLife) {
          disposeParticle(p);
          particlePool.splice(i, 1);
          continue;
        }
        const t = p.life / p.maxLife;
        if (p.kind === 'hoof') {
          p.vel.y -= 0.4 * rawDt;
          p.mesh.position.addScaledVector(p.vel, rawDt);
          p.mesh.scale.setScalar(0.85 + t * 1.9);
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.54 * (1 - t);
        } else {
          const isSpark = p.kind === 'spark';
          p.vel.y -= (isSpark ? 5.6 : 2.6) * rawDt;
          p.mesh.position.addScaledVector(p.vel, rawDt);
          if (p.mesh.position.y < 0.02) {
            p.mesh.position.y = 0.02;
            p.vel.y *= -0.25;
          }
          if (isSpark) {
            p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
            p.mesh.scale.setScalar(Math.max(0.2, 1 - t * 0.7));
          } else {
            p.mesh.scale.setScalar(0.8 + t * 1.4);
            p.mesh.rotation.x += rawDt * 2.5;
          }
          (p.mesh.material as THREE.MeshBasicMaterial).opacity =
            (isSpark ? 0.98 : 0.75) * (1 - t * t);
        }
      }

      controls.autoRotate = autoRotateRef.current && isPlayingRef.current;
      controls.update();
      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(animate);

    const onResize = () => {
      if (!mountRef.current) return;
      const w = Math.max(240, mountRef.current.clientWidth);
      const h = Math.max(240, mountRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      clearParticles();
      sparkGeo.dispose();
      dustGeo.dispose();
      hoofGeo.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      rockMat.dispose();
      rockDarkMat.dispose();
      oreVeinMat.dispose();
      mainRock.geometry.dispose();
      subRock1.geometry.dispose();
      subRock2.geometry.dispose();
      oreVein.geometry.dispose();
      disposeRigObject(activeRig.refs.root);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      disposeSafeWebGLRenderer(renderer);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const meta = TROOP_META[troopType];
  const stats = TROOP_TYPES[troopType];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} 3D Preview`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ornate-panel w-full max-w-[680px] rounded-xl overflow-hidden flex flex-col border border-[#e7c275]/65 shadow-2xl">
        {/* Header with Unified Troop Class Switcher */}
        <header className="px-3.5 py-2.5 border-b border-[#d6a244]/35 flex flex-col gap-2 bg-[#140e09]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#ffe49c] tracking-wide truncate">
                {meta.title}
              </h2>
              <p className="text-[10px] text-[#c8b08a] truncate">{meta.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D preview"
              className="ornate-btn rounded-lg p-1.5 text-[#f7ebd1] hover:text-[#ffe49c] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Troop classes">
            {TROOP_ORDER.map((id) => {
              const tMeta = TROOP_META[id];
              const active = troopType === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTroopType(id)}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap truncate ${
                    active ? 'ornate-btn-active text-[#ffe49c]' : 'ornate-btn text-[#c8b08a]'
                  }`}
                >
                  <span className="hidden sm:inline">{tMeta.title}</span>
                  <span className="sm:hidden">{tMeta.shortTitle}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* 3D Viewport (with clean 2D reference sheet fallback per class if WebGL is unavailable) */}
        <div
          ref={mountRef}
          className="relative w-full h-[290px] sm:h-[380px] bg-[#1f222a] touch-none select-none overflow-hidden"
        >
          {webglUnavailable ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-3 gap-2">
              <img
                src={meta.sheetUrl}
                alt={meta.sheetAlt}
                className="max-h-[82%] max-w-full object-contain rounded border border-[#e7c275]/35"
              />
              <span className="text-[10px] text-[#e7c275]/85 text-center">
                3D viewport unavailable in this browser session — showing {meta.shortTitle} sheet ({animState})
              </span>
            </div>
          ) : (
            <span className="pointer-events-none absolute left-2.5 top-2.5 text-[10px] text-[#e7c275]/80 font-mono-num">
              Drag to rotate · Scroll/pinch to zoom
            </span>
          )}
        </div>

        {/* Animation State Tabs & Controls */}
        <div className="p-3 bg-[#15100b] border-t border-[#d6a244]/30 flex flex-col gap-2.5">
          <div
            className={`grid gap-1.5 ${meta.tabs.length > 4 ? 'grid-cols-4 sm:grid-cols-7' : 'grid-cols-4'}`}
            role="tablist"
            aria-label="Animation states"
          >
            {meta.tabs.map(({ id, label, shortLabel, icon: Icon }) => {
              const active = animState === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setAnimState(id)}
                  className={`px-1 sm:px-1.5 py-2 rounded-lg text-[10.5px] sm:text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors min-w-0 ${
                    active ? 'ornate-btn-active text-[#ffe49c]' : 'ornate-btn text-[#dfd0b8]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap truncate">{label}</span>
                  <span className="sm:hidden whitespace-nowrap truncate">{shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Playback & Camera Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !isPlaying;
                  if (next) scrubPhaseRef.current = null;
                  setIsPlaying(next);
                }}
                className="ornate-btn px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-[#f7ebd1] flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                aria-pressed={autoRotate}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  autoRotate ? 'ornate-btn-active text-[#ffe49c]' : 'ornate-btn text-[#c8b08a]'
                }`}
              >
                Turntable
              </button>
              <button
                type="button"
                onClick={() => resetCamRef.current?.()}
                className="ornate-btn px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-[#f7ebd1] flex items-center gap-1 cursor-pointer"
                title="Reset camera angle"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {animState !== 'idle' && animState !== 'rally' && animState !== 'defend' && (
              <label className="flex items-center gap-2 text-[10px] text-[#c8b08a] font-mono-num">
                <span>Pose</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={scrubPct}
                  onChange={(e) => {
                    const pct = Number(e.target.value);
                    setScrubPct(pct);
                    setIsPlaying(false);
                    scrubPhaseRef.current = pct / 100;
                  }}
                  aria-label="Scrub animation pose"
                  className="w-24 sm:w-28 accent-[#e7c275] cursor-pointer"
                />
                <span className="w-7 text-right">{scrubPct}%</span>
              </label>
            )}
          </div>

          {/* Real Troop Stats Summary */}
          <div className="pt-2 border-t border-white/10 grid grid-cols-5 gap-1 text-center font-mono-num text-[10px]">
            <div>
              <div className="text-[#a89578]">HP</div>
              <div className="text-[#f7ebd1] font-semibold">{stats.hp}</div>
            </div>
            <div>
              <div className="text-[#a89578]">ATK</div>
              <div className="text-[#f7ebd1] font-semibold">{stats.attack}</div>
            </div>
            <div>
              <div className="text-[#a89578]">DEF</div>
              <div className="text-[#f7ebd1] font-semibold">{stats.defense}</div>
            </div>
            <div>
              <div className="text-[#a89578]">SPD</div>
              <div className="text-[#f7ebd1] font-semibold">{stats.speed}</div>
            </div>
            <div>
              <div className="text-[#a89578]">LOAD</div>
              <div className="text-[#f7ebd1] font-semibold">{stats.carryCapacity}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
