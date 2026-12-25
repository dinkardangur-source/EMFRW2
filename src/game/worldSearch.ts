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
  desc: string;
}

export interface WorldLandmarkState {
  id: string;
  owner: 'neutral' | 'player' | 'enemy';
  ownerTag: string;
  hp: number;
  maxHp: number;
  lastTributeAt: number;
  shieldUntil: number;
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
    guardianHp: 1400,
    guardianAtk: 42,
    guardianDef: 12,
    powerBonus: 5000,
    rateBonusPct: 25,
    atkBonusPct: 20,
    tributeGold: 220,
    tributeCrystal: 30,
    captureRewardGold: 900,
    captureRewardCrystal: 140,
    desc: 'Supreme seat of the realm at the world center (1024, 1024). Grants +25% Production, +20% Army ATK, and Royal Tribute.',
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
      guardianHp: 720,
      guardianAtk: 28,
      guardianDef: 8,
      powerBonus: 1800,
      rateBonusPct: 10,
      atkBonusPct: 10,
      tributeGold: 110,
      tributeCrystal: 15,
      captureRewardGold: 420,
      captureRewardCrystal: 55,
      desc: 'Tier A Red-Light War Shrine guarding the Congress. Grants +10% Production and +10% Army ATK.',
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
      guardianHp: 440,
      guardianAtk: 20,
      guardianDef: 5,
      powerBonus: 950,
      rateBonusPct: 5,
      atkBonusPct: 6,
      tributeGold: 65,
      tributeCrystal: 9,
      captureRewardGold: 240,
      captureRewardCrystal: 30,
      desc: 'Tier B Purple-Light Arcane Shrine. Grants +5% Production and +6% Army ATK.',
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
      guardianHp: 210,
      guardianAtk: 12,
      guardianDef: 3,
      powerBonus: 420,
      rateBonusPct: 2.5,
      atkBonusPct: 2.5,
      tributeGold: 32,
      tributeCrystal: 4,
      captureRewardGold: 110,
      captureRewardCrystal: 14,
      desc: 'Tier C Blue-Light Sanctum. Easy first conquest granting +2.5% Production and +2.5% Army ATK.',
    });
  }

  return list;
}

/** Deterministic initial ownership/state for every shrine & Congress. */
export function createInitialLandmarkStates(defs: WorldLandmarkDef[]): Record<string, WorldLandmarkState> {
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
    states[d.id] = {
      id: d.id,
      owner: isEnemy ? 'enemy' : 'neutral',
      ownerTag: isEnemy ? (d.tier === 'congress' ? 'IMP' : d.tier === 'A' ? 'YAK' : 'EVR') : '',
      hp: d.guardianHp,
      maxHp: d.guardianHp,
      lastTributeAt: 0,
      shieldUntil: 0,
    };
  }
  return states;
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

  return { capturedC, capturedB, capturedA, holdsCongress, rateBonusPct, atkBonusPct, powerBonus };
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
