import assert from 'node:assert/strict';
import {
  APK_SIGNING_SETUP_STEPS,
  compareVersions,
  formatBytesMb,
  getDirectReleaseApkUrl,
  getDirectVersionManifestUrl,
  isDebugApkAsset,
  isSafeGithubUrl,
  normalizeRepoSlug,
  parseVersionManifestJson,
  pickPreferredApkAsset,
  pickPreferredWebBundleAsset,
} from './appUpdates';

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

const preferred = pickPreferredApkAsset([
  { name: 'EMFRW2-debug.apk', size: 100, browser_download_url: 'https://github.com/dinkardangur-source/EMFRW2/releases/download/v1.0.2/EMFRW2-debug.apk' },
  { name: 'EMFRW2-release.apk', size: 120, browser_download_url: 'https://github.com/dinkardangur-source/EMFRW2/releases/download/v1.0.2/EMFRW2-release.apk' },
]);
assert.equal(preferred?.name, 'EMFRW2-release.apk');

const bundle = pickPreferredWebBundleAsset([
  { name: 'other.zip', size: 50, browser_download_url: 'https://github.com/dinkardangur-source/EMFRW2/releases/download/v1.0.2/other.zip' },
  { name: 'EMFRW2-web.zip', size: 2500000, browser_download_url: 'https://github.com/dinkardangur-source/EMFRW2/releases/download/v1.0.2/EMFRW2-web.zip' },
]);
assert.equal(bundle?.name, 'EMFRW2-web.zip');

assert.equal(isSafeGithubUrl('https://github.com/dinkardangur-source/EMFRW2/releases/download/v1/EMFRW2-release.apk', 'dinkardangur-source/EMFRW2'), true);
assert.equal(isSafeGithubUrl('https://release-assets.githubusercontent.com/github-production-release-asset/12345'), true);
assert.equal(isSafeGithubUrl('https://objects.githubusercontent.com/github-production-release-asset/12345'), true);
assert.equal(isSafeGithubUrl('https://evil.example.com/app.apk'), false);

assert.equal(isDebugApkAsset('EMFRW2-debug.apk'), true);
assert.equal(isDebugApkAsset('https://github.com/dinkardangur-source/EMFRW2/releases/download/v1/EMFRW2-debug.apk'), true);
assert.equal(isDebugApkAsset('EMFRW2-release.apk'), false);
assert.ok(APK_SIGNING_SETUP_STEPS.length >= 4);

assert.equal(
  getDirectReleaseApkUrl('dinkardangur-source/EMFRW2'),
  'https://github.com/dinkardangur-source/EMFRW2/releases/latest/download/EMFRW2-release.apk',
);
assert.equal(
  getDirectVersionManifestUrl('dinkardangur-source/EMFRW2'),
  'https://github.com/dinkardangur-source/EMFRW2/releases/latest/download/version.json',
);

const parsed = parseVersionManifestJson(
  {
    version: '1.0.13',
    tag: 'v1.0.13',
    signed: true,
    apkFile: 'EMFRW2-release.apk',
    apkSizeBytes: 13185052,
    apkUrl: 'https://github.com/dinkardangur-source/EMFRW2/releases/download/v1.0.13/EMFRW2-release.apk',
    webBundleFile: 'EMFRW2-web.zip',
    webBundleSizeBytes: 9200041,
    webBundleUrl: 'https://github.com/dinkardangur-source/EMFRW2/releases/download/v1.0.13/EMFRW2-web.zip',
  },
  'dinkardangur-source/EMFRW2',
  '1.0.11',
);
assert.equal(parsed?.ok, true);
if (parsed?.ok) {
  assert.equal(parsed.release.isNewer, true);
  assert.equal(parsed.release.apkSizeBytes, 13185052);
  assert.equal(parsed.release.webBundleSizeBytes, 9200041);
  assert.equal(parsed.release.isDebugApk, false);
}

console.log('appUpdates tests passed!');
