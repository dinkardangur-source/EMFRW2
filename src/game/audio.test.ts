import assert from 'node:assert/strict';
import test from 'node:test';
import { clampAudioLevel, computeSpatialMix } from './audio';

test('computeSpatialMix returns full centered gain at listener origin', () => {
  const mix = computeSpatialMix(1024, 1024, 1024, 1024, 1, 0, 42);
  assert.equal(mix.gain, 1);
  assert.equal(mix.pan, 0);
});

test('computeSpatialMix attenuates to zero beyond maxDist', () => {
  const mix = computeSpatialMix(1080, 1024, 1024, 1024, 1, 0, 42);
  assert.equal(mix.gain, 0);
  assert.equal(mix.pan, 0);
});

test('computeSpatialMix pans left and right relative to camera-right basis', () => {
  const rightMix = computeSpatialMix(1036, 1024, 1024, 1024, 1, 0, 42);
  const leftMix = computeSpatialMix(1012, 1024, 1024, 1024, 1, 0, 42);
  assert.ok(rightMix.pan > 0.3, `expected positive right pan, got ${rightMix.pan}`);
  assert.ok(leftMix.pan < -0.3, `expected negative left pan, got ${leftMix.pan}`);
  assert.ok(Math.abs(rightMix.pan + leftMix.pan) < 0.001);
  assert.ok(rightMix.gain > 0 && rightMix.gain < 1);
});

test('computeSpatialMix rotates panning cleanly when camera yaw rotates 90 deg', () => {
  // Camera right vector pointing along +Z
  const mix = computeSpatialMix(1024, 1038, 1024, 1024, 0, 1, 42);
  assert.ok(mix.pan > 0.4, `expected positive pan along rotated right vector, got ${mix.pan}`);
});

test('clampAudioLevel bounds invalid and out-of-range inputs', () => {
  assert.equal(clampAudioLevel(-0.5), 0);
  assert.equal(clampAudioLevel(1.8), 1);
  assert.equal(clampAudioLevel(0.45), 0.45);
  assert.equal(clampAudioLevel(Number.NaN), 0);
});
