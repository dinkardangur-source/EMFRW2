import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleSurface, type SurfaceKind } from './surfaceTextures';

const kinds: SurfaceKind[] = ['bark', 'foliage', 'stone', 'timber', 'metal', 'soil', 'scales', 'fur', 'leather'];
test('material relief is deterministic, bounded and seamless at UV wrap', () => {
  for (const kind of kinds) for (let i = 0; i < 17; i++) {
    const u = i / 17, v = (i * 7 % 17) / 17;
    const actual = sampleSurface(kind, u, v);
    assert.ok(actual >= 0 && actual <= 1);
    assert.equal(actual, sampleSurface(kind, u, v));
    assert.ok(Math.abs(sampleSurface(kind, 0, v) - sampleSurface(kind, 1, v)) < 1e-10);
    assert.ok(Math.abs(sampleSurface(kind, u, 0) - sampleSurface(kind, u, 1)) < 1e-10);
  }
});
test('bark, stone and metal have distinguishable relief fields', () => {
  const values = kinds.map(kind => sampleSurface(kind, 0.38, 0.61));
  assert.equal(new Set(values).size, kinds.length);
});
