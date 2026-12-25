import assert from 'node:assert/strict';
import {
  ACHIEVEMENT_DEFS,
  BARRACKS_TIERS,
  SUMMON_TIERS,
  TECH_NODES,
  computeEquipmentBonuses,
  computeResearchBonuses,
  createInitialDashboardState,
  getBarracksTierUnlockLevel,
  getBarracksTrainingBatch,
  getStorageCaps,
  getTechNodeCost,
  getTechNodeDurationSec,
  getVipInfo,
  isTechUnlocked,
  rollSummonRewards,
  validatePromoCode,
} from './dashboardSystems';

// 1. Tech prerequisites & bonuses
const rootNode = TECH_NODES.find((n) => n.id === 'research_speed_1')!;
const atkNode = TECH_NODES.find((n) => n.id === 'troop_atk_1')!;
assert.equal(isTechUnlocked(rootNode, {}), true, 'Root tech should be unlocked');
assert.equal(isTechUnlocked(atkNode, {}), false, 'Dependent tech should be locked without prereq');
assert.equal(isTechUnlocked(atkNode, { research_speed_1: 1 }), true, 'Dependent tech unlocks at prereq Lv.1');

const bonuses = computeResearchBonuses({ research_speed_1: 5, troop_atk_1: 3, econ_granary: 2 });
assert.equal(bonuses.researchSpeedPct, 25);
assert.equal(bonuses.troopAtkPct, 12);
assert.equal(bonuses.storageCapPct, 16);

const cost1 = getTechNodeCost(rootNode, 1);
const cost2 = getTechNodeCost(rootNode, 2);
assert.ok(cost2.gold > cost1.gold && cost2.crystal >= cost1.crystal, 'Tech costs should scale upward');

const durSlow = getTechNodeDurationSec(atkNode, 1, 0);
const durFast = getTechNodeDurationSec(atkNode, 1, 50);
assert.ok(durFast < durSlow, 'Research speed bonus should shorten duration');

// 2. Storage caps scale upward with level and bonus
const cap1 = getStorageCaps(1, 0);
const cap5 = getStorageCaps(5, 20);
assert.ok(cap5.food > cap1.food * 2 && cap5.crystal > cap1.crystal * 2, 'Storage caps should scale cleanly');

// 3. Promo code validation & duplicate protection
const good = validatePromoCode('nepal2026', []);
assert.equal(good.ok, true);
const dup = validatePromoCode('NEPAL2026', ['NEPAL2026']);
assert.equal(dup.ok, false);
const bad = validatePromoCode('NO_SUCH_CODE', []);
assert.equal(bad.ok, false);

// 4. Summon loot determinism & counts
const adv = SUMMON_TIERS.find((t) => t.id === 'advanced')!;
const roll1 = rollSummonRewards(adv, 2, 15, 12345);
const roll2 = rollSummonRewards(adv, 2, 15, 12345);
assert.deepEqual(roll1.items, roll2.items, 'Summon rolls should be deterministic per seed');
const totalItems = Object.values(roll1.items).reduce((a, b) => a + b, 0);
assert.equal(totalItems, adv.rewardCount * 2, 'Summon should return exact tier * times rewards');

// 5. Barracks Lv.1-5 tier stats & unlocks
assert.equal(BARRACKS_TIERS.magar.length, 5);
assert.equal(BARRACKS_TIERS.limbu.length, 5);
assert.equal(BARRACKS_TIERS.thakuri.length, 5);
assert.equal(getBarracksTierUnlockLevel(4), 4);
const batchFast = getBarracksTrainingBatch('thakuri', 3, 20, 40);
const batchBase = getBarracksTrainingBatch('thakuri', 3, 20, 0);
assert.ok(batchFast.durationSec <= batchBase.durationSec, 'Speed bonus should reduce training duration');
assert.ok((batchBase.cost.food || 0) > 0 && (batchBase.cost.gold || 0) > 0);

// 6. VIP & Equipment bonuses & starter state integrity
const state = createInitialDashboardState(1000);
const vip = getVipInfo(state.vipPoints);
assert.ok(vip.current.level >= 2, 'Starter state should begin at VIP 2+');
const eq = computeEquipmentBonuses(state.equipped);
assert.ok(eq.power > 0 && eq.hp > 0, 'Starter equipped amulet should grant stats');
assert.equal(ACHIEVEMENT_DEFS.length, 5, 'Should have 5 profile achievements matching mockup');

console.log('dashboardSystems tests passed!');
