import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canResolveMonsterStrike,
  getMonsterMeleeReach,
  getMonsterStrikeDamage,
  getTroopHpBarColor,
  MONSTER_ATTACK_CYCLE,
  MONSTER_CLEAVE_MAX_EXTRA,
  MONSTER_WINDUP,
  monsterWindupProgress,
  selectMonsterCleaveTargets,
} from './monsterCombat';

test('monster strikes need a living target still within reach', () => {
  assert.equal(canResolveMonsterStrike(1.1, 1.15, true), true);
  assert.equal(canResolveMonsterStrike(1.5, 1.15, true), true);
  assert.equal(canResolveMonsterStrike(1.7, 1.15, true), false);
  assert.equal(canResolveMonsterStrike(0.1, 1.15, false), false);
});

test('heavy beasts telegraph strikes longer and gain scaled melee reach', () => {
  assert.ok(MONSTER_WINDUP.golem > MONSTER_WINDUP.goblin);
  for (const duration of Object.values(MONSTER_WINDUP)) {
    assert.ok(duration > 0 && duration < MONSTER_ATTACK_CYCLE);
  }
  assert.equal(monsterWindupProgress('golem', MONSTER_WINDUP.golem), 0);
  assert.equal(monsterWindupProgress('golem', 0), 1);
  assert.ok(getMonsterMeleeReach(1.75) > getMonsterMeleeReach(0.85));
});

test('monster damage delivers moderate primary and reduced cleave injuries', () => {
  const primary = getMonsterStrikeDamage(10, 6, 2, false);
  const cleave = getMonsterStrikeDamage(10, 6, 2, true);
  assert.ok(primary >= 8);
  assert.ok(cleave >= 3 && cleave < primary);
  assert.ok(getMonsterStrikeDamage(52, 6, 10, false) > primary);
});

test('cleave selects up to two closest visible living troops deterministically', () => {
  const primary = { id: 1, x: 0, z: 0, hp: 100, visible: true };
  const candidates = [
    primary,
    { id: 2, x: 0.9, z: 0, hp: 100, visible: false }, // hidden -> ignored
    { id: 3, x: 0.5, z: 0, hp: 0, visible: true }, // dead -> ignored
    { id: 4, x: 2.5, z: 0, hp: 100, visible: true }, // out of radius -> ignored
    { id: 5, x: 1.2, z: 0, hp: 100, visible: true },
    { id: 6, x: 0.6, z: 0, hp: 100, visible: true },
    { id: 7, x: 0.8, z: 0, hp: 100, visible: true },
  ];
  const extras = selectMonsterCleaveTargets(primary, candidates);
  assert.equal(extras.length, MONSTER_CLEAVE_MAX_EXTRA);
  assert.deepEqual(extras.map((t) => t.id), [6, 7]);
});

test('troop HP bar ramps from sky blue to amber to red as troops take injuries', () => {
  assert.equal(getTroopHpBarColor(1.0), '#38bdf8');
  assert.equal(getTroopHpBarColor(0.5), '#f59e0b');
  assert.equal(getTroopHpBarColor(0.2), '#ef4444');
});
