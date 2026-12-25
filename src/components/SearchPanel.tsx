import { useMemo, useState } from 'react';
import {
  Coins,
  Crown,
  Gem,
  Mountain,
  Navigation,
  RefreshCw,
  Search,
  Skull,
  Sparkles,
  Trees,
  Wheat,
  X,
} from 'lucide-react';
import { RealmEngine } from '../game/engine';
import { sfx } from '../game/audio';
import { GameSnapshot } from '../game/types';
import { SearchCategory, SearchResultItem, TIER_COUNTS } from '../game/worldSearch';

interface SearchPanelProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  onClose: () => void;
}

const RESOURCE_TABS: Array<{ id: SearchCategory; label: string; color: string; icon: typeof Wheat }> = [
  { id: 'farm', label: 'Farm', color: '#f4a261', icon: Wheat },
  { id: 'lumber', label: 'Lumber', color: '#8fd16f', icon: Trees },
  { id: 'stone', label: 'Stone Quarry', color: '#cbd5e1', icon: Mountain },
  { id: 'gold', label: 'Gold Mine', color: '#facc15', icon: Coins },
  { id: 'crystal', label: 'Crystal', color: '#38bdf8', icon: Gem },
  { id: 'monster', label: 'Monster', color: '#f87171', icon: Skull },
];

const LANDMARK_TABS: Array<{
  id: SearchCategory;
  label: string;
  sub: string;
  color: string;
  dot: string;
  icon: typeof Sparkles;
}> = [
  { id: 'shrine_c', label: 'C Shrine', sub: `${TIER_COUNTS.C} · Blue`, color: '#38bdf8', dot: '#0ea5e9', icon: Sparkles },
  { id: 'shrine_b', label: 'B Shrine', sub: `${TIER_COUNTS.B} · Purple`, color: '#a855f7', dot: '#9333ea', icon: Sparkles },
  { id: 'shrine_a', label: 'A Shrine', sub: `${TIER_COUNTS.A} · Red`, color: '#ef4444', dot: '#dc2626', icon: Sparkles },
  { id: 'congress', label: 'Congress', sub: `${TIER_COUNTS.congress} · Grand`, color: '#facc15', dot: '#eab308', icon: Crown },
];

export function SearchPanel({ snap, engine, onClose }: SearchPanelProps) {
  const [category, setCategory] = useState<SearchCategory>('shrine_c');
  const [minMonsterLv, setMinMonsterLv] = useState(1);
  const [query, setQuery] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const results = useMemo(() => {
    void refreshTick;
    void snap.camX;
    void snap.camY;
    void snap.shrineBuffs.capturedC;
    void snap.shrineBuffs.capturedB;
    void snap.shrineBuffs.capturedA;
    void snap.shrineBuffs.holdsCongress;
    const raw = engine.getSearchResults(category, minMonsterLv);
    const q = query.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        `${r.tx},${r.ty}`.includes(q),
    );
  }, [engine, category, minMonsterLv, query, refreshTick, snap.camX, snap.camY, snap.shrineBuffs]);

  const handleJump = (item: SearchResultItem) => {
    sfx.init();
    engine.focusSearchResult(item);
    onClose();
  };

  const activeCategoryLabel =
    [...RESOURCE_TABS, ...LANDMARK_TABS].find((t) => t.id === category)?.label || 'Targets';

  return (
    <section
      aria-label="World map search"
      className="fixed inset-x-3 top-3 bottom-3 sm:inset-auto sm:left-3 sm:top-[96px] sm:bottom-[64px] z-30 sm:w-[376px] hud-surface rounded-xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="ornate-panel-header px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Search className="w-4 h-4 text-[#f7d06b] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#ffe49c] leading-tight truncate">
              World Radar & Search
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              Resources · Monsters · 14 C · 6 B · 4 A · Congress
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-white p-1 rounded cursor-pointer shrink-0"
          aria-label="Close search"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Selectors */}
      <div className="p-2.5 flex flex-col gap-2 border-b border-[#d6a244]/25 bg-[#160f0a]/90">
        <div className="grid grid-cols-3 gap-1.5">
          {RESOURCE_TABS.map((t) => {
            const Icon = t.icon;
            const active = category === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sfx.init();
                  setCategory(t.id);
                }}
                className={`px-2 py-1.5 rounded-lg border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#2a2214] border-[#f7d06b] text-[#fff3cc]'
                    : 'bg-[#101827] border-white/10 text-slate-200 hover:border-[#d6b26a]/55'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: t.color }} />
                <span className="text-[11px] font-medium truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {LANDMARK_TABS.map((t) => {
            const Icon = t.icon;
            const active = category === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sfx.init();
                  setCategory(t.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1c2334] text-white'
                    : 'bg-[#0f1624] border-white/10 text-slate-200 hover:border-white/30'
                }`}
                style={{
                  borderColor: active ? t.color : undefined,
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: t.color }} />
                  <span className="text-[11px] font-semibold truncate">{t.label}</span>
                </div>
                <span className="text-[10px] font-mono-num shrink-0" style={{ color: t.color }}>
                  {t.sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter input + Monster Level selector */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${activeCategoryLabel} or x,y...`}
              aria-label="Filter search results"
              className="w-full bg-[#080d16] text-[#f3efe6] border border-[#d6b26a]/30 rounded-md pl-7 pr-2 py-1.5 text-[11px] select-text focus:outline-none focus:border-[#f7d06b]"
            />
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((v) => v + 1)}
            className="px-2 py-1.5 rounded-md bg-[#121c2d] hover:bg-[#1b2942] border border-white/15 text-slate-200 cursor-pointer shrink-0"
            title="Refresh nearest targets"
            aria-label="Refresh search results"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {category === 'monster' && (
          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300 px-0.5">
            <span>Min Level</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6, 8].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setMinMonsterLv(lv)}
                  className={`px-1.5 py-0.5 rounded font-mono-num cursor-pointer border ${
                    minMonsterLv === lv
                      ? 'bg-[#7f1d1d] border-red-400 text-white'
                      : 'bg-[#0b111d] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick Go-to-Nearest CTA */}
      {results.length > 0 && (
        <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 bg-[#111927]">
          <span className="text-[11px] text-slate-300 font-mono-num">
            {results.length} {results.length === 1 ? 'target' : 'targets'} found
          </span>
          <button
            type="button"
            onClick={() => handleJump(results[0])}
            className="px-2.5 py-1 rounded-md bg-[#9c7227] hover:bg-[#b58732] text-white border border-[#e7c275]/60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Navigation className="w-3 h-3" />
            <span>Go Nearest</span>
          </button>
        </div>
      )}

      {/* Result List */}
      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5">
        {results.length === 0 ? (
          <div className="text-center py-8 px-4 text-xs text-slate-400">
            No matching {activeCategoryLabel.toLowerCase()} found. Try clearing your filter or lowering the monster level.
          </div>
        ) : (
          results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleJump(item)}
              className="w-full text-left px-2.5 py-2 rounded-lg ornate-card hover:border-[#f7d272]/65 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="min-w-0 flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                  style={{ background: item.colorHex }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#f3efe6] truncate">{item.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono-num truncate">
                    {item.subtitle}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-mono-num text-[#ffe49c]">
                  ({item.tx}, {item.ty})
                </div>
                <div className="text-[10px] text-sky-300 font-medium">Jump</div>
              </div>
            </button>
          ))
        )}
      </div>
    </section>
  );
}
