import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REWARD_CHESTS,
  buildKingdomRankings,
  claimChestOnce,
  claimDailyTribute,
  claimMailGift,
  createInitialMail,
  createInitialRewardsState,
  deleteMailItem,
  getUnreadMailCount,
  isProtectedBuildingType,
  isProtectedWorldLandmark,
  markAllMailRead,
  markMailRead,
} from './kingdomSystems';

test('protects Citadel, Blue Shrine, Red Shrine, Purple Shrine, and Congress from demolition', () => {
  assert.equal(isProtectedBuildingType('citadel'), true);
  assert.equal(isProtectedBuildingType('blue_shrine'), true);
  assert.equal(isProtectedBuildingType('shrine_c'), true);
  assert.equal(isProtectedBuildingType('shrine_b'), true);
  assert.equal(isProtectedBuildingType('shrine_a'), true);
  assert.equal(isProtectedBuildingType('congress'), true);

  assert.equal(isProtectedWorldLandmark('C'), true);
  assert.equal(isProtectedWorldLandmark('B'), true);
  assert.equal(isProtectedWorldLandmark('A'), true);
  assert.equal(isProtectedWorldLandmark('congress'), true);

  // Regular structures remain demolishable
  assert.equal(isProtectedBuildingType('house'), false);
  assert.equal(isProtectedBuildingType('lumber'), false);
  assert.equal(isProtectedBuildingType('road'), false);
  assert.equal(isProtectedBuildingType('wall'), false);
  assert.equal(isProtectedBuildingType('star_tower'), false);
});

test('buildKingdomRankings sorts live player stats deterministically', () => {
  const rankedByPower = buildKingdomRankings(
    { power: 15000, kills: 10, shrines: 1, castleLevel: 3 },
    'power',
  );
  const playerRow = rankedByPower.find((r) => r.isPlayer);
  assert.ok(playerRow);
  assert.equal(playerRow.rank, 4); // Below 28400, 21950, 16820

  const rankedByKills = buildKingdomRankings(
    { power: 1000, kills: 999, shrines: 0, castleLevel: 1 },
    'kills',
  );
  assert.equal(rankedByKills[0].isPlayer, true);
  assert.equal(rankedByKills[0].rank, 1);
});

test('claimChestOnce prevents duplicate reward claims and enforces thresholds', () => {
  const def = REWARD_CHESTS.find((c) => c.id === 'milestone_slayer_5')!;
  const st0 = createInitialRewardsState();
  const lowMetrics = { kills: 2, power: 1000, shrines: 0, castleLevel: 1, troops: 100, buildings: 3 };
  const blocked = claimChestOnce(def, lowMetrics, st0);
  assert.equal(blocked.granted, null);

  const highMetrics = { ...lowMetrics, kills: 6 };
  const first = claimChestOnce(def, highMetrics, st0);
  assert.ok(first.granted);
  assert.equal(first.granted.gold, 150);

  const duplicate = claimChestOnce(def, highMetrics, first.state);
  assert.equal(duplicate.granted, null);
  assert.equal(duplicate.state.claimedIds.length, 1);
});

test('claimDailyTribute honors cooldown timer', () => {
  const st0 = createInitialRewardsState();
  const t0 = 1_000_000;
  const first = claimDailyTribute(st0, t0);
  assert.ok(first.granted);
  const tooSoon = claimDailyTribute(first.state, t0 + 1000);
  assert.equal(tooSoon.granted, null);
  const readyAgain = claimDailyTribute(first.state, first.state.nextDailyTributeAt);
  assert.ok(readyAgain.granted);
  assert.equal(readyAgain.state.dailyClaimsCount, 2);
});

test('mail inbox handles unread badge, mark-read, single gift claim, and deletion', () => {
  const list0 = createInitialMail(5000);
  assert.equal(getUnreadMailCount(list0), 2);

  const claimed = claimMailGift(list0, 'mail_welcome_gift');
  assert.ok(claimed.granted);
  assert.equal(claimed.granted.gold, 120);
  const claimedAgain = claimMailGift(claimed.list, 'mail_welcome_gift');
  assert.equal(claimedAgain.granted, null);

  const readOne = markMailRead(claimed.list, 'mail_congress_decree');
  assert.equal(getUnreadMailCount(readOne), 0);

  const afterAllRead = markAllMailRead(list0);
  assert.equal(afterAllRead.find((m) => m.id === 'mail_congress_decree')?.read, true);

  const deleted = deleteMailItem(afterAllRead, 'mail_alliance_rally');
  assert.equal(deleted.length, list0.length - 1);
});
