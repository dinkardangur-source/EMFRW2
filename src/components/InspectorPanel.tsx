import { MONSTER_WINDUP } from '../game/monsterCombat';
import { estimateMiningFinishSec, formatCompactDuration } from '../game/pacing';
import { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, Box, Crown, Gift, Megaphone, Pickaxe, Shield, Swords, X } from 'lucide-react';
import { BookmarkKind, MapBookmark, isLocationBookmarked } from '../game/bookmarks';
import { RealmEngine } from '../game/engine';
import { isProtectedBuildingType } from '../game/kingdomSystems';
import { BuildingModalId, KingdomPanel } from './KingdomPanel';
import {
  GameSnapshot,
  RES_META,
  ResourceKey,
  SelectedSnapshot,
  TROOP_TRAIN_SECONDS,
  TROOP_TYPES,
  TroopCounts,
  TroopType,
  formatCost,
  getSpeedUpCrystalCost,
  getUpgradeDurationSec,
} from '../game/types';

interface InspectorPanelProps {
  sel: SelectedSnapshot | null;
  snap: GameSnapshot;
  engine: RealmEngine;
  bookmarks?: MapBookmark[];
  onToggleBookmark?: (kind: BookmarkKind, label: string, tx: number, ty: number, colorHex?: string) => void;
  onShareToChat?: (
    msg: string,
    coords: { x: number; y: number; label?: string },
    channel: 'world' | 'alliance',
  ) => void;
  onOpenTroopPreview?: (troop: TroopType) => void;
  onOpenModal?: (modal: BuildingModalId) => void;
}

const TROOP_ORDER: TroopType[] = ['magar', 'limbu', 'thakuri'];

function buildInitialCounts(avail: TroopCounts, limit: number): TroopCounts {
  const out: TroopCounts = { magar: 0, limbu: 0, thakuri: 0 };
  let rem = limit;
  const totalAvail = avail.magar + avail.limbu + avail.thakuri;
  if (totalAvail <= 0 || rem <= 0) return out;

  // Evenly balance across available classes first (e.g. 17 / 17 / 16 when limit is 50)
  const activeClasses = TROOP_ORDER.filter((k) => avail[k] > 0);
  if (activeClasses.length > 0) {
    const share = Math.floor(rem / activeClasses.length);
    for (const k of activeClasses) {
      const take = Math.min(avail[k], share);
      out[k] = take;
      rem -= take;
    }
  }
  // Fill any remaining cap across classes that still have reserves inside the castle
  for (const k of TROOP_ORDER) {
    if (rem <= 0) break;
    const extra = Math.min(avail[k] - out[k], rem);
    if (extra > 0) {
      out[k] += extra;
      rem -= extra;
    }
  }
  return out;
}

interface TroopSlidersProps {
  counts: TroopCounts;
  available: TroopCounts;
  marchLimit: number;
  accentHex: string;
  onChange: (next: TroopCounts) => void;
  onTrainClick: () => void;
}

function TroopSliders({
  counts,
  available,
  marchLimit,
  accentHex,
  onChange,
  onTrainClick,
}: TroopSlidersProps) {
  const totalSelected = counts.magar + counts.limbu + counts.thakuri;
  const totalAvailable = available.magar + available.limbu + available.thakuri;

  const setClassCount = (cls: TroopType, rawVal: number) => {
    const otherTotal = totalSelected - counts[cls];
    const maxAllowed = Math.min(available[cls], Math.max(0, marchLimit - otherTotal));
    const clamped = Math.max(0, Math.min(maxAllowed, rawVal));
    onChange({ ...counts, [cls]: clamped });
  };

  return (
    <div className="flex flex-col gap-2 pt-1.5 border-t border-white/10">
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="text-slate-300 font-medium">
          Squad Limit{' '}
          <span className="font-mono-num text-[#ffe49c]">
            {totalSelected} / {marchLimit}
          </span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(buildInitialCounts(available, marchLimit))}
            className="text-[10px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer disabled:opacity-40"
            disabled={totalAvailable === 0}
          >
            Max
          </button>
          <span className="text-slate-600">·</span>
          <button
            type="button"
            onClick={() => onChange({ magar: 0, limbu: 0, thakuri: 0 })}
            className="text-[10px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {TROOP_ORDER.map((cls) => {
          const def = TROOP_TYPES[cls];
          const avail = available[cls] || 0;
          const val = Math.min(counts[cls], avail);
          const otherTotal = totalSelected - val;
          const allowedCap = Math.min(avail, Math.max(0, marchLimit - otherTotal));
          return (
            <div key={cls} className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-[11px] gap-2">
                <span className="text-slate-200 truncate">{def.name}</span>
                {avail > 0 ? (
                  <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                    {val} / {avail}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onTrainClick}
                    className="text-[10px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer shrink-0"
                  >
                    Train
                  </button>
                )}
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, avail)}
                step={1}
                disabled={avail === 0}
                value={avail === 0 ? 0 : val}
                onChange={(e) => setClassCount(cls, Number(e.target.value))}
                aria-label={`${def.name} count`}
                className="w-full h-1.5 rounded-lg appearance-none bg-[#0a0f18] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                style={{
                  accentColor: accentHex,
                  opacity: allowedCap === 0 && val === 0 ? 0.45 : undefined,
                }}
              />
            </div>
          );
        })}
      </div>

      {totalAvailable === 0 && (
        <p className="text-[10px] text-amber-300/90 leading-snug">
          Castle garrison is empty.{' '}
          <button
            type="button"
            onClick={onTrainClick}
            className="underline hover:text-amber-200 cursor-pointer"
          >
            Train more
          </button>{' '}
          at your Citadel or Barracks.
        </p>
      )}
    </div>
  );
}

export function InspectorPanel({
  sel,
  snap,
  engine,
  bookmarks = [],
  onToggleBookmark,
  onShareToChat,
  onOpenTroopPreview,
  onOpenModal,
}: InspectorPanelProps) {
  const [counts, setCounts] = useState<TroopCounts>({ magar: 0, limbu: 0, thakuri: 0 });
  const [now, setNow] = useState(() => Date.now());
  const targetKey = sel ? `${sel.kind}:${sel.id}` : '';

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Pre-fill available idle troops up to marchLimit when switching targets
  useEffect(() => {
    if (sel && (sel.kind === 'monster' || sel.kind === 'resource' || sel.kind === 'world_landmark')) {
      setCounts(buildInitialCounts(snap.availableTroops, snap.marchLimit));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  // Keep slider values clamped if idle troop counts shrink dynamically
  useEffect(() => {
    if (!sel || (sel.kind !== 'monster' && sel.kind !== 'resource' && sel.kind !== 'world_landmark')) return;
    setCounts((prev) => {
      let rem = snap.marchLimit;
      const next: TroopCounts = { magar: 0, limbu: 0, thakuri: 0 };
      let changed = false;
      for (const k of TROOP_ORDER) {
        const clamped = Math.max(0, Math.min(prev[k], snap.availableTroops[k] || 0, rem));
        next[k] = clamped;
        rem -= clamped;
        if (clamped !== prev[k]) changed = true;
      }
      return changed ? next : prev;
    });
  }, [sel, snap.availableTroops, snap.marchLimit]);

  if (!sel) return null;
  if (sel.kind === 'kingdom_landmark' || sel.kind === 'kingdom_plot') {
    return <KingdomPanel sel={sel} snap={snap} engine={engine} onOpenModal={onOpenModal} />;
  }

  const pct = sel.maxHp > 0 ? Math.max(0, Math.min(100, (sel.hp / sel.maxHp) * 100)) : 0;
  const isFriendly =
    sel.kind === 'troop' ||
    (sel.kind === 'building' && !sel.isEnemy) ||
    (sel.kind === 'world_landmark' && sel.owner === 'player');
  const totalSelected = counts.magar + counts.limbu + counts.thakuri;

  // Dispatch summaries
  const totalAttackPower =
    counts.magar * TROOP_TYPES.magar.attack +
    counts.limbu * TROOP_TYPES.limbu.attack +
    counts.thakuri * TROOP_TYPES.thakuri.attack;
  const totalCarryCap =
    counts.magar * TROOP_TYPES.magar.carryCapacity +
    counts.limbu * TROOP_TYPES.limbu.carryCapacity +
    counts.thakuri * TROOP_TYPES.thakuri.carryCapacity;
  const totalGatherRate =
    counts.magar * TROOP_TYPES.magar.gatherRate +
    counts.limbu * TROOP_TYPES.limbu.gatherRate +
    counts.thakuri * TROOP_TYPES.thakuri.gatherRate;

  const resMeta = sel.resType ? RES_META[sel.resType] : null;
  const rewardText = sel.reward
    ? (Object.entries(sel.reward) as Array<[ResourceKey, number]>)
        .map(([k, v]) => `+${v} ${RES_META[k].label}`)
        .join(' · ')
    : '';

  const bookmarkKind: BookmarkKind | null =
    sel.tx !== undefined && sel.ty !== undefined
      ? sel.kind === 'monster'
        ? 'monster'
        : sel.kind === 'building'
          ? 'building'
          : sel.kind === 'resource'
            ? 'resource'
            : sel.kind === 'world_landmark'
              ? 'shrine'
              : null
      : null;
  const bookmarked =
    bookmarkKind !== null && sel.tx !== undefined && sel.ty !== undefined
      ? isLocationBookmarked(bookmarks, bookmarkKind, sel.tx, sel.ty)
      : false;

  return (
    <section className="fixed left-[60px] bottom-[56px] z-20 w-[264px] max-w-[calc(100vw-72px)] max-h-[calc(100dvh-160px)] overflow-y-auto hud-surface rounded-lg p-3 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#ffe49c] leading-tight truncate font-display flex items-center gap-1.5">
            {(sel.kind === 'monster' || sel.kind === 'resource') && sel.level !== undefined && (
              <span className="font-mono-num text-[10px] font-bold text-[#140c07] bg-[#f7d272] px-1.5 py-0.5 rounded shrink-0">
                Lv.{sel.level}
              </span>
            )}
            <span className="truncate">{sel.name}</span>
          </h3>
          <p className="text-[11px] text-slate-400 font-mono-num mt-0.5 leading-snug">
            {sel.subtitle.replace(/\((\d+),\s*(\d+)\)/g, '($1,\u00A0$2)')}
          </p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {onToggleBookmark && bookmarkKind && sel.tx !== undefined && sel.ty !== undefined && (
            <button
              type="button"
              onClick={() =>
                onToggleBookmark(
                  bookmarkKind,
                  sel.name,
                  sel.tx!,
                  sel.ty!,
                  sel.colorHex,
                )
              }
              className={`p-1 rounded cursor-pointer transition-colors ${
                bookmarked
                  ? 'text-[#facc15] bg-[#2f2511]'
                  : 'text-slate-400 hover:text-[#fde68a]'
              }`}
              title={bookmarked ? 'Remove bookmark' : `Bookmark ${bookmarkKind}`}
              aria-label={bookmarked ? 'Remove bookmark' : 'Save bookmark'}
              aria-pressed={bookmarked}
            >
              {bookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => engine.clearSelection()}
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer shrink-0"
            aria-label="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Health / Remaining Yield Bar */}
      <div>
        <div className="flex justify-between text-[11px] font-mono-num mb-1">
          <span className="text-slate-300">
            {sel.kind === 'resource' ? 'Remaining Yield' : 'Health'}
          </span>
          <span className="text-slate-200">
            {sel.kind === 'resource'
              ? `${sel.remaining ?? Math.ceil(sel.hp)} / ${sel.maxAmt ?? sel.maxHp}`
              : `${Math.ceil(sel.hp)} / ${sel.maxHp}`}
          </span>
        </div>
        <div className="w-full h-2 rounded bg-[#0a0f18] border border-white/10 overflow-hidden">
          <div
            className="h-full transition-all duration-150"
            style={{
              width: `${pct}%`,
              background:
                sel.kind === 'resource'
                  ? resMeta?.color || '#34d399'
                  : isFriendly
                    ? 'linear-gradient(90deg, #10b981, #5eead4)'
                    : 'linear-gradient(90deg, #dc2626, #f59e0b)',
            }}
          />
        </div>
        {(sel.kind === 'resource' || sel.kind === 'monster') && (
          <div className="grid grid-cols-3 gap-1 mt-1.5 text-[10px] font-mono-num text-center bg-[#0a101b]/90 border border-white/10 rounded px-1.5 py-1">
            <div>
              <div className="text-[8.5px] text-slate-400">Distance</div>
              <div className="text-[#f7ebd1] font-bold">
                {(sel.distanceKm ?? 0).toFixed(1)} km
              </div>
            </div>
            <div className="border-x border-white/10">
              <div className="text-[8.5px] text-slate-400">March ETA</div>
              <div className="text-[#5eead4] font-bold">
                {formatCompactDuration(sel.etaSec ?? 0)}
              </div>
            </div>
            <div>
              <div className="text-[8.5px] text-slate-400">
                {sel.kind === 'resource' ? 'Mine Limit' : 'Battle Pace'}
              </div>
              <div className={sel.kind === 'resource' ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                {sel.kind === 'resource'
                  ? formatCompactDuration(
                      sel.finishSec ??
                        estimateMiningFinishSec(
                          sel.remaining ?? sel.hp,
                          totalGatherRate > 0 ? totalGatherRate : 75,
                        ),
                    )
                  : `${formatCompactDuration(sel.finishSec ?? 18)}`}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Monster Dispatch Panel */}
      {sel.kind === 'monster' && (
        <>
          {sel.monsterType && (
            <div className="rounded border border-amber-400/25 bg-amber-950/30 px-2 py-1.5 text-[10px] leading-snug text-amber-100">
              <span className="font-semibold text-amber-300">Battle tell:</span>{' '}
              {sel.monsterType === 'dragon' ? 'Watch the dragon prepare its fiery strike.' :
                sel.monsterType === 'golem' || sel.monsterType === 'yeti' ? 'Heavy windup before a powerful blow.' :
                'Watch for its windup before each strike.'}{' '}
              Orange ground ring marks a committed attack ({MONSTER_WINDUP[sel.monsterType].toFixed(2)}s). Recall to disengage.
            </div>
          )}
          {rewardText && (
            <div className="flex items-center justify-between text-[10px] gap-2">
              <span className="text-slate-400">Victory Spoils</span>
              <span className="font-mono-num text-[#ffe49c] truncate">{rewardText}</span>
            </div>
          )}

          {(sel.activeUnits ?? 0) > 0 && (
            <div className="flex items-center justify-between text-[10px] bg-red-950/40 border border-red-400/25 rounded px-2 py-1">
              <span className="text-red-200 font-mono-num">
                {sel.activeUnits} troop{sel.activeUnits === 1 ? '' : 's'} marching / engaging
              </span>
              <button
                type="button"
                onClick={() => engine.cancelOrdersForMonster(sel.id)}
                className="text-red-300 hover:text-white font-semibold cursor-pointer whitespace-nowrap ml-2"
              >
                Recall
              </button>
            </div>
          )}

          <TroopSliders
            counts={counts}
            available={snap.availableTroops}
            marchLimit={snap.marchLimit}
            accentHex="#ef4444"
            onChange={setCounts}
            onTrainClick={() => engine.focusTrainingBuilding()}
          />

          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
            <span>Squad ATK: {totalAttackPower}</span>
            <span>{totalSelected} Selected</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={totalSelected === 0}
              onClick={() => {
                const sent = engine.dispatchAttackMonster(sel.id, counts);
                if (sent > 0) engine.clearSelection();
              }}
              className="flex-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#b91c1c] hover:bg-[#dc2626] disabled:bg-[#3f1d1d] disabled:text-slate-400 text-white border border-red-300/45 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Attack</span>
            </button>
            <button
              type="button"
              onClick={() => engine.clearSelection()}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#182234] hover:bg-[#22314a] text-slate-200 border border-white/15 cursor-pointer whitespace-nowrap transition-colors"
            >
              Cancel
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => engine.strikeSelected()}
              className="flex-1 px-2.5 py-1 rounded text-[10px] font-medium bg-[#3b1c1c]/80 hover:bg-[#5c2525] text-red-200 border border-red-400/25 cursor-pointer whitespace-nowrap transition-colors"
            >
              Lightning Strike (-42 HP)
            </button>
            {onShareToChat && sel.tx !== undefined && sel.ty !== undefined && (
              <button
                type="button"
                onClick={() =>
                  onShareToChat(
                    `Rally needed on ${sel.name} at (${sel.tx}, ${sel.ty})!`,
                    { x: sel.tx!, y: sel.ty!, label: sel.name },
                    'alliance',
                  )
                }
                className="px-2 py-1 rounded text-[10px] font-medium bg-[#1a2840] hover:bg-[#243859] text-sky-200 border border-sky-400/35 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                title="Share monster coordinates in Alliance chat"
              >
                <Megaphone className="w-3 h-3" />
                <span>Share</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* World Landmark (Shrine C/B/A & Imperial Congress) Inspector */}
      {sel.kind === 'world_landmark' && sel.worldLandmarkId && (() => {
        const isOwned = sel.owner === 'player';
        const tributeReadyAt = (sel.lastTributeAt ?? 0) + 30_000;
        const tributeRemSec = Math.max(0, Math.ceil((tributeReadyAt - now) / 1000));
        const tierColor = sel.colorHex || '#38bdf8';
        return (
          <>
            <div className="flex items-center justify-between gap-2 text-[11px] bg-[#0a101b] border border-white/10 rounded-md px-2.5 py-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/30"
                  style={{ background: tierColor }}
                />
                <span className="font-semibold text-slate-100 truncate">
                  {sel.shrineTier === 'congress' ? 'Imperial Seat' : `Tier ${sel.shrineTier} Shrine`}
                </span>
              </div>
              <span
                className="font-mono-num text-[10px] font-semibold shrink-0"
                style={{ color: isOwned ? '#5eead4' : '#fde68a' }}
              >
                {isOwned ? `Held [${sel.ownerTag || 'HML'}]` : sel.ownerTag ? `[${sel.ownerTag}]` : 'Neutral'}
              </span>
            </div>

            {sel.desc && (
              <p className="text-[11px] text-slate-300 leading-snug">{sel.desc}</p>
            )}

            <div className="grid grid-cols-3 gap-1 text-center bg-[#0b111d] border border-white/10 rounded-md p-1.5 font-mono-num text-[10px]">
              <div>
                <div className="text-slate-400">Prod</div>
                <div className="text-[#8fd16f] font-semibold">+{sel.rateBonusPct ?? 0}%</div>
              </div>
              <div>
                <div className="text-slate-400">ATK</div>
                <div className="text-[#fca5a5] font-semibold">+{sel.atkBonusPct ?? 0}%</div>
              </div>
              <div>
                <div className="text-slate-400">Power</div>
                <div className="text-[#fde68a] font-semibold">+{sel.powerBonus ?? 0}</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] gap-2">
              <span className="text-slate-400">{isOwned ? 'Tribute Yield' : 'Capture Spoils'}</span>
              <span className="font-mono-num text-[#ffe49c]">
                {isOwned
                  ? `+${sel.tributeGold ?? 0} G · +${sel.tributeCrystal ?? 0} C`
                  : `+${sel.captureRewardGold ?? 0} G · +${sel.captureRewardCrystal ?? 0} C`}
              </span>
            </div>

            {isOwned ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={tributeRemSec > 0}
                  onClick={() => engine.claimLandmarkTribute(sel.worldLandmarkId!)}
                  className="flex-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#9c7227] hover:bg-[#b58732] disabled:bg-[#2a2317] disabled:text-slate-400 text-white border border-[#e7c275]/60 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>{tributeRemSec > 0 ? `Tribute (${tributeRemSec}s)` : 'Claim Tribute'}</span>
                </button>
                {onShareToChat && sel.tx !== undefined && sel.ty !== undefined && (
                  <button
                    type="button"
                    onClick={() =>
                      onShareToChat(
                        `We hold ${sel.name} at (${sel.tx}, ${sel.ty})! +${sel.rateBonusPct ?? 0}% Prod, +${sel.atkBonusPct ?? 0}% ATK.`,
                        { x: sel.tx!, y: sel.ty!, label: sel.name },
                        'alliance',
                      )
                    }
                    className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#182234] hover:bg-[#22314a] text-sky-200 border border-sky-400/35 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                    title="Share status in Alliance chat"
                    aria-label="Share landmark coordinates"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <TroopSliders
                  counts={counts}
                  available={snap.availableTroops}
                  marchLimit={snap.marchLimit}
                  accentHex={tierColor}
                  onChange={setCounts}
                  onTrainClick={() => engine.focusTrainingBuilding()}
                />

                <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
                  <span>Squad ATK: {totalAttackPower}</span>
                  <span>{totalSelected} Selected</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={totalSelected === 0}
                    onClick={() => {
                      const sent = engine.dispatchAttackLandmark(sel.worldLandmarkId!, counts);
                      if (sent > 0) engine.clearSelection();
                    }}
                    className="flex-1 px-3 py-1.5 rounded-md text-xs font-semibold text-white border flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors disabled:bg-[#1f2937] disabled:text-slate-400 disabled:border-white/10"
                    style={
                      totalSelected > 0
                        ? {
                            background: sel.shrineTier === 'congress' ? '#a16207' : tierColor === '#ef4444' ? '#b91c1c' : tierColor === '#a855f7' ? '#7e22ce' : '#0369a1',
                            borderColor: tierColor,
                          }
                        : undefined
                    }
                  >
                    {sel.shrineTier === 'congress' ? <Crown className="w-3.5 h-3.5" /> : <Swords className="w-3.5 h-3.5" />}
                    <span>Capture</span>
                  </button>
                  {onShareToChat && sel.tx !== undefined && sel.ty !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        onShareToChat(
                          `Rally on ${sel.name} at (${sel.tx}, ${sel.ty})! Capture for +${sel.rateBonusPct ?? 0}% Prod & +${sel.atkBonusPct ?? 0}% ATK.`,
                          { x: sel.tx!, y: sel.ty!, label: sel.name },
                          'alliance',
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#1a2840] hover:bg-[#243859] text-sky-200 border border-sky-400/35 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                      title="Broadcast rally to Alliance chat"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Rally</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        );
      })()}

      {/* Resource Mining Panel */}
      {sel.kind === 'resource' && (
        <>
          {(sel.activeUnits ?? 0) > 0 && (
            <div className="flex items-center justify-between text-[10px] bg-emerald-950/45 border border-emerald-400/25 rounded px-2 py-1">
              <span className="text-emerald-200 font-mono-num">
                {sel.activeUnits} miner{sel.activeUnits === 1 ? '' : 's'} en route / mining
              </span>
              <button
                type="button"
                onClick={() => {
                  if (sel.tx !== undefined && sel.ty !== undefined) {
                    engine.cancelOrdersForResource(sel.tx, sel.ty);
                  }
                }}
                className="text-emerald-300 hover:text-white font-semibold cursor-pointer whitespace-nowrap ml-2"
              >
                Recall
              </button>
            </div>
          )}

          <TroopSliders
            counts={counts}
            available={snap.availableTroops}
            marchLimit={snap.marchLimit}
            accentHex="#10b981"
            onChange={setCounts}
            onTrainClick={() => engine.focusTrainingBuilding()}
          />

          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
            <span>Carry Cap: {totalCarryCap}</span>
            <span>Rate: {totalGatherRate.toFixed(1)}/s</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={totalSelected === 0}
              onClick={() => {
                if (sel.tx !== undefined && sel.ty !== undefined) {
                  const sent = engine.dispatchMineResource(sel.tx, sel.ty, counts);
                  if (sent > 0) engine.clearSelection();
                }
              }}
              className="flex-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#047857] hover:bg-[#059669] disabled:bg-[#173028] disabled:text-slate-400 text-white border border-emerald-300/45 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors"
            >
              <Pickaxe className="w-3.5 h-3.5" />
              <span>Mine</span>
            </button>
            <button
              type="button"
              onClick={() => engine.clearSelection()}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#182234] hover:bg-[#22314a] text-slate-200 border border-white/15 cursor-pointer whitespace-nowrap transition-colors"
            >
              Cancel
            </button>
          </div>
        </>
      )}

      {/* Building Inspector */}
      {sel.kind === 'building' && sel.desc && (
        <p className="text-[11px] text-slate-300 leading-relaxed">{sel.desc}</p>
      )}

      {/* Castle Garrison Summary on friendly Citadel & Barracks */}
      {sel.kind === 'building' && sel.canTrain && (() => {
        const capPct = snap.garrisonCapacity > 0
          ? Math.min(100, (snap.troopCount / snap.garrisonCapacity) * 100)
          : 100;
        const isFull = snap.troopCount >= snap.garrisonCapacity;
        return (
          <div className="bg-[#0a101b] border border-[#d6b26a]/25 rounded-md p-2 flex flex-col gap-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#ffe49c] font-semibold">Garrison Capacity</span>
              <span className={`font-mono-num ${isFull ? 'text-amber-300' : 'text-slate-200'}`}>
                {snap.troopCount} / {snap.garrisonCapacity}{isFull ? ' · Full' : ''}
              </span>
            </div>
            <div className="w-full h-1.5 rounded bg-[#050910] border border-white/10 overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${capPct}%`,
                  background: isFull
                    ? 'linear-gradient(90deg, #d97706, #fbbf24)'
                    : 'linear-gradient(90deg, #10b981, #5eead4)',
                }}
              />
            </div>
            <div className="flex items-center justify-between font-mono-num text-slate-300">
              <span>Magar {snap.garrison.magar}</span>
              <span>·</span>
              <span>Limbu {snap.garrison.limbu}</span>
              <span>·</span>
              <span>Thakuri {snap.garrison.thakuri}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400 font-mono-num pt-1 border-t border-white/10">
              <span>Deployed: {snap.deployedCount + snap.queuedCount}</span>
              <span>March Cap: {snap.marchLimit}</span>
            </div>
          </div>
        );
      })()}

      {/* Troop Inspector */}
      {sel.kind === 'troop' && (
        <div className="text-[11px] text-slate-300 flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-slate-400">Status</span>
            <span className="text-[#5eead4] font-medium">{sel.troopState}</span>
          </div>
          <div className="flex justify-between font-mono-num">
            <span className="text-slate-400">Carry Load</span>
            <span>
              {sel.carryAmount ?? 0} / {sel.carryCap ?? 0}
              {sel.carryType ? ` ${sel.carryType}` : ''}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Right-click ground to march, resource to mine, or monster to attack.
          </p>
        </div>
      )}

      {/* Next-level Citadel capacity preview */}
      {sel.kind === 'building' && !sel.isEnemy && sel.nextMarchLimit !== undefined && sel.nextGarrisonCap !== undefined && (
        <p className="text-[10px] text-slate-300 font-mono-num leading-snug">
          Next Lv.{(sel.level || 1) + 1}: March {sel.nextMarchLimit} (+50) · Cap {sel.nextGarrisonCap} (+150)
        </p>
      )}

      {/* Active upgrade progress bar on World buildings */}
      {sel.kind === 'building' && !sel.isEnemy && sel.upgradeEndsAt && sel.upgradeDurationSec ? (() => {
        const totalMs = sel.upgradeDurationSec * 1000;
        const remMs = Math.max(0, sel.upgradeEndsAt - now);
        const pct = Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100));
        const upJob = snap.upgradeJobs.find(
          (j) => (j.kind === 'world_building' || j.kind === 'kingdom_castle') && j.targetId === sel.id,
        );
        const speedCost = getSpeedUpCrystalCost(remMs);
        return (
          <div className="bg-[#0a101b] border border-amber-400/35 rounded-md p-2 flex flex-col gap-1">
            <div className="flex justify-between text-[10px] font-mono-num">
              <span className="text-amber-200">Upgrading to Lv.{(sel.level || 1) + 1}</span>
              <span className="text-[#ffe49c]">{Math.ceil(remMs / 1000)}s</span>
            </div>
            <div className="w-full h-1.5 rounded bg-[#05080f] overflow-hidden">
              <div
                className="h-full transition-all duration-200"
                style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #d97706, #fde047)' }}
              />
            </div>
            {upJob && (
              <div className="flex justify-end pt-0.5">
                <button
                  type="button"
                  disabled={snap.res.crystal < speedCost}
                  onClick={() => engine.speedUpUpgradeJob(upJob.id)}
                  className="px-2 py-0.5 rounded bg-cyan-900/60 hover:bg-cyan-800/80 disabled:bg-[#111722] disabled:text-slate-500 border border-cyan-400/40 disabled:border-white/10 text-[10px] font-semibold text-cyan-200 cursor-pointer disabled:cursor-not-allowed"
                >
                  Speed Up ({speedCost} C)
                </button>
              </div>
            )}
          </div>
        );
      })() : null}

      {/* Building & Troop Actions */}
      {(sel.kind === 'building' || sel.kind === 'troop') && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {sel.kind === 'building' && !sel.isEnemy && (
            <>
              <button
                type="button"
                disabled={!!sel.upgradeEndsAt}
                onClick={() => engine.upgradeSelected()}
                className="flex-1 min-w-[100px] px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#9c7227] hover:bg-[#b58732] disabled:bg-[#2a2317] disabled:text-slate-400 text-white border border-[#e7c275]/60 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {sel.upgradeEndsAt
                  ? 'Upgrading...'
                  : `Upgrade (${35 * (sel.level || 1)} G · ${getUpgradeDurationSec(sel.level || 1)}s)`}
              </button>
              {sel.hp < sel.maxHp && (
                <button
                  type="button"
                  onClick={() => engine.repairSelected()}
                  className="flex-1 min-w-[90px] px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#254d78] hover:bg-[#2f6096] text-white border border-sky-300/40 cursor-pointer whitespace-nowrap"
                >
                  Repair (10 S)
                </button>
              )}
              {isProtectedBuildingType(sel.buildingType) ? (
                <span
                  className="px-2.5 py-1.5 rounded-md text-[10.5px] font-medium bg-[#2b1f13] text-[#e8c87e] border border-[#d6a244]/40 flex items-center gap-1 whitespace-nowrap"
                  title="Citadels, Shrines, and the Imperial Congress cannot be demolished."
                >
                  <Shield className="w-3 h-3 text-[#f7d272]" />
                  <span>Protected</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => engine.demolishSelected()}
                  className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold ornate-btn-danger cursor-pointer whitespace-nowrap"
                >
                  Demolish
                </button>
              )}
            </>
          )}

          {sel.kind === 'building' && sel.canTrain && (() => {
            const isFull = snap.troopCount >= snap.garrisonCapacity;
            return (
              <div className="w-full pt-1.5 border-t border-white/10 flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">Train into Garrison</span>
                  {snap.trainingQueue.length > 0 ? (
                    <span className="text-[#93c5fd] font-mono-num">
                      {snap.trainingQueue.length} training ({Math.max(0, Math.ceil((snap.trainingQueue[0].endsAt - now) / 1000))}s)
                    </span>
                  ) : isFull ? (
                    <span className="text-amber-300 font-medium">Upgrade Citadel</span>
                  ) : null}
                </div>
                {onOpenModal && (
                  <button
                    type="button"
                    onClick={() => onOpenModal('barracks')}
                    className="ornate-btn-gold w-full py-1.5 rounded-md text-[11px] font-bold cursor-pointer mb-0.5"
                  >
                    Open Full Barracks (Lv. 1–5)
                  </button>
                )}
                {TROOP_ORDER.map((tKey) => {
                  const td = TROOP_TYPES[tKey];
                  return (
                    <div key={tKey} className="flex items-stretch gap-1">
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => engine.trainTroop(tKey)}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md text-left bg-[#162033] hover:bg-[#1e2d47] disabled:bg-[#121824] disabled:text-slate-500 border border-white/10 hover:border-[#f0ca75]/60 disabled:border-white/5 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <span className="text-[11px] font-semibold truncate">{td.name}</span>
                        <span className="text-[10px] font-mono-num whitespace-nowrap shrink-0 text-[#5eead4]">
                          {isFull ? 'Cap Full' : `${TROOP_TRAIN_SECONDS[tKey]}s · ${formatCost(td.cost)}`}
                        </span>
                      </button>
                      {onOpenTroopPreview && (
                        <button
                          type="button"
                          onClick={() => onOpenTroopPreview(tKey)}
                          aria-label={`Preview 3D ${td.name}`}
                          title={`Preview 3D ${td.name} & animations`}
                          className="px-2 rounded-md bg-[#23190f] hover:bg-[#342415] border border-[#e7c275]/45 text-[#ffe49c] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                        >
                          <Box className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {sel.kind === 'building' && sel.isEnemy && (
            <button
              type="button"
              onClick={() => engine.strikeSelected()}
              className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#8f2424] hover:bg-[#ad2d2d] text-white border border-red-300/45 cursor-pointer"
            >
              Strike Citadel (-55 HP)
            </button>
          )}

          {sel.kind === 'troop' && (
            <div className="w-full flex gap-1.5">
              <button
                type="button"
                onClick={() => engine.commandReturnSelected()}
                className="flex-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#254d78] hover:bg-[#2f6096] text-white border border-sky-300/40 cursor-pointer"
              >
                Return Inside Castle
              </button>
              {onOpenTroopPreview && (() => {
                const lower = sel.name.toLowerCase();
                const detected: TroopType = lower.includes('limbu')
                  ? 'limbu'
                  : lower.includes('thakuri')
                    ? 'thakuri'
                    : 'magar';
                return (
                  <button
                    type="button"
                    onClick={() => onOpenTroopPreview(detected)}
                    aria-label={`Preview 3D ${sel.name}`}
                    title={`Preview 3D ${sel.name} & animations`}
                    className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#23190f] hover:bg-[#342415] border border-[#e7c275]/55 text-[#ffe49c] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>3D</span>
                  </button>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
