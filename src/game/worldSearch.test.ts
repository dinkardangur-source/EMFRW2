import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_SHRINE_SPACING_KM,
  TIER_COUNTS,
  computeLandmarkBuffs,
  createInitialLandmarkStates,
  filterLandmarkSearch,
  generateWorldLandmarks,
  parseCoordsFromText,
  sanitizeChatText,
  sortSearchResults,
} from './worldSearch';
import { HOME_X, HOME_Y, WORLD_CENTER_X, WORLD_CENTER_Y, WORLD_SIZE, WORLD_TILE_KM } from './types';

test('generates exact counts: 14 C blue, 6 B purple, 4 A red, and 1 Congress', () => {
  const defs = generateWorldLandmarks();
  const c = defs.filter((d) => d.tier === 'C');
  const b = defs.filter((d) => d.tier === 'B');
  const a = defs.filter((d) => d.tier === 'A');
  const cong = defs.filter((d) => d.tier === 'congress');

  assert.equal(c.length, TIER_COUNTS.C);
  assert.equal(b.length, TIER_COUNTS.B);
  assert.equal(a.length, TIER_COUNTS.A);
  assert.equal(cong.length, TIER_COUNTS.congress);
  assert.equal(defs.length, 25);

  // Verify exact light colors
  assert.ok(c.every((s) => s.colorHex === '#38bdf8'));
  assert.ok(b.every((s) => s.colorHex === '#a855f7'));
  assert.ok(a.every((s) => s.colorHex === '#ef4444'));
  assert.equal(cong[0].colorHex, '#facc15');
});

test('Congress is strictly the largest building with unique bounds-safe coordinates', () => {
  const defs = generateWorldLandmarks();
  const cong = defs.find((d) => d.tier === 'congress')!;
  const others = defs.filter((d) => d.tier !== 'congress');

  assert.ok(others.every((s) => cong.footprint > s.footprint && cong.scale > s.scale));

  const idSet = new Set(defs.map((d) => d.id));
  assert.equal(idSet.size, defs.length);

  for (const d of defs) {
    assert.ok(d.tx >= 0 && d.tx < WORLD_SIZE);
    assert.ok(d.ty >= 0 && d.ty < WORLD_SIZE);
  }
});

test('Congress sits at exact world center and every landmark is >= 250 km apart', () => {
  const defs = generateWorldLandmarks();
  const cong = defs.find((d) => d.tier === 'congress')!;
  assert.equal(cong.tx, WORLD_CENTER_X);
  assert.equal(cong.ty, WORLD_CENTER_Y);

  for (let i = 0; i < defs.length; i++) {
    for (let j = i + 1; j < defs.length; j++) {
      const a = defs[i];
      const b = defs[j];
      const distKm = Math.hypot(a.tx - b.tx, a.ty - b.ty) * WORLD_TILE_KM;
      assert.ok(
        distKm >= MIN_SHRINE_SPACING_KM,
        `expected ${a.id} (${a.tx},${a.ty}) and ${b.id} (${b.tx},${b.ty}) to be >= ${MIN_SHRINE_SPACING_KM} km apart, got ${distKm.toFixed(1)} km`,
      );
    }
  }
});

test('computeLandmarkBuffs sums bonuses strictly for player-owned landmarks', () => {
  const defs = generateWorldLandmarks();
  const states = createInitialLandmarkStates(defs);

  const initialBuffs = computeLandmarkBuffs(defs, states);
  assert.equal(initialBuffs.powerBonus, 0);
  assert.equal(initialBuffs.holdsCongress, false);

  const c1 = defs.find((d) => d.tier === 'C')!;
  const cong = defs.find((d) => d.tier === 'congress')!;
  states[c1.id].owner = 'player';
  states[cong.id].owner = 'player';

  const after = computeLandmarkBuffs(defs, states);
  assert.equal(after.capturedC, 1);
  assert.equal(after.holdsCongress, true);
  assert.equal(after.rateBonusPct, c1.rateBonusPct + cong.rateBonusPct);
  assert.equal(after.powerBonus, c1.powerBonus + cong.powerBonus);
});

test('filterLandmarkSearch returns nearest-first sorted results with valid compass distance', () => {
  const defs = generateWorldLandmarks();
  const states = createInitialLandmarkStates(defs);
  const resC = filterLandmarkSearch(defs, states, 'shrine_c', HOME_X, HOME_Y);

  assert.equal(resC.length, 14);
  for (let i = 1; i < resC.length; i++) {
    assert.ok(resC[i].distanceTiles >= resC[i - 1].distanceTiles);
  }

  const manualSorted = sortSearchResults([
    { ...resC[0], id: 'far', distanceTiles: 100 },
    { ...resC[0], id: 'near', distanceTiles: 12 },
  ]);
  assert.equal(manualSorted[0].id, 'near');
});

test('parseCoordsFromText and sanitizeChatText behave deterministically', () => {
  assert.deepEqual(parseCoordsFromText('Rally at (1024, 966)!'), { x: 1024, y: 966 });
  assert.deepEqual(parseCoordsFromText('Check 880, 1200 right now'), { x: 880, y: 1200 });
  assert.equal(parseCoordsFromText('No coordinates here'), null);
  assert.equal(parseCoordsFromText('Out of bounds (9999, 100)'), null);

  assert.equal(sanitizeChatText('  hello   world  '), 'hello world');
  assert.equal(sanitizeChatText('a'.repeat(300)).length, 220);
});
