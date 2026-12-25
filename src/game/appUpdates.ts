// App version metadata & GitHub Release auto-update checker for EMFRW2 (Developed by Dinkar)

const viteEnv: Record<string, string | undefined> =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) ?? {};

export const DEVELOPER_NAME = 'Dinkar';
export const APP_VERSION: string = viteEnv.VITE_APP_VERSION || '1.0.0';
export const APP_BUILD: number = Number(viteEnv.VITE_APP_BUILD || 0);
export const BUILD_GITHUB_REPO: string = viteEnv.VITE_GITHUB_REPO || '';

export const UPDATE_CONFIG_KEY = 'emfrw2_update_config_v1';

export interface UpdateConfig {
  repo: string; // e.g. "username/EMFRW2"
  autoCheck: boolean;
  lastCheckedAt: number | null;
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
}

export type UpdateCheckResult =
  | { ok: true; release: ReleaseInfo }
  | { ok: false; error: string };

/** Normalizes "owner/repo" or "https://github.com/owner/repo" into "owner/repo". */
export function normalizeRepoSlug(raw: string): string | null {
  const cleaned = raw.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  const parts = cleaned.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!/^[a-zA-Z0-9_.\-]+$/.test(parts[0]) || !/^[a-zA-Z0-9_.\-]+$/.test(parts[1])) return null;
  return `${parts[0]}/${parts[1]}`;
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
      return {
        repo: typeof parsed.repo === 'string' && parsed.repo.trim() ? parsed.repo.trim() : BUILD_GITHUB_REPO,
        autoCheck: typeof parsed.autoCheck === 'boolean' ? parsed.autoCheck : true,
        lastCheckedAt: typeof parsed.lastCheckedAt === 'number' ? parsed.lastCheckedAt : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    repo: BUILD_GITHUB_REPO,
    autoCheck: true,
    lastCheckedAt: null,
  };
}

export function writeUpdateConfig(cfg: UpdateConfig): void {
  try {
    window.localStorage.setItem(UPDATE_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function checkLatestGithubRelease(
  repoInput: string,
  currentVersion: string = APP_VERSION,
): Promise<UpdateCheckResult> {
  const slug = normalizeRepoSlug(repoInput);
  if (!slug) {
    return { ok: false, error: 'Enter your GitHub repository as owner/EMFRW2.' };
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.status === 404) {
      return { ok: false, error: `No release published yet for ${slug}. Run the APK workflow first.` };
    }
    if (res.status === 403) {
      return { ok: false, error: 'GitHub rate limit reached. Try again in a few minutes.' };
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
    const apkAsset = assets.find((a) => (a.name || '').toLowerCase().endsWith('.apk')) || null;

    return {
      ok: true,
      release: {
        tagName: tagName || `v${version}`,
        version,
        name: (data.name || `EMFRW2 ${tagName}`).trim(),
        notes: (data.body || '').trim(),
        publishedAt: data.published_at || '',
        apkUrl: apkAsset?.browser_download_url || null,
        apkSizeBytes: Number(apkAsset?.size) || 0,
        htmlUrl: data.html_url || `https://github.com/${slug}/releases`,
        isNewer: compareVersions(version, currentVersion) > 0,
      },
    };
  } catch {
    return { ok: false, error: 'Network unavailable. Check your connection and retry.' };
  }
}
