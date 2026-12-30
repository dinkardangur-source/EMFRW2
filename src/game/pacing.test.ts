import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPacedMonsterDamage,
  estimateMiningFinishSec,
  formatCompactDuration,
  getMonsterTargetDuration,
  getResourceNodeLevel,
  getResourceReserveCap,
} from './pacing';
import { MONSTER_TYPES } from './types';

test('monster target fight durations stay strictly between 15 and 25 seconds', () => {
  for (const def of Object.values(MONSTER_TYPES)) {
    const dur = getMonsterTargetDuration(def.level);
    assert.ok(dur >= 15 && dur <= 25, `${def.name} Lv.${def.level} duration ${dur} out of [15, 25]`);
  }
  assert.equal(getMonsterTargetDuration(2), 15);
  assert.equal(getMonsterTargetDuration(10), 25);
});

test('paced monster damage stops a massive 100-troop army from killing before 15s and finishes cleanly at target time', () => {
  const maxHp = MONSTER_TYPES.slime.hp;
  const dur = getMonsterTargetDuration(MONSTER_TYPES.slime.level);
  let hp = maxHp;
  for (let sec = 0; sec < dur - 1; sec++) {
    const res = applyPacedMonsterDamage(hp, maxHp, 9999, sec, dur);
    hp = res.nextHp;
    assert.ok(hp > 0, `Monster died early at ${sec}s (dur=${dur}s)`);
  }
  // Once the 15-25s window completes, lethal hits finish the monster reliably
  for (let step = 0; step < 5 && hp > 0; step++) {
    hp = applyPacedMonsterDamage(hp, maxHp, 20, dur + step * 0.5, dur).nextHp;
  }
  assert.equal(hp, 0, 'Monster should die cleanly once target combat duration matures');
});

test('resource node levels span 1-5 with reserves from 1,000 to 12,000 (half for crystal)', () => {
  assert.equal(getResourceReserveCap(1, 'wood'), 1000);
  assert.equal(getResourceReserveCap(2, 'stone'), 2500);
  assert.equal(getResourceReserveCap(3, 'gold'), 5000);
  assert.equal(getResourceReserveCap(4, 'food'), 8000);
  assert.equal(getResourceReserveCap(5, 'wood'), 12000);
  assert.equal(getResourceReserveCap(5, 'crystal'), 6000);
  assert.equal(getResourceNodeLevel(10, false, 0.1), 1);
  assert.equal(getResourceNodeLevel(85, true, 0.9), 5);
});

test('mining finish time and compact duration formatter read clearly', () => {
  assert.equal(estimateMiningFinishSec(1200, 60), 20);
  assert.equal(formatCompactDuration(18), '18s');
  assert.equal(formatCompactDuration(125), '2m 5s');
  assert.equal(formatCompactDuration(3720), '1h 2m');
});
