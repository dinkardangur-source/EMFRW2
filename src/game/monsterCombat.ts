import type { MonsterType } from './types';

export const MONSTER_WINDUP: Record<MonsterType,number> = {
  slime:.30, goblin:.38, skeleton:.42, orc:.56, yeti:.66, golem:.78, dragon:.72,
};
export const MONSTER_ATTACK_CYCLE = 1.25;
/** A committed attack cannot change targets mid-swing, or hit a removed/out-of-range target. */
export function canResolveMonsterStrike(distance:number,reach:number,alive:boolean):boolean {
  return alive && distance <= reach + .28;
}
export function monsterWindupProgress(type:MonsterType,remaining:number):number {
  return Math.max(0, Math.min(1, 1-remaining/MONSTER_WINDUP[type]));
}
