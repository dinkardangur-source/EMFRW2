// Pure data catalogs, deterministic formulas, and localStorage persistence
// for the six ornate Nepalese-fantasy dashboard popups:
// Research Lab, Storage House, Carvern Shop, Treasure Summon House, Barracks, and Ruler Profile.
import { ResourceKey, Resources, TroopType } from './types';

export const DASHBOARD_STORAGE_KEY = 'empire_of_2048_dashboards_v1';

// ───────────────────────────── RESEARCH LAB ─────────────────────────────

export type ResearchCategory = 'battle' | 'production' | 'advanced' | 'technology' | 'economy' | 'military' | 'defense' | 'alliance';

export interface TechNodeDef {
  id: string;
  category: ResearchCategory;
  name: string;
  desc: string;
  effectUnit: string; // e.g. "% Research Speed"
  perLevelPct: number;
  maxLevel: number;
  col: number; // 0..3 grid column
  row: number; // 0..2 grid row
  prereq?: string;
  baseGold: number;
  baseCrystal: number;
  baseDurationSec: number;
  iconKey:
    | 'hourglass'
    | 'swords'
    | 'shield'
    | 'heart'
    | 'wheat'
    | 'hammer'
    | 'coins'
    | 'pickaxe'
    | 'boot'
    | 'cart'
    | 'bow'
    | 'crown'
    | 'tower'
    | 'wall'
    | 'handshake'
    | 'flag'
    | 'gem';
  advisorTip: string;
}

export const RESEARCH_CATEGORIES: Array<{ id: ResearchCategory; label: string }> = [
  { id: 'battle', label: 'Battle' },
  { id: 'production', label: 'Production' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'technology', label: 'Technology' },
  { id: 'economy', label: 'Economy' },
  { id: 'military', label: 'Military' },
  { id: 'defense', label: 'Defense' },
  { id: 'alliance', label: 'Alliance' },
];

export const TECH_NODES: TechNodeDef[] = [
  // Technology (matches reference tree layout!)
  {
    id: 'research_speed_1',
    category: 'technology',
    name: 'Research Speed I',
    desc: 'Streamline observatory scrolls and reduce research time.',
    effectUnit: 'Research Speed',
    perLevelPct: 5,
    maxLevel: 5,
    col: 0,
    row: 1,
    baseGold: 35,
    baseCrystal: 3,
    baseDurationSec: 45,
    iconKey: 'hourglass',
    advisorTip: 'Advance Research Speed early so every later technology finishes faster!',
  },
  {
    id: 'troop_atk_1',
    category: 'technology',
    name: 'Troop Attack I',
    desc: 'Tempered khukuris and steel arrowheads boost all squad damage.',
    effectUnit: 'Troop ATK',
    perLevelPct: 4,
    maxLevel: 5,
    col: 1,
    row: 0,
    prereq: 'research_speed_1',
    baseGold: 45,
    baseCrystal: 4,
    baseDurationSec: 60,
    iconKey: 'swords',
    advisorTip: 'Higher Troop Attack cuts down monster battle losses across the valley.',
  },
  {
    id: 'troop_def_1',
    category: 'technology',
    name: 'Troop Defense I',
    desc: 'Reinforced rattan shields and layered wool armor.',
    effectUnit: 'Troop DEF',
    perLevelPct: 4,
    maxLevel: 5,
    col: 2,
    row: 0,
    prereq: 'troop_atk_1',
    baseGold: 55,
    baseCrystal: 5,
    baseDurationSec: 75,
    iconKey: 'shield',
    advisorTip: 'Combine Defense with Magar frontline infantry to hold contested shrines.',
  },
  {
    id: 'troop_hp_1',
    category: 'technology',
    name: 'Troop HP I',
    desc: 'Mountain endurance rations increase maximum soldier vitality.',
    effectUnit: 'Troop HP',
    perLevelPct: 5,
    maxLevel: 5,
    col: 3,
    row: 0,
    prereq: 'troop_def_1',
    baseGold: 65,
    baseCrystal: 6,
    baseDurationSec: 90,
    iconKey: 'heart',
    advisorTip: 'More HP keeps your mounted Thakuri lancers fighting longer.',
  },
  {
    id: 'resource_yield_1',
    category: 'technology',
    name: 'Resource Yield I',
    desc: 'Terrace canals elevate output across all kingdom plots.',
    effectUnit: 'Resource Yield',
    perLevelPct: 5,
    maxLevel: 5,
    col: 1,
    row: 1,
    prereq: 'research_speed_1',
    baseGold: 40,
    baseCrystal: 3,
    baseDurationSec: 55,
    iconKey: 'wheat',
    advisorTip: 'Passive Resource Yield compounds every second inside your Storage House.',
  },
  {
    id: 'building_speed_1',
    category: 'technology',
    name: 'Building Speed I',
    desc: 'Master Newari carpenters accelerate courtyard construction.',
    effectUnit: 'Building Speed',
    perLevelPct: 5,
    maxLevel: 5,
    col: 2,
    row: 1,
    prereq: 'resource_yield_1',
    baseGold: 50,
    baseCrystal: 4,
    baseDurationSec: 70,
    iconKey: 'hammer',
    advisorTip: 'Building Speed shortens Storage House and Barracks upgrade timers.',
  },
  {
    id: 'construction_cost_1',
    category: 'technology',
    name: 'Construction Cost I',
    desc: 'Standardized brick kilns reduce building resource expenses.',
    effectUnit: 'Cost Discount',
    perLevelPct: 4,
    maxLevel: 5,
    col: 3,
    row: 1,
    prereq: 'building_speed_1',
    baseGold: 60,
    baseCrystal: 5,
    baseDurationSec: 85,
    iconKey: 'coins',
    advisorTip: 'Save precious Gold and Stone before attempting Lv. 5+ expansions.',
  },
  {
    id: 'gathering_speed_1',
    category: 'technology',
    name: 'Gathering Speed I',
    desc: 'Forged iron pickaxes harvest world nodes far quicker.',
    effectUnit: 'Gather Speed',
    perLevelPct: 6,
    maxLevel: 5,
    col: 1,
    row: 2,
    prereq: 'research_speed_1',
    baseGold: 42,
    baseCrystal: 3,
    baseDurationSec: 55,
    iconKey: 'pickaxe',
    advisorTip: 'Faster gathering keeps your troops returning with packed carts.',
  },
  {
    id: 'marching_speed_1',
    category: 'technology',
    name: 'Marching Speed I',
    desc: 'Lighter boots and relay drums accelerate world marches.',
    effectUnit: 'March Speed',
    perLevelPct: 5,
    maxLevel: 5,
    col: 2,
    row: 2,
    prereq: 'gathering_speed_1',
    baseGold: 50,
    baseCrystal: 4,
    baseDurationSec: 70,
    iconKey: 'boot',
    advisorTip: 'Reach distant Tier A Shrines and monsters before rival lords.',
  },
  {
    id: 'load_capacity_1',
    category: 'technology',
    name: 'Load Capacity I',
    desc: 'Strengthened ox-packs let squads carry heavier spoils.',
    effectUnit: 'Load Capacity',
    perLevelPct: 6,
    maxLevel: 5,
    col: 3,
    row: 2,
    prereq: 'marching_speed_1',
    baseGold: 58,
    baseCrystal: 5,
    baseDurationSec: 80,
    iconKey: 'cart',
    advisorTip: 'Pair Load Capacity with Gathering Speed for massive haul efficiency.',
  },

  // Economy
  {
    id: 'econ_granary',
    category: 'economy',
    name: 'Royal Granary',
    desc: 'Expands maximum Storage House caps for all resources.',
    effectUnit: 'Storage Cap',
    perLevelPct: 8,
    maxLevel: 5,
    col: 0,
    row: 1,
    baseGold: 45,
    baseCrystal: 4,
    baseDurationSec: 60,
    iconKey: 'coins',
    advisorTip: 'Protected vaults let you hoard reserves safely for major upgrades.',
  },
  {
    id: 'econ_irrigation',
    category: 'economy',
    name: 'Terrace Irrigation',
    desc: 'Boosts Food and Wood output from courtyard plots.',
    effectUnit: 'Resource Yield',
    perLevelPct: 6,
    maxLevel: 5,
    col: 1,
    row: 0,
    prereq: 'econ_granary',
    baseGold: 55,
    baseCrystal: 4,
    baseDurationSec: 70,
    iconKey: 'wheat',
    advisorTip: 'Keep Food abundant to sustain rapid Barracks training orders.',
  },
  {
    id: 'econ_crystal_sieve',
    category: 'economy',
    name: 'Crystal Refining',
    desc: 'Extracts pure mana shards from riverbanks and mines.',
    effectUnit: 'Gather Speed',
    perLevelPct: 6,
    maxLevel: 5,
    col: 1,
    row: 2,
    prereq: 'econ_granary',
    baseGold: 60,
    baseCrystal: 5,
    baseDurationSec: 80,
    iconKey: 'gem',
    advisorTip: 'Mana Crystals power instant finishes, Summons, and Carvern Shop deals.',
  },
  {
    id: 'econ_caravan_charter',
    category: 'economy',
    name: 'Merchant Charter',
    desc: 'Royal seal lowering Carvern Shop deal refresh timers.',
    effectUnit: 'Shop Savings',
    perLevelPct: 5,
    maxLevel: 5,
    col: 2,
    row: 1,
    prereq: 'econ_irrigation',
    baseGold: 75,
    baseCrystal: 6,
    baseDurationSec: 95,
    iconKey: 'cart',
    advisorTip: 'Check Carvern Shop daily for discounted Crystal and Speedup bundles.',
  },

  // Military
  {
    id: 'mil_khukuri',
    category: 'military',
    name: 'Khukuri Forging',
    desc: 'Masterwork curved steel increases Magar Infantry attack.',
    effectUnit: 'Troop ATK',
    perLevelPct: 6,
    maxLevel: 5,
    col: 0,
    row: 0,
    baseGold: 50,
    baseCrystal: 4,
    baseDurationSec: 65,
    iconKey: 'swords',
    advisorTip: 'Magar Warriors excel in melee brawls and soaking tower volleys.',
  },
  {
    id: 'mil_composite_bow',
    category: 'military',
    name: 'Composite Bows',
    desc: 'Laminated horn bows elevate Limbu Archer precision.',
    effectUnit: 'Troop ATK',
    perLevelPct: 6,
    maxLevel: 5,
    col: 0,
    row: 1,
    baseGold: 50,
    baseCrystal: 5,
    baseDurationSec: 65,
    iconKey: 'bow',
    advisorTip: 'Limbu Archers strike safely from long range before melee begins.',
  },
  {
    id: 'mil_barding',
    category: 'military',
    name: 'Highland Barding',
    desc: 'Scale mail barding boosts Thakuri Cavalry survivability.',
    effectUnit: 'Troop HP',
    perLevelPct: 6,
    maxLevel: 5,
    col: 0,
    row: 2,
    baseGold: 55,
    baseCrystal: 5,
    baseDurationSec: 70,
    iconKey: 'shield',
    advisorTip: 'Armored cavalry charges crush enemy archers and flank bosses.',
  },
  {
    id: 'mil_drill',
    category: 'military',
    name: 'Barracks Drill',
    desc: 'Synchronized drum cadence accelerates troop training.',
    effectUnit: 'Training Speed',
    perLevelPct: 6,
    maxLevel: 5,
    col: 1,
    row: 1,
    prereq: 'mil_khukuri',
    baseGold: 65,
    baseCrystal: 6,
    baseDurationSec: 85,
    iconKey: 'flag',
    advisorTip: 'Faster Barracks training refills your army quickly after shrine wars.',
  },
  {
    id: 'mil_war_banners',
    category: 'military',
    name: 'Crimson Banners',
    desc: 'Twin-pennant battle standards inspire relentless valor.',
    effectUnit: 'Troop ATK',
    perLevelPct: 5,
    maxLevel: 5,
    col: 2,
    row: 1,
    prereq: 'mil_drill',
    baseGold: 80,
    baseCrystal: 7,
    baseDurationSec: 100,
    iconKey: 'crown',
    advisorTip: 'Rally beneath the Crimson Banners when assaulting the Congress.',
  },

  // Defense
  {
    id: 'def_masonry',
    category: 'defense',
    name: 'Pagoda Masonry',
    desc: 'Reinforced timber-and-stone walls withstand heavy sieges.',
    effectUnit: 'Wall DEF',
    perLevelPct: 7,
    maxLevel: 5,
    col: 0,
    row: 1,
    baseGold: 45,
    baseCrystal: 4,
    baseDurationSec: 60,
    iconKey: 'wall',
    advisorTip: 'Stone ramparts funnel invaders directly into Crystal Tower arcs.',
  },
  {
    id: 'def_star_optics',
    category: 'defense',
    name: 'Crystal Optics',
    desc: 'Faceted prisms empower One-Star and Arcane Crystal Towers.',
    effectUnit: 'Tower ATK',
    perLevelPct: 8,
    maxLevel: 5,
    col: 1,
    row: 0,
    prereq: 'def_masonry',
    baseGold: 60,
    baseCrystal: 6,
    baseDurationSec: 75,
    iconKey: 'tower',
    advisorTip: 'Sharper optics eliminate Orc Brutes and Frost Yetis far faster.',
  },
  {
    id: 'def_watch_drums',
    category: 'defense',
    name: 'Gatehouse Watch',
    desc: 'Early bell warnings harden garrison defenders.',
    effectUnit: 'Troop DEF',
    perLevelPct: 5,
    maxLevel: 5,
    col: 1,
    row: 2,
    prereq: 'def_masonry',
    baseGold: 55,
    baseCrystal: 5,
    baseDurationSec: 70,
    iconKey: 'shield',
    advisorTip: 'Pair with the Big Bell blessing for unbeatable citadel defense.',
  },

  // Alliance
  {
    id: 'all_envoy',
    category: 'alliance',
    name: 'Gurkha Envoy',
    desc: 'Strengthens alliance tribute yields and march coordination.',
    effectUnit: 'March Speed',
    perLevelPct: 5,
    maxLevel: 5,
    col: 0,
    row: 1,
    baseGold: 45,
    baseCrystal: 4,
    baseDurationSec: 60,
    iconKey: 'handshake',
    advisorTip: 'Coordinate allies around Tier B and Tier A Shrines for huge buffs.',
  },
  {
    id: 'all_rally_cap',
    category: 'alliance',
    name: 'Rally Horn Lore',
    desc: 'Expands combined army power and load during rallies.',
    effectUnit: 'Load Capacity',
    perLevelPct: 7,
    maxLevel: 5,
    col: 1,
    row: 0,
    prereq: 'all_envoy',
    baseGold: 65,
    baseCrystal: 6,
    baseDurationSec: 80,
    iconKey: 'flag',
    advisorTip: 'Boosts every treasure convoy returning from distant victories.',
  },
  {
    id: 'all_treasury',
    category: 'alliance',
    name: 'Shared Treasury',
    desc: 'Expands safe vault capacity across allied strongholds.',
    effectUnit: 'Storage Cap',
    perLevelPct: 8,
    maxLevel: 5,
    col: 1,
    row: 2,
    prereq: 'all_envoy',
    baseGold: 60,
    baseCrystal: 5,
    baseDurationSec: 75,
    iconKey: 'coins',
    advisorTip: 'Combined with Storage House upgrades, never lose surplus goods.',
  },

  // Advanced Counter-Matchup Branch (Academy tree matching Image 2)
  {
    id: 'adv_inf_hp_vs_arc',
    category: 'advanced',
    name: 'Infantry HP vs Archer',
    desc: 'Hardened brass shields raise Magar Infantry HP against Limbu arrows.',
    effectUnit: 'Troop HP',
    perLevelPct: 4,
    maxLevel: 10,
    col: 1,
    row: 0,
    prereq: 'resource_yield_1',
    baseGold: 70,
    baseCrystal: 6,
    baseDurationSec: 80,
    iconKey: 'heart',
    advisorTip: 'Shielded infantry advance cleanly through archer volleys.',
  },
  {
    id: 'adv_inf_def_vs_arc',
    category: 'advanced',
    name: 'Infantry DEF vs Archer',
    desc: 'Angled pagoda breastplates deflect piercing arrow strikes.',
    effectUnit: 'Troop DEF',
    perLevelPct: 4,
    maxLevel: 10,
    col: 2,
    row: 0,
    prereq: 'adv_inf_hp_vs_arc',
    baseGold: 95,
    baseCrystal: 8,
    baseDurationSec: 105,
    iconKey: 'shield',
    advisorTip: 'Pair with Infantry HP vs Archer to counter ranged garrisons.',
  },
  {
    id: 'adv_arc_hp_vs_cav',
    category: 'advanced',
    name: 'Archer HP vs Cavalry',
    desc: 'Bamboo barricades protect Limbu Archers from cavalry charges.',
    effectUnit: 'Troop HP',
    perLevelPct: 4,
    maxLevel: 10,
    col: 1,
    row: 1,
    prereq: 'resource_yield_1',
    baseGold: 70,
    baseCrystal: 6,
    baseDurationSec: 80,
    iconKey: 'bow',
    advisorTip: 'Barricaded archers survive longer against rushing riders.',
  },
  {
    id: 'adv_arc_def_vs_cav',
    category: 'advanced',
    name: 'Archer DEF vs Cavalry',
    desc: 'Braced pikes behind bowmen blunt mounted Thakuri lances.',
    effectUnit: 'Troop DEF',
    perLevelPct: 4,
    maxLevel: 10,
    col: 2,
    row: 1,
    prereq: 'adv_arc_hp_vs_cav',
    baseGold: 95,
    baseCrystal: 8,
    baseDurationSec: 105,
    iconKey: 'shield',
    advisorTip: 'Essential defense when guarding shrine chokepoints.',
  },
  {
    id: 'adv_cav_hp_vs_inf',
    category: 'advanced',
    name: 'Cavalry HP vs Infantry',
    desc: 'Heavy highland saddles fortify Thakuri mounts in melee clashes.',
    effectUnit: 'Troop HP',
    perLevelPct: 4,
    maxLevel: 10,
    col: 1,
    row: 2,
    prereq: 'resource_yield_1',
    baseGold: 70,
    baseCrystal: 6,
    baseDurationSec: 80,
    iconKey: 'heart',
    advisorTip: 'Keeps cavalry charges alive deep behind enemy lines.',
  },
  {
    id: 'adv_cav_def_vs_inf',
    category: 'advanced',
    name: 'Cavalry DEF vs Infantry',
    desc: 'Steel greaves shield riders from khukuri counter-strikes.',
    effectUnit: 'Troop DEF',
    perLevelPct: 4,
    maxLevel: 10,
    col: 2,
    row: 2,
    prereq: 'adv_cav_hp_vs_inf',
    baseGold: 95,
    baseCrystal: 8,
    baseDurationSec: 105,
    iconKey: 'shield',
    advisorTip: 'Turns mounted flanks into devastating breakthroughs.',
  },
];

export interface ResearchQueueJob {
  nodeId: string;
  toLevel: number;
  startedAt: number;
  endsAt: number;
  durationSec: number;
}

export interface ResearchBonuses {
  researchSpeedPct: number;
  troopAtkPct: number;
  troopDefPct: number;
  troopHpPct: number;
  resourceYieldPct: number;
  buildingSpeedPct: number;
  constructionCostPct: number;
  gatheringSpeedPct: number;
  marchingSpeedPct: number;
  loadCapPct: number;
  trainingSpeedPct: number;
  storageCapPct: number;
  towerAtkPct: number;
  wallDefPct: number;
  shopSavingsPct: number;
}

export function getTechNodeCost(node: TechNodeDef, nextLevel: number): { gold: number; crystal: number } {
  const mult = Math.max(1, nextLevel);
  return {
    gold: Math.round(node.baseGold * (1 + (mult - 1) * 0.85)),
    crystal: Math.round(node.baseCrystal * (1 + (mult - 1) * 0.75)),
  };
}

export function getTechNodeDurationSec(node: TechNodeDef, nextLevel: number, speedBonusPct: number): number {
  const base = node.baseDurationSec * (1 + Math.max(0, nextLevel - 1) * 0.45);
  return Math.max(10, Math.round(base / (1 + Math.max(0, speedBonusPct) / 100)));
}

export function isTechUnlocked(node: TechNodeDef, levels: Record<string, number>): boolean {
  if (!node.prereq) return true;
  return (levels[node.prereq] || 0) >= 1;
}

export function computeResearchBonuses(levels: Record<string, number>): ResearchBonuses {
  const out: ResearchBonuses = {
    researchSpeedPct: 0,
    troopAtkPct: 0,
    troopDefPct: 0,
    troopHpPct: 0,
    resourceYieldPct: 0,
    buildingSpeedPct: 0,
    constructionCostPct: 0,
    gatheringSpeedPct: 0,
    marchingSpeedPct: 0,
    loadCapPct: 0,
    trainingSpeedPct: 0,
    storageCapPct: 0,
    towerAtkPct: 0,
    wallDefPct: 0,
    shopSavingsPct: 0,
  };
  for (const n of TECH_NODES) {
    const lv = levels[n.id] || 0;
    if (lv <= 0) continue;
    const val = lv * n.perLevelPct;
    switch (n.effectUnit) {
      case 'Research Speed': out.researchSpeedPct += val; break;
      case 'Troop ATK': out.troopAtkPct += val; break;
      case 'Troop DEF': out.troopDefPct += val; break;
      case 'Troop HP': out.troopHpPct += val; break;
      case 'Resource Yield': out.resourceYieldPct += val; break;
      case 'Building Speed': out.buildingSpeedPct += val; break;
      case 'Cost Discount': out.constructionCostPct += val; break;
      case 'Gather Speed': out.gatheringSpeedPct += val; break;
      case 'March Speed': out.marchingSpeedPct += val; break;
      case 'Load Capacity': out.loadCapPct += val; break;
      case 'Training Speed': out.trainingSpeedPct += val; break;
      case 'Storage Cap': out.storageCapPct += val; break;
      case 'Tower ATK': out.towerAtkPct += val; break;
      case 'Wall DEF': out.wallDefPct += val; break;
      case 'Shop Savings': out.shopSavingsPct += val; break;
    }
  }
  return out;
}

export function computeAcademyPower(levels: Record<string, number>, labLevel: number): number {
  let techPts = 0;
  for (const n of TECH_NODES) {
    const lv = Math.max(0, levels[n.id] || 0);
    techPts += lv * (n.category === 'advanced' ? 140 : 85);
  }
  return Math.max(0, labLevel) * 180 + techPts;
}

// ───────────────────────────── STORAGE HOUSE ─────────────────────────────

export function getStorageCaps(
  storageLevel: number,
  bonusPct = 0,
): Resources {
  const lv = Math.max(1, storageLevel);
  const mult = (1 + (lv - 1) * 0.25) * (1 + Math.max(0, bonusPct) / 100);
  const std = Math.round(15000 * mult);
  const cry = Math.round(1500 * mult);
  return {
    food: std,
    wood: std,
    stone: std,
    gold: std,
    crystal: cry,
  };
}

export function getStorageUpgradeCost(currentLevel: number): Partial<Resources> {
  const lv = Math.max(1, currentLevel);
  const amt = Math.round(120 * Math.pow(1.45, lv - 1));
  return {
    food: amt,
    wood: amt,
    stone: amt,
    gold: Math.round(amt * 1.1),
  };
}

export function getStorageUpgradeDurationSec(currentLevel: number, speedBonusPct = 0): number {
  const base = 30 + Math.max(0, currentLevel - 1) * 35;
  return Math.max(10, Math.round(base / (1 + Math.max(0, speedBonusPct) / 100)));
}

// ───────────────────────────── INVENTORY & ITEMS ─────────────────────────────

export type InventoryCategory = 'resources' | 'speedups' | 'scrolls' | 'equipment' | 'materials';

export type EquipSlot = 'helm' | 'armor' | 'weapon' | 'amulet';

export interface InventoryItemDef {
  id: string;
  name: string;
  category: InventoryCategory;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  desc: string;
  iconKey:
    | 'food'
    | 'wood'
    | 'stone'
    | 'gold'
    | 'crystal'
    | 'speedup'
    | 'flask'
    | 'helm'
    | 'heal'
    | 'chest'
    | 'scroll'
    | 'sword'
    | 'armor'
    | 'amulet'
    | 'shard';
  // Optional effect data
  resBundle?: Partial<Resources>;
  speedupMinutes?: number;
  speedupTarget?: 'any' | 'research' | 'training';
  equipSlot?: EquipSlot;
  atkBonus?: number;
  defBonus?: number;
  hpBonus?: number;
  powerBonus?: number;
}

export const INVENTORY_CATALOG: Record<string, InventoryItemDef> = {
  // Banked resource chests (bypass storage cap until deposited/used)
  chest_food_500: {
    id: 'chest_food_500',
    name: '500 Food Pack',
    category: 'resources',
    rarity: 'common',
    desc: 'Stores 500 Food safely inside your bag.',
    iconKey: 'food',
    resBundle: { food: 500 },
  },
  chest_wood_500: {
    id: 'chest_wood_500',
    name: '500 Wood Pack',
    category: 'resources',
    rarity: 'common',
    desc: 'Stores 500 Wood safely inside your bag.',
    iconKey: 'wood',
    resBundle: { wood: 500 },
  },
  chest_stone_500: {
    id: 'chest_stone_500',
    name: '500 Stone Pack',
    category: 'resources',
    rarity: 'common',
    desc: 'Stores 500 Stone safely inside your bag.',
    iconKey: 'stone',
    resBundle: { stone: 500 },
  },
  chest_gold_500: {
    id: 'chest_gold_500',
    name: '500 Gold Pack',
    category: 'resources',
    rarity: 'common',
    desc: 'Stores 500 Gold safely inside your bag.',
    iconKey: 'gold',
    resBundle: { gold: 500 },
  },
  chest_crystal_100: {
    id: 'chest_crystal_100',
    name: '100 Crystal Pouch',
    category: 'resources',
    rarity: 'rare',
    desc: 'Grants 100 glowing Mana Crystals.',
    iconKey: 'crystal',
    resBundle: { crystal: 100 },
  },
  chest_crystal_large: {
    id: 'chest_crystal_large',
    name: 'Crystal Chest (L)',
    category: 'resources',
    rarity: 'legendary',
    desc: 'A glowing reliquary containing 350 Crystal & 1,000 Gold.',
    iconKey: 'chest',
    resBundle: { crystal: 350, gold: 1000 },
  },
  // Speedups
  speedup_5m: {
    id: 'speedup_5m',
    name: '5min Speedup',
    category: 'speedups',
    rarity: 'common',
    desc: 'Cuts 5 minutes from active Research, Upgrades, or Training.',
    iconKey: 'speedup',
    speedupMinutes: 5,
    speedupTarget: 'any',
  },
  speedup_research_1h: {
    id: 'speedup_research_1h',
    name: '1h Research Speedup',
    category: 'speedups',
    rarity: 'rare',
    desc: 'Accelerates active Research Lab work by 60 minutes.',
    iconKey: 'flask',
    speedupMinutes: 60,
    speedupTarget: 'research',
  },
  speedup_training_1h: {
    id: 'speedup_training_1h',
    name: '1h Training Speedup',
    category: 'speedups',
    rarity: 'rare',
    desc: 'Accelerates active Barracks troop training by 60 minutes.',
    iconKey: 'helm',
    speedupMinutes: 60,
    speedupTarget: 'training',
  },
  speedup_heal_10m: {
    id: 'speedup_heal_10m',
    name: '10m Healing Draft',
    category: 'speedups',
    rarity: 'common',
    desc: 'Speeds up timers by 10 minutes or bolsters garrison morale.',
    iconKey: 'heal',
    speedupMinutes: 10,
    speedupTarget: 'any',
  },
  // Scrolls
  summon_scroll: {
    id: 'summon_scroll',
    name: 'Reliquary Scroll',
    category: 'scrolls',
    rarity: 'rare',
    desc: 'Channel at the Treasure Summon House for rare loot & gear.',
    iconKey: 'scroll',
  },
  // Equipment
  eq_royal_helm: {
    id: 'eq_royal_helm',
    name: 'Gurkha Crown Helm',
    category: 'equipment',
    rarity: 'epic',
    desc: 'Ceremonial brass helmet boosting troop defense and power.',
    iconKey: 'helm',
    equipSlot: 'helm',
    defBonus: 12,
    hpBonus: 60,
    powerBonus: 420,
  },
  eq_surya_armor: {
    id: 'eq_surya_armor',
    name: 'Surya Plate Armor',
    category: 'equipment',
    rarity: 'legendary',
    desc: 'Gilded Himalayan lamellar forged for the sovereign.',
    iconKey: 'armor',
    equipSlot: 'armor',
    defBonus: 22,
    hpBonus: 140,
    powerBonus: 850,
  },
  eq_khukuri_blade: {
    id: 'eq_khukuri_blade',
    name: 'Dragonsteel Khukuri',
    category: 'equipment',
    rarity: 'epic',
    desc: 'Curved royal blade inspiring fierce melee strikes.',
    iconKey: 'sword',
    equipSlot: 'weapon',
    atkBonus: 24,
    powerBonus: 540,
  },
  eq_lotus_amulet: {
    id: 'eq_lotus_amulet',
    name: 'Lotus Crystal Amulet',
    category: 'equipment',
    rarity: 'rare',
    desc: 'Radiant pendant protecting warriors in mountain passes.',
    iconKey: 'amulet',
    equipSlot: 'amulet',
    atkBonus: 8,
    defBonus: 8,
    hpBonus: 50,
    powerBonus: 310,
  },
  // Materials
  mat_crystal_shard: {
    id: 'mat_crystal_shard',
    name: 'Arcane Crystal Shard',
    category: 'materials',
    rarity: 'rare',
    desc: 'High-purity shard prized by forge masters and scholars.',
    iconKey: 'shard',
  },
  mat_equip_chest: {
    id: 'mat_equip_chest',
    name: 'Equipment Chest',
    category: 'materials',
    rarity: 'epic',
    desc: 'Open from Inventory to receive a guaranteed piece of Royal Gear.',
    iconKey: 'chest',
  },
};

export interface EquipBonusSummary {
  atk: number;
  def: number;
  hp: number;
  power: number;
}

export function computeEquipmentBonuses(equipped: Partial<Record<EquipSlot, string>>): EquipBonusSummary {
  const out: EquipBonusSummary = { atk: 0, def: 0, hp: 0, power: 0 };
  for (const itemId of Object.values(equipped)) {
    if (!itemId) continue;
    const def = INVENTORY_CATALOG[itemId];
    if (!def) continue;
    out.atk += def.atkBonus || 0;
    out.def += def.defBonus || 0;
    out.hp += def.hpBonus || 0;
    out.power += def.powerBonus || 0;
  }
  return out;
}

// ───────────────────────────── CARVERN SHOP ─────────────────────────────

export type ShopCategory = 'all' | 'resources' | 'speedups' | 'equipment' | 'materials' | 'special';

export interface ShopDealDef {
  id: string;
  title: string;
  category: Exclude<ShopCategory, 'all'>;
  costCrystal: number;
  qty: number;
  stockLimit: number;
  itemId?: string; // added to inventory
  directRes?: Partial<Resources>; // or credited directly
  iconKey: InventoryItemDef['iconKey'];
  isDaily?: boolean;
  discountPct?: number;
}

export const SHOP_CATEGORIES: Array<{ id: ShopCategory; label: string }> = [
  { id: 'all', label: 'All Items' },
  { id: 'resources', label: 'Resources' },
  { id: 'speedups', label: 'Speedups' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'materials', label: 'Materials' },
  { id: 'special', label: 'Special' },
];

export const SHOP_DEALS: ShopDealDef[] = [
  { id: 'deal_food', title: '500 Food Pack', category: 'resources', costCrystal: 8, qty: 1, stockLimit: 5, itemId: 'chest_food_500', iconKey: 'food' },
  { id: 'deal_wood', title: '500 Wood Pack', category: 'resources', costCrystal: 8, qty: 1, stockLimit: 5, itemId: 'chest_wood_500', iconKey: 'wood' },
  { id: 'deal_stone', title: '500 Stone Pack', category: 'resources', costCrystal: 8, qty: 1, stockLimit: 5, itemId: 'chest_stone_500', iconKey: 'stone' },
  { id: 'deal_gold', title: '500 Gold Pack', category: 'resources', costCrystal: 10, qty: 1, stockLimit: 5, itemId: 'chest_gold_500', iconKey: 'gold' },
  { id: 'deal_scroll_pack', title: 'Reliquary Scroll ×3', category: 'special', costCrystal: 22, qty: 3, stockLimit: 4, itemId: 'summon_scroll', iconKey: 'scroll' },
  { id: 'deal_spd_5m', title: '5min Speedup', category: 'speedups', costCrystal: 5, qty: 2, stockLimit: 10, itemId: 'speedup_5m', iconKey: 'speedup' },
  { id: 'deal_spd_res_1h', title: '1h Research Speedup', category: 'speedups', costCrystal: 16, qty: 1, stockLimit: 4, itemId: 'speedup_research_1h', iconKey: 'flask' },
  { id: 'deal_spd_trn_1h', title: '1h Training Speedup', category: 'speedups', costCrystal: 16, qty: 1, stockLimit: 4, itemId: 'speedup_training_1h', iconKey: 'helm' },
  { id: 'deal_heal_spd', title: '10m Healing Draft', category: 'speedups', costCrystal: 9, qty: 2, stockLimit: 6, itemId: 'speedup_heal_10m', iconKey: 'heal' },
  { id: 'deal_eq_chest', title: 'Equipment Chest', category: 'equipment', costCrystal: 35, qty: 1, stockLimit: 3, itemId: 'mat_equip_chest', iconKey: 'chest' },
  { id: 'deal_shard', title: 'Crystal Shard ×5', category: 'materials', costCrystal: 14, qty: 5, stockLimit: 5, itemId: 'mat_crystal_shard', iconKey: 'shard' },
  { id: 'deal_khukuri', title: 'Dragonsteel Khukuri', category: 'equipment', costCrystal: 60, qty: 1, stockLimit: 1, itemId: 'eq_khukuri_blade', iconKey: 'sword', isDaily: true, discountPct: 25 },
  { id: 'deal_daily_scroll', title: 'Daily Scroll Bundle ×5', category: 'special', costCrystal: 24, qty: 5, stockLimit: 2, itemId: 'summon_scroll', iconKey: 'scroll', isDaily: true, discountPct: 40 },
  { id: 'deal_daily_gold', title: 'Royal Gold Cache', category: 'resources', costCrystal: 12, qty: 2, stockLimit: 3, itemId: 'chest_gold_500', iconKey: 'gold', isDaily: true, discountPct: 35 },
];

export const LIMITED_TIME_OFFER = {
  id: 'lto_crystal_chest_l',
  title: 'Crystal Chest (L)',
  subtitle: 'Get +1,000 Gold & Bonus Gear + Scrolls!',
  originalCrystal: 120,
  saleCrystal: 48,
  discountPct: 60,
  rewardRes: { gold: 1000, wood: 500, stone: 500, food: 500 } as Partial<Resources>,
  rewardItems: { summon_scroll: 5, speedup_5m: 4, mat_equip_chest: 1 } as Record<string, number>,
};

export interface PromoCodeDef {
  code: string;
  label: string;
  res?: Partial<Resources>;
  items?: Record<string, number>;
}

export const PROMO_CODES: PromoCodeDef[] = [
  {
    code: 'NEPAL2026',
    label: 'Himalayan Coronation Gift',
    res: { gold: 600, wood: 400, stone: 400, food: 400, crystal: 35 },
    items: { summon_scroll: 5, speedup_5m: 3 },
  },
  {
    code: 'GURKHA100',
    label: 'Gurkha Warriors Supply Pack',
    res: { food: 800, gold: 450, crystal: 25 },
    items: { speedup_training_1h: 2, summon_scroll: 3 },
  },
  {
    code: 'TOWER50',
    label: 'Rising Towers Scholar Pack',
    res: { crystal: 50, stone: 500, wood: 500 },
    items: { speedup_research_1h: 2, mat_equip_chest: 1 },
  },
];

export const SHOP_REFRESH_COOLDOWN_MS = 1000 * 60 * 10; // 10 min

export function validatePromoCode(
  rawCode: string,
  redeemedCodes: string[],
): { ok: true; def: PromoCodeDef } | { ok: false; error: string } {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) return { ok: false, error: 'Enter a promo code first.' };
  const def = PROMO_CODES.find((p) => p.code === clean);
  if (!def) return { ok: false, error: 'Unknown code. Try NEPAL2026, GURKHA100, or TOWER50.' };
  if (redeemedCodes.includes(clean)) return { ok: false, error: `Code ${clean} was already redeemed.` };
  return { ok: true, def };
}

// ───────────────────────────── TREASURE SUMMON HOUSE ─────────────────────────────

export type SummonTierId = 'normal' | 'advanced' | 'epic' | 'legendary';

export interface SummonTierDef {
  id: SummonTierId;
  name: string;
  rewardCount: number;
  scrollCost: number;
  accentHex: string;
  rareChancePct: number;
  tagline: string;
}

export const SUMMON_TIERS: SummonTierDef[] = [
  { id: 'normal', name: 'Normal Summon', rewardCount: 1, scrollCost: 1, accentHex: '#3b82f6', rareChancePct: 12, tagline: 'Get 1 random reward' },
  { id: 'advanced', name: 'Advanced Summon', rewardCount: 3, scrollCost: 3, accentHex: '#a855f7', rareChancePct: 30, tagline: 'Get 3 random rewards' },
  { id: 'epic', name: 'Epic Summon', rewardCount: 5, scrollCost: 5, accentHex: '#f59e0b', rareChancePct: 55, tagline: 'Get 5 random rewards' },
  { id: 'legendary', name: 'Legendary Summon', rewardCount: 10, scrollCost: 10, accentHex: '#dc2626', rareChancePct: 85, tagline: 'Get 10 random rewards' },
];

export const POSSIBLE_SUMMON_REWARDS: Array<{ itemId: string; label: string }> = [
  { itemId: 'eq_royal_helm', label: 'Gurkha Helm' },
  { itemId: 'eq_surya_armor', label: 'Surya Armor' },
  { itemId: 'eq_khukuri_blade', label: 'Khukuri Blade' },
  { itemId: 'eq_lotus_amulet', label: 'Lotus Amulet' },
  { itemId: 'summon_scroll', label: 'Summon Scroll' },
  { itemId: 'mat_crystal_shard', label: 'Crystal Shard' },
  { itemId: 'chest_gold_500', label: 'Gold Pack' },
  { itemId: 'speedup_research_1h', label: '1h Speedup' },
];

export interface SummonPullResult {
  items: Record<string, number>;
  summaryLines: string[];
  rarityHit: 'common' | 'rare' | 'epic' | 'legendary';
}

export function rollSummonRewards(
  tier: SummonTierDef,
  times: number,
  dropBuffPct: number,
  seedVal: number,
): SummonPullResult {
  const totalPulls = tier.rewardCount * Math.max(1, Math.min(10, times));
  const items: Record<string, number> = {};
  let bestRarity: SummonPullResult['rarityHit'] = 'common';
  const rarityRank = { common: 0, rare: 1, epic: 2, legendary: 3 };

  let s = Math.max(1, Math.floor(seedVal)) % 2147483647;
  const nextRand = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };

  const eqPool = ['eq_lotus_amulet', 'eq_royal_helm', 'eq_khukuri_blade', 'eq_surya_armor'];
  const commonPool = ['chest_food_500', 'chest_wood_500', 'chest_stone_500', 'chest_gold_500', 'speedup_5m', 'speedup_heal_10m'];
  const rarePool = ['chest_crystal_100', 'speedup_research_1h', 'speedup_training_1h', 'mat_crystal_shard', 'summon_scroll'];

  const rareThreshold = Math.min(95, tier.rareChancePct + dropBuffPct * 0.6) / 100;

  for (let i = 0; i < totalPulls; i++) {
    const r = nextRand();
    let pickId: string;
    if (tier.id === 'legendary' && i === 0) {
      pickId = eqPool[Math.floor(nextRand() * eqPool.length)];
    } else if (r < rareThreshold * 0.25) {
      pickId = eqPool[Math.floor(nextRand() * eqPool.length)];
    } else if (r < rareThreshold) {
      pickId = rarePool[Math.floor(nextRand() * rarePool.length)];
    } else {
      pickId = commonPool[Math.floor(nextRand() * commonPool.length)];
    }
    items[pickId] = (items[pickId] || 0) + 1;
    const def = INVENTORY_CATALOG[pickId];
    if (def && rarityRank[def.rarity] > rarityRank[bestRarity]) {
      bestRarity = def.rarity;
    }
  }

  const summaryLines = Object.entries(items).map(([id, cnt]) => {
    const def = INVENTORY_CATALOG[id];
    return `${def ? def.name : id} ×${cnt}`;
  });

  return { items, summaryLines, rarityHit: bestRarity };
}

// ───────────────────────────── BARRACKS (Lv. 1–5 TIERS) ─────────────────────────────

export interface BarracksTierStats {
  tier: number;
  hp: number;
  atk: number;
  def: number;
  costPerUnit: Partial<Resources>;
  trainSecPerUnit: number;
}

export const BARRACKS_TIERS: Record<TroopType, BarracksTierStats[]> = {
  magar: [
    { tier: 1, hp: 100, atk: 30, def: 12, costPerUnit: { food: 12, wood: 6, gold: 4 }, trainSecPerUnit: 1.8 },
    { tier: 2, hp: 120, atk: 40, def: 15, costPerUnit: { food: 16, wood: 8, gold: 6 }, trainSecPerUnit: 2.2 },
    { tier: 3, hp: 150, atk: 50, def: 18, costPerUnit: { food: 22, wood: 10, gold: 9 }, trainSecPerUnit: 2.8 },
    { tier: 4, hp: 180, atk: 60, def: 22, costPerUnit: { food: 28, wood: 14, gold: 12 }, trainSecPerUnit: 3.4 },
    { tier: 5, hp: 220, atk: 75, def: 25, costPerUnit: { food: 36, wood: 18, gold: 16 }, trainSecPerUnit: 4.2 },
  ],
  limbu: [
    { tier: 1, hp: 80, atk: 25, def: 10, costPerUnit: { food: 10, wood: 10, gold: 5 }, trainSecPerUnit: 2.0 },
    { tier: 2, hp: 100, atk: 32, def: 12, costPerUnit: { food: 14, wood: 13, gold: 7 }, trainSecPerUnit: 2.5 },
    { tier: 3, hp: 120, atk: 40, def: 14, costPerUnit: { food: 18, wood: 16, gold: 10 }, trainSecPerUnit: 3.0 },
    { tier: 4, hp: 140, atk: 48, def: 17, costPerUnit: { food: 24, wood: 22, gold: 14 }, trainSecPerUnit: 3.7 },
    { tier: 5, hp: 170, atk: 60, def: 20, costPerUnit: { food: 32, wood: 28, gold: 18 }, trainSecPerUnit: 4.5 },
  ],
  thakuri: [
    { tier: 1, hp: 150, atk: 45, def: 20, costPerUnit: { food: 20, wood: 10, stone: 4, gold: 8 }, trainSecPerUnit: 2.6 },
    { tier: 2, hp: 180, atk: 55, def: 24, costPerUnit: { food: 26, wood: 14, stone: 6, gold: 12 }, trainSecPerUnit: 3.2 },
    { tier: 3, hp: 220, atk: 70, def: 28, costPerUnit: { food: 34, wood: 18, stone: 8, gold: 16 }, trainSecPerUnit: 3.8 },
    { tier: 4, hp: 260, atk: 85, def: 32, costPerUnit: { food: 44, wood: 24, stone: 12, gold: 22 }, trainSecPerUnit: 4.6 },
    { tier: 5, hp: 300, atk: 100, def: 36, costPerUnit: { food: 56, wood: 30, stone: 16, gold: 28 }, trainSecPerUnit: 5.5 },
  ],
};

export function getBarracksTierUnlockLevel(tier: number): number {
  return Math.max(1, tier); // Lv.1 unlocks T1, Lv.2 T2, ..., Lv.5 T5
}

export function getBarracksTrainingBatch(
  troop: TroopType,
  tier: number,
  qty: number,
  speedBonusPct: number,
): { cost: Partial<Resources>; durationSec: number } {
  const row = BARRACKS_TIERS[troop].find((t) => t.tier === tier) || BARRACKS_TIERS[troop][0];
  const n = Math.max(1, Math.min(200, Math.floor(qty)));
  const cost: Partial<Resources> = {};
  for (const [k, v] of Object.entries(row.costPerUnit) as Array<[ResourceKey, number]>) {
    cost[k] = Math.round(v * n * 0.35); // scaled neatly to match live economy
  }
  const rawSec = Math.max(4, Math.round(row.trainSecPerUnit * Math.sqrt(n) * 1.4));
  const durationSec = Math.max(3, Math.round(rawSec / (1 + Math.max(0, speedBonusPct) / 100)));
  return { cost, durationSec };
}

export function getBarracksUpgradeCost(currentLevel: number): Partial<Resources> {
  const lv = Math.max(1, currentLevel);
  return {
    food: Math.round(90 * lv),
    wood: Math.round(110 * lv),
    stone: Math.round(90 * lv),
    gold: Math.round(80 * lv),
  };
}

// ───────────────────────────── VIP & ACHIEVEMENTS ─────────────────────────────

export interface VipTierDef {
  level: number;
  pointsRequired: number;
  researchSpeedPct: number;
  trainingSpeedPct: number;
  storageCapPct: number;
  gatherSpeedPct: number;
  dropBuffPct: number;
  dailyBundle: Partial<Resources>;
  dailyScrolls: number;
}

export const VIP_TIERS: VipTierDef[] = Array.from({ length: 10 }, (_, idx) => {
  const lv = idx + 1;
  return {
    level: lv,
    pointsRequired: idx * 250 + Math.max(0, idx - 1) * 150,
    researchSpeedPct: lv * 3,
    trainingSpeedPct: lv * 4,
    storageCapPct: lv * 6,
    gatherSpeedPct: lv * 4,
    dropBuffPct: lv * 3,
    dailyBundle: {
      gold: 80 * lv,
      wood: 60 * lv,
      stone: 60 * lv,
      food: 60 * lv,
      crystal: 5 + lv * 3,
    },
    dailyScrolls: Math.max(1, Math.floor((lv + 1) / 2)),
  };
});

export function getVipInfo(vipPoints: number): {
  current: VipTierDef;
  next: VipTierDef | null;
  progressPct: number;
} {
  let current = VIP_TIERS[0];
  let next: VipTierDef | null = VIP_TIERS[1] || null;
  for (let i = 0; i < VIP_TIERS.length; i++) {
    if (vipPoints >= VIP_TIERS[i].pointsRequired) {
      current = VIP_TIERS[i];
      next = VIP_TIERS[i + 1] || null;
    }
  }
  if (!next) return { current, next: null, progressPct: 100 };
  const span = Math.max(1, next.pointsRequired - current.pointsRequired);
  const pct = Math.max(0, Math.min(100, ((vipPoints - current.pointsRequired) / span) * 100));
  return { current, next, progressPct: pct };
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  metric: 'kills' | 'researchTotal' | 'troops' | 'buildings' | 'power';
  target: number;
  rewardRes: Partial<Resources>;
  rewardScrolls: number;
  iconKey: 'swords' | 'handshake' | 'chest' | 'trophy' | 'star';
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    id: 'ach_conqueror',
    title: 'Conqueror',
    desc: 'Defeat 5 roaming monsters.',
    metric: 'kills',
    target: 5,
    rewardRes: { gold: 180, crystal: 15 },
    rewardScrolls: 2,
    iconKey: 'swords',
  },
  {
    id: 'ach_alliance_hero',
    title: 'Alliance Hero',
    desc: 'Complete 3 Research Lab levels.',
    metric: 'researchTotal',
    target: 3,
    rewardRes: { gold: 160, crystal: 18 },
    rewardScrolls: 2,
    iconKey: 'handshake',
  },
  {
    id: 'ach_resource_master',
    title: 'Resource Master',
    desc: 'Reach 320 total troops in your army.',
    metric: 'troops',
    target: 320,
    rewardRes: { food: 300, wood: 300, crystal: 12 },
    rewardScrolls: 2,
    iconKey: 'chest',
  },
  {
    id: 'ach_kingdom_builder',
    title: 'Kingdom Builder',
    desc: 'Construct 6 buildings across your realm.',
    metric: 'buildings',
    target: 6,
    rewardRes: { stone: 300, gold: 220, crystal: 16 },
    rewardScrolls: 3,
    iconKey: 'trophy',
  },
  {
    id: 'ach_top_player',
    title: 'Top Player',
    desc: 'Surpass 5,000 Kingdom Power.',
    metric: 'power',
    target: 5000,
    rewardRes: { gold: 400, crystal: 30 },
    rewardScrolls: 4,
    iconKey: 'star',
  },
];

// ───────────────────────────── UNIFIED PERSISTED STATE ─────────────────────────────

export interface RulerProfile {
  rulerName: string;
  allianceName: string;
  kingdomName: string;
  email: string;
  language: string;
  region: string;
  joinDate: string;
  avatarEmblem: 'crown' | 'khukuri' | 'lotus' | 'snowlion';
}

export interface BuildingUpgradeTimer {
  building: 'storage' | 'barracks' | 'research_lab' | 'summon_house';
  toLevel: number;
  startedAt: number;
  endsAt: number;
  durationSec: number;
}

export interface DashboardState {
  // Ruler profile & VIP
  profile: RulerProfile;
  vipPoints: number;
  nextVipClaimAt: number;
  claimedAchievements: string[];
  // Research Lab
  researchLabLevel: number;
  techLevels: Record<string, number>;
  researchQueue: ResearchQueueJob | null;
  // Storage House
  storageLevel: number;
  // Barracks
  barracksLevel: number;
  barracksTrainQty: number;
  // Treasure Summon House
  summonHouseLevel: number;
  autoSummon: boolean;
  summonSeed: number;
  lastSummonSummary: string[];
  lastSummonRarity: 'common' | 'rare' | 'epic' | 'legendary';
  // Carvern Shop
  shopRefreshAt: number;
  shopPurchases: Record<string, number>;
  ltoPurchased: boolean;
  redeemedCodes: string[];
  // Active popup building upgrade timer (for Storage/Barracks/Lab/Summon)
  buildingTimer: BuildingUpgradeTimer | null;
  // Inventory & Equipment
  inventory: Record<string, number>;
  equipped: Partial<Record<EquipSlot, string>>;
}

export function createInitialDashboardState(nowMs = Date.now()): DashboardState {
  return {
    profile: {
      rulerName: 'King Dinkar',
      allianceName: 'Gurkha Warriors',
      kingdomName: 'Nepal',
      email: 'dinkar@empire.realm',
      language: 'English',
      region: 'Nepal',
      joinDate: '2026-10-01',
      avatarEmblem: 'crown',
    },
    vipPoints: 350, // starts VIP 2 with clear progress to VIP 3
    nextVipClaimAt: 0,
    claimedAchievements: [],
    researchLabLevel: 1,
    techLevels: {
      research_speed_1: 1,
    },
    researchQueue: null,
    storageLevel: 1,
    barracksLevel: 1,
    barracksTrainQty: 10,
    summonHouseLevel: 1,
    autoSummon: false,
    summonSeed: 48271,
    lastSummonSummary: [],
    lastSummonRarity: 'common',
    shopRefreshAt: nowMs + SHOP_REFRESH_COOLDOWN_MS,
    shopPurchases: {},
    ltoPurchased: false,
    redeemedCodes: [],
    buildingTimer: null,
    inventory: {
      summon_scroll: 12,
      speedup_5m: 6,
      speedup_research_1h: 2,
      speedup_training_1h: 2,
      speedup_heal_10m: 2,
      chest_food_500: 2,
      chest_wood_500: 2,
      chest_stone_500: 2,
      chest_gold_500: 2,
      chest_crystal_100: 1,
      mat_crystal_shard: 5,
      mat_equip_chest: 1,
      eq_lotus_amulet: 1,
    },
    equipped: {
      amulet: 'eq_lotus_amulet',
    },
  };
}

export function readDashboardState(): DashboardState {
  try {
    const raw = window.localStorage.getItem(DASHBOARD_STORAGE_KEY);
    if (!raw) return createInitialDashboardState();
    const parsed = JSON.parse(raw) as Partial<DashboardState>;
    const base = createInitialDashboardState();
    return {
      ...base,
      ...parsed,
      profile: {
        ...base.profile,
        ...(parsed.profile || {}),
      },
      techLevels: parsed.techLevels && typeof parsed.techLevels === 'object' ? parsed.techLevels : base.techLevels,
      shopPurchases: parsed.shopPurchases && typeof parsed.shopPurchases === 'object' ? parsed.shopPurchases : {},
      redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
      claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
      inventory: parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : base.inventory,
      equipped: parsed.equipped && typeof parsed.equipped === 'object' ? parsed.equipped : base.equipped,
      lastSummonSummary: Array.isArray(parsed.lastSummonSummary) ? parsed.lastSummonSummary : [],
    };
  } catch {
    return createInitialDashboardState();
  }
}

export function writeDashboardState(state: DashboardState): void {
  try {
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function formatDuration(msOrSec: number, isMs = true): string {
  const totalSec = Math.max(0, Math.ceil(isMs ? msOrSec / 1000 : msOrSec));
  if (totalSec >= 3600) {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  if (totalSec >= 60) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  return `${totalSec}s`;
}

export function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.floor(n).toLocaleString();
}
