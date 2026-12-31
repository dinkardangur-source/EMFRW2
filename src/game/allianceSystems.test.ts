import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLIANCE_RENAME_CRYSTAL_COST,
  ALLIANCE_TABS,
  applyAllianceExp,
  canActorAddRank,
  canActorChangeRank,
  canActorRemoveMember,
  createInitialAllianceState,
  getAllianceMemberCap,
  getAllianceRankCaps,
  getAllianceRenameCost,
} from './allianceSystems.ts';
import { computeAcademyPower, TECH_NODES } from './dashboardSystems.ts';

test('defines all 10 Core Alliance tabs with Nepalese labels', () => {
  const expected = [
    'info',
    'battle',
    'shrine',
    'building',
    'technology',
    'gift',
    'help',
    'shop',
    'governance',
    'distribution',
  ];
  assert.deepEqual(ALLIANCE_TABS.map((t) => t.id), expected);
  for (const tab of ALLIANCE_TABS) {
    assert.ok(tab.nepali.trim().length > 0, `missing Nepali label for ${tab.id}`);
    assert.ok(tab.desc.trim().length > 0, `missing description for ${tab.id}`);
  }
});

test('applyAllianceExp levels up alliance deterministically and keeps leftover EXP', () => {
  const base = createInitialAllianceState('King Dinkar');
  const leveled = applyAllianceExp({ ...base, level: 1, exp: 900, nextExp: 1000 }, 250);
  assert.equal(leveled.level, 2);
  assert.equal(leveled.exp, 150);
  assert.ok(leveled.nextExp > 1000);
});

test('computeAcademyPower increases with Academy level and advanced counter tech', () => {
  const base = computeAcademyPower({}, 1);
  const upgraded = computeAcademyPower({ resource_yield_1: 3, adv_inf_hp_vs_arc: 2 }, 3);
  assert.ok(upgraded > base);
  assert.ok(TECH_NODES.some((n) => n.id === 'adv_inf_hp_vs_arc'));
  assert.ok(TECH_NODES.some((n) => n.id === 'adv_arc_def_vs_cav'));
  assert.ok(TECH_NODES.some((n) => n.id === 'adv_cav_def_vs_inf'));
});

test('alliance member cap scales from 50 at Level 1 to 200 at Level 5 with fixed R4/R3/R2 caps', () => {
  assert.equal(getAllianceMemberCap(1), 50);
  assert.equal(getAllianceMemberCap(2), 88);
  assert.equal(getAllianceMemberCap(3), 125);
  assert.equal(getAllianceMemberCap(4), 163);
  assert.equal(getAllianceMemberCap(5), 200);
  assert.equal(getAllianceMemberCap(9), 200);

  assert.deepEqual(getAllianceRankCaps(1), { R5: 1, R4: 8, R3: 18, R2: 24, R1: 0 });
  assert.deepEqual(getAllianceRankCaps(2), { R5: 1, R4: 8, R3: 18, R2: 24, R1: 37 });
  assert.deepEqual(getAllianceRankCaps(3), { R5: 1, R4: 8, R3: 18, R2: 24, R1: 74 });
  assert.deepEqual(getAllianceRankCaps(4), { R5: 1, R4: 8, R3: 18, R2: 24, R1: 112 });
  assert.deepEqual(getAllianceRankCaps(5), { R5: 1, R4: 8, R3: 18, R2: 24, R1: 149 });
});

test('R5 has full control, R4 can only add/remove R3-R1, and R3-R1 are basic members', () => {
  assert.equal(canActorAddRank('R5', 'R4'), true);
  assert.equal(canActorAddRank('R5', 'R3'), true);
  assert.equal(canActorAddRank('R5', 'R5'), false);

  assert.equal(canActorAddRank('R4', 'R4'), false);
  assert.equal(canActorAddRank('R4', 'R3'), true);
  assert.equal(canActorAddRank('R4', 'R2'), true);
  assert.equal(canActorAddRank('R4', 'R1'), true);

  for (const r of ['R3', 'R2', 'R1'] as const) {
    assert.equal(canActorAddRank(r, 'R1'), false);
    assert.equal(canActorRemoveMember(r, 'R1'), false);
    assert.equal(canActorChangeRank(r, 'R2', 'R3'), false);
  }

  assert.equal(canActorRemoveMember('R5', 'R4'), true);
  assert.equal(canActorRemoveMember('R5', 'R5'), false);
  assert.equal(canActorRemoveMember('R4', 'R4'), false);
  assert.equal(canActorRemoveMember('R4', 'R3'), true);
  assert.equal(canActorRemoveMember('R4', 'R1'), true);

  assert.equal(canActorChangeRank('R5', 'R2', 'R4'), true);
  assert.equal(canActorChangeRank('R5', 'R5', 'R4'), false);
  assert.equal(canActorChangeRank('R5', 'R3', 'R5'), false);
  assert.equal(canActorChangeRank('R4', 'R2', 'R3'), false);
});

test('alliance rename and tag change is free first time and 500 crystals afterwards', () => {
  assert.equal(ALLIANCE_RENAME_CRYSTAL_COST, 500);
  const fresh = createInitialAllianceState('King Dinkar');
  assert.equal(fresh.joined, false);
  assert.equal(fresh.level, 1);
  assert.equal(getAllianceRenameCost(fresh), 0);
  assert.equal(getAllianceRenameCost({ renameUsed: false }), 0);
  assert.equal(getAllianceRenameCost({ renameUsed: true }), 500);
});

