import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bundleHasAnyReward,
  canAccessAdminTab,
  canManageAdmins,
  formatBanRemaining,
  isBanCurrentlyActive,
  isValidAdminUid,
  makeSafeDocId,
  sanitizeAdminLabel,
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

test('admin role permissions isolate moderators from alliances, events, and role management', () => {
  assert.equal(canManageAdmins('superadmin'), true);
  assert.equal(canManageAdmins('moderator'), false);
  assert.equal(canManageAdmins(null), false);

  assert.equal(canAccessAdminTab('moderator', 'players'), true);
  assert.equal(canAccessAdminTab('moderator', 'mail'), true);
  assert.equal(canAccessAdminTab('moderator', 'alliances'), false);
  assert.equal(canAccessAdminTab('moderator', 'events'), false);
  assert.equal(canAccessAdminTab('moderator', 'admins'), false);

  assert.equal(canAccessAdminTab('superadmin', 'alliances'), true);
  assert.equal(canAccessAdminTab('superadmin', 'events'), true);
  assert.equal(canAccessAdminTab('superadmin', 'admins'), true);
  assert.equal(canAccessAdminTab(null, 'players'), false);
});

test('admin UID and label validators reject unsafe or empty input', () => {
  assert.equal(isValidAdminUid('abcDEF_123-xyz'), true);
  assert.equal(isValidAdminUid(''), false);
  assert.equal(isValidAdminUid('bad uid/slash'), false);
  assert.equal(isValidAdminUid('a'.repeat(129)), false);
  assert.equal(sanitizeAdminLabel('  Lead Mod  '), 'Lead Mod');
  assert.equal(sanitizeAdminLabel('x'.repeat(100)).length, 64);
});
