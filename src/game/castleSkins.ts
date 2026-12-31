// Data-driven Nepalese Castle Skins, Enchanting (Lv.0–10), Buff Math & localStorage Persistence
import { Resources } from './types';

export const CASTLE_SKINS_STORAGE_KEY = 'emfrw2_castle_skins_v1';
export const MAX_CASTLE_ENCHANT_LEVEL = 10;

export interface CastleSkinBuffs {
  atkPct: number;
  defPct: number;
  prodPct: number;
  gatherPct: number;
  researchPct: number;
  marchPct: number;
  hospitalPct: number;
}

export interface CastleSkinDef {
  id: string;
  name: string;
  nepali: string;
  description: string;
  unlockCastleLv: number;
  unlockCost: Partial<Resources>;
  swatchPrimary: string;
  swatchAccent: string;
  tintHex: number;
  emissiveHex: number;
  auraHex: number;
  baseBuffs: CastleSkinBuffs;
}

export interface CastleSkinState {
  equippedId: string;
  unlockedIds: string[];
  enchantLevels: Record<string, number>;
}

const ZERO_BUFFS: CastleSkinBuffs = {
  atkPct: 0,
  defPct: 0,
  prodPct: 0,
  gatherPct: 0,
  researchPct: 0,
  marchPct: 0,
  hospitalPct: 0,
};

export const CASTLE_SKINS: CastleSkinDef[] = [
  {
    id: 'classic_durbar',
    name: 'Classic Durbar',
    nepali: 'पुरानो दरबार',
    description: 'Traditional carved timber and terracotta masonry inspired by Kathmandu Durbar Square.',
    unlockCastleLv: 1,
    unlockCost: {},
    swatchPrimary: '#b45309',
    swatchAccent: '#fde047',
    tintHex: 0xffffff,
    emissiveHex: 0xf59e0b,
    auraHex: 0xfbbf24,
    baseBuffs: { ...ZERO_BUFFS, defPct: 5 },
  },
  {
    id: 'patan_golden',
    name: 'Patan Golden Spire',
    nepali: 'पाटन स्वर्ण शिखर',
    description: 'Burnished brass walls and gilded pagoda roofs radiating solar wealth across the valley.',
    unlockCastleLv: 2,
    unlockCost: { gold: 250, crystal: 25 },
    swatchPrimary: '#d97706',
    swatchAccent: '#fef08a',
    tintHex: 0xffe49c,
    emissiveHex: 0xfacc15,
    auraHex: 0xfde047,
    baseBuffs: { ...ZERO_BUFFS, prodPct: 8 },
  },
  {
    id: 'himalayan_snow',
    name: 'Himalayan Snow Citadel',
    nepali: 'हिमाली श्वेत किल्ला',
    description: 'Frost-white marble ramparts crowned with sapphire ice reflecting the Annapurna peaks.',
    unlockCastleLv: 3,
    unlockCost: { gold: 400, crystal: 40 },
    swatchPrimary: '#bae6fd',
    swatchAccent: '#38bdf8',
    tintHex: 0xdff4ff,
    emissiveHex: 0x38bdf8,
    auraHex: 0x7dd3fc,
    baseBuffs: { ...ZERO_BUFFS, defPct: 10, hospitalPct: 10 },
  },
  {
    id: 'boudha_azure',
    name: 'Boudha Azure Sanctum',
    nepali: 'बौद्ध नील धाम',
    description: 'Sacred lapis-blue sanctum walls lined with golden prayer-flag energy and arcane calm.',
    unlockCastleLv: 4,
    unlockCost: { gold: 550, crystal: 60 },
    swatchPrimary: '#1d4ed8',
    swatchAccent: '#60a5fa',
    tintHex: 0xbfd9ff,
    emissiveHex: 0x3b82f6,
    auraHex: 0x60a5fa,
    baseBuffs: { ...ZERO_BUFFS, researchPct: 10, gatherPct: 10 },
  },
  {
    id: 'dashain_crimson',
    name: 'Dashain Crimson Palace',
    nepali: 'दशैं रक्त महल',
    description: 'Royal vermilion banners and antique bronze spires blessed for victory in siege warfare.',
    unlockCastleLv: 5,
    unlockCost: { gold: 750, crystal: 90 },
    swatchPrimary: '#b91c1c',
    swatchAccent: '#fb923c',
    tintHex: 0xffd1c7,
    emissiveHex: 0xef4444,
    auraHex: 0xf97316,
    baseBuffs: { ...ZERO_BUFFS, atkPct: 12, marchPct: 8 },
  },
];

export function getCastleSkinDef(skinId: string): CastleSkinDef {
  return CASTLE_SKINS.find((s) => s.id === skinId) || CASTLE_SKINS[0];
}

export function createInitialCastleSkinState(): CastleSkinState {
  return {
    equippedId: 'classic_durbar',
    unlockedIds: ['classic_durbar'],
    enchantLevels: { classic_durbar: 0 },
  };
}

/** Enchant potency multiplier: Lv.0 = 1.0x, Lv.1 = 1.15x, ..., Lv.10 = 2.5x (+150%). */
export function getEnchantPotencyMultiplier(enchantLevel: number): number {
  const lv = Math.max(0, Math.min(MAX_CASTLE_ENCHANT_LEVEL, Math.floor(enchantLevel)));
  return Math.round((1 + lv * 0.15) * 100) / 100;
}

export function getSkinEffectiveBuffs(skinId: string, enchantLevel: number): CastleSkinBuffs {
  const def = getCastleSkinDef(skinId);
  const mult = getEnchantPotencyMultiplier(enchantLevel);
  return {
    atkPct: Math.round(def.baseBuffs.atkPct * mult * 10) / 10,
    defPct: Math.round(def.baseBuffs.defPct * mult * 10) / 10,
    prodPct: Math.round(def.baseBuffs.prodPct * mult * 10) / 10,
    gatherPct: Math.round(def.baseBuffs.gatherPct * mult * 10) / 10,
    researchPct: Math.round(def.baseBuffs.researchPct * mult * 10) / 10,
    marchPct: Math.round(def.baseBuffs.marchPct * mult * 10) / 10,
    hospitalPct: Math.round(def.baseBuffs.hospitalPct * mult * 10) / 10,
  };
}

export function getEnchantUpgradeCost(currentLevel: number): Partial<Resources> {
  const lv = Math.max(0, Math.min(MAX_CASTLE_ENCHANT_LEVEL - 1, Math.floor(currentLevel)));
  return {
    gold: 120 + lv * 95,
    crystal: 12 + lv * 14,
  };
}

export function formatCastleBuffSummary(buffs: CastleSkinBuffs): string[] {
  const out: string[] = [];
  if (buffs.atkPct > 0) out.push(`+${buffs.atkPct}% Troop Attack`);
  if (buffs.defPct > 0) out.push(`+${buffs.defPct}% Defense`);
  if (buffs.prodPct > 0) out.push(`+${buffs.prodPct}% Resource Production`);
  if (buffs.gatherPct > 0) out.push(`+${buffs.gatherPct}% Gathering Speed`);
  if (buffs.researchPct > 0) out.push(`+${buffs.researchPct}% Research Speed`);
  if (buffs.marchPct > 0) out.push(`+${buffs.marchPct}% March Speed`);
  if (buffs.hospitalPct > 0) out.push(`+${buffs.hospitalPct}% Hospital Cap`);
  return out;
}

export function readCastleSkinState(): CastleSkinState {
  try {
    const raw = window.localStorage.getItem(CASTLE_SKINS_STORAGE_KEY);
    if (!raw) return createInitialCastleSkinState();
    const parsed = JSON.parse(raw) as Partial<CastleSkinState>;
    const validIds = new Set(CASTLE_SKINS.map((s) => s.id));
    const unlocked = Array.isArray(parsed.unlockedIds)
      ? Array.from(new Set(['classic_durbar', ...parsed.unlockedIds.filter((id) => validIds.has(id))]))
      : ['classic_durbar'];
    const equippedId =
      typeof parsed.equippedId === 'string' && unlocked.includes(parsed.equippedId)
        ? parsed.equippedId
        : 'classic_durbar';
    const enchantLevels: Record<string, number> = { classic_durbar: 0 };
    if (parsed.enchantLevels && typeof parsed.enchantLevels === 'object') {
      for (const [k, v] of Object.entries(parsed.enchantLevels)) {
        if (validIds.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          enchantLevels[k] = Math.max(0, Math.min(MAX_CASTLE_ENCHANT_LEVEL, Math.floor(v)));
        }
      }
    }
    return { equippedId, unlockedIds: unlocked, enchantLevels };
  } catch {
    return createInitialCastleSkinState();
  }
}

export function writeCastleSkinState(state: CastleSkinState): void {
  try {
    window.localStorage.setItem(CASTLE_SKINS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
