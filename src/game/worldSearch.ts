import { BIOME_INFO, HOME_X, HOME_Y, WORLD_CENTER_X, WORLD_CENTER_Y, WORLD_SIZE, WORLD_TILE_KM, getCompassInfo } from './types';

export type ShrineTier = 'C' | 'B' | 'A' | 'congress';

export type SearchCategory =
  | 'farm'
  | 'lumber'
  | 'stone'
  | 'gold'
  | 'crystal'
  | 'monster'
  | 'shrine_c'
  | 'shrine_b'
  | 'shrine_a'
  | 'congress';

export interface WorldLandmarkDef {
  id: string;
  tier: ShrineTier;
  name: string;
  shortName: string;
  colorHex: string;
  colorNum: number;
  tx: number;
  ty: number;
  footprint: number; // tile footprint (Congress is the biggest!)
  scale: number; // visual scale multiplier
  guardianHp: number;
  guardianAtk: number;
  guardianDef: number;
  powerBonus: number;
  rateBonusPct: number; // % bonus to all resource production when held
  atkBonusPct: number; // % bonus to troop ATK when held
  tributeGold: number;
  tributeCrystal: number;
  captureRewardGold: number;
  captureRewardCrystal: number;
  troopTier: 1 | 2 | 3 | 4;
  tierLabel: 'T1' | 'T2' | 'T3' | 'T4';
  garrisonTotal: number;
  desc: string;
}

export interface LandmarkGarrison {
  tier: 1 | 2 | 3 | 4;
  tierLabel: 'T1' | 'T2' | 'T3' | 'T4';
  total: number;
  magar: number;
  limbu: number;
  thakuri: number;
}

export interface WorldLandmarkState {
  id: string;
  owner: 'neutral' | 'player' | 'enemy';
  ownerTag: string;
  hp: number;
  maxHp: number;
  lastTributeAt: number;
  shieldUntil: number;
  garrison: LandmarkGarrison;
}

export interface SearchResultItem {
  id: string;
  category: SearchCategory;
  name: string;
  subtitle: string;
  tx: number;
  ty: number;
  level?: number;
  amount?: number;
  maxAmount?: number;
  distanceTiles: number;
  distanceKm: number;
  cardinal: string;
  compassLabel: string;
  colorHex: string;
  owner?: 'neutral' | 'player' | 'enemy';
  ownerTag?: string;
  monsterId?: number;
  landmarkId?: string;
}

export type ChatChannel = 'world' | 'alliance';

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  sender: string;
  allianceTag: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
  isPlayer?: boolean;
  coords?: { x: number; y: number; label?: string };
}

export const PLAYER_ALLIANCE_TAG = 'HML';
export const PLAYER_NAME = 'Highland Lord';
export const CHAT_STORAGE_KEY = 'empire_of_2048_chat_v2';

export const MAX_ALLIANCE_SHRINES = 5;
export const DAY_MS = 86_400_000;
export const SHRINE_SHIELD_DAYS = 14;
export const CONGRESS_SHIELD_DAYS = 28;
export const CASTLE_STARTER_SHIELD_DAYS = 14;

export function getLandmarkShieldDurationMs(tier: ShrineTier): number {
  return (tier === 'congress' ? CONGRESS_SHIELD_DAYS : SHRINE_SHIELD_DAYS) * DAY_MS;
}

export function isShieldActive(shieldUntil?: number, now: number = Date.now()): boolean {
  return typeof shieldUntil === 'number' && shieldUntil > now;
}

export function formatShieldDuration(remainingMs: number): string {
  const ms = Math.max(0, remainingMs);
  if (ms <= 0) return 'Open';
  const totalSec = Math.ceil(ms / 1000);
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days >= 1) return `${days}d ${String(hours).padStart(2, '0')}h`;
  if (hours >= 1) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  if (mins >= 1) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export interface TierGarrisonSpec {
  troopTier: 1 | 2 | 3 | 4;
  tierLabel: 'T1' | 'T2' | 'T3' | 'T4';
  totalTroops: number;
  magar: number; // 45% infantry
  limbu: number; // 35% archers
  thakuri: number; // 20% cavalry
  statMultiplier: number;
  guardianHp: number;
  guardianAtk: number;
  guardianDef: number;
}

export const LANDMARK_GARRISON_SIZE = 100_000;

/**
 * Deterministic T1–T4 garrison stats for every shrine tier and Imperial Congress.
 * Every landmark stations 100,000 troops split 45% Infantry / 35% Archers / 20% Cavalry.
 */
export const TIER_GARRISON_SPECS: Record<ShrineTier, TierGarrisonSpec> = {
  C: {
    troopTier: 1,
    tierLabel: 'T1',
    totalTroops: LANDMARK_GARRISON_SIZE,
    magar: 45_000,
    limbu: 35_000,
    thakuri: 20_000,
    statMultiplier: 1.0,
    guardianHp: 280,
    guardianAtk: 14,
    guardianDef: 4,
  },
  B: {
    troopTier: 2,
    tierLabel: 'T2',
    totalTroops: LANDMARK_GARRISON_SIZE,
    magar: 45_000,
    limbu: 35_000,
    thakuri: 20_000,
    statMultiplier: 1.7,
    guardianHp: 520,
    guardianAtk: 24,
    guardianDef: 7,
  },
  A: {
    troopTier: 3,
    tierLabel: 'T3',
    totalTroops: LANDMARK_GARRISON_SIZE,
    magar: 45_000,
    limbu: 35_000,
    thakuri: 20_000,
    statMultiplier: 2.6,
    guardianHp: 860,
    guardianAtk: 36,
    guardianDef: 11,
  },
  congress: {
    troopTier: 4,
    tierLabel: 'T4',
    totalTroops: LANDMARK_GARRISON_SIZE,
    magar: 45_000,
    limbu: 35_000,
    thakuri: 20_000,
    statMultiplier: 4.0,
    guardianHp: 1600,
    guardianAtk: 56,
    guardianDef: 16,
  },
};

export function getLandmarkGarrisonSpec(tier: ShrineTier): TierGarrisonSpec {
  return TIER_GARRISON_SPECS[tier];
}

export function createFullLandmarkGarrison(tier: ShrineTier): LandmarkGarrison {
  const s = TIER_GARRISON_SPECS[tier];
  return {
    tier: s.troopTier,
    tierLabel: s.tierLabel,
    total: s.totalTroops,
    magar: s.magar,
    limbu: s.limbu,
    thakuri: s.thakuri,
  };
}

export function computeGarrisonByHp(
  tier: ShrineTier,
  hp: number,
  maxHp: number,
): LandmarkGarrison {
  const s = TIER_GARRISON_SPECS[tier];
  const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  if (ratio <= 0) {
    return { tier: s.troopTier, tierLabel: s.tierLabel, total: 0, magar: 0, limbu: 0, thakuri: 0 };
  }
  if (ratio >= 1) {
    return createFullLandmarkGarrison(tier);
  }
  const magar = Math.round(s.magar * ratio);
  const limbu = Math.round(s.limbu * ratio);
  const thakuri = Math.round(s.thakuri * ratio);
  return {
    tier: s.troopTier,
    tierLabel: s.tierLabel,
    total: magar + limbu + thakuri,
    magar,
    limbu,
    thakuri,
  };
}

export function formatTroopCompact(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(count % 1_000_000 === 0 ? 0 : 1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count % 1_000 === 0 ? 0 : 1)}k`;
  return String(Math.max(0, Math.round(count)));
}

export interface LandmarkLink {
  fromId: string;
  toId: string;
  fromTier: ShrineTier;
  toTier: ShrineTier;
}

export type LandmarkCaptureReason =
  | 'ok'
  | 'already_owned'
  | 'shielded'
  | 'limit_reached'
  | 'missing_link';

export interface LandmarkCaptureStatus {
  canCapture: boolean;
  reason: LandmarkCaptureReason;
  heldCount: number;
  maxCount: number;
  requiredIds: string[];
  requiredNames: string[];
  heldRequiredIds: string[];
  shieldUntil?: number;
  shieldRemainingMs?: number;
}

export const TIER_COUNTS = {
  C: 14,
  B: 6,
  A: 4,
  congress: 1,
} as const;

export const SHRINE_TIER_META: Record<
  ShrineTier,
  { label: string; colorHex: string; colorNum: number; beamColor: number; ringLabel: string }
> = {
  C: {
    label: 'C Shrine',
    colorHex: '#38bdf8',
    colorNum: 0x38bdf8,
    beamColor: 0x0ea5e9,
    ringLabel: 'Blue Light',
  },
  B: {
    label: 'B Shrine',
    colorHex: '#a855f7',
    colorNum: 0xa855f7,
    beamColor: 0x9333ea,
    ringLabel: 'Purple Light',
  },
  A: {
    label: 'A Shrine',
    colorHex: '#ef4444',
    colorNum: 0xef4444,
    beamColor: 0xdc2626,
    ringLabel: 'Red Light',
  },
  congress: {
    label: 'Congress',
    colorHex: '#facc15',
    colorNum: 0xfacc15,
    beamColor: 0xfbbf24,
    ringLabel: 'Imperial Gold',
  },
};

const C_SHRINE_NAMES = [
  'Azure Mist Shrine',
  'Sapphire Peak Shrine',
  'Cobalt Brook Shrine',
  'Cerulean Gate Shrine',
  'Frostwave Shrine',
  'Skylight Shrine',
  'Indigo Ridge Shrine',
  'Glacier Dew Shrine',
  'Blue Lotus Shrine',
  'Dawnpool Shrine',
  'Tidecrest Shrine',
  'Starwell Shrine',
  'Cloudbrook Shrine',
  'Celestial Pond Shrine',
];

const B_SHRINE_NAMES = [
  'Amethyst Sanctum',
  'Violet Spire Shrine',
  'Dusk Orchid Shrine',
  'Obsidian Iris Shrine',
  'Mystic Veil Shrine',
  'Twilight Crown Shrine',
];

const A_SHRINE_NAMES = [
  'Crimson Dawn Shrine',
  'Ruby War Sanctum',
  'Scarlet Dragon Shrine',
  'Bloodstone Bastion',
];

/** Imperial Congress stands at the exact world center (1024, 1024). */
export const CONGRESS_POS = { tx: WORLD_CENTER_X, ty: WORLD_CENTER_Y };

/** Minimum distance in km (and tiles when WORLD_TILE_KM = 1.0) between every shrine & Congress. */
export const MIN_SHRINE_SPACING_KM = 250;
export const MIN_SHRINE_SPACING_TILES = MIN_SHRINE_SPACING_KM / WORLD_TILE_KM;

function clampTile(v: number): number {
  return Math.max(48, Math.min(WORLD_SIZE - 48, Math.round(v)));
}

function respectsSpacing(
  tx: number,
  ty: number,
  existing: Array<{ tx: number; ty: number }>,
  minSep: number,
): boolean {
  for (const e of existing) {
    if (Math.hypot(tx - e.tx, ty - e.ty) < minSep) return false;
  }
  return true;
}

/**
 * Ensures a landmark sits on walkable ground if terrainData is available,
 * while strictly keeping at least `minSep` tiles from every other landmark.
 */
function snapToWalkableTile(
  tx: number,
  ty: number,
  terrainData?: Uint8Array,
  existing: Array<{ tx: number; ty: number }> = [],
  minSep = 0,
): { tx: number; ty: number } {
  const cx = clampTile(tx);
  const cy = clampTile(ty);
  if (!terrainData || terrainData.length !== WORLD_SIZE * WORLD_SIZE) {
    return { tx: cx, ty: cy };
  }
  const isOk = (x: number, y: number) => {
    if (x < 32 || y < 32 || x >= WORLD_SIZE - 32 || y >= WORLD_SIZE - 32) return false;
    const t = terrainData[y * WORLD_SIZE + x];
    if (!BIOME_INFO[t]?.walk) return false;
    return minSep <= 0 || respectsSpacing(x, y, existing, minSep);
  };
  if (isOk(cx, cy)) return { tx: cx, ty: cy };
  for (let r = 2; r <= 96; r += 2) {
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const nx = clampTile(cx + Math.cos(a) * r);
      const ny = clampTile(cy + Math.sin(a) * r);
      if (isOk(nx, ny)) return { tx: nx, ty: ny };
    }
  }
  // Keep geometric separation even if terrain nearby is steep/water
  return { tx: cx, ty: cy };
}

/**
 * Generates the exact deterministic world landmarks across the 2048×2048 km realm:
 * - 1 Congress at exact center (1024, 1024)
 * - 4 A Shrines (Red light) on the 280 km inner ring (~396 km apart)
 * - 6 B Shrines (Purple light) on the 560 km mid ring (~560 km apart)
 * - 14 C Shrines (Blue light) on the 850 km outer ring (~378 km apart)
 * Every single shrine is strictly >= 250 km from Congress and every other shrine.
 */
export function generateWorldLandmarks(terrainData?: Uint8Array): WorldLandmarkDef[] {
  const list: WorldLandmarkDef[] = [];
  const placed: Array<{ tx: number; ty: number }> = [];

  // 1. Imperial Congress — EXACT WORLD CENTER (1024, 1024) & BIGGEST BUILDING
  const congPos = { tx: CONGRESS_POS.tx, ty: CONGRESS_POS.ty };
  placed.push(congPos);
  list.push({
    id: 'congress_1',
    tier: 'congress',
    name: 'Imperial Congress',
    shortName: 'Congress',
    colorHex: SHRINE_TIER_META.congress.colorHex,
    colorNum: SHRINE_TIER_META.congress.colorNum,
    tx: congPos.tx,
    ty: congPos.ty,
    footprint: 7,
    scale: 1.85,
    guardianHp: TIER_GARRISON_SPECS.congress.guardianHp,
    guardianAtk: TIER_GARRISON_SPECS.congress.guardianAtk,
    guardianDef: TIER_GARRISON_SPECS.congress.guardianDef,
    powerBonus: 5000,
    rateBonusPct: 25,
    atkBonusPct: 20,
    tributeGold: 220,
    tributeCrystal: 30,
    captureRewardGold: 900,
    captureRewardCrystal: 140,
    troopTier: TIER_GARRISON_SPECS.congress.troopTier,
    tierLabel: TIER_GARRISON_SPECS.congress.tierLabel,
    garrisonTotal: TIER_GARRISON_SPECS.congress.totalTroops,
    desc: 'Supreme seat of the realm at the world center (1024, 1024). Defended by 100,000 T4 elite troops (+25% Production, +20% Army ATK).',
  });

  // 2. Four (4) A Shrines — Red light (280 km diagonal ring around Congress)
  for (let i = 0; i < TIER_COUNTS.A; i++) {
    const angle = (i / TIER_COUNTS.A) * Math.PI * 2 + Math.PI / 4;
    const radius = 280;
    const rawX = congPos.tx + Math.cos(angle) * radius;
    const rawY = congPos.ty + Math.sin(angle) * radius;
    const pos = snapToWalkableTile(rawX, rawY, terrainData, placed, MIN_SHRINE_SPACING_TILES);
    placed.push(pos);
    list.push({
      id: `shrine_a_${i + 1}`,
      tier: 'A',
      name: A_SHRINE_NAMES[i],
      shortName: `A-${i + 1}`,
      colorHex: SHRINE_TIER_META.A.colorHex,
      colorNum: SHRINE_TIER_META.A.colorNum,
      tx: pos.tx,
      ty: pos.ty,
      footprint: 3,
      scale: 1.25,
      guardianHp: TIER_GARRISON_SPECS.A.guardianHp,
      guardianAtk: TIER_GARRISON_SPECS.A.guardianAtk,
      guardianDef: TIER_GARRISON_SPECS.A.guardianDef,
      powerBonus: 1800,
      rateBonusPct: 10,
      atkBonusPct: 10,
      tributeGold: 110,
      tributeCrystal: 15,
      captureRewardGold: 420,
      captureRewardCrystal: 55,
      troopTier: TIER_GARRISON_SPECS.A.troopTier,
      tierLabel: TIER_GARRISON_SPECS.A.tierLabel,
      garrisonTotal: TIER_GARRISON_SPECS.A.totalTroops,
      desc: 'Tier A Red-Light War Shrine guarded by 100,000 T3 troops. Grants +10% Production and +10% Army ATK.',
    });
  }

  // 3. Six (6) B Shrines — Purple light (560 km hexagonal ring around Congress)
  for (let i = 0; i < TIER_COUNTS.B; i++) {
    const angle = (i / TIER_COUNTS.B) * Math.PI * 2 + Math.PI / 6;
    const radius = 560;
    const rawX = congPos.tx + Math.cos(angle) * radius;
    const rawY = congPos.ty + Math.sin(angle) * radius;
    const pos = snapToWalkableTile(rawX, rawY, terrainData, placed, MIN_SHRINE_SPACING_TILES);
    placed.push(pos);
    list.push({
      id: `shrine_b_${i + 1}`,
      tier: 'B',
      name: B_SHRINE_NAMES[i],
      shortName: `B-${i + 1}`,
      colorHex: SHRINE_TIER_META.B.colorHex,
      colorNum: SHRINE_TIER_META.B.colorNum,
      tx: pos.tx,
      ty: pos.ty,
      footprint: 3,
      scale: 1.05,
      guardianHp: TIER_GARRISON_SPECS.B.guardianHp,
      guardianAtk: TIER_GARRISON_SPECS.B.guardianAtk,
      guardianDef: TIER_GARRISON_SPECS.B.guardianDef,
      powerBonus: 950,
      rateBonusPct: 5,
      atkBonusPct: 6,
      tributeGold: 65,
      tributeCrystal: 9,
      captureRewardGold: 240,
      captureRewardCrystal: 30,
      troopTier: TIER_GARRISON_SPECS.B.troopTier,
      tierLabel: TIER_GARRISON_SPECS.B.tierLabel,
      garrisonTotal: TIER_GARRISON_SPECS.B.totalTroops,
      desc: 'Tier B Purple-Light Arcane Shrine guarded by 100,000 T2 troops. Grants +5% Production and +6% Army ATK.',
    });
  }

  // 4. Fourteen (14) C Shrines — Blue light (850 km outer ring; chord = 378 km >= 250 km)
  for (let i = 0; i < TIER_COUNTS.C; i++) {
    const angle = (i / TIER_COUNTS.C) * Math.PI * 2 + 0.11;
    const radius = 850;
    const rawX = congPos.tx + Math.cos(angle) * radius;
    const rawY = congPos.ty + Math.sin(angle) * radius;
    const pos = snapToWalkableTile(rawX, rawY, terrainData, placed, MIN_SHRINE_SPACING_TILES);
    placed.push(pos);
    list.push({
      id: `shrine_c_${i + 1}`,
      tier: 'C',
      name: C_SHRINE_NAMES[i],
      shortName: `C-${i + 1}`,
      colorHex: SHRINE_TIER_META.C.colorHex,
      colorNum: SHRINE_TIER_META.C.colorNum,
      tx: pos.tx,
      ty: pos.ty,
      footprint: 2,
      scale: 0.9,
      guardianHp: TIER_GARRISON_SPECS.C.guardianHp,
      guardianAtk: TIER_GARRISON_SPECS.C.guardianAtk,
      guardianDef: TIER_GARRISON_SPECS.C.guardianDef,
      powerBonus: 420,
      rateBonusPct: 2.5,
      atkBonusPct: 2.5,
      tributeGold: 32,
      tributeCrystal: 4,
      captureRewardGold: 110,
      captureRewardCrystal: 14,
      troopTier: TIER_GARRISON_SPECS.C.troopTier,
      tierLabel: TIER_GARRISON_SPECS.C.tierLabel,
      garrisonTotal: TIER_GARRISON_SPECS.C.totalTroops,
      desc: 'Tier C Blue-Light Sanctum guarded by 100,000 T1 troops. First conquest granting +2.5% Production and +2.5% Army ATK.',
    });
  }

  return list;
}

/** Deterministic initial ownership/state for every shrine & Congress. */
export function createInitialLandmarkStates(
  defs: WorldLandmarkDef[],
  now: number = Date.now(),
): Record<string, WorldLandmarkState> {
  const states: Record<string, WorldLandmarkState> = {};
  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    const isEnemy =
      d.tier === 'congress'
        ? true
        : d.tier === 'A'
          ? i % 2 === 0
          : d.tier === 'B'
            ? i % 3 === 0
            : false;
    // Every landmark starts with a protective barrier shield:
    // Imperial Congress for 28 days; all C, B, and A shrines (including neutral) for 14 days.
    // When the timer expires, the barrier dissolves automatically (shieldUntil = -1).
    const shieldUntil = now + getLandmarkShieldDurationMs(d.tier);
    states[d.id] = {
      id: d.id,
      owner: isEnemy ? 'enemy' : 'neutral',
      ownerTag: isEnemy ? (d.tier === 'congress' ? 'IMP' : d.tier === 'A' ? 'YAK' : 'EVR') : '',
      hp: d.guardianHp,
      maxHp: d.guardianHp,
      lastTributeAt: 0,
      shieldUntil,
      garrison: createFullLandmarkGarrison(d.tier),
    };
  }
  return states;
}

/**
 * Builds the deterministic nearest-neighbor progression graph:
 * - Every C Shrine links to its nearest B Shrine (guaranteeing every B has >= 1 incoming C).
 * - Every B Shrine links to its nearest A Shrine (guaranteeing every A has >= 1 incoming B).
 * - Every A Shrine links directly to the Imperial Congress.
 */
export function buildLandmarkLinks(defs: WorldLandmarkDef[]): LandmarkLink[] {
  const cList = defs.filter((d) => d.tier === 'C');
  const bList = defs.filter((d) => d.tier === 'B');
  const aList = defs.filter((d) => d.tier === 'A');
  const congress = defs.find((d) => d.tier === 'congress');

  const links: LandmarkLink[] = [];
  const edgeKeys = new Set<string>();
  const addLink = (from: WorldLandmarkDef, to: WorldLandmarkDef) => {
    const key = `${from.id}->${to.id}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    links.push({ fromId: from.id, toId: to.id, fromTier: from.tier, toTier: to.tier });
  };
  const nearest = (src: WorldLandmarkDef, pool: WorldLandmarkDef[]): WorldLandmarkDef | undefined => {
    let best: WorldLandmarkDef | undefined;
    let bestD = Infinity;
    for (const cand of pool) {
      const d = Math.hypot(src.tx - cand.tx, src.ty - cand.ty);
      if (d < bestD) {
        bestD = d;
        best = cand;
      }
    }
    return best;
  };

  const incomingB = new Set<string>();
  for (const c of cList) {
    const nb = nearest(c, bList);
    if (nb) {
      addLink(c, nb);
      incomingB.add(nb.id);
    }
  }
  for (const b of bList) {
    if (!incomingB.has(b.id)) {
      const nc = nearest(b, cList);
      if (nc) addLink(nc, b);
    }
  }

  const incomingA = new Set<string>();
  for (const b of bList) {
    const na = nearest(b, aList);
    if (na) {
      addLink(b, na);
      incomingA.add(na.id);
    }
  }
  for (const a of aList) {
    if (!incomingA.has(a.id)) {
      const nb = nearest(a, bList);
      if (nb) addLink(nb, a);
    }
  }

  if (congress) {
    for (const a of aList) addLink(a, congress);
  }

  return links;
}

/** Counts total shrines + Congress currently occupied by the given alliance tag (default: player alliance). */
export function countAllianceLandmarks(
  states: Record<string, WorldLandmarkState>,
  ownerTag: string = PLAYER_ALLIANCE_TAG,
): number {
  let count = 0;
  const targetIsPlayer = ownerTag === PLAYER_ALLIANCE_TAG;
  for (const st of Object.values(states)) {
    if (!st) continue;
    if (targetIsPlayer ? st.owner === 'player' : st.owner === 'enemy' && st.ownerTag === ownerTag) {
      count++;
    }
  }
  return count;
}

/**
 * Evaluates whether an alliance may capture a landmark under:
 * 1) Max 5 landmarks per alliance (C + B + A + Congress combined)
 * 2) Connected chain rule: C is open entry; B/A/Congress require holding a directly linked lower-tier shrine.
 */
export function getLandmarkCaptureStatus(
  landmarkId: string,
  defs: WorldLandmarkDef[],
  states: Record<string, WorldLandmarkState>,
  links: LandmarkLink[],
  ownerTag: string = PLAYER_ALLIANCE_TAG,
  now: number = Date.now(),
): LandmarkCaptureStatus {
  const def = defs.find((d) => d.id === landmarkId);
  const st = states[landmarkId];
  const heldCount = countAllianceLandmarks(states, ownerTag);
  const maxCount = MAX_ALLIANCE_SHRINES;
  const targetIsPlayer = ownerTag === PLAYER_ALLIANCE_TAG;

  const isHeldByUs = (id: string) => {
    const s = states[id];
    if (!s) return false;
    return targetIsPlayer ? s.owner === 'player' : s.owner === 'enemy' && s.ownerTag === ownerTag;
  };

  if (!def || !st) {
    return {
      canCapture: false,
      reason: 'missing_link',
      heldCount,
      maxCount,
      requiredIds: [],
      requiredNames: [],
      heldRequiredIds: [],
    };
  }

  const incomingLinks = links.filter((l) => l.toId === def.id);
  const requiredIds = incomingLinks.map((l) => l.fromId);
  const requiredNames = requiredIds.map((id) => defs.find((d) => d.id === id)?.name ?? id);
  const heldRequiredIds = requiredIds.filter((id) => isHeldByUs(id));
  const shieldUntil = st.shieldUntil || 0;
  const shieldRemainingMs = Math.max(0, shieldUntil - now);

  if (isHeldByUs(def.id)) {
    return {
      canCapture: false,
      reason: 'already_owned',
      heldCount,
      maxCount,
      requiredIds,
      requiredNames,
      heldRequiredIds,
      shieldUntil,
      shieldRemainingMs,
    };
  }

  if (shieldRemainingMs > 0) {
    return {
      canCapture: false,
      reason: 'shielded',
      heldCount,
      maxCount,
      requiredIds,
      requiredNames,
      heldRequiredIds,
      shieldUntil,
      shieldRemainingMs,
    };
  }

  if (def.tier !== 'C' && heldRequiredIds.length === 0) {
    return {
      canCapture: false,
      reason: 'missing_link',
      heldCount,
      maxCount,
      requiredIds,
      requiredNames,
      heldRequiredIds,
      shieldUntil,
      shieldRemainingMs,
    };
  }

  if (heldCount >= maxCount) {
    return {
      canCapture: false,
      reason: 'limit_reached',
      heldCount,
      maxCount,
      requiredIds,
      requiredNames,
      heldRequiredIds,
      shieldUntil,
      shieldRemainingMs,
    };
  }

  return {
    canCapture: true,
    reason: 'ok',
    heldCount,
    maxCount,
    requiredIds,
    requiredNames,
    heldRequiredIds,
    shieldUntil,
    shieldRemainingMs,
  };
}

/** Computes aggregate Empire buffs granted by player-captured Shrines & Congress. */
export function computeLandmarkBuffs(
  defs: WorldLandmarkDef[],
  states: Record<string, WorldLandmarkState>,
): {
  capturedC: number;
  capturedB: number;
  capturedA: number;
  holdsCongress: boolean;
  totalHeld: number;
  maxAllowed: number;
  rateBonusPct: number;
  atkBonusPct: number;
  powerBonus: number;
} {
  let capturedC = 0;
  let capturedB = 0;
  let capturedA = 0;
  let holdsCongress = false;
  let rateBonusPct = 0;
  let atkBonusPct = 0;
  let powerBonus = 0;

  for (const d of defs) {
    const st = states[d.id];
    if (!st || st.owner !== 'player') continue;
    if (d.tier === 'C') capturedC++;
    else if (d.tier === 'B') capturedB++;
    else if (d.tier === 'A') capturedA++;
    else if (d.tier === 'congress') holdsCongress = true;
    rateBonusPct += d.rateBonusPct;
    atkBonusPct += d.atkBonusPct;
    powerBonus += d.powerBonus;
  }

  const totalHeld = capturedC + capturedB + capturedA + (holdsCongress ? 1 : 0);
  return {
    capturedC,
    capturedB,
    capturedA,
    holdsCongress,
    totalHeld,
    maxAllowed: MAX_ALLIANCE_SHRINES,
    rateBonusPct,
    atkBonusPct,
    powerBonus,
  };
}

export function sortSearchResults(results: SearchResultItem[]): SearchResultItem[] {
  return [...results].sort((a, b) => a.distanceTiles - b.distanceTiles);
}

export function filterLandmarkSearch(
  defs: WorldLandmarkDef[],
  states: Record<string, WorldLandmarkState>,
  category: 'shrine_c' | 'shrine_b' | 'shrine_a' | 'congress',
  originX: number,
  originY: number,
): SearchResultItem[] {
  const tierMap: Record<'shrine_c' | 'shrine_b' | 'shrine_a' | 'congress', ShrineTier> = {
    shrine_c: 'C',
    shrine_b: 'B',
    shrine_a: 'A',
    congress: 'congress',
  };
  const tier = tierMap[category];
  const items: SearchResultItem[] = [];
  for (const d of defs) {
    if (d.tier !== tier) continue;
    const st = states[d.id];
    const dist = Math.round(Math.hypot(d.tx - originX, d.ty - originY));
    const comp = getCompassInfo(d.tx - originX, d.ty - originY, WORLD_TILE_KM);
    const status =
      st?.owner === 'player'
        ? `Held [${PLAYER_ALLIANCE_TAG}]`
        : st?.owner === 'enemy'
          ? `Held [${st.ownerTag || 'RIVAL'}]`
          : 'Neutral';
    items.push({
      id: d.id,
      category,
      name: d.name,
      subtitle: `${status} · +${d.rateBonusPct}% Prod · ${comp.label}`,
      tx: d.tx,
      ty: d.ty,
      distanceTiles: dist,
      distanceKm: comp.km,
      cardinal: comp.cardinal,
      compassLabel: comp.label,
      colorHex: d.colorHex,
      owner: st?.owner ?? 'neutral',
      ownerTag: st?.ownerTag ?? '',
      landmarkId: d.id,
    });
  }
  return sortSearchResults(items);
}

/** Extracts an optional `(x, y)` coordinate pair from chat text for clickable map jumps. */
export function parseCoordsFromText(text: string): { x: number; y: number } | null {
  const m = text.match(/\(?\b(\d{1,4})\s*,\s*(\d{1,4})\b\)?/);
  if (!m) return null;
  const x = parseInt(m[1], 10);
  const y = parseInt(m[2], 10);
  if (Number.isNaN(x) || Number.isNaN(y)) return null;
  if (x < 0 || x >= WORLD_SIZE || y < 0 || y >= WORLD_SIZE) return null;
  return { x, y };
}

/** Builds rich initial World & Alliance chat messages with real clickable shrine/Congress coordinates. */
export function createSeedChatMessages(defs: WorldLandmarkDef[]): ChatMessage[] {
  const cong = defs.find((d) => d.tier === 'congress');
  const shrineA = defs.find((d) => d.tier === 'A');
  const shrineB = defs.find((d) => d.tier === 'B');
  const shrineC = defs.find((d) => d.tier === 'C');
  const now = Date.now();
  return [
    {
      id: 'seed_w_1',
      channel: 'world',
      sender: 'Realm Herald',
      allianceTag: 'SYS',
      text: `Imperial Congress stands at exact center (${cong?.tx ?? WORLD_CENTER_X}, ${cong?.ty ?? WORLD_CENTER_Y}). All 24 Shrines are spaced 250+ km apart!`,
      timestamp: now - 420_000,
      isSystem: true,
      coords: cong ? { x: cong.tx, y: cong.ty, label: 'Congress' } : undefined,
    },
    {
      id: 'seed_w_2',
      channel: 'world',
      sender: 'EverestKahn',
      allianceTag: 'EVR',
      text: `Scouts spotted a Red A Shrine at (${shrineA?.tx ?? WORLD_CENTER_X + 198}, ${shrineA?.ty ?? WORLD_CENTER_Y + 198}), 280 km from Congress!`,
      timestamp: now - 280_000,
      coords: shrineA ? { x: shrineA.tx, y: shrineA.ty, label: shrineA.name } : undefined,
    },
    {
      id: 'seed_w_3',
      channel: 'world',
      sender: 'SnowWolf',
      allianceTag: 'YAK',
      text: 'Just finished upgrading my Crystal Tower to Lv.3 — fire dragons drop tons of mana crystals!',
      timestamp: now - 165_000,
    },
    {
      id: 'seed_w_4',
      channel: 'world',
      sender: 'LotusQueen',
      allianceTag: 'SKY',
      text: `Purple B Shrine at (${shrineB?.tx ?? WORLD_CENTER_X + 485}, ${shrineB?.ty ?? WORLD_CENTER_Y + 280}) gives +5% production & +6% ATK.`,
      timestamp: now - 90_000,
      coords: shrineB ? { x: shrineB.tx, y: shrineB.ty, label: shrineB.name } : undefined,
    },
    {
      id: 'seed_a_1',
      channel: 'alliance',
      sender: 'Commander Tenzin',
      allianceTag: PLAYER_ALLIANCE_TAG,
      text: `Welcome back, ${PLAYER_NAME}! Use the World Atlas icon below to inspect all 24 shrines & central Congress.`,
      timestamp: now - 310_000,
      coords: shrineC ? { x: shrineC.tx, y: shrineC.ty, label: shrineC.name } : undefined,
    },
    {
      id: 'seed_a_2',
      channel: 'alliance',
      sender: 'Scout Pemba',
      allianceTag: PLAYER_ALLIANCE_TAG,
      text: 'Bookmark monsters, rich gold mines, and buildings from their Inspector panel so you never lose a spot!',
      timestamp: now - 190_000,
    },
    {
      id: 'seed_a_3',
      channel: 'alliance',
      sender: 'Warden Maya',
      allianceTag: PLAYER_ALLIANCE_TAG,
      text: `Imperial Congress is right at (${cong?.tx ?? WORLD_CENTER_X}, ${cong?.ty ?? WORLD_CENTER_Y}). Rally when ready!`,
      timestamp: now - 75_000,
      coords: cong ? { x: cong.tx, y: cong.ty, label: 'Congress' } : undefined,
    },
  ];
}

export function sanitizeChatText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 220);
}

export function readChatMessages(fallback: ChatMessage[]): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed) || parsed.length === 0) return fallback;
    return parsed.slice(-120);
  } catch {
    return fallback;
  }
}

export function writeChatMessages(messages: ChatMessage[]): void {
  try {
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-120)));
  } catch {
    // ignore storage quota errors
  }
}

export const SIMULATED_WORLD_CHATTER: Array<{ sender: string; tag: string; text: string }> = [
  { sender: 'IronYak', tag: 'YAK', text: 'Farming gold veins south of the valley — great yield today.' },
  { sender: 'TaraSky', tag: 'SKY', text: 'Who needs help rallying a Level 8 Fire Dragon?' },
  { sender: 'Kailash', tag: 'EVR', text: 'Keep upgrading your Research Lab! Composite Bows shreds golems.' },
  { sender: 'Mustang', tag: 'KNG', text: 'Just hit 3,000 Kingdom Power after taking a Blue C Shrine!' },
  { sender: 'NagaKing', tag: 'DRG', text: 'Any alliance holding a Red A Shrine gets huge Congress advantage.' },
];

export const SIMULATED_ALLIANCE_CHATTER: Array<{ sender: string; text: string }> = [
  { sender: 'Commander Tenzin', text: 'Nice marching pace everyone — check our captured shrines for Tribute.' },
  { sender: 'Scout Pemba', text: 'Remember to heal wounded troops inside the Hospital after big battles.' },
  { sender: 'Warden Maya', text: 'Ring the Big Bell Watchtower before dispatching armies for +20% speed!' },
];
