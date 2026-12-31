// Permanent GitHub Release auto-update checker bound to https://github.com/dinkardangur-source/EMFRW2
// Developed by Dinkar
import { Capacitor, registerPlugin } from '@capacitor/core';

const viteEnv: Record<string, string | undefined> =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) ?? {};

export const DEVELOPER_NAME = 'Dinkar';
export const DEFAULT_GITHUB_REPO = 'dinkardangur-source/EMFRW2';
export const DEFAULT_GITHUB_URL = `https://github.com/${DEFAULT_GITHUB_REPO}`;
export const APP_VERSION: string = viteEnv.VITE_APP_VERSION || '1.0.0';
export const APP_BUILD: number = Number(viteEnv.VITE_APP_BUILD || 0);
export const BUILD_GITHUB_REPO: string = viteEnv.VITE_GITHUB_REPO || DEFAULT_GITHUB_REPO;

export const UPDATE_CONFIG_KEY = 'emfrw2_update_config_v1';
export const AUTO_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export interface UpdateConfig {
  repo: string; // defaults permanently to "dinkardangur-source/EMFRW2"
  autoCheck: boolean;
  lastCheckedAt: number | null;
  dismissedTag?: string | null;
}

export interface ReleaseInfo {
  tagName: string;
  version: string;
  name: string;
  notes: string;
  publishedAt: string;
  apkUrl: string | null;
  apkSizeBytes: number;
  webBundleUrl?: string | null;
  webBundleSizeBytes?: number;
  htmlUrl: string;
  isNewer: boolean;
  isDebugApk?: boolean;
}

export const APK_SIGNING_SETUP_STEPS: string[] = [
  'Run keytool once to create emfrw2-release.jks (alias: emfrw2) and base64-encode it.',
  'In GitHub Repo → Settings → Secrets → Actions, add: ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.',
  'Run the Android APK workflow again so it builds a permanently signed EMFRW2-release.apk (debug APKs are now blocked).',
  'Uninstall any old EMFRW2-debug.apk once, install EMFRW2-release.apk, and future updates install in place with zero conflict.',
];

export function isDebugApkAsset(nameOrUrl: string | null | undefined): boolean {
  if (!nameOrUrl) return false;
  return nameOrUrl.toLowerCase().includes('debug');
}

export type UpdateCheckResult =
  | { ok: true; release: ReleaseInfo }
  | { ok: false; error: string };

/** Normalizes "owner/repo" or "https://github.com/owner/repo" into "owner/repo". */
export function normalizeRepoSlug(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!/^[a-zA-Z0-9_.\-]+$/.test(parts[0]) || !/^[a-zA-Z0-9_.\-]+$/.test(parts[1])) return null;
  return `${parts[0]}/${parts[1]}`;
}

/** Strict HTTPS allowlist guard ensuring APK download links always point to GitHub. */
export function isSafeGithubUrl(url: string | null | undefined, slug?: string): url is string {
  if (!url || typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    if (
      u.hostname !== 'github.com' &&
      u.hostname !== 'objects.githubusercontent.com' &&
      u.hostname !== 'release-assets.githubusercontent.com'
    ) return false;
    if (slug && u.hostname === 'github.com') {
      return u.pathname.toLowerCase().startsWith(`/${slug.toLowerCase()}/`);
    }
    return true;
  } catch {
    return false;
  }
}

/** Compares two semver-like strings ("v1.0.12" vs "1.0.2"). Returns 1 if a > b, -1 if a < b, 0 if equal. */
export function compareVersions(a: string, b: string): number {
  const parse = (s: string) =>
    s
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = parseInt(part.replace(/[^0-9].*$/, ''), 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function readUpdateConfig(): UpdateConfig {
  try {
    const raw = window.localStorage.getItem(UPDATE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UpdateConfig>;
      const validSlug = typeof parsed.repo === 'string' ? normalizeRepoSlug(parsed.repo) : null;
      return {
        repo: validSlug || BUILD_GITHUB_REPO || DEFAULT_GITHUB_REPO,
        autoCheck: typeof parsed.autoCheck === 'boolean' ? parsed.autoCheck : true,
        lastCheckedAt: typeof parsed.lastCheckedAt === 'number' ? parsed.lastCheckedAt : null,
        dismissedTag: typeof parsed.dismissedTag === 'string' ? parsed.dismissedTag : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    repo: BUILD_GITHUB_REPO || DEFAULT_GITHUB_REPO,
    autoCheck: true,
    lastCheckedAt: null,
    dismissedTag: null,
  };
}

export function writeUpdateConfig(cfg: UpdateConfig): void {
  try {
    window.localStorage.setItem(UPDATE_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function shouldAutoCheck(
  cfg: UpdateConfig,
  nowMs: number = Date.now(),
  minIntervalMs: number = AUTO_CHECK_INTERVAL_MS,
): boolean {
  if (!cfg.autoCheck) return false;
  if (!cfg.lastCheckedAt) return true;
  return nowMs - cfg.lastCheckedAt >= minIntervalMs;
}

export function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ApkUpdaterPlugin {
  getOtaState?(): Promise<{ serverBasePath: string; otaVersion: string; apkVersion: string; hasOta?: boolean }>;
  fetchLatestVersionJson?(opts: { url: string }): Promise<{ json?: string }>;
  downloadAndApplyOta?(opts: { url: string; version: string }): Promise<{ applied?: boolean; version?: string; path?: string }>;
  canInstallPackages(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstall(opts: { url: string }): Promise<{ started?: boolean; needsPermission?: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    cb: (data: { percent: number; receivedBytes?: number; totalBytes?: number; stage?: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater');

export interface NativeUpdateOutcome {
  mode: 'ota_applied' | 'native_started' | 'needs_permission' | 'browser_download';
  error?: string;
}

export async function getEffectiveAppVersion(fallbackVersion: string = APP_VERSION): Promise<string> {
  if (!Capacitor.isNativePlatform()) return fallbackVersion;
  try {
    const state = await ApkUpdater.getOtaState?.();
    if (state?.otaVersion && compareVersions(state.otaVersion, fallbackVersion) > 0) {
      return state.otaVersion;
    }
    if (state?.apkVersion && compareVersions(state.apkVersion, fallbackVersion) > 0) {
      return state.apkVersion;
    }
  } catch {
    // Older pre-OTA APKs don't implement getOtaState
  }
  return fallbackVersion;
}

/**
 * Downloads and activates a live web bundle (EMFRW2-web.zip) directly inside the game
 * via Capacitor's native setServerBasePath — ZERO APK reinstall & ZERO package conflicts.
 */
export async function applyInGameOtaUpdate(
  url: string,
  version: string,
  onProgress?: (percent: number) => void,
): Promise<{ mode: 'ota_applied' | 'unsupported' | 'failed'; error?: string }> {
  if (!Capacitor.isNativePlatform()) return { mode: 'unsupported' };
  if (!isSafeGithubUrl(url)) return { mode: 'failed', error: 'Blocked unsafe OTA bundle URL.' };
  let listenerHandle: { remove: () => Promise<void> } | null = null;
  try {
    const state = await ApkUpdater.getOtaState?.();
    if (!state?.hasOta) return { mode: 'unsupported' };
    if (onProgress) {
      listenerHandle = await ApkUpdater.addListener('downloadProgress', (ev) => {
        if (typeof ev.percent === 'number') onProgress(ev.percent);
      });
    }
    const res = await ApkUpdater.downloadAndApplyOta?.({ url, version });
    if (res?.applied) return { mode: 'ota_applied' };
    return { mode: 'failed', error: 'OTA bundle did not activate.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('not implemented') || msg.toLowerCase().includes('does not have')) {
      return { mode: 'unsupported', error: msg };
    }
    return { mode: 'failed', error: msg };
  } finally {
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
    }
  }
}

export function triggerApkDownload(url: string, fileName = 'EMFRW2-release.apk'): void {
  if (!isSafeGithubUrl(url)) return;
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    window.location.assign(url);
  }
}

/**
 * On native Android APKs built with the permanent signing key, downloads the APK inside
 * the app with progress callbacks and launches Android's in-place installer without uninstalling.
 */
export async function downloadAndInstallApk(
  url: string,
  fileName = 'EMFRW2-release.apk',
  onProgress?: (percent: number) => void,
): Promise<NativeUpdateOutcome> {
  if (!isSafeGithubUrl(url)) {
    return { mode: 'browser_download', error: 'Blocked unsafe update URL.' };
  }
  if (!Capacitor.isNativePlatform()) {
    triggerApkDownload(url, fileName);
    return { mode: 'browser_download' };
  }
  let listenerHandle: { remove: () => Promise<void> } | null = null;
  try {
    const perm = await ApkUpdater.canInstallPackages();
    if (!perm.allowed) {
      await ApkUpdater.openInstallPermissionSettings();
      return { mode: 'needs_permission' };
    }
    if (onProgress) {
      listenerHandle = await ApkUpdater.addListener('downloadProgress', (ev) => {
        if (typeof ev.percent === 'number') onProgress(ev.percent);
      });
    }
    const res = await ApkUpdater.downloadAndInstall({ url });
    if (res.needsPermission) {
      await ApkUpdater.openInstallPermissionSettings();
      return { mode: 'needs_permission' };
    }
    return { mode: 'native_started' };
  } catch (err) {
    // Fallback cleanly to browser download if running an older pre-plugin APK build.
    triggerApkDownload(url, fileName);
    return {
      mode: 'browser_download',
      error: err instanceof Error ? err.message : undefined,
    };
  } finally {
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
    }
  }
}

export function pickPreferredApkAsset(
  assets: Array<{ name?: string; size?: number; browser_download_url?: string }>,
): { name?: string; size?: number; browser_download_url?: string } | null {
  const apks = assets.filter((a) => (a.name || '').toLowerCase().endsWith('.apk'));
  if (!apks.length) return null;
  return apks.find((a) => (a.name || '').toLowerCase().includes('release')) || apks[0];
}

export function pickPreferredWebBundleAsset(
  assets: Array<{ name?: string; size?: number; browser_download_url?: string }>,
): { name?: string; size?: number; browser_download_url?: string } | null {
  const zips = assets.filter((a) => (a.name || '').toLowerCase().endsWith('.zip'));
  if (!zips.length) return null;
  return zips.find((a) => (a.name || '').toLowerCase().includes('emfrw2-web')) || zips[0];
}

export function getDirectReleaseApkUrl(repoInput: string = DEFAULT_GITHUB_REPO): string {
  const slug = normalizeRepoSlug(repoInput || DEFAULT_GITHUB_REPO) || DEFAULT_GITHUB_REPO;
  return `https://github.com/${slug}/releases/latest/download/EMFRW2-release.apk`;
}

export function getDirectReleasesPageUrl(repoInput: string = DEFAULT_GITHUB_REPO): string {
  const slug = normalizeRepoSlug(repoInput || DEFAULT_GITHUB_REPO) || DEFAULT_GITHUB_REPO;
  return `https://github.com/${slug}/releases/latest`;
}

export function getDirectVersionManifestUrl(repoInput: string = DEFAULT_GITHUB_REPO): string {
  const slug = normalizeRepoSlug(repoInput || DEFAULT_GITHUB_REPO) || DEFAULT_GITHUB_REPO;
  return `https://github.com/${slug}/releases/latest/download/version.json`;
}

export function parseVersionManifestJson(
  data: {
    version?: string;
    tag?: string;
    notes?: string;
    builtAt?: string;
    apkFile?: string;
    apkSizeBytes?: number;
    apkUrl?: string;
    webBundleFile?: string;
    webBundleSizeBytes?: number;
    webBundleUrl?: string;
    releaseUrl?: string;
    signed?: boolean;
  } | null | undefined,
  slug: string,
  currentVersion: string,
): UpdateCheckResult | null {
  if (!data || typeof data !== 'object') return null;
  const version = (data.version || data.tag || '').trim().replace(/^v/i, '');
  if (!version) return null;
  const tagName = (data.tag || `v${version}`).trim();
  const apkFile = (data.apkFile || 'EMFRW2-release.apk').trim();
  const safeApk = isSafeGithubUrl(data.apkUrl, slug)
    ? data.apkUrl
    : `https://github.com/${slug}/releases/download/${encodeURIComponent(tagName)}/${encodeURIComponent(apkFile)}`;
  const safeBundle = isSafeGithubUrl(data.webBundleUrl, slug)
    ? data.webBundleUrl
    : data.webBundleFile
      ? `https://github.com/${slug}/releases/download/${encodeURIComponent(tagName)}/${encodeURIComponent(data.webBundleFile)}`
      : null;
  const safeHtml = isSafeGithubUrl(data.releaseUrl, slug)
    ? data.releaseUrl
    : `https://github.com/${slug}/releases/tag/${encodeURIComponent(tagName)}`;
  return {
    ok: true,
    release: {
      tagName,
      version,
      name: `EMFRW2 ${tagName}`,
      notes: (data.notes || '').trim(),
      publishedAt: data.builtAt || '',
      apkUrl: safeApk,
      apkSizeBytes: Number(data.apkSizeBytes) > 0 ? Number(data.apkSizeBytes) : 0,
      webBundleUrl: safeBundle,
      webBundleSizeBytes: Number(data.webBundleSizeBytes) > 0 ? Number(data.webBundleSizeBytes) : 0,
      htmlUrl: safeHtml,
      isNewer: compareVersions(version, currentVersion) > 0,
      isDebugApk: data.signed === false || isDebugApkAsset(apkFile) || isDebugApkAsset(safeApk),
    },
  };
}

async function checkNativeVersionManifest(
  slug: string,
  currentVersion: string,
): Promise<UpdateCheckResult | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await ApkUpdater.fetchLatestVersionJson?.({
      url: getDirectVersionManifestUrl(slug),
    });
    if (!res?.json) return null;
    const parsed = JSON.parse(res.json);
    return parseVersionManifestJson(parsed, slug, currentVersion);
  } catch {
    return null;
  }
}

async function checkRawVersionManifest(
  slug: string,
  currentVersion: string,
): Promise<UpdateCheckResult | null> {
  const candidates = [
    getDirectVersionManifestUrl(slug),
    `https://raw.githubusercontent.com/${slug}/main/version.json`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      const parsed = parseVersionManifestJson(data, slug, currentVersion);
      if (parsed) return parsed;
    } catch {
      // CORS or 404 — try next candidate
    }
  }
  return null;
}

export async function checkLatestGithubRelease(
  repoInput: string = DEFAULT_GITHUB_REPO,
  currentVersion: string = APP_VERSION,
): Promise<UpdateCheckResult> {
  const slug = normalizeRepoSlug(repoInput || DEFAULT_GITHUB_REPO) || DEFAULT_GITHUB_REPO;

  // 1) On native Android, read the release's version.json directly (zero API rate limits, zero CORS).
  const nativeManifest = await checkNativeVersionManifest(slug, currentVersion);
  if (nativeManifest) return nativeManifest;

  // 2) Standard GitHub Releases API check (includes asset sizes).
  try {
    const res = await fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (res.status === 403 || res.status === 429) {
      const fallback = await checkRawVersionManifest(slug, currentVersion);
      if (fallback) return fallback;
      return {
        ok: false,
        error: 'GitHub API limit reached. Use the direct download button below to get the latest release.',
      };
    }
    if (res.status === 404) {
      const fallback = await checkRawVersionManifest(slug, currentVersion);
      if (fallback) return fallback;
      return { ok: false, error: `No release published yet for ${slug}. Push to GitHub to trigger the APK build.` };
    }
    if (!res.ok) {
      const fallback = await checkRawVersionManifest(slug, currentVersion);
      if (fallback) return fallback;
      return { ok: false, error: `Could not reach GitHub (${res.status}). Use direct download below.` };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      assets?: Array<{
        name?: string;
        size?: number;
        browser_download_url?: string;
      }>;
    };

    const tagName = (data.tag_name || '').trim();
    const version = tagName.replace(/^v/i, '') || currentVersion;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset = pickPreferredApkAsset(assets);
    const bundleAsset = pickPreferredWebBundleAsset(assets);
    const safeApk = isSafeGithubUrl(apkAsset?.browser_download_url, slug)
      ? apkAsset!.browser_download_url!
      : null;
    const safeBundle = isSafeGithubUrl(bundleAsset?.browser_download_url, slug)
      ? bundleAsset!.browser_download_url!
      : null;
    const safeHtml = isSafeGithubUrl(data.html_url, slug)
      ? data.html_url
      : `https://github.com/${slug}/releases`;

    return {
      ok: true,
      release: {
        tagName: tagName || `v${version}`,
        version,
        name: (data.name || `EMFRW2 ${tagName}`).trim(),
        notes: (data.body || '').trim(),
        publishedAt: data.published_at || '',
        apkUrl: safeApk,
        apkSizeBytes: Number(apkAsset?.size) || 0,
        webBundleUrl: safeBundle,
        webBundleSizeBytes: Number(bundleAsset?.size) || 0,
        htmlUrl: safeHtml,
        isNewer: compareVersions(version, currentVersion) > 0,
        isDebugApk: isDebugApkAsset(apkAsset?.name) || isDebugApkAsset(safeApk),
      },
    };
  } catch {
    const fallback = await checkRawVersionManifest(slug, currentVersion);
    if (fallback) return fallback;
    return { ok: false, error: 'Network unavailable. Check your connection or use direct download below.' };
  }
}
