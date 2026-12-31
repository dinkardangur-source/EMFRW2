import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CASTLE_SKINS,
  MAX_CASTLE_ENCHANT_LEVEL,
  createInitialCastleSkinState,
  formatCastleBuffSummary,
  getEnchantPotencyMultiplier,
  getEnchantUpgradeCost,
  getSkinEffectiveBuffs,
} from './castleSkins.ts';

test('defines 5 Nepalese castle skins with unique ids and valid base buffs', () => {
  assert.equal(CASTLE_SKINS.length, 5);
  const ids = new Set(CASTLE_SKINS.map((s) => s.id));
  assert.equal(ids.size, 5);
  for (const s of CASTLE_SKINS) {
    assert.ok(s.name.trim().length > 0);
    assert.ok(s.nepali.trim().length > 0);
    const lines = formatCastleBuffSummary(s.baseBuffs);
    assert.ok(lines.length >= 1, `skin ${s.id} should grant at least one stat buff`);
  }
});

test('enchant potency scales deterministically from Lv.0 (1.0x) to Lv.10 (2.5x)', () => {
  assert.equal(getEnchantPotencyMultiplier(0), 1);
  assert.equal(getEnchantPotencyMultiplier(2), 1.3);
  assert.equal(getEnchantPotencyMultiplier(MAX_CASTLE_ENCHANT_LEVEL), 2.5);
  assert.equal(getEnchantPotencyMultiplier(99), 2.5);

  const lv0 = getSkinEffectiveBuffs('dashain_crimson', 0);
  const lv10 = getSkinEffectiveBuffs('dashain_crimson', 10);
  assert.equal(lv0.atkPct, 12);
  assert.equal(lv10.atkPct, 30);
  assert.equal(lv10.marchPct, 20);
});

test('enchant upgrade cost increases with level and initial state starts with classic_durbar', () => {
  const init = createInitialCastleSkinState();
  assert.equal(init.equippedId, 'classic_durbar');
  assert.deepEqual(init.unlockedIds, ['classic_durbar']);
  const c0 = getEnchantUpgradeCost(0);
  const c5 = getEnchantUpgradeCost(5);
  assert.ok((c5.gold ?? 0) > (c0.gold ?? 0));
  assert.ok((c5.crystal ?? 0) > (c0.crystal ?? 0));
});
