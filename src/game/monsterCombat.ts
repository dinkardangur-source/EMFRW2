import type { MonsterType } from './types';

export const MONSTER_WINDUP: Record<MonsterType,number> = {
  slime:.30, goblin:.38, skeleton:.42, orc:.56, yeti:.66, golem:.78, dragon:.72,
};
export const MONSTER_ATTACK_CYCLE = 1.25;
export const MONSTER_CLEAVE_RADIUS = 1.85;
export const MONSTER_CLEAVE_MAX_EXTRA = 2;
export const MONSTER_CLEAVE_MULT = 0.55;
export const TROOP_HIT_FLASH_SECONDS = 0.24;
export const MONSTER_DEATH_FALL_SECONDS = 0.88;

/** Scale-aware monster melee reach so large creatures cleanly connect with close formations. */
export function getMonsterMeleeReach(scale: number): number {
  return Math.max(1.25, Math.min(2.35, 1.35 + (scale - 0.85) * 0.82));
}

/** A committed attack cannot change targets mid-swing, or hit a removed/out-of-range target. */
export function canResolveMonsterStrike(distance:number,reach:number,alive:boolean):boolean {
  return alive && distance <= reach + .38;
}

export function monsterWindupProgress(type:MonsterType,remaining:number):number {
  return Math.max(0, Math.min(1, 1-remaining/MONSTER_WINDUP[type]));
}

/** Moderate injury formula calibrated so 15–25s monster battles visibly wound frontline troops. */
export function getMonsterStrikeDamage(
  attack: number,
  defense: number,
  monsterLevel: number,
  isCleave = false,
): number {
  const floor = Math.round(5 + monsterLevel * 1.4);
  const raw = Math.max(floor, Math.round(attack * 1.18 - defense));
  return isCleave ? Math.max(3, Math.round(raw * MONSTER_CLEAVE_MULT)) : raw;
}

/**
 * Selects up to `maxExtra` nearby visible living troops around the primary strike target
 * deterministically by distance then entity ID for small cleave splash hits.
 */
export function selectMonsterCleaveTargets<
  T extends { id: number; x: number; z: number; hp: number; visible: boolean },
>(
  primary: T,
  candidates: readonly T[],
  radius = MONSTER_CLEAVE_RADIUS,
  maxExtra = MONSTER_CLEAVE_MAX_EXTRA,
): T[] {
  if (maxExtra <= 0 || radius <= 0) return [];
  const scored: Array<{ item: T; d: number }> = [];
  for (const cand of candidates) {
    if (cand.id === primary.id || cand.hp <= 0 || !cand.visible) continue;
    const d = Math.hypot(cand.x - primary.x, cand.z - primary.z);
    if (d <= radius) scored.push({ item: cand, d });
  }
  scored.sort((a, b) => a.d - b.d || a.item.id - b.item.id);
  return scored.slice(0, maxExtra).map((s) => s.item);
}

/** Healthy (sky blue) → Bruised (amber) → Critical (red) troop HP bar color ramp. */
export function getTroopHpBarColor(hpRatio: number): string {
  if (hpRatio >= 0.65) return '#38bdf8';
  if (hpRatio >= 0.35) return '#f59e0b';
  return '#ef4444';
}
