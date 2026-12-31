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
  canInstallPackages(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstall(opts: { url: string }): Promise<{ started?: boolean; needsPermission?: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    cb: (data: { percent: number; receivedBytes: number; totalBytes: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater');

export interface NativeUpdateOutcome {
  mode: 'native_started' | 'needs_permission' | 'browser_download';
  error?: string;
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

async function checkRawVersionManifest(
  slug: string,
  currentVersion: string,
): Promise<UpdateCheckResult | null> {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${slug}/main/version.json`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      version?: string;
      tag?: string;
      notes?: string;
      builtAt?: string;
      apkFile?: string;
      apkUrl?: string;
      releaseUrl?: string;
      signed?: boolean;
    };
    const version = (data.version || data.tag || '').trim().replace(/^v/i, '');
    if (!version) return null;
    const tagName = (data.tag || `v${version}`).trim();
    const apkFile = (data.apkFile || 'EMFRW2-release.apk').trim();
    const safeApk = isSafeGithubUrl(data.apkUrl, slug)
      ? data.apkUrl
      : `https://github.com/${slug}/releases/download/${encodeURIComponent(tagName)}/${encodeURIComponent(apkFile)}`;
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
        apkSizeBytes: 0,
        htmlUrl: safeHtml,
        isNewer: compareVersions(version, currentVersion) > 0,
        isDebugApk: data.signed === false || isDebugApkAsset(apkFile) || isDebugApkAsset(safeApk),
      },
    };
  } catch {
    return null;
  }
}

export async function checkLatestGithubRelease(
  repoInput: string = DEFAULT_GITHUB_REPO,
  currentVersion: string = APP_VERSION,
): Promise<UpdateCheckResult> {
  const slug = normalizeRepoSlug(repoInput || DEFAULT_GITHUB_REPO) || DEFAULT_GITHUB_REPO;

  try {
    const res = await fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (res.status === 403 || res.status === 429) {
      const fallback = await checkRawVersionManifest(slug, currentVersion);
      if (fallback) return fallback;
      return { ok: false, error: 'GitHub rate limit reached. Try again in a few minutes.' };
    }
    if (res.status === 404) {
      const fallback = await checkRawVersionManifest(slug, currentVersion);
      if (fallback) return fallback;
      return { ok: false, error: `No release published yet for ${slug}. Push to GitHub to trigger the APK build.` };
    }
    if (!res.ok) {
      return { ok: false, error: `Could not reach GitHub (${res.status}).` };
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
    const safeApk = isSafeGithubUrl(apkAsset?.browser_download_url, slug)
      ? apkAsset!.browser_download_url!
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
        htmlUrl: safeHtml,
        isNewer: compareVersions(version, currentVersion) > 0,
        isDebugApk: isDebugApkAsset(apkAsset?.name) || isDebugApkAsset(safeApk),
      },
    };
  } catch {
    return { ok: false, error: 'Network unavailable. Check your connection and retry.' };
  }
}
