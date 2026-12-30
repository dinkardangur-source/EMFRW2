import type { ResourceKey } from './types';

/** Max resource reserve capacities for Level 1..5 deposits (Crystal uses 50% for rarity). */
export const RESOURCE_LEVEL_RESERVES = [1000, 2500, 5000, 8000, 12000] as const;

export const MIN_MONSTER_FIGHT_SEC = 15;
export const MAX_MONSTER_FIGHT_SEC = 25;

/** Deterministic target combat duration between 15s (low level) and 25s (elite/boss). */
export function getMonsterTargetDuration(level: number): number {
  const clamped = Math.max(1, level);
  const scaled = MIN_MONSTER_FIGHT_SEC + Math.min(10, Math.max(0, (clamped - 2) * 1.25));
  return Math.round(Math.max(MIN_MONSTER_FIGHT_SEC, Math.min(MAX_MONSTER_FIGHT_SEC, scaled)));
}

/**
 * Enforces smooth 15-25 second monster combat pacing even against large squads.
 * Caps damage per hit so HP follows the fight timeline without ever going negative.
 */
export function applyPacedMonsterDamage(
  currentHp: number,
  maxHp: number,
  rawDamage: number,
  elapsedSec: number,
  targetDurationSec: number,
): { applied: number; nextHp: number } {
  if (currentHp <= 0) return { applied: 0, nextHp: 0 };
  const safeDur = Math.max(MIN_MONSTER_FIGHT_SEC, Math.min(MAX_MONSTER_FIGHT_SEC, targetDurationSec));
  const safeElapsed = Math.max(0, elapsedSec);
  const baseDmg = Math.max(1, Math.floor(rawDamage));

  // Before the target duration matures, keep a smooth pacing floor so giant armies don't 1-shot monsters.
  if (safeElapsed < safeDur) {
    const progress = safeElapsed / safeDur;
    // Allow slightly stronger bursts early while strictly keeping monster alive until targetDurationSec
    const minHpFloor = Math.max(1, Math.ceil(maxHp * (1 - progress * 0.96)));
    if (currentHp <= minHpFloor) {
      // Gentle chip damage so floating numbers stay responsive without finishing early
      return { applied: 0, nextHp: currentHp };
    }
    const allowed = Math.max(1, Math.min(baseDmg, currentHp - minHpFloor));
    return { applied: allowed, nextHp: currentHp - allowed };
  }

  // Once the 15-25s fight window matures, allow decisive finishing hits (never stall past max time).
  const finishDmg = Math.max(baseDmg, Math.ceil(maxHp * 0.25));
  const applied = Math.min(currentHp, finishDmg);
  return { applied, nextHp: Math.max(0, currentHp - applied) };
}

/**
 * Deterministically assigns Level 1..5 to a world resource deposit using distance from Citadel,
 * biome richness bonus, and coordinate hash [0..1].
 */
export function getResourceNodeLevel(
  distFromHomeTiles: number,
  isRichBiome: boolean,
  hashVal: number,
): number {
  const distTier = distFromHomeTiles >= 75 ? 4 : distFromHomeTiles >= 45 ? 3 : distFromHomeTiles >= 22 ? 2 : 1;
  const biomeBoost = isRichBiome ? 1 : 0;
  const jitter = hashVal > 0.72 ? 1 : hashVal < 0.18 ? -1 : 0;
  return Math.max(1, Math.min(5, distTier + biomeBoost + jitter));
}

export function getResourceReserveCap(level: number, resType: ResourceKey): number {
  const idx = Math.max(0, Math.min(RESOURCE_LEVEL_RESERVES.length - 1, Math.floor(level) - 1));
  const base = RESOURCE_LEVEL_RESERVES[idx];
  return resType === 'crystal' ? Math.round(base * 0.5) : base;
}

export function estimateMiningFinishSec(remaining: number, totalGatherRate: number): number {
  if (remaining <= 0) return 0;
  const rate = Math.max(1, totalGatherRate);
  return Math.max(1, Math.ceil(remaining / rate));
}

export function formatCompactDuration(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}
