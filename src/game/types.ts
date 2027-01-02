import type { LandmarkCaptureStatus } from './worldSearch';

export const STORAGE_KEY = 'empire_of_2048_save_v1';
export const LEGACY_STORAGE_KEY = 'realm_of_2048_save_v1';

export const WORLD_SIZE = 2048;
export const CHUNK_SIZE = 32;
export const CHUNKS_PER_SIDE = WORLD_SIZE / CHUNK_SIZE; // 64 x 64 chunks
export const ACTIVE_CHUNK_RADIUS = 2; // 5x5 active chunks streamed around camera
export const LOCAL_CANVAS_TILES = 80;
export const TILE_PX = 24;
export const RECENTER_MARGIN = 10;
export const WORLD_CENTER_X = WORLD_SIZE / 2; // 1024 (Imperial Congress)
export const WORLD_CENTER_Y = WORLD_SIZE / 2; // 1024 (Imperial Congress)
export const HOME_X = 1024;
export const HOME_Y = 1064;
export const DEFAULT_SEED = 204877;

export const STARTER_RESOURCES: Resources = {
  food: 50000,
  wood: 50000,
  stone: 50000,
  gold: 50000,
  crystal: 100,
};

export const STARTER_GARRISON: TroopCounts = {
  magar: 100,
  limbu: 100,
  thakuri: 100,
};

export const STARTER_CASTLE_LEVEL = 1;

export const TileType = {
  DEEP_WATER: 0,
  WATER: 1,
  SAND: 2,
  GRASS: 3,
  FOREST: 4,
  DESERT: 5,
  SNOW: 6,
  ROCK: 7,
  LAVA: 8,
  ROAD: 9,
} as const;

export type TileId = (typeof TileType)[keyof typeof TileType];

export interface BiomeDef {
  name: string;
  color: number;
  walk: boolean;
  build: boolean;
  speedMult: number;
}

export const BIOME_INFO: BiomeDef[] = [
  { name: 'Deep Sea',    color: 0x16446b, walk: false, build: false, speedMult: 0 },
  { name: 'Shallows',    color: 0x2674a6, walk: false, build: false, speedMult: 0 },
  { name: 'Beach',       color: 0xdcc487, walk: true,  build: true,  speedMult: 0.92 },
  { name: 'Grassland',   color: 0x5c9e47, walk: true,  build: true,  speedMult: 1.0 },
  { name: 'Forest',      color: 0x3b7a38, walk: true,  build: true,  speedMult: 0.85 },
  { name: 'Desert',      color: 0xd5a95d, walk: true,  build: true,  speedMult: 0.88 },
  { name: 'Tundra',      color: 0xd9e6ef, walk: true,  build: true,  speedMult: 0.82 },
  { name: 'Highlands',   color: 0x767c84, walk: true,  build: true,  speedMult: 0.78 },
  { name: 'Volcanic',    color: 0x452423, walk: true,  build: true,  speedMult: 0.75 },
  { name: 'Cobble Road', color: 0x999084, walk: true,  build: true,  speedMult: 1.32 },
];

export type ResourceKey = 'wood' | 'stone' | 'gold' | 'food' | 'crystal';
export type Resources = Record<ResourceKey, number>;

export const RES_META: Record<ResourceKey, { label: string; color: string }> = {
  wood:    { label: 'Wood',    color: '#8fd16f' },
  stone:   { label: 'Stone',   color: '#cbd5e1' },
  gold:    { label: 'Gold',    color: '#f7d06b' },
  food:    { label: 'Food',    color: '#f4a261' },
  crystal: { label: 'Crystal', color: '#5ce1e6' },
};

export type BuildingType =
  | 'citadel'
  | 'crystal_tower'
  | 'arcane_tower'
  | 'blue_shrine'
  | 'house'
  | 'lumber'
  | 'mine'
  | 'farm'
  | 'barracks'
  | 'watchtower'
  | 'wall'
  | 'road';

export interface BuildingDef {
  id: BuildingType;
  name: string;
  shortName: string;
  category: 'citadel' | 'economy' | 'defense' | 'infra';
  size: number;
  hp: number;
  cost: Partial<Resources>;
  rate: Partial<Resources>;
  range?: number;
  dmg?: number;
  fireRate?: number;
  projectile?: 'arrow' | 'crystal' | 'arcane';
  auraRadius?: number;
  isTilePaint?: boolean;
  canTrain?: boolean;
  desc: string;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  citadel: {
    id: 'citadel',
    name: 'Alliance Citadel',
    shortName: 'Citadel',
    category: 'citadel',
    size: 3,
    hp: 1200,
    cost: { wood: 110, stone: 130, gold: 90, crystal: 15 },
    rate: { gold: 2.4, food: 1.2 },
    range: 14,
    dmg: 26,
    fireRate: 1.15,
    projectile: 'crystal',
    canTrain: true,
    desc: '3×3 stronghold of crystal and gold. Trains troops & fires defense bolts.',
  },
  crystal_tower: {
    id: 'crystal_tower',
    name: 'One-Star Crystal Tower',
    shortName: 'Star Tower',
    category: 'defense',
    size: 1,
    hp: 260,
    cost: { wood: 25, stone: 30, crystal: 6 },
    rate: {},
    range: 12,
    dmg: 24,
    fireRate: 1.05,
    projectile: 'crystal',
    desc: 'Nepalese-inspired pagoda tower firing focused starlight shards.',
  },
  arcane_tower: {
    id: 'arcane_tower',
    name: 'Arcane Crystal Fortress',
    shortName: 'Arcane Fort',
    category: 'defense',
    size: 1,
    hp: 340,
    cost: { stone: 45, gold: 45, crystal: 14 },
    rate: {},
    range: 15,
    dmg: 42,
    fireRate: 1.35,
    projectile: 'arcane',
    desc: 'Heavy crystal fortress launching high-damage arcane orbs.',
  },
  blue_shrine: {
    id: 'blue_shrine',
    name: 'Mystical Blue Shrine',
    shortName: 'Blue Shrine',
    category: 'citadel',
    size: 1,
    hp: 280,
    cost: { stone: 35, gold: 30, crystal: 10 },
    rate: { crystal: 0.45, gold: 0.6 },
    auraRadius: 11,
    desc: 'Radiates protection aura (+25% troop healing & mana crystal generation).',
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    shortName: 'Watchtower',
    category: 'defense',
    size: 1,
    hp: 220,
    cost: { wood: 25, stone: 25 },
    rate: {},
    range: 11,
    dmg: 18,
    fireRate: 1.0,
    projectile: 'arrow',
    desc: 'Timber guard tower firing ballistic arrows at monsters.',
  },
  barracks: {
    id: 'barracks',
    name: 'Royal Barracks',
    shortName: 'Barracks',
    category: 'citadel',
    size: 1,
    hp: 280,
    cost: { wood: 40, stone: 30, gold: 25 },
    rate: {},
    canTrain: true,
    desc: 'Trains Magar Infantry, Limbu Archers, and Thakuri Cavalry.',
  },
  house: {
    id: 'house',
    name: 'Village Cottage',
    shortName: 'Cottage',
    category: 'economy',
    size: 1,
    hp: 130,
    cost: { wood: 20, stone: 10 },
    rate: { gold: 0.7 },
    desc: 'Houses villagers and generates steady gold (+0.7/s).',
  },
  lumber: {
    id: 'lumber',
    name: 'Lumber Mill',
    shortName: 'Lumber Mill',
    category: 'economy',
    size: 1,
    hp: 150,
    cost: { wood: 25, gold: 10 },
    rate: { wood: 1.6 },
    desc: 'Processes timber from nearby groves (+1.6 Wood/s).',
  },
  mine: {
    id: 'mine',
    name: 'Stone Quarry',
    shortName: 'Quarry',
    category: 'economy',
    size: 1,
    hp: 190,
    cost: { wood: 30, stone: 15 },
    rate: { stone: 1.4, gold: 0.45 },
    desc: 'Excavates stone & ore veins (+1.4 Stone/s, +0.45 Gold/s).',
  },
  farm: {
    id: 'farm',
    name: 'Windmill Farm',
    shortName: 'Windmill',
    category: 'economy',
    size: 1,
    hp: 120,
    cost: { wood: 15, gold: 5 },
    rate: { food: 1.9 },
    desc: 'Spinning 3D windmill producing provisions (+1.9 Food/s).',
  },
  wall: {
    id: 'wall',
    name: 'Stone Rampart',
    shortName: 'Wall',
    category: 'infra',
    size: 1,
    hp: 380,
    cost: { stone: 8 },
    rate: {},
    desc: 'Solid masonry barrier that blocks monster advances.',
  },
  road: {
    id: 'road',
    name: 'Cobble Road',
    shortName: 'Road',
    category: 'infra',
    size: 1,
    hp: 0,
    cost: { wood: 1 },
    rate: {},
    isTilePaint: true,
    desc: 'Paints a 2D cobblestone tile (+32% troop march speed).',
  },
};

export type TroopType = 'magar' | 'limbu' | 'thakuri';

export interface TroopDef {
  id: TroopType;
  name: string;
  role: string;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  range: number;
  attackSpeed: number; // seconds per attack
  carryCapacity: number;
  gatherRate: number; // units per second
  cost: Partial<Resources>;
  color: number;
}

export const TROOP_TYPES: Record<TroopType, TroopDef> = {
  magar: {
    id: 'magar',
    name: 'Magar Warrior',
    role: 'Infantry · Khukuri & Shield',
    hp: 170,
    attack: 22,
    defense: 6,
    speed: 3.3,
    range: 1.25,
    attackSpeed: 0.85,
    carryCapacity: 30,
    gatherRate: 7.5,
    cost: { food: 15, gold: 12 },
    color: 0xc23b3b,
  },
  limbu: {
    id: 'limbu',
    name: 'Limbu Archer',
    role: 'Ranged · Bow & Quiver',
    hp: 115,
    attack: 24,
    defense: 3,
    speed: 3.55,
    range: 2.6,
    attackSpeed: 1.05,
    carryCapacity: 20,
    gatherRate: 5.5,
    cost: { wood: 12, food: 12, gold: 15 },
    color: 0x2f8f5b,
  },
  thakuri: {
    id: 'thakuri',
    name: 'Thakuri Cavalry',
    role: 'Mounted · Charge Lance',
    hp: 240,
    attack: 34,
    defense: 8,
    speed: 5.4,
    range: 1.55,
    attackSpeed: 0.95,
    carryCapacity: 40,
    gatherRate: 6.0,
    cost: { food: 25, gold: 28 },
    color: 0x3b6cb8,
  },
};

export type MonsterType = 'slime' | 'goblin' | 'skeleton' | 'orc' | 'yeti' | 'golem' | 'dragon';

export interface MonsterDef {
  id: MonsterType;
  name: string;
  level: number;
  hp: number;
  attack: number;
  defense: number;
  spd: number;
  detectRange: number;
  reward: Partial<Resources>;
  color: number;
  scale: number;
  flying?: boolean;
}

export const MONSTER_TYPES: Record<MonsterType, MonsterDef> = {
  slime:    { id: 'slime',    name: 'Slime',         level: 2,  hp: 360,  attack: 10, defense: 2,  spd: 1.9, detectRange: 10, reward: { gold: 18, food: 10 },                 color: 0x39e575, scale: 0.85 },
  goblin:   { id: 'goblin',   name: 'Goblin Raider', level: 3,  hp: 540,  attack: 14, defense: 3,  spd: 2.7, detectRange: 12, reward: { gold: 30, wood: 14 },                 color: 0x5d9637, scale: 0.95 },
  skeleton: { id: 'skeleton', name: 'Skeleton',      level: 4,  hp: 760,  attack: 18, defense: 4,  spd: 2.4, detectRange: 12, reward: { gold: 42, stone: 18 },                color: 0xe7dfd0, scale: 1.0 },
  orc:      { id: 'orc',      name: 'Orc Brute',     level: 5,  hp: 1100, attack: 25, defense: 6,  spd: 2.1, detectRange: 13, reward: { gold: 60, food: 22 },                 color: 0x3d6e2f, scale: 1.25 },
  yeti:     { id: 'yeti',     name: 'Frost Yeti',    level: 6,  hp: 1450, attack: 31, defense: 7,  spd: 2.0, detectRange: 13, reward: { gold: 78, crystal: 8 },               color: 0xdff2ff, scale: 1.38 },
  golem:    { id: 'golem',    name: 'Rock Golem',    level: 8,  hp: 2100, attack: 38, defense: 10, spd: 1.5, detectRange: 12, reward: { gold: 110, stone: 45, crystal: 12 },  color: 0x707782, scale: 1.55 },
  dragon:   { id: 'dragon',   name: 'Fire Dragon',   level: 10, hp: 3200, attack: 52, defense: 11, spd: 3.1, detectRange: 16, reward: { gold: 220, crystal: 26 },             color: 0xc92c24, scale: 1.75, flying: true },
};

export interface TimeModeDef {
  id: 'day' | 'dusk' | 'night';
  label: string;
  sky: number;
  fog: number;
  sunCol: number;
  sunInt: number;
  hemiInt: number;
  hemiSky: number;
  hemiGround: number;
  sunPos: [number, number, number];
  emissiveBoost: number;
}

export const TIME_MODES: TimeModeDef[] = [
  {
    id: 'day',
    label: 'Day',
    sky: 0x7cb6e8,
    fog: 0x89bee8,
    sunCol: 0xfff1d0,
    sunInt: 2.2,
    hemiInt: 0.95,
    hemiSky: 0xd7ebff,
    hemiGround: 0x455838,
    sunPos: [32, 48, 24],
    emissiveBoost: 0.35,
  },
  {
    id: 'dusk',
    label: 'Dusk',
    sky: 0xd9845b,
    fog: 0xc97b59,
    sunCol: 0xffb36c,
    sunInt: 1.75,
    hemiInt: 0.62,
    hemiSky: 0xf4b28a,
    hemiGround: 0x3b2d2a,
    sunPos: [44, 18, -16],
    emissiveBoost: 0.95,
  },
  {
    id: 'night',
    label: 'Night',
    sky: 0x101c34,
    fog: 0x111f38,
    sunCol: 0x99b8ff,
    sunInt: 0.85,
    hemiInt: 0.42,
    hemiSky: 0x3b5891,
    hemiGround: 0x18202c,
    sunPos: [-28, 38, -26],
    emissiveBoost: 1.6,
  },
];

export type WeatherMode = 'clear' | 'rain' | 'snow';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ControlMode = 'select' | BuildingType | 'demolish';

export type TroopCounts = Record<TroopType, number>;

export type ViewMode = 'world' | 'kingdom';

export type KingdomLandmarkId =
  | 'castle'
  | 'research_lab'
  | 'summon_house'
  | 'hospital'
  | 'alliance_hall'
  | 'fountain'
  | 'storage_house'
  | 'caravan_shop'
  | 'bell_tower'
  | 'main_gate';

export type KingdomPlotBuildingType =
  | 'barracks'
  | 'lumber'
  | 'house'
  | 'farm'
  | 'mine'
  | 'crystal_tower'
  | 'arcane_tower';

export type ResearchKey = 'infantry' | 'archer' | 'cavalry' | 'harvest';

export type ResearchLevels = Record<ResearchKey, number>;

export interface ResearchDef {
  id: ResearchKey;
  name: string;
  effectLabel: string;
  maxLevel: number;
  baseGold: number;
  baseCrystal: number;
  perLevelBonus: number;
}

export const RESEARCH_DEFS: ResearchDef[] = [
  { id: 'infantry', name: 'Khukuri Forging',   effectLabel: '+15% Magar ATK',       maxLevel: 5, baseGold: 45, baseCrystal: 4, perLevelBonus: 0.15 },
  { id: 'archer',   name: 'Composite Bows',    effectLabel: '+15% Limbu DMG',       maxLevel: 5, baseGold: 45, baseCrystal: 5, perLevelBonus: 0.15 },
  { id: 'cavalry',  name: 'Highland Barding',  effectLabel: '+15% Thakuri HP',      maxLevel: 5, baseGold: 55, baseCrystal: 5, perLevelBonus: 0.15 },
  { id: 'harvest',  name: 'Terrace Agronomy',  effectLabel: '+15% Gather & Yield',  maxLevel: 5, baseGold: 40, baseCrystal: 3, perLevelBonus: 0.15 },
];

export interface TradeOffer {
  id: string;
  label: string;
  giveKey: ResourceKey;
  giveAmt: number;
  getKey: ResourceKey;
  getAmt: number;
}

export const TRADE_OFFERS: TradeOffer[] = [
  { id: 'wood_gold',    label: 'Sell Timber',       giveKey: 'wood',  giveAmt: 40, getKey: 'gold',    getAmt: 26 },
  { id: 'stone_gold',   label: 'Sell Cut Stone',    giveKey: 'stone', giveAmt: 35, getKey: 'gold',    getAmt: 28 },
  { id: 'food_wood',    label: 'Barter Grain',      giveKey: 'food',  giveAmt: 30, getKey: 'wood',    getAmt: 36 },
  { id: 'gold_stone',   label: 'Buy Masonry Stone', giveKey: 'gold',  giveAmt: 25, getKey: 'stone',   getAmt: 35 },
  { id: 'gold_food',    label: 'Buy Provisions',    giveKey: 'gold',  giveAmt: 22, getKey: 'food',    getAmt: 38 },
  { id: 'gold_crystal', label: 'Buy Mana Crystal',  giveKey: 'gold',  giveAmt: 55, getKey: 'crystal', getAmt: 5 },
];

export interface KingdomLandmarkDef {
  id: KingdomLandmarkId;
  name: string;
  shortName: string;
  subtitle: string;
  desc: string;
  x: number;
  z: number;
  hitRadius: number;
}

export const KINGDOM_LANDMARKS: KingdomLandmarkDef[] = [
  {
    id: 'castle',
    name: 'Royal Castle',
    shortName: 'Castle',
    subtitle: 'Heart of the Kingdom',
    desc: 'Upgrade your Castle to expand march limit (+50), garrison cap (+150), and unlock 15 additional plot slots.',
    x: 0,
    z: 0.0,
    hitRadius: 3.3,
  },
  {
    id: 'research_lab',
    name: 'Research Lab',
    shortName: 'Research Lab',
    subtitle: 'Royal Observatory',
    desc: 'Study martial forging and terrace agronomy to grant permanent bonuses across your army and economy.',
    x: -8.4,
    z: -7.0,
    hitRadius: 2.2,
  },
  {
    id: 'summon_house',
    name: 'Treasure Summon House',
    shortName: 'Treasure Summon House',
    subtitle: 'Golden Reliquary',
    desc: 'Open timed free reliquary pulls or channel Mana Crystals to summon rich resource caches.',
    x: -8.8,
    z: 0.4,
    hitRadius: 2.3,
  },
  {
    id: 'hospital',
    name: 'Hospital',
    shortName: 'Hospital',
    subtitle: 'Healing Monastery',
    desc: 'Wounded soldiers from World Map battles recover here so you can heal them back into the Citadel garrison.',
    x: 8.4,
    z: -7.0,
    hitRadius: 2.2,
  },
  {
    id: 'alliance_hall',
    name: 'Hall of Alliance',
    shortName: 'Hall of Alliance',
    subtitle: 'Council Pavilion',
    desc: 'Claim periodic alliance tribute scaling with your Castle level and blow the Rally Horn for bonus output.',
    x: 8.8,
    z: 0.4,
    hitRadius: 2.3,
  },
  {
    id: 'fountain',
    name: 'Lotus Water Fountain',
    shortName: 'Lotus Water Fountain',
    subtitle: 'Courtyard Spring',
    desc: 'A living multi-tiered stone fountain flowing with mountain spring water. Trigger a royal surge anytime.',
    x: 0,
    z: 8.4,
    hitRadius: 2.3,
  },
  {
    id: 'storage_house',
    name: 'Storage House',
    shortName: 'Storage House',
    subtitle: 'Vault & Granary',
    desc: 'Oversees combined World and Kingdom resource income and stores an accumulating vault surplus.',
    x: -8.8,
    z: 7.6,
    hitRadius: 2.2,
  },
  {
    id: 'caravan_shop',
    name: 'Carvern Shop',
    shortName: 'Carvern Shop',
    subtitle: 'Merchant Bazaar',
    desc: 'Browse resource packs, speedups, equipment, daily deals, and promo codes at the Carvern Shop.',
    x: -8.4,
    z: 13.4,
    hitRadius: 2.2,
  },
  {
    id: 'bell_tower',
    name: 'Big Bell Watchtower',
    shortName: 'Big Bell Watchtower',
    subtitle: 'Gatehouse Belfry',
    desc: 'Positioned on the right side of the Main Gate to echo across the stone walls and rally troop and tower speed.',
    x: 8.6,
    z: 12.6,
    hitRadius: 2.2,
  },
  {
    id: 'main_gate',
    name: 'Main Gate',
    shortName: 'Main Gate',
    subtitle: 'Southern Wall Portal',
    desc: 'Iron-bound fortress doorway connecting your inner walled kingdom to the 2048×2048 World Map.',
    x: 0,
    z: 18.0,
    hitRadius: 2.9,
  },
];

export interface KingdomPlotSlotDef {
  slotId: number;
  unlockLevel: number;
  x: number;
  z: number;
}

// 20 symmetric buildable plot slots: 10 West Wing + 10 East Wing
// Slots 1–5 unlocked at Citadel Lv.1; Slots 6–20 (15 slots) unlock 3 per level at Lv.2–6
const PLOT_Z_ROWS = [-11.2, -5.6, 0.0, 5.6, 11.2];
export const KINGDOM_PLOT_SLOTS: KingdomPlotSlotDef[] = [
  // West Wing inner column (1–5: unlocked at Lv.1!)
  ...PLOT_Z_ROWS.map((z, i) => ({ slotId: i + 1, unlockLevel: 1, x: -15.6, z })),
  // West Wing outer column (6–10; slot 6 unlocked at Lv.1 so all 6 starter buildings fit inside Kingdom)
  ...PLOT_Z_ROWS.map((z, i) => ({
    slotId: i + 6,
    unlockLevel: i === 0 ? 1 : i < 3 ? 2 : 3,
    x: -19.8,
    z,
  })),
  // East Wing inner column (11–15)
  ...PLOT_Z_ROWS.map((z, i) => ({
    slotId: i + 11,
    unlockLevel: i === 0 ? 3 : i < 4 ? 4 : 5,
    x: 15.6,
    z,
  })),
  // East Wing outer column (16–20)
  ...PLOT_Z_ROWS.map((z, i) => ({
    slotId: i + 16,
    unlockLevel: i < 2 ? 5 : 6,
    x: 19.8,
    z,
  })),
];

export const KINGDOM_PLOT_BUILDINGS: Array<{
  type: KingdomPlotBuildingType;
  name: string;
  shortName: string;
  rateLabel: string;
  cost: Partial<Resources>;
  rate: Partial<Resources>;
}> = [
  { type: 'crystal_tower', name: 'One-Star Crystal Tower', shortName: 'Crystal Tower', rateLabel: '+9% Def · +120 Pwr', cost: { wood: 45, stone: 55, gold: 40 }, rate: {} },
  { type: 'arcane_tower',  name: 'Arcane Crystal Tower',   shortName: 'Arcane Tower',  rateLabel: '+14% Def · +180 Pwr', cost: { wood: 60, stone: 80, gold: 70, crystal: 8 }, rate: {} },
  { type: 'barracks',      name: 'Royal Barracks',         shortName: 'Barracks',      rateLabel: 'Train +1 guard',    cost: { wood: 35, stone: 25, gold: 20 }, rate: {} },
  { type: 'lumber',        name: 'Lumber Mill',            shortName: 'Lumber',        rateLabel: '+2.2 Wood/s',       cost: { wood: 20, gold: 10 },            rate: { wood: 2.2 } },
  { type: 'house',         name: 'Gold House',             shortName: 'Gold',          rateLabel: '+2.4 Gold/s',       cost: { wood: 22, stone: 12 },           rate: { gold: 2.4 } },
  { type: 'farm',          name: 'Windmill Farm',          shortName: 'Farm',          rateLabel: '+2.6 Food/s',       cost: { wood: 16, gold: 6 },             rate: { food: 2.6 } },
  { type: 'mine',          name: 'Stone Quarry',           shortName: 'Stone',         rateLabel: '+2.0 Stone/s',      cost: { wood: 24, stone: 10 },           rate: { stone: 2.0 } },
];

export interface KingdomPlotState {
  slotId: number;
  buildingType: KingdomPlotBuildingType | null;
  level: number;
}

export interface KingdomSaveData {
  plots: KingdomPlotState[];
  research: ResearchLevels;
  wounded: TroopCounts;
  nextFreeSummonAt: number;
  nextTributeAt: number;
  vaultBonus: number;
  bellCooldownUntil: number;
  bellBuffUntil: number;
  rallyBuffUntil: number;
  castleShieldUntil?: number;
}

export interface KingdomSnapshot {
  unlockedPlots: number;
  builtPlots: number;
  totalPlots: number;
  plots: Array<KingdomPlotState & { unlockLevel: number; unlocked: boolean }>;
  research: ResearchLevels;
  wounded: TroopCounts;
  woundedTotal: number;
  hospitalCap: number;
  nextFreeSummonAt: number;
  nextTributeAt: number;
  vaultBonus: number;
  bellCooldownUntil: number;
  bellBuffUntil: number;
  rallyBuffUntil: number;
  castleShieldUntil: number;
  lastSummonText: string;
}

export interface SelectedSnapshot {
  kind: 'building' | 'monster' | 'troop' | 'resource' | 'kingdom_landmark' | 'kingdom_plot' | 'world_landmark';
  id: number;
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  isEnemy?: boolean;
  distance?: number;
  activeUnits?: number;
  // building
  buildingType?: BuildingType;
  level?: number;
  size?: number;
  tx?: number;
  ty?: number;
  desc?: string;
  canTrain?: boolean;
  nextMarchLimit?: number;
  nextGarrisonCap?: number;
  // kingdom selection
  landmarkId?: KingdomLandmarkId;
  slotId?: number;
  slotUnlocked?: boolean;
  slotUnlockLevel?: number;
  slotBuildingType?: KingdomPlotBuildingType | null;
  // compass / km range & timers
  compassLabel?: string;
  distanceKm?: number;
  bearingDeg?: number;
  etaSec?: number;
  finishSec?: number;
  upgradeEndsAt?: number;
  upgradeDurationSec?: number;
  // monster
  monsterType?: MonsterType;
  attack?: number;
  defense?: number;
  reward?: Partial<Resources>;
  // resource
  resType?: ResourceKey;
  resourceKind?: string;
  remaining?: number;
  maxAmt?: number;
  // troop
  troopType?: TroopType;
  troopState?: string;
  carryAmount?: number;
  carryCap?: number;
  carryType?: ResourceKey | null;
  selectedCount?: number;
  // world shrine / congress landmark
  worldLandmarkId?: string;
  shrineTier?: 'C' | 'B' | 'A' | 'congress';
  owner?: 'neutral' | 'player' | 'enemy';
  ownerTag?: string;
  powerBonus?: number;
  rateBonusPct?: number;
  atkBonusPct?: number;
  tributeGold?: number;
  tributeCrystal?: number;
  captureRewardGold?: number;
  captureRewardCrystal?: number;
  lastTributeAt?: number;
  colorHex?: string;
  footprint?: number;
  captureStatus?: LandmarkCaptureStatus;
  shieldUntil?: number;
  garrison?: {
    tier: 1 | 2 | 3 | 4;
    tierLabel: 'T1' | 'T2' | 'T3' | 'T4';
    total: number;
    magar: number;
    limbu: number;
    thakuri: number;
  };
  garrisonMax?: number;
}

export interface MinimapBuilding {
  x: number;
  z: number;
  isEnemy: boolean;
  isCastle: boolean;
}

export interface MinimapLandmark {
  id: string;
  x: number;
  z: number;
  tier: 'C' | 'B' | 'A' | 'congress';
  colorHex: string;
  owner: 'neutral' | 'player' | 'enemy';
  shieldUntil?: number;
  garrisonTierLabel?: 'T1' | 'T2' | 'T3' | 'T4';
  garrisonTotal?: number;
}

export interface MinimapTroop {
  x: number;
  z: number;
  selected: boolean;
}

export interface SelectedAreaSnapshot {
  tx: number;
  ty: number;
  name: string;
  distanceKm: number;
  bearingDeg: number;
  compassLabel: string;
}

export interface GameSnapshot {
  viewMode: ViewMode;
  kingdom: KingdomSnapshot;
  res: Resources;
  rates: Partial<Resources>;
  kills: number;
  troopCount: number;
  garrison: TroopCounts;
  garrisonCapacity: number;
  citadelLevel: number;
  deployedCount: number;
  queuedCount: number;
  availableTroops: TroopCounts;
  marchLimit: number;
  activeMarches: number;
  selectedTroopCount: number;
  buildingsCount: number;
  castlesCount: number;
  roadsCount: number;
  removedResCount: number;
  mode: ControlMode;
  showGrid: boolean;
  timeModeIdx: number;
  weather: WeatherMode;
  camX: number;
  camY: number;
  camDist: number;
  hoverX: number;
  hoverY: number;
  biomeName: string;
  selected: SelectedSnapshot | null;
  selectedCastleAnchor?: { view: 'world' | 'kingdom'; x: number; y: number } | null;
  ownCastleTimerAnchor?: {
    view: 'world' | 'kingdom';
    x: number;
    y: number;
    jobId: number;
    fromLevel: number;
    toLevel: number;
    startedAt: number;
    endsAt: number;
    durationSec: number;
  } | null;
  selectedArea: SelectedAreaSnapshot | null;
  lastSavedAt: number | null;
  lastSaveBytes: number;
  dirtySave: boolean;
  minimapBuildings: MinimapBuilding[];
  minimapTroops: MinimapTroop[];
  trainingQueue: TrainingJob[];
  upgradeJobs: UpgradeJob[];
  activeMissions: MissionSnapshot[];
  castleRotationDeg: number;
  quests: QuestSnapshot[];
  claimableQuestsCount: number;
  graphicsQuality: GraphicsQuality;
  audioVolume: number;
  audioMuted: boolean;
  musicVolume: number;
  musicMuted: boolean;
  showKingdomLabels: boolean;
  minimapLandmarks: MinimapLandmark[];
  kingdomPower: number;
  shrineBuffs: {
    capturedC: number;
    capturedB: number;
    capturedA: number;
    holdsCongress: boolean;
    totalHeld: number;
    maxAllowed: number;
    rateBonusPct: number;
    atkBonusPct: number;
  };
  huntCombo?: {
    count: number;
    remainingSec: number;
    bonusPct: number;
  } | null;
}

export interface SettingsSaveData {
  graphicsQuality: GraphicsQuality;
  audioVolume: number;
  audioMuted: boolean;
  musicVolume?: number;
  musicMuted?: boolean;
}

export interface QuestSaveData {
  claimed: QuestId[];
  bellRings: number;
  tradesDone: number;
  trainsDone: number;
  dispatchesDone: number;
  summonsDone: number;
  gathersDone?: number;
}

export interface SavePayload {
  version: number;
  seed: number;
  savedAt: number;
  res: Resources;
  kills: number;
  timeModeIdx: number;
  weather: WeatherMode;
  showGrid: boolean;
  cam: { x: number; z: number; yaw: number; pitch: number; dist: number };
  buildings: Array<{
    type: BuildingType;
    tx: number;
    ty: number;
    hp: number;
    maxHp: number;
    level: number;
    isEnemy: number;
  }>;
  garrison?: TroopCounts;
  troops: Array<{
    type: TroopType;
    x: number;
    z: number;
    hp: number;
    level: number;
  }>;
  roads: Array<[number, number]>;
  removedRes: Array<[number, number]>;
  killedM: string[];
  removedEnemyCastles: string[];
  kingdom?: KingdomSaveData;
  trainingQueue?: TrainingJob[];
  upgradeJobs?: UpgradeJob[];
  settings?: SettingsSaveData;
  quests?: QuestSaveData;
  worldLandmarks?: Record<
    string,
    {
      owner: 'neutral' | 'player' | 'enemy';
      ownerTag: string;
      hp: number;
      maxHp: number;
      lastTributeAt: number;
      shieldUntil?: number;
      garrison?: {
        tier: 1 | 2 | 3 | 4;
        tierLabel: 'T1' | 'T2' | 'T3' | 'T4';
        total: number;
        magar: number;
        limbu: number;
        thakuri: number;
      };
    }
  >;
}

export function formatCost(cost?: Partial<Resources>): string {
  if (!cost) return '';
  return (Object.entries(cost) as Array<[ResourceKey, number]>)
    .map(([k, v]) => `${v} ${k[0].toUpperCase()}`)
    .join(' · ');
}

export function readSavedGame(): SavePayload | null {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SavePayload;
    if (!data || !data.version) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeSavedGame(payload: SavePayload): { ok: boolean; bytes: number; error?: string } {
  try {
    const json = JSON.stringify(payload);
    window.localStorage.setItem(STORAGE_KEY, json);
    return { ok: true, bytes: json.length };
  } catch (err) {
    return { ok: false, bytes: 0, error: err instanceof Error ? err.message : 'Quota exceeded' };
  }
}

export function clearSavedGame(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/** Deterministic damage formula: max(minDmg, Attack * Mult - Defense) */
export function calculateDamage(attack: number, defense: number, multiplier = 1, minDmg = 2): number {
  return Math.max(minDmg, Math.round(attack * multiplier - defense));
}

export const CASTLE_ROTATION_DEG = 45;
export const CASTLE_ROTATION_RAD = (CASTLE_ROTATION_DEG * Math.PI) / 180;

/** Transforms a courtyard-local (lx, lz) point into rotated 45° world (wx, wz) coordinates (Three.js rotation.y = +theta). */
export function kingdomLocalToWorld(lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(CASTLE_ROTATION_RAD);
  const s = Math.sin(CASTLE_ROTATION_RAD);
  return { x: lx * c + lz * s, z: -lx * s + lz * c };
}

/** Transforms a world (wx, wz) raycast hit into courtyard-local (lx, lz) coordinates. */
export function kingdomWorldToLocal(wx: number, wz: number): { x: number; z: number } {
  const c = Math.cos(CASTLE_ROTATION_RAD);
  const s = Math.sin(CASTLE_ROTATION_RAD);
  return { x: wx * c - wz * s, z: wx * s + wz * c };
}

export const WORLD_TILE_KM = 1.0; // 1 tile = 1.0 km (2048 km × 2048 km realm)
export const COURTYARD_UNIT_KM = 0.02; // 5 courtyard units = 0.10 km

export const TROOP_TRAIN_SECONDS: Record<TroopType, number> = {
  magar: 6,
  limbu: 8,
  thakuri: 10,
};

export function getUpgradeDurationSec(currentLevel: number): number {
  return 8 + Math.max(0, currentLevel - 1) * 6;
}

export function getCompassInfo(
  dx: number,
  dz: number,
  kmPerUnit: number,
): { bearingDeg: number; cardinal: string; km: number; label: string } {
  const distUnits = Math.hypot(dx, dz);
  const km = Math.round(distUnits * kmPerUnit * 100) / 100;
  // North = -Z, East = +X, South = +Z, West = -X
  const rawDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const bearingDeg = Math.round(((rawDeg % 360) + 360) % 360);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(bearingDeg / 45) % 8];
  const kmStr = km >= 1 ? `${km.toFixed(1)} km` : `${km.toFixed(2)} km`;
  return {
    bearingDeg,
    cardinal,
    km,
    label: distUnits < 0.05 ? '0.00 km' : `${cardinal} · ${kmStr}`,
  };
}

export interface TrainingJob {
  id: number;
  type: TroopType;
  startedAt: number;
  endsAt: number;
  durationSec: number;
  sourceName: string;
  count?: number;
  tier?: number;
  customCost?: Partial<Resources>;
}

export interface UpgradeJob {
  id: number;
  kind: 'world_building' | 'kingdom_plot' | 'kingdom_castle';
  targetId: number;
  label: string;
  fromLevel: number;
  toLevel: number;
  startedAt: number;
  endsAt: number;
  durationSec: number;
}

export interface MissionSnapshot {
  squadId: number;
  kind: 'attack' | 'gather' | 'move' | 'return';
  phase?: 'marching' | 'fighting' | 'mining' | 'returning';
  targetName: string;
  targetLevel?: number;
  units: number;
  cardinal: string;
  bearingDeg: number;
  km: number;
  etaSec: number;
  finishSec?: number;
  remainingPct?: number;
  compassLabel: string;
}

/** Deterministic Crystal cost to instantly finish a timed training or upgrade job. */
export function getSpeedUpCrystalCost(msRemaining: number): number {
  return Math.max(1, Math.ceil(Math.max(0, msRemaining) / 12000));
}

export type QuestCategory = 'kingdom' | 'festival';

export type QuestId =
  | 'ring_bell'
  | 'build_plots_2'
  | 'dispatch_squad'
  | 'train_3'
  | 'slay_3'
  | 'research_1'
  | 'trade_1'
  | 'castle_lv2'
  | 'dashain_durga'
  | 'tihar_lights'
  | 'holi_battle'
  | 'maghe_harvest'
  | 'bisket_towers';

export interface QuestDef {
  id: QuestId;
  title: string;
  desc: string;
  goal: number;
  reward: Partial<Resources>;
  category?: QuestCategory;
  festivalTag?: string;
}

export const QUEST_DEFS: QuestDef[] = [
  {
    id: 'ring_bell',
    title: 'Sound the Gatehouse Bell',
    desc: 'Ring the Big Bell Watchtower right of the Main Gate.',
    goal: 1,
    reward: { gold: 40, crystal: 3 },
    category: 'kingdom',
  },
  {
    id: 'build_plots_2',
    title: 'Develop the Courtyard Wings',
    desc: 'Construct buildings on 2 Kingdom plot slots.',
    goal: 2,
    reward: { wood: 55, stone: 45, crystal: 4 },
    category: 'kingdom',
  },
  {
    id: 'dispatch_squad',
    title: 'March Beyond the Walls',
    desc: 'Dispatch a squad to attack or gather on the World Map.',
    goal: 1,
    reward: { food: 45, gold: 35, crystal: 3 },
    category: 'kingdom',
  },
  {
    id: 'train_3',
    title: 'Bolster the Garrison',
    desc: 'Complete or finish 3 troop training orders.',
    goal: 3,
    reward: { food: 60, gold: 50, crystal: 5 },
    category: 'kingdom',
  },
  {
    id: 'slay_3',
    title: 'Secure the Frontier',
    desc: 'Defeat 3 monsters roaming the World Map.',
    goal: 3,
    reward: { gold: 75, stone: 40, crystal: 6 },
    category: 'kingdom',
  },
  {
    id: 'research_1',
    title: 'Royal Observatory Breakthrough',
    desc: 'Upgrade any technology in the Research Lab.',
    goal: 1,
    reward: { gold: 65, crystal: 5 },
    category: 'kingdom',
  },
  {
    id: 'trade_1',
    title: 'Carvern Shop Bargain',
    desc: 'Complete a purchase or trade at the Carvern Shop.',
    goal: 1,
    reward: { wood: 50, food: 50, crystal: 4 },
    category: 'kingdom',
  },
  {
    id: 'castle_lv2',
    title: 'Rise to Citadel Lv.2',
    desc: 'Upgrade your Royal Castle to unlock 3 more plot slots.',
    goal: 2,
    reward: { gold: 120, stone: 80, wood: 80, crystal: 10 },
    category: 'kingdom',
  },
  // --- Nepalese Festival Event Quests ---
  {
    id: 'dashain_durga',
    title: 'Dashain: Durga Victory Event',
    desc: 'Honor Goddess Durga’s triumph by defeating 5 monsters on the World Map.',
    goal: 5,
    reward: { gold: 180, food: 120, crystal: 12 },
    category: 'festival',
    festivalTag: 'Dashain',
  },
  {
    id: 'tihar_lights',
    title: 'Tihar: Festival of Lights Event',
    desc: 'Construct 3 Kingdom courtyard buildings to light the realm with diyo lamps.',
    goal: 3,
    reward: { gold: 140, wood: 110, crystal: 10 },
    category: 'festival',
    festivalTag: 'Tihar',
  },
  {
    id: 'holi_battle',
    title: 'Fagu Purnima (Holi): Battle Event',
    desc: 'Dispatch 3 marching squads to battle or rally under the spring festival banners.',
    goal: 3,
    reward: { gold: 150, food: 100, stone: 80, crystal: 10 },
    category: 'festival',
    festivalTag: 'Fagu Purnima',
  },
  {
    id: 'maghe_harvest',
    title: 'Maghe Sankranti: Harvest Feast Event',
    desc: 'Complete 2 resource gathering trips returning home to fill the winter feast stores.',
    goal: 2,
    reward: { food: 220, wood: 120, gold: 90, crystal: 9 },
    category: 'festival',
    festivalTag: 'Maghe Sankranti',
  },
  {
    id: 'bisket_towers',
    title: 'Bisket Jatra: New Year Tower Event',
    desc: 'Raise your Citadel & Rising Towers to combined Level 3 for the Nepalese New Year.',
    goal: 3,
    reward: { stone: 180, wood: 160, gold: 150, crystal: 15 },
    category: 'festival',
    festivalTag: 'Bisket Jatra',
  },
];

export interface QuestSnapshot {
  id: QuestId;
  title: string;
  desc: string;
  progress: number;
  goal: number;
  complete: boolean;
  claimed: boolean;
  reward: Partial<Resources>;
  category?: QuestCategory;
  festivalTag?: string;
}

