/**
 * Pure persistent map bookmark manager for Monsters, Buildings, Resources, and Shrines/Congress.
 * Safe for both browser localStorage and Node.js unit tests.
 */

export type BookmarkKind = 'monster' | 'building' | 'resource' | 'shrine' | 'custom';

export interface MapBookmark {
  id: string;
  kind: BookmarkKind;
  label: string;
  tx: number;
  ty: number;
  colorHex: string;
  notes?: string;
  createdAt: number;
}

export const BOOKMARKS_STORAGE_KEY = 'empire_of_2048_bookmarks_v1';

export const BOOKMARK_KIND_META: Record<
  BookmarkKind,
  { label: string; colorHex: string }
> = {
  monster: { label: 'Monster', colorHex: '#f87171' },
  building: { label: 'Building', colorHex: '#facc15' },
  resource: { label: 'Resource', colorHex: '#34d399' },
  shrine: { label: 'Shrine', colorHex: '#a855f7' },
  custom: { label: 'Custom', colorHex: '#38bdf8' },
};

export function sanitizeBookmarkLabel(raw: string, fallback = 'Saved Location'): string {
  const clean = raw.replace(/\s+/g, ' ').trim().slice(0, 48);
  return clean || fallback;
}

export function createBookmark(input: {
  kind: BookmarkKind;
  label: string;
  tx: number;
  ty: number;
  colorHex?: string;
  notes?: string;
}): MapBookmark {
  const tx = Math.max(0, Math.min(2047, Math.round(input.tx)));
  const ty = Math.max(0, Math.min(2047, Math.round(input.ty)));
  return {
    id: `bm_${input.kind}_${tx}_${ty}`,
    kind: input.kind,
    label: sanitizeBookmarkLabel(input.label, BOOKMARK_KIND_META[input.kind].label),
    tx,
    ty,
    colorHex: input.colorHex || BOOKMARK_KIND_META[input.kind].colorHex,
    notes: input.notes ? input.notes.trim().slice(0, 120) : undefined,
    createdAt: Date.now(),
  };
}

/** Inserts a new bookmark or updates an existing bookmark matching the same tile & kind. */
export function addOrUpdateBookmark(list: MapBookmark[], entry: MapBookmark): MapBookmark[] {
  const idx = list.findIndex(
    (b) => b.id === entry.id || (b.kind === entry.kind && b.tx === entry.tx && b.ty === entry.ty),
  );
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = { ...entry, createdAt: list[idx].createdAt };
    return next;
  }
  return [entry, ...list].slice(0, 120);
}

export function removeBookmark(list: MapBookmark[], id: string): MapBookmark[] {
  return list.filter((b) => b.id !== id);
}

export function renameBookmark(list: MapBookmark[], id: string, newLabel: string): MapBookmark[] {
  const clean = sanitizeBookmarkLabel(newLabel);
  return list.map((b) => (b.id === id ? { ...b, label: clean } : b));
}

export function isLocationBookmarked(
  list: MapBookmark[],
  kind: BookmarkKind,
  tx: number,
  ty: number,
): boolean {
  const rx = Math.round(tx);
  const ry = Math.round(ty);
  return list.some((b) => b.kind === kind && b.tx === rx && b.ty === ry);
}

export function filterBookmarks(list: MapBookmark[], filter: BookmarkKind | 'all'): MapBookmark[] {
  if (filter === 'all') return list;
  return list.filter((b) => b.kind === filter);
}

export function readBookmarks(): MapBookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b): b is MapBookmark =>
          b &&
          typeof b.id === 'string' &&
          typeof b.label === 'string' &&
          typeof b.tx === 'number' &&
          typeof b.ty === 'number' &&
          b.kind in BOOKMARK_KIND_META,
      )
      .slice(0, 120);
  } catch {
    return [];
  }
}

export function writeBookmarks(list: MapBookmark[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(list.slice(0, 120)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
