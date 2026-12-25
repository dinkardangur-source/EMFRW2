import { useState } from 'react';
import {
  Bookmark,
  Castle,
  Check,
  MapPin,
  Pencil,
  Pickaxe,
  Plus,
  Skull,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { sfx } from '../game/audio';
import {
  BOOKMARK_KIND_META,
  BookmarkKind,
  MapBookmark,
  filterBookmarks,
} from '../game/bookmarks';
import { RealmEngine } from '../game/engine';
import { GameSnapshot, WORLD_TILE_KM, getCompassInfo } from '../game/types';

interface BookmarksPanelProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  bookmarks: MapBookmark[];
  onAddCurrent: (kind: BookmarkKind, label: string) => void;
  onRename: (id: string, label: string) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

const FILTER_TABS: Array<{ id: BookmarkKind | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'monster', label: 'Monster' },
  { id: 'building', label: 'Building' },
  { id: 'resource', label: 'Resource' },
  { id: 'shrine', label: 'Shrine' },
];

function KindIcon({ kind }: { kind: BookmarkKind }) {
  const color = BOOKMARK_KIND_META[kind].colorHex;
  if (kind === 'monster') return <Skull className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
  if (kind === 'building') return <Castle className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
  if (kind === 'resource') return <Pickaxe className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
  if (kind === 'shrine') return <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
  return <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
}

export function BookmarksPanel({
  snap,
  engine,
  bookmarks,
  onAddCurrent,
  onRename,
  onRemove,
  onClose,
}: BookmarksPanelProps) {
  const [filter, setFilter] = useState<BookmarkKind | 'all'>('all');
  const [customLabel, setCustomLabel] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const items = filterBookmarks(bookmarks, filter);

  const handleJump = (bm: MapBookmark) => {
    sfx.init();
    if (snap.viewMode === 'kingdom') {
      engine.setViewMode('world');
    }
    engine.teleportTo(bm.tx + 0.5, bm.ty + 0.5);
    onClose();
  };

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    sfx.init();
    const sel = snap.selected;
    if (sel && sel.tx !== undefined && sel.ty !== undefined) {
      const kind: BookmarkKind =
        sel.kind === 'monster'
          ? 'monster'
          : sel.kind === 'resource'
            ? 'resource'
            : sel.kind === 'world_landmark'
              ? 'shrine'
              : sel.kind === 'building'
                ? 'building'
                : 'custom';
      onAddCurrent(kind, customLabel.trim() || sel.name);
    } else {
      onAddCurrent('custom', customLabel.trim() || `${snap.biomeName} Spot`);
    }
    setCustomLabel('');
  };

  return (
    <section
      aria-label="Saved bookmarks"
      className="fixed inset-x-3 top-3 bottom-3 sm:inset-auto sm:left-3 sm:top-[96px] sm:bottom-[64px] z-30 sm:w-[376px] hud-surface rounded-xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="ornate-panel-header px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Bookmark className="w-4 h-4 text-[#facc15] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#ffe49c] leading-tight truncate">
              Map Bookmarks
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              Saved Monsters · Buildings · Resources · Shrines ({bookmarks.length})
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-white p-1 rounded cursor-pointer shrink-0"
          aria-label="Close bookmarks"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Save Current / Selected */}
      <form
        onSubmit={handleSaveCurrent}
        className="p-2.5 border-b border-[#d6a244]/25 bg-[#160f0a]/90 flex items-center gap-1.5"
      >
        <input
          type="text"
          value={customLabel}
          onChange={(e) => setCustomLabel(e.target.value)}
          placeholder={
            snap.selected
              ? `Bookmark "${snap.selected.name}"...`
              : `Mark (${snap.camX}, ${snap.camY})...`
          }
          aria-label="Bookmark label"
          className="flex-1 min-w-0 bg-[#080d16] text-[#f3efe6] border border-[#d6b26a]/30 rounded-md px-2.5 py-1.5 text-[11px] select-text focus:outline-none focus:border-[#facc15]"
        />
        <button
          type="submit"
          className="px-2.5 py-1.5 rounded-md bg-[#9c7227] hover:bg-[#b58732] text-white border border-[#e7c275]/60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Save</span>
        </button>
      </form>

      {/* Filter Tabs */}
      <div className="px-2.5 py-2 border-b border-white/10 flex flex-wrap gap-1 bg-[#101827]/70">
        {FILTER_TABS.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                sfx.init();
                setFilter(t.id);
              }}
              className={`px-2 py-1 rounded-md border text-[10.5px] font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[#2a2214] border-[#f7d06b] text-[#fff3cc]'
                  : 'bg-[#0b111d] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Saved List */}
      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5">
        {items.length === 0 ? (
          <div className="text-center py-10 px-4 text-xs text-slate-400 leading-relaxed">
            No saved {filter === 'all' ? '' : `${filter} `}bookmarks yet. Select any Monster, Building, Resource, or Shrine and tap its Bookmark icon!
          </div>
        ) : (
          items.map((bm) => {
            const comp = getCompassInfo(bm.tx - snap.camX, bm.ty - snap.camY, WORLD_TILE_KM);
            const isEditing = editingId === bm.id;
            return (
              <div
                key={bm.id}
                className="rounded-lg ornate-card hover:border-[#f7d272]/60 p-2 flex flex-col gap-1.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleJump(bm)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <KindIcon kind={bm.kind} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#f3efe6] truncate">
                        {bm.label}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-num truncate">
                        {BOOKMARK_KIND_META[bm.kind].label} · ({bm.tx}, {bm.ty}) · {comp.label}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(isEditing ? null : bm.id);
                        setEditDraft(bm.label);
                      }}
                      className="p-1 rounded bg-[#182234] hover:bg-[#24344f] text-slate-300 cursor-pointer"
                      aria-label={`Rename ${bm.label}`}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.init();
                        onRemove(bm.id);
                      }}
                      className="p-1 rounded bg-[#2a181c] hover:bg-[#422228] text-red-300 cursor-pointer"
                      aria-label={`Delete ${bm.label}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {isEditing && (
                  <form
                    className="flex items-center gap-1 pt-1 border-t border-white/10"
                    onSubmit={(e) => {
                      e.preventDefault();
                      onRename(bm.id, editDraft);
                      setEditingId(null);
                    }}
                  >
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="flex-1 bg-[#080d16] text-xs text-white border border-[#facc15]/50 rounded px-2 py-1 focus:outline-none"
                      aria-label="New bookmark label"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer"
                      aria-label="Confirm rename"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
