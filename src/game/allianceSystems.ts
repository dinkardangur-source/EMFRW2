// Pure data model, defaults, and localStorage persistence for the
// Nepalese-themed 10-tab Core Alliance Hub.
import { Resources } from './types';

export const ALLIANCE_STORAGE_KEY = 'emfrw2_alliance_hub_v1';

export type AllianceTabId =
  | 'info'
  | 'battle'
  | 'shrine'
  | 'building'
  | 'technology'
  | 'gift'
  | 'help'
  | 'shop'
  | 'governance'
  | 'distribution';

export interface AllianceTabDef {
  id: AllianceTabId;
  label: string;
  nepali: string;
  desc: string;
}

export const ALLIANCE_TABS: AllianceTabDef[] = [
  { id: 'info', label: 'Alliance Info', nepali: 'संघ विवरण', desc: "Your alliance's main profile hub (overview, status, and basics)." },
  { id: 'battle', label: 'Battle', nepali: 'युद्ध मोर्चा', desc: 'Tracks ongoing invasions and combat involving alliance members.' },
  { id: 'shrine', label: 'Shrine', nepali: 'पवित्र मन्दिर', desc: 'Lists shrines and congresses currently held by your alliance.' },
  { id: 'building', label: 'Building', nepali: 'साझा निर्माण', desc: 'Shared structures and communal territory construction.' },
  { id: 'technology', label: 'Technology', nepali: 'संघ विद्या', desc: 'Alliance research tree where members donate to unlock perks.' },
  { id: 'gift', label: 'Gift', nepali: 'उपहार कोष', desc: 'Claim rewards tied to member packages and contribute to alliance EXP.' },
  { id: 'help', label: 'Help', nepali: 'सहयोग', desc: "Queue assists to speed up teammates' construction, research, and timers." },
  { id: 'shop', label: 'Shop', nepali: 'संघ पसल', desc: 'Items available to buy using alliance points.' },
  { id: 'governance', label: 'Governance', nepali: 'सभा / निर्णय', desc: 'Agora-style voting and polls for alliance decisions.' },
  { id: 'distribution', label: 'Distribution', nepali: 'पदक वितरण', desc: 'Payouts and allocation of event medals such as victor medals.' },
];

export const ALLIANCE_RENAME_CRYSTAL_COST = 500;

export type AllianceRank = 'R5' | 'R4' | 'R3' | 'R2' | 'R1';

export const ALLIANCE_RANK_ORDER: AllianceRank[] = ['R5', 'R4', 'R3', 'R2', 'R1'];

export interface AllianceRankMeta {
  rank: AllianceRank;
  title: string;
  nepali: string;
  permissions: string;
  badgeClass: string;
}

export const ALLIANCE_RANK_META: Record<AllianceRank, AllianceRankMeta> = {
  R5: {
    rank: 'R5',
    title: 'Leader',
    nepali: 'महाराजा',
    permissions: 'Full control: add, invite, remove, promote/demote & rename',
    badgeClass: 'bg-amber-900/85 border-amber-300 text-amber-100',
  },
  R4: {
    rank: 'R4',
    title: 'Officer',
    nepali: 'काजी',
    permissions: 'Add, invite & remove R3–R1 members',
    badgeClass: 'bg-rose-900/80 border-rose-300 text-rose-100',
  },
  R3: {
    rank: 'R3',
    title: 'Veteran',
    nepali: 'सुब्बा',
    permissions: 'Basic member',
    badgeClass: 'bg-purple-900/75 border-purple-300 text-purple-100',
  },
  R2: {
    rank: 'R2',
    title: 'Soldier',
    nepali: 'योद्धा',
    permissions: 'Basic member',
    badgeClass: 'bg-sky-900/75 border-sky-300 text-sky-100',
  },
  R1: {
    rank: 'R1',
    title: 'Recruit',
    nepali: 'सैनिक',
    permissions: 'Basic member',
    badgeClass: 'bg-slate-800/85 border-slate-400 text-slate-200',
  },
};

export type AllianceJoinMode = 'free' | 'confirm';

export interface AllianceDirectoryEntry {
  id: string;
  name: string;
  tag: string;
  slogan: string;
  leaderName: string;
  power: number;
  language: string;
  joinMode: AllianceJoinMode;
  level: number;
  memberCount: number;
  memberCap: number;
  source: 'live' | 'preset';
}

export interface AllianceApplication {
  id: string;
  name: string;
  power: number;
  message: string;
  ts: number;
}

export const NEPALESE_PRESET_ALLIANCES: AllianceDirectoryEntry[] = [
  {
    id: 'preset_evr',
    name: 'Everest Knights',
    tag: 'EVR',
    slogan: 'All active rulers are welcome! Climb higher, rally stronger, and defend the valley together.',
    leaderName: 'Maharaja Arjun',
    power: 12589518,
    language: 'all',
    joinMode: 'confirm',
    level: 5,
    memberCount: 152,
    memberCap: 200,
    source: 'preset',
  },
  {
    id: 'preset_him',
    name: 'Himalayan Guardians',
    tag: 'HIM',
    slogan: 'Shields of snow and stone guarding every sacred shrine across the realm.',
    leaderName: 'Senapati Karki',
    power: 7680768,
    language: 'नेपाली',
    joinMode: 'confirm',
    level: 3,
    memberCount: 64,
    memberCap: 125,
    source: 'preset',
  },
  {
    id: 'preset_grk',
    name: 'Gurkha Warriors',
    tag: 'GRK',
    slogan: 'Unity of the Peaks — Honor, Valor, and the Rising Towers.',
    leaderName: 'Senapati Pemba',
    power: 3589540,
    language: 'all',
    joinMode: 'free',
    level: 2,
    memberCount: 28,
    memberCap: 88,
    source: 'preset',
  },
  {
    id: 'preset_lmb',
    name: 'Lumbini Order',
    tag: 'LMB',
    slogan: 'Wisdom, steady growth, and peaceful strength for all allies.',
    leaderName: 'Acharya Suman',
    power: 1522629,
    language: 'English',
    joinMode: 'free',
    level: 1,
    memberCount: 19,
    memberCap: 50,
    source: 'preset',
  },
];

export function getAllianceMemberCap(level: number): number {
  const lv = Math.max(1, Math.min(5, Math.floor(level)));
  const table: Record<number, number> = {
    1: 50,
    2: 88,
    3: 125,
    4: 163,
    5: 200,
  };
  return table[lv] ?? 200;
}

export function getAllianceRankCaps(level: number): Record<AllianceRank, number> {
  const cap = getAllianceMemberCap(level);
  const fixedNonR1 = 1 + 8 + 18 + 24;
  return {
    R5: 1,
    R4: 8,
    R3: 18,
    R2: 24,
    R1: Math.max(0, cap - fixedNonR1),
  };
}

export function canActorAddRank(actorRank: AllianceRank, targetRank: AllianceRank): boolean {
  if (targetRank === 'R5') return false;
  if (actorRank === 'R5') return true;
  if (actorRank === 'R4') return targetRank === 'R3' || targetRank === 'R2' || targetRank === 'R1';
  return false;
}

export function canActorRemoveMember(actorRank: AllianceRank, targetRank: AllianceRank): boolean {
  if (targetRank === 'R5') return false;
  if (actorRank === 'R5') return true;
  if (actorRank === 'R4') return targetRank === 'R3' || targetRank === 'R2' || targetRank === 'R1';
  return false;
}

export function canActorChangeRank(actorRank: AllianceRank, targetRank: AllianceRank, newRank: AllianceRank): boolean {
  if (actorRank !== 'R5') return false;
  if (targetRank === 'R5' || newRank === 'R5') return false;
  return targetRank !== newRank;
}

export function getAllianceRenameCost(state: Pick<AllianceState, 'renameUsed'>): number {
  return state.renameUsed ? ALLIANCE_RENAME_CRYSTAL_COST : 0;
}

export interface AllianceMember {
  id: string;
  name: string;
  rank: AllianceRank;
  title: string;
  power: number;
  online: boolean;
  donations: number;
  medals: number;
}

export interface AllianceStructure {
  id: string;
  name: string;
  nepali: string;
  level: number;
  maxLevel: number;
  progress: number;
  goal: number;
  bonusLabel: string;
  donateCost: Partial<Resources>;
}

export interface AllianceTechPerk {
  id: string;
  name: string;
  nepali: string;
  level: number;
  maxLevel: number;
  progress: number;
  goal: number;
  perkLabel: string;
  donateCost: Partial<Resources>;
}

export interface AllianceGiftItem {
  id: string;
  title: string;
  from: string;
  rarity: 'common' | 'rare' | 'royal';
  expGain: number;
  rewardRes: Partial<Resources>;
  claimed: boolean;
}

export interface AllianceHelpRequest {
  id: string;
  memberName: string;
  action: string;
  helped: number;
  maxHelp: number;
  youHelped: boolean;
}

export interface AllianceShopItem {
  id: string;
  title: string;
  desc: string;
  costPoints: number;
  stock: number;
  itemId?: string;
  directRes?: Partial<Resources>;
  qty: number;
}

export interface AlliancePoll {
  id: string;
  question: string;
  author: string;
  options: Array<{ id: string; label: string; votes: number }>;
  votedOptionId: string | null;
  closed: boolean;
  createdAt: number;
}

export interface AllianceMedalPool {
  victor: number;
  valor: number;
  shrine: number;
}

export interface AllianceState {
  joined: boolean;
  name: string;
  tag: string;
  motto: string;
  joinMode: AllianceJoinMode;
  language: string;
  playerRank: AllianceRank;
  renameUsed: boolean;
  level: number;
  exp: number;
  nextExp: number;
  points: number;
  members: AllianceMember[];
  applications: AllianceApplication[];
  structures: AllianceStructure[];
  techs: AllianceTechPerk[];
  gifts: AllianceGiftItem[];
  helpQueue: AllianceHelpRequest[];
  shopPurchases: Record<string, number>;
  polls: AlliancePoll[];
  medals: AllianceMedalPool;
  distributionLog: Array<{ id: string; memberName: string; medalType: string; count: number; ts: number }>;
}

export const ALLIANCE_SHOP_CATALOG: AllianceShopItem[] = [
  { id: 'ashop_spd5m', title: '5m Speedup', desc: 'Shave 5 minutes off research or training timers.', costPoints: 120, stock: 10, itemId: 'speedup_5m', qty: 2 },
  { id: 'ashop_food', title: '500 Food Crate', desc: 'Provisions for rapid troop training.', costPoints: 90, stock: 8, itemId: 'chest_food_500', qty: 1 },
  { id: 'ashop_wood', title: '500 Wood Crate', desc: 'Timber for rising pagoda walls.', costPoints: 90, stock: 8, itemId: 'chest_wood_500', qty: 1 },
  { id: 'ashop_stone', title: '500 Stone Crate', desc: 'Quarry stone for fortifications.', costPoints: 90, stock: 8, itemId: 'chest_stone_500', qty: 1 },
  { id: 'ashop_gold', title: '500 Gold Pouch', desc: 'Royal treasury gold coins.', costPoints: 110, stock: 6, itemId: 'chest_gold_500', qty: 1 },
  { id: 'ashop_crystal', title: 'Crystal Shard ×5', desc: 'Pure Himalayan crystal shards.', costPoints: 180, stock: 5, directRes: { crystal: 15 }, qty: 1 },
  { id: 'ashop_scroll', title: 'Summon Scroll', desc: 'Invoke relics at the Summon House.', costPoints: 200, stock: 4, itemId: 'summon_scroll', qty: 1 },
  { id: 'ashop_chest', title: 'Equipment Chest', desc: 'Contains a random royal relic piece.', costPoints: 340, stock: 2, itemId: 'mat_equip_chest', qty: 1 },
];

export function createInitialAllianceState(rulerName = 'King Dinkar'): AllianceState {
  return {
    joined: false,
    name: 'Gurkha Warriors',
    tag: 'GRK',
    motto: 'Unity of the Peaks — Honor, Valor, and the Rising Towers.',
    joinMode: 'free',
    language: 'all',
    playerRank: 'R5',
    renameUsed: false,
    level: 1,
    exp: 0,
    nextExp: 1000,
    points: 650,
    members: [
      { id: 'm_leader', name: rulerName, rank: 'R5', title: 'Maharaja (Leader)', power: 12400, online: true, donations: 42, medals: 2 },
      { id: 'm_r4_1', name: 'Senapati Pemba', rank: 'R4', title: 'War Commander', power: 9850, online: true, donations: 31, medals: 1 },
      { id: 'm_r4_2', name: 'Kaji Sita', rank: 'R4', title: 'Treasury Steward', power: 8420, online: false, donations: 28, medals: 1 },
      { id: 'm_r3_1', name: 'Subba Kiran', rank: 'R3', title: 'Shrine Warden', power: 7190, online: true, donations: 19, medals: 0 },
      { id: 'm_r3_2', name: 'Jhapali Bikram', rank: 'R3', title: 'Archer Captain', power: 6340, online: false, donations: 14, medals: 0 },
      { id: 'm_r2_1', name: 'Gurkha Maya', rank: 'R2', title: 'Scout Ranger', power: 5120, online: true, donations: 9, medals: 0 },
      { id: 'm_r1_1', name: 'Sainik Aarav', rank: 'R1', title: 'Frontier Recruit', power: 3450, online: true, donations: 4, medals: 0 },
    ],
    applications: [
      { id: 'app_1', name: 'Rajan Magar', power: 6850, message: 'Active daily — ready for shrine rallies!', ts: Date.now() - 1000 * 60 * 40 },
      { id: 'app_2', name: 'Nisha Limbu', power: 5400, message: 'Looking for a strong Nepalese alliance.', ts: Date.now() - 1000 * 60 * 115 },
    ],
    structures: [
      { id: 'st_citadel', name: 'Alliance Citadel', nepali: 'संघ किल्ला', level: 2, maxLevel: 5, progress: 35, goal: 100, bonusLabel: '+10% Territory Guard', donateCost: { wood: 40, stone: 40 } },
      { id: 'st_watch', name: 'Surya Watchtower', nepali: 'सूर्य धरहरा', level: 1, maxLevel: 5, progress: 60, goal: 100, bonusLabel: '+8% Tower Damage', donateCost: { stone: 35, gold: 25 } },
      { id: 'st_granary', name: 'Annapurna Granary', nepali: 'अन्नपूर्ण भण्डार', level: 1, maxLevel: 5, progress: 20, goal: 100, bonusLabel: '+10% Food Output', donateCost: { food: 45, wood: 30 } },
      { id: 'st_flags', name: 'Prayer Flag Bastion', nepali: 'लुङदार गढी', level: 1, maxLevel: 5, progress: 15, goal: 100, bonusLabel: '+6% March Speed', donateCost: { wood: 30, gold: 25 } },
      { id: 'st_armory', name: 'Khukuri Armory', nepali: 'खुकुरी शस्त्रागार', level: 1, maxLevel: 5, progress: 45, goal: 100, bonusLabel: '+6% Troop Attack', donateCost: { stone: 30, gold: 30 } },
    ],
    techs: [
      { id: 'at_march', name: 'Gurkha March', nepali: 'गोर्खा कूच', level: 1, maxLevel: 5, progress: 40, goal: 100, perkLabel: '+5% March Speed / Lv', donateCost: { food: 35, gold: 20 } },
      { id: 'at_harvest', name: 'Terrace Harvest', nepali: 'बाली संकलन', level: 1, maxLevel: 5, progress: 25, goal: 100, perkLabel: '+6% Gather Speed / Lv', donateCost: { wood: 35, food: 30 } },
      { id: 'at_valor', name: 'Crimson Valor', nepali: 'शौर्य बल', level: 1, maxLevel: 5, progress: 10, goal: 100, perkLabel: '+4% Troop ATK / Lv', donateCost: { gold: 35, stone: 25 } },
      { id: 'at_shield', name: 'Bastion Shield', nepali: 'दुर्ग रक्षा', level: 0, maxLevel: 5, progress: 50, goal: 100, perkLabel: '+4% Troop DEF / Lv', donateCost: { stone: 40, wood: 25 } },
      { id: 'at_tribute', name: 'Royal Tribute Seal', nepali: 'राज कर छाप', level: 0, maxLevel: 5, progress: 20, goal: 100, perkLabel: '+10% Tribute Gold / Lv', donateCost: { gold: 45 } },
      { id: 'at_vaidya', name: 'Vaidya Recovery', nepali: 'वैद्य उपचार', level: 0, maxLevel: 5, progress: 30, goal: 100, perkLabel: '+8% Hospital Cap / Lv', donateCost: { food: 40, gold: 25 } },
    ],
    gifts: [
      { id: 'ag_1', title: 'Dashain Bundle Gift', from: 'Senapati Pemba', rarity: 'royal', expGain: 180, rewardRes: { gold: 120, food: 100, crystal: 8 }, claimed: false },
      { id: 'ag_2', title: 'Timber Supply Chest', from: 'Kaji Sita', rarity: 'rare', expGain: 90, rewardRes: { wood: 150, stone: 100 }, claimed: false },
      { id: 'ag_3', title: 'Scout Frontier Cache', from: 'Subba Kiran', rarity: 'common', expGain: 50, rewardRes: { food: 80, gold: 50 }, claimed: false },
    ],
    helpQueue: [
      { id: 'ah_1', memberName: 'Senapati Pemba', action: 'Upgrading Barracks Lv.3', helped: 2, maxHelp: 6, youHelped: false },
      { id: 'ah_2', memberName: 'Kaji Sita', action: 'Researching Terrace Irrigation', helped: 1, maxHelp: 5, youHelped: false },
      { id: 'ah_3', memberName: 'Subba Kiran', action: 'Healing 24 wounded troops', helped: 3, maxHelp: 5, youHelped: false },
    ],
    shopPurchases: {},
    polls: [
      {
        id: 'poll_1',
        question: 'Which shrine should our alliance rally next weekend?',
        author: 'Senapati Pemba',
        options: [
          { id: 'opt_a', label: 'Eastern Tier-B Crystal Shrine', votes: 5 },
          { id: 'opt_b', label: 'Northern Tier-A Summit Shrine', votes: 3 },
          { id: 'opt_c', label: 'Defend current territories first', votes: 2 },
        ],
        votedOptionId: null,
        closed: false,
        createdAt: Date.now() - 1000 * 60 * 90,
      },
    ],
    medals: {
      victor: 6,
      valor: 10,
      shrine: 4,
    },
    distributionLog: [
      { id: 'dl_1', memberName: 'Senapati Pemba', medalType: 'Victor Medal', count: 1, ts: Date.now() - 1000 * 60 * 60 * 6 },
    ],
  };
}

export function applyAllianceExp(state: AllianceState, gain: number): AllianceState {
  let { level, exp, nextExp } = state;
  exp += Math.max(0, Math.floor(gain));
  while (exp >= nextExp && level < 20) {
    exp -= nextExp;
    level += 1;
    nextExp = Math.round(nextExp * 1.35);
  }
  return { ...state, level, exp, nextExp };
}

export function readAllianceState(rulerName?: string): AllianceState {
  try {
    const raw = window.localStorage.getItem(ALLIANCE_STORAGE_KEY);
    if (!raw) return createInitialAllianceState(rulerName);
    const parsed = JSON.parse(raw) as Partial<AllianceState>;
    const base = createInitialAllianceState(rulerName);
    return {
      ...base,
      ...parsed,
      joined: typeof parsed.joined === 'boolean' ? parsed.joined : true,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : base.name,
      joinMode: parsed.joinMode === 'confirm' ? 'confirm' : 'free',
      language: typeof parsed.language === 'string' && parsed.language.trim() ? parsed.language : 'all',
      playerRank: parsed.playerRank && ALLIANCE_RANK_ORDER.includes(parsed.playerRank) ? parsed.playerRank : base.playerRank,
      renameUsed: typeof parsed.renameUsed === 'boolean' ? parsed.renameUsed : false,
      members: Array.isArray(parsed.members) && parsed.members.length > 0 ? parsed.members : base.members,
      applications: Array.isArray(parsed.applications) ? parsed.applications : base.applications,
      structures: Array.isArray(parsed.structures) && parsed.structures.length > 0 ? parsed.structures : base.structures,
      techs: Array.isArray(parsed.techs) && parsed.techs.length > 0 ? parsed.techs : base.techs,
      gifts: Array.isArray(parsed.gifts) ? parsed.gifts : base.gifts,
      helpQueue: Array.isArray(parsed.helpQueue) ? parsed.helpQueue : base.helpQueue,
      polls: Array.isArray(parsed.polls) ? parsed.polls : base.polls,
      medals: parsed.medals ? { ...base.medals, ...parsed.medals } : base.medals,
      shopPurchases: parsed.shopPurchases && typeof parsed.shopPurchases === 'object' ? parsed.shopPurchases : {},
      distributionLog: Array.isArray(parsed.distributionLog) ? parsed.distributionLog : base.distributionLog,
    };
  } catch {
    return createInitialAllianceState(rulerName);
  }
}

export function writeAllianceState(state: AllianceState): void {
  try {
    window.localStorage.setItem(ALLIANCE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
