import assert from 'node:assert/strict';
import { compareVersions, formatBytesMb, normalizeRepoSlug } from './appUpdates';

assert.equal(compareVersions('v1.0.12', '1.0.2'), 1, '1.0.12 should be newer than 1.0.2');
assert.equal(compareVersions('1.0.0', 'v1.0.0'), 0, 'Equal versions with/without v prefix');
assert.equal(compareVersions('1.0.1', '1.0.5'), -1, 'Older version should return -1');
assert.equal(compareVersions('2.0', '1.9.99'), 1, 'Major bump should beat minor');

assert.equal(normalizeRepoSlug('dinkar/EMFRW2'), 'dinkar/EMFRW2');
assert.equal(normalizeRepoSlug('https://github.com/dinkar/EMFRW2.git'), 'dinkar/EMFRW2');
assert.equal(normalizeRepoSlug('https://github.com/dinkar/EMFRW2/'), 'dinkar/EMFRW2');
assert.equal(normalizeRepoSlug('not a repo'), null);
assert.equal(normalizeRepoSlug(''), null);

assert.equal(formatBytesMb(12 * 1024 * 1024), '12.0 MB');
assert.equal(formatBytesMb(0), '');

console.log('appUpdates tests passed!');
