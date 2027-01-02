import { useMemo, useState } from 'react';
import { Crown, Globe, Home, Lock, MapPin, Shield, Sparkles, X } from 'lucide-react';
import { sfx } from '../game/audio';
import { MapBookmark } from '../game/bookmarks';
import { RealmEngine } from '../game/engine';
import {
  GameSnapshot,
  HOME_X,
  HOME_Y,
  WORLD_CENTER_X,
  WORLD_CENTER_Y,
  WORLD_SIZE,
  WORLD_TILE_KM,
  getCompassInfo,
} from '../game/types';
import {
  MAX_ALLIANCE_SHRINES,
  ShrineTier,
  TIER_COUNTS,
  formatShieldDuration,
  formatTroopCompact,
  isShieldActive,
} from '../game/worldSearch';

interface WorldAtlasPanelProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  bookmarks: MapBookmark[];
  onClose: () => void;
}

export function WorldAtlasPanel({ snap, engine, bookmarks, onClose }: WorldAtlasPanelProps) {
  const [tierFilter, setTierFilter] = useState<'all' | ShrineTier>('all');
  const defs = useMemo(() => engine.getWorldLandmarkDefs(), [engine]);
  const links = useMemo(() => engine.getWorldLandmarkLinks(), [engine]);
  const defsById = useMemo(() => new Map(defs.map((d) => [d.id, d])), [defs]);

  const ownerMap = useMemo(() => {
    const map: Record<string, 'neutral' | 'player' | 'enemy'> = {};
    for (const lm of snap.minimapLandmarks) map[lm.id] = lm.owner;
    return map;
  }, [snap.minimapLandmarks]);

  const shieldMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const lm of snap.minimapLandmarks) map[lm.id] = lm.shieldUntil || 0;
    return map;
  }, [snap.minimapLandmarks]);

  const garrisonMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const lm of snap.minimapLandmarks) map[lm.id] = lm.garrisonTotal ?? 100_000;
    return map;
  }, [snap.minimapLandmarks]);
  const now = Date.now();

  const totalHeld = snap.shrineBuffs.totalHeld;
  const maxAllowed = snap.shrineBuffs.maxAllowed || MAX_ALLIANCE_SHRINES;
  const atCap = totalHeld >= maxAllowed;

  const ownCitadelPos = useMemo(() => {
    const c = snap.minimapBuildings.find((b) => b.isCastle && !b.isEnemy);
    return c ? { tx: Math.floor(c.x), ty: Math.floor(c.z) } : { tx: HOME_X, ty: HOME_Y };
  }, [snap.minimapBuildings]);

  const filteredDefs = useMemo(() => {
    const base = tierFilter === 'all' ? defs : defs.filter((d) => d.tier === tierFilter);
    return [...base].sort((a, b) => {
      const order: Record<ShrineTier, number> = { congress: 0, A: 1, B: 2, C: 3 };
      if (order[a.tier] !== order[b.tier]) return order[a.tier] - order[b.tier];
      return Math.hypot(a.tx - snap.camX, a.ty - snap.camY) - Math.hypot(b.tx - snap.camX, b.ty - snap.camY);
    });
  }, [defs, tierFilter, snap.camX, snap.camY]);

  const jumpToLandmark = (id: string) => {
    sfx.init();
    engine.focusWorldLandmark(id);
    onClose();
  };

  const toPct = (v: number) => `${(v / WORLD_SIZE) * 100}%`;
  const ringPct = (radiusTiles: number) => (radiusTiles / WORLD_SIZE) * 100;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <section
        aria-label="World Shrines and Congress Atlas"
        onClick={(e) => e.stopPropagation()}
        className="hud-surface rounded-xl w-full max-w-[820px] max-h-[88vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="ornate-panel-header px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-[#facc15] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#ffe49c] leading-tight truncate">
                World Atlas — Shrines & Imperial Congress
              </h2>
              <p className="text-[10.5px] text-slate-400 truncate">
                2048 km Realm · Connect C → B → A → Congress · Max {maxAllowed} shrines per alliance
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2 py-0.5 rounded border text-[10.5px] font-mono-num font-bold whitespace-nowrap ${
                atCap
                  ? 'bg-rose-950/70 border-rose-400/60 text-rose-200'
                  : 'bg-[#1a281f] border-emerald-400/50 text-emerald-200'
              }`}
              title="Shrines & Congress currently held by your alliance"
            >
              Held {totalHeld} / {maxAllowed}
            </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded cursor-pointer shrink-0"
            aria-label="Close world atlas"
          >
            <X className="w-4 h-4" />
          </button>
          </div>
        </div>

        {/* Body: Schematic Map + Directory */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-[360px_1fr] gap-0 min-h-0">
          {/* Interactive 2048x2048 km Map */}
          <div className="p-3.5 border-b md:border-b-0 md:border-r border-[#d6a244]/25 flex flex-col gap-2.5 bg-[#150e09]">
            <div className="relative w-full aspect-square rounded-lg border border-[#d6b26a]/45 overflow-hidden bg-[#0c1d2c]">
              {/* Terrain Overview SVG Ring Guides */}
              <svg
                viewBox="0 0 100 100"
                className="w-full h-full block"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="atlasBg" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor="#1e3a2f" />
                    <stop offset="55%" stopColor="#142b26" />
                    <stop offset="100%" stopColor="#0d1d2b" />
                  </radialGradient>
                </defs>
                <rect x="0" y="0" width="100" height="100" fill="url(#atlasBg)" />
                {/* Subtle coordinate grid */}
                {[25, 50, 75].map((p) => (
                  <g key={p} stroke="rgba(255,255,255,0.06)" strokeWidth="0.3">
                    <line x1={p} y1="0" x2={p} y2="100" />
                    <line x1="0" y1={p} x2="100" y2={p} />
                  </g>
                ))}
                {/* 280 km, 560 km, 850 km shrine rings around Congress */}
                <circle
                  cx="50"
                  cy="50"
                  r={ringPct(280)}
                  fill="none"
                  stroke="rgba(239,68,68,0.35)"
                  strokeWidth="0.45"
                  strokeDasharray="1.6 1.2"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringPct(560)}
                  fill="none"
                  stroke="rgba(168,85,247,0.35)"
                  strokeWidth="0.45"
                  strokeDasharray="1.6 1.2"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringPct(850)}
                  fill="none"
                  stroke="rgba(56,189,248,0.35)"
                  strokeWidth="0.45"
                  strokeDasharray="1.6 1.2"
                />
                {/* Nearest-neighbor C → B → A → Congress capture chain lines */}
                {links.map((lk) => {
                  const from = defsById.get(lk.fromId);
                  const to = defsById.get(lk.toId);
                  if (!from || !to) return null;
                  const fromOwned = ownerMap[from.id] === 'player';
                  const toOwned = ownerMap[to.id] === 'player';
                  const x1 = (from.tx / WORLD_SIZE) * 100;
                  const y1 = (from.ty / WORLD_SIZE) * 100;
                  const x2 = (to.tx / WORLD_SIZE) * 100;
                  const y2 = (to.ty / WORLD_SIZE) * 100;
                  const stroke =
                    fromOwned && toOwned
                      ? '#22c55e'
                      : fromOwned
                        ? to.colorHex
                        : 'rgba(148,163,184,0.38)';
                  const width = fromOwned ? 0.85 : 0.4;
                  const dash = fromOwned ? undefined : '1.2 1.1';
                  return (
                    <line
                      key={`${lk.fromId}->${lk.toId}`}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={stroke}
                      strokeWidth={width}
                      strokeDasharray={dash}
                      strokeLinecap="round"
                      opacity={fromOwned ? 0.95 : 0.72}
                    />
                  );
                })}
                {/* Shield barrier halos around protected shrines & Congress */}
                {defs.map((d) => {
                  const sUntil = shieldMap[d.id] || 0;
                  if (!isShieldActive(sUntil, now)) return null;
                  const cx = (d.tx / WORLD_SIZE) * 100;
                  const cy = (d.ty / WORLD_SIZE) * 100;
                  const r = d.tier === 'congress' ? 3.2 : d.tier === 'A' ? 2.1 : d.tier === 'B' ? 1.85 : 1.65;
                  return (
                    <circle
                      key={`sh_${d.id}`}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={ownerMap[d.id] === 'player' ? 'rgba(34,197,94,0.16)' : 'rgba(250,204,21,0.1)'}
                      stroke={ownerMap[d.id] === 'player' ? '#4ade80' : d.colorHex}
                      strokeWidth="0.45"
                      strokeDasharray="0.9 0.55"
                    />
                  );
                })}
              </svg>

              {/* Ring distance labels — positioned cleanly above each dashed ring, clear of Congress, Citadel & northern shrines */}
              <span className="absolute top-[2.5%] left-1/2 -translate-x-1/2 text-[9px] font-mono-num text-sky-200 bg-[#09131e]/90 px-1.5 py-0.5 rounded border border-sky-400/25 pointer-events-none whitespace-nowrap z-10">
                850 km · C Ring
              </span>
              <span className="absolute top-[15%] left-1/2 -translate-x-1/2 text-[9px] font-mono-num text-purple-200 bg-[#09131e]/90 px-1.5 py-0.5 rounded border border-purple-400/25 pointer-events-none whitespace-nowrap z-10">
                560 km · B Ring
              </span>
              <span className="absolute top-[32%] left-1/2 -translate-x-1/2 text-[9px] font-mono-num text-red-200 bg-[#09131e]/90 px-1.5 py-0.5 rounded border border-red-400/30 pointer-events-none whitespace-nowrap z-10">
                280 km · A Ring
              </span>

              {/* Saved Bookmarks pins */}
              {bookmarks.map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => {
                    sfx.init();
                    if (snap.viewMode === 'kingdom') engine.setViewMode('world');
                    engine.teleportTo(bm.tx + 0.5, bm.ty + 0.5);
                    onClose();
                  }}
                  title={`Bookmark: ${bm.label} (${bm.tx}, ${bm.ty})`}
                  className="absolute w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 cursor-pointer"
                  style={{ left: toPct(bm.tx), top: toPct(bm.ty), background: bm.colorHex }}
                />
              ))}

              {/* All 25 Landmarks */}
              {defs.map((d) => {
                const isCong = d.tier === 'congress';
                const owned = ownerMap[d.id] === 'player';
                const sizePx = isCong ? 22 : d.tier === 'A' ? 14 : d.tier === 'B' ? 12 : 10;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => jumpToLandmark(d.id)}
                    title={`${d.name} (${d.tx}, ${d.ty})`}
                    aria-label={`Jump to ${d.name}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer hover:scale-125 transition-transform"
                    style={{
                      left: toPct(d.tx),
                      top: toPct(d.ty),
                      width: sizePx,
                      height: sizePx,
                      background: d.colorHex,
                      borderRadius: isCong ? 4 : 3,
                      transform: isCong
                        ? 'translate(-50%, -50%) rotate(45deg)'
                        : 'translate(-50%, -50%)',
                      border: owned ? '2px solid #22c55e' : '1.5px solid #09101a',
                      boxShadow: `0 0 8px ${d.colorHex}`,
                    }}
                  >
                    {isCong && (
                      <Crown className="w-3 h-3 text-[#09101a] -rotate-45" />
                    )}
                  </button>
                );
              })}

              {/* Player Citadel marker — rendered above Congress so it is never hidden */}
              <button
                type="button"
                onClick={() => {
                  sfx.init();
                  if (snap.viewMode === 'kingdom') engine.setViewMode('world');
                  engine.focusOwnCitadel();
                  onClose();
                }}
                title={`Your Citadel (${ownCitadelPos.tx}, ${ownCitadelPos.ty})`}
                aria-label="Jump to your Citadel"
                className="absolute z-20 -translate-x-1/2 flex flex-col items-center gap-0.5 cursor-pointer hover:scale-110 transition-transform"
                style={{ left: toPct(ownCitadelPos.tx), top: `calc(${toPct(ownCitadelPos.ty)} + 10px)` }}
              >
                <span className="w-5 h-5 rounded-full bg-emerald-600 border-2 border-[#ffe49c] shadow-[0_0_10px_rgba(16,185,129,0.9)] flex items-center justify-center">
                  <Home className="w-3 h-3 text-white" />
                </span>
                <span className="text-[8.5px] font-bold leading-none px-1 py-0.5 rounded bg-[#140e09]/95 border border-[#ffe49c]/55 text-[#ffe49c] whitespace-nowrap">
                  Your Citadel
                </span>
              </button>

              {/* Current Camera marker */}
              <div
                className="absolute z-10 w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-white pointer-events-none"
                style={{ left: toPct(snap.camX), top: toPct(snap.camY) }}
              />
            </div>

            {/* Legend */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-300 font-mono-num">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rotate-45 bg-[#facc15] border border-black inline-block" />
                <span>Congress ({TIER_COUNTS.congress})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#ef4444] inline-block" />
                <span>A Shrine ({TIER_COUNTS.A} · Red)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#a855f7] inline-block" />
                <span>B Shrine ({TIER_COUNTS.B} · Purple)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#38bdf8] inline-block" />
                <span>C Shrine ({TIER_COUNTS.C} · Blue)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-[#22c55e] inline-block rounded" />
                <span>Active Linked Route</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 border-t border-dashed border-slate-400 inline-block" />
                <span>Locked Chain Link</span>
              </div>
            </div>
          </div>

          {/* Right Directory List */}
          <div className="flex flex-col min-h-0 max-h-[420px] md:max-h-[540px]">
            <div className="px-3 py-2 border-b border-[#d6a244]/25 flex flex-wrap gap-1 bg-[#18100a]">
              {(
                [
                  { id: 'all', label: 'All (25)' },
                  { id: 'congress', label: 'Congress (1)' },
                  { id: 'A', label: 'A Red (4)' },
                  { id: 'B', label: 'B Purple (6)' },
                  { id: 'C', label: 'C Blue (14)' },
                ] as Array<{ id: 'all' | ShrineTier; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sfx.init();
                    setTierFilter(tab.id);
                  }}
                  className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold cursor-pointer transition-colors ${
                    tierFilter === tab.id
                      ? 'bg-[#2a2214] border-[#f7d06b] text-[#fff3cc]'
                      : 'bg-[#0b111d] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-1.5">
              {filteredDefs.map((d) => {
                const owner = ownerMap[d.id] || 'neutral';
                const sUntil = shieldMap[d.id] || 0;
                const shieldOn = isShieldActive(sUntil, now);
                const shieldLabel = shieldOn ? formatShieldDuration(sUntil - now) : '';
                const capStatus = engine.getLandmarkCaptureStatus(d.id);
                const compFromHome = getCompassInfo(d.tx - WORLD_CENTER_X, d.ty - WORLD_CENTER_Y, WORLD_TILE_KM);
                const compFromCam = getCompassInfo(d.tx - snap.camX, d.ty - snap.camY, WORLD_TILE_KM);
                const isLocked = owner !== 'player' && !shieldOn && capStatus.reason === 'missing_link';
                const isCapFull = owner !== 'player' && !shieldOn && capStatus.reason === 'limit_reached';
                const statusBadge =
                  owner === 'player'
                    ? { label: 'Held [HML]', cls: 'text-emerald-300' }
                    : shieldOn
                      ? { label: `Shield ${shieldLabel}`, cls: 'text-amber-300' }
                      : isCapFull
                        ? { label: `Cap ${totalHeld}/${maxAllowed}`, cls: 'text-rose-300' }
                        : isLocked
                          ? { label: 'Locked', cls: 'text-slate-400' }
                          : { label: 'Open', cls: 'text-sky-300' };
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => jumpToLandmark(d.id)}
                    className="w-full text-left px-2.5 py-2 rounded-lg ornate-card hover:border-[#f7d272]/65 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {d.tier === 'congress' ? (
                        <Crown className="w-4 h-4 shrink-0 text-[#facc15]" />
                      ) : shieldOn ? (
                        <Shield className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                      ) : isLocked ? (
                        <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: d.colorHex }} />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#f3efe6] truncate flex items-center gap-1.5">
                          <span className="truncate">{d.name}</span>
                          <span className={`text-[9.5px] font-mono-num font-bold shrink-0 ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-num truncate">
                          <span className="font-bold" style={{ color: d.colorHex }}>
                            {d.tierLabel} {formatTroopCompact(garrisonMap[d.id] ?? d.garrisonTotal)}
                          </span>{' '}
                          ·{' '}
                          {owner === 'player' && shieldOn
                            ? `Shield ${shieldLabel}`
                            : isLocked && capStatus.requiredNames.length > 0
                              ? `Need ${capStatus.requiredNames[0]}${capStatus.requiredNames.length > 1 ? ` +${capStatus.requiredNames.length - 1}` : ''}`
                              : `${owner === 'enemy' ? 'Enemy' : owner === 'player' ? 'Yours' : 'Neutral'} · ${d.tier === 'congress' ? 'Center 0 km' : `${compFromHome.km.toFixed(0)} km`}`}{' '}
                          · +{d.rateBonusPct}% Prod
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-mono-num text-[#ffe49c] flex items-center gap-1 justify-end">
                        <MapPin className="w-2.5 h-2.5 text-sky-300" />
                        <span>({d.tx}, {d.ty})</span>
                      </div>
                      <div className="text-[9.5px] font-mono-num text-sky-300">
                        {compFromCam.km.toFixed(0)} km away
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
