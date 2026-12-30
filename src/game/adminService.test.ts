import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bundleHasAnyReward,
  formatBanRemaining,
  isBanCurrentlyActive,
  makeSafeDocId,
  sanitizeResourceBundle,
} from './adminService';

test('sanitizeResourceBundle clamps negative values and enforces caps', () => {
  const out = sanitizeResourceBundle({ food: -10, wood: 500, gold: 9e12, crystal: 250 });
  assert.deepEqual(out, {
    food: 0,
    wood: 500,
    stone: 0,
    gold: 1_000_000_000,
    crystal: 250,
  });
  assert.equal(bundleHasAnyReward(out), true);
  assert.equal(bundleHasAnyReward(sanitizeResourceBundle({})), false);
});

test('makeSafeDocId produces Firestore-safe identifiers', () => {
  const id = makeSafeDocId('event', 'Royal Harvest!! 2026');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
});

test('ban status and countdown formatter handle permanent, timed, and expired bans', () => {
  const now = 1_000_000;
  assert.equal(isBanCurrentlyActive(null, now), false);
  assert.equal(isBanCurrentlyActive({ active: false, permanent: true, expiresAtMs: 0 }, now), false);
  assert.equal(isBanCurrentlyActive({ active: true, permanent: true, expiresAtMs: 0 }, now), true);
  assert.equal(isBanCurrentlyActive({ active: true, permanent: false, expiresAtMs: now - 10 }, now), false);
  assert.equal(isBanCurrentlyActive({ active: true, permanent: false, expiresAtMs: now + 90_000 }, now), true);

  assert.equal(formatBanRemaining({ permanent: true, expiresAtMs: 0 }, now), 'Permanent Suspension');
  assert.equal(formatBanRemaining({ permanent: false, expiresAtMs: now - 1000 }, now), 'Suspension Expired');
  assert.match(formatBanRemaining({ permanent: false, expiresAtMs: now + 3 * 86400_000 + 3600_000 }, now), /^3d 1h/);
});
