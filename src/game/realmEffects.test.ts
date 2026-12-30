import test from 'node:test';
import assert from 'node:assert/strict';
import { RealmEffects } from './realmEffects';

test('burst pool is bounded; low graphics reduces sparks and disables pulses', () => {
  const effects = new RealmEffects(() => 0.5);
  for (let i = 0; i < 100; i++) effects.burst(1, 1, 1, 0xffd166, 18);
  assert.equal(effects.activeCount, 256);
  assert.equal(effects.activePulseCount, 24);
  effects.setQuality('low');
  assert.equal(effects.activeCount, 48);
  assert.equal(effects.activePulseCount, 0);
  effects.update(1);
  assert.equal(effects.activeCount, 0);
  effects.burst(1, 1, 1, 0xffffff, 10);
  assert.equal(effects.activeCount, 5);
  effects.update(0.05);
  assert.equal(effects.activeCount, 5);
  effects.dispose();
  assert.equal(effects.activeCount, 0);
});

test('world and courtyard instances can progress independently', () => {
  const world = new RealmEffects(() => 0.5), courtyard = new RealmEffects(() => 0.5);
  world.burst(1024, 1, 1024, 0x44ccee, 10);
  courtyard.burst(0, 2, 0, 0xffd166, 18);
  assert.equal(world.activeCount, 10);
  assert.equal(courtyard.activeCount, 18);
  world.update(0.9);
  assert.equal(world.activeCount, 0);
  assert.equal(courtyard.activeCount, 18);
  world.dispose(); courtyard.dispose();
});

test('monster smokeDeath and dustWisp pools are bounded, quality-aware, and expire cleanly', () => {
  const effects = new RealmEffects(() => 0.5);
  effects.smokeDeath(10, 0.5, 10, 1.25);
  assert.ok(effects.activePuffCount >= 18);
  assert.equal(effects.activePulseCount, 1);

  for (let i = 0; i < 20; i++) effects.smokeDeath(i, 0.5, i, 1.5);
  assert.equal(effects.activePuffCount, 192);

  effects.setQuality('low');
  assert.equal(effects.activePuffCount, 48);
  assert.equal(effects.activePulseCount, 0);

  effects.update(2.2);
  assert.equal(effects.activePuffCount, 0);

  effects.dustWisp(2, 0.3, 2, 1.0, true);
  assert.equal(effects.activePuffCount, 1);
  effects.dispose();
  assert.equal(effects.activePuffCount, 0);
});
