// Pure gameplay logic & persistence for Monument Protection, Kingdom Rankings,
// Rewards Chests & Tribute, and Kingdom Mail Inbox.
import { ResourceKey, Resources, WORLD_CENTER_X, WORLD_CENTER_Y } from './types';

export const REWARDS_STORAGE_KEY = 'empire_of_2048_rewards_v1';
export const MAIL_STORAGE_KEY = 'empire_of_2048_mail_v1';

// ===== 1. Monument Demolition Protection =====
// Citadel, Blue Shrine, Red Shrine, Purple Shrine, and Imperial Congress cannot be demolished.
export const PROTECTED_BUILDING_TYPES = new Set<string>([
  'citadel',
  'blue_shrine',
  'shrine_c',
  'shrine_b',
  'shrine_a',
  'congress',
]);

export function isProtectedBuildingType(typeId: string | undefined | null): boolean {
  if (!typeId) return false;
  return PROTECTED_BUILDING_TYPES.has(typeId);
}

export function isProtectedWorldLandmark(tier: string | undefined | null): boolean {
  return tier === 'C' || tier === 'B' || tier === 'A' || tier === 'congress';
}

export function getProtectionMessage(label = 'This monument'): string {
  return `${label} is sacred and cannot be demolished.`;
}

// ===== 2. Kingdom Rankings =====
export interface RankEntry {
  id: string;
  name: string;
  allianceTag: string;
  power: number;
  kills: number;
  shrines: number;
  castleLevel: number;
  isPlayer: boolean;
}

export interface PlayerRankInput {
  power: number;
  kills: number;
  shrines: number;
  castleLevel: number;
}

const RIVAL_LORDS: Omit<RankEntry, 'isPlayer'>[] = [
  { id: 'lord_evr', name: 'EverestKahn', allianceTag: 'EVR', power: 28400, kills: 142, shrines: 5, castleLevel: 6 },
  { id: 'lord_sky', name: 'LotusQueen', allianceTag: 'SKY', power: 21950, kills: 98, shrines: 4, castleLevel: 5 },
  { id: 'lord_yak', name: 'SnowWolf', allianceTag: 'YAK', power: 16820, kills: 74, shrines: 3, castleLevel: 4 },
  { id: 'lord_gur', name: 'GurkhaBlade', allianceTag: 'GUR', power: 13200, kills: 61, shrines: 2, castleLevel: 4 },
  { id: 'lord_anp', name: 'AnnapurnaKing', allianceTag: 'ANP', power: 9850, kills: 44, shrines: 2, castleLevel: 3 },
  { id: 'lord_ktm', name: 'ValleyWarden', allianceTag: 'KTM', power: 7100, kills: 31, shrines: 1, castleLevel: 2 },
  { id: 'lord_mus', name: 'MustangRider', allianceTag: 'MUS', power: 5400, kills: 19, shrines: 1, castleLevel: 2 },
  { id: 'lord_yeti', name: 'IronYak', allianceTag: 'YAK', power: 3600, kills: 11, shrines: 0, castleLevel: 1 },
];

export type RankSortKey = 'power' | 'kills' | 'shrines';

export function buildKingdomRankings(
  player: PlayerRankInput,
  sortBy: RankSortKey = 'power',
): Array<RankEntry & { rank: number }> {
  const entries: RankEntry[] = [
    ...RIVAL_LORDS.map((r) => ({ ...r, isPlayer: false })),
    {
      id: 'player_self',
      name: 'Highland Lord',
      allianceTag: 'HML',
      power: Math.max(0, Math.floor(player.power)),
      kills: Math.max(0, Math.floor(player.kills)),
      shrines: Math.max(0, Math.floor(player.shrines)),
      castleLevel: Math.max(1, Math.floor(player.castleLevel)),
      isPlayer: true,
    },
  ];
  entries.sort((a, b) => {
    if (b[sortBy] !== a[sortBy]) return b[sortBy] - a[sortBy];
    if (b.power !== a.power) return b.power - a.power;
    return a.name.localeCompare(b.name);
  });
  return entries.map((e, i) => ({ ...e, rank: i + 1 }));
}

// ===== 3. Rewards Chests & Daily Tribute =====
export interface RewardBundle {
  wood?: number;
  stone?: number;
  gold?: number;
  food?: number;
  crystal?: number;
}

export interface RewardChestDef {
  id: string;
  title: string;
  desc: string;
  icon: 'gift' | 'rewards' | 'battle' | 'shrine' | 'castle' | 'troops';
  bundle: RewardBundle;
  metric: 'kills' | 'power' | 'shrines' | 'castleLevel' | 'troops' | 'buildings';
  target: number;
}

export const DAILY_TRIBUTE_COOLDOWN_MS = 1000 * 60 * 5; // 5 min repeatable chest for lively play

export const REWARD_CHESTS: RewardChestDef[] = [
  {
    id: 'milestone_builder',
    title: 'Royal Foundation',
    desc: 'Own 6 buildings across your realm.',
    icon: 'castle',
    bundle: { wood: 120, stone: 100, gold: 80 },
    metric: 'buildings',
    target: 6,
  },
  {
    id: 'milestone_slayer_5',
    title: 'Valley Defender',
    desc: 'Defeat 5 roaming monsters.',
    icon: 'battle',
    bundle: { gold: 150, food: 100, crystal: 12 },
    metric: 'kills',
    target: 5,
  },
  {
    id: 'milestone_castle_2',
    title: 'Rising Keep',
    desc: 'Upgrade your Citadel to Lv.2.',
    icon: 'castle',
    bundle: { wood: 180, stone: 180, gold: 220, crystal: 20 },
    metric: 'castleLevel',
    target: 2,
  },
  {
    id: 'milestone_power_7k',
    title: 'Banner of Power',
    desc: 'Reach 7,000 Kingdom Power.',
    icon: 'rewards',
    bundle: { gold: 280, crystal: 30, food: 160 },
    metric: 'power',
    target: 7000,
  },
  {
    id: 'milestone_shrine_1',
    title: 'Shrine Guardian',
    desc: 'Capture any world Shrine or Congress.',
    icon: 'shrine',
    bundle: { gold: 350, stone: 200, crystal: 45 },
    metric: 'shrines',
    target: 1,
  },
  {
    id: 'milestone_slayer_20',
    title: 'Dragon Bane',
    desc: 'Defeat 20 monsters across the continent.',
    icon: 'battle',
    bundle: { gold: 500, crystal: 60, wood: 240 },
    metric: 'kills',
    target: 20,
  },
];

export interface RewardsState {
  claimedIds: string[];
  nextDailyTributeAt: number;
  dailyClaimsCount: number;
}

export function createInitialRewardsState(): RewardsState {
  return {
    claimedIds: [],
    nextDailyTributeAt: 0,
    dailyClaimsCount: 0,
  };
}

export interface RewardMetrics {
  kills: number;
  power: number;
  shrines: number;
  castleLevel: number;
  troops: number;
  buildings: number;
}

export function canClaimChest(
  def: RewardChestDef,
  metrics: RewardMetrics,
  state: RewardsState,
): boolean {
  if (state.claimedIds.includes(def.id)) return false;
  return metrics[def.metric] >= def.target;
}

export function claimChestOnce(
  def: RewardChestDef,
  metrics: RewardMetrics,
  state: RewardsState,
): { state: RewardsState; granted: RewardBundle | null } {
  if (!canClaimChest(def, metrics, state)) {
    return { state, granted: null };
  }
  return {
    state: {
      ...state,
      claimedIds: [...state.claimedIds, def.id],
    },
    granted: { ...def.bundle },
  };
}

export function claimDailyTribute(
  state: RewardsState,
  nowMs = Date.now(),
): { state: RewardsState; granted: RewardBundle | null } {
  if (nowMs < state.nextDailyTributeAt) {
    return { state, granted: null };
  }
  const streak = Math.min(7, state.dailyClaimsCount + 1);
  const granted: RewardBundle = {
    gold: 100 + streak * 25,
    wood: 80 + streak * 15,
    stone: 60 + streak * 15,
    food: 80 + streak * 15,
    crystal: 8 + streak * 2,
  };
  return {
    state: {
      ...state,
      nextDailyTributeAt: nowMs + DAILY_TRIBUTE_COOLDOWN_MS,
      dailyClaimsCount: state.dailyClaimsCount + 1,
    },
    granted,
  };
}

export function formatBundle(bundle: RewardBundle): string {
  const parts: string[] = [];
  if (bundle.gold) parts.push(`+${bundle.gold} Gold`);
  if (bundle.wood) parts.push(`+${bundle.wood} Wood`);
  if (bundle.stone) parts.push(`+${bundle.stone} Stone`);
  if (bundle.food) parts.push(`+${bundle.food} Food`);
  if (bundle.crystal) parts.push(`+${bundle.crystal} Crystal`);
  return parts.join(' · ');
}

export function readRewardsState(): RewardsState {
  try {
    const raw = window.localStorage.getItem(REWARDS_STORAGE_KEY);
    if (!raw) return createInitialRewardsState();
    const parsed = JSON.parse(raw) as Partial<RewardsState>;
    return {
      claimedIds: Array.isArray(parsed.claimedIds) ? parsed.claimedIds.filter((x) => typeof x === 'string') : [],
      nextDailyTributeAt: typeof parsed.nextDailyTributeAt === 'number' ? parsed.nextDailyTributeAt : 0,
      dailyClaimsCount: typeof parsed.dailyClaimsCount === 'number' ? parsed.dailyClaimsCount : 0,
    };
  } catch {
    return createInitialRewardsState();
  }
}

export function writeRewardsState(state: RewardsState): void {
  try {
    window.localStorage.setItem(REWARDS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota failures
  }
}

// ===== 4. Kingdom Mail Inbox =====
export type MailCategory = 'system' | 'battle' | 'alliance' | 'reward';

export interface MailItem {
  id: string;
  category: MailCategory;
  title: string;
  sender: string;
  body: string;
  ts: number;
  read: boolean;
  coords?: { x: number; y: number; label?: string };
  gift?: RewardBundle;
  giftClaimed?: boolean;
}

export function createInitialMail(nowMs = Date.now()): MailItem[] {
  return [
    {
      id: 'mail_welcome_gift',
      category: 'reward',
      title: 'Royal Coronation Gift',
      sender: 'Imperial Treasury',
      body: 'Welcome to Empire of the Rising Towers! Claim your royal supply chest to fortify your Citadel and rally your guards.',
      ts: nowMs - 1000 * 60 * 12,
      read: false,
      gift: { gold: 120, wood: 90, stone: 80, crystal: 15 },
      giftClaimed: false,
    },
    {
      id: 'mail_congress_decree',
      category: 'system',
      title: 'Decree of the Imperial Congress',
      sender: 'Realm Herald',
      body: `The Imperial Congress stands at (${WORLD_CENTER_X}, ${WORLD_CENTER_Y}). All 24 elemental Shrines lie at least 250 km apart across the realm. Citadels, Shrines, and the Congress are permanently protected from demolition.`,
      ts: nowMs - 1000 * 60 * 28,
      read: false,
      coords: { x: WORLD_CENTER_X, y: WORLD_CENTER_Y, label: 'Imperial Congress' },
    },
    {
      id: 'mail_alliance_rally',
      category: 'alliance',
      title: 'Scout Dispatch — Red A Shrine',
      sender: '[EVR] EverestKahn',
      body: 'Our scouts mapped Crimson Dawn Shrine 280 km southeast of Congress. Coordinate a strong mixed squad of Magar, Limbu, and Thakuri troops before marching.',
      ts: nowMs - 1000 * 60 * 42,
      read: true,
      coords: { x: 1222, y: 1222, label: 'Crimson Dawn Shrine' },
    },
  ];
}

export function addMailItem(list: MailItem[], item: Omit<MailItem, 'id'>): MailItem[] {
  const id = `mail_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
  const next: MailItem[] = [{ ...item, id }, ...list];
  return next.slice(0, 60);
}

export function markMailRead(list: MailItem[], id: string): MailItem[] {
  return list.map((m) => (m.id === id ? { ...m, read: true } : m));
}

export function markAllMailRead(list: MailItem[]): MailItem[] {
  return list.map((m) => ({ ...m, read: true }));
}

export function claimMailGift(
  list: MailItem[],
  id: string,
): { list: MailItem[]; granted: RewardBundle | null } {
  const target = list.find((m) => m.id === id);
  if (!target || !target.gift || target.giftClaimed) {
    return { list, granted: null };
  }
  return {
    list: list.map((m) => (m.id === id ? { ...m, read: true, giftClaimed: true } : m)),
    granted: { ...target.gift },
  };
}

export function deleteMailItem(list: MailItem[], id: string): MailItem[] {
  return list.filter((m) => m.id !== id);
}

export function getUnreadMailCount(list: MailItem[]): number {
  return list.filter((m) => !m.read || (m.gift && !m.giftClaimed)).length;
}

export function readMailState(): MailItem[] {
  try {
    const raw = window.localStorage.getItem(MAIL_STORAGE_KEY);
    if (!raw) return createInitialMail();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return createInitialMail();
    return parsed as MailItem[];
  } catch {
    return createInitialMail();
  }
}

export function writeMailState(list: MailItem[]): void {
  try {
    window.localStorage.setItem(MAIL_STORAGE_KEY, JSON.stringify(list.slice(0, 60)));
  } catch {
    // Ignore storage quota failures
  }
}

export function applyBundleToResources(res: Resources, bundle: RewardBundle): Resources {
  const next: Resources = { ...res };
  (Object.keys(bundle) as ResourceKey[]).forEach((k) => {
    const val = bundle[k];
    if (typeof val === 'number' && val > 0) {
      next[k] += val;
    }
  });
  return next;
}
