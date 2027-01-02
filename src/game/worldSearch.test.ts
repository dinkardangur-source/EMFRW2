import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONGRESS_SHIELD_DAYS,
  DAY_MS,
  LANDMARK_GARRISON_SIZE,
  MAX_ALLIANCE_SHRINES,
  MIN_SHRINE_SPACING_KM,
  SHRINE_SHIELD_DAYS,
  TIER_COUNTS,
  buildLandmarkLinks,
  computeGarrisonByHp,
  computeLandmarkBuffs,
  countAllianceLandmarks,
  createInitialLandmarkStates,
  filterLandmarkSearch,
  formatShieldDuration,
  formatTroopCompact,
  generateWorldLandmarks,
  getLandmarkCaptureStatus,
  getLandmarkGarrisonSpec,
  getLandmarkShieldDurationMs,
  isShieldActive,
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

test('buildLandmarkLinks creates a complete reachable C -> B -> A -> Congress graph', () => {
  const defs = generateWorldLandmarks();
  const links = buildLandmarkLinks(defs);
  const bDefs = defs.filter((d) => d.tier === 'B');
  const aDefs = defs.filter((d) => d.tier === 'A');
  const cong = defs.find((d) => d.tier === 'congress')!;

  // Every B has >= 1 incoming C, every A has >= 1 incoming B, and all 4 A connect to Congress
  for (const b of bDefs) {
    assert.ok(links.some((l) => l.fromTier === 'C' && l.toId === b.id), `B ${b.id} missing incoming C`);
  }
  for (const a of aDefs) {
    assert.ok(links.some((l) => l.fromTier === 'B' && l.toId === a.id), `A ${a.id} missing incoming B`);
    assert.ok(links.some((l) => l.fromId === a.id && l.toId === cong.id), `A ${a.id} missing link to Congress`);
  }

  // Initial rival alliances obey <= MAX_ALLIANCE_SHRINES
  const states = createInitialLandmarkStates(defs);
  for (const tag of ['IMP', 'YAK', 'EVR']) {
    assert.ok(
      countAllianceLandmarks(states, tag) <= MAX_ALLIANCE_SHRINES,
      `Rival ${tag} exceeds ${MAX_ALLIANCE_SHRINES} shrine cap`,
    );
  }
});

test('connected chain enforces C -> B -> A -> Congress and blocks unrelated shrines', () => {
  const defs = generateWorldLandmarks();
  const links = buildLandmarkLinks(defs);
  const states = createInitialLandmarkStates(defs, 0);
  // Clear shields to isolate chain progression rule
  for (const s of Object.values(states)) s.shieldUntil = 0;

  // Pick a C -> B -> A -> Congress chain directly from links
  const cToB = links.find((l) => l.fromTier === 'C' && l.toTier === 'B')!;
  const bToA = links.find((l) => l.fromId === cToB.toId && l.toTier === 'A')!;
  const cong = defs.find((d) => d.tier === 'congress')!;
  const otherB = defs.find((d) => d.tier === 'B' && d.id !== cToB.toId)!;

  // Fresh alliance: C is open, B/A/Congress are locked
  assert.equal(getLandmarkCaptureStatus(cToB.fromId, defs, states, links).canCapture, true);
  assert.equal(getLandmarkCaptureStatus(cToB.toId, defs, states, links).reason, 'missing_link');
  assert.equal(getLandmarkCaptureStatus(bToA.toId, defs, states, links).reason, 'missing_link');
  assert.equal(getLandmarkCaptureStatus(cong.id, defs, states, links).reason, 'missing_link');

  // Take connected C -> unlocks ONLY its linked B, not an unrelated B
  states[cToB.fromId].owner = 'player';
  states[cToB.fromId].ownerTag = 'HML';
  assert.equal(getLandmarkCaptureStatus(cToB.toId, defs, states, links).canCapture, true);
  assert.equal(getLandmarkCaptureStatus(otherB.id, defs, states, links).reason, 'missing_link');
  assert.equal(getLandmarkCaptureStatus(bToA.toId, defs, states, links).reason, 'missing_link');

  // Take B -> unlocks its linked A
  states[cToB.toId].owner = 'player';
  states[cToB.toId].ownerTag = 'HML';
  assert.equal(getLandmarkCaptureStatus(bToA.toId, defs, states, links).canCapture, true);

  // Losing C keeps already-held B owned (no cascading wipe)
  states[cToB.fromId].owner = 'enemy';
  states[cToB.fromId].ownerTag = 'EVR';
  assert.equal(states[cToB.toId].owner, 'player');
  assert.equal(getLandmarkCaptureStatus(bToA.toId, defs, states, links).canCapture, true);

  // Take A -> unlocks Congress
  states[bToA.toId].owner = 'player';
  states[bToA.toId].ownerTag = 'HML';
  assert.equal(getLandmarkCaptureStatus(cong.id, defs, states, links).canCapture, true);
});

test('max 5 shrines per alliance (including Congress) blocks 6th capture until released', () => {
  const defs = generateWorldLandmarks();
  const links = buildLandmarkLinks(defs);
  const states = createInitialLandmarkStates(defs);
  // Mark barriers dissolved to isolate the 5-shrine alliance cap rule
  for (const s of Object.values(states)) s.shieldUntil = -1;

  const cDefs = defs.filter((d) => d.tier === 'C');
  // Occupy 4 C shrines + Congress? Use a real chain (C, B, A, Congress = 4) + 1 extra C = 5
  const cToB = links.find((l) => l.fromTier === 'C' && l.toTier === 'B')!;
  const bToA = links.find((l) => l.fromId === cToB.toId && l.toTier === 'A')!;
  const cong = defs.find((d) => d.tier === 'congress')!;
  const extraC = cDefs.find((d) => d.id !== cToB.fromId)!;
  const sixthC = cDefs.find((d) => d.id !== cToB.fromId && d.id !== extraC.id)!;

  for (const id of [cToB.fromId, cToB.toId, bToA.toId, cong.id, extraC.id]) {
    states[id].owner = 'player';
    states[id].ownerTag = 'HML';
  }
  const buffs = computeLandmarkBuffs(defs, states);
  assert.equal(buffs.totalHeld, 5);
  assert.equal(buffs.maxAllowed, MAX_ALLIANCE_SHRINES);

  const blocked = getLandmarkCaptureStatus(sixthC.id, defs, states, links);
  assert.equal(blocked.canCapture, false);
  assert.equal(blocked.reason, 'limit_reached');

  // Releasing one shrine frees a slot
  states[extraC.id].owner = 'neutral';
  states[extraC.id].ownerTag = '';
  const opened = getLandmarkCaptureStatus(sixthC.id, defs, states, links);
  assert.equal(opened.canCapture, true);
  assert.equal(opened.heldCount, 4);
});

test('protective barrier shields grant 14 days to C/B/A shrines and 28 days to Congress and block attacks', () => {
  const now = 1_700_000_000_000;
  const defs = generateWorldLandmarks();
  const links = buildLandmarkLinks(defs);
  const states = createInitialLandmarkStates(defs, now);
  const cong = defs.find((d) => d.tier === 'congress')!;
  const shrineC = defs.find((d) => d.tier === 'C')!;
  const shrineB = defs.find((d) => d.tier === 'B')!;
  const shrineA = defs.find((d) => d.tier === 'A')!;

  assert.equal(getLandmarkShieldDurationMs('C'), SHRINE_SHIELD_DAYS * DAY_MS);
  assert.equal(getLandmarkShieldDurationMs('B'), SHRINE_SHIELD_DAYS * DAY_MS);
  assert.equal(getLandmarkShieldDurationMs('A'), SHRINE_SHIELD_DAYS * DAY_MS);
  assert.equal(getLandmarkShieldDurationMs('congress'), CONGRESS_SHIELD_DAYS * DAY_MS);

  // Congress starts shielded for 28 days
  assert.equal(isShieldActive(states[cong.id].shieldUntil, now), true);
  assert.equal(states[cong.id].shieldUntil - now, 28 * DAY_MS);
  assert.equal(formatShieldDuration(states[cong.id].shieldUntil - now), '28d 00h');

  // ALL C, B, and A shrines (including neutral!) start shielded for 14 days
  for (const sDef of [shrineC, shrineB, shrineA]) {
    assert.equal(isShieldActive(states[sDef.id].shieldUntil, now), true);
    assert.equal(states[sDef.id].shieldUntil - now, 14 * DAY_MS);
    assert.equal(formatShieldDuration(states[sDef.id].shieldUntil - now), '14d 00h');
  }
  assert.equal(states[shrineC.id].owner, 'neutral');

  // Shielded neutral C shrine blocks capture until barrier dissolves
  const blockedC = getLandmarkCaptureStatus(shrineC.id, defs, states, links, 'HML', now);
  assert.equal(blockedC.canCapture, false);
  assert.equal(blockedC.reason, 'shielded');
  assert.equal(blockedC.shieldRemainingMs, 14 * DAY_MS);

  // Shielded Congress also blocks capture
  const blockedCong = getLandmarkCaptureStatus(cong.id, defs, states, links, 'HML', now);
  assert.equal(blockedCong.canCapture, false);
  assert.equal(blockedCong.reason, 'shielded');
  assert.equal(blockedCong.shieldRemainingMs, 28 * DAY_MS);

  // After barrier dissolves (shieldUntil = -1), neutral C shrine opens for capture
  states[shrineC.id].shieldUntil = -1;
  assert.equal(isShieldActive(states[shrineC.id].shieldUntil, now), false);
  const openC = getLandmarkCaptureStatus(shrineC.id, defs, states, links, 'HML', now);
  assert.equal(openC.canCapture, true);
  assert.equal(openC.reason, 'ok');

  // Formatting checks
  assert.equal(formatShieldDuration(14 * DAY_MS), '14d 00h');
  assert.equal(formatShieldDuration(13 * DAY_MS + 5 * 3_600_000), '13d 05h');
  assert.equal(formatShieldDuration(0), 'Open');
});

test('landmarks station 100,000 T1–T4 troops (45/35/20 split) with escalating stats and proportional attrition', () => {
  const defs = generateWorldLandmarks();
  const states = createInitialLandmarkStates(defs, 1_700_000_000_000);
  const c = defs.find((d) => d.tier === 'C')!;
  const b = defs.find((d) => d.tier === 'B')!;
  const a = defs.find((d) => d.tier === 'A')!;
  const cong = defs.find((d) => d.tier === 'congress')!;

  assert.equal(c.tierLabel, 'T1');
  assert.equal(b.tierLabel, 'T2');
  assert.equal(a.tierLabel, 'T3');
  assert.equal(cong.tierLabel, 'T4');

  // Escalating T1 -> T2 -> T3 -> T4 defender stats
  assert.ok(c.guardianHp < b.guardianHp && b.guardianHp < a.guardianHp && a.guardianHp < cong.guardianHp);
  assert.ok(c.guardianAtk < b.guardianAtk && b.guardianAtk < a.guardianAtk && a.guardianAtk < cong.guardianAtk);
  assert.ok(c.guardianDef < b.guardianDef && b.guardianDef < a.guardianDef && a.guardianDef < cong.guardianDef);

  // Every shrine & Congress starts with exact 100,000 troops (45k / 35k / 20k)
  for (const d of [c, b, a, cong]) {
    const g = states[d.id].garrison;
    assert.equal(g.total, LANDMARK_GARRISON_SIZE);
    assert.equal(g.magar, 45_000);
    assert.equal(g.limbu, 35_000);
    assert.equal(g.thakuri, 20_000);
    assert.equal(formatTroopCompact(g.total), '100k');
  }

  // Proportional attrition tracks HP cleanly down to zero
  const half = computeGarrisonByHp('C', c.guardianHp / 2, c.guardianHp);
  assert.equal(half.total, 50_000);
  assert.equal(half.magar, 22_500);
  assert.equal(half.limbu, 17_500);
  assert.equal(half.thakuri, 10_000);

  const defeated = computeGarrisonByHp('congress', 0, cong.guardianHp);
  assert.equal(defeated.total, 0);
  assert.equal(defeated.magar, 0);
  assert.equal(defeated.limbu, 0);
  assert.equal(defeated.thakuri, 0);

  assert.equal(getLandmarkGarrisonSpec('congress').statMultiplier, 4.0);
});
