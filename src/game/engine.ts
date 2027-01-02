import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sfx } from './audio';
import { animateWaveFlags, ModelLibrary, WaveFlagEntry } from './models';
import { MagarAnimState, MagarRigRefs, updateMagarRigPose } from './magarRig';
import { LimbuAnimState, LimbuRigRefs, updateLimbuRigPose } from './limbuRig';
import { ThakuriAnimState, ThakuriRigRefs, updateThakuriRigPose } from './thakuriRig';
import { createSafeWebGLRenderer, disposeSafeWebGLRenderer } from './webglSupport';
import { KingdomScene } from './kingdom';
import { getCastleSkinDef, getSkinEffectiveBuffs, readCastleSkinState } from './castleSkins';
import {
  applyCastleSkinToGroup,
  ensureBarrierDome,
  updateBarrierDome,
  updateCastleAuraGroup,
} from './castleSkinVisual';
import {
  canResolveMonsterStrike,
  getMonsterMeleeReach,
  getMonsterStrikeDamage,
  getTroopHpBarColor,
  MONSTER_ATTACK_CYCLE,
  MONSTER_DEATH_FALL_SECONDS,
  MONSTER_WINDUP,
  monsterWindupProgress,
  selectMonsterCleaveTargets,
  TROOP_HIT_FLASH_SECONDS,
} from './monsterCombat';
import { MOTION, travelPhase, workerPosition } from './motionTiming';
import { createAttack, advanceAttack, canCommitAttack, segmentSphereContact, monsterBodyVolume, HIT_REACTION_SECONDS, hitReaction, type AttackAction, type StrikeTarget, type Point3 } from './combatSync';
import { MeadowDetail } from './meadowDetail';
import { RealmEffects } from './realmEffects';
import { GroundingShadows, type GroundAnchor } from './groundingShadows';
import {
  CitadelGatePoints,
  NavProgressState,
  computeCitadelGatePoints,
  createNavState,
  findGridPath,
  isPastGateThreshold,
  resetNavProgress,
  tickStuckWatchdog,
} from './pathfinding';
import {
  applyPacedMonsterDamage,
  estimateMiningFinishSec,
  getMonsterTargetDuration,
  getResourceNodeLevel,
  getResourceReserveCap,
} from './pacing';
import { buildTileSprites, generateWorld2048, grassTint, hash2 } from './terrain';
import {
  ACTIVE_CHUNK_RADIUS,
  BIOME_INFO,
  BUILDINGS,
  BuildingType,
  CASTLE_ROTATION_DEG,
  CASTLE_ROTATION_RAD,
  CHUNK_SIZE,
  CHUNKS_PER_SIDE,
  COURTYARD_UNIT_KM,
  ControlMode,
  DEFAULT_SEED,
  GameSnapshot,
  GraphicsQuality,
  HOME_X,
  HOME_Y,
  KINGDOM_LANDMARKS,
  KINGDOM_PLOT_BUILDINGS,
  KINGDOM_PLOT_SLOTS,
  KingdomLandmarkId,
  KingdomPlotBuildingType,
  KingdomPlotState,
  LOCAL_CANVAS_TILES,
  MONSTER_TYPES,
  MissionSnapshot,
  MonsterType,
  QUEST_DEFS,
  QuestId,
  QuestSnapshot,
  RECENTER_MARGIN,
  RESEARCH_DEFS,
  ResearchKey,
  ResearchLevels,
  ResourceKey,
  Resources,
  SavePayload,
  SelectedSnapshot,
  STARTER_GARRISON,
  STARTER_RESOURCES,
  TILE_PX,
  TIME_MODES,
  TRADE_OFFERS,
  TROOP_TRAIN_SECONDS,
  TROOP_TYPES,
  TileType,
  TrainingJob,
  TroopCounts,
  TroopType,
  UpgradeJob,
  ViewMode,
  WORLD_CENTER_X,
  WORLD_CENTER_Y,
  WORLD_SIZE,
  WORLD_TILE_KM,
  WeatherMode,
  calculateDamage,
  clearSavedGame,
  getCompassInfo,
  getSpeedUpCrystalCost,
  getUpgradeDurationSec,
  kingdomLocalToWorld,
  kingdomWorldToLocal,
  readSavedGame,
  writeSavedGame,
} from './types';
import {
  CASTLE_STARTER_SHIELD_DAYS,
  CONGRESS_SHIELD_DAYS,
  DAY_MS,
  LandmarkCaptureStatus,
  LandmarkLink,
  MAX_ALLIANCE_SHRINES,
  PLAYER_ALLIANCE_TAG,
  SHRINE_SHIELD_DAYS,
  SearchCategory,
  SearchResultItem,
  WorldLandmarkDef,
  WorldLandmarkState,
  buildLandmarkLinks,
  computeGarrisonByHp,
  computeLandmarkBuffs,
  createFullLandmarkGarrison,
  createInitialLandmarkStates,
  filterLandmarkSearch,
  formatShieldDuration,
  generateWorldLandmarks,
  getLandmarkCaptureStatus,
  getLandmarkShieldDurationMs,
  isShieldActive,
  sortSearchResults,
} from './worldSearch';
import {
  RewardBundle,
  applyBundleToResources,
  formatBundle,
  getProtectionMessage,
  isProtectedBuildingType,
} from './kingdomSystems';

const RESOURCE_NODE_NAMES: Record<string, string> = {
  oak: 'Oak Grove',
  pine: 'Pine Forest',
  snowpine: 'Alpine Pine',
  cactus: 'Desert Cactus',
  stone: 'Stone Deposit',
  gold: 'Gold Vein',
  crystal: 'Crystal Cluster',
  berry: 'Berry Bush',
  wheat: 'Wheat Farm',
};

interface EngineCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onToast: (msg: string) => void;
  onReady: (restored: boolean) => void;
  onError: (msg: string) => void;
  onWorldEvent?: (msg: string, coords?: { x: number; y: number; label?: string }, channel?: 'world' | 'alliance') => void;
  useExplicitInitialSave?: boolean;
  initialSave?: SavePayload | null;
  onCloudSave?: (payload: SavePayload) => void;
  onResetWorld?: () => void;
}

interface ResourceNode {
  tx: number;
  ty: number;
  kind: string;
  resType: ResourceKey;
  level: number;
  amt: number;
  remaining: number;
  hp: number;
  maxHp: number;
  mesh: THREE.Group;
  shake: number;
  chopDirX?: number;
  chopDirZ?: number;
  chopStrength?: number;
}

interface BuildingEntity {
  id: number;
  type: BuildingType;
  name: string;
  tx: number;
  ty: number;
  size: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  level: number;
  isEnemy: boolean;
  cooldown: number;
  mesh: THREE.Group;
  popAnim: number;
}

interface MonsterEntity {
  id: number;
  type: MonsterType;
  name: string;
  level: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  spd: number;
  detectRange: number;
  flying: boolean;
  reward: Partial<Resources>;
  mesh: THREE.Group;
  hpEl: HTMLDivElement;
  atkCooldown: number;
  wanderTimer: number;
  wanderAngle: number;
  hitFlash: number;
  lungeAnim: number;
  windup: number;
  strikeTarget: TroopEntity | BuildingEntity | null;
  strikeKind: 'troop' | 'building' | null;
  warningRing: THREE.Mesh;
  phase: number;
  chunkSpawnKey: string | null;
  combatStartedAt: number | null;
  targetDurationSec: number;
}

type TroopOrder =
  | { kind: 'idle' }
  | { kind: 'move'; x: number; z: number }
  | { kind: 'attack'; monsterId: number }
  | { kind: 'gather'; tx: number; ty: number; resType: ResourceKey }
  | { kind: 'capture'; landmarkId: string }
  | { kind: 'return' };

interface TroopEntity {
  id: number;
  type: TroopType;
  name: string;
  level: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  range: number;
  attackSpeed: number;
  carryCapacity: number;
  gatherRate: number;
  carryAmount: number;
  carryType: ResourceKey | null;
  order: TroopOrder;
  selected: boolean;
  atkCooldown: number;
  recoilAnim: number;
  hitFlash: number;
  flashMesh?: THREE.Mesh;
  walkPhase: number;
  minePhase: number;
  pendingAtk: AttackAction | null;
  routeLine: THREE.Line | null;
  routeColor: number;
  squadId: number | null;
  formLocalX: number;
  formLocalZ: number;
  mesh: THREE.Group;
  hpEl: HTMLDivElement;
  phase: number;
  nav: NavProgressState;
}

interface EscortEntry {
  type: TroopType;
  mesh: THREE.Group;
  localX: number;
  localZ: number;
  phase: number;
  walkPhase?: number;
}

interface SquadEntity {
  id: number;
  order: TroopOrder;
  anchorX: number;
  anchorZ: number;
  heading: number;
  phase: number;
  advancing: boolean;
  memberIds: number[];
  routeLine: THREE.Line | null;
  routeMarker: THREE.Mesh | null;
  etaEl: HTMLDivElement | null;
  routeColor: number;
  /** Up to 12 visual representative troop IDs shown for solo/mixed marching formations. */
  visualRepIds: Set<number>;
  /** True when this squad is a gathering/mining convoy (or returning with mined cargo). */
  isGatherConvoy: boolean;
  convoyResType: ResourceKey | null;
  convoyDelivered?: boolean;
  /** 3D group holding 4 Thakuri Cavalry + 4 Magar Infantry + 4 Limbu Archers + Wooden Supply Cart. */
  escortGroup: THREE.Group | null;
  escortEntries: EscortEntry[];
  cartBody: THREE.Group | null;
  cartWheels: THREE.Object3D[];
  cartCargoGroup: THREE.Group | null;
  cartCargoLoaded: boolean;
  cartWheelAngle: number;
  nav: NavProgressState;
  returnStage: 'apron' | 'interior';
  combatSyncTimer: number;
  settleTimer: number;
  gateTarget: (CitadelGatePoints & { building: BuildingEntity | null }) | null;
}

interface GateSpawnItem {
  type: TroopType;
  order: TroopOrder;
  delay: number;
  laneOffset: number;
  gateX: number;
  gateZ: number;
  targetOffsetX: number;
  targetOffsetZ: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  target: StrikeTarget;
  landmarkContact?: Point3;
  dmg: number;
  gravity: number;
  life: number;
}

interface FloatTextEntity {
  el: HTMLDivElement;
  wx: number;
  wy: number;
  wz: number;
  age: number;
  life: number;
  view: ViewMode;
  damageId?: string | number;
  damageTotal?: number;
  lastDamageAt?: number;
}

interface ChunkData {
  resources: ResourceNode[];
  monsterIds: number[];
}

// Pre-allocated scratch helpers (zero GC inside render loop)
const _projVec = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _arrowGeo = new THREE.ConeGeometry(0.055, 0.5, 5);
_arrowGeo.rotateX(Math.PI / 2);
const _orbGeo = new THREE.SphereGeometry(0.14, 7, 7);
const _troopFlashGeo = new THREE.CapsuleGeometry(0.32, 0.56, 4, 8);

export class RealmEngine {
  private cb: EngineCallbacks;
  private mountEl: HTMLElement;
  private fxLayer: HTMLElement;
  private isSoftwareGl = false;

  readonly worldCanvas: HTMLCanvasElement;
  private worldCtx: CanvasRenderingContext2D;
  private terrainData = new Uint8Array(WORLD_SIZE * WORLD_SIZE);
  private tileSprites: HTMLCanvasElement[][] = [];
  private localCanvas: HTMLCanvasElement;
  private localCtx: CanvasRenderingContext2D;
  private localTex!: THREE.CanvasTexture;
  private farTex!: THREE.CanvasTexture;
  private localOriginX = -9999;
  private localOriginY = -9999;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private models = new ModelLibrary();

  private worldGroup = new THREE.Group();
  private resourceGroup = new THREE.Group();
  private landmarkGroup = new THREE.Group();
  private buildingGroup = new THREE.Group();
  private monsterGroup = new THREE.Group();
  private monsterWarningGeometry = new THREE.RingGeometry(.88, 1, 32).rotateX(-Math.PI / 2);
  private monsterWarningMaterial = new THREE.MeshBasicMaterial({color:0xff7b28,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide});
  private troopGroup = new THREE.Group();
  private routeGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private localGroundMesh!: THREE.Mesh;
  private farWorldPlane!: THREE.Mesh;
  private tileReticle!: THREE.Mesh;
  private reticleMat!: THREE.MeshBasicMaterial;
  private buildGhostGroup = new THREE.Group();
  private orderRing!: THREE.Mesh;
  private orderRingTimer = 0;
  private targetSelRing!: THREE.Mesh;
  private kingdomScene!: KingdomScene;

  // Ambient weather particles
  private weatherPoints: THREE.Points | null = null;
  private weatherVelocities: Float32Array | null = null;

  private raycaster = new THREE.Raycaster();
  private mouseNDC = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hitPoint = new THREE.Vector3();

  // Game state
  private viewMode: ViewMode = 'world';
  private seed = DEFAULT_SEED;
  private res: Resources = { ...STARTER_RESOURCES };
  private rates: Partial<Resources> = { wood: 0, stone: 0, gold: 0, food: 0, crystal: 0 };
  private kills = 0;
  private mode: ControlMode = 'select';
  private selected:
    | { kind: 'building'; ref: BuildingEntity }
    | { kind: 'monster'; ref: MonsterEntity }
    | { kind: 'troop'; ref: TroopEntity }
    | { kind: 'resource'; ref: ResourceNode }
    | { kind: 'kingdom_landmark'; landmarkId: KingdomLandmarkId }
    | { kind: 'kingdom_plot'; slotId: number }
    | { kind: 'world_landmark'; landmarkId: string }
    | null = null;
  private selectedArea: { tx: number; ty: number; name: string } | null = null;
  private worldLandmarkDefs: WorldLandmarkDef[] = [];
  private worldLandmarkLinks: LandmarkLink[] = [];
  private worldLandmarkStates: Record<string, WorldLandmarkState> = {};
  private worldLandmarkMeshes = new Map<string, THREE.Group>();
  private static readonly STARTER_KINGDOM_PLOTS: ReadonlyArray<{
    slotId: number;
    buildingType: KingdomPlotBuildingType;
  }> = [
    { slotId: 1, buildingType: 'crystal_tower' },
    { slotId: 2, buildingType: 'arcane_tower' },
    { slotId: 3, buildingType: 'barracks' },
    { slotId: 4, buildingType: 'house' },
    { slotId: 5, buildingType: 'farm' },
    { slotId: 6, buildingType: 'lumber' },
  ];
  private kingdomPlots: KingdomPlotState[] = RealmEngine.buildStarterKingdomPlots();
  private research: ResearchLevels = { infantry: 0, archer: 0, cavalry: 0, harvest: 0 };
  private wounded: TroopCounts = { magar: 0, limbu: 0, thakuri: 0 };
  private fallenCount = 0;
  private nextFreeSummonAt = 0;
  private nextTributeAt = 0;
  private vaultBonus = 0;
  private bellCooldownUntil = 0;
  private bellBuffUntil = 0;
  private rallyBuffUntil = 0;
  private castleShieldUntil = Date.now() + CASTLE_STARTER_SHIELD_DAYS * DAY_MS;
  private lastSummonText = '';
  private trainingQueue: TrainingJob[] = [];
  private upgradeJobs: UpgradeJob[] = [];
  private claimedQuests = new Set<QuestId>();
  private bellRings = 0;
  private tradesDone = 0;
  private trainsDone = 0;
  private dispatchesDone = 0;
  private gathersDone = 0;
  private summonsDone = 0;
  private graphicsQuality: GraphicsQuality = 'high';
  private showGrid = false; // Clean cinematic terrain by default; saved user preference still wins.
  private showKingdomLabels = true;
  private castleSkinId = 'classic_durbar';
  private castleEnchantLv = 0;
  private kingdomLabelEls = new Map<KingdomLandmarkId, HTMLButtonElement>();
  private resourceTagPool: Array<{
    el: HTMLDivElement;
    labelEl: HTMLDivElement;
    fillEl: HTMLDivElement;
    capEl: HTMLDivElement;
  }> = [];
  private timeModeIdx = 0;
  private weather: WeatherMode = 'clear';
  private hoverTile = { x: HOME_X, y: HOME_Y };

  private camTarget = new THREE.Vector3(HOME_X + 0.5, 0, HOME_Y + 0.5);
  private camDesiredTarget = new THREE.Vector3(HOME_X + 0.5, 0, HOME_Y + 0.5);
  private camYaw = 0.65;
  private camDesiredYaw = 0.65;
  private camPitch = 0.82;
  private camDesiredPitch = 0.82;
  private camDist = 28;
  private camDesiredDist = 28;
  private worldCamPose = { x: HOME_X + 0.5, z: HOME_Y + 0.5, yaw: 0.65, pitch: 0.82, dist: 28 };
  private kingdomCamPose = { x: 0, z: 0, yaw: CASTLE_ROTATION_RAD, pitch: 0.72, dist: 46 };

  private keys = new Set<string>();
  private time = 0;
  private nextId = 1;
  private lastSavedAt: number | null = null;
  private lastSaveBytes = 0;
  private dirtySave = false;
  private saveDebounceTimer: number | null = null;
  private autoSaveInterval: number | null = null;

  private roadTiles = new Set<string>();
  private removedResources = new Set<string>();
  private killedMonsters = new Set<string>();
  private removedEnemyCastles = new Set<string>();
  private loadedChunks = new Map<string, ChunkData>();

  private buildings: BuildingEntity[] = [];
  private occupiedTiles = new Map<string, BuildingEntity>();
  private monsters: MonsterEntity[] = [];
  private garrison: TroopCounts = { ...STARTER_GARRISON };
  private gateSpawnQueue: GateSpawnItem[] = [];
  private squads: SquadEntity[] = [];
  private troops: TroopEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private worldShadows!: GroundingShadows;
  private shadowRefresh = 0;
  private meadow!: MeadowDetail;
  private meadowRefresh = 0;
  private lastArrowSfxAt = -1;
  private readonly worldEffects = new RealmEffects();
  private readonly kingdomEffects = new RealmEffects();
  private floatTexts: FloatTextEntity[] = [];
  private impactReactions=new Map<THREE.Group,{remaining:number;dx:number;dz:number}>();
  private fallenVisuals: Array<{
    mesh: THREE.Group;
    age: number;
    startY: number;
    startXRot: number;
    startZRot: number;
    duration: number;
    isMonster?: boolean;
    isTree?: boolean;
    fallAxisX?: number;
    fallAxisZ?: number;
    stumpMesh?: THREE.Group;
    impactDone?: boolean;
    scale?: number;
    startScale?: number;
    wispTimer?: number;
    x?: number;
    z?: number;
  }> = [];
  private stumpBarkGeo = new THREE.CylinderGeometry(0.11, 0.145, 0.22, 10);
  private stumpTopGeo = new THREE.CylinderGeometry(0.102, 0.105, 0.02, 10);
  private stumpBarkMat = new THREE.MeshStandardMaterial({ color: 0x5b422d, roughness: 0.96 });
  private stumpTopMat = new THREE.MeshStandardMaterial({ color: 0xc8a36c, roughness: 0.88 });
  private landmarkHitLabels=new Map<string,{el:HTMLDivElement;remaining:number}>();
  private landmarkShieldLabels = new Map<string, HTMLDivElement>();
  private castleWorldTags = new Map<number, HTMLDivElement>();
  private huntComboCount = 0;
  private huntComboUntil = 0;


  private lastChunkCX = -999;
  private lastChunkCY = -999;
  private leftDragging = false;
  private leftMoved = false;
  private leftDownX = 0;
  private leftDownY = 0;
  private rightDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private touchState: { active: boolean; moved: boolean; startX: number; startY: number; lastX: number; lastY: number; pinchDist: number } = {
    active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0, pinchDist: 0,
  };
  private lastGatherSfxAt = 0;
  private lastMarchSfxAt = 0;
  private hudTimer = 0;
  private lastFrame = 0;
  private frameId = 0;
  private disposed = false;
  private cleanupListeners: Array<() => void> = [];

  constructor(mountEl: HTMLElement, fxLayer: HTMLElement, callbacks: EngineCallbacks) {
    this.mountEl = mountEl;
    this.fxLayer = fxLayer;
    this.cb = callbacks;

    this.worldCanvas = document.createElement('canvas');
    this.worldCanvas.width = WORLD_SIZE;
    this.worldCanvas.height = WORLD_SIZE;
    this.worldCtx = this.worldCanvas.getContext('2d')!;

    this.localCanvas = document.createElement('canvas');
    this.localCanvas.width = LOCAL_CANVAS_TILES * TILE_PX;
    this.localCanvas.height = LOCAL_CANVAS_TILES * TILE_PX;
    this.localCtx = this.localCanvas.getContext('2d')!;
  }

  init(): void {
    const created = createSafeWebGLRenderer({ preferHighPerf: true, antialias: true });
    if (!created) {
      this.cb.onError(
        'WebGL is disabled or unavailable in this browser session. Enable hardware acceleration (or WebGL) and reload to enter the 3D world.',
      );
      return;
    }
    this.isSoftwareGl = created.isSoftwareGl;
    this.renderer = created.renderer;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cursor = 'grab';
    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(TIME_MODES[0].sky);
    this.scene.fog = new THREE.Fog(TIME_MODES[0].fog, 55, 138);

    // Studio PMREM environment map for crisp metallic gold/steel/crystal reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.4, 300);

    // 3-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight(0xd7ebff, 0x455838, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 2.2);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const shD = 42;
    this.sunLight.shadow.camera.left = -shD;
    this.sunLight.shadow.camera.right = shD;
    this.sunLight.shadow.camera.top = shD;
    this.sunLight.shadow.camera.bottom = -shD;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8bb8ff, 0.45);
    this.rimLight.position.set(-30, 24, -26);
    this.scene.add(this.rimLight);

    this.scene.add(
      this.worldGroup,
      this.resourceGroup,
      this.landmarkGroup,
      this.buildingGroup,
      this.monsterGroup,
      this.troopGroup,
      this.routeGroup,
      this.fxGroup,
    );

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.kingdomScene = new KingdomScene(this.models, maxAniso);
    const savedSkin = readCastleSkinState();
    this.castleSkinId = savedSkin.equippedId;
    this.castleEnchantLv = savedSkin.enchantLevels[savedSkin.equippedId] || 0;
    this.kingdomScene.applyCastleSkin(getCastleSkinDef(this.castleSkinId), this.castleEnchantLv);
    this.scene.add(this.kingdomScene.group, this.kingdomEffects.group);
    this.fxGroup.add(this.worldEffects.group);
    this.worldShadows = new GroundingShadows(512);
    this.worldGroup.add(this.worldShadows.mesh);
    this.meadow=new MeadowDetail();
    this.worldGroup.add(this.meadow.mesh);
    this.kingdomEffects.group.visible = false;
    this.initKingdomLabels();
    this.localTex = new THREE.CanvasTexture(this.localCanvas);
    this.localTex.minFilter = THREE.LinearFilter;
    this.localTex.magFilter = THREE.LinearFilter;
    this.localTex.colorSpace = THREE.SRGBColorSpace;
    this.localTex.anisotropy = maxAniso;

    const localMat = new THREE.MeshStandardMaterial({
      map: this.localTex,
      roughness: 0.94,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.localGroundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(LOCAL_CANVAS_TILES, LOCAL_CANVAS_TILES),
      localMat,
    );
    this.localGroundMesh.rotation.x = -Math.PI / 2;
    this.localGroundMesh.receiveShadow = true;
    this.worldGroup.add(this.localGroundMesh);

    this.reticleMat = new THREE.MeshBasicMaterial({
      color: 0xffdf7e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.tileReticle = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 4), this.reticleMat);
    this.tileReticle.rotation.x = -Math.PI / 2;
    this.tileReticle.rotation.z = Math.PI / 4;
    this.tileReticle.position.y = 0.04;
    this.tileReticle.visible = false;
    this.scene.add(this.tileReticle);

    this.orderRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 24),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.orderRing.rotation.x = -Math.PI / 2;
    this.orderRing.position.y = 0.05;
    this.scene.add(this.orderRing);

    this.targetSelRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 28),
      new THREE.MeshBasicMaterial({ color: 0xf87171, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.targetSelRing.rotation.x = -Math.PI / 2;
    this.targetSelRing.position.y = 0.06;
    this.targetSelRing.visible = false;
    this.scene.add(this.targetSelRing);

    this.buildGhostGroup.visible = false;
    this.scene.add(this.buildGhostGroup);

    const saved = this.cb.useExplicitInitialSave ? (this.cb.initialSave ?? null) : readSavedGame();
    if (saved) this.applyLoadedSaveMeta(saved);

    this.tileSprites = buildTileSprites(this.seed);
    generateWorld2048(this.seed, this.terrainData, this.worldCanvas, this.roadTiles);

    this.farTex = new THREE.CanvasTexture(this.worldCanvas);
    this.farTex.minFilter = THREE.LinearFilter;
    this.farTex.magFilter = THREE.NearestFilter;
    this.farTex.colorSpace = THREE.SRGBColorSpace;
    this.farWorldPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE),
      new THREE.MeshStandardMaterial({ map: this.farTex, roughness: 0.96, metalness: 0 }),
    );
    this.farWorldPlane.rotation.x = -Math.PI / 2;
    this.farWorldPlane.position.set(WORLD_SIZE / 2, -0.06, WORLD_SIZE / 2);
    this.worldGroup.add(this.farWorldPlane);

    if (saved && Array.isArray(saved.buildings) && saved.buildings.length > 0) {
      this.restoreEntitiesFromSave(saved);
      this.cb.onToast(`Restored saved empire (${saved.buildings.length} buildings).`);
    } else {
      this.setupNewKingdom();
      this.saveGameNow(false);
      this.cb.onToast('Welcome to Empire of the Rising Towers.');
    }

    this.initWorldLandmarks(saved?.worldLandmarks);
    this.ensureOwnCitadelVisible(!!saved);
    this.recalcRates();
    this.kingdomScene.syncState(this.getTotalCitadelLevels(), this.kingdomPlots);
    this.applyTimeMode();
    this.applyGraphicsQuality();
    this.redrawLocalGround(this.camTarget.x, this.camTarget.z);
    this.updateActiveChunks();
    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitSnapshot();
    this.cb.onReady(!!saved);

    this.autoSaveInterval = window.setInterval(() => {
      if (!this.disposed) this.saveGameNow(false);
    }, 8000);

    this.lastFrame = performance.now();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => this.tick(performance.now()), 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(() => this.tick(performance.now()), 80);
      }
    } else {
      this.frameId = requestAnimationFrame((now) => this.tick(now));
    }
  }

  private setupWeatherParticles(): void {
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
      this.weatherVelocities = null;
    }
    if (this.weather === 'clear') return;

    const count =
      this.graphicsQuality === 'low' ? 180 : this.graphicsQuality === 'medium' ? 420 : 780;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
      velocities[i] = this.weather === 'rain' ? 16 + Math.random() * 8 : 2.1 + Math.random() * 1.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: this.weather === 'rain' ? 0x9ed6ff : 0xf5fbff,
      size: this.weather === 'rain' ? 0.16 : 0.24,
      transparent: true,
      opacity: this.weather === 'rain' ? 0.65 : 0.85,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherPoints.frustumCulled = false;
    this.weatherVelocities = velocities;
    this.scene.add(this.weatherPoints);
  }

  private applyLoadedSaveMeta(s: SavePayload): void {
    if (typeof s.seed === 'number') this.seed = s.seed;
    if (s.res) this.res = { ...this.res, ...s.res };
    if (typeof s.kills === 'number') this.kills = s.kills;
    if (typeof s.timeModeIdx === 'number') this.timeModeIdx = s.timeModeIdx % TIME_MODES.length;
    if (s.weather === 'clear' || s.weather === 'rain' || s.weather === 'snow') this.weather = s.weather;
    this.showGrid = false; // Grid overlay permanently removed for clean seamless terrain.
    if (s.cam) {
      this.camTarget.set(s.cam.x || HOME_X + 0.5, 0, s.cam.z || HOME_Y + 0.5);
      this.camDesiredTarget.copy(this.camTarget);
      if (typeof s.cam.yaw === 'number') { this.camYaw = s.cam.yaw; this.camDesiredYaw = s.cam.yaw; }
      if (typeof s.cam.pitch === 'number') { this.camPitch = s.cam.pitch; this.camDesiredPitch = s.cam.pitch; }
      if (typeof s.cam.dist === 'number') { this.camDist = s.cam.dist; this.camDesiredDist = s.cam.dist; }
    }
    if (Array.isArray(s.roads)) s.roads.forEach((p) => this.roadTiles.add(`${p[0]},${p[1]}`));
    if (Array.isArray(s.removedRes)) s.removedRes.forEach((p) => this.removedResources.add(`${p[0]},${p[1]}`));
    if (Array.isArray(s.killedM)) s.killedM.forEach((k) => this.killedMonsters.add(k));
    if (Array.isArray(s.removedEnemyCastles)) s.removedEnemyCastles.forEach((k) => this.removedEnemyCastles.add(k));
    if (s.settings) {
      if (s.settings.graphicsQuality === 'low' || s.settings.graphicsQuality === 'medium' || s.settings.graphicsQuality === 'high') {
        this.graphicsQuality = s.settings.graphicsQuality;
      }
      if (typeof s.settings.audioVolume === 'number') {
        sfx.setVolume(s.settings.audioVolume);
      }
      if (typeof s.settings.audioMuted === 'boolean') {
        sfx.setEnabled(!s.settings.audioMuted);
      }
      if (typeof s.settings.musicVolume === 'number') {
        sfx.setMusicVolume(s.settings.musicVolume);
      }
      if (typeof s.settings.musicMuted === 'boolean') {
        sfx.setMusicEnabled(!s.settings.musicMuted);
      }
      this.applyGraphicsQuality();
    }
    if (s.quests) {
      this.claimedQuests = new Set(Array.isArray(s.quests.claimed) ? s.quests.claimed : []);
      this.bellRings = Math.max(0, Math.floor(s.quests.bellRings || 0));
      this.tradesDone = Math.max(0, Math.floor(s.quests.tradesDone || 0));
      this.trainsDone = Math.max(0, Math.floor(s.quests.trainsDone || 0));
      this.dispatchesDone = Math.max(0, Math.floor(s.quests.dispatchesDone || 0));
      this.summonsDone = Math.max(0, Math.floor(s.quests.summonsDone || 0));
      this.gathersDone = Math.max(0, Math.floor(s.quests.gathersDone || 0));
    }
    if (s.savedAt) this.lastSavedAt = s.savedAt;
  }

  private static buildStarterKingdomPlots(): KingdomPlotState[] {
    const starterBySlot = new Map<number, KingdomPlotBuildingType>(
      RealmEngine.STARTER_KINGDOM_PLOTS.map((p) => [p.slotId, p.buildingType]),
    );
    return KINGDOM_PLOT_SLOTS.map((slot) => {
      const buildingType = starterBySlot.get(slot.slotId) ?? null;
      return {
        slotId: slot.slotId,
        buildingType,
        level: buildingType ? 1 : 0,
      };
    });
  }

  private getKingdomTowerStats(): { defPct: number; powerBonus: number; plotPower: number } {
    let defPct = 0;
    let powerBonus = 0;
    let plotPower = 0;
    for (const plot of this.kingdomPlots) {
      if (!plot.buildingType) continue;
      const lv = Math.max(1, plot.level || 1);
      plotPower += 95 * lv;
      if (plot.buildingType === 'crystal_tower') {
        defPct += 9 * lv;
        powerBonus += 120 * lv;
      } else if (plot.buildingType === 'arcane_tower') {
        defPct += 14 * lv;
        powerBonus += 180 * lv;
      }
    }
    return { defPct, powerBonus, plotPower };
  }

  private syncTroopDefense(): void {
    const skinBuffs = getSkinEffectiveBuffs(this.castleSkinId, this.castleEnchantLv);
    const towerStats = this.getKingdomTowerStats();
    const defMult = 1 + (skinBuffs.defPct + towerStats.defPct) / 100;
    for (const t of this.troops) {
      const info = TROOP_TYPES[t.type];
      t.defense = Math.round(info.defense * defMult);
    }
  }

  private restoreEntitiesFromSave(s: SavePayload): void {
    // Support legacy building names ('castle' -> 'citadel', 'wizard' -> 'arcane_tower')
    const remapBuilding = (raw: string): BuildingType | null => {
      if (raw in BUILDINGS) return raw as BuildingType;
      if (raw === 'castle') return 'citadel';
      if (raw === 'wizard') return 'arcane_tower';
      return null;
    };
    const relocatablePlotTypes = new Set<KingdomPlotBuildingType>([
      'crystal_tower',
      'arcane_tower',
      'barracks',
      'house',
      'farm',
      'lumber',
    ]);
    const migratedPlotLevels = new Map<KingdomPlotBuildingType, number>();
    let hadOutsidePlayerBuildings = false;

    for (const sb of s.buildings) {
      const bt = remapBuilding(sb.type);
      if (!bt) continue;
      // Keep only the player's Royal Castle outside on the World Map mainland.
      // Relocate crystal/arcane towers, barracks, house, farm, and lumber inside the Kingdom,
      // and completely strip blue_shrine from existing saves.
      if (!sb.isEnemy && bt !== 'citadel') {
        hadOutsidePlayerBuildings = true;
        if (relocatablePlotTypes.has(bt as KingdomPlotBuildingType)) {
          const pType = bt as KingdomPlotBuildingType;
          const prevLv = migratedPlotLevels.get(pType) || 0;
          migratedPlotLevels.set(pType, Math.max(prevLv, Math.max(1, sb.level || 1)));
        }
        continue;
      }
      const b = this.placeBuilding(bt, sb.tx, sb.ty, true, !!sb.isEnemy, false);
      if (b) {
        b.level = sb.level || 1;
        b.maxHp = sb.maxHp || BUILDINGS[bt].hp;
        b.hp = Math.min(b.maxHp, sb.hp || b.maxHp);
        b.mesh.scale.setScalar(1 + (b.level - 1) * 0.06);
      }
    }

    if (s.garrison) {
      this.garrison = {
        magar: Math.max(0, Math.floor(s.garrison.magar || 0)),
        limbu: Math.max(0, Math.floor(s.garrison.limbu || 0)),
        thakuri: Math.max(0, Math.floor(s.garrison.thakuri || 0)),
      };
      // Restore any troops that were saved out in the field safely inside the garrison
      if (Array.isArray(s.troops)) {
        for (const st of s.troops) {
          if (st.type in TROOP_TYPES) this.garrison[st.type]++;
        }
      }
    } else {
      // Migrate legacy v1/v2 save: fold outdoor idle troops into the castle garrison
      this.garrison = { magar: 0, limbu: 0, thakuri: 0 };
      if (Array.isArray(s.troops)) {
        for (const st of s.troops) {
          if (st.type in TROOP_TYPES) this.garrison[st.type]++;
        }
      }
    }

    if (s.kingdom) {
      const k = s.kingdom;
      const validPlotTypes = new Set<string>(KINGDOM_PLOT_BUILDINGS.map((b) => b.type));
      this.kingdomPlots = KINGDOM_PLOT_SLOTS.map((slot) => {
        const savedPlot = Array.isArray(k.plots) ? k.plots.find((p) => p.slotId === slot.slotId) : undefined;
        const bt = savedPlot?.buildingType && validPlotTypes.has(savedPlot.buildingType)
          ? savedPlot.buildingType
          : null;
        return {
          slotId: slot.slotId,
          buildingType: bt,
          level: bt ? Math.max(1, savedPlot?.level || 1) : 0,
        };
      });
      this.research = {
        infantry: Math.max(0, Math.min(5, Math.floor(k.research?.infantry || 0))),
        archer: Math.max(0, Math.min(5, Math.floor(k.research?.archer || 0))),
        cavalry: Math.max(0, Math.min(5, Math.floor(k.research?.cavalry || 0))),
        harvest: Math.max(0, Math.min(5, Math.floor(k.research?.harvest || 0))),
      };
      this.wounded = {
        magar: Math.max(0, Math.floor(k.wounded?.magar || 0)),
        limbu: Math.max(0, Math.floor(k.wounded?.limbu || 0)),
        thakuri: Math.max(0, Math.floor(k.wounded?.thakuri || 0)),
      };
      this.nextFreeSummonAt = typeof k.nextFreeSummonAt === 'number' ? k.nextFreeSummonAt : 0;
      this.nextTributeAt = typeof k.nextTributeAt === 'number' ? k.nextTributeAt : 0;
      this.vaultBonus = typeof k.vaultBonus === 'number' ? Math.max(0, k.vaultBonus) : 0;
      this.bellCooldownUntil = typeof k.bellCooldownUntil === 'number' ? k.bellCooldownUntil : 0;
      this.bellBuffUntil = typeof k.bellBuffUntil === 'number' ? k.bellBuffUntil : 0;
      this.rallyBuffUntil = typeof k.rallyBuffUntil === 'number' ? k.rallyBuffUntil : 0;
      this.castleShieldUntil =
        typeof k.castleShieldUntil === 'number'
          ? k.castleShieldUntil
          : Date.now() + CASTLE_STARTER_SHIELD_DAYS * DAY_MS;
    } else {
      this.resetKingdomDefaults();
    }

    if (hadOutsidePlayerBuildings) {
      for (const starter of RealmEngine.STARTER_KINGDOM_PLOTS) {
        const migratedLv = migratedPlotLevels.get(starter.buildingType);
        if (!migratedLv) continue;
        const existing = this.kingdomPlots.find((p) => p.buildingType === starter.buildingType);
        if (existing) {
          existing.level = Math.max(existing.level, migratedLv);
          continue;
        }
        const preferred = this.kingdomPlots.find((p) => p.slotId === starter.slotId && !p.buildingType);
        const target = preferred ?? this.kingdomPlots.find((p) => !p.buildingType);
        if (target) {
          target.buildingType = starter.buildingType;
          target.level = migratedLv;
        }
      }
    }

    this.trainingQueue = Array.isArray(s.trainingQueue) ? s.trainingQueue.map((j) => ({ ...j })) : [];
    this.upgradeJobs = Array.isArray(s.upgradeJobs) ? s.upgradeJobs.map((j) => ({ ...j })) : [];
    this.processTimedJobs();
    this.recalcRates();
    this.syncTroopDefense();
  }

  private resetKingdomDefaults(): void {
    this.kingdomPlots = RealmEngine.buildStarterKingdomPlots();
    this.research = { infantry: 0, archer: 0, cavalry: 0, harvest: 0 };
    this.wounded = { magar: 0, limbu: 0, thakuri: 0 };
    this.nextFreeSummonAt = 0;
    this.nextTributeAt = 0;
    this.vaultBonus = 24;
    this.bellCooldownUntil = 0;
    this.bellBuffUntil = 0;
    this.rallyBuffUntil = 0;
    this.castleShieldUntil = Date.now() + CASTLE_STARTER_SHIELD_DAYS * DAY_MS;
    this.lastSummonText = '';
    this.trainingQueue = [];
    this.upgradeJobs = [];
    this.claimedQuests.clear();
    this.bellRings = 0;
    this.tradesDone = 0;
    this.trainsDone = 0;
    this.dispatchesDone = 0;
    this.summonsDone = 0;
    this.gathersDone = 0;
  }

  /**
   * Ensures the player's own Alliance Citadel exists, is visible on the World Map,
   * and is never buried inside the Imperial Congress (e.g. from older saves placed at 1024,1024)
   * or inside any Shrine monument.
   */
  private ensureOwnCitadelVisible(fromSavedGame: boolean): void {
    let cit = this.buildings.find((b) => !b.isEnemy && b.type === 'citadel');
    let mutated = false;

    if (!cit) {
      const restored = this.placeBuilding('citadel', HOME_X, HOME_Y, true, false, false);
      if (restored) {
        cit = restored;
        mutated = true;
        if (fromSavedGame) {
          this.cb.onToast('Your Royal Alliance Citadel has been restored at home.');
        }
      }
    }

    if (!cit) return;

    const outOfBounds =
      !Number.isFinite(cit.tx) ||
      !Number.isFinite(cit.ty) ||
      cit.tx < 4 ||
      cit.ty < 4 ||
      cit.tx >= WORLD_SIZE - 4 ||
      cit.ty >= WORLD_SIZE - 4;

    const overlappingLandmark = this.worldLandmarkDefs.find((lm) => {
      const safeDist = lm.tier === 'congress' ? 18 : 8;
      return Math.hypot(cit!.tx - lm.tx, cit!.ty - lm.ty) < safeDist;
    });

    if (outOfBounds || overlappingLandmark) {
      const oldTx = Number.isFinite(cit.tx) ? cit.tx : WORLD_CENTER_X;
      const oldTy = Number.isFinite(cit.ty) ? cit.ty : WORLD_CENTER_Y;
      const dx = HOME_X - oldTx;
      const dy = HOME_Y - oldTy;

      // Move the player's starter village cluster together so buildings never split from their Citadel
      const toMove = this.buildings.filter(
        (b) =>
          !b.isEnemy &&
          (b === cit || (!outOfBounds && Math.hypot(b.tx - oldTx, b.ty - oldTy) <= 14)),
      );

      // Clear old footprints first so neighboring moved buildings don't erase each other's new keys
      for (const b of toMove) {
        const half = Math.floor(b.size / 2);
        for (let dz = -half; dz <= half; dz++) {
          for (let ox = -half; ox <= half; ox++) {
            const k = `${b.tx + ox},${b.ty + dz}`;
            if (this.occupiedTiles.get(k) === b) this.occupiedTiles.delete(k);
          }
        }
      }

      for (const b of toMove) {
        const ntx = b === cit ? HOME_X : Math.max(4, Math.min(WORLD_SIZE - 5, b.tx + dx));
        const nty = b === cit ? HOME_Y : Math.max(4, Math.min(WORLD_SIZE - 5, b.ty + dy));
        b.tx = ntx;
        b.ty = nty;
        b.x = ntx + 0.5;
        b.z = nty + 0.5;
        b.mesh.position.set(b.x, 0, b.z);
        b.mesh.visible = true;
        if (b.type === 'citadel') b.mesh.rotation.y = CASTLE_ROTATION_RAD;

        const half = Math.floor(b.size / 2);
        for (let dz = -half; dz <= half; dz++) {
          for (let ox = -half; ox <= half; ox++) {
            const r = this.getResourceAt(ntx + ox, nty + dz);
            if (r) this.removeResource(r, false);
            this.occupiedTiles.set(`${ntx + ox},${nty + dz}`, b);
          }
        }
      }

      // If the saved camera was looking at the old buried Citadel, move camera directly to the relocated Citadel
      if (Math.hypot(this.camTarget.x - (oldTx + 0.5), this.camTarget.z - (oldTy + 0.5)) < 32) {
        this.camTarget.set(cit.x, 0, cit.z);
        this.camDesiredTarget.set(cit.x, 0, cit.z);
        this.worldCamPose.x = cit.x;
        this.worldCamPose.z = cit.z;
      }

      mutated = true;
      this.cb.onToast(
        overlappingLandmark?.tier === 'congress'
          ? `Moved your Citadel clear of the Imperial Congress to (${HOME_X}, ${HOME_Y}).`
          : `Relocated your Citadel to clear ground (${HOME_X}, ${HOME_Y}).`,
      );
    }

    // Guarantee visibility, grounded position, valid scale, and positive HP
    cit.hp = Math.max(1, cit.hp);
    cit.mesh.visible = true;
    cit.mesh.position.set(cit.x, 0, cit.z);
    cit.mesh.rotation.y = CASTLE_ROTATION_RAD;
    cit.mesh.scale.setScalar(1 + Math.max(0, cit.level - 1) * 0.06);
    if (!this.buildingGroup.children.includes(cit.mesh)) {
      this.buildingGroup.add(cit.mesh);
    }

    if (mutated) {
      this.saveGameNow(false);
    }
  }

  private setupNewKingdom(): void {
    // Only the Royal Castle stands outside on the World Map mainland;
    // crystal/arcane towers, barracks, cottage, farm, and lumber live inside the Kingdom.
    this.placeBuilding('citadel', HOME_X, HOME_Y, true, false, false);

    // 100 of each Lv.1 T1 troop class start ready inside the Level 1 castle garrison (300 total)
    this.garrison = { ...STARTER_GARRISON };
    this.gateSpawnQueue = [];
    this.squads.forEach((sq) => this.disposeSquadVisuals(sq));
    this.squads = [];
    this.resetKingdomDefaults();

    // Immediate visible action near the village perimeter
    this.spawnMonster('slime',    HOME_X + 10.5, HOME_Y + 4.5, null);
    this.spawnMonster('goblin',   HOME_X - 10.5, HOME_Y + 3.5, null);
    this.spawnMonster('skeleton', HOME_X + 8.5,  HOME_Y - 8.5, null);
    this.spawnMonster('dragon',   HOME_X - 13.5, HOME_Y - 10.5, null);
  }

  getTile(tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= WORLD_SIZE || ty >= WORLD_SIZE) return TileType.DEEP_WATER;
    return this.terrainData[ty * WORLD_SIZE + tx];
  }

  private drawLocalTile(tx:number,ty:number,tile:number,dx:number,dy:number):void {
    this.localCtx.drawImage(this.tileSprites[tile][Math.min(3,Math.floor(hash2(tx,ty,this.seed+617)*4))],dx*TILE_PX,dy*TILE_PX);
    if(tile===TileType.GRASS||tile===TileType.FOREST){
      const shade=grassTint(tx,ty,this.seed)*0.4;
      this.localCtx.fillStyle=shade>0?`rgba(174,158,92,${shade})`:`rgba(36,51,26,${-shade})`;
      this.localCtx.fillRect(dx*TILE_PX,dy*TILE_PX,TILE_PX,TILE_PX);
    }
  }

  private redrawLocalGround(centerTx: number, centerTy: number): void {
    const ox = Math.max(0, Math.min(WORLD_SIZE - LOCAL_CANVAS_TILES, Math.floor(centerTx - LOCAL_CANVAS_TILES / 2)));
    const oy = Math.max(0, Math.min(WORLD_SIZE - LOCAL_CANVAS_TILES, Math.floor(centerTy - LOCAL_CANVAS_TILES / 2)));
    this.localOriginX = ox;
    this.localOriginY = oy;
    this.localCtx.clearRect(0, 0, this.localCanvas.width, this.localCanvas.height);

    for (let dy = 0; dy < LOCAL_CANVAS_TILES; dy++) {
      const ty = oy + dy;
      for (let dx = 0; dx < LOCAL_CANVAS_TILES; dx++) {
        const tx = ox + dx;
        const tile = this.getTile(tx, ty);
        this.drawLocalTile(tx,ty,tile,dx,dy);
      }
    }
    this.localTex.needsUpdate = true;
    this.localGroundMesh.position.set(ox + LOCAL_CANVAS_TILES / 2, 0, oy + LOCAL_CANVAS_TILES / 2);
  }

  private paintSingleTile(tx: number, ty: number, newTile: number): void {
    this.terrainData[ty * WORLD_SIZE + tx] = newTile;
    if (newTile === TileType.ROAD) this.roadTiles.add(`${tx},${ty}`);
    const c = BIOME_INFO[newTile].color;
    this.worldCtx.fillStyle = `#${c.toString(16).padStart(6, '0')}`;
    this.worldCtx.fillRect(tx, ty, 1, 1);
    this.farTex.needsUpdate = true;
    if (
      tx >= this.localOriginX &&
      tx < this.localOriginX + LOCAL_CANVAS_TILES &&
      ty >= this.localOriginY &&
      ty < this.localOriginY + LOCAL_CANVAS_TILES
    ) {
      const dx = tx - this.localOriginX;
      const dy = ty - this.localOriginY;
      this.drawLocalTile(tx,ty,newTile,dx,dy);
      this.localTex.needsUpdate = true;
    }
    this.scheduleSave();
  }

  private getResourceAt(tx: number, ty: number): ResourceNode | null {
    const ch = this.loadedChunks.get(`${Math.floor(tx / CHUNK_SIZE)},${Math.floor(ty / CHUNK_SIZE)}`);
    if (!ch) return null;
    for (let i = 0; i < ch.resources.length; i++) {
      if (ch.resources[i].tx === tx && ch.resources[i].ty === ty) return ch.resources[i];
    }
    return null;
  }

  private loadChunk(cx: number, cy: number): void {
    const key = `${cx},${cy}`;
    if (this.loadedChunks.has(key) || cx < 0 || cy < 0 || cx >= CHUNKS_PER_SIDE || cy >= CHUNKS_PER_SIDE) return;
    const ch: ChunkData = { resources: [], monsterIds: [] };
    const x0 = cx * CHUNK_SIZE;
    const y0 = cy * CHUNK_SIZE;

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      const ty = y0 + ly;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = x0 + lx;
        if (Math.hypot(tx - HOME_X, ty - HOME_Y) < 7.5) continue;
        if (this.occupiedTiles.has(`${tx},${ty}`) || this.removedResources.has(`${tx},${ty}`)) continue;
        const tile = this.getTile(tx, ty);
        if (!BIOME_INFO[tile].walk || tile === TileType.ROAD) continue;

        const rv = hash2(tx, ty, this.seed + 3307);
        let kind: string | null = null;
        let resType: ResourceKey = 'wood';
        let amt = 32;
        let hp = 36;
        if (tile === TileType.FOREST && rv < 0.24)      { kind = rv < 0.14 ? 'pine' : 'oak'; resType = 'wood'; amt = 45; hp = 36; }
        else if (tile === TileType.GRASS && rv < 0.068) {
          kind = rv < 0.025 ? 'oak' : rv < 0.044 ? 'wheat' : rv < 0.056 ? 'berry' : 'stone';
          resType = kind === 'oak' ? 'wood' : kind === 'stone' ? 'stone' : 'food';
          amt = kind === 'wheat' ? 50 : kind === 'stone' ? 40 : 35;
          hp = kind === 'wheat' ? 34 : 32;
        }
        else if (tile === TileType.DESERT && rv < 0.04) { kind = rv < 0.028 ? 'cactus' : rv < 0.036 ? 'stone' : 'gold'; resType = kind === 'cactus' ? 'food' : kind === 'gold' ? 'gold' : 'stone'; amt = kind === 'gold' ? 48 : 30; hp = 34; }
        else if (tile === TileType.SNOW && rv < 0.08)   { kind = rv < 0.055 ? 'snowpine' : rv < 0.072 ? 'stone' : 'crystal'; resType = kind === 'snowpine' ? 'wood' : kind === 'crystal' ? 'crystal' : 'stone'; amt = kind === 'crystal' ? 18 : 38; hp = 40; }
        else if (tile === TileType.ROCK && rv < 0.12)   { kind = rv < 0.075 ? 'stone' : rv < 0.105 ? 'gold' : 'crystal'; resType = kind === 'stone' ? 'stone' : kind === 'gold' ? 'gold' : 'crystal'; amt = kind === 'crystal' ? 22 : 52; hp = 45; }
        else if (tile === TileType.LAVA && rv < 0.06)   { kind = rv < 0.035 ? 'crystal' : 'gold'; resType = kind === 'crystal' ? 'crystal' : 'gold'; amt = kind === 'crystal' ? 28 : 65; hp = 48; }
        else if (tile === TileType.SAND && rv < 0.015)  { kind = 'stone'; resType = 'stone'; amt = 32; hp = 30; }

        if (kind) {
          const distTiles = Math.hypot(tx - HOME_X, ty - HOME_Y);
          const isRichBiome = tile === TileType.ROCK || tile === TileType.LAVA || tile === TileType.SNOW || resType === 'crystal' || resType === 'gold';
          const level = getResourceNodeLevel(distTiles, isRichBiome, hash2(tx, ty, this.seed + 7719));
          const maxReserve = getResourceReserveCap(level, resType);
          const mesh = this.models.createResourceMesh(kind);
          mesh.position.set(tx + 0.5, 0, ty + 0.5);
          mesh.rotation.y = hash2(tx, ty, this.seed + 551) * Math.PI * 2;
          mesh.scale.setScalar((0.86 + hash2(tx, ty, this.seed + 881) * 0.28) * (1 + (level - 1) * 0.05));
          this.resourceGroup.add(mesh);
          ch.resources.push({ tx, ty, kind, resType, level, amt: maxReserve, remaining: maxReserve, hp, maxHp: hp, mesh, shake: 0 });
        }
      }
    }

    // Wild rival 3D citadels in distant chunks
    const distHomeChunks = Math.hypot(cx - HOME_X / CHUNK_SIZE, cy - HOME_Y / CHUNK_SIZE);
    if (distHomeChunks >= 2.6 && hash2(cx, cy, this.seed + 99123) < 0.08 && !this.removedEnemyCastles.has(key)) {
      const ctx = x0 + 16;
      const cty = y0 + 16;
      if (BIOME_INFO[this.getTile(ctx, cty)].build && !this.occupiedTiles.has(`${ctx},${cty}`)) {
        this.placeBuilding('citadel', ctx, cty, true, true, false);
      }
    }

    // Biome-matched wild 3D monsters
    const mCount = 1 + Math.floor(hash2(cx, cy, this.seed + 4441) * 3);
    for (let i = 0; i < mCount; i++) {
      const mKey = `${key}:${i}`;
      if (this.killedMonsters.has(mKey)) continue;
      const tx = x0 + 3 + Math.floor(hash2(cx * 17 + i, cy, this.seed + 6101) * (CHUNK_SIZE - 6));
      const ty = y0 + 3 + Math.floor(hash2(cx, cy * 19 + i, this.seed + 6102) * (CHUNK_SIZE - 6));
      if (Math.hypot(tx - HOME_X, ty - HOME_Y) < 11) continue;
      const tile = this.getTile(tx, ty);
      if (!BIOME_INFO[tile].walk) continue;
      const r = hash2(tx, ty, this.seed + 777);
      let typeId: MonsterType = 'slime';
      if (tile === TileType.GRASS || tile === TileType.SAND) typeId = r < 0.55 ? 'slime' : 'goblin';
      else if (tile === TileType.FOREST) typeId = r < 0.45 ? 'goblin' : r < 0.8 ? 'orc' : 'slime';
      else if (tile === TileType.DESERT) typeId = r < 0.55 ? 'skeleton' : 'orc';
      else if (tile === TileType.SNOW) typeId = r < 0.65 ? 'yeti' : 'skeleton';
      else if (tile === TileType.ROCK) typeId = r < 0.6 ? 'golem' : r < 0.85 ? 'orc' : 'dragon';
      else if (tile === TileType.LAVA) typeId = r < 0.45 ? 'dragon' : 'golem';
      const m = this.spawnMonster(typeId, tx + 0.5, ty + 0.5, mKey);
      ch.monsterIds.push(m.id);
    }

    this.loadedChunks.set(key, ch);
  }

  private unloadChunk(key: string): void {
    const ch = this.loadedChunks.get(key);
    if (!ch) return;
    for (const r of ch.resources) this.resourceGroup.remove(r.mesh);
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      if (this.monsters[i].chunkSpawnKey && ch.monsterIds.includes(this.monsters[i].id)) {
        this.removeMonsterAtIndex(i, false);
      }
    }
    this.loadedChunks.delete(key);
  }

  private updateActiveChunks(): void {
    const ccx = Math.floor(this.camTarget.x / CHUNK_SIZE);
    const ccy = Math.floor(this.camTarget.z / CHUNK_SIZE);
    if (ccx === this.lastChunkCX && ccy === this.lastChunkCY) return;
    this.lastChunkCX = ccx;
    this.lastChunkCY = ccy;

    const needed = new Set<string>();
    for (let dy = -ACTIVE_CHUNK_RADIUS; dy <= ACTIVE_CHUNK_RADIUS; dy++) {
      for (let dx = -ACTIVE_CHUNK_RADIUS; dx <= ACTIVE_CHUNK_RADIUS; dx++) {
        const cx = ccx + dx;
        const cy = ccy + dy;
        if (cx < 0 || cy < 0 || cx >= CHUNKS_PER_SIDE || cy >= CHUNKS_PER_SIDE) continue;
        needed.add(`${cx},${cy}`);
        this.loadChunk(cx, cy);
      }
    }
    for (const k of Array.from(this.loadedChunks.keys())) {
      if (!needed.has(k)) this.unloadChunk(k);
    }
  }

  private canAfford(cost?: Partial<Resources>): boolean {
    if (!cost) return true;
    return (Object.entries(cost) as Array<[ResourceKey, number]>).every(([k, v]) => (this.res[k] || 0) >= v);
  }

  private payCost(cost?: Partial<Resources>): void {
    if (!cost) return;
    (Object.entries(cost) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
      this.res[k] = Math.max(0, this.res[k] - v);
    });
  }

  canPlaceBuilding(typeId: BuildingType, tx: number, ty: number): boolean {
    const def = BUILDINGS[typeId];
    if (def.isTilePaint) {
      return (
        tx >= 0 && ty >= 0 && tx < WORLD_SIZE && ty < WORLD_SIZE &&
        BIOME_INFO[this.getTile(tx, ty)].walk &&
        this.getTile(tx, ty) !== TileType.ROAD
      );
    }
    const half = Math.floor(def.size / 2);
    for (let dz = -half; dz <= half; dz++) {
      for (let dx = -half; dx <= half; dx++) {
        const x = tx + dx;
        const y = ty + dz;
        if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) return false;
        if (!BIOME_INFO[this.getTile(x, y)].build || this.occupiedTiles.has(`${x},${y}`)) return false;
      }
    }
    return true;
  }

  placeBuilding(
    typeId: BuildingType,
    tx: number,
    ty: number,
    free = false,
    isEnemy = false,
    triggerSave = true,
  ): BuildingEntity | null {
    const def = BUILDINGS[typeId];
    if (def.isTilePaint) {
      if (!free && !this.canAfford(def.cost)) {
        sfx.error();
        this.cb.onToast('Not enough Wood for Cobble Road.');
        return null;
      }
      if (!this.canPlaceBuilding(typeId, tx, ty)) return null;
      if (!free) this.payCost(def.cost);
      this.paintSingleTile(tx, ty, TileType.ROAD);
      sfx.build();
      return null;
    }

    if (!free && !this.canPlaceBuilding(typeId, tx, ty)) return null;
    if (!free && !this.canAfford(def.cost)) {
      sfx.error();
      this.cb.onToast('Not enough resources to construct.');
      return null;
    }
    if (!free) this.payCost(def.cost);

    const half = Math.floor(def.size / 2);
    for (let dz = -half; dz <= half; dz++) {
      for (let dx = -half; dx <= half; dx++) {
        const r = this.getResourceAt(tx + dx, ty + dz);
        if (r) this.removeResource(r, false);
      }
    }

    const mesh = this.models.createBuildingMesh(typeId, isEnemy);
    mesh.position.set(tx + 0.5, 0, ty + 0.5);
    if (typeId === 'citadel') {
      mesh.rotation.y = CASTLE_ROTATION_RAD;
    }
    this.buildingGroup.add(mesh);

    const b: BuildingEntity = {
      id: this.nextId++,
      type: typeId,
      name: isEnemy ? `Rival ${def.name}` : def.name,
      tx,
      ty,
      size: def.size,
      x: tx + 0.5,
      z: ty + 0.5,
      hp: def.hp,
      maxHp: def.hp,
      level: 1,
      isEnemy,
      cooldown: 0,
      mesh,
      popAnim: free ? 0 : 1.0,
    };
    this.buildings.push(b);
    if (!b.isEnemy && b.type === 'citadel') {
      applyCastleSkinToGroup(b.mesh, getCastleSkinDef(this.castleSkinId), this.castleEnchantLv, 2.35, 4.9);
      ensureBarrierDome(b.mesh, 3.15, 0x34d399, 1.35);
    }
    for (let dz = -half; dz <= half; dz++) {
      for (let dx = -half; dx <= half; dx++) {
        this.occupiedTiles.set(`${tx + dx},${ty + dz}`, b);
      }
    }

    if (!isEnemy) {
      this.recalcRates();
      if (!free) {
        sfx.build();
        this.spawnBurst(b.x, 0.7, b.z, 0xffd97d, 10);
        this.addFloatText(b.x, 1.5, b.z, `Built ${def.shortName}`, '#ffe79e');
        if (typeId === 'barracks') {
          if (this.getTotalLivingTroops() < this.getGarrisonCapacity()) {
            this.garrison.magar++;
            this.addFloatText(b.x, 1.9, b.z, '+1 Magar (Garrison)', '#93c5fd');
          }
        }
        if (typeId === 'citadel') {
          const capAfter = this.getGarrisonCapacity();
          const marchAfter = this.getMarchLimit();
          if (this.getTotalLivingTroops() < capAfter) {
            this.garrison.thakuri++;
            this.addFloatText(b.x, 2.2, b.z, '+1 Thakuri · +50 March · +150 Cap', '#fde68a');
          } else {
            this.addFloatText(b.x, 2.2, b.z, `March ${marchAfter} · Cap ${capAfter}`, '#fde68a');
          }
        }
      }
    }
    if (triggerSave) {
      this.scheduleSave();
      this.emitSnapshot();
    }
    return b;
  }

  private removeBuilding(b: BuildingEntity, refund = false): void {
    if (isProtectedBuildingType(b.type) && (refund || !b.isEnemy)) {
      if (refund) {
        sfx.error();
        this.cb.onToast(getProtectionMessage(b.name));
      }
      return;
    }
    this.buildingGroup.remove(b.mesh);this.impactReactions.delete(b.mesh);
    const half = Math.floor(b.size / 2);
    for (let dz = -half; dz <= half; dz++) {
      for (let dx = -half; dx <= half; dx++) {
        this.occupiedTiles.delete(`${b.tx + dx},${b.ty + dz}`);
      }
    }
    if (b.isEnemy) {
      this.removedEnemyCastles.add(`${Math.floor(b.tx / CHUNK_SIZE)},${Math.floor(b.ty / CHUNK_SIZE)}`);
    }
    const idx = this.buildings.indexOf(b);
    if (idx >= 0) this.buildings.splice(idx, 1);
    if (refund) {
      (Object.entries(BUILDINGS[b.type].cost || {}) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
        this.res[k] += Math.floor(v * 0.5);
      });
      this.addFloatText(b.x, 1.2, b.z, 'Demolished (+50%)', '#f5b041');
    }
    this.spawnBurst(b.x, 0.8, b.z, 0xa8a29e, 14);
    this.recalcRates();
    if (this.selected?.kind === 'building' && this.selected.ref === b) this.selected = null;
    this.scheduleSave();
    this.emitSnapshot();
  }

  private recalcRates(): void {
    const r: Resources = { wood: 0, stone: 0, gold: 0, food: 0, crystal: 0 };
    for (const b of this.buildings) {
      if (b.isEnemy) continue;
      const mult = 1 + (b.level - 1) * 0.65;
      (Object.entries(BUILDINGS[b.type].rate || {}) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
        r[k] += v * mult;
      });
    }
    const harvestMult = 1 + this.research.harvest * 0.15;
    const rallyMult = Date.now() < this.rallyBuffUntil ? 1.25 : 1;
    for (const plot of this.kingdomPlots) {
      if (!plot.buildingType) continue;
      const def = KINGDOM_PLOT_BUILDINGS.find((p) => p.type === plot.buildingType);
      if (!def) continue;
      const mult = (1 + (Math.max(1, plot.level) - 1) * 0.65) * harvestMult;
      (Object.entries(def.rate || {}) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
        r[k] += v * mult;
      });
    }
    const lmBuffs = computeLandmarkBuffs(this.worldLandmarkDefs, this.worldLandmarkStates);
    const skinBuffs = getSkinEffectiveBuffs(this.castleSkinId, this.castleEnchantLv);
    const shrineMult = 1 + (lmBuffs.rateBonusPct + skinBuffs.prodPct) / 100;
    (Object.keys(r) as ResourceKey[]).forEach((k) => {
      r[k] *= rallyMult * shrineMult;
    });
    this.rates = r;
  }

  private isTreeResource(r: ResourceNode): boolean {
    return r.resType === 'wood' || r.kind === 'oak' || r.kind === 'pine' || r.kind === 'snowpine';
  }

  private spawnTreeFall(r: ResourceNode, fromX?: number, fromZ?: number): void {
    if (this.fallenVisuals.length >= 24) {
      const old = this.fallenVisuals.shift();
      if (old) {
        this.fxGroup.remove(old.mesh);
        if (old.stumpMesh) this.fxGroup.remove(old.stumpMesh);
      }
    }
    const rx = r.tx + 0.5;
    const rz = r.ty + 0.5;
    // Direction the tree falls: directly away from the chopping troop (or saved chopDir, or random angle).
    let dirX = r.chopDirX ?? 0;
    let dirZ = r.chopDirZ ?? 0;
    if (typeof fromX === 'number' && typeof fromZ === 'number') {
      dirX = rx - fromX;
      dirZ = rz - fromZ;
    }
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.01) {
      const ang = (r.tx * 1.7 + r.ty * 2.9) % (Math.PI * 2);
      dirX = Math.cos(ang);
      dirZ = Math.sin(ang);
    } else {
      dirX /= len;
      dirZ /= len;
    }

    // Wrap the tree in a base-pivot group positioned at the ground trunk base so it tips naturally.
    const pivot = new THREE.Group();
    pivot.position.set(rx, 0, rz);
    r.mesh.position.set(0, 0, 0);
    r.mesh.rotation.x = 0;
    r.mesh.rotation.z = 0;
    pivot.add(r.mesh);
    this.fxGroup.add(pivot);

    // Leave a crisp cut wooden stump right where the trunk stood.
    const stump = new THREE.Group();
    const scaleS = r.mesh.scale.x || 1;
    stump.position.set(rx, 0, rz);
    const bark = new THREE.Mesh(this.stumpBarkGeo, this.stumpBarkMat);
    bark.position.y = 0.1;
    bark.castShadow = true;
    bark.receiveShadow = true;
    const top = new THREE.Mesh(this.stumpTopGeo, this.stumpTopMat);
    top.position.y = 0.215;
    top.receiveShadow = true;
    stump.add(bark, top);
    stump.scale.setScalar(scaleS);
    this.fxGroup.add(stump);

    // Initial splinter & leaf burst right at the cut notch.
    this.spawnBurst(rx, 0.35, rz, 0x8d6748, 7);
    this.spawnBurst(rx, 0.42, rz, 0xd4b483, 6);
    this.spawnBurst(rx, 1.05, rz, r.kind === 'snowpine' ? 0xe2e8f0 : 0x4d7c0f, 8);
    if (this.viewMode === 'world') sfx.chop('wood', { x: rx, z: rz });

    this.fallenVisuals.push({
      mesh: pivot,
      stumpMesh: stump,
      age: 0,
      startY: 0,
      startXRot: 0,
      startZRot: 0,
      duration: 2.55,
      isTree: true,
      // Horizontal rotation axis perpendicular to fall direction (dirZ, 0, -dirX)
      fallAxisX: dirZ,
      fallAxisZ: -dirX,
      impactDone: false,
      scale: scaleS,
      startScale: scaleS,
      x: rx,
      z: rz,
    });
  }

  private removeResource(r: ResourceNode, grantYield = true, fallFromX?: number, fallFromZ?: number): void {
    this.resourceGroup.remove(r.mesh);
    if (this.isTreeResource(r) && (grantYield || r.remaining <= 0) && this.viewMode === 'world') {
      this.spawnTreeFall(r, fallFromX, fallFromZ);
    }
    this.removedResources.add(`${r.tx},${r.ty}`);
    const ch = this.loadedChunks.get(`${Math.floor(r.tx / CHUNK_SIZE)},${Math.floor(r.ty / CHUNK_SIZE)}`);
    if (ch) {
      const idx = ch.resources.indexOf(r);
      if (idx >= 0) ch.resources.splice(idx, 1);
    }
    if (grantYield && r.remaining > 0) {
      this.res[r.resType] += r.remaining;
      this.addFloatText(r.tx + 0.5, 1.1, r.ty + 0.5, `+${Math.round(r.remaining)} ${r.resType}`, '#b7f5a6');
      r.remaining = 0;
    }
    if (this.selected?.kind === 'resource' && this.selected.ref === r) {
      this.selected = null;
    }
    this.scheduleSave();
  }

  private harvestResource(r: ResourceNode): void {
    r.hp -= 12;
    const isTree = this.isTreeResource(r);
    r.shake = isTree ? 0.34 : 0.22;
    r.chopStrength = isTree ? 1.0 : 0.6;
    const rx = r.tx + 0.5;
    const rz = r.ty + 0.5;
    const dx = rx - this.camTarget.x;
    const dz = rz - this.camTarget.z;
    const dl = Math.hypot(dx, dz) || 1;
    r.chopDirX = dx / dl;
    r.chopDirZ = dz / dl;
    const sp = { x: rx, z: rz };
    if (r.resType === 'wood' || r.resType === 'food') sfx.chop(r.resType, sp);
    else sfx.mine(r.resType, sp);
    if (isTree) {
      this.spawnBurst(rx, 0.42, rz, 0x8d6748, 5);
      this.spawnBurst(rx, 0.48, rz, 0xd4b483, 4);
      this.spawnBurst(rx, 1.15, rz, r.kind === 'snowpine' ? 0xe2e8f0 : 0x4d7c0f, 5);
    } else {
      const chipCol = r.resType === 'gold' ? 0xffc83b : r.resType === 'crystal' ? 0x42e9ff : 0x9aa5b1;
      this.spawnBurst(rx, 0.7, rz, chipCol, 6);
    }
    if (r.hp <= 0) {
      this.removeResource(r, true, this.camTarget.x, this.camTarget.z);
    } else {
      const gain = Math.min(r.remaining, 8);
      r.remaining -= gain;
      this.res[r.resType] += gain;
      this.addFloatText(rx, 1.0, rz, `+${gain} ${r.resType}`, '#ffe79e');
      this.scheduleSave();
    }
    this.emitSnapshot();
  }

  private spawnMonster(typeId: MonsterType, x: number, z: number, chunkSpawnKey: string | null): MonsterEntity {
    const info = MONSTER_TYPES[typeId];
    const mesh = this.models.createMonsterMesh(typeId);
    mesh.position.set(x, 0, z);
    this.monsterGroup.add(mesh);

    const hpEl = document.createElement('div');
    hpEl.className = 'world-hp monster-hp';
    hpEl.dataset.level = `Lv.${info.level} ${info.name}`;
    hpEl.innerHTML = '<div style="width:100%;background:#ef4444;"></div>';
    const warningRing=new THREE.Mesh(this.monsterWarningGeometry,this.monsterWarningMaterial);
    warningRing.visible=false;
    warningRing.position.set(x,.075,z);
    this.monsterGroup.add(warningRing);
    this.fxLayer.appendChild(hpEl);

    const m: MonsterEntity = {
      id: this.nextId++,
      type: typeId,
      name: info.name,
      level: info.level,
      x,
      z,
      homeX: x,
      homeZ: z,
      hp: info.hp,
      maxHp: info.hp,
      attack: info.attack,
      defense: info.defense,
      spd: info.spd,
      detectRange: info.detectRange,
      flying: !!info.flying,
      reward: info.reward,
      mesh,
      hpEl,
      atkCooldown: 0,
      wanderTimer: Math.random() * 2,
      wanderAngle: Math.random() * Math.PI * 2,
      hitFlash: 0,
      lungeAnim: 0,
      windup: 0,
      strikeTarget: null,
      strikeKind: null,
      warningRing,
      phase: Math.random() * Math.PI * 2,
      chunkSpawnKey,
      combatStartedAt: null,
      targetDurationSec: getMonsterTargetDuration(info.level),
    };
    this.monsters.push(m);
    return m;
  }

  private removeMonsterAtIndex(i: number, grantReward = true): void {
    const m = this.monsters[i];
    const mScale = MONSTER_TYPES[m.type].scale;
    this.monsterGroup.remove(m.mesh, m.warningRing);
    this.impactReactions.delete(m.mesh);
    if (grantReward) {
      this.queueFallenVisual(m.mesh, { isMonster: true, scale: mScale, x: m.x, z: m.z });
    }
    m.hpEl.remove();
    if (grantReward) {
      if (m.chunkSpawnKey) this.killedMonsters.add(m.chunkSpawnKey);
      this.kills++;
      sfx.kill({ x: m.x, z: m.z });
      // Primary billowing gray-brown dust cloud & rising dark smoke plume.
      this.worldEffects.smokeDeath(m.x, Math.max(0.28, mScale * 0.42), m.z, mScale);
      const parts: string[] = [];
      (Object.entries(m.reward) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
        this.res[k] += v;
        parts.push(`+${v} ${k}`);
      });
      // Hunt Combo Streak: chain monster kills within 45s for +25%..+100% bonus Gold & Crystal loot!
      const nowMs = Date.now();
      this.huntComboCount = nowMs < this.huntComboUntil ? Math.min(5, this.huntComboCount + 1) : 1;
      this.huntComboUntil = nowMs + 45_000;
      if (this.huntComboCount >= 2) {
        const bonusPct = (this.huntComboCount - 1) * 25;
        const bonusGold = Math.max(15, Math.round(((m.reward.gold || 20) * bonusPct) / 100));
        const bonusCrystal = Math.max(2, Math.round(((m.reward.crystal || 3) * bonusPct) / 100) + this.huntComboCount);
        this.res.gold += bonusGold;
        this.res.crystal += bonusCrystal;
        this.spawnBurst(m.x, Math.max(1.2, mScale * 0.8), m.z, 0xfacc15, 22);
        this.addFloatText(
          m.x,
          Math.max(2.1, mScale * 1.2 + 1.3),
          m.z,
          `🔥 x${this.huntComboCount} COMBO! +${bonusGold}G +${bonusCrystal}C`,
          '#fde047',
        );
      }
      this.addFloatText(m.x, Math.max(1.5, mScale * 1.1 + 0.8), m.z, parts.join(' '), '#ffd166');
      this.scheduleSave();
      this.emitSnapshot();
    }
    if (this.selected?.kind === 'monster' && this.selected.ref === m) this.selected = null;
    this.monsters.splice(i, 1);
  }

  private damageMonster(m: MonsterEntity, rawAttack: number, mult = 1, source?:{x:number;z:number}): void {
    if (m.hp <= 0) return;
    if (m.combatStartedAt === null) m.combatStartedAt = this.time;
    const elapsedSec = Math.max(0, this.time - m.combatStartedAt);
    const dmg = calculateDamage(rawAttack, m.defense, mult, 3);
    const paced = applyPacedMonsterDamage(m.hp, m.maxHp, dmg, elapsedSec, m.targetDurationSec);
    const before = m.hp;
    m.hp = paced.nextHp;
    m.hitFlash = HIT_REACTION_SECONDS;
    this.markImpact(m.mesh, m.x, m.z, source);
    const shownDmg = Math.max(1, before - m.hp || Math.min(dmg, 3));
    // Coalesce simultaneous squad hits into a single readable damage number.
    const label=this.floatTexts.find(f=>f.damageId===m.id && this.time-(f.lastDamageAt??-2)<.20 && f.age<.34);
    if(label){
      label.damageTotal=(label.damageTotal??0)+shownDmg;label.el.textContent=`-${label.damageTotal}`;
      label.lastDamageAt=this.time;
    } else if(this.viewMode==='world' && Math.hypot(m.x-this.camTarget.x,m.z-this.camTarget.z)<45){
      const f=this.addFloatText(m.x,MONSTER_TYPES[m.type].scale*.85+.8,m.z,`-${shownDmg}`,'#ffc6a0');
      f.damageId=m.id;f.damageTotal=shownDmg;f.lastDamageAt=this.time;
      if(mult>=1.1)sfx.cavalryCharge({x:m.x,z:m.z});
      else sfx.swordHit({x:m.x,z:m.z});
      this.spawnBurst(m.x,monsterBodyVolume(m.type,MONSTER_TYPES[m.type].scale,m.x,m.z).center.y,m.z,0xe2ac73,4);
    }
    if (m.hp <= 0) {
      const idx = this.monsters.indexOf(m);
      if (idx >= 0) this.removeMonsterAtIndex(idx, true);
    }
    this.emitSnapshot();
  }

  private spawnTroop(type: TroopType, x: number, z: number, homeBuilding: BuildingEntity | null): TroopEntity {
    const info = TROOP_TYPES[type];
    const mesh = this.models.createTroopMesh(type);
    mesh.position.set(x, 0, z);
    this.troopGroup.add(mesh);

    const hpEl = document.createElement('div');
    hpEl.className = 'world-hp';
    hpEl.innerHTML = '<div style="width:100%;background:#38bdf8;"></div>';
    this.fxLayer.appendChild(hpEl);

    const hpBonus = type === 'thakuri' ? 1 + this.research.cavalry * 0.15 : 1;
    const lmBuffs = computeLandmarkBuffs(this.worldLandmarkDefs, this.worldLandmarkStates);
    const skinBuffs = getSkinEffectiveBuffs(this.castleSkinId, this.castleEnchantLv);
    const shrineAtkMult = 1 + (lmBuffs.atkBonusPct + skinBuffs.atkPct) / 100;
    const atkBonus =
      (type === 'magar'
        ? 1 + this.research.infantry * 0.15
        : type === 'limbu'
          ? 1 + this.research.archer * 0.15
          : 1) * shrineAtkMult;
    const towerStats = this.getKingdomTowerStats();
    const defMult = 1 + (skinBuffs.defPct + towerStats.defPct) / 100;
    const marchMult = 1 + skinBuffs.marchPct / 100;
    const gatherBonus = (1 + this.research.harvest * 0.15) * (1 + skinBuffs.gatherPct / 100);

    const tr: TroopEntity = {
      id: this.nextId++,
      type,
      name: info.name,
      level: 1,
      x,
      z,
      homeX: homeBuilding ? homeBuilding.x : x,
      homeZ: homeBuilding ? homeBuilding.z + 1.8 : z,
      hp: Math.round(info.hp * hpBonus),
      maxHp: Math.round(info.hp * hpBonus),
      attack: Math.round(info.attack * atkBonus),
      defense: Math.round(info.defense * defMult),
      speed: info.speed * marchMult,
      range: info.range,
      attackSpeed: info.attackSpeed,
      carryCapacity: info.carryCapacity,
      gatherRate: info.gatherRate * gatherBonus,
      carryAmount: 0,
      carryType: null,
      order: { kind: 'idle' },
      selected: false,
      atkCooldown: 0,
      recoilAnim: 0,
      hitFlash: 0,
      walkPhase: 0,
      minePhase: 0,
      pendingAtk: null,
      routeLine: null,
      routeColor: 0x5eead4,
      squadId: null,
      formLocalX: 0,
      formLocalZ: 0,
      mesh,
      hpEl,
      phase: Math.random() * Math.PI * 2,
      nav: createNavState(x, z),
    };
    this.troops.push(tr);
    return tr;
  }

  private spawnProjectile(x:number,y:number,z:number,target:MonsterEntity,dmg:number,kind:'arrow'|'crystal'|'arcane',visual=true):void {
    this.launchProjectile({x,y,z},{kind:'monster',id:target.id},dmg,kind,visual);
  }

  private getCombatVolume(target:StrikeTarget,origin?:Point3):{center:Point3;radius:number}|null {
    if(target.kind==='monster'){
      const m=this.monsters.find(mm=>mm.id===target.id&&mm.hp>0);
      if(!m)return null;
      const bob=m.flying?Math.sin(this.time*4+m.phase)*.35:0;
      return monsterBodyVolume(m.type,MONSTER_TYPES[m.type].scale,m.x,m.z,bob);
    }
    const def=this.worldLandmarkDefs.find(d=>d.id===target.id),st=this.worldLandmarkStates[target.id];
    if(!def||!st||st.hp<=0||st.owner==='player')return null;
    const x=def.tx+.5,z=def.ty+.5;
    const dx=(origin?.x??x)-x,dz=(origin?.z??z)-z,len=Math.hypot(dx,dz)||1;
    const edge=Math.max(.6,def.footprint*.36);
    return {center:{x:x+dx/len*edge,y:def.tier==='congress'?2.0:1.25,z:z+dz/len*edge},radius:.48};
  }

  private launchProjectile(origin:Point3,target:StrikeTarget,dmg:number,kind:'arrow'|'crystal'|'arcane',visual=true):void {
    const volume=this.getCombatVolume(target,origin);
    if(!volume)return;
    const aim=volume.center;
    const geo=kind==='arrow'?_arrowGeo:_orbGeo,col=kind==='arcane'?0xc07dff:kind==='crystal'?0x5eeeff:0xfde047;
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:col}));
    mesh.position.set(origin.x,origin.y,origin.z);mesh.visible=visual;this.fxGroup.add(mesh);
    const speed=kind==='arrow'?16:14,dx=aim.x-origin.x,dz=aim.z-origin.z;
    const flightTime=Math.max(.08,Math.hypot(dx,dz)/speed),gravity=kind==='arrow'?9.5:0;
    this.projectiles.push({
      mesh,x:origin.x,y:origin.y,z:origin.z,vx:dx/flightTime,
      vy:(aim.y-origin.y+.5*gravity*flightTime*flightTime)/flightTime,vz:dz/flightTime,
      target,landmarkContact:target.kind==='landmark'?aim:undefined,dmg,gravity,life:Math.max(.5,flightTime+.45),
    });
  }

  private landmarkReach(id:string,type:TroopType):number {
    const def=this.worldLandmarkDefs.find(d=>d.id===id);
    return (def?.tier==='congress'?5.8:3.8)+(type==='limbu'?0.8:0);
  }

  private startTroopAttack(tr:TroopEntity,target:StrikeTarget):void {
    if(tr.pendingAtk||tr.atkCooldown>0)return;
    tr.pendingAtk=createAttack(tr.type,target);
    tr.atkCooldown=tr.attackSpeed;
  }

  private resolveTroopImpact(tr:TroopEntity,action:AttackAction,visual:boolean):void {
    const target=action.target,volume=this.getCombatVolume(target,{x:tr.x,y:.9,z:tr.z});
    if(!volume)return;
    let tx=volume.center.x,tz=volume.center.z;
    if(target.kind==='landmark'){
      const def=this.worldLandmarkDefs.find(d=>d.id===target.id)!;tx=def.tx+.5;tz=def.ty+.5;
    }
    const reach=target.kind==='landmark'?this.landmarkReach(target.id,tr.type):tr.range+.35;
    if(!canCommitAttack(tr.hp>0,true,Math.hypot(tx-tr.x,tz-tr.z),reach))return;
    if(tr.type==='limbu'){
      let origin={x:tr.x,y:.9,z:tr.z};
      const rig=visual?tr.mesh.userData.limbuRig as LimbuRigRefs|undefined:undefined;
      if(rig){
        const bow=rig.nockedArrow.getWorldPosition(new THREE.Vector3());
        origin={x:bow.x,y:bow.y,z:bow.z};
      }
      this.launchProjectile(origin,target,tr.attack,'arrow',visual);
      if(visual&&this.viewMode==='world'&&this.time-this.lastArrowSfxAt>.10){this.lastArrowSfxAt=this.time;sfx.arrow({x:tr.x,z:tr.z});}
    }else if(target.kind==='monster'){
      const m=this.monsters.find(mm=>mm.id===target.id);
      if(m)this.damageMonster(m,tr.attack,tr.type==='thakuri'?1.15:1,{x:tr.x,z:tr.z});
    }else this.damageLandmark(target.id,tr.attack);
  }

  private markImpact(mesh:THREE.Group,x:number,z:number,source?:{x:number;z:number}):void {
    const dx=x-(source?.x??x),dz=z-(source?.z??z-1),len=Math.hypot(dx,dz)||1;
    this.impactReactions.set(mesh,{remaining:HIT_REACTION_SECONDS,dx:dx/len,dz:dz/len});
  }

  private triggerTroopHitFlash(tr: TroopEntity): void {
    tr.hitFlash = TROOP_HIT_FLASH_SECONDS;
    if (!tr.flashMesh && tr.mesh.visible) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff2b2b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const shell = new THREE.Mesh(_troopFlashGeo, mat);
      shell.position.y = tr.type === 'thakuri' ? 0.92 : 0.62;
      if (tr.type === 'thakuri') shell.scale.set(1.38, 1.25, 1.65);
      shell.renderOrder = 6;
      tr.mesh.add(shell);
      tr.flashMesh = shell;
    }
    if (tr.flashMesh) {
      tr.flashMesh.visible = tr.mesh.visible;
      (tr.flashMesh.material as THREE.MeshBasicMaterial).opacity = 0.62;
    }
  }

  private clearTroopHitFlash(tr: TroopEntity): void {
    tr.hitFlash = 0;
    if (tr.flashMesh) {
      tr.mesh.remove(tr.flashMesh);
      (tr.flashMesh.material as THREE.Material).dispose();
      tr.flashMesh = undefined;
    }
  }

  private queueFallenVisual(
    mesh: THREE.Group,
    opts?: { isMonster?: boolean; scale?: number; x?: number; z?: number },
  ): void {
    if (!mesh.visible || this.viewMode !== 'world') return;
    if (this.fallenVisuals.length >= 18) {
      const old = this.fallenVisuals.shift();
      if (old) this.fxGroup.remove(old.mesh);
    }
    this.fxGroup.add(mesh);
    const isMonster = !!opts?.isMonster;
    this.fallenVisuals.push({
      mesh,
      age: 0,
      startY: mesh.position.y,
      startXRot: mesh.rotation.x,
      startZRot: mesh.rotation.z,
      duration: isMonster ? MONSTER_DEATH_FALL_SECONDS : 0.55,
      isMonster,
      scale: opts?.scale ?? 1,
      startScale: mesh.scale.x || 1,
      wispTimer: 0.14,
      x: opts?.x ?? mesh.position.x,
      z: opts?.z ?? mesh.position.z,
    });
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count = 8, view: ViewMode = 'world'): void {
    const effects = view === 'kingdom' ? this.kingdomEffects : this.worldEffects;
    effects.burst(x, y, z, color, count);
  }

  private addFloatText(wx: number, wy: number, wz: number, text: string, color = '#fff', view: ViewMode = 'world'): FloatTextEntity {
    if(this.floatTexts.length>=48){this.floatTexts.shift()?.el.remove();}
    const el = document.createElement('div');
    el.className = 'float-txt';
    el.textContent = text;
    el.style.color = color;
    this.fxLayer.appendChild(el);
    const item:FloatTextEntity={el,wx,wy,wz,age:0,life:1.05,view};
    this.floatTexts.push(item);
    return item;
  }

  private updateCombatHP(el:HTMLDivElement,hp:number,maxHp:number,x:number,y:number,z:number,show:boolean,color?:string):void {
    const scr=show&&Math.hypot(x-this.camTarget.x,z-this.camTarget.z)<44?this.projectToScreen(x,y,z):null;
    el.style.display=scr?'block':'none';
    if(!scr)return;
    el.style.left=`${scr.x}px`;el.style.top=`${scr.y}px`;
    const bar=el.firstElementChild as HTMLElement;
    bar.style.width=`${Math.max(0,Math.min(100,hp/Math.max(1,maxHp)*100))}%`;
    if(color)bar.style.backgroundColor=color;
    el.dataset.health=`${Math.ceil(hp)} / ${Math.ceil(maxHp)}`;
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    _projVec.set(wx, wy, wz).project(this.camera);
    if (_projVec.z > 1 || _projVec.z < -1) return null;
    return {
      x: (_projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-_projVec.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  private isPositionBlocked(x: number, z: number, ignoreBuilding?: BuildingEntity): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(z);
    if (!BIOME_INFO[this.getTile(tx, ty)].walk) return true;
    const b = this.occupiedTiles.get(`${tx},${ty}`);
    if (b && b !== ignoreBuilding) return true;
    return false;
  }

  private findNearestStorage(x: number, z: number): BuildingEntity | null {
    let best: BuildingEntity | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.isEnemy) continue;
      if (b.type === 'citadel' || b.type === 'lumber' || b.type === 'mine' || b.type === 'farm' || b.type === 'house') {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
    }
    return best;
  }

  private followNavWaypoint(
    nav: NavProgressState,
    x: number,
    z: number,
    goalX: number,
    goalZ: number,
    ignoreBuilding?: BuildingEntity,
    forceRepath = false,
  ): { x: number; z: number } {
    const goalChanged = Math.hypot(goalX - nav.goalX, goalZ - nav.goalZ) > 1.1;
    if (forceRepath || goalChanged || nav.waypoints.length === 0) {
      nav.goalX = goalX;
      nav.goalZ = goalZ;
      nav.waypoints = findGridPath(
        x,
        z,
        goalX,
        goalZ,
        (px, pz) => this.isPositionBlocked(px, pz, ignoreBuilding),
      );
    }
    while (
      nav.waypoints.length > 1 &&
      Math.hypot(nav.waypoints[0].x - x, nav.waypoints[0].z - z) < 0.72
    ) {
      nav.waypoints.shift();
    }
    return nav.waypoints[0] ?? { x: goalX, z: goalZ };
  }

  private moveWithAvoidance(
    entity: { x: number; z: number; mesh: THREE.Group; nav?: NavProgressState },
    targetX: number,
    targetZ: number,
    speed: number,
    dt: number,
    flying = false,
    ignoreBuilding?: BuildingEntity,
  ): boolean {
    const dx = targetX - entity.x;
    const dz = targetZ - entity.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return false;

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const step = Math.min(dist, speed * dt);

    if (flying) {
      entity.x += dirX * step;
      entity.z += dirZ * step;
      entity.mesh.rotation.y = Math.atan2(dirX, dirZ);
      return true;
    }

    const sgn = entity.nav ? entity.nav.detourSign : 1;
    // Try direct step, then steer around solid obstacles/water preferring persistent detour side
    const angles = [0, 0.45 * sgn, -0.45 * sgn, 0.95 * sgn, -0.95 * sgn, 1.45 * sgn, -1.45 * sgn, 2.0 * sgn, -2.0 * sgn];
    for (const a of angles) {
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const sx = dirX * cos - dirZ * sin;
      const sz = dirX * sin + dirZ * cos;
      const nx = entity.x + sx * step;
      const nz = entity.z + sz * step;
      if (!this.isPositionBlocked(nx, nz, ignoreBuilding)) {
        entity.x = nx;
        entity.z = nz;
        entity.mesh.rotation.y = Math.atan2(sx, sz);
        return true;
      }
    }
    if (entity.nav) entity.nav.detourSign = -entity.nav.detourSign;
    return false;
  }

  private showOrderMarker(x: number, z: number, color: number): void {
    this.orderRing.position.set(x, 0.05, z);
    (this.orderRing.material as THREE.MeshBasicMaterial).color.setHex(color);
    this.orderRingTimer = 0.55;
  }

  private setTroopSelected(tr: TroopEntity, selected: boolean): void {
    tr.selected = selected;
    const ring = tr.mesh.userData.selRing as THREE.Mesh | undefined;
    if (ring) ring.visible = selected;
  }

  private getTotalCitadelLevels(): number {
    let citadelLevels = 0;
    for (const b of this.buildings) {
      if (!b.isEnemy && b.type === 'citadel') citadelLevels += b.level;
    }
    return Math.max(1, citadelLevels);
  }

  private getMarchLimit(): number {
    return 50 + (this.getTotalCitadelLevels() - 1) * 50;
  }

  private getGarrisonCapacity(): number {
    return 300 + (this.getTotalCitadelLevels() - 1) * 150;
  }

  private getHospitalCap(): number {
    const base = 40 + (this.getTotalCitadelLevels() - 1) * 30;
    const skinBuffs = getSkinEffectiveBuffs(this.castleSkinId, this.castleEnchantLv);
    return Math.round(base * (1 + skinBuffs.hospitalPct / 100));
  }

  private getWoundedTotal(): number {
    return (
      Math.max(0, Math.floor(this.wounded.magar)) +
      Math.max(0, Math.floor(this.wounded.limbu)) +
      Math.max(0, Math.floor(this.wounded.thakuri))
    );
  }

  private getUnlockedKingdomPlotCount(): number {
    const lv = this.getTotalCitadelLevels();
    return KINGDOM_PLOT_SLOTS.filter((s) => lv >= s.unlockLevel).length;
  }

  private getTotalLivingTroops(): number {
    return (
      Math.max(0, Math.floor(this.garrison.magar)) +
      Math.max(0, Math.floor(this.garrison.limbu)) +
      Math.max(0, Math.floor(this.garrison.thakuri)) +
      this.troops.length +
      this.gateSpawnQueue.length +
      this.trainingQueue.length
    );
  }

  private getAvailableTroops(): TroopCounts {
    return {
      magar: Math.max(0, Math.floor(this.garrison.magar)),
      limbu: Math.max(0, Math.floor(this.garrison.limbu)),
      thakuri: Math.max(0, Math.floor(this.garrison.thakuri)),
    };
  }

  private getPrimaryCitadelPos(): { x: number; z: number } {
    const c = this.buildings.find((b) => !b.isEnemy && b.type === 'citadel');
    if (c) return { x: c.x, z: c.z };
    return { x: HOME_X + 0.5, z: HOME_Y + 0.5 };
  }

  private getNearestCitadelGatePoints(x: number, z: number): CitadelGatePoints & { building: BuildingEntity | null } {
    let best: BuildingEntity | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (!b.isEnemy && b.type === 'citadel') {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
    }
    if (best) {
      const pts = computeCitadelGatePoints(best.x, best.z, best.size, CASTLE_ROTATION_RAD);
      if (!this.isPositionBlocked(pts.apronX, pts.apronZ, best)) {
        return { ...pts, building: best };
      }
      // Fallback apron along unblocked perimeter around the rotated castle
      for (const ang of [CASTLE_ROTATION_RAD + 0.55, CASTLE_ROTATION_RAD - 0.55, 0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const alt = computeCitadelGatePoints(best.x, best.z, best.size, ang);
        if (!this.isPositionBlocked(alt.apronX, alt.apronZ, best)) {
          return { ...pts, apronX: alt.apronX, apronZ: alt.apronZ, building: best };
        }
      }
      return { ...pts, building: best };
    }
    const pts = computeCitadelGatePoints(HOME_X + 0.5, HOME_Y + 0.5, 3, CASTLE_ROTATION_RAD);
    return { ...pts, building: null };
  }

  private getNearestCitadelGate(x: number, z: number): { x: number; z: number; building: BuildingEntity | null } {
    const pts = this.getNearestCitadelGatePoints(x, z);
    return { x: pts.apronX, z: pts.apronZ, building: pts.building };
  }

  private getGarrisonWithQueued(): TroopCounts {
    const out: TroopCounts = {
      magar: this.garrison.magar,
      limbu: this.garrison.limbu,
      thakuri: this.garrison.thakuri,
    };
    for (const q of this.gateSpawnQueue) out[q.type]++;
    return out;
  }

  private disposeLineObj(line: THREE.Line | null): void {
    if (!line) return;
    this.routeGroup.remove(line);
    line.geometry.dispose();
    (line.material as THREE.Material).dispose();
  }

  private clearRouteLine(tr: TroopEntity): void {
    if (!tr.routeLine) return;
    this.disposeLineObj(tr.routeLine);
    tr.routeLine = null;
  }

  private clearSquadRouteLine(sq: SquadEntity): void {
    if (sq.routeLine) {
      this.disposeLineObj(sq.routeLine);
      sq.routeLine = null;
    }
    if (sq.routeMarker) {
      this.routeGroup.remove(sq.routeMarker);
      sq.routeMarker.geometry.dispose();
      (sq.routeMarker.material as THREE.Material).dispose();
      sq.routeMarker = null;
    }
    if (sq.etaEl) {
      sq.etaEl.remove();
      sq.etaEl = null;
    }
  }

  private clearSquadEscort(sq: SquadEntity): void {
    if (sq.escortGroup) {
      this.troopGroup.remove(sq.escortGroup);
      sq.escortGroup = null;
    }
    sq.escortEntries = [];
    sq.cartBody = null;
    sq.cartWheels = [];
    sq.cartCargoGroup = null;
    sq.cartCargoLoaded = false;
  }

  private disposeSquadVisuals(sq: SquadEntity): void {
    this.clearSquadRouteLine(sq);
    this.clearSquadEscort(sq);
  }

  private updateRouteLineObj(
    existing: THREE.Line | null,
    existingColor: number,
    srcX: number,
    srcZ: number,
    destX: number,
    destZ: number,
    color: number,
  ): THREE.Line | null {
    const dist = Math.hypot(destX - srcX, destZ - srcZ);
    if (dist < 0.85) {
      this.disposeLineObj(existing);
      return null;
    }

    const segments = 10;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const f = i / segments;
      const px = THREE.MathUtils.lerp(srcX, destX, f);
      const pz = THREE.MathUtils.lerp(srcZ, destZ, f);
      const py = 0.14 + Math.sin(f * Math.PI) * Math.min(0.45, dist * 0.03);
      pts.push(new THREE.Vector3(px, py, pz));
    }

    if (!existing) {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineDashedMaterial({
        color,
        dashSize: 0.45,
        gapSize: 0.25,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.frustumCulled = false;
      this.routeGroup.add(line);
      return line;
    }

    existing.geometry.setFromPoints(pts);
    existing.computeLineDistances();
    if (existingColor !== color) {
      (existing.material as THREE.LineDashedMaterial).color.setHex(color);
    }
    return existing;
  }

  private updateTroopRouteLine(tr: TroopEntity, destX: number, destZ: number, color: number): void {
    tr.routeLine = this.updateRouteLineObj(tr.routeLine, tr.routeColor, tr.x, tr.z, destX, destZ, color);
    tr.routeColor = color;
  }

  private updateSquadRouteLine(sq: SquadEntity, destX: number, destZ: number, color: number, etaSec?: number): void {
    sq.routeLine = this.updateRouteLineObj(sq.routeLine, sq.routeColor, sq.anchorX, sq.anchorZ, destX, destZ, color);
    sq.routeColor = color;

    const dist = Math.hypot(destX - sq.anchorX, destZ - sq.anchorZ);
    if (!sq.routeLine || dist < 0.85) {
      if (sq.routeMarker) {
        this.routeGroup.remove(sq.routeMarker);
        sq.routeMarker.geometry.dispose();
        (sq.routeMarker.material as THREE.Material).dispose();
        sq.routeMarker = null;
      }
      if (sq.etaEl) {
        sq.etaEl.remove();
        sq.etaEl = null;
      }
      return;
    }

    // Animated traveling route beacon gliding along the arc toward the target
    if (!sq.routeMarker) {
      const mGeo = new THREE.SphereGeometry(0.18, 8, 8);
      const mMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      sq.routeMarker = new THREE.Mesh(mGeo, mMat);
      this.routeGroup.add(sq.routeMarker);
    } else {
      (sq.routeMarker.material as THREE.MeshBasicMaterial).color.setHex(color);
    }
    const f = ((this.time * 0.45 + sq.id * 0.17) % 1);
    const mx = THREE.MathUtils.lerp(sq.anchorX, destX, f);
    const mz = THREE.MathUtils.lerp(sq.anchorZ, destZ, f);
    const my = 0.22 + Math.sin(f * Math.PI) * Math.min(0.45, dist * 0.03);
    sq.routeMarker.position.set(mx, my, mz);

    // Floating screen-space ETA badge anchored cleanly at route midpoint
    if (this.viewMode === 'world' && etaSec !== undefined) {
      if (!sq.etaEl) {
        const el = document.createElement('div');
        el.style.position = 'absolute';
        el.style.transform = 'translate(-50%, -100%)';
        el.style.padding = '1px 5px';
        el.style.borderRadius = '4px';
        el.style.fontSize = '10px';
        el.style.fontWeight = '600';
        el.style.fontFamily = 'ui-monospace, monospace';
        el.style.background = 'rgba(9, 14, 24, 0.82)';
        el.style.border = '1px solid rgba(255,255,255,0.2)';
        el.style.whiteSpace = 'nowrap';
        el.style.pointerEvents = 'none';
        this.fxLayer.appendChild(el);
        sq.etaEl = el;
      }
      const hex = `#${color.toString(16).padStart(6, '0')}`;
      sq.etaEl.style.color = hex;
      sq.etaEl.style.borderColor = `${hex}66`;
      const kmStr = (dist * WORLD_TILE_KM).toFixed(dist * WORLD_TILE_KM >= 1 ? 1 : 2);
      const etaLabel = etaSec >= 60 ? `${Math.floor(etaSec / 60)}m ${etaSec % 60}s` : `${etaSec}s`;
      const suffix = sq.isGatherConvoy ? ' · Cart' : ` · ${sq.memberIds.length}`;
      sq.etaEl.textContent = `${etaLabel} · ${kmStr} km${suffix}`;

      _projVec.set(
        (sq.anchorX + destX) * 0.5,
        0.55 + Math.min(0.45, dist * 0.03),
        (sq.anchorZ + destZ) * 0.5,
      );
      _projVec.project(this.camera);
      if (_projVec.z > 1) {
        sq.etaEl.style.display = 'none';
      } else {
        const sx = (_projVec.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-_projVec.y * 0.5 + 0.5) * window.innerHeight;
        sq.etaEl.style.display = 'block';
        sq.etaEl.style.left = `${sx}px`;
        sq.etaEl.style.top = `${sy}px`;
      }
    } else if (sq.etaEl) {
      sq.etaEl.style.display = 'none';
    }
  }

  private static readonly CLASS_RANK: Record<TroopType, number> = {
    magar: 0,
    limbu: 1,
    thakuri: 2,
  };

  private static readonly FORM_COL_SPACING = 0.88;
  private static readonly FORM_ROW_SPACING = 0.95;

  private getGridMetrics(count: number): { cols: number; rows: number } {
    if (count === 12) return { cols: 4, rows: 3 };
    const cols = Math.min(10, Math.max(1, Math.min(count, Math.ceil(Math.sqrt(count * 1.4)))));
    const rows = Math.max(1, Math.ceil(count / cols));
    return { cols, rows };
  }

  /** Selects up to `maxCount` (12) balanced visual representative troops for solo or mixed marches. */
  private selectSquadVisualRepIds(members: TroopEntity[], maxCount = 12): Set<number> {
    const out = new Set<number>();
    if (members.length <= maxCount) {
      for (const tr of members) out.add(tr.id);
      return out;
    }
    const buckets: Record<TroopType, TroopEntity[]> = {
      magar: [],
      limbu: [],
      thakuri: [],
    };
    for (const tr of members) buckets[tr.type].push(tr);
    const present = (['magar', 'limbu', 'thakuri'] as TroopType[]).filter((t) => buckets[t].length > 0);
    if (present.length === 0) return out;

    const baseShare = Math.floor(maxCount / present.length);
    const taken: Record<TroopType, number> = { magar: 0, limbu: 0, thakuri: 0 };
    let remaining = maxCount;

    // Give each present class an equal share (12 solo, 6+6 two-class, 4+4+4 three-class)
    for (const t of present) {
      const n = Math.min(buckets[t].length, baseShare);
      taken[t] = n;
      remaining -= n;
    }
    // Fill any remaining slots if one class had fewer than its even share
    let safety = 0;
    while (remaining > 0 && safety++ < 24) {
      let progressed = false;
      for (const t of present) {
        if (remaining <= 0) break;
        if (taken[t] < buckets[t].length) {
          taken[t]++;
          remaining--;
          progressed = true;
        }
      }
      if (!progressed) break;
    }

    for (const t of present) {
      for (let i = 0; i < taken[t]; i++) out.add(buckets[t][i].id);
    }
    return out;
  }

  /** Builds dynamic cargo props stacked inside the wooden resource cart bed. */
  private populateCartCargo(group: THREE.Group, resType: ResourceKey | null, loaded: boolean): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
    }
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 });
    if (!loaded || !resType) {
      // Outbound empty travel crate + coiled rope
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.42), woodMat);
      crate.position.set(-0.18, 0.14, 0.08);
      crate.castShadow = true;
      group.add(crate);
      return;
    }

    if (resType === 'food') {
      const sackMat = new THREE.MeshStandardMaterial({ color: 0xdcb45c, roughness: 0.9 });
      for (let i = 0; i < 4; i++) {
        const sack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), sackMat);
        sack.scale.set(1.05, 0.78, 1.15);
        sack.position.set((i % 2 === 0 ? -0.22 : 0.22), 0.18 + (i >= 2 ? 0.16 : 0), i < 2 ? -0.18 : 0.16);
        sack.castShadow = true;
        group.add(sack);
      }
    } else if (resType === 'wood') {
      const logMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.9 });
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3 - r; c++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.12, 7), logMat);
          log.rotation.x = Math.PI / 2;
          log.position.set((c - (2 - r) * 0.5) * 0.24, 0.14 + r * 0.18, 0);
          log.castShadow = true;
          group.add(log);
        }
      }
    } else if (resType === 'stone') {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 });
      const offsets: Array<[number, number, number]> = [
        [-0.22, 0.16, -0.18],
        [0.2, 0.18, -0.1],
        [-0.1, 0.2, 0.2],
        [0.18, 0.34, 0.04],
      ];
      for (const [ox, oy, oz] of offsets) {
        const blk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), stoneMat);
        blk.position.set(ox, oy, oz);
        blk.castShadow = true;
        group.add(blk);
      }
    } else if (resType === 'gold') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.24, emissive: 0x6b4500, emissiveIntensity: 0.22 });
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.42), goldMat);
          bar.position.set(c === 0 ? -0.19 : 0.19, 0.12 + r * 0.17, r === 0 ? -0.14 : 0.12);
          bar.castShadow = true;
          group.add(bar);
        }
      }
      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.34), goldMat);
      peak.position.set(0, 0.44, 0);
      group.add(peak);
    } else {
      // crystal
      const cryMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.18 });
      const spires: Array<[number, number, number, number]> = [
        [0, 0.34, 0, 0.56],
        [-0.24, 0.22, 0.16, 0.36],
        [0.24, 0.24, -0.14, 0.38],
        [-0.18, 0.2, -0.22, 0.3],
      ];
      for (const [cx, cy, cz, ch] of spires) {
        const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), cryMat);
        sp.scale.set(0.85, ch / 0.32, 0.85);
        sp.position.set(cx, cy, cz);
        sp.rotation.set(cx * 0.4, cz * 0.8, -cx * 0.35);
        group.add(sp);
      }
    }
  }

  /** Builds a 4 Cavalry + 4 Infantry + 4 Archers escort pulling a detailed 3D wooden resource cart. */
  private ensureGatherEscort(sq: SquadEntity): void {
    if (sq.escortGroup) return;
    const g = new THREE.Group();
    const entries: EscortEntry[] = [];

    // 4 Thakuri Cavalry leading in front pulling harness
    const cavXs = [-1.5, -0.5, 0.5, 1.5];
    cavXs.forEach((lx, idx) => {
      const m = this.models.createTroopMesh('thakuri');
      m.position.set(lx, 0, 1.95);
      g.add(m);
      entries.push({ type: 'thakuri', mesh: m, localX: lx, localZ: 1.95, phase: idx * 0.85 });
    });

    // 4 Magar Infantry flanking & hauling cart shafts in middle
    const infXs = [-1.35, -0.45, 0.45, 1.35];
    infXs.forEach((lx, idx) => {
      const m = this.models.createTroopMesh('magar');
      m.position.set(lx, 0, 0.68);
      g.add(m);
      entries.push({ type: 'magar', mesh: m, localX: lx, localZ: 0.68, phase: idx * 0.9 + 0.4 });
    });

    // 4 Limbu Archers escorting & guarding behind the cart
    const arcXs = [-1.35, -0.45, 0.45, 1.35];
    arcXs.forEach((lx, idx) => {
      const m = this.models.createTroopMesh('limbu');
      m.position.set(lx, 0, -2.15);
      g.add(m);
      entries.push({ type: 'limbu', mesh: m, localX: lx, localZ: -2.15, phase: idx * 0.8 + 1.1 });
    });

    // Detailed 3D Wooden Supply Cart centered at z = -0.82
    const cartBody = new THREE.Group();
    cartBody.position.set(0, 0.42, -0.82);
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x7a4e26, roughness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x4b2f17, roughness: 0.9 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.65, roughness: 0.45 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xc2a26c, roughness: 0.95 });

    // Cart bed & slatted wooden rails
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 1.48), plankMat);
    bed.castShadow = true;
    bed.receiveShadow = true;
    cartBody.add(bed);

    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 1.46), trimMat);
    leftRail.position.set(-0.5, 0.22, 0);
    leftRail.castShadow = true;
    const rightRail = leftRail.clone();
    rightRail.position.x = 0.5;
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.1), trimMat);
    backRail.position.set(0, 0.22, -0.7);
    const frontRail = backRail.clone();
    frontRail.position.z = 0.7;
    cartBody.add(leftRail, rightRail, backRail, frontRail);

    // Pull shafts extending forward to the Infantry & Cavalry yoke
    for (const sx of [-0.36, 0.36]) {
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.45), trimMat);
      shaft.position.set(sx, 0.04, 1.32);
      shaft.rotation.x = -0.04;
      shaft.castShadow = true;
      cartBody.add(shaft);

      // Lead harness ropes reaching to the 4 Cavalry in front
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.15, 4), ropeMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(sx * 1.1, 0.1, 2.38);
      cartBody.add(rope);
    }

    // Cross yoke bar in front of the Magar Infantry
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 0.08), trimMat);
    yoke.position.set(0, 0.08, 1.92);
    cartBody.add(yoke);

    // Dynamic cargo pile container inside the cart bed
    const cartCargoGroup = new THREE.Group();
    cartCargoGroup.position.set(0, 0.08, 0);
    this.populateCartCargo(cartCargoGroup, sq.convoyResType, false);
    cartBody.add(cartCargoGroup);

    // Two rotating spoked wooden wheels with iron rims
    const wheels: THREE.Object3D[] = [];
    for (const wx of [-0.62, 0.62]) {
      const wheel = new THREE.Group();
      wheel.position.set(wx, -0.06, -0.05);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 7, 16), trimMat);
      rim.rotation.y = Math.PI / 2;
      rim.castShadow = true;
      wheel.add(rim);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 6, 16), ironMat);
      tire.rotation.y = Math.PI / 2;
      wheel.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 8), ironMat);
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      for (let sp = 0; sp < 6; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.045), plankMat);
        spoke.rotation.x = (sp * Math.PI) / 6;
        wheel.add(spoke);
      }
      cartBody.add(wheel);
      wheels.push(wheel);
    }

    g.add(cartBody);
    g.position.set(sq.anchorX, 0, sq.anchorZ);
    g.rotation.y = sq.heading;
    this.troopGroup.add(g);

    sq.escortGroup = g;
    sq.escortEntries = entries;
    sq.cartBody = cartBody;
    sq.cartWheels = wheels;
    sq.cartCargoGroup = cartCargoGroup;
    sq.cartCargoLoaded = false;
  }

  private assignGridSlots(members: TroopEntity[], visualRepIds?: Set<number>): void {
    const count = members.length;
    if (count === 0) return;
    // Place visible representative troops in a tight formation grid (Infantry front, Archers middle, Cavalry rear)
    const slotted =
      visualRepIds && visualRepIds.size > 0
        ? members.filter((m) => visualRepIds.has(m.id))
        : members;
    if (visualRepIds && visualRepIds.size > 0) {
      for (const m of members) {
        if (!visualRepIds.has(m.id)) {
          m.formLocalX = 0;
          m.formLocalZ = 0;
        }
      }
    }
    const visCount = slotted.length;
    if (visCount === 0) return;
    slotted.sort((a, b) => RealmEngine.CLASS_RANK[a.type] - RealmEngine.CLASS_RANK[b.type] || a.id - b.id);
    const { cols, rows } = this.getGridMetrics(visCount);
    for (let i = 0; i < visCount; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = row === rows - 1 ? visCount - row * cols : cols;
      slotted[i].formLocalX = (col - (inRow - 1) / 2) * RealmEngine.FORM_COL_SPACING;
      slotted[i].formLocalZ = -(row - (rows - 1) / 2) * RealmEngine.FORM_ROW_SPACING;
    }
  }

  private slotToWorld(
    anchorX: number,
    anchorZ: number,
    heading: number,
    localX: number,
    localZ: number,
  ): { x: number; z: number } {
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    return {
      x: anchorX + rightX * localX + fwdX * localZ,
      z: anchorZ + rightZ * localX + fwdZ * localZ,
    };
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  private detachTroopFromSquad(tr: TroopEntity): void {
    if (tr.squadId === null) return;
    const sq = this.squads.find((s) => s.id === tr.squadId);
    if (sq) {
      const idx = sq.memberIds.indexOf(tr.id);
      if (idx >= 0) sq.memberIds.splice(idx, 1);
      if (sq.memberIds.length === 0) {
        this.disposeSquadVisuals(sq);
        const si = this.squads.indexOf(sq);
        if (si >= 0) this.squads.splice(si, 1);
      }
    }
    tr.squadId = null;
  }

  private createSquadForMembers(
    members: TroopEntity[],
    order: TroopOrder,
    destX: number,
    destZ: number,
    anchorOverride?: { x: number; z: number },
  ): SquadEntity {
    for (const tr of members) {
      this.detachTroopFromSquad(tr);
      this.clearRouteLine(tr);
      tr.order = order;
      tr.pendingAtk = null;
    }
    const isGatherConvoy = order.kind === 'gather';
    const convoyResType: ResourceKey | null = order.kind === 'gather' ? order.resType : null;
    const visualRepIds = isGatherConvoy ? new Set<number>() : this.selectSquadVisualRepIds(members, 12);
    this.assignGridSlots(members, isGatherConvoy ? undefined : visualRepIds);
    let ax = anchorOverride ? anchorOverride.x : 0;
    let az = anchorOverride ? anchorOverride.z : 0;
    if (!anchorOverride && members.length > 0) {
      for (const tr of members) {
        ax += tr.x;
        az += tr.z;
      }
      ax /= members.length;
      az /= members.length;
    }
    const heading = Math.atan2(destX - ax, destZ - az);
    const sq: SquadEntity = {
      id: this.nextId++,
      order,
      anchorX: ax,
      anchorZ: az,
      heading,
      phase: 0,
      advancing: true,
      memberIds: members.map((m) => m.id),
      routeLine: null,
      routeMarker: null,
      etaEl: null,
      routeColor: 0x5eead4,
      visualRepIds,
      isGatherConvoy,
      convoyResType,
      escortGroup: null,
      escortEntries: [],
      cartBody: null,
      cartWheels: [],
      cartCargoGroup: null,
      cartCargoLoaded: false,
      cartWheelAngle: 0,
      nav: createNavState(ax, az),
      returnStage: 'apron',
      combatSyncTimer: 0,
      settleTimer: 0,
      gateTarget: null,
    };
    for (const tr of members) {
      tr.squadId = sq.id;
      tr.phase = 0;
      if (isGatherConvoy) {
        tr.mesh.visible = false;
      } else {
        tr.mesh.visible = sq.visualRepIds.has(tr.id);
      }
    }
    if (isGatherConvoy) {
      this.ensureGatherEscort(sq);
    }
    this.squads.push(sq);
    return sq;
  }

  private reserveFromGarrison(counts: TroopCounts): TroopType[] {
    const marchLimit = this.getMarchLimit();
    const list: TroopType[] = [];
    const classes: TroopType[] = ['magar', 'limbu', 'thakuri'];
    for (const cls of classes) {
      const want = Math.max(0, Math.floor(counts[cls] || 0));
      const rem = marchLimit - list.length;
      if (rem <= 0) break;
      const take = Math.min(want, rem, this.garrison[cls]);
      if (take > 0) {
        this.garrison[cls] -= take;
        for (let i = 0; i < take; i++) list.push(cls);
      }
    }
    return list;
  }

  private returnTroopToGarrison(tr: TroopEntity): void {
    if (tr.carryType && tr.carryAmount > 0) {
      const amt = Math.floor(tr.carryAmount);
      this.res[tr.carryType] += amt;
      this.addFloatText(tr.x, 1.5, tr.z, `+${amt} ${tr.carryType}`, '#86efac');
      const sq = tr.squadId ? this.squads.find((s) => s.id === tr.squadId) : undefined;
      if (!sq || !sq.convoyDelivered) {
        if (sq) sq.convoyDelivered = true;
        this.gathersDone++;
      }
      tr.carryAmount = 0;
      tr.carryType = null;
    }
    this.detachTroopFromSquad(tr);
    this.garrison[tr.type]++;
    this.spawnBurst(tr.x, 0.35, tr.z, 0xd6b26a, 2);
    this.clearRouteLine(tr);
    this.troopGroup.remove(tr.mesh);
    this.impactReactions.delete(tr.mesh);
    tr.hpEl.remove();
    const idx = this.troops.indexOf(tr);
    if (idx >= 0) this.troops.splice(idx, 1);
    if (this.selected?.kind === 'troop' && this.selected.ref === tr) {
      this.selected = null;
    }
    this.scheduleSave();
  }

  // ===== Public UI Commands =====
  setMode(mode: ControlMode): void {
    this.mode = mode;
    if (this.renderer?.domElement) {
      this.renderer.domElement.style.cursor = mode === 'select' ? 'grab' : 'crosshair';
    }
    while (this.buildGhostGroup.children.length) {
      this.buildGhostGroup.remove(this.buildGhostGroup.children[0]);
    }
    if (mode !== 'select' && mode !== 'demolish' && BUILDINGS[mode] && !BUILDINGS[mode].isTilePaint) {
      const ghost = this.models.createBuildingMesh(mode, false);
      ghost.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = false;
          c.receiveShadow = false;
          (c as THREE.Mesh).material = new THREE.MeshBasicMaterial({
            color: 0x4ade80,
            transparent: true,
            opacity: 0.45,
          });
        }
      });
      this.buildGhostGroup.add(ghost);
      this.buildGhostGroup.visible = true;
    } else {
      this.buildGhostGroup.visible = false;
    }
    this.emitSnapshot();
  }

  private spawnFormationFromGate(
    list: TroopType[],
    order: TroopOrder,
    destX: number,
    destZ: number,
    routeColor: number,
  ): SquadEntity {
    const gate = this.getNearestCitadelGate(destX, destZ);
    const heading = Math.atan2(destX - gate.x, destZ - gate.z);
    const { rows } = this.getGridMetrics(list.length);
    const halfDepth = ((rows - 1) / 2) * RealmEngine.FORM_ROW_SPACING;
    // Center the neat grid formation right outside the Citadel gate plaza
    const anchorX = gate.x;
    const anchorZ = gate.z + Math.max(0.4, halfDepth * 0.65);

    const members: TroopEntity[] = [];
    for (let i = 0; i < list.length; i++) {
      const tr = this.spawnTroop(list[i], gate.x, gate.z, null);
      tr.homeX = gate.x;
      tr.homeZ = gate.z;
      tr.mesh.rotation.y = heading;
      members.push(tr);
    }

    const sq = this.createSquadForMembers(members, order, destX, destZ, { x: anchorX, z: anchorZ });
    for (const tr of members) {
      const slot = this.slotToWorld(sq.anchorX, sq.anchorZ, sq.heading, tr.formLocalX, tr.formLocalZ);
      if (!this.isPositionBlocked(slot.x, slot.z)) {
        tr.x = slot.x;
        tr.z = slot.z;
      } else {
        // Fallback right onto the open gatehouse apron; troop glides straight into its rank
        tr.x = gate.x + Math.max(-1.4, Math.min(1.4, tr.formLocalX));
        tr.z = gate.z + 0.25;
      }
      tr.mesh.position.set(tr.x, 0, tr.z);
      tr.mesh.rotation.y = sq.heading;
    }
    this.updateSquadRouteLine(sq, destX, destZ, routeColor);
    this.spawnBurst(gate.x, 0.55, gate.z, 0xe8c982, 10);
    return sq;
  }

  dispatchAttackMonster(monsterId: number, counts: TroopCounts): number {
    const m = this.monsters.find((mm) => mm.id === monsterId);
    if (!m) {
      this.cb.onToast('That monster is no longer here.');
      this.selected = null;
      this.emitSnapshot();
      return 0;
    }
    const list = this.reserveFromGarrison(counts);
    if (list.length === 0) {
      sfx.error();
      this.cb.onToast('No troops ready inside the castle garrison.');
      return 0;
    }
    this.spawnFormationFromGate(list, { kind: 'attack', monsterId: m.id }, m.x, m.z, 0xf87171);
    this.dispatchesDone++;
    this.showOrderMarker(m.x, m.z, 0xf87171);
    sfx.march();
    this.cb.onToast(`${list.length} troop${list.length === 1 ? '' : 's'} marching in formation to attack ${m.name}.`);
    this.scheduleSave();
    this.emitSnapshot();
    return list.length;
  }

  dispatchMineResource(tx: number, ty: number, counts: TroopCounts): number {
    const r = this.getResourceAt(tx, ty);
    if (!r || r.remaining <= 0) {
      this.cb.onToast('This resource node is depleted.');
      this.selected = null;
      this.emitSnapshot();
      return 0;
    }
    const rx = r.tx + 0.5;
    const rz = r.ty + 0.5;
    const list = this.reserveFromGarrison(counts);
    if (list.length === 0) {
      sfx.error();
      this.cb.onToast('No troops ready inside the castle garrison.');
      return 0;
    }
    this.spawnFormationFromGate(
      list,
      { kind: 'gather', tx: r.tx, ty: r.ty, resType: r.resType },
      rx,
      rz,
      0x34d399,
    );
    this.dispatchesDone++;
    this.showOrderMarker(rx, rz, 0x34d399);
    sfx.march();
    this.cb.onToast(`${list.length} miner${list.length === 1 ? '' : 's'} marching in formation for ${r.resType}.`);
    this.scheduleSave();
    this.emitSnapshot();
    return list.length;
  }

  private recallTroopsToGate(members: TroopEntity[]): void {
    if (members.length === 0) return;
    let cx = 0;
    let cz = 0;
    for (const tr of members) {
      cx += tr.x;
      cz += tr.z;
    }
    cx /= members.length;
    cz /= members.length;
    const gate = this.getNearestCitadelGate(cx, cz);
    const sq = this.createSquadForMembers(members, { kind: 'return' }, gate.x, gate.z, { x: cx, z: cz });
    const carriedMember = members.find((tr) => tr.carryAmount > 0 && tr.carryType);
    if (carriedMember && carriedMember.carryType) {
      sq.isGatherConvoy = true;
      sq.convoyResType = carriedMember.carryType;
      sq.visualRepIds = new Set<number>();
      for (const tr of members) tr.mesh.visible = false;
      this.ensureGatherEscort(sq);
      if (sq.cartCargoGroup) {
        this.populateCartCargo(sq.cartCargoGroup, sq.convoyResType, true);
        sq.cartCargoLoaded = true;
      }
    }
    const hasLoot = members.some((tr) => tr.carryAmount > 0);
    this.updateSquadRouteLine(sq, gate.x, gate.z, hasLoot ? 0xfbbf24 : 0x5eead4);
  }

  cancelOrdersForMonster(monsterId: number): void {
    let count = 0;
    for (let i = this.gateSpawnQueue.length - 1; i >= 0; i--) {
      const q = this.gateSpawnQueue[i];
      if (q.order.kind === 'attack' && q.order.monsterId === monsterId) {
        this.garrison[q.type]++;
        this.gateSpawnQueue.splice(i, 1);
        count++;
      }
    }
    const fieldMembers = this.troops.filter(
      (tr) => tr.order.kind === 'attack' && tr.order.monsterId === monsterId,
    );
    if (fieldMembers.length > 0) {
      this.recallTroopsToGate(fieldMembers);
      count += fieldMembers.length;
    }
    if (count > 0) {
      sfx.march();
      this.cb.onToast(`Recalled ${count} troop${count === 1 ? '' : 's'} back into the castle in formation.`);
      this.scheduleSave();
      this.emitSnapshot();
    }
  }

  cancelOrdersForResource(tx: number, ty: number): void {
    let count = 0;
    for (let i = this.gateSpawnQueue.length - 1; i >= 0; i--) {
      const q = this.gateSpawnQueue[i];
      if (q.order.kind === 'gather' && q.order.tx === tx && q.order.ty === ty) {
        this.garrison[q.type]++;
        this.gateSpawnQueue.splice(i, 1);
        count++;
      }
    }
    const fieldMembers = this.troops.filter(
      (tr) => tr.order.kind === 'gather' && tr.order.tx === tx && tr.order.ty === ty,
    );
    if (fieldMembers.length > 0) {
      this.recallTroopsToGate(fieldMembers);
      count += fieldMembers.length;
    }
    if (count > 0) {
      sfx.march();
      this.cb.onToast(`Recalled ${count} miner${count === 1 ? '' : 's'} back into the castle in formation.`);
      this.scheduleSave();
      this.emitSnapshot();
    }
  }

  focusTrainingBuilding(): void {
    const b =
      this.buildings.find((bb) => !bb.isEnemy && bb.type === 'citadel') ||
      this.buildings.find((bb) => !bb.isEnemy && bb.type === 'barracks');
    if (!b) {
      this.cb.onToast('Build a Citadel or Barracks to train troops.');
      return;
    }
    for (const tr of this.troops) this.setTroopSelected(tr, false);
    this.selected = { kind: 'building', ref: b };
    this.camDesiredTarget.set(b.x, 0, b.z);
    this.emitSnapshot();
  }

  focusSquad(squadId: number): void {
    const sq = this.squads.find((s) => s.id === squadId);
    if (!sq) return;
    if (this.viewMode !== 'world') {
      this.setViewMode('world');
    }
    this.teleportTo(sq.anchorX, sq.anchorZ);
    this.showOrderMarker(sq.anchorX, sq.anchorZ, sq.routeColor || 0x5eead4);
    this.emitSnapshot();
  }

  selectAllTroops(): void {
    if (this.troops.length === 0) {
      const totalInside = this.garrison.magar + this.garrison.limbu + this.garrison.thakuri;
      this.cb.onToast(
        totalInside > 0
          ? `${totalInside} troops are inside your Citadel. Click a monster or resource to deploy.`
          : 'No troops available. Train them at your Citadel or Barracks.',
      );
      return;
    }
    for (const tr of this.troops) this.setTroopSelected(tr, true);
    this.selected = { kind: 'troop', ref: this.troops[0] };
    sfx.march();
    this.cb.onToast(`Selected ${this.troops.length} deployed troops. Right-click to command.`);
    this.emitSnapshot();
  }

  clearSelection(): void {
    for (const tr of this.troops) this.setTroopSelected(tr, false);
    this.selected = null;
    this.selectedArea = null;
    this.kingdomScene?.setSelection(null, null);
    this.emitSnapshot();
  }

  // ===== Kingdom Courtyard View & Landmark Actions =====
  setViewMode(mode: ViewMode): void {
    if (this.viewMode === mode) return;
    if (this.viewMode === 'world') {
      this.worldCamPose = {
        x: this.camDesiredTarget.x,
        z: this.camDesiredTarget.z,
        yaw: this.camDesiredYaw,
        pitch: this.camDesiredPitch,
        dist: this.camDesiredDist,
      };
    } else {
      this.kingdomCamPose = {
        x: this.camDesiredTarget.x,
        z: this.camDesiredTarget.z,
        yaw: this.camDesiredYaw,
        pitch: this.camDesiredPitch,
        dist: this.camDesiredDist,
      };
    }

    this.viewMode = mode;
    this.mode = 'select';
    this.selected = null;
    this.kingdomScene?.setSelection(null, null);
    this.buildGhostGroup.visible = false;

    if (mode === 'kingdom') {
      const dist = this.getCenteredKingdomDist();
      this.kingdomCamPose = { x: 0, z: 0, yaw: CASTLE_ROTATION_RAD, pitch: 0.72, dist };
      this.camTarget.set(0, 0, 0);
      this.camDesiredTarget.set(0, 0, 0);
      this.camYaw = CASTLE_ROTATION_RAD;
      this.camDesiredYaw = CASTLE_ROTATION_RAD;
      this.camPitch = 0.72;
      this.camDesiredPitch = 0.72;
      this.camDist = dist;
      this.camDesiredDist = dist;
      this.kingdomScene?.syncState(this.getTotalCitadelLevels(), this.kingdomPlots);
      this.cb.onToast('Entered your Walled Kingdom Courtyard.');
    } else {
      const pose = this.worldCamPose;
      this.camTarget.set(pose.x, 0, pose.z);
      this.camDesiredTarget.set(pose.x, 0, pose.z);
      this.camYaw = pose.yaw;
      this.camDesiredYaw = pose.yaw;
      this.camPitch = pose.pitch;
      this.camDesiredPitch = pose.pitch;
      this.camDist = pose.dist;
      this.camDesiredDist = pose.dist;
      this.redrawLocalGround(this.camTarget.x, this.camTarget.z);
      this.updateActiveChunks();
      this.cb.onToast('Returned to the 2048×2048 World Map.');
    }
    sfx.march();
    this.emitSnapshot();
  }

  private getCenteredKingdomDist(): number {
    const aspect = Math.max(0.5, window.innerWidth / Math.max(1, window.innerHeight));
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(44 * 0.5));
    // Fits all spaced buildings, full wall border (±22.8), 4 corner bastions (±25.0), and Main Gate symmetrically
    return Math.round(Math.max(54, Math.min(112, 25.0 / (0.82 * aspect * tanHalfFov) + 12)));
  }

  centerKingdomView(): void {
    const dist = this.getCenteredKingdomDist();
    this.kingdomCamPose = { x: 0, z: 0, yaw: CASTLE_ROTATION_RAD, pitch: 0.72, dist };
    if (this.viewMode !== 'kingdom') {
      this.setViewMode('kingdom');
      return;
    }
    this.camDesiredTarget.set(0, 0, 0);
    this.camDesiredYaw = CASTLE_ROTATION_RAD;
    this.camDesiredPitch = 0.72;
    this.camDesiredDist = dist;
  }

  toggleViewMode(): void {
    this.setViewMode(this.viewMode === 'world' ? 'kingdom' : 'world');
  }

  private getLandmarkWorldPos(landmarkId: KingdomLandmarkId): { x: number; z: number } {
    const def = KINGDOM_LANDMARKS.find((l) => l.id === landmarkId);
    return def ? kingdomLocalToWorld(def.x, def.z) : { x: 0, z: 0 };
  }

  focusKingdomLandmark(landmarkId: KingdomLandmarkId): void {
    const def = KINGDOM_LANDMARKS.find((l) => l.id === landmarkId);
    if (!def) return;
    if (this.viewMode !== 'kingdom') this.setViewMode('kingdom');
    this.selected = { kind: 'kingdom_landmark', landmarkId };
    this.kingdomScene?.setSelection(landmarkId, null);
    const wp = kingdomLocalToWorld(def.x, def.z);
    this.camDesiredTarget.set(
      Math.max(-22, Math.min(22, wp.x * 0.72)),
      0,
      Math.max(-22, Math.min(22, wp.z * 0.72)),
    );
    this.camDesiredDist = landmarkId === 'castle' ? 30 : 28;
    sfx.march();
    this.emitSnapshot();
  }

  focusKingdomSlot(slotId: number): void {
    const slot = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === slotId);
    if (!slot) return;
    if (this.viewMode !== 'kingdom') this.setViewMode('kingdom');
    this.selected = { kind: 'kingdom_plot', slotId };
    this.kingdomScene?.setSelection(null, slotId);
    const wp = kingdomLocalToWorld(slot.x, slot.z);
    this.camDesiredTarget.set(
      Math.max(-22, Math.min(22, wp.x * 0.78)),
      0,
      Math.max(-22, Math.min(22, wp.z * 0.78)),
    );
    this.camDesiredDist = 27;
    this.emitSnapshot();
  }

  focusNextOpenKingdomPlot(): void {
    const lv = this.getTotalCitadelLevels();
    const open = this.kingdomPlots.find((p) => {
      const def = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === p.slotId);
      return !!def && lv >= def.unlockLevel && !p.buildingType;
    });
    if (open) {
      this.focusKingdomSlot(open.slotId);
      return;
    }
    const nextLocked = KINGDOM_PLOT_SLOTS.find((s) => s.unlockLevel > lv);
    if (nextLocked) {
      this.focusKingdomSlot(nextLocked.slotId);
      this.cb.onToast(`Upgrade Castle to Lv.${nextLocked.unlockLevel} to unlock Slot #${nextLocked.slotId}.`);
    } else {
      this.focusKingdomSlot(1);
    }
  }

  private getUpgradeJobFor(kind: UpgradeJob['kind'], targetId: number): UpgradeJob | undefined {
    return this.upgradeJobs.find((j) => j.kind === kind && j.targetId === targetId);
  }

  private enqueueUpgradeJob(
    kind: UpgradeJob['kind'],
    targetId: number,
    label: string,
    fromLevel: number,
  ): UpgradeJob {
    const now = Date.now();
    const durationSec = getUpgradeDurationSec(fromLevel);
    const job: UpgradeJob = {
      id: this.nextId++,
      kind,
      targetId,
      label,
      fromLevel,
      toLevel: fromLevel + 1,
      startedAt: now,
      endsAt: now + durationSec * 1000,
      durationSec,
    };
    this.upgradeJobs.push(job);
    return job;
  }

  private applyWorldBuildingLevelUp(b: BuildingEntity): void {
    b.level++;
    b.maxHp = Math.floor(b.maxHp * 1.38);
    b.hp = b.maxHp;
    b.popAnim = 0.8;
    b.mesh.scale.setScalar(1 + (b.level - 1) * 0.06);
    this.recalcRates();
    sfx.build();
    this.addFloatText(b.x, 2.2, b.z, `Lv.${b.level} Complete`, '#ffe199');
    if (b.type === 'citadel' && !b.isEnemy) {
      const prevUnlocked = this.getUnlockedKingdomPlotCount();
      this.kingdomScene?.syncState(this.getTotalCitadelLevels(), this.kingdomPlots);
      const nextUnlocked = this.getUnlockedKingdomPlotCount();
      const gained = Math.max(0, nextUnlocked - prevUnlocked);
      this.cb.onToast(
        gained > 0
          ? `Citadel Lv.${b.level} ready! March ${this.getMarchLimit()} · Cap ${this.getGarrisonCapacity()} · +${gained} Kingdom plots!`
          : `Citadel Lv.${b.level} ready! March limit ${this.getMarchLimit()} · Cap ${this.getGarrisonCapacity()}.`,
      );
    } else {
      this.cb.onToast(`${b.name} upgraded to Lv.${b.level}!`);
    }
  }

  private processTimedJobs(): void {
    const now = Date.now();
    let changed = false;

    // 1. Complete finished troop training jobs
    for (let i = this.trainingQueue.length - 1; i >= 0; i--) {
      const job = this.trainingQueue[i];
      if (now >= job.endsAt) {
        this.trainingQueue.splice(i, 1);
        const qty = Math.max(1, job.count ?? 1);
        this.garrison[job.type] += qty;
        this.trainsDone += qty;
        const info = TROOP_TYPES[job.type];
        const label = qty > 1 ? `+${qty} ${info.name}` : `+1 ${info.name}`;
        if (this.viewMode === 'kingdom') {
          const cp = this.getLandmarkWorldPos('castle');
          this.addFloatText(cp.x, 3.2, cp.z, label, '#93c5fd', 'kingdom');
        } else {
          const home = this.getPrimaryCitadelPos();
          this.addFloatText(home.x, 2.4, home.z, label, '#93c5fd');
        }
        sfx.build();
        this.cb.onToast(
          `${qty > 1 ? `${qty}× ` : ''}${info.name}${job.tier ? ` (Lv.${job.tier})` : ''} finished training and entered the garrison.`,
        );
        changed = true;
      }
    }

    // 2. Complete finished building upgrade jobs
    for (let i = this.upgradeJobs.length - 1; i >= 0; i--) {
      const job = this.upgradeJobs[i];
      if (now < job.endsAt) continue;
      this.upgradeJobs.splice(i, 1);
      changed = true;

      if (job.kind === 'world_building') {
        const b = this.buildings.find((bb) => bb.id === job.targetId && !bb.isEnemy);
        if (b) this.applyWorldBuildingLevelUp(b);
      } else if (job.kind === 'kingdom_castle') {
        const citadel = this.buildings.find((bb) => bb.id === job.targetId && !bb.isEnemy && bb.type === 'citadel');
        if (citadel) {
          this.applyWorldBuildingLevelUp(citadel);
          const cp = this.getLandmarkWorldPos('castle');
          this.addFloatText(cp.x, 3.8, cp.z, `Castle Lv.${citadel.level}!`, '#ffe199', 'kingdom');
        }
      } else if (job.kind === 'kingdom_plot') {
        const slotDef = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === job.targetId);
        const plot = this.kingdomPlots.find((p) => p.slotId === job.targetId);
        if (slotDef && plot && plot.buildingType) {
          plot.level++;
          if (plot.buildingType === 'barracks') {
            const cap = this.getGarrisonCapacity();
            if (this.getTotalLivingTroops() < cap) this.garrison.magar++;
          }
          this.recalcRates();
          this.syncTroopDefense();
          this.kingdomScene?.syncState(this.getTotalCitadelLevels(), this.kingdomPlots);
          sfx.build();
          const sp = kingdomLocalToWorld(slotDef.x, slotDef.z);
          this.addFloatText(sp.x, 2.4, sp.z, `Lv.${plot.level} Ready`, '#5eead4', 'kingdom');
          this.cb.onToast(`Plot #${plot.slotId} upgraded to Lv.${plot.level}!`);
        }
      }
    }

    if (changed) {
      this.scheduleSave();
    }
  }

  cancelTrainingJob(jobId: number): void {
    const idx = this.trainingQueue.findIndex((j) => j.id === jobId);
    if (idx < 0) return;
    const job = this.trainingQueue[idx];
    const info = TROOP_TYPES[job.type];
    const refundCost = job.customCost || info.cost;
    // Refund full cost
    (Object.entries(refundCost) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
      this.res[k] += v;
    });
    // Re-pack remaining timers cleanly so queue keeps flowing smoothly
    const removedDur = job.durationSec * 1000;
    this.trainingQueue.splice(idx, 1);
    for (let i = idx; i < this.trainingQueue.length; i++) {
      this.trainingQueue[i].startedAt -= removedDur;
      this.trainingQueue[i].endsAt -= removedDur;
    }
    sfx.hit();
    this.cb.onToast(`Cancelled ${info.name} training (cost refunded).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  cancelUpgradeJob(jobId: number): void {
    const idx = this.upgradeJobs.findIndex((j) => j.id === jobId);
    if (idx < 0) return;
    const job = this.upgradeJobs[idx];
    const refund = job.kind === 'kingdom_plot' ? 30 * job.fromLevel : 35 * job.fromLevel;
    this.res.gold += refund;
    this.upgradeJobs.splice(idx, 1);
    sfx.hit();
    this.cb.onToast(`Cancelled ${job.label} upgrade (+${refund} Gold refunded).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  speedUpTrainingJob(jobId: number): void {
    const idx = this.trainingQueue.findIndex((j) => j.id === jobId);
    if (idx < 0) return;
    const job = this.trainingQueue[idx];
    const now = Date.now();
    const remMs = Math.max(0, job.endsAt - now);
    const cost = getSpeedUpCrystalCost(remMs);
    if (this.res.crystal < cost) {
      sfx.error();
      this.cb.onToast(`Need ${cost} Crystal to speed up training.`);
      return;
    }
    this.res.crystal -= cost;
    this.trainingQueue.splice(idx, 1);
    const qty = Math.max(1, job.count ?? 1);
    this.garrison[job.type] += qty;
    this.trainsDone += qty;
    const info = TROOP_TYPES[job.type];
    const shiftMs = Math.max(0, job.endsAt - Math.max(now, job.startedAt));
    for (let i = idx; i < this.trainingQueue.length; i++) {
      this.trainingQueue[i].startedAt -= shiftMs;
      this.trainingQueue[i].endsAt -= shiftMs;
    }
    sfx.summon();
    if (this.viewMode === 'kingdom') {
      const cp = this.getLandmarkWorldPos('castle');
      this.spawnBurst(cp.x, 2.2, cp.z, 0x5ce1e6, 14, 'kingdom');
      this.addFloatText(cp.x, 3.2, cp.z, `Instant ${info.name}!`, '#5ce1e6', 'kingdom');
    } else {
      const home = this.getPrimaryCitadelPos();
      this.spawnBurst(home.x, 1.8, home.z, 0x5ce1e6, 14);
      this.addFloatText(home.x, 2.5, home.z, `Instant ${info.name}!`, '#5ce1e6');
    }
    this.cb.onToast(`Speed-up! ${info.name} joined the garrison (-${cost} C).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  speedUpUpgradeJob(jobId: number): void {
    const idx = this.upgradeJobs.findIndex((j) => j.id === jobId);
    if (idx < 0) return;
    const job = this.upgradeJobs[idx];
    const remMs = Math.max(0, job.endsAt - Date.now());
    const cost = getSpeedUpCrystalCost(remMs);
    if (this.res.crystal < cost) {
      sfx.error();
      this.cb.onToast(`Need ${cost} Crystal to speed up ${job.label}.`);
      return;
    }
    this.res.crystal -= cost;
    job.endsAt = Date.now() - 1;
    this.processTimedJobs();
    sfx.summon();
    this.cb.onToast(`Completed ${job.label} instantly (-${cost} C).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  private getQuestSnapshots(): QuestSnapshot[] {
    const builtPlots = this.kingdomPlots.filter((p) => !!p.buildingType).length;
    const researchSum =
      this.research.infantry + this.research.archer + this.research.cavalry + this.research.harvest;
    const citadelLv = this.getTotalCitadelLevels();

    return QUEST_DEFS.map((q) => {
      let progress = 0;
      switch (q.id) {
        case 'ring_bell':      progress = this.bellRings; break;
        case 'build_plots_2':  progress = builtPlots; break;
        case 'dispatch_squad': progress = this.dispatchesDone; break;
        case 'train_3':        progress = this.trainsDone; break;
        case 'slay_3':         progress = this.kills; break;
        case 'research_1':     progress = researchSum; break;
        case 'trade_1':        progress = this.tradesDone; break;
        case 'castle_lv2':     progress = citadelLv; break;
        case 'dashain_durga':  progress = this.kills; break;
        case 'tihar_lights':   progress = builtPlots; break;
        case 'holi_battle':    progress = this.dispatchesDone; break;
        case 'maghe_harvest':  progress = this.gathersDone; break;
        case 'bisket_towers':  progress = citadelLv; break;
      }
      const clamped = Math.min(q.goal, progress);
      const complete = clamped >= q.goal;
      const claimed = this.claimedQuests.has(q.id);
      return {
        id: q.id,
        title: q.title,
        desc: q.desc,
        progress: clamped,
        goal: q.goal,
        complete,
        claimed,
        reward: q.reward,
        category: q.category || 'kingdom',
        festivalTag: q.festivalTag,
      };
    });
  }

  claimQuest(questId: QuestId): void {
    if (this.claimedQuests.has(questId)) return;
    const q = this.getQuestSnapshots().find((s) => s.id === questId);
    if (!q || !q.complete) return;
    this.claimedQuests.add(questId);
    (Object.entries(q.reward) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
      this.res[k] += v;
    });
    sfx.summon();
    if (this.viewMode === 'kingdom') {
      const cp = this.getLandmarkWorldPos('castle');
      this.spawnBurst(cp.x, 2.5, cp.z, 0xf7d06b, 18, 'kingdom');
      this.addFloatText(cp.x, 3.6, cp.z, 'Quest Claimed!', '#ffe49c', 'kingdom');
    } else {
      const home = this.getPrimaryCitadelPos();
      this.spawnBurst(home.x, 2.0, home.z, 0xf7d06b, 18);
      this.addFloatText(home.x, 2.8, home.z, 'Quest Claimed!', '#ffe49c');
    }
    this.cb.onToast(`Claimed "${q.title}" reward!`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  applyGraphicsQuality(): void {
    if (!this.renderer) return;
    const q = this.graphicsQuality;
    const dpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGl || q === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      if (this.sunLight) this.sunLight.castShadow = false;
      if (this.scene?.fog instanceof THREE.Fog) {
        this.scene.fog.near = 42;
        this.scene.fog.far = 98;
      }
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      if (this.sunLight) {
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(1024, 1024);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      if (this.scene?.fog instanceof THREE.Fog) {
        this.scene.fog.near = 50;
        this.scene.fog.far = 124;
      }
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      if (this.sunLight) {
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      if (this.scene?.fog instanceof THREE.Fog) {
        this.scene.fog.near = 58;
        this.scene.fog.far = 148;
      }
    }
    this.models.setSurfaceDetail(!this.isSoftwareGl && q !== 'low');
    this.worldShadows?.setOpacity(this.isSoftwareGl || q === 'low' ? .78 : .43);
    this.worldEffects.setQuality(this.isSoftwareGl ? 'low' : q);
    this.kingdomEffects.setQuality(this.isSoftwareGl ? 'low' : q);
    this.setupWeatherParticles();
  }

  setGraphicsQuality(q: GraphicsQuality): void {
    this.graphicsQuality = q;
    this.applyGraphicsQuality();
    this.cb.onToast(`Graphics quality set to ${q[0].toUpperCase() + q.slice(1)}.`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  setAudioVolume(vol: number): void {
    sfx.init();
    sfx.setVolume(vol);
    this.scheduleSave();
    this.emitSnapshot();
  }

  setAudioMuted(muted: boolean): void {
    sfx.init();
    sfx.setEnabled(!muted);
    this.scheduleSave();
    this.emitSnapshot();
  }

  setMusicVolume(vol: number): void {
    sfx.init();
    sfx.setMusicVolume(vol);
    this.scheduleSave();
    this.emitSnapshot();
  }

  setMusicMuted(muted: boolean): void {
    sfx.init();
    sfx.setMusicEnabled(!muted);
    this.scheduleSave();
    this.emitSnapshot();
  }

  trainTroopFromCastle(type: TroopType, sourceName = 'Royal Castle'): void {
    const info = TROOP_TYPES[type];
    const totalLiving = this.getTotalLivingTroops();
    const cap = this.getGarrisonCapacity();
    if (totalLiving >= cap) {
      sfx.error();
      this.cb.onToast(`Garrison full (${totalLiving}/${cap}). Upgrade your Citadel to expand capacity.`);
      return;
    }
    if (!this.canAfford(info.cost)) {
      sfx.error();
      this.cb.onToast(`Not enough resources for ${info.name}.`);
      return;
    }
    this.payCost(info.cost);
    const now = Date.now();
    const durationSec = TROOP_TRAIN_SECONDS[type];
    const lastEnd =
      this.trainingQueue.length > 0
        ? Math.max(now, this.trainingQueue[this.trainingQueue.length - 1].endsAt)
        : now;
    this.trainingQueue.push({
      id: this.nextId++,
      type,
      startedAt: lastEnd,
      endsAt: lastEnd + durationSec * 1000,
      durationSec,
      sourceName,
    });
    sfx.build();
    if (this.viewMode === 'kingdom') {
      const cp = this.getLandmarkWorldPos('castle');
      this.addFloatText(cp.x, 3.0, cp.z, `Training ${info.name} (${durationSec}s)`, '#93c5fd', 'kingdom');
    } else {
      const home = this.getPrimaryCitadelPos();
      this.addFloatText(home.x, 2.2, home.z, `Training ${info.name} (${durationSec}s)`, '#93c5fd');
    }
    this.cb.onToast(`Queued ${info.name} (${durationSec}s training time).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  upgradeKingdomCastle(): void {
    const citadel = this.buildings.find((b) => !b.isEnemy && b.type === 'citadel');
    if (!citadel) {
      sfx.error();
      this.cb.onToast('Build an Alliance Citadel on the World Map first.');
      return;
    }
    if (
      this.getUpgradeJobFor('kingdom_castle', citadel.id) ||
      this.getUpgradeJobFor('world_building', citadel.id)
    ) {
      sfx.error();
      this.cb.onToast('Royal Castle is already upgrading.');
      return;
    }
    const upCost = 35 * citadel.level;
    if (this.res.gold < upCost) {
      sfx.error();
      this.cb.onToast(`Need ${upCost} Gold to upgrade Royal Castle.`);
      return;
    }
    this.res.gold -= upCost;
    const job = this.enqueueUpgradeJob('kingdom_castle', citadel.id, 'Royal Castle', citadel.level);
    sfx.build();
    const cp = this.getLandmarkWorldPos('castle');
    this.addFloatText(cp.x, 3.5, cp.z, `Upgrading (${job.durationSec}s)`, '#fde68a', 'kingdom');
    this.cb.onToast(`Royal Castle upgrading to Lv.${job.toLevel} (${job.durationSec}s).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  buildOnKingdomPlot(slotId: number, buildingType: KingdomPlotBuildingType): void {
    const slotDef = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === slotId);
    const plot = this.kingdomPlots.find((p) => p.slotId === slotId);
    if (!slotDef || !plot) return;
    if (this.getTotalCitadelLevels() < slotDef.unlockLevel) {
      sfx.error();
      this.cb.onToast(`Requires Castle Lv.${slotDef.unlockLevel} to unlock this slot.`);
      return;
    }
    if (plot.buildingType) return;
    const def = KINGDOM_PLOT_BUILDINGS.find((b) => b.type === buildingType);
    if (!def) return;
    if (!this.canAfford(def.cost)) {
      sfx.error();
      this.cb.onToast(`Not enough resources for ${def.name}.`);
      return;
    }
    this.payCost(def.cost);
    plot.buildingType = buildingType;
    plot.level = 1;
    if (buildingType === 'barracks') {
      const cap = this.getGarrisonCapacity();
      if (this.getTotalLivingTroops() < cap) this.garrison.magar++;
    }
    this.recalcRates();
    this.syncTroopDefense();
    this.kingdomScene?.syncState(this.getTotalCitadelLevels(), this.kingdomPlots);
    sfx.build();
    const sp = kingdomLocalToWorld(slotDef.x, slotDef.z);
    this.spawnBurst(sp.x, 1.0, sp.z, 0xf7d06b, 12, 'kingdom');
    this.addFloatText(sp.x, 2.0, sp.z, def.shortName, '#ffe199', 'kingdom');
    this.scheduleSave();
    this.emitSnapshot();
  }

  upgradeKingdomPlot(slotId: number): void {
    const slotDef = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === slotId);
    const plot = this.kingdomPlots.find((p) => p.slotId === slotId);
    if (!slotDef || !plot || !plot.buildingType) return;
    if (this.getUpgradeJobFor('kingdom_plot', slotId)) {
      sfx.error();
      this.cb.onToast(`Plot #${slotId} is already upgrading.`);
      return;
    }
    const goldCost = 30 * plot.level;
    if (this.res.gold < goldCost) {
      sfx.error();
      this.cb.onToast(`Need ${goldCost} Gold to upgrade.`);
      return;
    }
    this.res.gold -= goldCost;
    const bDef = KINGDOM_PLOT_BUILDINGS.find((b) => b.type === plot.buildingType);
    const job = this.enqueueUpgradeJob(
      'kingdom_plot',
      slotId,
      `${bDef?.shortName || 'Plot'} #${slotId}`,
      plot.level,
    );
    sfx.build();
    const sp = kingdomLocalToWorld(slotDef.x, slotDef.z);
    this.addFloatText(sp.x, 2.2, sp.z, `Upgrading (${job.durationSec}s)`, '#5eead4', 'kingdom');
    this.cb.onToast(`Plot #${slotId} upgrading to Lv.${job.toLevel} (${job.durationSec}s).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  demolishKingdomPlot(slotId: number): void {
    const slotDef = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === slotId);
    const plot = this.kingdomPlots.find((p) => p.slotId === slotId);
    if (!slotDef || !plot || !plot.buildingType) return;
    const def = KINGDOM_PLOT_BUILDINGS.find((b) => b.type === plot.buildingType);
    if (def?.cost) {
      (Object.entries(def.cost) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
        this.res[k] += Math.floor(v * 0.5);
      });
    }
    plot.buildingType = null;
    plot.level = 0;
    this.recalcRates();
    this.syncTroopDefense();
    this.kingdomScene?.syncState(this.getTotalCitadelLevels(), this.kingdomPlots);
    sfx.hit();
    const sp = kingdomLocalToWorld(slotDef.x, slotDef.z);
    this.addFloatText(sp.x, 1.5, sp.z, 'Cleared (+50%)', '#f5b041', 'kingdom');
    this.scheduleSave();
    this.emitSnapshot();
  }

  upgradeResearch(key: ResearchKey): void {
    const def = RESEARCH_DEFS.find((r) => r.id === key);
    if (!def) return;
    const cur = this.research[key] || 0;
    if (cur >= def.maxLevel) return;
    const goldCost = Math.round(def.baseGold * (cur + 1));
    const crystalCost = Math.round(def.baseCrystal * (cur + 1));
    if (this.res.gold < goldCost || this.res.crystal < crystalCost) {
      sfx.error();
      this.cb.onToast(`Need ${goldCost} Gold and ${crystalCost} Crystal.`);
      return;
    }
    this.res.gold -= goldCost;
    this.res.crystal -= crystalCost;
    this.research[key] = cur + 1;
    this.recalcRates();
    sfx.summon();
    const lp = this.getLandmarkWorldPos('research_lab');
    this.addFloatText(lp.x, 2.8, lp.z, `${def.name} Lv.${cur + 1}`, '#5ce1e6', 'kingdom');
    this.cb.onToast(`Researched ${def.name} Lv.${cur + 1} (${def.effectLabel}).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  summonTreasure(mode: 'free' | 'crystal'): void {
    const now = Date.now();
    if (mode === 'free') {
      if (now < this.nextFreeSummonAt) {
        const secs = Math.ceil((this.nextFreeSummonAt - now) / 1000);
        sfx.error();
        this.cb.onToast(`Free summon ready in ${secs}s.`);
        return;
      }
      this.nextFreeSummonAt = now + 90_000;
    } else {
      if (this.res.crystal < 8) {
        sfx.error();
        this.cb.onToast('Need 8 Crystal for a Royal Summon.');
        return;
      }
      this.res.crystal -= 8;
    }
    const lv = this.getTotalCitadelLevels();
    const mult = mode === 'crystal' ? 2.4 : 1;
    const gold = Math.round((38 + lv * 14) * mult);
    const wood = Math.round((30 + lv * 10) * mult);
    const stone = Math.round((26 + lv * 9) * mult);
    const food = Math.round((28 + lv * 10) * mult);
    const crystal = mode === 'free' ? 2 + Math.floor(lv / 2) : 0;
    this.res.gold += gold;
    this.res.wood += wood;
    this.res.stone += stone;
    this.res.food += food;
    if (crystal > 0) this.res.crystal += crystal;
    this.lastSummonText = `+${gold} G · +${wood} W · +${stone} S · +${food} F${crystal > 0 ? ` · +${crystal} C` : ''}`;
    sfx.summon();
    const sp = this.getLandmarkWorldPos('summon_house');
    this.spawnBurst(sp.x, 1.8, sp.z, 0xf7d06b, 18, 'kingdom');
    this.addFloatText(sp.x, 2.8, sp.z, `+${gold} G Treasure`, '#ffe49c', 'kingdom');
    this.cb.onToast(`Summoned: ${this.lastSummonText}`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  healAllWounded(): void {
    const total = this.getWoundedTotal();
    if (total <= 0) {
      this.cb.onToast('All soldiers are healthy inside the Royal Castle.');
      return;
    }
    const foodCost = Math.max(5, total * 2);
    const goldCost = Math.max(5, total * 1);
    if (this.res.food < foodCost || this.res.gold < goldCost) {
      sfx.error();
      this.cb.onToast(`Need ${foodCost} Food and ${goldCost} Gold to heal ${total} troops.`);
      return;
    }
    this.res.food -= foodCost;
    this.res.gold -= goldCost;
    this.garrison.magar += this.wounded.magar;
    this.garrison.limbu += this.wounded.limbu;
    this.garrison.thakuri += this.wounded.thakuri;
    this.wounded = { magar: 0, limbu: 0, thakuri: 0 };
    sfx.heal();
    const hp = this.getLandmarkWorldPos('hospital');
    this.spawnBurst(hp.x, 1.8, hp.z, 0x34d399, 16, 'kingdom');
    this.addFloatText(hp.x, 2.6, hp.z, `+${total} Healed`, '#6ee7b7', 'kingdom');
    this.cb.onToast(`Healed ${total} wounded soldiers back into the Citadel garrison.`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  claimAllianceTribute(): void {
    const now = Date.now();
    if (now < this.nextTributeAt) {
      const secs = Math.ceil((this.nextTributeAt - now) / 1000);
      sfx.error();
      this.cb.onToast(`Next Alliance Tribute in ${secs}s.`);
      return;
    }
    const lv = this.getTotalCitadelLevels();
    const gold = 55 + lv * 22;
    const food = 40 + lv * 14;
    const crystal = 2 + Math.floor(lv / 2);
    this.res.gold += gold;
    this.res.food += food;
    this.res.crystal += crystal;
    this.nextTributeAt = now + 120_000;
    sfx.coin();
    const ap = this.getLandmarkWorldPos('alliance_hall');
    this.spawnBurst(ap.x, 1.8, ap.z, 0x38bdf8, 14, 'kingdom');
    this.addFloatText(ap.x, 2.7, ap.z, `+${gold} G Tribute`, '#7dd3fc', 'kingdom');
    this.cb.onToast(`Alliance Tribute claimed: +${gold} Gold, +${food} Food, +${crystal} Crystal.`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  activateAllianceRally(): void {
    if (this.res.crystal < 5) {
      sfx.error();
      this.cb.onToast('Need 5 Crystal to blow the Rally Horn.');
      return;
    }
    this.res.crystal -= 5;
    this.rallyBuffUntil = Date.now() + 90_000;
    this.recalcRates();
    sfx.bell();
    const ap = this.getLandmarkWorldPos('alliance_hall');
    this.spawnBurst(ap.x, 2.0, ap.z, 0x60a5fa, 18, 'kingdom');
    this.addFloatText(ap.x, 2.9, ap.z, 'Rally +25% Yield', '#93c5fd', 'kingdom');
    this.cb.onToast('Alliance Rally Horn active: +25% resource output for 90s.');
    this.scheduleSave();
    this.emitSnapshot();
  }

  collectVaultSurplus(): void {
    const amt = Math.floor(this.vaultBonus);
    if (amt < 1) {
      this.cb.onToast('Vault surplus is still filling up.');
      return;
    }
    this.res.gold += amt;
    this.res.wood += Math.floor(amt * 0.6);
    this.res.stone += Math.floor(amt * 0.45);
    this.vaultBonus = 0;
    sfx.coin();
    const vp = this.getLandmarkWorldPos('storage_house');
    this.spawnBurst(vp.x, 1.8, vp.z, 0xf7d06b, 14, 'kingdom');
    this.addFloatText(vp.x, 2.7, vp.z, `+${amt} G Vault`, '#fde68a', 'kingdom');
    this.cb.onToast(`Collected ${amt} Gold, ${Math.floor(amt * 0.6)} Wood & ${Math.floor(amt * 0.45)} Stone.`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  tradeResources(offerId: string): void {
    const offer = TRADE_OFFERS.find((o) => o.id === offerId);
    if (!offer) return;
    if (this.res[offer.giveKey] < offer.giveAmt) {
      sfx.error();
      this.cb.onToast(`Need ${offer.giveAmt} ${offer.giveKey} for ${offer.label}.`);
      return;
    }
    this.res[offer.giveKey] -= offer.giveAmt;
    this.res[offer.getKey] += offer.getAmt;
    this.tradesDone++;
    sfx.coin();
    const cp = this.getLandmarkWorldPos('caravan_shop');
    this.spawnBurst(cp.x, 1.6, cp.z, 0xfbbf24, 10, 'kingdom');
    this.addFloatText(cp.x, 2.5, cp.z, `+${offer.getAmt} ${offer.getKey}`, '#ffe49c', 'kingdom');
    this.scheduleSave();
    this.emitSnapshot();
  }

  ringBigBell(): void {
    const now = Date.now();
    this.bellRings++;
    this.kingdomScene?.triggerBellRing();
    sfx.bell();
    if (now < this.bellCooldownUntil) {
      this.cb.onToast('The bronze bell echoes across the stone walls.');
      this.scheduleSave();
      this.emitSnapshot();
      return;
    }
    this.bellCooldownUntil = now + 45_000;
    this.bellBuffUntil = now + 40_000;
    const bp = this.getLandmarkWorldPos('bell_tower');
    this.spawnBurst(bp.x, 4.6, bp.z, 0xf7d06b, 18, 'kingdom');
    this.addFloatText(bp.x, 5.4, bp.z, 'Bell Buff +20% SPD', '#fde68a', 'kingdom');
    this.cb.onToast('Big Bell sounded! +20% troop speed & faster towers for 40s.');
    this.scheduleSave();
    this.emitSnapshot();
  }

  triggerFountainBlessing(): void {
    this.kingdomScene?.triggerFountainSurge();
    sfx.splash();
    const fp = this.getLandmarkWorldPos('fountain');
    this.spawnBurst(fp.x, 1.8, fp.z, 0x38bdf8, 18, 'kingdom');
    this.res.food += 10;
    this.addFloatText(fp.x, 2.6, fp.z, 'Fresh Spring (+10 F)', '#7dd3fc', 'kingdom');
    this.scheduleSave();
    this.emitSnapshot();
  }

  commandReturnSelected(): void {
    const chosen = this.troops.filter((t) => t.selected);
    if (chosen.length === 0) return;
    this.recallTroopsToGate(chosen);
    sfx.march();
    this.cb.onToast('Troops returning inside the Citadel in formation.');
    this.emitSnapshot();
  }

  // ===== World Landmarks (14 C Blue, 6 B Purple, 4 A Red, 1 Congress) & Search =====
  private initWorldLandmarks(saved?: SavePayload['worldLandmarks']): void {
    this.landmarkGroup.clear();
    this.worldLandmarkMeshes.clear();
    this.worldLandmarkDefs = generateWorldLandmarks(this.terrainData);
    this.worldLandmarkLinks = buildLandmarkLinks(this.worldLandmarkDefs);
    this.worldLandmarkStates = createInitialLandmarkStates(this.worldLandmarkDefs);
    let migratedShields = false;
    if (saved) {
      const now = Date.now();
      for (const d of this.worldLandmarkDefs) {
        const s = saved[d.id];
        if (s) {
          let shieldUntil: number;
          if (s.shieldUntil === -1) {
            shieldUntil = -1;
          } else if (typeof s.shieldUntil === 'number' && s.shieldUntil > 0) {
            shieldUntil = s.shieldUntil;
          } else {
            // Migrate legacy saves so neutral shrines & Congress also start with 14d / 28d barriers.
            shieldUntil = now + getLandmarkShieldDurationMs(d.tier);
            migratedShields = true;
          }
          const hp = Math.max(0, Math.min(d.guardianHp, s.hp ?? d.guardianHp));
          const garrison =
            s.garrison &&
            typeof s.garrison.total === 'number' &&
            typeof s.garrison.magar === 'number' &&
            s.garrison.tier === d.troopTier
              ? { ...s.garrison }
              : computeGarrisonByHp(d.tier, hp, d.guardianHp);
          if (!s.garrison || s.garrison.tier !== d.troopTier) {
            migratedShields = true;
          }
          this.worldLandmarkStates[d.id] = {
            id: d.id,
            owner: s.owner,
            ownerTag: s.ownerTag || '',
            hp,
            maxHp: d.guardianHp,
            lastTributeAt: s.lastTributeAt || 0,
            shieldUntil,
            garrison,
          };
        }
      }
    }
    if (migratedShields) {
      this.scheduleSave();
    }
    for (const d of this.worldLandmarkDefs) {
      const mesh = this.models.createWorldLandmarkMesh(d.tier);
      mesh.position.set(d.tx + 0.5, 0, d.ty + 0.5);
      mesh.userData.landmarkId = d.id;
      this.landmarkGroup.add(mesh);
      this.worldLandmarkMeshes.set(d.id, mesh);
      this.syncLandmarkVisual(d.id);
    }
  }

  private syncLandmarkVisual(id: string): void {
    const mesh = this.worldLandmarkMeshes.get(id);
    const st = this.worldLandmarkStates[id];
    if (!mesh || !st) return;
    const ownerRingMat = mesh.userData.ownerRingMat as THREE.MeshBasicMaterial | undefined;
    if (ownerRingMat) {
      if (st.owner === 'player') {
        ownerRingMat.color.setHex(0x22c55e);
        ownerRingMat.opacity = 0.85;
      } else if (st.owner === 'enemy') {
        ownerRingMat.color.setHex(0xef4444);
        ownerRingMat.opacity = 0.58;
      } else {
        ownerRingMat.opacity = 0.0;
      }
    }
    const guardEntries = mesh.userData.guardEntries as
      | Array<{ obj: THREE.Object3D; threshold: number; baseY: number; phase: number }>
      | undefined;
    if (guardEntries) {
      const ratio = st.maxHp > 0 ? Math.max(0, Math.min(1, st.hp / st.maxHp)) : 0;
      for (const ge of guardEntries) {
        ge.obj.visible = ratio > ge.threshold;
      }
    }
    const guardAccentMat = mesh.userData.guardAccentMat as THREE.MeshStandardMaterial | undefined;
    if (guardAccentMat) {
      const baseColor = (mesh.userData.guardBaseColor as number) ?? 0x38bdf8;
      const baseBeam = (mesh.userData.guardBaseBeam as number) ?? 0x0ea5e9;
      if (st.owner === 'player') {
        guardAccentMat.color.setHex(0x22c55e);
        guardAccentMat.emissive.setHex(0x16a34a);
      } else {
        guardAccentMat.color.setHex(baseColor);
        guardAccentMat.emissive.setHex(baseBeam);
      }
    }
  }

  getWorldLandmarkDefs(): WorldLandmarkDef[] {
    return this.worldLandmarkDefs;
  }

  focusWorldLandmark(id: string): void {
    const d = this.worldLandmarkDefs.find((l) => l.id === id);
    if (!d) return;
    if (this.viewMode === 'kingdom') {
      this.setViewMode('world');
    }
    this.teleportTo(d.tx + 0.5, d.ty + 0.5);
    this.selected = { kind: 'world_landmark', landmarkId: d.id };
    this.showOrderMarker(d.tx + 0.5, d.ty + 0.5, d.colorNum);
    sfx.march();
    this.emitSnapshot();
  }

  getWorldLandmarkLinks(): LandmarkLink[] {
    return this.worldLandmarkLinks;
  }

  getLandmarkCaptureStatus(landmarkId: string): LandmarkCaptureStatus {
    return getLandmarkCaptureStatus(
      landmarkId,
      this.worldLandmarkDefs,
      this.worldLandmarkStates,
      this.worldLandmarkLinks,
      PLAYER_ALLIANCE_TAG,
    );
  }

  private describeCaptureBlock(def: WorldLandmarkDef, status: LandmarkCaptureStatus): string {
    if (status.reason === 'shielded') {
      const rem = formatShieldDuration(status.shieldRemainingMs || 0);
      return `${def.name} is protected by a barrier shield (${rem} left).`;
    }
    if (status.reason === 'limit_reached') {
      return `Alliance limit reached (${status.heldCount}/${status.maxCount} incl. Congress). Release a shrine first.`;
    }
    if (status.reason === 'missing_link') {
      const req = status.requiredNames.length > 0 ? status.requiredNames.join(' or ') : 'a connected lower-tier shrine';
      return `${def.name} is locked! Capture connected ${req} first.`;
    }
    return `You already control ${def.name}.`;
  }

  activateCastleShield(days: number, crystalCost: number): boolean {
    const d = Math.max(1, Math.min(CONGRESS_SHIELD_DAYS, Math.floor(days)));
    const cost = Math.max(0, Math.floor(crystalCost));
    if (this.res.crystal < cost) {
      sfx.error();
      this.cb.onToast(`Need ${cost} Crystals for a ${d}-day Castle Shield.`);
      return false;
    }
    this.res.crystal -= cost;
    const base = Math.max(Date.now(), this.castleShieldUntil);
    this.castleShieldUntil = base + d * DAY_MS;
    sfx.build();
    const label = formatShieldDuration(this.castleShieldUntil - Date.now());
    this.cb.onToast(`Royal Castle Barrier Shield active (${label} left).`);
    this.scheduleSave();
    this.emitSnapshot();
    return true;
  }

  releaseLandmark(landmarkId: string): boolean {
    const def = this.worldLandmarkDefs.find((l) => l.id === landmarkId);
    const st = this.worldLandmarkStates[landmarkId];
    if (!def || !st || st.owner !== 'player') {
      sfx.error();
      this.cb.onToast('You do not currently hold this shrine.');
      return false;
    }
    st.owner = 'neutral';
    st.ownerTag = '';
    st.hp = def.guardianHp;
    st.maxHp = def.guardianHp;
    st.lastTributeAt = 0;
    st.shieldUntil = -1;
    st.garrison = createFullLandmarkGarrison(def.tier);
    this.syncLandmarkVisual(def.id);
    this.recalcRates();
    const heldAfter = computeLandmarkBuffs(this.worldLandmarkDefs, this.worldLandmarkStates).totalHeld;
    sfx.hit();
    this.addFloatText(def.tx + 0.5, 2.8, def.ty + 0.5, 'RELEASED', '#cbd5e1');
    this.cb.onToast(`Released ${def.name}. Alliance shrines: ${heldAfter}/${MAX_ALLIANCE_SHRINES}.`);
    this.cb.onWorldEvent?.(
      `[${PLAYER_ALLIANCE_TAG}] released ${def.name} (${def.tx}, ${def.ty}). Territory: ${heldAfter}/${MAX_ALLIANCE_SHRINES}.`,
      { x: def.tx, y: def.ty, label: def.name },
      'alliance',
    );
    this.scheduleSave();
    this.emitSnapshot();
    return true;
  }

  dispatchAttackLandmark(landmarkId: string, counts: TroopCounts): number {
    const def = this.worldLandmarkDefs.find((l) => l.id === landmarkId);
    const st = this.worldLandmarkStates[landmarkId];
    if (!def || !st) return 0;
    const status = this.getLandmarkCaptureStatus(landmarkId);
    if (!status.canCapture) {
      sfx.error();
      this.cb.onToast(this.describeCaptureBlock(def, status));
      return 0;
    }
    const list = this.reserveFromGarrison(counts);
    if (list.length === 0) {
      sfx.error();
      this.cb.onToast('No troops ready inside the castle garrison.');
      return 0;
    }
    this.spawnFormationFromGate(
      list,
      { kind: 'capture', landmarkId: def.id },
      def.tx + 0.5,
      def.ty + 0.5,
      def.colorNum,
    );
    this.dispatchesDone++;
    this.showOrderMarker(def.tx + 0.5, def.ty + 0.5, def.colorNum);
    sfx.march();
    this.cb.onToast(`${list.length} troops marching to capture ${def.name}!`);
    this.cb.onWorldEvent?.(
      `[${PLAYER_ALLIANCE_TAG}] Rallying ${list.length} troops toward ${def.name} (${def.tx}, ${def.ty})!`,
      { x: def.tx, y: def.ty, label: def.name },
      'alliance',
    );
    this.scheduleSave();
    this.emitSnapshot();
    return list.length;
  }

  claimLandmarkTribute(landmarkId: string): void {
    const def = this.worldLandmarkDefs.find((l) => l.id === landmarkId);
    const st = this.worldLandmarkStates[landmarkId];
    if (!def || !st || st.owner !== 'player') return;
    const now = Date.now();
    const cooldownMs = 30_000;
    if (now < st.lastTributeAt + cooldownMs) {
      const rem = Math.ceil((st.lastTributeAt + cooldownMs - now) / 1000);
      this.cb.onToast(`Tribute ready in ${rem}s.`);
      return;
    }
    st.lastTributeAt = now;
    this.res.gold += def.tributeGold;
    this.res.crystal += def.tributeCrystal;
    sfx.build();
    this.spawnBurst(def.tx + 0.5, 2.2, def.ty + 0.5, def.colorNum, 16);
    this.addFloatText(def.tx + 0.5, 2.6, def.ty + 0.5, `+${def.tributeGold}G +${def.tributeCrystal}C`, '#fde68a');
    this.cb.onToast(`Collected ${def.name} Tribute: +${def.tributeGold} Gold, +${def.tributeCrystal} Crystal.`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  private damageLandmark(landmarkId: string, rawAtk: number): void {
    const def = this.worldLandmarkDefs.find((l) => l.id === landmarkId);
    const st = this.worldLandmarkStates[landmarkId];
    if (!def || !st || st.owner === 'player') return;
    const dmg=calculateDamage(rawAtk,def.guardianDef,1.0,4);
    const applied=Math.min(st.hp,dmg);st.hp=Math.max(0,st.hp-dmg);
    st.garrison = computeGarrisonByHp(def.tier, st.hp, st.maxHp);
    this.syncLandmarkVisual(def.id);
    const key='landmark:'+landmarkId;
    const old=this.floatTexts.find(f=>f.damageId===key&&f.age<.34);
    if(old){old.damageTotal=(old.damageTotal??0)+applied;old.el.textContent=`-${old.damageTotal}`;}
    else {
      const f=this.addFloatText(def.tx+.5,def.tier==='congress'?4:2.6,def.ty+.5,`-${applied}`,def.colorHex);
      f.damageId=key;f.damageTotal=applied;
      this.spawnBurst(def.tx+.5,1.4,def.ty+.5,def.colorNum,5);sfx.landmarkHit({x:def.tx+.5,z:def.ty+.5});
    }
    let health=this.landmarkHitLabels.get(landmarkId);
    if(!health){
      const el=document.createElement('div');el.className='world-hp landmark-battle-hp';
      el.innerHTML='<div></div>';this.fxLayer.appendChild(el);health={el,remaining:2};this.landmarkHitLabels.set(landmarkId,health);
    }
    health.remaining=2;
    if (st.hp <= 0) {
      const capStatus = this.getLandmarkCaptureStatus(def.id);
      if (!capStatus.canCapture) {
        st.hp = def.guardianHp;
        st.garrison = createFullLandmarkGarrison(def.tier);
        this.syncLandmarkVisual(def.id);
        sfx.error();
        this.cb.onToast(this.describeCaptureBlock(def, capStatus));
        this.scheduleSave();
        this.emitSnapshot();
        return;
      }
      st.owner = 'player';
      st.ownerTag = PLAYER_ALLIANCE_TAG;
      st.hp = def.guardianHp;
      st.garrison = createFullLandmarkGarrison(def.tier);
      st.lastTributeAt = Date.now();
      const shieldDays = def.tier === 'congress' ? CONGRESS_SHIELD_DAYS : SHRINE_SHIELD_DAYS;
      st.shieldUntil = Date.now() + getLandmarkShieldDurationMs(def.tier);
      this.res.gold += def.captureRewardGold;
      this.res.crystal += def.captureRewardCrystal;
      this.kills += def.tier === 'congress' ? 5 : 1;
      sfx.kill({ x: def.tx + 0.5, z: def.ty + 0.5 });
      this.spawnBurst(def.tx + 0.5, 2.6, def.ty + 0.5, 0xfacc15, 28);
      this.addFloatText(def.tx + 0.5, 3.4, def.ty + 0.5, `CAPTURED! ${shieldDays}d SHIELD`, '#fde047');
      this.syncLandmarkVisual(def.id);
      this.recalcRates();
      this.cb.onToast(
        `Captured ${def.name}! Protected by a ${shieldDays}-day barrier shield (+${def.rateBonusPct}% Production).`,
      );
      this.cb.onWorldEvent?.(
        `[${PLAYER_ALLIANCE_TAG}] captured ${def.name} (${def.tx}, ${def.ty}) with a ${shieldDays}-day protective barrier!`,
        { x: def.tx, y: def.ty, label: def.name },
        'world',
      );
      this.scheduleSave();
      this.emitSnapshot();
    }
  }

  getSearchResults(category: SearchCategory, minLevel = 1): SearchResultItem[] {
    const ox = Math.floor(this.camTarget.x);
    const oy = Math.floor(this.camTarget.z);
    if (category === 'shrine_c' || category === 'shrine_b' || category === 'shrine_a' || category === 'congress') {
      return filterLandmarkSearch(this.worldLandmarkDefs, this.worldLandmarkStates, category, ox, oy);
    }

    const items: SearchResultItem[] = [];
    if (category === 'monster') {
      for (const m of this.monsters) {
        if (m.level < minLevel) continue;
        const dist = Math.round(Math.hypot(m.x - ox, m.z - oy));
        const comp = getCompassInfo(m.x - ox, m.z - oy, WORLD_TILE_KM);
        items.push({
          id: `mon_${m.id}`,
          category,
          name: m.name,
          subtitle: `Lv.${m.level} · HP ${Math.ceil(m.hp)}/${m.maxHp} · ${comp.label}`,
          tx: Math.floor(m.x),
          ty: Math.floor(m.z),
          level: m.level,
          distanceTiles: dist,
          distanceKm: comp.km,
          cardinal: comp.cardinal,
          compassLabel: comp.label,
          colorHex: '#f87171',
          monsterId: m.id,
        });
      }
      return sortSearchResults(items).slice(0, 24);
    }

    // Resource search: farm / lumber / stone / gold / crystal across all loaded chunks
    const matchKind = (r: ResourceNode): boolean => {
      if (category === 'farm') return r.kind === 'wheat' || r.kind === 'berry' || r.resType === 'food';
      if (category === 'lumber') return r.resType === 'wood';
      if (category === 'stone') return r.resType === 'stone';
      if (category === 'gold') return r.resType === 'gold';
      if (category === 'crystal') return r.resType === 'crystal';
      return false;
    };
    const resHex: Record<string, string> = {
      farm: '#f4a261',
      lumber: '#8fd16f',
      stone: '#cbd5e1',
      gold: '#facc15',
      crystal: '#38bdf8',
    };
    for (const ch of this.loadedChunks.values()) {
      for (const r of ch.resources) {
        if (r.remaining <= 0 || !matchKind(r)) continue;
        const dist = Math.round(Math.hypot(r.tx - ox, r.ty - oy));
        const comp = getCompassInfo(r.tx - ox, r.ty - oy, WORLD_TILE_KM);
        items.push({
          id: `res_${r.tx}_${r.ty}`,
          category,
          name: RESOURCE_NODE_NAMES[r.kind] || r.kind,
          subtitle: `${Math.ceil(r.remaining)}/${r.amt} yield · ${comp.label}`,
          tx: r.tx,
          ty: r.ty,
          amount: Math.ceil(r.remaining),
          maxAmount: r.amt,
          distanceTiles: dist,
          distanceKm: comp.km,
          cardinal: comp.cardinal,
          compassLabel: comp.label,
          colorHex: resHex[category] || '#fde68a',
        });
      }
    }
    const sorted = sortSearchResults(items).slice(0, 20);
    // Guarantee at least 1 discoverable node even in sparse biomes (e.g., searching Gold/Crystal in grassland)
    if (sorted.length === 0) {
      const targetTile =
        category === 'gold'
          ? TileType.DESERT
          : category === 'crystal'
            ? TileType.ROCK
            : category === 'stone'
              ? TileType.ROCK
              : category === 'lumber'
                ? TileType.FOREST
                : TileType.GRASS;
      let foundX = HOME_X + 18;
      let foundY = HOME_Y + 12;
      for (let r = 8; r < 180; r += 6) {
        let hit = false;
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const nx = Math.max(12, Math.min(WORLD_SIZE - 12, Math.round(ox + Math.cos(ang) * r)));
          const ny = Math.max(12, Math.min(WORLD_SIZE - 12, Math.round(oy + Math.sin(ang) * r)));
          if (this.getTile(nx, ny) === targetTile) {
            foundX = nx;
            foundY = ny;
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      const dist = Math.round(Math.hypot(foundX - ox, foundY - oy));
      const comp = getCompassInfo(foundX - ox, foundY - oy, WORLD_TILE_KM);
      sorted.push({
        id: `hint_${category}_${foundX}_${foundY}`,
        category,
        name:
          category === 'farm'
            ? 'Wheat Farm'
            : category === 'lumber'
              ? 'Timber Grove'
              : category === 'stone'
                ? 'Stone Quarry'
                : category === 'gold'
                  ? 'Gold Mine'
                  : 'Crystal Deposit',
        subtitle: `Scouted sector · ${comp.label}`,
        tx: foundX,
        ty: foundY,
        distanceTiles: dist,
        distanceKm: comp.km,
        cardinal: comp.cardinal,
        compassLabel: comp.label,
        colorHex: resHex[category] || '#fde68a',
      });
    }
    return sorted;
  }

  focusSearchResult(item: SearchResultItem): void {
    if (this.viewMode === 'kingdom') {
      this.setViewMode('world');
    }
    if (item.landmarkId) {
      this.focusWorldLandmark(item.landmarkId);
      return;
    }
    this.teleportTo(item.tx + 0.5, item.ty + 0.5);
    if (item.monsterId !== undefined) {
      const m = this.monsters.find((mm) => mm.id === item.monsterId);
      if (m) {
        this.selected = { kind: 'monster', ref: m };
        this.showOrderMarker(m.x, m.z, 0xf87171);
        sfx.march();
        this.emitSnapshot();
        return;
      }
    }
    let node = this.getResourceAt(item.tx, item.ty);
    // If jumping to a scouted sector hint with no spawned node on that exact tile, grab nearest matching loaded node
    if (!node && item.id.startsWith('hint_')) {
      const ch = this.loadedChunks.get(`${Math.floor(item.tx / CHUNK_SIZE)},${Math.floor(item.ty / CHUNK_SIZE)}`);
      if (ch && ch.resources.length > 0) {
        const resKey: ResourceKey =
          item.category === 'farm'
            ? 'food'
            : item.category === 'lumber'
              ? 'wood'
              : item.category === 'stone'
                ? 'stone'
                : item.category === 'gold'
                  ? 'gold'
                  : 'crystal';
        node = ch.resources.find((rr) => rr.resType === resKey) || ch.resources[0];
      }
      if (!node) {
        const kind =
          item.category === 'farm'
            ? 'wheat'
            : item.category === 'lumber'
              ? 'oak'
              : item.category === 'stone'
                ? 'stone'
                : item.category === 'gold'
                  ? 'gold'
                  : 'crystal';
        const resType: ResourceKey =
          item.category === 'farm'
            ? 'food'
            : item.category === 'lumber'
              ? 'wood'
              : item.category === 'stone'
                ? 'stone'
                : item.category === 'gold'
                  ? 'gold'
                  : 'crystal';
        const mesh = this.models.createResourceMesh(kind);
        mesh.position.set(item.tx + 0.5, 0, item.ty + 0.5);
        this.resourceGroup.add(mesh);
        const fallbackLevel = getResourceNodeLevel(
          Math.hypot(item.tx - HOME_X, item.ty - HOME_Y),
          resType === 'crystal' || resType === 'gold',
          hash2(item.tx, item.ty, this.seed + 7719),
        );
        const fallbackAmt = getResourceReserveCap(fallbackLevel, resType);
        node = {
          tx: item.tx,
          ty: item.ty,
          kind,
          resType,
          level: fallbackLevel,
          amt: fallbackAmt,
          remaining: fallbackAmt,
          hp: 40,
          maxHp: 40,
          mesh,
          shake: 0,
        };
        if (ch) ch.resources.push(node);
      }
    }
    if (node) {
      this.teleportTo(node.tx + 0.5, node.ty + 0.5);
      this.selected = { kind: 'resource', ref: node };
      this.showOrderMarker(node.tx + 0.5, node.ty + 0.5, 0x34d399);
    } else {
      this.showOrderMarker(item.tx + 0.5, item.ty + 0.5, 0x5eead4);
    }
    sfx.march();
    this.emitSnapshot();
  }

  focusOwnCitadel(): void {
    if (this.viewMode !== 'world') {
      this.setViewMode('world');
    }
    for (const tr of this.troops) this.setTroopSelected(tr, false);
    this.selectedArea = null;
    const citadel = this.buildings.find((b) => !b.isEnemy && b.type === 'citadel');
    this.selected = citadel ? { kind: 'building', ref: citadel } : null;
    const pos = this.getPrimaryCitadelPos();
    this.showOrderMarker(pos.x, pos.z, 0xf7d272);
    this.teleportTo(pos.x, pos.z);
  }

  teleportTo(tx: number, ty: number): void {
    const clampedX = Math.max(2, Math.min(WORLD_SIZE - 2, tx));
    const clampedZ = Math.max(2, Math.min(WORLD_SIZE - 2, ty));
    this.camDesiredTarget.set(clampedX, 0, clampedZ);
    this.camTarget.set(clampedX, 0, clampedZ);
    this.redrawLocalGround(clampedX, clampedZ);
    this.updateActiveChunks();
    this.scheduleSave();
    this.emitSnapshot();
  }

  toggleGrid(): void {
    this.showGrid = false;
    this.redrawLocalGround(this.camTarget.x, this.camTarget.z);
    this.scheduleSave();
    this.emitSnapshot();
  }

  toggleKingdomLabels(): void {
    this.showKingdomLabels = !this.showKingdomLabels;
    if (!this.showKingdomLabels) {
      this.kingdomLabelEls.forEach((el) => { el.style.display = 'none'; });
    } else {
      this.updateKingdomLabels();
    }
    this.emitSnapshot();
  }

  private initKingdomLabels(): void {
    for (const def of KINGDOM_LANDMARKS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = [
        'position:fixed',
        'left:0',
        'top:0',
        'display:none',
        'transform:translate(-50%,-100%)',
        'pointer-events:auto',
        'cursor:pointer',
        'padding:4px 12px',
        'border-radius:5px',
        'font-size:11px',
        'font-weight:700',
        'letter-spacing:0.03em',
        'line-height:1.25',
        'white-space:nowrap',
        'color:#ffe9b0',
        'background:linear-gradient(180deg,rgba(49,41,29,0.98),rgba(16,23,26,0.96))',
        'border:1.5px solid #e2b857',
        'box-shadow:0 3px 8px rgba(0,0,0,0.72), inset 0 0 0 1px rgba(255,233,176,0.28)',
        'font-family:Cinzel,Georgia,serif',
        'z-index:12',
        'transition:border-color 120ms, color 120ms, background 120ms',
      ].join(';');

      const labelSpan = document.createElement('span');
      labelSpan.textContent = def.shortName;
      btn.appendChild(labelSpan);

      // Ornate gilded diamond corner nodes matching the reference Kingdom plaques
      const makeDiamond = (side: 'left' | 'right') => {
        const d = document.createElement('span');
        d.style.cssText = [
          'position:absolute',
          'top:50%',
          `${side}:-4px`,
          'width:7px',
          'height:7px',
          'transform:translateY(-50%) rotate(45deg)',
          'background:#f0c252',
          'border:1px solid #3c2910',
          'box-shadow:0 0 2px rgba(0,0,0,0.8)',
          'pointer-events:none',
        ].join(';');
        d.dataset.diamond = '1';
        return d;
      };
      btn.appendChild(makeDiamond('left'));
      btn.appendChild(makeDiamond('right'));

      const setDiamondColor = (col: string) => {
        btn.querySelectorAll<HTMLSpanElement>('[data-diamond="1"]').forEach((d) => {
          d.style.background = col;
        });
      };

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.init();
        this.focusKingdomLandmark(def.id);
      });
      btn.addEventListener('mouseenter', () => {
        btn.style.borderColor = '#fff0b8';
        btn.style.color = '#fff7d6';
        btn.style.background = 'rgba(34,27,16,0.97)';
        setDiamondColor('#fff0b8');
      });
      btn.addEventListener('mouseleave', () => {
        const active = this.selected?.kind === 'kingdom_landmark' && this.selected.landmarkId === def.id;
        btn.style.borderColor = active ? '#5eead4' : '#e2b857';
        btn.style.color = active ? '#ccfbf1' : '#ffe9b0';
        btn.style.background = active ? 'rgba(18,56,66,0.95)' : 'rgba(12,17,26,0.94)';
        setDiamondColor(active ? '#5eead4' : '#f0c252');
      });
      this.fxLayer.appendChild(btn);
      this.kingdomLabelEls.set(def.id, btn);
    }
  }

  private updateKingdomLabels(): void {
    const visible = this.viewMode === 'kingdom' && this.showKingdomLabels;
    if (!visible) {
      this.kingdomLabelEls.forEach((el) => {
        if (el.style.display !== 'none') el.style.display = 'none';
      });
      return;
    }
    const labelHeights: Record<KingdomLandmarkId, number> = {
      castle: 9.5,
      research_lab: 5.2,
      summon_house: 6.4,
      hospital: 4.4,
      alliance_hall: 5.8,
      fountain: 3.4,
      storage_house: 4.2,
      caravan_shop: 3.6,
      bell_tower: 8.6,
      main_gate: 9.2,
    };
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const def of KINGDOM_LANDMARKS) {
      const el = this.kingdomLabelEls.get(def.id);
      if (!el) continue;
      const wp = kingdomLocalToWorld(def.x, def.z);
      _projVec.set(wp.x, labelHeights[def.id], wp.z).project(this.camera);
      if (_projVec.z < -1 || _projVec.z > 1) {
        el.style.display = 'none';
        continue;
      }
      const sx = (_projVec.x * 0.5 + 0.5) * w;
      const sy = (-_projVec.y * 0.5 + 0.5) * h;
      if (sx < -80 || sx > w + 80 || sy < 56 || sy > h - 48) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
      el.style.left = `${sx.toFixed(1)}px`;
      el.style.top = `${sy.toFixed(1)}px`;
      const active = this.selected?.kind === 'kingdom_landmark' && this.selected.landmarkId === def.id;
      el.style.borderColor = active ? '#5eead4' : '#e2b857';
      el.style.color = active ? '#ccfbf1' : '#ffe9b0';
      el.style.background = active ? 'linear-gradient(180deg,#28606a,#142d33)' : 'linear-gradient(180deg,rgba(49,41,29,0.98),rgba(16,23,26,0.96))';
      const dCol = active ? '#5eead4' : '#f0c252';
      el.querySelectorAll<HTMLSpanElement>('[data-diamond="1"]').forEach((d) => {
        d.style.background = dCol;
      });
    }
  }

  cycleTimeMode(): void {
    this.timeModeIdx = (this.timeModeIdx + 1) % TIME_MODES.length;
    this.applyTimeMode();
    this.scheduleSave();
    this.emitSnapshot();
  }

  cycleWeather(): void {
    const modes: WeatherMode[] = ['clear', 'rain', 'snow'];
    this.weather = modes[(modes.indexOf(this.weather) + 1) % modes.length];
    this.setupWeatherParticles();
    sfx.setWeatherAmbience(this.weather);
    this.scheduleSave();
    this.emitSnapshot();
  }

  private applyTimeMode(): void {
    const m = TIME_MODES[this.timeModeIdx];
    (this.scene.background as THREE.Color).setHex(m.sky);
    (this.scene.fog as THREE.Fog).color.setHex(m.fog);
    this.sunLight.color.setHex(m.sunCol);
    // Keep highlights in range and preserve the painted material colors instead of bleaching them.
    this.sunLight.intensity = m.sunInt * 0.82;
    this.scene.environmentIntensity = m.id === 'day' ? 0.52 : m.id === 'dusk' ? 0.38 : 0.24;
    this.renderer.toneMappingExposure = m.id === 'day' ? 0.86 : 0.94;
    this.rimLight.intensity = m.id === 'night' ? 0.12 : 0.24;
    this.hemiLight.color.setHex(m.hemiSky);
    this.hemiLight.groundColor.setHex(m.hemiGround);
    this.hemiLight.intensity = m.hemiInt * 0.75;
    for (const entry of this.models.glowing) {
      entry.mat.emissiveIntensity = entry.base * m.emissiveBoost;
    }
  }

  spawnMonsterWave(): void {
    const pool: MonsterType[] = ['slime', 'goblin', 'skeleton', 'orc', 'golem', 'yeti'];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 10 + Math.random() * 5;
      const sx = Math.max(2, Math.min(WORLD_SIZE - 2, this.camTarget.x + Math.cos(ang) * dist));
      const sz = Math.max(2, Math.min(WORLD_SIZE - 2, this.camTarget.z + Math.sin(ang) * dist));
      this.spawnMonster(i === 5 ? 'dragon' : pool[Math.floor(Math.random() * pool.length)], sx, sz, null);
    }
    this.cb.onToast('Monster wave spawned nearby (including a Fire Dragon).');
    sfx.kill();
  }

  upgradeSelected(): void {
    if (this.selected?.kind !== 'building') return;
    const b = this.selected.ref;
    if (
      this.getUpgradeJobFor('world_building', b.id) ||
      (b.type === 'citadel' && this.getUpgradeJobFor('kingdom_castle', b.id))
    ) {
      sfx.error();
      this.cb.onToast(`${b.name} is already upgrading.`);
      return;
    }
    const upCost = 35 * b.level;
    if (this.res.gold < upCost) {
      sfx.error();
      this.cb.onToast(`Need ${upCost} Gold to upgrade.`);
      return;
    }
    this.res.gold -= upCost;
    const job = this.enqueueUpgradeJob('world_building', b.id, b.name, b.level);
    sfx.build();
    this.addFloatText(b.x, 2.0, b.z, `Upgrading (${job.durationSec}s)`, '#ffe199');
    this.cb.onToast(`${b.name} upgrading to Lv.${job.toLevel} (${job.durationSec}s).`);
    this.scheduleSave();
    this.emitSnapshot();
  }

  trainTroop(type: TroopType): void {
    if (this.selected?.kind !== 'building') return;
    const b = this.selected.ref;
    this.trainTroopFromCastle(type, b.name);
  }

  repairSelected(): void {
    if (this.selected?.kind !== 'building') return;
    const b = this.selected.ref;
    if (this.res.stone < 10) {
      sfx.error();
      this.cb.onToast('Need 10 Stone to repair.');
      return;
    }
    this.res.stone -= 10;
    b.hp = b.maxHp;
    sfx.build();
    this.scheduleSave();
    this.emitSnapshot();
  }

  strikeSelected(): void {
    if (!this.selected) return;
    if (this.selected.kind === 'monster') {
      this.damageMonster(this.selected.ref, 42, 1);
    } else if (this.selected.kind === 'building' && this.selected.ref.isEnemy) {
      const b = this.selected.ref;
      b.hp -= 55;
      sfx.hit();
      this.spawnBurst(b.x, 1.5, b.z, 0xff6b6b, 10);
      this.addFloatText(b.x, 2.5, b.z, '-55', '#ff8b8b');
      if (b.hp <= 0) {
        this.res.gold += 160;
        this.res.crystal += 24;
        this.cb.onToast('Rival Citadel conquered: +160 Gold, +24 Crystal.');
        this.removeBuilding(b, false);
      } else {
        this.emitSnapshot();
      }
    }
  }

  demolishSelected(): void {
    if (this.selected?.kind === 'building' && !this.selected.ref.isEnemy) {
      if (isProtectedBuildingType(this.selected.ref.type)) {
        sfx.error();
        this.cb.onToast(getProtectionMessage(this.selected.ref.name));
        return;
      }
      this.removeBuilding(this.selected.ref, true);
      sfx.hit();
    } else if (this.selected?.kind === 'world_landmark') {
      const selLandmarkId = this.selected.landmarkId;
      const def = this.worldLandmarkDefs.find((d) => d.id === selLandmarkId);
      sfx.error();
      this.cb.onToast(getProtectionMessage(def?.name || 'This shrine'));
    }
  }

  grantRewardBundle(bundle: RewardBundle, reason = 'Reward claimed'): void {
    this.res = applyBundleToResources(this.res, bundle);
    const cit = this.buildings.find((b) => !b.isEnemy && b.type === 'citadel');
    const fx = cit ? cit.x : HOME_X + 0.5;
    const fz = cit ? cit.z : HOME_Y + 0.5;
    if (this.viewMode === 'kingdom') {
      const castle = this.getLandmarkWorldPos('castle');
      this.spawnBurst(castle.x, 2.2, castle.z, 0xf7d272, 18, 'kingdom');
      this.addFloatText(castle.x, 3.6, castle.z, `${reason}: ${formatBundle(bundle)}`, '#f7d272', 'kingdom');
    } else {
      this.spawnBurst(fx, 1.8, fz, 0xf7d272, 18);
      this.addFloatText(fx, 3.6, fz, `${reason}: ${formatBundle(bundle)}`, '#f7d272');
    }
    sfx.coin();
    this.scheduleSave();
    this.emitSnapshot();
  }

  /** Apply a Nepalese Castle Skin & Enchant aura live to both World Map Citadel and Kingdom Castle. */
  applyCastleSkin(skinId: string, enchantLevel: number): void {
    const def = getCastleSkinDef(skinId);
    const lv = Math.max(0, Math.min(10, Math.floor(enchantLevel)));
    this.castleSkinId = def.id;
    this.castleEnchantLv = lv;
    this.kingdomScene?.applyCastleSkin(def, lv);
    for (const b of this.buildings) {
      if (!b.isEnemy && b.type === 'citadel') {
        applyCastleSkinToGroup(b.mesh, def, lv, 2.35, 4.9);
      }
    }
    const lmBuffs = computeLandmarkBuffs(this.worldLandmarkDefs, this.worldLandmarkStates);
    const skinBuffs = getSkinEffectiveBuffs(this.castleSkinId, this.castleEnchantLv);
    const atkMult = 1 + (lmBuffs.atkBonusPct + skinBuffs.atkPct) / 100;
    const towerStats = this.getKingdomTowerStats();
    const defMult = 1 + (skinBuffs.defPct + towerStats.defPct) / 100;
    const marchMult = 1 + skinBuffs.marchPct / 100;
    const gatherMult = (1 + this.research.harvest * 0.15) * (1 + skinBuffs.gatherPct / 100);
    for (const t of this.troops) {
      const info = TROOP_TYPES[t.type];
      const researchAtk =
        t.type === 'magar'
          ? 1 + this.research.infantry * 0.15
          : t.type === 'limbu'
            ? 1 + this.research.archer * 0.15
            : 1;
      t.attack = Math.round(info.attack * researchAtk * atkMult);
      t.defense = Math.round(info.defense * defMult);
      t.speed = info.speed * marchMult;
      t.gatherRate = info.gatherRate * gatherMult;
    }
    this.recalcRates();
    this.emitSnapshot();
  }

  /** Spend resources safely for external ornate dashboard popups. */
  spendResources(cost: Partial<Resources>): boolean {
    if (!this.canAfford(cost)) {
      sfx.error();
      return false;
    }
    this.payCost(cost);
    this.scheduleSave();
    this.emitSnapshot();
    return true;
  }

  /** Queue a scaled Barracks troop batch (Lv.1–5 tiers, variable quantity). */
  trainTroopBatch(
    type: TroopType,
    qty: number,
    durationSec: number,
    customCost: Partial<Resources>,
    tier = 1,
    sourceName = 'Barracks',
  ): boolean {
    const info = TROOP_TYPES[type];
    const count = Math.max(1, Math.floor(qty));
    const totalLiving = this.getTotalLivingTroops();
    const cap = this.getGarrisonCapacity();
    if (totalLiving >= cap) {
      sfx.error();
      this.cb.onToast(`Garrison full (${totalLiving}/${cap}). Upgrade your Citadel to expand capacity.`);
      return false;
    }
    if (!this.canAfford(customCost)) {
      sfx.error();
      this.cb.onToast(`Not enough resources to train ${count}× ${info.name}.`);
      return false;
    }
    this.payCost(customCost);
    const now = Date.now();
    const dur = Math.max(3, Math.round(durationSec));
    const lastEnd =
      this.trainingQueue.length > 0
        ? Math.max(now, this.trainingQueue[this.trainingQueue.length - 1].endsAt)
        : now;
    this.trainingQueue.push({
      id: this.nextId++,
      type,
      startedAt: lastEnd,
      endsAt: lastEnd + dur * 1000,
      durationSec: dur,
      sourceName,
      count,
      tier,
      customCost: { ...customCost },
    });
    sfx.build();
    this.cb.onToast(`Queued ${count}× ${info.name} (Lv.${tier} · ${dur}s).`);
    this.scheduleSave();
    this.emitSnapshot();
    return true;
  }

  /** Apply a speedup consumable to the active training queue. */
  accelerateTrainingQueue(ms: number): boolean {
    if (this.trainingQueue.length === 0 || ms <= 0) return false;
    for (const job of this.trainingQueue) {
      job.startedAt -= ms;
      job.endsAt -= ms;
    }
    this.processTimedJobs();
    this.scheduleSave();
    this.emitSnapshot();
    return true;
  }

  /** Sync research bonuses from the ornate Research Lab tree into the live engine. */
  syncResearchLevel(key: ResearchKey, level: number): void {
    this.research[key] = Math.max(this.research[key] || 0, Math.min(5, Math.floor(level)));
    this.recalcRates();
    this.scheduleSave();
    this.emitSnapshot();
  }

  /** Record a Carvern Shop trade toward Royal Quests. */
  recordTradeDone(): void {
    this.tradesDone++;
    this.scheduleSave();
    this.emitSnapshot();
  }

  /** Record a Treasure Summon pull toward Royal Quests. */
  recordSummonDone(summaryText: string, nextFreeAt?: number): void {
    this.summonsDone++;
    this.lastSummonText = summaryText;
    if (typeof nextFreeAt === 'number') this.nextFreeSummonAt = nextFreeAt;
    if (this.viewMode === 'kingdom') {
      const summonHouse = this.getLandmarkWorldPos('summon_house');
      this.spawnBurst(summonHouse.x, 1.8, summonHouse.z, 0xf7d06b, 18, 'kingdom');
    } else {
      const home = this.getPrimaryCitadelPos();
      this.spawnBurst(home.x, 1.8, home.z, 0xf7d06b, 18);
    }
    this.scheduleSave();
    this.emitSnapshot();
  }

  /** Withdraw accumulated Storage House vault bonus directly into active stock. */
  claimVaultSurplusAmount(): number {
    const amt = Math.floor(this.vaultBonus);
    if (amt < 1) return 0;
    this.res.gold += amt;
    this.res.wood += Math.floor(amt * 0.6);
    this.res.stone += Math.floor(amt * 0.45);
    this.vaultBonus = 0;
    sfx.coin();
    this.scheduleSave();
    this.emitSnapshot();
    return amt;
  }

  // ===== Save / Load =====
  serializeSave(): SavePayload {
    return {
      version: 4,
      seed: this.seed,
      savedAt: Date.now(),
      res: {
        wood: Math.floor(this.res.wood * 10) / 10,
        stone: Math.floor(this.res.stone * 10) / 10,
        gold: Math.floor(this.res.gold * 10) / 10,
        food: Math.floor(this.res.food * 10) / 10,
        crystal: Math.floor(this.res.crystal * 10) / 10,
      },
      kills: this.kills,
      timeModeIdx: this.timeModeIdx,
      weather: this.weather,
      showGrid: this.showGrid,
      cam: {
        x: Math.round((this.viewMode === 'world' ? this.camTarget.x : this.worldCamPose.x) * 10) / 10,
        z: Math.round((this.viewMode === 'world' ? this.camTarget.z : this.worldCamPose.z) * 10) / 10,
        yaw: Math.round((this.viewMode === 'world' ? this.camYaw : this.worldCamPose.yaw) * 100) / 100,
        pitch: Math.round((this.viewMode === 'world' ? this.camPitch : this.worldCamPose.pitch) * 100) / 100,
        dist: Math.round((this.viewMode === 'world' ? this.camDist : this.worldCamPose.dist) * 10) / 10,
      },
      buildings: this.buildings.map((b) => ({
        type: b.type,
        tx: b.tx,
        ty: b.ty,
        hp: Math.ceil(b.hp),
        maxHp: b.maxHp,
        level: b.level,
        isEnemy: b.isEnemy ? 1 : 0,
      })),
      garrison: this.getGarrisonWithQueued(),
      troops: this.troops.map((t) => ({
        type: t.type,
        x: Math.round(t.x * 10) / 10,
        z: Math.round(t.z * 10) / 10,
        hp: Math.ceil(t.hp),
        level: t.level,
      })),
      roads: Array.from(this.roadTiles).map((k) => {
        const [a, b] = k.split(',');
        return [Number(a), Number(b)];
      }),
      removedRes: Array.from(this.removedResources).map((k) => {
        const [a, b] = k.split(',');
        return [Number(a), Number(b)];
      }),
      killedM: Array.from(this.killedMonsters),
      removedEnemyCastles: Array.from(this.removedEnemyCastles),
      kingdom: {
        plots: this.kingdomPlots.map((p) => ({ ...p })),
        research: { ...this.research },
        wounded: { ...this.wounded },
        nextFreeSummonAt: this.nextFreeSummonAt,
        nextTributeAt: this.nextTributeAt,
        vaultBonus: Math.floor(this.vaultBonus * 10) / 10,
        bellCooldownUntil: this.bellCooldownUntil,
        bellBuffUntil: this.bellBuffUntil,
        rallyBuffUntil: this.rallyBuffUntil,
        castleShieldUntil: this.castleShieldUntil,
      },
      trainingQueue: this.trainingQueue.map((j) => ({ ...j })),
      upgradeJobs: this.upgradeJobs.map((j) => ({ ...j })),
      settings: {
        graphicsQuality: this.graphicsQuality,
        audioVolume: sfx.volume,
        audioMuted: !sfx.enabled,
        musicVolume: sfx.musicVolume,
        musicMuted: !sfx.musicEnabled,
      },
      quests: {
        claimed: Array.from(this.claimedQuests),
        bellRings: this.bellRings,
        tradesDone: this.tradesDone,
        trainsDone: this.trainsDone,
        dispatchesDone: this.dispatchesDone,
        summonsDone: this.summonsDone,
        gathersDone: this.gathersDone,
      },
      worldLandmarks: Object.fromEntries(
        Object.entries(this.worldLandmarkStates).map(([k, v]) => [
          k,
          {
            owner: v.owner,
            ownerTag: v.ownerTag,
            hp: v.hp,
            maxHp: v.maxHp,
            lastTributeAt: v.lastTributeAt,
            shieldUntil: v.shieldUntil || 0,
            garrison: v.garrison ? { ...v.garrison } : undefined,
          },
        ]),
      ),
    };
  }

  saveGameNow(showToast = false): { ok: boolean; bytes: number; error?: string } {
    const payload = this.serializeSave();
    const res = writeSavedGame(payload);
    if (res.ok) {
      this.lastSavedAt = payload.savedAt;
      this.lastSaveBytes = res.bytes;
      this.dirtySave = false;
      if (showToast) this.cb.onToast(`Saved progress (${(res.bytes / 1024).toFixed(1)} KB).`);
      this.cb.onCloudSave?.(payload);
      this.emitSnapshot();
    } else if (showToast) {
      this.cb.onToast(`Save failed: ${res.error || 'Storage full'}`);
    }
    return res;
  }

  private scheduleSave(): void {
    this.dirtySave = true;
    if (this.saveDebounceTimer !== null) window.clearTimeout(this.saveDebounceTimer);
    this.saveDebounceTimer = window.setTimeout(() => {
      this.saveGameNow(false);
    }, 1200);
  }

  exportSaveJSON(): string {
    return JSON.stringify(this.serializeSave(), null, 2);
  }

  importSaveJSON(jsonText: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as SavePayload;
      if (!parsed || !parsed.version || !Array.isArray(parsed.buildings)) {
        return { ok: false, error: 'Invalid save JSON format.' };
      }
      writeSavedGame(parsed);
      window.location.reload();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Parse error' };
    }
  }

  resetWorld(): void {
    clearSavedGame();
    if (this.cb.onResetWorld) {
      this.cb.onResetWorld();
      return;
    }
    window.location.reload();
  }

  private emitSnapshot(): void {
    const cx = Math.floor(this.camTarget.x);
    const cy = Math.floor(this.camTarget.z);
    const selectedTroopCount = this.troops.filter((t) => t.selected).length;
    const garrison = this.getAvailableTroops();
    const deployedCount = this.troops.length;
    const queuedCount = this.gateSpawnQueue.length;
    const totalTroops = garrison.magar + garrison.limbu + garrison.thakuri + deployedCount + queuedCount;
    const marchLimit = this.getMarchLimit();
    const garrisonCapacity = this.getGarrisonCapacity();
    const citadelLevel = this.getTotalCitadelLevels();
    const activeMarches = deployedCount + queuedCount;
    const homePos = this.getPrimaryCitadelPos();

    let selData: SelectedSnapshot | null = null;
    if (this.selected?.kind === 'building') {
      const b = this.selected.ref;
      const def = BUILDINGS[b.type];
      const isPlayerCitadel = !b.isEnemy && b.type === 'citadel';
      const comp = isPlayerCitadel
        ? { bearingDeg: 0, cardinal: 'HOME', km: 0, label: '0.00 km' }
        : getCompassInfo(b.x - homePos.x, b.z - homePos.z, WORLD_TILE_KM);
      const upJob =
        this.getUpgradeJobFor('world_building', b.id) ||
        (isPlayerCitadel ? this.getUpgradeJobFor('kingdom_castle', b.id) : undefined);
      selData = {
        kind: 'building',
        id: b.id,
        name: b.name,
        subtitle: `Lv.${b.level} · ${b.size}×${b.size} · (${b.tx}, ${b.ty})`,
        hp: b.hp,
        maxHp: b.maxHp,
        isEnemy: b.isEnemy,
        buildingType: b.type,
        level: b.level,
        size: b.size,
        tx: b.tx,
        ty: b.ty,
        desc: def.desc,
        canTrain: !!def.canTrain && !b.isEnemy,
        nextMarchLimit: isPlayerCitadel ? marchLimit + 50 : undefined,
        nextGarrisonCap: isPlayerCitadel ? garrisonCapacity + 150 : undefined,
        distanceKm: comp.km,
        compassLabel: comp.label,
        bearingDeg: comp.bearingDeg,
        upgradeEndsAt: upJob?.endsAt,
        upgradeDurationSec: upJob?.durationSec,
        shieldUntil: isPlayerCitadel ? this.castleShieldUntil : undefined,
      };
    } else if (this.selected?.kind === 'world_landmark') {
      const lmId = this.selected.landmarkId;
      const def = this.worldLandmarkDefs.find((d) => d.id === lmId);
      const st = this.worldLandmarkStates[lmId];
      if (def && st) {
        const comp = getCompassInfo(def.tx + 0.5 - homePos.x, def.ty + 0.5 - homePos.z, WORLD_TILE_KM);
        const tierLabel = def.tier === 'congress' ? 'Imperial Monument' : `Tier ${def.tier} Shrine`;
        selData = {
          kind: 'world_landmark',
          id: 12000 + this.worldLandmarkDefs.indexOf(def),
          name: def.name,
          subtitle: `${tierLabel} · (${def.tx}, ${def.ty}) · ${comp.label}`,
          hp: st.hp,
          maxHp: st.maxHp,
          desc: def.desc,
          tx: def.tx,
          ty: def.ty,
          distanceKm: comp.km,
          compassLabel: comp.label,
          bearingDeg: comp.bearingDeg,
          worldLandmarkId: def.id,
          shrineTier: def.tier,
          owner: st.owner,
          ownerTag: st.ownerTag,
          powerBonus: def.powerBonus,
          rateBonusPct: def.rateBonusPct,
          atkBonusPct: def.atkBonusPct,
          tributeGold: def.tributeGold,
          tributeCrystal: def.tributeCrystal,
          captureRewardGold: def.captureRewardGold,
          captureRewardCrystal: def.captureRewardCrystal,
          lastTributeAt: st.lastTributeAt,
          colorHex: def.colorHex,
          footprint: def.footprint,
          shieldUntil: st.shieldUntil || 0,
          garrison: st.garrison ? { ...st.garrison } : createFullLandmarkGarrison(def.tier),
          garrisonMax: def.garrisonTotal,
          captureStatus: this.getLandmarkCaptureStatus(def.id),
          activeUnits:
            this.troops.filter((t) => t.order.kind === 'capture' && t.order.landmarkId === def.id).length +
            this.gateSpawnQueue.filter((q) => q.order.kind === 'capture' && q.order.landmarkId === def.id).length,
        };
      }
    } else if (this.selected?.kind === 'monster') {
      const m = this.selected.ref;
      const fieldUnits = this.troops.filter((t) => t.order.kind === 'attack' && t.order.monsterId === m.id).length;
      const queuedUnits = this.gateSpawnQueue.filter((q) => q.order.kind === 'attack' && q.order.monsterId === m.id).length;
      const distance = Math.round(Math.hypot(m.x - homePos.x, m.z - homePos.z));
      const comp = getCompassInfo(m.x - homePos.x, m.z - homePos.z, WORLD_TILE_KM);
      const effSpeed = TROOP_TYPES.magar.speed * (Date.now() < this.bellBuffUntil ? 1.2 : 1);
      const etaSec = Math.max(0, Math.ceil(distance / Math.max(0.5, effSpeed)));
      const fightRemSec =
        m.combatStartedAt !== null
          ? Math.max(0, Math.ceil(m.targetDurationSec - (this.time - m.combatStartedAt)))
          : m.targetDurationSec;
      selData = {
        kind: 'monster',
        id: m.id,
        name: m.name,
        subtitle: `Lv.${m.level} · ATK ${m.attack} · ${comp.label}`,
        hp: m.hp,
        maxHp: m.maxHp,
        level: m.level,
        monsterType: m.type,
        tx: Math.floor(m.x),
        ty: Math.floor(m.z),
        attack: m.attack,
        defense: m.defense,
        reward: m.reward,
        distance,
        compassLabel: comp.label,
        distanceKm: comp.km,
        bearingDeg: comp.bearingDeg,
        etaSec,
        finishSec: fightRemSec,
        activeUnits: fieldUnits + queuedUnits,
      };
    } else if (this.selected?.kind === 'resource') {
      const r = this.selected.ref;
      const rx = r.tx + 0.5;
      const rz = r.ty + 0.5;
      const fieldTroops = this.troops.filter((t) => t.order.kind === 'gather' && t.order.tx === r.tx && t.order.ty === r.ty);
      const fieldUnits = fieldTroops.length;
      const queuedUnits = this.gateSpawnQueue.filter((q) => q.order.kind === 'gather' && q.order.tx === r.tx && q.order.ty === r.ty).length;
      const distance = Math.round(Math.hypot(rx - homePos.x, rz - homePos.z));
      const comp = getCompassInfo(rx - homePos.x, rz - homePos.z, WORLD_TILE_KM);
      const effSpeed = TROOP_TYPES.magar.speed * (Date.now() < this.bellBuffUntil ? 1.2 : 1);
      const etaSec = Math.max(0, Math.ceil(distance / Math.max(0.5, effSpeed)));
      const activeRate = fieldTroops.reduce((sum, t) => sum + t.gatherRate, 0);
      const finishSec = activeRate > 0 ? estimateMiningFinishSec(r.remaining, activeRate) : undefined;
      selData = {
        kind: 'resource',
        id: r.tx * WORLD_SIZE + r.ty,
        name: RESOURCE_NODE_NAMES[r.kind] || r.kind,
        subtitle: `Lv.${r.level} ${r.resType.charAt(0).toUpperCase() + r.resType.slice(1)} · ${comp.label}`,
        hp: r.remaining,
        maxHp: r.amt,
        level: r.level,
        tx: r.tx,
        ty: r.ty,
        resType: r.resType,
        resourceKind: r.kind,
        remaining: Math.ceil(r.remaining),
        maxAmt: r.amt,
        distance,
        compassLabel: comp.label,
        distanceKm: comp.km,
        bearingDeg: comp.bearingDeg,
        etaSec,
        finishSec,
        activeUnits: fieldUnits + queuedUnits,
      };
    } else if (this.selected?.kind === 'troop') {
      const t = this.selected.ref;
      const orderLabel =
        t.order.kind === 'move' ? 'Marching'
        : t.order.kind === 'attack' ? 'Engaging Enemy'
        : t.order.kind === 'gather' ? `Mining ${t.order.resType}`
        : t.order.kind === 'return' ? 'Returning Inside Castle'
        : 'Holding Position';
      const comp = getCompassInfo(t.x - homePos.x, t.z - homePos.z, WORLD_TILE_KM);
      selData = {
        kind: 'troop',
        id: t.id,
        name: selectedTroopCount > 1 ? `${selectedTroopCount} Troops Selected` : t.name,
        subtitle: selectedTroopCount > 1 ? `Active: ${t.name}` : TROOP_TYPES[t.type].role,
        hp: t.hp,
        maxHp: t.maxHp,
        troopType: t.type,
        troopState: orderLabel,
        carryAmount: Math.floor(t.carryAmount),
        carryCap: t.carryCapacity,
        carryType: t.carryType,
        selectedCount: selectedTroopCount,
        attack: t.attack,
        defense: t.defense,
        distanceKm: comp.km,
        compassLabel: comp.label,
        bearingDeg: comp.bearingDeg,
      };
    } else if (this.selected?.kind === 'kingdom_landmark') {
      const selLandmarkId = this.selected.landmarkId;
      const def = KINGDOM_LANDMARKS.find((l) => l.id === selLandmarkId);
      if (def) {
        const isCastle = def.id === 'castle';
        const castleDef = KINGDOM_LANDMARKS[0];
        const wDelta = kingdomLocalToWorld(def.x - castleDef.x, def.z - castleDef.z);
        const comp = isCastle
          ? { bearingDeg: 0, cardinal: 'HOME', km: 0, label: '0.00 km' }
          : getCompassInfo(wDelta.x, wDelta.z, COURTYARD_UNIT_KM);
        const citadel = isCastle ? this.buildings.find((b) => !b.isEnemy && b.type === 'citadel') : null;
        const upJob = citadel
          ? this.getUpgradeJobFor('kingdom_castle', citadel.id) ||
            this.getUpgradeJobFor('world_building', citadel.id)
          : undefined;
        selData = {
          kind: 'kingdom_landmark',
          id: 9000 + KINGDOM_LANDMARKS.indexOf(def),
          name: def.name,
          subtitle: isCastle ? `Castle Lv.${citadelLevel} · ${def.subtitle}` : def.subtitle,
          hp: isCastle ? 1200 * citadelLevel : 100,
          maxHp: isCastle ? 1200 * citadelLevel : 100,
          desc: def.desc,
          level: isCastle ? citadelLevel : undefined,
          landmarkId: def.id,
          nextMarchLimit: isCastle ? marchLimit + 50 : undefined,
          nextGarrisonCap: isCastle ? garrisonCapacity + 150 : undefined,
          shieldUntil: isCastle ? this.castleShieldUntil : undefined,
          distanceKm: comp.km,
          compassLabel: comp.label,
          bearingDeg: comp.bearingDeg,
          upgradeEndsAt: upJob?.endsAt,
          upgradeDurationSec: upJob?.durationSec,
        };
      }
    } else if (this.selected?.kind === 'kingdom_plot') {
      const slotId = this.selected.slotId;
      const slotDef = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === slotId);
      const plot = this.kingdomPlots.find((p) => p.slotId === slotId);
      if (slotDef && plot) {
        const castleDef = KINGDOM_LANDMARKS[0];
        const wDelta = kingdomLocalToWorld(slotDef.x - castleDef.x, slotDef.z - castleDef.z);
        const comp = getCompassInfo(wDelta.x, wDelta.z, COURTYARD_UNIT_KM);
        const unlocked = citadelLevel >= slotDef.unlockLevel;
        const bDef = plot.buildingType
          ? KINGDOM_PLOT_BUILDINGS.find((b) => b.type === plot.buildingType)
          : null;
        const upJob = this.getUpgradeJobFor('kingdom_plot', slotId);
        selData = {
          kind: 'kingdom_plot',
          id: 9500 + slotId,
          name: bDef ? bDef.name : `Plot Slot #${slotId}`,
          subtitle: bDef
            ? `Slot #${slotId} · Lv.${plot.level} · ${bDef.rateLabel}`
            : unlocked
              ? `Open Courtyard Pad · Ready to Build`
              : `Locked · Unlocks at Castle Lv.${slotDef.unlockLevel}`,
          hp: bDef ? 100 : 0,
          maxHp: 100,
          slotId,
          slotUnlocked: unlocked,
          slotUnlockLevel: slotDef.unlockLevel,
          slotBuildingType: plot.buildingType,
          level: plot.level,
          distanceKm: comp.km,
          compassLabel: comp.label,
          bearingDeg: comp.bearingDeg,
          upgradeEndsAt: upJob?.endsAt,
          upgradeDurationSec: upJob?.durationSec,
        };
      }
    }

    const activeMissions: MissionSnapshot[] = [];
    for (const sq of this.squads) {
      if (sq.order.kind === 'idle') continue;
      let targetName = 'Waypoint';
      let targetLevel: number | undefined;
      let tx = sq.anchorX;
      let tz = sq.anchorZ;
      let finishSec: number | undefined;
      let remainingPct: number | undefined;
      const orderKind: MissionSnapshot['kind'] = sq.order.kind === 'capture' ? 'attack' : sq.order.kind;
      let phase: MissionSnapshot['phase'] =
        sq.order.kind === 'return' ? 'returning' : sq.advancing ? 'marching' : 'marching';
      if (sq.order.kind === 'attack') {
        const mid = sq.order.monsterId;
        const m = this.monsters.find((mm) => mm.id === mid);
        targetName = m ? m.name : 'Monster';
        if (m) {
          tx = m.x;
          tz = m.z;
          targetLevel = m.level;
          remainingPct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
          finishSec =
            m.combatStartedAt !== null
              ? Math.max(0, Math.ceil(m.targetDurationSec - (this.time - m.combatStartedAt)))
              : m.targetDurationSec;
          phase = sq.advancing ? 'marching' : 'fighting';
        }
      } else if (sq.order.kind === 'capture') {
        const lid = sq.order.landmarkId;
        const ld = this.worldLandmarkDefs.find((dd) => dd.id === lid);
        targetName = ld ? ld.name : 'Shrine';
        if (ld) { tx = ld.tx + 0.5; tz = ld.ty + 0.5; }
        phase = sq.advancing ? 'marching' : 'fighting';
      } else if (sq.order.kind === 'gather') {
        const node = this.getResourceAt(sq.order.tx, sq.order.ty);
        targetName = node ? RESOURCE_NODE_NAMES[node.kind] || node.resType : sq.order.resType;
        tx = sq.order.tx + 0.5;
        tz = sq.order.ty + 0.5;
        if (node) {
          targetLevel = node.level;
          remainingPct = Math.max(0, Math.min(100, (node.remaining / Math.max(1, node.amt)) * 100));
          const membersRate = sq.memberIds.reduce((sum, id) => {
            const tr = this.troops.find((t) => t.id === id);
            return sum + (tr ? tr.gatherRate : 6.0);
          }, 0);
          finishSec = estimateMiningFinishSec(node.remaining, membersRate);
        }
        phase = sq.advancing ? 'marching' : 'mining';
      } else if (sq.order.kind === 'move') {
        targetName = `(${Math.floor(sq.order.x)}, ${Math.floor(sq.order.z)})`;
        tx = sq.order.x;
        tz = sq.order.z;
        phase = 'marching';
      } else if (sq.order.kind === 'return') {
        targetName = 'Citadel Gate';
        tx = sq.gateTarget ? sq.gateTarget.apronX : homePos.x;
        tz = sq.gateTarget ? sq.gateTarget.apronZ : homePos.z;
        phase = 'returning';
      }
      const comp = getCompassInfo(tx - sq.anchorX, tz - sq.anchorZ, WORLD_TILE_KM);
      const sqDist = Math.hypot(tx - sq.anchorX, tz - sq.anchorZ);
      const effSpeed = TROOP_TYPES.magar.speed * (Date.now() < this.bellBuffUntil ? 1.2 : 1);
      const etaSec = Math.max(0, Math.ceil(sqDist / Math.max(0.5, effSpeed)));
      activeMissions.push({
        squadId: sq.id,
        kind: orderKind,
        phase,
        targetName,
        targetLevel,
        units: sq.memberIds.length,
        cardinal: comp.cardinal,
        bearingDeg: comp.bearingDeg,
        km: comp.km,
        etaSec,
        finishSec,
        remainingPct,
        compassLabel: comp.label,
      });
    }

    const plotStatesSnap = this.kingdomPlots.map((p) => {
      const def = KINGDOM_PLOT_SLOTS.find((s) => s.slotId === p.slotId)!;
      return {
        ...p,
        unlockLevel: def.unlockLevel,
        unlocked: citadelLevel >= def.unlockLevel,
      };
    });
    const woundedTotal = this.getWoundedTotal();

    this.cb.onSnapshot({
      viewMode: this.viewMode,
      kingdom: {
        unlockedPlots: plotStatesSnap.filter((p) => p.unlocked).length,
        builtPlots: plotStatesSnap.filter((p) => !!p.buildingType).length,
        totalPlots: KINGDOM_PLOT_SLOTS.length,
        plots: plotStatesSnap,
        research: { ...this.research },
        wounded: { ...this.wounded },
        woundedTotal,
        hospitalCap: this.getHospitalCap(),
        nextFreeSummonAt: this.nextFreeSummonAt,
        nextTributeAt: this.nextTributeAt,
        vaultBonus: Math.floor(this.vaultBonus),
        bellCooldownUntil: this.bellCooldownUntil,
        bellBuffUntil: this.bellBuffUntil,
        rallyBuffUntil: this.rallyBuffUntil,
        castleShieldUntil: this.castleShieldUntil,
        lastSummonText: this.lastSummonText,
      },
      res: { ...this.res },
      rates: { ...this.rates },
      kills: this.kills,
      troopCount: totalTroops,
      garrison,
      garrisonCapacity,
      citadelLevel,
      deployedCount,
      queuedCount,
      availableTroops: garrison,
      marchLimit,
      activeMarches,
      selectedTroopCount,
      buildingsCount: this.buildings.filter((b) => !b.isEnemy).length,
      castlesCount: this.buildings.filter((b) => !b.isEnemy && b.type === 'citadel').length,
      roadsCount: this.roadTiles.size,
      removedResCount: this.removedResources.size,
      mode: this.mode,
      showGrid: this.showGrid,
      showKingdomLabels: this.showKingdomLabels,
      timeModeIdx: this.timeModeIdx,
      weather: this.weather,
      camX: cx,
      camY: cy,
      camDist: this.camDist,
      hoverX: this.hoverTile.x,
      hoverY: this.hoverTile.y,
      biomeName: this.viewMode === 'kingdom' ? 'Walled Kingdom' : BIOME_INFO[this.getTile(cx, cy)].name,
      selected: selData,
      selectedCastleAnchor: (() => {
        if (this.viewMode === 'world' && this.selected?.kind === 'building') {
          const b = this.selected.ref;
          if (!b.isEnemy && b.type === 'citadel') {
            const p = this.projectToScreen(b.x, 0.35, b.z);
            return { view: 'world' as const, x: p?.x ?? 0, y: p?.y ?? 0 };
          }
        }
        if (this.viewMode === 'kingdom' && this.selected?.kind === 'kingdom_landmark' && this.selected.landmarkId === 'castle') {
          const cp = this.getLandmarkWorldPos('castle');
          const p = this.projectToScreen(cp.x, 0.6, cp.z);
          return { view: 'kingdom' as const, x: p?.x ?? 0, y: p?.y ?? 0 };
        }
        return null;
      })(),
      ownCastleTimerAnchor: (() => {
        const citadel = this.buildings.find((b) => !b.isEnemy && b.type === 'citadel');
        if (!citadel) return null;
        const job =
          this.getUpgradeJobFor('kingdom_castle', citadel.id) ||
          this.getUpgradeJobFor('world_building', citadel.id);
        if (!job) return null;
        const p =
          this.viewMode === 'kingdom'
            ? (() => {
                const cp = this.getLandmarkWorldPos('castle');
                return this.projectToScreen(cp.x, 8.2, cp.z);
              })()
            : this.projectToScreen(citadel.x, 4.4, citadel.z);
        if (!p) return null;
        return {
          view: this.viewMode,
          x: p.x,
          y: p.y,
          jobId: job.id,
          fromLevel: job.fromLevel,
          toLevel: job.toLevel,
          startedAt: job.startedAt,
          endsAt: job.endsAt,
          durationSec: job.durationSec,
        };
      })(),
      selectedArea:
        !selData && this.viewMode === 'world' && this.selectedArea
          ? (() => {
              const comp = getCompassInfo(
                this.selectedArea.tx + 0.5 - homePos.x,
                this.selectedArea.ty + 0.5 - homePos.z,
                WORLD_TILE_KM,
              );
              return {
                tx: this.selectedArea.tx,
                ty: this.selectedArea.ty,
                name: this.selectedArea.name,
                distanceKm: comp.km,
                bearingDeg: comp.bearingDeg,
                compassLabel: comp.label,
              };
            })()
          : null,
      lastSavedAt: this.lastSavedAt,
      lastSaveBytes: this.lastSaveBytes,
      dirtySave: this.dirtySave,
      minimapBuildings: this.buildings.map((b) => ({
        x: b.x,
        z: b.z,
        isEnemy: b.isEnemy,
        isCastle: b.type === 'citadel',
      })),
      minimapTroops: this.troops.map((t) => ({ x: t.x, z: t.z, selected: t.selected })),
      trainingQueue: this.trainingQueue.map((j) => ({ ...j })),
      upgradeJobs: this.upgradeJobs.map((j) => ({ ...j })),
      activeMissions,
      castleRotationDeg: CASTLE_ROTATION_DEG,
      quests: (() => {
        return this.getQuestSnapshots();
      })(),
      claimableQuestsCount: this.getQuestSnapshots().filter((q) => q.complete && !q.claimed).length,
      graphicsQuality: this.graphicsQuality,
      audioVolume: sfx.volume,
      audioMuted: !sfx.enabled,
      musicVolume: sfx.musicVolume,
      musicMuted: !sfx.musicEnabled,
      minimapLandmarks: this.worldLandmarkDefs.map((d) => ({
        id: d.id,
        x: d.tx + 0.5,
        z: d.ty + 0.5,
        tier: d.tier,
        colorHex: d.colorHex,
        owner: this.worldLandmarkStates[d.id]?.owner ?? 'neutral',
        shieldUntil: this.worldLandmarkStates[d.id]?.shieldUntil || 0,
        garrisonTierLabel: d.tierLabel,
        garrisonTotal: this.worldLandmarkStates[d.id]?.garrison?.total ?? d.garrisonTotal,
      })),
      kingdomPower: (() => {
        const lmBuffs = computeLandmarkBuffs(this.worldLandmarkDefs, this.worldLandmarkStates);
        const towerStats = this.getKingdomTowerStats();
        const techSum = this.research.infantry + this.research.archer + this.research.cavalry + this.research.harvest;
        const playerBldgs = this.buildings.filter((b) => !b.isEnemy).length;
        return (
          citadelLevel * 600 +
          totalTroops * 12 +
          playerBldgs * 95 +
          towerStats.plotPower +
          towerStats.powerBonus +
          techSum * 140 +
          this.kills * 45 +
          lmBuffs.powerBonus
        );
      })(),
      shrineBuffs: (() => {
        const b = computeLandmarkBuffs(this.worldLandmarkDefs, this.worldLandmarkStates);
        return {
          capturedC: b.capturedC,
          capturedB: b.capturedB,
          capturedA: b.capturedA,
          holdsCongress: b.holdsCongress,
          totalHeld: b.totalHeld,
          maxAllowed: b.maxAllowed,
          rateBonusPct: b.rateBonusPct,
          atkBonusPct: b.atkBonusPct,
        };
      })(),
      huntCombo: (() => {
        const remMs = this.huntComboUntil - Date.now();
        if (this.huntComboCount < 2 || remMs <= 0) return null;
        return {
          count: this.huntComboCount,
          remainingSec: Math.ceil(remMs / 1000),
          bonusPct: (this.huntComboCount - 1) * 25,
        };
      })(),
    });
  }

  private updateHoverTile(clientX: number, clientY: number): boolean {
    this.mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
    this.mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint)) return false;

    const tx = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(this.hitPoint.x)));
    const ty = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(this.hitPoint.z)));
    this.hoverTile.x = tx;
    this.hoverTile.y = ty;
    this.tileReticle.position.set(tx + 0.5, 0.04, ty + 0.5);

    if (this.mode !== 'select' && this.mode !== 'demolish' && BUILDINGS[this.mode] && !BUILDINGS[this.mode].isTilePaint) {
      const valid = this.canPlaceBuilding(this.mode, tx, ty) && this.canAfford(BUILDINGS[this.mode].cost);
      this.buildGhostGroup.position.set(tx + 0.5, 0, ty + 0.5);
      this.buildGhostGroup.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(valid ? 0x4ade80 : 0xef4444);
        }
      });
      this.reticleMat.color.setHex(valid ? 0x4ade80 : 0xef4444);
    } else {
      this.reticleMat.color.setHex(this.mode === 'demolish' ? 0xf87171 : 0xffdf7e);
    }
    return true;
  }

  private handlePrimaryClick(clientX: number, clientY: number): void {
    if (this.viewMode === 'kingdom') {
      this.mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
      this.mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.mouseNDC, this.camera);
      if (!this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint)) return;

      // Convert world-space hit point into unified 45°-rotated courtyard-local coordinates
      const localHit = kingdomWorldToLocal(this.hitPoint.x, this.hitPoint.z);

      // 1. Check 20 courtyard plot slots
      let bestSlot: number | null = null;
      let bestSlotDist = 1.65;
      for (const s of KINGDOM_PLOT_SLOTS) {
        const d = Math.hypot(s.x - localHit.x, s.z - localHit.z);
        if (d < bestSlotDist) {
          bestSlotDist = d;
          bestSlot = s.slotId;
        }
      }
      if (bestSlot !== null) {
        this.selected = { kind: 'kingdom_plot', slotId: bestSlot };
        this.kingdomScene?.setSelection(null, bestSlot);
        sfx.march();
        this.emitSnapshot();
        return;
      }

      // 2. Check the 10 Kingdom Landmarks
      let bestLandmark: KingdomLandmarkId | null = null;
      let bestLandDist = Infinity;
      for (const l of KINGDOM_LANDMARKS) {
        const d = Math.hypot(l.x - localHit.x, l.z - localHit.z);
        if (d < l.hitRadius && d < bestLandDist) {
          bestLandDist = d;
          bestLandmark = l.id;
        }
      }
      if (bestLandmark) {
        this.selected = { kind: 'kingdom_landmark', landmarkId: bestLandmark };
        this.kingdomScene?.setSelection(bestLandmark, null);
        if (bestLandmark === 'bell_tower') this.ringBigBell();
        else if (bestLandmark === 'fountain') this.triggerFountainBlessing();
        else sfx.march();
        this.emitSnapshot();
        return;
      }

      this.clearSelection();
      return;
    }

    if (!this.updateHoverTile(clientX, clientY)) return;
    const { x: tx, y: ty } = this.hoverTile;

    if (this.mode !== 'select' && this.mode !== 'demolish') {
      const res = this.placeBuilding(this.mode, tx, ty, false, false, true);
      if (!res && !BUILDINGS[this.mode].isTilePaint) {
        sfx.error();
        this.cb.onToast('Cannot build here: blocked, water, or low resources.');
      }
      return;
    }

    if (this.mode === 'demolish') {
      const b = this.occupiedTiles.get(`${tx},${ty}`);
      if (b && !b.isEnemy) {
        if (isProtectedBuildingType(b.type)) {
          sfx.error();
          this.cb.onToast(getProtectionMessage(b.name));
          return;
        }
        this.removeBuilding(b, true);
        sfx.hit();
        return;
      }
      const lm = this.worldLandmarkDefs.find(
        (l) => Math.hypot(this.hitPoint.x - (l.tx + 0.5), this.hitPoint.z - (l.ty + 0.5)) < l.footprint * 0.75 + 1.2,
      );
      if (lm) {
        sfx.error();
        this.cb.onToast(getProtectionMessage(lm.name));
      }
      return;
    }

    // 1. Friendly troop selection
    let closestT: TroopEntity | null = null;
    let minTDist = 1.05;
    for (const tr of this.troops) {
      const d = Math.hypot(tr.x - this.hitPoint.x, tr.z - this.hitPoint.z);
      if (d < minTDist) {
        minTDist = d;
        closestT = tr;
      }
    }
    if (closestT) {
      for (const tr of this.troops) this.setTroopSelected(tr, tr === closestT);
      this.selected = { kind: 'troop', ref: closestT };
      sfx.march();
      this.emitSnapshot();
      return;
    }

    // 2. Monster click: select & open Monster Dispatch Panel (Attack / Sliders / Cancel)
    let closestM: MonsterEntity | null = null;
    let minMDist = 1.45;
    for (const m of this.monsters) {
      const d = Math.hypot(m.x - this.hitPoint.x, m.z - this.hitPoint.z);
      if (d < minMDist) {
        minMDist = d;
        closestM = m;
      }
    }
    if (closestM) {
      this.selected = { kind: 'monster', ref: closestM };
      this.showOrderMarker(closestM.x, closestM.z, 0xf87171);
      this.emitSnapshot();
      return;
    }

    // 2.5. World Landmark (Shrine C/B/A or Imperial Congress) click
    for (const d of this.worldLandmarkDefs) {
      const hitR = Math.max(2.0, d.footprint * 0.65);
      if (Math.hypot(d.tx + 0.5 - this.hitPoint.x, d.ty + 0.5 - this.hitPoint.z) <= hitR) {
        this.selected = { kind: 'world_landmark', landmarkId: d.id };
        this.showOrderMarker(d.tx + 0.5, d.ty + 0.5, d.colorNum);
        sfx.march();
        this.emitSnapshot();
        return;
      }
    }

    // 3. Building click
    const b = this.occupiedTiles.get(`${tx},${ty}`);
    if (b) {
      for (const tr of this.troops) this.setTroopSelected(tr, false);
      this.selected = { kind: 'building', ref: b };
      this.emitSnapshot();
      return;
    }

    // 4. Resource node click: select & open Resource Mining Panel (Mine / Sliders / Cancel)
    const r = this.getResourceAt(tx, ty);
    if (r) {
      this.selected = { kind: 'resource', ref: r };
      this.showOrderMarker(r.tx + 0.5, r.ty + 0.5, 0x34d399);
      this.emitSnapshot();
      return;
    }

    // 5. Empty ground: clear entity selection and select map area for Compass km range
    for (const tr of this.troops) this.setTroopSelected(tr, false);
    this.selected = null;
    this.selectedArea = {
      tx,
      ty,
      name: BIOME_INFO[this.getTile(tx, ty)].name,
    };
    this.showOrderMarker(tx + 0.5, ty + 0.5, 0xf7d272);
    this.emitSnapshot();
  }

  private handleContextCommand(clientX: number, clientY: number): void {
    if (!this.updateHoverTile(clientX, clientY)) return;
    const selTroops = this.troops.filter((t) => t.selected);
    if (selTroops.length === 0) return;

    const { x: tx, y: ty } = this.hoverTile;
    // Check monster target
    for (const m of this.monsters) {
      if (Math.hypot(m.x - this.hitPoint.x, m.z - this.hitPoint.z) < 1.5) {
        this.createSquadForMembers(selTroops, { kind: 'attack', monsterId: m.id }, m.x, m.z);
        this.showOrderMarker(m.x, m.z, 0xff6b6b);
        sfx.march();
        this.cb.onToast(`Engaging ${m.name} in formation.`);
        this.emitSnapshot();
        return;
      }
    }
    // Check resource target
    const r = this.getResourceAt(tx, ty);
    if (r) {
      this.createSquadForMembers(
        selTroops,
        { kind: 'gather', tx: r.tx, ty: r.ty, resType: r.resType },
        r.tx + 0.5,
        r.ty + 0.5,
      );
      this.showOrderMarker(r.tx + 0.5, r.ty + 0.5, 0x86efac);
      sfx.march();
      this.cb.onToast(`Gathering ${r.resType} in formation.`);
      this.emitSnapshot();
      return;
    }
    // March together in neat grid formation at synchronized Infantry speed
    if (!BIOME_INFO[this.getTile(tx, ty)].walk) {
      sfx.error();
      this.cb.onToast('Cannot march onto water.');
      return;
    }
    this.createSquadForMembers(selTroops, { kind: 'move', x: tx + 0.5, z: ty + 0.5 }, tx + 0.5, ty + 0.5);
    this.showOrderMarker(tx + 0.5, ty + 0.5, 0x5eead4);
    sfx.march();
    this.emitSnapshot();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    const on = <K extends keyof HTMLElementEventMap>(
      el: HTMLElement | Window,
      evt: K,
      fn: (e: HTMLElementEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      el.addEventListener(evt, fn as EventListener, opts);
      this.cleanupListeners.push(() => el.removeEventListener(evt, fn as EventListener, opts));
    };

    const onRaw = (
      el: EventTarget,
      evt: string,
      fn: EventListener,
      opts?: AddEventListenerOptions,
    ) => {
      el.addEventListener(evt, fn, opts);
      this.cleanupListeners.push(() => el.removeEventListener(evt, fn, opts));
    };

    on(dom, 'contextmenu', (e) => e.preventDefault());
    onRaw(dom, 'webglcontextlost', (e) => {
      e.preventDefault();
      this.cb.onToast('WebGL context interrupted — attempting recovery.');
    });
    onRaw(dom, 'webglcontextrestored', () => {
      this.cb.onToast('WebGL context restored.');
    });

    on(dom, 'mousemove', (e) => {
      if (this.leftDragging) {
        const dx = e.clientX - this.leftDownX;
        const dy = e.clientY - this.leftDownY;
        if (!this.leftMoved && Math.hypot(dx, dy) > 7) {
          this.leftMoved = true;
          dom.style.cursor = 'grabbing';
        }
        if (this.leftMoved) {
          const stepX = e.clientX - this.lastMouseX;
          const stepY = e.clientY - this.lastMouseY;
          const panScale = 0.028 + this.camDist * 0.00145;
          const rightX = Math.cos(this.camYaw);
          const rightZ = -Math.sin(this.camYaw);
          const fwdX = -Math.sin(this.camYaw);
          const fwdZ = -Math.cos(this.camYaw);
          this.camDesiredTarget.x -= (rightX * stepX - fwdX * stepY) * panScale;
          this.camDesiredTarget.z -= (rightZ * stepX - fwdZ * stepY) * panScale;
          this.camDesiredTarget.x = Math.max(2, Math.min(WORLD_SIZE - 2, this.camDesiredTarget.x));
          this.camDesiredTarget.z = Math.max(2, Math.min(WORLD_SIZE - 2, this.camDesiredTarget.z));
        }
      }
      if (this.rightDragging) {
        this.camDesiredYaw -= (e.clientX - this.lastMouseX) * 0.0065;
        this.camDesiredPitch = Math.max(0.38, Math.min(1.38, this.camDesiredPitch + (e.clientY - this.lastMouseY) * 0.005));
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.updateHoverTile(e.clientX, e.clientY);
    });

    let rightDownPos = { x: 0, y: 0 };
    on(dom, 'mousedown', (e) => {
      sfx.init();
      if (e.button === 2) {
        this.rightDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        rightDownPos = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button === 0) {
        this.leftDragging = true;
        this.leftMoved = false;
        this.leftDownX = e.clientX;
        this.leftDownY = e.clientY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    on(window, 'mouseup', (e) => {
      if (e.button === 0 && this.leftDragging) {
        const wasDrag = this.leftMoved;
        this.leftDragging = false;
        this.leftMoved = false;
        dom.style.cursor = this.mode === 'select' ? 'grab' : 'crosshair';
        if (!wasDrag) {
          this.handlePrimaryClick(e.clientX, e.clientY);
        }
      }
      if (e.button === 2 && this.rightDragging) {
        this.rightDragging = false;
        if (Math.hypot(e.clientX - rightDownPos.x, e.clientY - rightDownPos.y) < 6) {
          if (this.mode !== 'select') this.setMode('select');
          else this.handleContextCommand(e.clientX, e.clientY);
        }
      }
    });

    on(dom, 'wheel', (e) => {
      e.preventDefault();
      const maxZoom = this.viewMode === 'kingdom' ? Math.max(72, this.getCenteredKingdomDist() + 14) : 72;
      this.camDesiredDist = Math.max(10, Math.min(maxZoom, this.camDesiredDist + e.deltaY * 0.025));
    }, { passive: false });

    // Mobile touch pan, pinch zoom & tap
    on(dom, 'touchstart', (e) => {
      sfx.init();
      if (e.touches.length === 1) {
        const t = e.touches[0];
        this.touchState = { active: true, moved: false, startX: t.clientX, startY: t.clientY, lastX: t.clientX, lastY: t.clientY, pinchDist: 0 };
      } else if (e.touches.length === 2) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        this.touchState.pinchDist = d;
        this.touchState.moved = true;
      }
    }, { passive: true });

    on(dom, 'touchmove', (e) => {
      if (e.touches.length === 1 && this.touchState.active) {
        const t = e.touches[0];
        const dx = t.clientX - this.touchState.lastX;
        const dy = t.clientY - this.touchState.lastY;
        if (Math.hypot(t.clientX - this.touchState.startX, t.clientY - this.touchState.startY) > 8) {
          this.touchState.moved = true;
        }
        const panScale = 0.032 + this.camDist * 0.0014;
        const rightX = Math.cos(this.camYaw);
        const rightZ = -Math.sin(this.camYaw);
        const fwdX = -Math.sin(this.camYaw);
        const fwdZ = -Math.cos(this.camYaw);
        this.camDesiredTarget.x -= (rightX * dx - fwdX * dy) * panScale;
        this.camDesiredTarget.z -= (rightZ * dx - fwdZ * dy) * panScale;
        this.touchState.lastX = t.clientX;
        this.touchState.lastY = t.clientY;
      } else if (e.touches.length === 2 && this.touchState.pinchDist > 0) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const delta = this.touchState.pinchDist - d;
        const maxZoom = this.viewMode === 'kingdom' ? Math.max(72, this.getCenteredKingdomDist() + 14) : 72;
        this.camDesiredDist = Math.max(10, Math.min(maxZoom, this.camDesiredDist + delta * 0.08));
        this.touchState.pinchDist = d;
      }
    }, { passive: true });

    on(dom, 'touchend', () => {
      if (this.touchState.active && !this.touchState.moved) {
        this.handlePrimaryClick(this.touchState.startX, this.touchState.startY);
      }
      this.touchState.active = false;
    });

    on(window, 'keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === 'escape') { this.setMode('select'); this.clearSelection(); }
      if (k === 'k') this.toggleViewMode();
      if (k === 'h') {
        if (this.viewMode === 'kingdom') this.centerKingdomView();
        else this.focusOwnCitadel();
      }
      if (k === 'n') this.cycleTimeMode();
      if (k === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.selectAllTroops(); }
      if (k === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.saveGameNow(true); }
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.key.toLowerCase()); });

    const handleResize = () => {
      const vw = Math.max(1, Math.round(window.visualViewport?.width ?? window.innerWidth));
      const vh = Math.max(1, Math.round(window.visualViewport?.height ?? window.innerHeight));
      this.camera.aspect = vw / vh;
      this.camera.updateProjectionMatrix();
      const cap = this.isSoftwareGl || this.graphicsQuality === 'low' ? 1 : this.graphicsQuality === 'medium' ? 1.35 : 2;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
      this.renderer.setSize(vw, vh);
    };
    on(window, 'resize', handleResize);
    onRaw(window, 'orientationchange', () => {
      window.setTimeout(handleResize, 120);
      window.setTimeout(handleResize, 320);
    });
    if (window.visualViewport) {
      onRaw(window.visualViewport, 'resize', handleResize);
    }
    onRaw(window, 'beforeunload', () => { this.saveGameNow(false); });
  }

  private tick(now: number): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.time += dt;

    // 1. Smoothly damped camera navigation
    const moveSpd = (14 + this.camDist * 0.72) * dt;
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    sfx.setListener(this.camTarget.x, this.camTarget.z, rightX, rightZ);
    if (this.keys.has('w') || this.keys.has('arrowup'))    { this.camDesiredTarget.x += fwdX * moveSpd; this.camDesiredTarget.z += fwdZ * moveSpd; }
    if (this.keys.has('s') || this.keys.has('arrowdown'))  { this.camDesiredTarget.x -= fwdX * moveSpd; this.camDesiredTarget.z -= fwdZ * moveSpd; }
    if (this.keys.has('a') || this.keys.has('arrowleft'))  { this.camDesiredTarget.x -= rightX * moveSpd; this.camDesiredTarget.z -= rightZ * moveSpd; }
    if (this.keys.has('d') || this.keys.has('arrowright')) { this.camDesiredTarget.x += rightX * moveSpd; this.camDesiredTarget.z += rightZ * moveSpd; }
    if (this.keys.has('q')) this.camDesiredYaw += 1.6 * dt;
    if (this.keys.has('e')) this.camDesiredYaw -= 1.6 * dt;

    if (this.viewMode === 'kingdom') {
      this.camDesiredTarget.x = Math.max(-24, Math.min(24, this.camDesiredTarget.x));
      this.camDesiredTarget.z = Math.max(-24, Math.min(24, this.camDesiredTarget.z));
      const maxKingdomDist = Math.max(60, this.getCenteredKingdomDist() + 14);
      this.camDesiredDist = Math.max(12, Math.min(maxKingdomDist, this.camDesiredDist));
    } else {
      this.camDesiredTarget.x = Math.max(2, Math.min(WORLD_SIZE - 2, this.camDesiredTarget.x));
      this.camDesiredTarget.z = Math.max(2, Math.min(WORLD_SIZE - 2, this.camDesiredTarget.z));
    }

    this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, this.camDesiredTarget.x, 12, dt);
    this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, this.camDesiredTarget.z, 12, dt);
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.camDesiredYaw, 10, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.camDesiredPitch, 10, dt);
    this.camDist = THREE.MathUtils.damp(this.camDist, this.camDesiredDist, 10, dt);

    const hDist = Math.cos(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * hDist,
      Math.sin(this.camPitch) * this.camDist,
      this.camTarget.z + Math.cos(this.camYaw) * hDist,
    );
    _targetVec.copy(this.camTarget);
    this.camera.lookAt(_targetVec);
    this.camera.updateMatrixWorld(); // Anchor labels/reticles to the current camera, not the previous frame.

    const tm = TIME_MODES[this.timeModeIdx];
    this.sunLight.position.set(this.camTarget.x + tm.sunPos[0], tm.sunPos[1], this.camTarget.z + tm.sunPos[2]);
    this.sunLight.target.position.copy(this.camTarget);
    this.sunLight.target.updateMatrixWorld();

    const inKingdom = this.viewMode === 'kingdom';
    // Far haze frames the landscape, rather than veiling the playable courtyard as the player zooms.
    // Keep fog in the distance at every camera zoom and preserve the lower-quality horizon budget.
    if (this.scene.fog instanceof THREE.Fog) {
      const fogNear = this.camDist + (inKingdom ? 25 : 22);
      const hazeRange = this.isSoftwareGl || this.graphicsQuality === 'low' ? 54 : this.graphicsQuality === 'medium' ? 74 : 90;
      this.scene.fog.near = fogNear;
      this.scene.fog.far = fogNear + hazeRange;
    }
    this.worldGroup.visible = !inKingdom;
    this.resourceGroup.visible = !inKingdom;
    this.landmarkGroup.visible = !inKingdom;
    this.buildingGroup.visible = !inKingdom;
    this.monsterGroup.visible = !inKingdom;
    this.troopGroup.visible = !inKingdom;
    this.routeGroup.visible = !inKingdom;
    this.fxGroup.visible = !inKingdom;
    this.kingdomEffects.group.visible = inKingdom;
    this.tileReticle.visible = false;
    this.orderRing.visible = !inKingdom;
    const wallNow = Date.now();
    const castleShieldActive = isShieldActive(this.castleShieldUntil, wallNow);
    if (!inKingdom) {
      let anyShieldDissolved = false;
      for (const [id, mesh] of this.worldLandmarkMeshes.entries()) {
        const floater = mesh.userData.floater as THREE.Object3D | undefined;
        if (floater) {
          const baseY = (mesh.userData.floaterBaseY as number) || 1.6;
          floater.rotation.y += dt * 1.15;
          floater.position.y = baseY + Math.sin(this.time * 2.2 + baseY) * 0.16;
        }
        const spinner = mesh.userData.spinner as THREE.Object3D | undefined;
        if (spinner) {
          spinner.rotation.z += dt * 0.9;
          spinner.rotation.y += dt * 0.4;
        }
        const wf = mesh.userData.waveFlags as WaveFlagEntry[] | undefined;
        if (wf && wf.length > 0) animateWaveFlags(wf, this.time, 4.4);
        const lmSt = this.worldLandmarkStates[id];
        const lmDef = this.worldLandmarkDefs.find((d) => d.id === id);
        if (lmSt && lmDef) {
          // Detect automatic barrier timer expiration -> dissolve permanently until recaptured
          if (lmSt.shieldUntil > 0 && wallNow >= lmSt.shieldUntil) {
            lmSt.shieldUntil = -1;
            anyShieldDissolved = true;
            const by = lmDef.tier === 'congress' ? 4.2 : 2.3;
            this.spawnBurst(lmDef.tx + 0.5, by, lmDef.ty + 0.5, lmDef.colorNum, 28);
            this.addFloatText(
              lmDef.tx + 0.5,
              lmDef.tier === 'congress' ? 5.6 : 3.2,
              lmDef.ty + 0.5,
              'BARRIER DISSOLVED!',
              lmDef.colorHex,
            );
            this.cb.onToast(`Protective barrier on ${lmDef.name} has dissolved — now open for capture!`);
            this.cb.onWorldEvent?.(
              `Protective barrier on ${lmDef.name} (${lmDef.tx}, ${lmDef.ty}) has dissolved. It is now open for capture!`,
              { x: lmDef.tx, y: lmDef.ty, label: lmDef.name },
              'world',
            );
          }

          const shieldActive = isShieldActive(lmSt.shieldUntil, wallNow);
          const shieldColor = lmSt.owner === 'player' ? 0x22c55e : lmDef.colorNum;
          updateBarrierDome(mesh, this.time, shieldActive, shieldColor, dt);

          // Animate subtle idle bobbing on visible 3D honor guard figures
          const guardEntries = mesh.userData.guardEntries as
            | Array<{ obj: THREE.Object3D; threshold: number; baseY: number; phase: number }>
            | undefined;
          if (guardEntries) {
            for (const ge of guardEntries) {
              if (!ge.obj.visible) continue;
              ge.obj.position.y = ge.baseY + Math.sin(this.time * 2.4 + ge.phase) * 0.03;
            }
          }

          // Project crisp floating barrier timer / "Open" pill BELOW each shrine & Congress base
          const distToCam = Math.hypot(lmDef.tx + 0.5 - this.camTarget.x, lmDef.ty + 0.5 - this.camTarget.z);
          let labelEl = this.landmarkShieldLabels.get(id);
          if (distToCam < 78) {
            const baseFrontOffset = lmDef.tier === 'congress' ? 4.3 : lmDef.tier === 'A' ? 2.45 : lmDef.tier === 'B' ? 2.15 : 1.75;
            const scr = this.projectToScreen(
              lmDef.tx + 0.5 + baseFrontOffset * 0.7,
              0,
              lmDef.ty + 0.5 + baseFrontOffset * 0.7,
            );
            const inBounds =
              scr &&
              scr.x >= -80 &&
              scr.x <= window.innerWidth + 80 &&
              scr.y >= -40 &&
              scr.y <= window.innerHeight + 40;
            if (scr && inBounds) {
              if (!labelEl) {
                labelEl = document.createElement('div');
                labelEl.className = 'landmark-shield-tag';
                this.fxLayer.appendChild(labelEl);
                this.landmarkShieldLabels.set(id, labelEl);
              }
              labelEl.style.display = 'block';
              labelEl.style.left = `${scr.x}px`;
              labelEl.style.top = `${scr.y + 8}px`;
              if (shieldActive) {
                const remLabel = formatShieldDuration(lmSt.shieldUntil - wallNow);
                const accent = lmSt.owner === 'player' ? '#4ade80' : lmDef.colorHex;
                labelEl.style.borderColor = accent;
                labelEl.style.color = accent;
                labelEl.textContent = `🛡 ${remLabel}`;
              } else {
                const openAccent = lmSt.owner === 'player' ? '#4ade80' : '#7dd3fc';
                labelEl.style.borderColor = openAccent;
                labelEl.style.color = openAccent;
                labelEl.textContent = lmSt.owner === 'player' ? 'Held · Open' : 'Open';
              }
            } else if (labelEl) {
              labelEl.style.display = 'none';
            }
          } else if (labelEl) {
            labelEl.style.display = 'none';
          }
        }
      }
      if (anyShieldDissolved) {
        this.scheduleSave();
        this.emitSnapshot();
      }
      for (const b of this.buildings) {
        if (!b.isEnemy && b.type === 'citadel') {
          updateBarrierDome(b.mesh, this.time, castleShieldActive, 0x34d399, dt);
        }
      }
    } else {
      for (const el of this.landmarkShieldLabels.values()) {
        el.style.display = 'none';
      }
    }
    if (inKingdom) {
      this.targetSelRing.visible = false;
      this.buildGhostGroup.visible = false;
      this.kingdomScene.group.visible = true;
      this.kingdomScene.update(dt, this.time, tm.emissiveBoost, castleShieldActive);
    } else {
      this.kingdomScene.group.visible = false;
      if (
        Math.abs(this.camTarget.x - (this.localOriginX + LOCAL_CANVAS_TILES / 2)) > RECENTER_MARGIN ||
        Math.abs(this.camTarget.z - (this.localOriginY + LOCAL_CANVAS_TILES / 2)) > RECENTER_MARGIN
      ) {
        this.redrawLocalGround(this.camTarget.x, this.camTarget.z);
      }
      this.updateActiveChunks();
      this.shadowRefresh -= dt;
      if (this.shadowRefresh <= 0) {
        this.shadowRefresh = .20;
        const anchors:GroundAnchor[]=[];
        const visible = (x:number,z:number) => Math.abs(x-this.camTarget.x)<44 && Math.abs(z-this.camTarget.z)<44;
        for(const b of this.buildings) if(visible(b.x,b.z)) anchors.push({x:b.x,z:b.z,rx:Math.max(.62,b.size*.63),rz:Math.max(.62,b.size*.63)});
        for(const m of this.monsters) if(visible(m.x,m.z)) {const r=MONSTER_TYPES[m.type].scale*(m.flying?.82:.5);anchors.push({x:m.x,z:m.z,rx:r,rz:r*.8});}
        for(const tr of this.troops) if(tr.mesh.visible && visible(tr.x,tr.z)) anchors.push({x:tr.x,z:tr.z,rx:tr.type==='thakuri'?.58:.34,rz:tr.type==='thakuri'?.82:.34});
        for(const sq of this.squads) if(sq.escortGroup && visible(sq.anchorX,sq.anchorZ)){
          for(const e of sq.escortEntries){
            const pos=this.slotToWorld(sq.anchorX,sq.anchorZ,sq.heading,e.mesh.position.x,e.mesh.position.z);
            anchors.push({x:pos.x,z:pos.z,rx:e.type==='thakuri'?.53:.29,rz:e.type==='thakuri'?.72:.29});
          }
          const pos=this.slotToWorld(sq.anchorX,sq.anchorZ,sq.heading,0,-.82);
          anchors.push({x:pos.x,z:pos.z,rx:.72,rz:1.0});
        }
        for(const ch of this.loadedChunks.values()) for(const r of ch.resources) if(anchors.length<512 && visible(r.tx+.5,r.ty+.5)) {
          const wide=r.kind==='oak'||r.kind==='pine'||r.kind==='snowpine'; anchors.push({x:r.tx+.5,z:r.ty+.5,rx:wide?.71:.50,rz:wide?.62:.45});
        }
        this.worldShadows.setAnchors(anchors);
      }
    }
    this.meadow.mesh.visible=!inKingdom && this.camDist<44;
    if(this.meadow.mesh.visible){
      this.meadow.update(this.time);
      this.meadowRefresh-=dt;
      if(this.meadowRefresh<=0){
        this.meadowRefresh=1.0;
        const limit=this.isSoftwareGl||this.graphicsQuality==='low'?150:this.graphicsQuality==='medium'?300:430;
        this.meadow.populate(this.camTarget.x,this.camTarget.z,this.seed,limit,(x,z)=>{
          const tile=this.getTile(x,z);
          return (tile===TileType.GRASS||tile===TileType.FOREST)&&!this.occupiedTiles.has(`${x},${z}`)&&!this.getResourceAt(x,z);
        });
      }
    }
    this.updateKingdomLabels();

    // Order marker ring fade
    if (this.orderRingTimer > 0) {
      this.orderRingTimer = Math.max(0, this.orderRingTimer - dt);
      const t = this.orderRingTimer / 0.55;
      (this.orderRing.material as THREE.MeshBasicMaterial).opacity = t * 0.9;
      this.orderRing.scale.setScalar(1 + (1 - t) * 0.65);
    } else {
      (this.orderRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Static target selection halo beneath selected monster, resource, or shrine
    if (this.selected?.kind === 'world_landmark') {
      const selLmId = this.selected.landmarkId;
      const lm = this.worldLandmarkDefs.find((d) => d.id === selLmId);
      if (lm) {
        this.targetSelRing.visible = true;
        this.targetSelRing.position.set(lm.tx + 0.5, 0.07, lm.ty + 0.5);
        this.targetSelRing.scale.setScalar(lm.tier === 'congress' ? 5.6 : lm.tier === 'A' ? 3.1 : 2.5);
        (this.targetSelRing.material as THREE.MeshBasicMaterial).color.setHex(lm.colorNum);
      }
    } else if (this.selected?.kind === 'monster') {
      const sm = this.selected.ref;
      this.targetSelRing.visible = true;
      this.targetSelRing.position.set(sm.x, 0.06, sm.z);
      const sc = MONSTER_TYPES[sm.type].scale;
      this.targetSelRing.scale.setScalar(sc);
      (this.targetSelRing.material as THREE.MeshBasicMaterial).color.setHex(0xf87171);
    } else if (this.selected?.kind === 'resource') {
      const sr = this.selected.ref;
      this.targetSelRing.visible = true;
      this.targetSelRing.position.set(sr.tx + 0.5, 0.06, sr.ty + 0.5);
      this.targetSelRing.scale.setScalar(0.95);
      (this.targetSelRing.material as THREE.MeshBasicMaterial).color.setHex(0x34d399);
    } else {
      this.targetSelRing.visible = false;
    }

    // Weather particles
    if (this.weatherPoints && this.weatherVelocities) {
      const attr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.weatherVelocities.length; i++) {
        let y = attr.getY(i) - this.weatherVelocities[i] * dt;
        let x = attr.getX(i) + (this.weather === 'snow' ? Math.sin(this.time + i) * 0.9 * dt : 1.5 * dt);
        if (y < 0) y = 24;
        if (x > 30) x = -30;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;
      this.weatherPoints.position.set(this.camTarget.x, 0, this.camTarget.z);
    }

    // 2. Passive resource production & Storage House vault surplus
    (Object.entries(this.rates) as Array<[ResourceKey, number]>).forEach(([k, v]) => {
      this.res[k] += v * dt;
    });
    const vaultCap = Math.max(400, this.getTotalCitadelLevels() * 300);
    if (this.vaultBonus < vaultCap) {
      const vaultRate = Math.max(0.35, (this.rates.gold || 0) * 0.14);
      this.vaultBonus = Math.min(vaultCap, this.vaultBonus + vaultRate * dt);
    }
    const bellActive = Date.now() < this.bellBuffUntil;

    // 2b. Timed troop training & building upgrade queues
    if (this.trainingQueue.length > 0 || this.upgradeJobs.length > 0) {
      this.processTimedJobs();
    }

    // 3. Buildings animation, shrine aura & tower defense
    for (const b of this.buildings) {
      if (b.popAnim > 0) {
        b.popAnim = Math.max(0, b.popAnim - dt * 4.2);
        b.mesh.scale.setScalar(1 + Math.sin(b.popAnim * Math.PI) * 0.16 + (b.level - 1) * 0.06);
      }
      const spinner = b.mesh.userData.spinner as THREE.Object3D | undefined;
      if (spinner) {
        if (spinner.userData.spinX) spinner.rotation.x += dt * 4.2;
        else spinner.rotation.z += dt * 2.1;
      }
      const floater = b.mesh.userData.floater as THREE.Object3D | undefined;
      if (floater) {
        const baseY = (b.mesh.userData.floaterBaseY as number) || 1.9;
        floater.rotation.y += dt * 1.6;
        floater.position.y = baseY + Math.sin(this.time * 2.8 + b.id) * 0.12;
      }
      const waveFlags = b.mesh.userData.waveFlags as WaveFlagEntry[] | undefined;
      if (waveFlags && waveFlags.length > 0) {
        animateWaveFlags(waveFlags, this.time + b.id * 0.4, 4.6);
      } else {
        const flags = b.mesh.userData.flags as THREE.Mesh[] | undefined;
        if (flags) {
          flags.forEach((f) => { f.rotation.y = Math.sin(this.time * 4.5 + b.id) * 0.25; });
        }
      }
      const gateDoors = b.mesh.userData.gateDoors as
        | { leftPivot: THREE.Group; rightPivot: THREE.Group; openness: number }
        | undefined;
      if (gateDoors && !b.isEnemy) {
        const pts = computeCitadelGatePoints(b.x, b.z, b.size, CASTLE_ROTATION_RAD);
        let doorNeeded = false;
        for (const sq of this.squads) {
          if (Math.hypot(sq.anchorX - pts.apronX, sq.anchorZ - pts.apronZ) <= 5.2 ||
              Math.hypot(sq.anchorX - pts.thresholdX, sq.anchorZ - pts.thresholdZ) <= 3.2) {
            doorNeeded = true;
            break;
          }
        }
        if (!doorNeeded) {
          for (const tr of this.troops) {
            if (Math.hypot(tr.x - pts.apronX, tr.z - pts.apronZ) <= 4.0) {
              doorNeeded = true;
              break;
            }
          }
        }
        if (!doorNeeded && this.gateSpawnQueue.length > 0) doorNeeded = true;
        gateDoors.openness = THREE.MathUtils.damp(gateDoors.openness, doorNeeded ? 1 : 0, doorNeeded ? 7 : 4.5, dt);
        gateDoors.leftPivot.rotation.y = gateDoors.openness * 1.42;
        gateDoors.rightPivot.rotation.y = -gateDoors.openness * 1.42;
      }

      const def = BUILDINGS[b.type];
      if (!b.isEnemy && def.range && def.dmg && def.fireRate) {
        b.cooldown -= dt;
        if (b.cooldown <= 0) {
          let target: MonsterEntity | null = null;
          let best = def.range;
          for (const m of this.monsters) {
            const d = Math.hypot(m.x - b.x, m.z - b.z);
            if (d < best) { best = d; target = m; }
          }
          if (target) {
            const pKind = def.projectile || 'arrow';
            const launchY = b.type === 'citadel' ? 3.2 : 1.9;
            const dmg = Math.floor(def.dmg * (1 + (b.level - 1) * 0.45));
            this.spawnProjectile(b.x, launchY, b.z, target, dmg, pKind);
            if (pKind === 'arrow') sfx.arrow({ x: b.x, z: b.z });
            else sfx.magic({ x: b.x, z: b.z });
            b.cooldown = def.fireRate * (bellActive ? 0.82 : 1);
          }
        }
      }
      // Blue Shrine heals nearby friendly troops gently
      if (!b.isEnemy && def.auraRadius) {
        for (const tr of this.troops) {
          if (tr.hp < tr.maxHp && Math.hypot(tr.x - b.x, tr.z - b.z) <= def.auraRadius) {
            tr.hp = Math.min(tr.maxHp, tr.hp + 3.2 * dt);
          }
        }
      }
    }

    // 4. Resource shake / directional tree chop sway recovery
    for (const ch of this.loadedChunks.values()) {
      for (const r of ch.resources) {
        if (r.shake > 0) {
          r.shake = Math.max(0, r.shake - dt);
          if (this.isTreeResource(r)) {
            const p = r.shake / 0.34;
            const env = Math.min(1, p) * (r.chopStrength ?? 0.85);
            // Whip away from the axe cut and spring back smoothly like real timber.
            const swing = Math.sin(r.shake * 32) * 0.16 * env + 0.08 * env * Math.sin(p * Math.PI);
            const dx = r.chopDirX ?? 1;
            const dz = r.chopDirZ ?? 0;
            r.mesh.rotation.x = dz * swing;
            r.mesh.rotation.z = -dx * swing;
          } else {
            r.mesh.rotation.z = Math.sin(r.shake * 48) * 0.14;
          }
        } else if (r.mesh.rotation.z !== 0 || r.mesh.rotation.x !== 0) {
          r.mesh.rotation.z = 0;
          r.mesh.rotation.x = 0;
        }
      }
    }

    // 4b. Process Castle Gate Emergence Queue (troops stream out of the Citadel gatehouse!)
    for (let i = this.gateSpawnQueue.length - 1; i >= 0; i--) {
      const q = this.gateSpawnQueue[i];
      q.delay -= dt;
      if (q.delay > 0) continue;
      this.gateSpawnQueue.splice(i, 1);

      // Verify target still exists; if not, refund cleanly inside the castle garrison
      let valid = true;
      if (q.order.kind === 'attack') {
        const mid = q.order.monsterId;
        valid = this.monsters.some((mm) => mm.id === mid && mm.hp > 0);
      } else if (q.order.kind === 'gather') {
        const node = this.getResourceAt(q.order.tx, q.order.ty);
        valid = !!node && node.remaining > 0;
      }
      if (!valid) {
        this.garrison[q.type]++;
        continue;
      }

      const sx = q.gateX + q.laneOffset;
      const sz = q.gateZ;
      const tr = this.spawnTroop(q.type, sx, sz, null);
      tr.homeX = q.gateX;
      tr.homeZ = q.gateZ;
      tr.order = q.order;
      tr.mesh.rotation.y = 0; // face south out of the gate initially
    }

    // 4c. Update Synchronized Squad Formations (all members march together in grid position at Infantry speed)
    const syncedBaseSpeed = TROOP_TYPES.magar.speed * (bellActive ? 1.2 : 1);
    const squadById = new Map<number, SquadEntity>();
    const troopById = new Map<number, TroopEntity>();
    for (const tr of this.troops) troopById.set(tr.id, tr);

    for (let i = this.squads.length - 1; i >= 0; i--) {
      const sq = this.squads[i];
      const members: TroopEntity[] = [];
      for (const id of sq.memberIds) {
        const t = troopById.get(id);
        if (t && t.squadId === sq.id) members.push(t);
      }
      if (members.length === 0) {
        this.disposeSquadVisuals(sq);
        this.squads.splice(i, 1);
        continue;
      }
      const prevLen = sq.memberIds.length;
      sq.memberIds = members.map((m) => m.id);
      if (!sq.isGatherConvoy && prevLen !== sq.memberIds.length) {
        sq.visualRepIds = this.selectSquadVisualRepIds(members, 12);
        this.assignGridSlots(members, sq.visualRepIds);
      }
      squadById.set(sq.id, sq);

      let destX = sq.anchorX;
      let destZ = sq.anchorZ;
      let routeColor = 0x5eead4;
      let stopDist = 0.25;
      let ignoreBuilding: BuildingEntity | undefined;

      const beginSquadReturn = (colorOverride?: number) => {
        let ax = 0; let az = 0;
        for (const tr of members) { ax += tr.x; az += tr.z; }
        sq.anchorX = ax / members.length;
        sq.anchorZ = az / members.length;
        this.assignGridSlots(members, sq.isGatherConvoy ? undefined : sq.visualRepIds);
        const gatePts = this.getNearestCitadelGatePoints(sq.anchorX, sq.anchorZ);
        sq.gateTarget = gatePts;
        sq.returnStage = 'apron';
        sq.order = { kind: 'return' };
        sq.heading = Math.atan2(gatePts.apronX - sq.anchorX, gatePts.apronZ - sq.anchorZ);
        sq.advancing = true;
        sq.combatSyncTimer = 0;
        sq.settleTimer = 0;
        sq.nav.waypoints = [];
        resetNavProgress(sq.nav, sq.anchorX, sq.anchorZ);
        for (const tr of members) {
          tr.order = { kind: 'return' };
          tr.pendingAtk = null;
          tr.nav.waypoints = [];
          resetNavProgress(tr.nav, tr.x, tr.z);
        }
        destX = gatePts.apronX;
        destZ = gatePts.apronZ;
        routeColor = colorOverride ?? (members.some((m2) => m2.carryAmount > 0) ? 0xfbbf24 : 0x5eead4);
        stopDist = 0.65;
      };

      if (sq.order.kind === 'attack') {
        const mid = sq.order.monsterId;
        const m = this.monsters.find((mm) => mm.id === mid && mm.hp > 0);
        if (!m) {
          beginSquadReturn();
        } else {
          destX = m.x;
          destZ = m.z;
          routeColor = 0xf87171;
          // Close-range combat engagement so Limbu archers & melee halt together inside 2–3 tiles
          stopDist = sq.advancing ? 2.15 : 2.95;
        }
      } else if (sq.order.kind === 'gather') {
        const r = this.getResourceAt(sq.order.tx, sq.order.ty);
        const allFull = members.every((tr) => tr.carryAmount >= tr.carryCapacity - 0.05);
        if (!r || r.remaining <= 0 || allFull) {
          beginSquadReturn();
        } else {
          destX = r.tx + 0.5;
          destZ = r.ty + 0.5;
          routeColor = 0x34d399;
          stopDist = 1.65;
        }
      } else if (sq.order.kind === 'move') {
        destX = sq.order.x;
        destZ = sq.order.z;
        routeColor = 0x5eead4;
        stopDist = 0.25;
      } else if (sq.order.kind === 'capture') {
        const lid = sq.order.landmarkId;
        const ld = this.worldLandmarkDefs.find((dd) => dd.id === lid);
        const ls = this.worldLandmarkStates[lid];
        if (!ld || !ls || ls.owner === 'player') {
          beginSquadReturn(0xfacc15);
        } else {
          destX = ld.tx + 0.5;
          destZ = ld.ty + 0.5;
          routeColor = ld.colorNum;
          stopDist = ld.tier === 'congress' ? 5.0 : 3.1;
        }
      } else if (sq.order.kind === 'return') {
        if (!sq.gateTarget) {
          sq.gateTarget = this.getNearestCitadelGatePoints(sq.anchorX, sq.anchorZ);
        }
        const gatePts = sq.gateTarget;
        routeColor = members.some((m2) => m2.carryAmount > 0) ? 0xfbbf24 : 0x5eead4;
        if (sq.returnStage === 'apron') {
          destX = gatePts.apronX;
          destZ = gatePts.apronZ;
          stopDist = 0.72;
          if (Math.hypot(destX - sq.anchorX, destZ - sq.anchorZ) <= stopDist) {
            // Stage 2: march straight through the open double doors into the gate interior!
            sq.returnStage = 'interior';
            sq.nav.waypoints = [];
            resetNavProgress(sq.nav, sq.anchorX, sq.anchorZ);
            destX = gatePts.interiorX;
            destZ = gatePts.interiorZ;
            ignoreBuilding = gatePts.building ?? undefined;
            stopDist = 0.25;
          }
        } else {
          destX = gatePts.interiorX;
          destZ = gatePts.interiorZ;
          ignoreBuilding = gatePts.building ?? undefined;
          stopDist = 0.25;
        }
      }

      const dDest = Math.hypot(destX - sq.anchorX, destZ - sq.anchorZ);
      const terrainMult = BIOME_INFO[this.getTile(Math.floor(sq.anchorX), Math.floor(sq.anchorZ))].speedMult || 1;
      const sqSpeed = syncedBaseSpeed * terrainMult;

      if (dDest > stopDist) {
        sq.advancing = true;
        sq.settleTimer = 0;
        sq.combatSyncTimer = 0;
        const steer =
          sq.order.kind === 'return' && sq.returnStage === 'interior'
            ? { x: destX, z: destZ }
            : this.followNavWaypoint(sq.nav, sq.anchorX, sq.anchorZ, destX, destZ, ignoreBuilding, false);
        const sdx = steer.x - sq.anchorX;
        const sdz = steer.z - sq.anchorZ;
        const sdist = Math.hypot(sdx, sdz) || 1;
        const dirX = sdx / sdist;
        const dirZ = sdz / sdist;
        const step = Math.min(dDest, sqSpeed * dt);
        const sgn = sq.nav.detourSign;
        const angles = [0, 0.45 * sgn, -0.45 * sgn, 0.95 * sgn, -0.95 * sgn, 1.45 * sgn, -1.45 * sgn, 2.0 * sgn, -2.0 * sgn];
        let movedDirX = dirX;
        let movedDirZ = dirZ;
        let stepped = false;
        for (const a of angles) {
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const sx = dirX * cos - dirZ * sin;
          const sz = dirX * sin + dirZ * cos;
          const nx = sq.anchorX + sx * step;
          const nz = sq.anchorZ + sz * step;
          if (!this.isPositionBlocked(nx, nz, ignoreBuilding)) {
            sq.anchorX = nx;
            sq.anchorZ = nz;
            movedDirX = sx;
            movedDirZ = sz;
            stepped = true;
            break;
          }
        }
        if (sq.order.kind === 'return' && sq.returnStage === 'interior' && !stepped) {
          // Guide straight inward through the hollow gate passage along the gate axis
          sq.anchorX += dirX * step;
          sq.anchorZ += dirZ * step;
          movedDirX = dirX;
          movedDirZ = dirZ;
        }
        // Stuck watchdog: automatically recompute a fresh A* detour around newly placed/concave obstacles
        if (
          !(sq.order.kind === 'return' && sq.returnStage === 'interior') &&
          tickStuckWatchdog(sq.nav, sq.anchorX, sq.anchorZ, dt)
        ) {
          this.followNavWaypoint(sq.nav, sq.anchorX, sq.anchorZ, destX, destZ, ignoreBuilding, true);
        }
        if (sq.order.kind === 'return' && sq.returnStage === 'interior' && sq.gateTarget) {
          // Align formation squarely with the open doorway axis
          sq.heading = this.dampAngle(sq.heading, Math.atan2(-sq.gateTarget.axisX, -sq.gateTarget.axisZ), 12, dt);
        } else {
          sq.heading = this.dampAngle(sq.heading, Math.atan2(movedDirX, movedDirZ), 8, dt);
        }
        sq.phase += step * Math.PI * 2 / MOTION.magar.stride;
        const etaSec = Math.max(1, Math.ceil(Math.max(0, dDest - stopDist * 0.5) / Math.max(0.5, sqSpeed)));
        this.updateSquadRouteLine(sq, destX, destZ, routeColor, etaSec);
      } else {
        sq.advancing = false;
        this.clearSquadRouteLine(sq);
        if (sq.order.kind === 'attack' || sq.order.kind === 'capture') {
          sq.heading = this.dampAngle(sq.heading, Math.atan2(destX - sq.anchorX, destZ - sq.anchorZ), 10, dt);
          sq.combatSyncTimer = Math.max(0, sq.combatSyncTimer - dt);
        }
        if (sq.order.kind === 'return' && sq.returnStage === 'interior') {
          // Squad crossed deep inside the open Citadel archway — absorb remaining members & unload cargo
          for (const tr of [...members]) {
            this.returnTroopToGarrison(tr);
          }
        } else if (sq.order.kind === 'move') {
          sq.settleTimer += dt;
          // Hold formation once settled or after a short grace timer so one displaced troop never freezes the squad
          const allSettled =
            sq.settleTimer >= 0.85 ||
            members.every((tr) => {
              const slot = this.slotToWorld(sq.anchorX, sq.anchorZ, sq.heading, tr.formLocalX, tr.formLocalZ);
              return Math.hypot(slot.x - tr.x, slot.z - tr.z) < 0.35;
            });
          if (allSettled) {
            this.disposeSquadVisuals(sq);
            for (const tr of members) {
              tr.order = { kind: 'idle' };
              tr.squadId = null;
              tr.mesh.visible = true;
            }
            this.squads.splice(i, 1);
            squadById.delete(sq.id);
          }
        }
      }

      // Synchronized close-range attack pulse: whole squad releases volleys & melee swings together
      if (!sq.advancing && (sq.order.kind === 'attack' || sq.order.kind === 'capture') && sq.combatSyncTimer <= 0) {
        const targetObj =
          sq.order.kind === 'attack'
            ? ({ kind: 'monster' as const, id: sq.order.monsterId })
            : ({ kind: 'landmark' as const, id: sq.order.landmarkId });
        const readyToSwing = members.filter((tr) => {
          if (tr.pendingAtk || tr.atkCooldown > 0) return false;
          if (sq.order.kind === 'attack') {
            const m = this.monsters.find((mm) => mm.id === (sq.order as { kind: 'attack'; monsterId: number }).monsterId);
            return !!m && Math.hypot(m.x - tr.x, m.z - tr.z) <= tr.range + 0.45;
          }
          const ld = this.worldLandmarkDefs.find((dd) => dd.id === (sq.order as { kind: 'capture'; landmarkId: string }).landmarkId);
          return !!ld && Math.hypot(ld.tx + 0.5 - tr.x, ld.ty + 0.5 - tr.z) <= this.landmarkReach(ld.id, tr.type);
        });
        if (readyToSwing.length > 0) {
          for (const tr of readyToSwing) this.startTroopAttack(tr, targetObj);
          sq.combatSyncTimer = 0.85;
        }
      }

      // Absorb individual squad members as soon as they march through the open gate threshold
      if (sq.order.kind === 'return' && sq.returnStage === 'interior' && sq.gateTarget) {
        for (const tr of [...members]) {
          if (isPastGateThreshold(tr.x, tr.z, sq.gateTarget, 0.08)) {
            this.returnTroopToGarrison(tr);
          }
        }
      }

      // Sync 4 Cavalry + 4 Infantry + 4 Archers & animated Wooden Resource Cart convoy
      if (sq.isGatherConvoy && sq.escortGroup) {
        const insideGate =
          sq.order.kind === 'return' &&
          sq.returnStage === 'interior' &&
          !!sq.gateTarget &&
          isPastGateThreshold(sq.anchorX, sq.anchorZ, sq.gateTarget, -0.05);
        sq.escortGroup.visible = !insideGate;
        sq.escortGroup.position.set(sq.anchorX, 0, sq.anchorZ);
        sq.escortGroup.rotation.y = sq.heading;
        const shouldLoad = sq.order.kind === 'return' && members.some((m) => m.carryAmount > 0);
        if (shouldLoad !== sq.cartCargoLoaded && sq.cartCargoGroup) {
          this.populateCartCargo(sq.cartCargoGroup, sq.convoyResType, shouldLoad);
          sq.cartCargoLoaded = shouldLoad;
        }
        if (sq.advancing) {
          sq.cartWheelAngle += (sqSpeed * dt) / 0.36;
        }
        for (const w of sq.cartWheels) w.rotation.x = sq.cartWheelAngle;
        if (sq.cartBody) {
          sq.cartBody.position.y = sq.advancing ? 0.42 + Math.abs(Math.sin(sq.phase * 0.7)) * 0.045 : 0.42;
          sq.cartBody.rotation.z = sq.advancing ? Math.sin(sq.phase * 0.45) * 0.025 : 0;
        }
        const escortGathering = sq.order.kind === 'gather' && !sq.advancing;
        const dx = destX - sq.anchorX;
        const dz = destZ - sq.anchorZ;
        const localTargetX = dx * Math.cos(sq.heading) - dz * Math.sin(sq.heading);
        const localTargetZ = dx * Math.sin(sq.heading) + dz * Math.cos(sq.heading);
        const totalWorkers = sq.escortEntries.length;
        for (let ei = 0; ei < totalWorkers; ei++) {
          const ent = sq.escortEntries[ei];
          // ALL 12 troops (Magar Infantry, Limbu Archers, AND Thakuri Cavalry) move tight into the resource & mine together!
          const goal = escortGathering
            ? workerPosition(ei, totalWorkers, localTargetX, localTargetZ)
            : { x: ent.localX, z: ent.localZ, yaw: 0 };
          const distance = Math.hypot(goal.x - ent.mesh.position.x, goal.z - ent.mesh.position.z);
          const prevX = ent.mesh.position.x;
          const prevZ = ent.mesh.position.z;
          ent.mesh.position.x = THREE.MathUtils.damp(ent.mesh.position.x, goal.x, 8.5, dt);
          ent.mesh.position.z = THREE.MathUtils.damp(ent.mesh.position.z, goal.z, 8.5, dt);
          ent.mesh.rotation.y = this.dampAngle(ent.mesh.rotation.y, goal.yaw, 11, dt);
          const moving = sq.advancing || distance > 0.22;
          const state = escortGathering && !moving ? 'mine' : moving ? 'walk' : 'idle';
          ent.walkPhase = travelPhase(ent.walkPhase ?? 0, Math.hypot(ent.mesh.position.x - prevX, ent.mesh.position.z - prevZ), MOTION[ent.type].stride);
          const opts = {
            strideAngle: sq.advancing ? sq.phase + ent.phase * 0.35 : ent.walkPhase,
            mineProgress: (this.time * 0.72 + ent.phase * 0.17) % 1,
            enableSlashVfx: false,
            enableArrowVfx: false,
          };
          let impact = false;
          if (ent.type === 'magar') {
            const rig = ent.mesh.userData.magarRig as MagarRigRefs | undefined;
            if (rig) impact = updateMagarRigPose(rig, state, this.time + ent.phase, dt, opts).mineImpactTriggered;
          } else if (ent.type === 'limbu') {
            const rig = ent.mesh.userData.limbuRig as LimbuRigRefs | undefined;
            if (rig) impact = updateLimbuRigPose(rig, state, this.time + ent.phase, dt, opts).mineImpactTriggered;
          } else {
            const rig = ent.mesh.userData.thakuriRig as ThakuriRigRefs | undefined;
            if (rig) impact = updateThakuriRigPose(rig, state, this.time + ent.phase, dt, opts).mineImpactTriggered;
          }
          if (impact && !inKingdom && this.time - this.lastGatherSfxAt > 0.24) {
            this.lastGatherSfxAt = this.time;
            const res = sq.convoyResType ?? 'stone';
            this.spawnBurst(destX, 0.35, destZ, res === 'gold' ? 0xd8b562 : res === 'crystal' ? 0x8cd4ea : res === 'wood' ? 0x9b7950 : res === 'food' ? 0xbda86e : 0xb7afa2, 5);
            if (res === 'food' || res === 'wood') sfx.chop(res, { x: destX, z: destZ }); else sfx.mine(res, { x: destX, z: destZ });
          }
        }
      }
    }

    // 5. Troop AI (synchronized grid marching at Infantry speed, articulated stride/combat, gather/return inside castle)
    let marchCount = 0;
    let marchInfantry = false;
    let marchCavalry = false;
    let marchSumX = 0;
    let marchSumZ = 0;
    let combatCount = 0;
    if(!inKingdom)for(const sq of this.squads)if(sq.isGatherConvoy&&sq.advancing){
      marchCount+=sq.escortEntries.length;marchSumX+=sq.anchorX*sq.escortEntries.length;marchSumZ+=sq.anchorZ*sq.escortEntries.length;
      marchInfantry=true;marchCavalry=true;
    }
    for (let i = this.troops.length - 1; i >= 0; i--) {
      const tr = this.troops[i];
      const sq = tr.squadId !== null ? squadById.get(tr.squadId) || null : null;
      const terrainMult = BIOME_INFO[this.getTile(Math.floor(tr.x), Math.floor(tr.z))].speedMult || 1;
      const effSpeed = sq ? syncedBaseSpeed * (BIOME_INFO[this.getTile(Math.floor(sq.anchorX), Math.floor(sq.anchorZ))].speedMult || 1) : tr.speed * terrainMult;
      const startX=tr.x,startZ=tr.z;
      const isVisRep=!sq || (!sq.isGatherConvoy&&sq.visualRepIds.has(tr.id));
      let moving = false;
      let gatheringNow = false;
      let gatherTargetPos: { x: number; z: number; resType: ResourceKey } | null = null;
      let inFormationStride = false;
      // Advance once. The pose and damage below consume the very same contact event.
      tr.atkCooldown=Math.max(0,tr.atkCooldown-dt);
      const action=tr.pendingAtk;
      const attackFrame=action?advanceAttack(action,dt):null;
      if(action)combatCount++;
      const locked=!!action&&!attackFrame?.done;
      if(locked){
        const aim=this.getCombatVolume(action.target,{x:tr.x,y:.9,z:tr.z});
        if(aim){
          tr.mesh.rotation.y=Math.atan2(aim.center.x-tr.x,aim.center.z-tr.z);
        }
      } else if (sq && tr.order.kind === 'return') {
        const gatePts = sq.gateTarget ?? this.getNearestCitadelGatePoints(tr.x, tr.z);
        const insideStage = sq.returnStage === 'interior';
        if (insideStage && isPastGateThreshold(tr.x, tr.z, gatePts, 0.08)) {
          this.returnTroopToGarrison(tr);
          continue;
        }
        const slot = this.slotToWorld(sq.anchorX, sq.anchorZ, sq.heading, tr.formLocalX, tr.formLocalZ);
        const goalX = insideStage ? gatePts.interiorX : slot.x;
        const goalZ = insideStage ? gatePts.interiorZ : slot.z;
        const slotDist = Math.hypot(goalX - tr.x, goalZ - tr.z);
        if (slotDist > 0.08) {
          const moveSpeed = slotDist > 0.9 ? effSpeed * 1.2 : effSpeed;
          const steer = insideStage
            ? { x: goalX, z: goalZ }
            : this.followNavWaypoint(tr.nav, tr.x, tr.z, goalX, goalZ, gatePts.building ?? undefined);
          moving = this.moveWithAvoidance(
            tr,
            steer.x,
            steer.z,
            moveSpeed,
            dt,
            false,
            gatePts.building ?? undefined,
          );
          if (moving && slotDist < 0.85) {
            tr.mesh.rotation.y = this.dampAngle(tr.mesh.rotation.y, sq.heading, 12, dt);
          }
          if (!insideStage && tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
            this.followNavWaypoint(tr.nav, tr.x, tr.z, goalX, goalZ, gatePts.building ?? undefined, true);
          }
          inFormationStride = true;
        } else {
          tr.mesh.rotation.y = this.dampAngle(tr.mesh.rotation.y, sq.heading, 12, dt);
          moving = sq.advancing;
          inFormationStride = sq.advancing;
        }
      } else if (sq && (tr.order.kind === 'move' || (sq.advancing && (tr.order.kind === 'attack' || tr.order.kind === 'gather' || tr.order.kind === 'capture')))) {
        // Hold exact rotated grid slot inside the marching squad at synchronized Infantry speed; NO shooting from afar while advancing!
        const slot = this.slotToWorld(sq.anchorX, sq.anchorZ, sq.heading, tr.formLocalX, tr.formLocalZ);
        const slotDist = Math.hypot(slot.x - tr.x, slot.z - tr.z);
        if (slotDist > 0.08) {
          const moveSpeed = slotDist > 0.95 ? effSpeed * 1.22 : effSpeed;
          const steer = slotDist > 1.8 ? this.followNavWaypoint(tr.nav, tr.x, tr.z, slot.x, slot.z) : slot;
          moving = this.moveWithAvoidance(tr, steer.x, steer.z, moveSpeed, dt);
          if (moving && slotDist < 0.85) {
            tr.mesh.rotation.y = this.dampAngle(tr.mesh.rotation.y, sq.heading, 12, dt);
          }
          if (tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
            this.followNavWaypoint(tr.nav, tr.x, tr.z, slot.x, slot.z, undefined, true);
          }
          inFormationStride = true;
        } else {
          tr.mesh.rotation.y = this.dampAngle(tr.mesh.rotation.y, sq.heading, 12, dt);
          moving = sq.advancing;
          inFormationStride = sq.advancing;
        }
      } else if (tr.order.kind === 'move') {
        const d = Math.hypot(tr.order.x - tr.x, tr.order.z - tr.z);
        if (d > 0.35) {
          const steer = this.followNavWaypoint(tr.nav, tr.x, tr.z, tr.order.x, tr.order.z);
          moving = this.moveWithAvoidance(tr, steer.x, steer.z, effSpeed, dt);
          if (tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
            this.followNavWaypoint(tr.nav, tr.x, tr.z, tr.order.x, tr.order.z, undefined, true);
          }
          this.updateTroopRouteLine(tr, tr.order.x, tr.order.z, 0x5eead4);
        } else {
          tr.order = { kind: 'idle' };
          this.clearRouteLine(tr);
        }
      } else if (tr.order.kind === 'attack') {
        const m = this.monsters.find((mm) => mm.id === (tr.order as { kind: 'attack'; monsterId: number }).monsterId);
        if (!m) {
          tr.order = { kind: 'return' };
        } else {
          if (!sq) this.updateTroopRouteLine(tr, m.x, m.z, 0xf87171);
          const fanAng = (tr.id * 2.39996) % (Math.PI * 2);
          const fanRad = tr.type === 'limbu' ? 1.55 : 0.78;
          const goalX = m.x + Math.cos(fanAng) * fanRad;
          const goalZ = m.z + Math.sin(fanAng) * fanRad;
          const d = Math.hypot(m.x - tr.x, m.z - tr.z);
          if (d > tr.range + 0.35) {
            const steer = this.followNavWaypoint(tr.nav, tr.x, tr.z, goalX, goalZ);
            moving = this.moveWithAvoidance(tr, steer.x, steer.z, effSpeed, dt);
            if (tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
              this.followNavWaypoint(tr.nav, tr.x, tr.z, goalX, goalZ, undefined, true);
            }
          } else {
            tr.mesh.rotation.y = Math.atan2(m.x - tr.x, m.z - tr.z);
            // Squad-coordinated attacks fire from the squad volley sync; solo troops strike on cooldown
            if (!sq) this.startTroopAttack(tr, { kind: 'monster', id: m.id });
          }
        }
      } else if (tr.order.kind === 'gather') {
        const gOrder = tr.order;
        const r = this.getResourceAt(gOrder.tx, gOrder.ty);
        if (!r || r.remaining <= 0) {
          tr.order = { kind: 'return' };
        } else {
          const rx = r.tx + 0.5;
          const rz = r.ty + 0.5;
          const fanAng = (tr.id * 2.39996) % (Math.PI * 2);
          const goalX = rx + Math.cos(fanAng) * 0.52;
          const goalZ = rz + Math.sin(fanAng) * 0.52;
          if (!sq) this.updateTroopRouteLine(tr, rx, rz, 0x34d399);
          const d = Math.hypot(rx - tr.x, rz - tr.z);
          if (tr.carryAmount >= tr.carryCapacity - 0.05) {
            if (!sq) tr.order = { kind: 'return' };
          } else if (d > 1.15) {
            const steer = this.followNavWaypoint(tr.nav, tr.x, tr.z, goalX, goalZ);
            moving = this.moveWithAvoidance(tr, steer.x, steer.z, effSpeed, dt);
            if (tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
              this.followNavWaypoint(tr.nav, tr.x, tr.z, goalX, goalZ, undefined, true);
            }
          } else {
            gatheringNow = true;
            gatherTargetPos = { x: rx, z: rz, resType: r.resType };
            tr.mesh.rotation.y = Math.atan2(rx - tr.x, rz - tr.z);
            const take = Math.min(r.remaining, tr.carryCapacity - tr.carryAmount, tr.gatherRate * dt);
            r.remaining -= take;
            const dx = rx - tr.x;
            const dz = rz - tr.z;
            const dl = Math.hypot(dx, dz) || 1;
            r.chopDirX = dx / dl;
            r.chopDirZ = dz / dl;
            if (this.isTreeResource(r)) {
              if (r.shake <= 0.04) {
                r.shake = 0.24;
                r.chopStrength = 0.78;
              }
            } else {
              r.shake = 0.08;
            }
            tr.carryAmount += take;
            tr.carryType = r.resType;

            if (r.remaining <= 0) this.removeResource(r, false, tr.x, tr.z);
            if (!sq && (tr.carryAmount >= tr.carryCapacity - 0.05 || r.remaining <= 0)) {
              tr.order = { kind: 'return' };
            }
          }
        }
      } else if (tr.order.kind === 'capture') {
        const lid = tr.order.landmarkId;
        const ld = this.worldLandmarkDefs.find((dd) => dd.id === lid);
        const ls = this.worldLandmarkStates[lid];
        if (!ld || !ls || ls.owner === 'player') {
          tr.order = { kind: 'return' };
        } else {
          const lx = ld.tx + 0.5;
          const lz = ld.ty + 0.5;
          const d = Math.hypot(lx - tr.x, lz - tr.z);
          const atkRad = this.landmarkReach(lid, tr.type);
          if (d > atkRad) {
            const steer = this.followNavWaypoint(tr.nav, tr.x, tr.z, lx, lz);
            moving = this.moveWithAvoidance(tr, steer.x, steer.z, effSpeed, dt);
            if (tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
              this.followNavWaypoint(tr.nav, tr.x, tr.z, lx, lz, undefined, true);
            }
          } else {
            tr.mesh.rotation.y = Math.atan2(lx - tr.x, lz - tr.z);
            combatCount++;
            if (!sq) this.startTroopAttack(tr, { kind: 'landmark', id: lid });
          }
        }
      } else if (tr.order.kind === 'return') {
        const gatePts = this.getNearestCitadelGatePoints(tr.x, tr.z);
        this.updateTroopRouteLine(tr, gatePts.interiorX, gatePts.interiorZ, tr.carryAmount > 0 ? 0xfbbf24 : 0x5eead4);
        if (isPastGateThreshold(tr.x, tr.z, gatePts, 0.08)) {
          this.returnTroopToGarrison(tr);
          continue;
        }
        const dApron = Math.hypot(gatePts.apronX - tr.x, gatePts.apronZ - tr.z);
        if (dApron > 0.72) {
          const steer = this.followNavWaypoint(tr.nav, tr.x, tr.z, gatePts.apronX, gatePts.apronZ, gatePts.building ?? undefined);
          moving = this.moveWithAvoidance(tr, steer.x, steer.z, effSpeed, dt, false, gatePts.building ?? undefined);
          if (tickStuckWatchdog(tr.nav, tr.x, tr.z, dt)) {
            this.followNavWaypoint(tr.nav, tr.x, tr.z, gatePts.apronX, gatePts.apronZ, gatePts.building ?? undefined, true);
          }
        } else {
          // Walk straight through the open doorway into the gate interior
          moving = this.moveWithAvoidance(tr, gatePts.interiorX, gatePts.interiorZ, effSpeed, dt, false, gatePts.building ?? undefined);
          if (!moving) {
            const dx = gatePts.interiorX - tr.x;
            const dz = gatePts.interiorZ - tr.z;
            const len = Math.hypot(dx, dz) || 1;
            tr.x += (dx / len) * effSpeed * dt;
            tr.z += (dz / len) * effSpeed * dt;
            tr.mesh.rotation.y = Math.atan2(dx, dz);
            moving = true;
          }
        }
      } else {
        this.clearRouteLine(tr);
        let target: MonsterEntity | null = null;
        let bestD = 9.5;
        for (const m of this.monsters) {
          const d = Math.hypot(m.x - tr.x, m.z - tr.z);
          if (d < bestD) { bestD = d; target = m; }
        }
        if (target) {
          const d = Math.hypot(target.x - tr.x, target.z - tr.z);
          if (d > tr.range) {
            moving = this.moveWithAvoidance(tr, target.x, target.z, effSpeed, dt);
          } else {
            tr.mesh.rotation.y = Math.atan2(target.x - tr.x, target.z - tr.z);
            this.startTroopAttack(tr,{kind:'monster',id:target.id});
          }
        }
      }

      // Articulated 3D troop pose & blending
      const magarRig = tr.type === 'magar' ? (tr.mesh.userData.magarRig as MagarRigRefs | undefined) : undefined;
      const limbuRig = tr.type === 'limbu' ? (tr.mesh.userData.limbuRig as LimbuRigRefs | undefined) : undefined;
      const thakuriRig = tr.type === 'thakuri' ? (tr.mesh.userData.thakuriRig as ThakuriRigRefs | undefined) : undefined;
      tr.walkPhase=travelPhase(tr.walkPhase,Math.hypot(tr.x-startX,tr.z-startZ),MOTION[tr.type].stride);
      const strideAngle=inFormationStride&&sq?sq.phase+tr.phase*.10:tr.walkPhase;
      if(gatheringNow)tr.minePhase=(tr.minePhase+dt*.70)%1;
      else tr.minePhase=0;
      const poseProgress=attackFrame?.progress??0;
      const strikeActive=!!tr.pendingAtk;

      if (tr.recoilAnim > 0) tr.recoilAnim = Math.max(0, tr.recoilAnim - dt);

      const emitMiningImpact = () => {
        if (!gatherTargetPos) return;
        const { x: rx, z: rz, resType } = gatherTargetPos;
        const ix = tr.x + (rx - tr.x) * 0.62;
        const iz = tr.z + (rz - tr.z) * 0.62;
        if (resType === 'wood') {
          // Wood-chop splinters, pale sapwood chips, and falling green leaf puffs synchronized with axe strike!
          this.spawnBurst(ix, 0.42, iz, 0x8d6748, 5);
          this.spawnBurst(ix, 0.5, iz, 0xd4b483, 4);
          this.spawnBurst(rx, 1.15, rz, 0x4d7c0f, 5);
          const treeNode = this.getResourceAt(Math.floor(rx), Math.floor(rz));
          if (treeNode) {
            const dx = rx - tr.x;
            const dz = rz - tr.z;
            const dl = Math.hypot(dx, dz) || 1;
            treeNode.chopDirX = dx / dl;
            treeNode.chopDirZ = dz / dl;
            treeNode.chopStrength = 1.05;
            treeNode.shake = 0.32;
          }
        } else {
          // Fiery orange/gold sparks + rock dust debris synchronized with pickaxe impact frame
          this.spawnBurst(ix, 0.34, iz, 0xff9b38, 4);
          this.spawnBurst(ix, 0.42, iz, 0xffe066, 3);
          const chipCol =
            resType === 'gold'
              ? 0xfbbf24
              : resType === 'crystal'
                ? 0x22d3ee
                : resType === 'food'
                  ? 0xf97316
                  : 0xa8a29e;
          this.spawnBurst(rx, 0.5, rz, chipCol, 4);
        }
        if (this.time - this.lastGatherSfxAt > 0.24) {
          this.lastGatherSfxAt = this.time;
          const sp = { x: rx, z: rz };
          if (resType === 'wood' || resType === 'food') sfx.chop(resType, sp);
          else sfx.mine(resType, sp);
        }
      };

      if (isVisRep && magarRig) {
        let magarState: MagarAnimState = 'idle';
        let attackProgress: number | undefined;
        if (gatheringNow) {
          magarState = 'mine';
        } else if (strikeActive) {
          magarState = 'attack';
          attackProgress = poseProgress;
        } else if (moving) {
          magarState = 'walk';
        }
        const poseRes = updateMagarRigPose(magarRig, magarState, this.time + tr.phase * 0.35, dt, {
          strideAngle,
          attackProgress,
          mineProgress: tr.minePhase,
          enableSlashVfx: true,
          recoil: tr.recoilAnim > 0,
          contactFrame: attackFrame?.impact,
        });
        if (poseRes.mineImpactTriggered) emitMiningImpact();
      } else if (isVisRep && limbuRig) {
        let limbuState: LimbuAnimState = 'idle';
        let attackProgress: number | undefined;
        if (gatheringNow) {
          limbuState = 'mine';
        } else if (strikeActive) {
          limbuState = 'attack';
          attackProgress = poseProgress;
        } else if (moving) {
          limbuState = 'walk';
        }
        const poseRes = updateLimbuRigPose(limbuRig, limbuState, this.time + tr.phase * 0.35, dt, {
          strideAngle,
          attackProgress,
          mineProgress: tr.minePhase,
          enableArrowVfx: false, // authoritative projectile supplies the arrow trail
          recoil: tr.recoilAnim > 0,
          contactFrame: attackFrame?.impact,
        });
        if (poseRes.mineImpactTriggered) emitMiningImpact();
      } else if (isVisRep && thakuriRig) {
        let thakuriState: ThakuriAnimState = 'idle';
        let attackProgress: number | undefined;
        if (gatheringNow) {
          thakuriState = 'mine';
        } else if (strikeActive) {
          thakuriState = 'attack';
          attackProgress = poseProgress;
        } else if (tr.order.kind === 'capture' && !moving) {
          thakuriState = 'rally';
        } else if (tr.recoilAnim > 0) {
          thakuriState = 'defend';
        } else if (
          moving &&
          (Date.now() < this.bellBuffUntil || tr.order.kind === 'attack' || tr.order.kind === 'capture')
        ) {
          thakuriState = 'gallop';
        } else if (moving) {
          thakuriState = 'walk';
        }
        const poseRes = updateThakuriRigPose(thakuriRig, thakuriState, this.time + tr.phase * 0.35, dt, {
          strideAngle,
          attackProgress,
          mineProgress: tr.minePhase,
          enableSlashVfx: true,
          recoil: tr.recoilAnim > 0,
          contactFrame: attackFrame?.impact,
        });
        if (poseRes.mineImpactTriggered) emitMiningImpact();
        if (poseRes.hoofDustPulse && !inKingdom) {
          this.spawnBurst(tr.x, 0.08, tr.z, 0xc2b29a, 2);
        }
      }

      // Set its current world transform before resolving the keyframe (bow origin/weapon pose).
      tr.mesh.position.set(tr.x,0,tr.z);
      if(action&&attackFrame?.impact&&tr.pendingAtk===action)this.resolveTroopImpact(tr,action,isVisRep);
      if(action&&attackFrame?.done&&tr.pendingAtk===action)tr.pendingAtk=null;
      if (moving && isVisRep && !inKingdom) {
        marchCount++;
        marchSumX += tr.x;
        marchSumZ += tr.z;
        if (tr.type === 'thakuri') marchCavalry = true;
        else marchInfantry = true;
      }

      tr.mesh.visible = isVisRep;
      tr.mesh.position.set(tr.x, 0, tr.z);


    }

    // Spatial rhythmic marching footsteps & cavalry hoofbeats + adaptive battle music intensity
    if (marchCount > 0 && this.time - this.lastMarchSfxAt > 0.39) {
      this.lastMarchSfxAt = this.time;
      sfx.marchStep(marchInfantry, marchCavalry, marchCount, {
        x: marchSumX / marchCount,
        z: marchSumZ / marchCount,
      });
    }
    if (combatCount > 0) {
      sfx.setBattleIntensity(Math.min(1, 0.35 + combatCount * 0.12));
    }

    // 6. Monster AI (visible-first target selection, scaled melee reach, cleave injuries, dust/smoke collapse)
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      const mDef = MONSTER_TYPES[m.type];
      const mReach = getMonsterMeleeReach(mDef.scale);
      let target: { x: number; z: number; size?: number } | null = null;
      let tKind: 'troop' | 'building' | null = null;
      let bestVisD = m.detectRange;
      let bestVisTroop: TroopEntity | null = null;
      let bestHiddenD = m.detectRange;
      let bestHiddenTroop: TroopEntity | null = null;
      let monsterMoving = false;

      // Prefer visible representative fighters so monsters never swing at hidden squad slots.
      for (const tr of this.troops) {
        if (tr.hp <= 0) continue;
        const d = Math.hypot(tr.x - m.x, tr.z - m.z);
        if (d < bestVisD && tr.mesh.visible) {
          bestVisD = d;
          bestVisTroop = tr;
        } else if (d < bestHiddenD && !tr.mesh.visible) {
          bestHiddenD = d;
          bestHiddenTroop = tr;
        }
      }
      if (bestVisTroop) {
        target = bestVisTroop;
        tKind = 'troop';
      } else if (bestHiddenTroop) {
        target = bestHiddenTroop;
        tKind = 'troop';
      } else {
        let bestBldD = m.detectRange;
        for (const b of this.buildings) {
          if (b.isEnemy) continue;
          const d = Math.hypot(b.x - m.x, b.z - m.z);
          if (d < bestBldD) { bestBldD = d; target = b; tKind = 'building'; }
        }
      }

      const applyMonsterHitToTroop = (tr: TroopEntity, isCleave: boolean) => {
        const dmg = getMonsterStrikeDamage(m.attack, tr.defense, mDef.level, isCleave);
        const applied = Math.min(tr.hp, dmg);
        tr.hp = Math.max(0, tr.hp - dmg);
        tr.recoilAnim = HIT_REACTION_SECONDS;
        this.markImpact(tr.mesh, tr.x, tr.z, { x: m.x, z: m.z });
        this.triggerTroopHitFlash(tr);
        if (!inKingdom && Math.hypot(tr.x - this.camTarget.x, tr.z - this.camTarget.z) < 42) {
          this.addFloatText(
            tr.x + (isCleave ? (tr.id % 3 - 1) * 0.25 : 0),
            tr.type === 'thakuri' ? 1.7 : 1.32,
            tr.z,
            `-${applied}`,
            isCleave ? '#fdba74' : '#fca5a5',
          );
        }
        if (tr.hp <= 0) {
          this.fallenCount++;
          // Deterministically route 60% of fallen field troops to the Royal Hospital (up to cap)
          const slot = this.fallenCount % 5;
          if ((slot === 1 || slot === 3 || slot === 4) && this.getWoundedTotal() < this.getHospitalCap()) {
            this.wounded[tr.type]++;
            if (!inKingdom) {
              this.addFloatText(tr.x, 1.55, tr.z, '+1 Wounded', '#fda4af');
            }
          }
          this.clearTroopHitFlash(tr);
          this.detachTroopFromSquad(tr);
          this.clearRouteLine(tr);
          this.troopGroup.remove(tr.mesh);
          this.impactReactions.delete(tr.mesh);
          this.queueFallenVisual(tr.mesh);
          tr.hpEl.remove();
          const idx = this.troops.indexOf(tr);
          if (idx >= 0) this.troops.splice(idx, 1);
          if (this.selected?.kind === 'troop' && this.selected.ref === tr) this.selected = null;
          this.scheduleSave();
        }
      };

      m.atkCooldown = Math.max(0, m.atkCooldown - dt);
      if (m.strikeTarget) {
        const committed = m.strikeTarget;
        const committedKind = m.strikeKind;
        const alive = committed.hp > 0 && (committedKind === 'troop'
          ? this.troops.includes(committed as TroopEntity) : this.buildings.includes(committed as BuildingEntity));
        m.windup = Math.max(0, m.windup - dt);
        if (m.windup <= 0) {
          m.strikeTarget = null; m.strikeKind = null;
          const reach = committedKind === 'building' ? (committed as BuildingEntity).size * 0.65 + 0.65 : mReach;
          target = committed; tKind = committedKind;
          m.lungeAnim = 0.28;
          if (canResolveMonsterStrike(Math.hypot(committed.x - m.x, committed.z - m.z), reach, alive)) {
            sfx.monsterAttack({ x: m.x, z: m.z });
            this.spawnBurst(
              committed.x,
              0.45,
              committed.z,
              m.type === 'yeti' ? 0x96dfff : m.type === 'dragon' ? 0xff8b27 : 0xc9a16c,
              mDef.level >= 5 ? 10 : 5,
            );
            if (!inKingdom) {
              this.worldEffects.dustWisp(committed.x, 0.28, committed.z, Math.min(1.3, mDef.scale * 0.8), false);
            }
            if (tKind === 'troop') {
              const primary = target as TroopEntity;
              const cleaveExtras = selectMonsterCleaveTargets(
                { id: primary.id, x: primary.x, z: primary.z, hp: primary.hp, visible: primary.mesh.visible, ref: primary },
                this.troops.map((tr) => ({
                  id: tr.id, x: tr.x, z: tr.z, hp: tr.hp, visible: tr.mesh.visible, ref: tr,
                })),
              );
              applyMonsterHitToTroop(primary, false);
              for (const extra of cleaveExtras) {
                applyMonsterHitToTroop(extra.ref, true);
              }
            } else {
              const b = target as BuildingEntity;
              if (!b.isEnemy && isProtectedBuildingType(b.type)) {
                b.hp = Math.max(1, b.hp - m.attack);
                this.markImpact(b.mesh, b.x, b.z, { x: m.x, z: m.z });
                this.spawnBurst(b.x, 0.9, b.z, 0xf87171, 4);
              } else {
                b.hp = Math.max(0, b.hp - m.attack);
                this.markImpact(b.mesh, b.x, b.z, { x: m.x, z: m.z });
                this.spawnBurst(b.x, 0.9, b.z, 0xf87171, 4);
                if (b.hp <= 0) {
                  this.cb.onToast(`Your ${b.name} was destroyed.`);
                  this.removeBuilding(b, false);
                }
              }
            }
          }
        }
      } else if (target) {
        const d = Math.hypot(target.x - m.x, target.z - m.z);
        const reach = tKind === 'building' ? (target.size || 1) * 0.65 + 0.65 : mReach;
        if (d > reach) {
          monsterMoving = this.moveWithAvoidance(m, target.x, target.z, m.spd, dt, m.flying);
        } else {
          m.mesh.rotation.y = Math.atan2(target.x - m.x, target.z - m.z);
          if (m.atkCooldown <= 0) {
            m.windup = MONSTER_WINDUP[m.type];
            m.strikeTarget = target as TroopEntity | BuildingEntity;
            m.strikeKind = tKind;
            m.atkCooldown = MONSTER_ATTACK_CYCLE;
          }
        }
      } else {
        m.wanderTimer -= dt;
        if (m.wanderTimer <= 0) {
          m.wanderTimer = 2 + Math.random() * 2.5;
          m.wanderAngle =
            Math.hypot(m.x - m.homeX, m.z - m.homeZ) > 8
              ? Math.atan2(m.homeX - m.x, m.homeZ - m.z)
              : Math.random() * Math.PI * 2;
        }
        const tx = m.x + Math.sin(m.wanderAngle) * 2;
        const tz = m.z + Math.cos(m.wanderAngle) * 2;
        monsterMoving = this.moveWithAvoidance(m, tx, tz, m.spd * 0.42, dt, m.flying);
        if (!monsterMoving) {
          m.wanderAngle += Math.PI * 0.65;
        }
      }

      const winding=!!m.strikeTarget;
      const charge=winding?monsterWindupProgress(m.type,m.windup):0;
      const bob = m.flying
        ? Math.sin(this.time * 4 + m.phase) * 0.35
        : Math.abs(Math.sin(this.time * (m.type === 'slime' ? 5.2 : 4.2) + m.phase)) * (monsterMoving ? 0.2 : 0.08);
      m.mesh.position.set(m.x, bob, m.z);
      m.warningRing.visible=!inKingdom && winding && Math.hypot(m.x-this.camTarget.x,m.z-this.camTarget.z)<38;
      if(m.warningRing.visible){
        m.warningRing.position.set(m.x,.08,m.z);
        m.warningRing.scale.setScalar((.65+charge*.42)*MONSTER_TYPES[m.type].scale);
      }

      const bodyGroup = m.mesh.userData.bodyGroup as THREE.Group | undefined;
      const mWeapon = m.mesh.userData.weaponPivot as THREE.Object3D | undefined;
      const armL = m.mesh.userData.armL as THREE.Group | undefined;
      const armR = m.mesh.userData.armR as THREE.Group | undefined;

      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);

      if (bodyGroup) {
        const lungeProg = m.lungeAnim > 0 ? Math.pow(Math.max(0,m.lungeAnim/.28),.8) : 0;
        bodyGroup.position.z = lungeProg * 0.34;
        bodyGroup.rotation.x = m.hitFlash > 0 ? -0.24 : winding ? -.22*charge : lungeProg * 0.25;
        const breathe=1+Math.sin(this.time*2.7+m.phase)*.025;
        bodyGroup.scale.set(m.type==='slime'&&monsterMoving?1+Math.sin(this.time*5.2+m.phase)*.12:1,breathe*(m.type==='slime'&&monsterMoving?1-Math.sin(this.time*5.2+m.phase)*.12:1),1);
      }
      if (mWeapon) {
        mWeapon.rotation.x = winding ? -charge*.95 : m.lungeAnim > 0 ? Math.pow(Math.max(0,m.lungeAnim/.28),.8) * 1.15 : monsterMoving ? Math.sin(this.time * 6 + m.phase) * 0.2 : 0;
      }
      if (armL && armR) {
        const armSwing = winding ? -charge*.85 : m.lungeAnim > 0
          ? -Math.pow(Math.max(0,m.lungeAnim/.28),.8) * 1.1
          : monsterMoving
            ? Math.sin(this.time * 5 + m.phase) * 0.35
            : 0;
        armL.rotation.x = armSwing;
        armR.rotation.x = winding || m.lungeAnim > 0 ? armSwing : -armSwing;
      }
      const legL=m.mesh.userData.legL as THREE.Group|undefined;
      const legR=m.mesh.userData.legR as THREE.Group|undefined;
      if(legL&&legR){
        const step=monsterMoving?Math.sin(this.time*6.3+m.phase)*.55:0;
        legL.rotation.x=step;legR.rotation.x=-step;
      }

      const wingL = m.mesh.userData.wingL as THREE.Mesh | undefined;
      const wingR = m.mesh.userData.wingR as THREE.Mesh | undefined;
      if (wingL && wingR) {
        const flap = Math.sin(this.time * 8 + m.phase) * 0.55;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
      }
      const dragonTail=m.mesh.userData.tail as THREE.Group | undefined;
      if(dragonTail) dragonTail.rotation.y=Math.sin(this.time*3.1+m.phase)*.20;
      m.mesh.scale.setScalar(MONSTER_TYPES[m.type].scale);
      m.lungeAnim=Math.max(0,m.lungeAnim-dt);

      m.hpEl.dataset.attack=winding?'Preparing strike':'';
      m.hpEl.classList.toggle('monster-warning',winding);

    }

    // 7. Projectiles release at their rig marker, then collide in three dimensions.
    for(let i=this.projectiles.length-1;i>=0;i--){
      const p=this.projectiles[i];
      const prev={x:p.x,y:p.y,z:p.z};
      p.life-=dt;
      const volume=this.getCombatVolume(p.target,prev);
      let done=p.life<=0||!volume;
      if(!done&&volume){
        const next={x:p.x+p.vx*dt,y:p.y+p.vy*dt-.5*p.gravity*dt*dt,z:p.z+p.vz*dt};
        const center=p.landmarkContact??volume.center;
        const contact=segmentSphereContact(prev,next,center,volume.radius);
        if(contact!==null){
          p.mesh.position.set(prev.x+(next.x-prev.x)*contact,prev.y+(next.y-prev.y)*contact,prev.z+(next.z-prev.z)*contact);
          if(p.target.kind==='monster'){
            const m=this.monsters.find(mm=>mm.id===p.target.id);
            if(m)this.damageMonster(m,p.dmg,1,prev);
          }else this.damageLandmark(p.target.id,p.dmg);
          done=true;
        }else{
          p.x=next.x;p.y=next.y;p.z=next.z;p.vy-=p.gravity*dt;
          p.mesh.position.set(p.x,p.y,p.z);p.mesh.lookAt(p.x+p.vx,p.y+p.vy,p.z+p.vz);
          if(p.y<=.03)done=true;
        }
      }
      if(done){this.fxGroup.remove(p.mesh);(p.mesh.material as THREE.Material).dispose();this.projectiles.splice(i,1);}
    }

    // Contact feedback is applied AFTER every damage path, in the same rendered frame.
    const react=(mesh:THREE.Group,amount:number)=>{
      const hit=this.impactReactions.get(mesh);
      if(!hit)return;
      const strength=hitReaction(hit.remaining)*amount;
      mesh.position.x+=hit.dx*strength*.18;mesh.position.z+=hit.dz*strength*.18;
      mesh.rotation.x=-hit.dz*strength*.21;mesh.rotation.z=hit.dx*strength*.21;
      hit.remaining-=dt;
      if(hit.remaining<=0){mesh.rotation.x=0;mesh.rotation.z=0;this.impactReactions.delete(mesh);}
    };
    for (const tr of this.troops) {
      if (tr.hitFlash > 0) {
        tr.hitFlash = Math.max(0, tr.hitFlash - dt);
        if (tr.flashMesh) {
          tr.flashMesh.visible = !inKingdom && tr.mesh.visible && tr.hitFlash > 0;
          const tFlash = tr.hitFlash / TROOP_HIT_FLASH_SECONDS;
          (tr.flashMesh.material as THREE.MeshBasicMaterial).opacity = tFlash * 0.62;
          if (tr.hitFlash <= 0) tr.flashMesh.visible = false;
        }
      } else if (tr.flashMesh && tr.flashMesh.visible) {
        tr.flashMesh.visible = false;
      }
      tr.hpEl.classList.toggle('combat-hit', this.impactReactions.has(tr.mesh));
      react(tr.mesh, 1);
      const hpColor = getTroopHpBarColor(tr.hp / Math.max(1, tr.maxHp));
      this.updateCombatHP(
        tr.hpEl,
        tr.hp,
        tr.maxHp,
        tr.x,
        tr.type === 'thakuri' ? 1.85 : 1.35,
        tr.z,
        !inKingdom && tr.mesh.visible && (tr.hp < tr.maxHp || tr.selected || tr.hitFlash > 0),
        hpColor,
      );
    }
    for(const m of this.monsters){
      m.hpEl.classList.toggle('combat-hit',this.impactReactions.has(m.mesh));
      react(m.mesh,m.type==='dragon'?.75:1);
      const dist=Math.hypot(m.x-this.camTarget.x,m.z-this.camTarget.z);
      const showTag=!inKingdom&&((this.camDist<38&&dist<30)||m.hp<m.maxHp||!!m.strikeTarget);
      this.updateCombatHP(m.hpEl,m.hp,m.maxHp,m.x+0.42,0,m.z+0.42,showTag);
    }

    // Pooled World Map Resource Deposit tags (Name + Lv + remaining/limit bar & count)
    const POOL_MAX = 28;
    if (this.resourceTagPool.length === 0) {
      for (let i = 0; i < POOL_MAX; i++) {
        const el = document.createElement('div');
        el.className = 'world-res-tag';
        const labelEl = document.createElement('div');
        labelEl.className = 'world-res-tag-label';
        const barEl = document.createElement('div');
        barEl.className = 'world-res-tag-bar';
        const fillEl = document.createElement('div');
        fillEl.className = 'world-res-tag-fill';
        barEl.appendChild(fillEl);
        const capEl = document.createElement('div');
        capEl.className = 'world-res-tag-cap';
        el.append(labelEl, barEl, capEl);
        this.fxLayer.appendChild(el);
        this.resourceTagPool.push({ el, labelEl, fillEl, capEl });
      }
    }
    const fmtCompact = (n: number): string => {
      const v = Math.max(0, Math.round(n));
      return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : `${v}`;
    };
    const resColors: Record<ResourceKey, string> = {
      food: '#4ade80',
      wood: '#d97706',
      stone: '#94a3b8',
      gold: '#facc15',
      crystal: '#22d3ee',
    };
    const resLabels: Record<string, string> = {
      berry: 'Food',
      food: 'Crop',
      oak: 'Oak Tree',
      pine: 'Pine Tree',
      snowpine: 'Snow Pine',
      cactus: 'Cactus',
      tree: 'Timber',
      wood: 'Timber',
      stone: 'Stone',
      iron: 'Iron',
      gold: 'Gold',
      crystal: 'Crystal',
    };
    let tagUsed = 0;
    if (!inKingdom && this.camDist < 36) {
      const selRes = this.selected?.kind === 'resource' ? this.selected.ref : null;
      const candidates: Array<{ node: ResourceNode; score: number }> = [];
      for (const ch of this.loadedChunks.values()) {
        for (const r of ch.resources) {
          if (r.remaining <= 0) continue;
          const dist = Math.hypot(r.tx + 0.5 - this.camTarget.x, r.ty + 0.5 - this.camTarget.z);
          const isSel = selRes === r;
          const isPartial = r.remaining < r.amt;
          if (!isSel && !isPartial && dist > 26) continue;
          candidates.push({ node: r, score: isSel ? -100 : isPartial ? dist - 20 : dist });
        }
      }
      candidates.sort((a, b) => a.score - b.score);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (let i = 0; i < candidates.length && tagUsed < POOL_MAX; i++) {
        const r = candidates[i].node;
        const scr = this.projectToScreen(r.tx + 0.5 + 0.42, 0, r.ty + 0.5 + 0.42);
        if (!scr || scr.x < -50 || scr.x > vw + 50 || scr.y < 36 || scr.y > vh - 40) continue;
        const slot = this.resourceTagPool[tagUsed++];
        slot.el.style.display = 'flex';
        slot.el.style.left = `${scr.x}px`;
        slot.el.style.top = `${scr.y + 4}px`;
        const label = resLabels[r.kind] || r.resType.charAt(0).toUpperCase() + r.resType.slice(1);
        slot.labelEl.textContent = `Lv.${r.level} ${label}`;
        slot.fillEl.style.width = `${Math.max(0, Math.min(100, (r.remaining / Math.max(1, r.amt)) * 100))}%`;
        slot.fillEl.style.backgroundColor = resColors[r.resType] || '#facc15';
        slot.capEl.textContent = `${fmtCompact(r.remaining)}/${fmtCompact(r.amt)}`;
      }
    }
    for (let i = tagUsed; i < this.resourceTagPool.length; i++) {
      this.resourceTagPool[i].el.style.display = 'none';
    }
    for(const b of this.buildings){
      const hit=this.impactReactions.get(b.mesh);
      if(hit){b.mesh.position.x=b.x;b.mesh.position.z=b.z;react(b.mesh,.18);}
    }
    for (let i = this.fallenVisuals.length - 1; i >= 0; i--) {
      const f = this.fallenVisuals[i];
      f.age += dt;
      const t = Math.min(1, f.age / Math.max(0.1, f.duration));
      if (f.isTree) {
        // Realistic timber fall: creak lean -> accelerating gravity topple -> subtle bounce -> sink into earth.
        let angle = 0;
        let sinkY = 0;
        if (t < 0.16) {
          const ct = t / 0.16;
          angle = Math.sin(ct * Math.PI * 3) * 0.055 * (1 - ct * 0.4) + 0.07 * ct;
        } else if (t < 0.52) {
          const ft = (t - 0.16) / 0.36;
          angle = 0.07 + (Math.PI * 0.48 - 0.07) * (ft * ft);
        } else if (t < 0.64) {
          if (!f.impactDone) {
            f.impactDone = true;
            const ix = f.x ?? f.mesh.position.x;
            const iz = f.z ?? f.mesh.position.z;
            const dirX = -(f.fallAxisZ ?? 0);
            const dirZ = f.fallAxisX ?? 1;
            const canopyX = ix + dirX * 1.15;
            const canopyZ = iz + dirZ * 1.15;
            this.spawnBurst(canopyX, 0.25, canopyZ, 0x4d7c0f, 9);
            this.spawnBurst(canopyX, 0.18, canopyZ, 0x8d6748, 6);
            if (!inKingdom) {
              this.worldEffects.dustWisp(canopyX, 0.25, canopyZ, 1.0, false);
              sfx.hit({ x: canopyX, z: canopyZ });
            }
          }
          const bt = (t - 0.52) / 0.12;
          angle = Math.PI * 0.48 - Math.sin(bt * Math.PI) * 0.085;
        } else if (t < 0.82) {
          angle = Math.PI * 0.48;
        } else {
          const st = (t - 0.82) / 0.18;
          angle = Math.PI * 0.48;
          sinkY = -0.35 * st;
          if (f.stumpMesh) {
            f.stumpMesh.position.y = -0.26 * st;
          }
        }
        const ax = f.fallAxisX ?? 0;
        const az = f.fallAxisZ ?? 1;
        f.mesh.quaternion.setFromAxisAngle(_projVec.set(ax, 0, az).normalize(), angle);
        f.mesh.position.y = sinkY;
      } else if (f.isMonster) {
        const ease = t * t;
        f.mesh.rotation.x = f.startXRot + Math.PI * 0.44 * ease;
        f.mesh.rotation.z = f.startZRot + 0.34 * ease;
        f.mesh.position.y = f.startY * (1 - ease) - 0.55 * ease * (f.scale ?? 1);
        const s0 = f.startScale ?? 1;
        const shrink = Math.max(0.55, 1 - 0.42 * ease);
        f.mesh.scale.setScalar(s0 * shrink);
        if (t < 0.72 && !inKingdom) {
          f.wispTimer = (f.wispTimer ?? 0) - dt;
          if (f.wispTimer <= 0) {
            f.wispTimer = 0.16;
            this.worldEffects.dustWisp(
              f.x ?? f.mesh.position.x,
              Math.max(0.2, f.mesh.position.y + 0.25),
              f.z ?? f.mesh.position.z,
              f.scale ?? 1,
              Math.random() > 0.45,
            );
          }
        }
      } else {
        f.mesh.rotation.x = f.startXRot + Math.PI * 0.48 * t;
        f.mesh.rotation.z = f.startZRot + 0.25 * t;
        f.mesh.position.y = f.startY * (1 - t) - 0.2 * t;
      }
      if (t >= 1) {
        this.fxGroup.remove(f.mesh);
        if (f.stumpMesh) this.fxGroup.remove(f.stumpMesh);
        this.fallenVisuals.splice(i, 1);
      }
    }
    for(const [id,h] of this.landmarkHitLabels){
      h.remaining-=dt;const d=this.worldLandmarkDefs.find(v=>v.id===id),st=this.worldLandmarkStates[id];
      if(h.remaining<=0||!d||!st){h.el.remove();this.landmarkHitLabels.delete(id);continue;}
      const off=d.tier==='congress'?4.3:d.tier==='A'?2.45:d.tier==='B'?2.15:1.75;
      this.updateCombatHP(h.el,st.hp,st.maxHp,d.tx+.5+off*.7,0,d.ty+.5+off*.7,!inKingdom,st.owner==='player'?'#55d69a':d.colorHex);
    }

    // World Map Player Castle Tag positioned cleanly BELOW the Royal Castle base
    const seenCastleIds = new Set<number>();
    if (!inKingdom) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (const b of this.buildings) {
        if (b.isEnemy || b.type !== 'citadel') continue;
        seenCastleIds.add(b.id);
        let el = this.castleWorldTags.get(b.id);
        const scr = this.projectToScreen(b.x + 1.15, 0, b.z + 1.15);
        const inBounds = scr && scr.x >= -80 && scr.x <= vw + 80 && scr.y >= 16 && scr.y <= vh - 36;
        if (scr && inBounds) {
          if (!el) {
            el = document.createElement('div');
            el.className = 'castle-world-tag';
            this.fxLayer.appendChild(el);
            this.castleWorldTags.set(b.id, el);
          }
          el.style.display = 'block';
          el.style.left = `${scr.x}px`;
          el.style.top = `${scr.y + 8}px`;
          if (castleShieldActive) {
            const remLabel = formatShieldDuration(this.castleShieldUntil - wallNow);
            el.style.borderColor = '#34d399';
            el.style.color = '#d1fae5';
            el.textContent = `Castle Lv.${b.level} · 🛡 ${remLabel}`;
          } else {
            el.style.borderColor = 'rgba(250, 204, 21, 0.8)';
            el.style.color = '#ffe49c';
            el.textContent = `Castle Lv.${b.level} · Open`;
          }
        } else if (el) {
          el.style.display = 'none';
        }
      }
    }
    for (const [id, el] of this.castleWorldTags.entries()) {
      if (!seenCastleIds.has(id)) {
        if (inKingdom) {
          el.style.display = 'none';
        } else {
          el.remove();
          this.castleWorldTags.delete(id);
        }
      }
    }

    // 8. Bounded GPU-instanced sparks, pulses, and camera-facing dust/smoke plumes.
    this.worldEffects.setCameraQuaternion(this.camera.quaternion);
    this.kingdomEffects.setCameraQuaternion(this.camera.quaternion);
    this.worldEffects.update(dt);
    this.kingdomEffects.update(dt);

    // 8b. Animate equipped castle skin aura rings on World Map player Citadels
    if (!inKingdom) {
      for (const b of this.buildings) {
        if (!b.isEnemy && b.type === 'citadel') {
          updateCastleAuraGroup(b.mesh, this.time);
        }
      }
    }

    // 9. Floating labels
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const f = this.floatTexts[i];
      f.age += dt;
      if (f.age >= f.life) {
        f.el.remove();
        this.floatTexts.splice(i, 1);
        continue;
      }
      const scr = f.view === this.viewMode ? this.projectToScreen(f.wx, f.wy + f.age * 1.45, f.wz) : null;
      f.el.style.display = scr ? 'block' : 'none';
      if (scr) {
        f.el.style.left = `${scr.x}px`;
        f.el.style.top = `${scr.y}px`;
        f.el.style.opacity = String(1 - f.age / f.life);
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.16) {
      this.hudTimer = 0;
      this.emitSnapshot();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  dispose(): void {
    this.disposed = true;
    sfx.stopMusic();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.saveDebounceTimer !== null) window.clearTimeout(this.saveDebounceTimer);
    if (this.autoSaveInterval !== null) window.clearInterval(this.autoSaveInterval);
    this.cleanupListeners.forEach((fn) => fn());
    this.cleanupListeners = [];
    this.saveGameNow(false);

    this.squads.forEach((sq) => this.disposeSquadVisuals(sq));
    this.monsters.forEach((m) => m.hpEl.remove());
    this.monsterWarningGeometry.dispose();
    this.monsterWarningMaterial.dispose();
    this.troops.forEach((t) => {
      this.clearTroopHitFlash(t);
      this.clearRouteLine(t);
      t.hpEl.remove();
    });
    this.floatTexts.forEach((f) => f.el.remove());
    this.landmarkHitLabels.forEach(h=>h.el.remove());this.landmarkHitLabels.clear();
    this.landmarkShieldLabels.forEach((el) => el.remove());
    this.landmarkShieldLabels.clear();
    this.castleWorldTags.forEach((el) => el.remove());
    this.castleWorldTags.clear();
    this.impactReactions.clear();this.fallenVisuals.length=0;
    this.kingdomLabelEls.forEach((el) => el.remove());
    this.kingdomLabelEls.clear();
    this.resourceTagPool.forEach((slot) => slot.el.remove());
    this.resourceTagPool = [];
    this.fallenVisuals.forEach((f) => {
      this.fxGroup.remove(f.mesh);
      if (f.stumpMesh) this.fxGroup.remove(f.stumpMesh);
    });
    this.stumpBarkGeo.dispose();
    this.stumpTopGeo.dispose();
    this.stumpBarkMat.dispose();
    this.stumpTopMat.dispose();

    this.targetSelRing?.geometry.dispose();
    (this.targetSelRing?.material as THREE.Material | undefined)?.dispose();
    this.kingdomScene?.dispose();
    this.localTex?.dispose();
    this.farTex?.dispose();
    this.worldShadows?.dispose();
    this.meadow?.dispose();
    this.worldEffects.dispose();
    this.kingdomEffects.dispose();
    this.models.dispose();
    disposeSafeWebGLRenderer(this.renderer);
  }
}
