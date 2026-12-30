import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCitadelGatePoints,
  createNavState,
  findGridPath,
  isPastGateThreshold,
  tickStuckWatchdog,
} from './pathfinding';
import { TROOP_TYPES } from './types';

test('limbu archers engage at close range (2-3 tiles) like melee squads', () => {
  assert.ok(TROOP_TYPES.limbu.range >= 2.0 && TROOP_TYPES.limbu.range <= 3.0);
});

test('bounded A* pathfinder routes cleanly around a solid wall without cutting corners', () => {
  const isBlocked = (x: number, z: number) => {
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    // Horizontal wall across z=5 from x=2..8
    return tz === 5 && tx >= 2 && tx <= 8;
  };
  const path = findGridPath(5.5, 2.5, 5.5, 8.5, isBlocked);
  assert.ok(path.length >= 2, 'Should produce detour waypoints around the wall');
  const end = path[path.length - 1];
  assert.ok(Math.hypot(end.x - 5.5, end.z - 8.5) < 0.01, 'Path must end at the requested goal');
  for (const pt of path) {
    assert.equal(isBlocked(pt.x, pt.z), false, 'Waypoints must never land inside a solid wall');
  }
});

test('stuck watchdog triggers repath and flips detour side when stalled', () => {
  const nav = createNavState(10, 10);
  const startSign = nav.detourSign;
  assert.equal(tickStuckWatchdog(nav, 10.05, 10.02, 0.5), false);
  assert.equal(tickStuckWatchdog(nav, 10.05, 10.02, 0.5), true);
  assert.equal(nav.detourSign, -startSign);
  // Cooldown prevents thrashing immediately on the next frame
  assert.equal(tickStuckWatchdog(nav, 10.05, 10.02, 0.2), false);
});

test('two-stage Citadel gate geometry distinguishes apron outside from interior behind threshold', () => {
  const gate = computeCitadelGatePoints(100, 100, 3, (135 * Math.PI) / 180);
  assert.equal(isPastGateThreshold(gate.apronX, gate.apronZ, gate), false);
  assert.equal(isPastGateThreshold(gate.interiorX, gate.interiorZ, gate), true);
  // Distant point far outside must not trigger gate entry
  assert.equal(isPastGateThreshold(104, 96, gate), false);
});
