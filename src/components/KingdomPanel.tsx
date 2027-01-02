import { KingdomBuildingArt } from './KingdomBuildingArt';
import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Castle,
  Compass,
  Droplets,
  FlaskConical,
  Gift,
  HeartPulse,
  Lock,
  Shield,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react';
import { RealmEngine } from '../game/engine';
import { formatShieldDuration, isShieldActive } from '../game/worldSearch';
import {
  GameSnapshot,
  KINGDOM_LANDMARKS,
  KINGDOM_PLOT_BUILDINGS,
  RESEARCH_DEFS,
  RES_META,
  ResourceKey,
  SelectedSnapshot,
  TRADE_OFFERS,
  TROOP_TRAIN_SECONDS,
  TROOP_TYPES,
  TroopType,
  formatCost,
  getSpeedUpCrystalCost,
  getUpgradeDurationSec,
} from '../game/types';

const TROOP_ORDER: TroopType[] = ['magar', 'limbu', 'thakuri'];

export type BuildingModalId = 'research' | 'storage' | 'shop' | 'summon' | 'barracks' | 'profile' | 'alliance';

interface KingdomPanelProps {
  sel: SelectedSnapshot;
  snap: GameSnapshot;
  engine: RealmEngine;
  onOpenModal?: (modal: BuildingModalId) => void;
}

function fmtSecs(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${rem}s`;
  }
  return `${s}s`;
}

export function KingdomPanel({ sel, snap, engine, onOpenModal }: KingdomPanelProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  const k = snap.kingdom;
  const canAfford = (cost?: Partial<Record<ResourceKey, number>>) =>
    !cost ||
    (Object.entries(cost) as Array<[ResourceKey, number]>).every(
      ([rk, v]) => (snap.res[rk] || 0) >= v,
    );

  const renderLandmarkIcon = () => {
    switch (sel.landmarkId) {
      case 'castle':
        return <Castle className="w-4 h-4 text-[#f7d06b] shrink-0" />;
      case 'research_lab':
        return <FlaskConical className="w-4 h-4 text-[#5ce1e6] shrink-0" />;
      case 'summon_house':
        return <Gift className="w-4 h-4 text-[#f7d06b] shrink-0" />;
      case 'hospital':
        return <HeartPulse className="w-4 h-4 text-[#6ee7b7] shrink-0" />;
      case 'alliance_hall':
        return <Shield className="w-4 h-4 text-[#7dd3fc] shrink-0" />;
      case 'fountain':
        return <Droplets className="w-4 h-4 text-[#38bdf8] shrink-0" />;
      case 'storage_house':
        return <Warehouse className="w-4 h-4 text-[#fbbf24] shrink-0" />;
      case 'caravan_shop':
        return <ArrowLeftRight className="w-4 h-4 text-[#f4a261] shrink-0" />;
      case 'bell_tower':
        return <Bell className="w-4 h-4 text-[#fde68a] shrink-0" />;
      case 'main_gate':
        return <Compass className="w-4 h-4 text-[#5eead4] shrink-0" />;
      default:
        return null;
    }
  };

  if (sel.kind === 'kingdom_plot') {
    const slotId = sel.slotId ?? 1;
    const plot = k.plots.find((p) => p.slotId === slotId);
    const unlocked = !!sel.slotUnlocked;
    const unlockLevel = sel.slotUnlockLevel ?? 1;
    const builtType = plot?.buildingType ?? null;
    const builtDef = builtType
      ? KINGDOM_PLOT_BUILDINGS.find((b) => b.type === builtType)
      : null;

    return (
      <section className="fixed left-14 bottom-[116px] sm:left-3 sm:bottom-[64px] z-20 w-[292px] max-w-[calc(100vw-68px)] sm:max-w-[calc(100vw-24px)] max-h-[calc(100vh-280px)] sm:max-h-none overflow-y-auto hud-surface rounded-lg p-3 flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#ffe49c] leading-tight truncate font-display">
              {sel.name}
            </h3>
            <p className="text-[11px] text-slate-400 font-mono-num mt-0.5 truncate">
              {sel.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => engine.clearSelection()}
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer shrink-0"
            aria-label="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 border-t border-white/10 pt-1.5">
          <span>Plots Unlocked: {k.unlockedPlots} / {k.totalPlots}</span>
          <span>Built: {k.builtPlots}</span>
        </div>

        {!unlocked && (
          <div className="flex flex-col gap-2 bg-[#0a101b] border border-amber-400/25 rounded-md p-2.5">
            <div className="flex items-center gap-2 text-xs text-amber-200 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Unlocks at Castle Lv.{unlockLevel}</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Your Royal Castle is currently Lv.{snap.citadelLevel}. Upgrading unlocks 3 additional courtyard plots per level.
            </p>
            <button
              type="button"
              onClick={() => engine.focusKingdomLandmark('castle')}
              className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#9c7227] hover:bg-[#b58732] text-white border border-[#e7c275]/60 cursor-pointer"
            >
              Go to Royal Castle
            </button>
          </div>
        )}

        {unlocked && !builtType && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[10px] text-slate-300 font-medium">Choose Structure to Construct</p>
            {KINGDOM_PLOT_BUILDINGS.map((b) => {
              const ok = canAfford(b.cost);
              return (
                <button
                  key={b.type}
                  type="button"
                  disabled={!ok}
                  onClick={() => engine.buildOnKingdomPlot(slotId, b.type)}
                  className="w-full px-2.5 py-1.5 rounded-md text-left bg-[#141e30] hover:bg-[#1e2c45] disabled:bg-[#0f1520] disabled:text-slate-500 border border-white/10 hover:border-[#f0ca75]/60 disabled:border-white/5 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate">
                      {b.name}
                    </div>
                    <div className="text-[10px] text-[#8fd16f] font-mono-num">
                      {b.rateLabel}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-num text-slate-300 whitespace-nowrap shrink-0">
                    {formatCost(b.cost)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {unlocked && builtType && builtDef && plot && (
          <div className="flex flex-col gap-2">
            <div className="bg-[#0a101b] border border-white/10 rounded-md p-2 text-[11px] flex items-center justify-between">
              <span className="text-slate-300">Current Output</span>
              <span className="font-mono-num text-[#8fd16f]">
                {builtType === 'barracks'
                  ? `+${plot.level} garrison trained`
                  : builtType === 'crystal_tower'
                    ? `+${plot.level * 9}% Def · +${plot.level * 120} Pwr`
                    : builtType === 'arcane_tower'
                      ? `+${plot.level * 14}% Def · +${plot.level * 180} Pwr`
                      : `${(
                          (Object.values(builtDef.rate)[0] || 0) *
                          (1 + (plot.level - 1) * 0.65) *
                          (1 + k.research.harvest * 0.15)
                        ).toFixed(1)}/s`}
              </span>
            </div>
            {sel.upgradeEndsAt && sel.upgradeDurationSec ? (() => {
              const totalMs = sel.upgradeDurationSec * 1000;
              const remMs = Math.max(0, sel.upgradeEndsAt - now);
              const pct = Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100));
              const upJob = snap.upgradeJobs.find((j) => j.kind === 'kingdom_plot' && j.targetId === slotId);
              const speedCost = getSpeedUpCrystalCost(remMs);
              return (
                <div className="bg-[#0a101b] border border-amber-400/30 rounded-md p-2 flex flex-col gap-1">
                  <div className="flex justify-between text-[10px] font-mono-num">
                    <span className="text-amber-200">Upgrading to Lv.{plot.level + 1}</span>
                    <span className="text-[#ffe49c]">{fmtSecs(remMs)}</span>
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
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!!sel.upgradeEndsAt || snap.res.gold < 30 * plot.level}
                onClick={() => engine.upgradeKingdomPlot(slotId)}
                className="flex-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#9c7227] hover:bg-[#b58732] disabled:bg-[#2a2317] disabled:text-slate-500 text-white border border-[#e7c275]/60 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {sel.upgradeEndsAt
                  ? 'Upgrading...'
                  : `Upgrade (${30 * plot.level} G · ${getUpgradeDurationSec(plot.level)}s)`}
              </button>
              <button
                type="button"
                onClick={() => engine.demolishKingdomPlot(slotId)}
                className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#6e2424] hover:bg-[#8a2e2e] text-white border border-red-300/35 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
            {builtType === 'barracks' && <KingdomBuildingArt id="barracks" className="h-24" level={plot.level}/>}
            {builtType === 'barracks' && onOpenModal && (
              <button
                type="button"
                onClick={() => onOpenModal('barracks')}
                className="ornate-btn-gold w-full py-1.5 rounded-md text-[11px] font-bold cursor-pointer"
              >
                Open Full Barracks
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  // Landmark panel
  const freeReady = now >= k.nextFreeSummonAt;
  const tributeReady = now >= k.nextTributeAt;
  const bellReady = now >= k.bellCooldownUntil;
  const bellBuffActive = now < k.bellBuffUntil;
  const rallyActive = now < k.rallyBuffUntil;
  const healFood = Math.max(5, k.woundedTotal * 2);
  const healGold = Math.max(5, k.woundedTotal * 1);

  return (
    <section className="royal-landmark-panel fixed left-14 bottom-[116px] sm:left-3 sm:bottom-[68px] z-20 w-[332px] max-w-[calc(100vw-68px)] sm:max-w-[calc(100vw-24px)] hud-surface rounded-lg p-3 flex flex-col gap-2.5 max-h-[calc(100vh-280px)] sm:max-h-[68vh] overflow-y-auto ornate-scroll">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <div className="mt-0.5">{renderLandmarkIcon()}</div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#ffe49c] leading-tight truncate font-display">
              {sel.name}
            </h3>
            <p className="text-[11px] text-slate-400 font-mono-num mt-0.5 truncate">
              {sel.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => engine.clearSelection()}
          className="text-slate-400 hover:text-white p-0.5 cursor-pointer shrink-0"
          aria-label="Close panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {sel.landmarkId && <KingdomBuildingArt id={sel.landmarkId} className="royal-inspector-art h-32" level={sel.landmarkId==='castle'?snap.citadelLevel:undefined}/>}
      {sel.desc && <p className="text-[11px] text-[#e9d8b9] leading-relaxed">{sel.desc}</p>}

      {onOpenModal && (sel.landmarkId === 'research_lab' || sel.landmarkId === 'storage_house' || sel.landmarkId === 'caravan_shop' || sel.landmarkId === 'summon_house') && (
        <button
          type="button"
          onClick={() => {
            if (sel.landmarkId === 'research_lab') onOpenModal('research');
            else if (sel.landmarkId === 'storage_house') onOpenModal('storage');
            else if (sel.landmarkId === 'caravan_shop') onOpenModal('shop');
            else if (sel.landmarkId === 'summon_house') onOpenModal('summon');
          }}
          className="ornate-btn-gold w-full py-1.5 rounded-lg text-xs font-bold cursor-pointer"
        >
          Open Full {sel.landmarkId === 'caravan_shop' ? 'Carvern Shop' : sel.name}
        </button>
      )}

      {sel.landmarkId && sel.landmarkId !== 'castle' && typeof sel.distanceKm === 'number' && sel.compassLabel && (
        <div className="flex items-center justify-between text-[10px] font-mono-num bg-[#0a101b] border border-white/10 rounded px-2 py-1">
          <span className="text-slate-400">From Royal Castle</span>
          <span className="text-[#5eead4]">
            {sel.compassLabel.replace(' · ', ` ${sel.bearingDeg ?? 0}° · `)}
          </span>
        </div>
      )}

      {sel.landmarkId === 'castle' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <div className="bg-[#0a101b] border border-[#d6b26a]/25 rounded-md p-2 flex flex-col gap-1 text-[10px] font-mono-num">
            <div className="flex justify-between text-slate-200">
              <span>Angle / Facing</span>
              <span className="text-[#ffe49c]">{snap.castleRotationDeg}°</span>
            </div>
            <div className="flex justify-between text-slate-200">
              <span>Garrison</span>
              <span>{snap.troopCount} / {snap.garrisonCapacity}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Magar {snap.garrison.magar}</span>
              <span>Limbu {snap.garrison.limbu}</span>
              <span>Thakuri {snap.garrison.thakuri}</span>
            </div>
            <div className="flex justify-between text-slate-400 pt-1 border-t border-white/10">
              <span>March Cap: {snap.marchLimit}</span>
              <span>Plots: {k.unlockedPlots}/{k.totalPlots}</span>
            </div>
          </div>

          {(() => {
            const sUntil = sel.shieldUntil ?? k.castleShieldUntil ?? 0;
            const sActive = isShieldActive(sUntil, now);
            const sRem = Math.max(0, sUntil - now);
            return (
              <div className="bg-[#0b1918] border border-emerald-400/40 rounded-md p-2 flex flex-col gap-1.5 text-[10px]">
                <div className="flex items-center justify-between font-mono-num">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-200">
                    <Shield className="w-3.5 h-3.5 text-emerald-300" />
                    Castle Barrier Shield
                  </span>
                  <span className={`font-bold ${sActive ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {sActive ? formatShieldDuration(sRem) : 'Unshielded'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { days: 1, cost: 5 },
                    { days: 14, cost: 25 },
                    { days: 28, cost: 45 },
                  ].map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      disabled={snap.res.crystal < opt.cost}
                      onClick={() => engine.activateCastleShield(opt.days, opt.cost)}
                      className="px-1.5 py-1 rounded bg-[#14302c] hover:bg-[#1c443e] disabled:bg-[#111722] disabled:text-slate-500 border border-emerald-400/35 disabled:border-white/10 text-[9.5px] font-mono-num font-semibold text-emerald-100 cursor-pointer disabled:cursor-not-allowed"
                    >
                      +{opt.days}d ({opt.cost}C)
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {sel.upgradeEndsAt && sel.upgradeDurationSec ? (() => {
            const totalMs = sel.upgradeDurationSec * 1000;
            const remMs = Math.max(0, sel.upgradeEndsAt - now);
            const pct = Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100));
            const upJob = snap.upgradeJobs.find(
              (j) => j.kind === 'kingdom_castle' || (j.kind === 'world_building' && j.label.includes('Citadel')),
            );
            const speedCost = getSpeedUpCrystalCost(remMs);
            return (
              <div className="bg-[#0a101b] border border-amber-400/35 rounded-md p-2 flex flex-col gap-1">
                <div className="flex justify-between text-[10px] font-mono-num">
                  <span className="text-amber-200">Upgrading to Lv.{snap.citadelLevel + 1}</span>
                  <span className="text-[#ffe49c]">{fmtSecs(remMs)}</span>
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
          })() : (
            <p className="text-[10px] text-slate-300 font-mono-num">
              Next Lv.{snap.citadelLevel + 1}: March {snap.marchLimit + 50} · Cap {snap.garrisonCapacity + 150} · {getUpgradeDurationSec(snap.citadelLevel)}s
            </p>
          )}

          <button
            type="button"
            disabled={!!sel.upgradeEndsAt || snap.res.gold < 35 * snap.citadelLevel}
            onClick={() => engine.upgradeKingdomCastle()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#9c7227] hover:bg-[#b58732] disabled:bg-[#2a2317] disabled:text-slate-500 text-white border border-[#e7c275]/60 cursor-pointer disabled:cursor-not-allowed"
          >
            {sel.upgradeEndsAt
              ? 'Castle Upgrading...'
              : `Upgrade Castle (${35 * snap.citadelLevel} G · ${getUpgradeDurationSec(snap.citadelLevel)}s)`}
          </button>

          <div className="pt-1.5 border-t border-white/10 flex flex-col gap-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-300 font-medium">Train Troops (Timed)</span>
              <span className="font-mono-num text-[#93c5fd]">{snap.trainingQueue.length} queued</span>
            </div>
            {TROOP_ORDER.map((tKey) => {
              const td = TROOP_TYPES[tKey];
              const isFull = snap.troopCount >= snap.garrisonCapacity;
              return (
                <button
                  key={tKey}
                  type="button"
                  disabled={isFull}
                  onClick={() => engine.trainTroopFromCastle(tKey, 'Royal Castle')}
                  className="w-full px-2.5 py-1.5 rounded-md text-left bg-[#162033] hover:bg-[#1e2d47] disabled:bg-[#121824] disabled:text-slate-500 border border-white/10 hover:border-[#f0ca75]/60 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <span className="text-[11px] font-semibold truncate">{td.name}</span>
                  <span className="text-[10px] font-mono-num whitespace-nowrap shrink-0 text-[#5eead4]">
                    {isFull ? 'Full' : `${TROOP_TRAIN_SECONDS[tKey]}s · ${formatCost(td.cost)}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {sel.landmarkId === 'research_lab' && (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-white/10">
          {RESEARCH_DEFS.map((r) => {
            const cur = k.research[r.id] || 0;
            const maxed = cur >= r.maxLevel;
            const gCost = Math.round(r.baseGold * (cur + 1));
            const cCost = Math.round(r.baseCrystal * (cur + 1));
            const affordable = !maxed && snap.res.gold >= gCost && snap.res.crystal >= cCost;
            return (
              <button
                key={r.id}
                type="button"
                disabled={!affordable}
                onClick={() => engine.upgradeResearch(r.id)}
                className="w-full px-2.5 py-1.5 rounded-md text-left bg-[#131d2e] hover:bg-[#1c2b44] disabled:bg-[#0f1520] disabled:text-slate-500 border border-white/10 hover:border-[#5ce1e6]/50 disabled:border-white/5 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-100 truncate">
                    {r.name} <span className="text-[#5ce1e6] font-mono-num">Lv.{cur}/{r.maxLevel}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">{r.effectLabel}</div>
                </div>
                <span className="text-[10px] font-mono-num text-[#ffe49c] whitespace-nowrap shrink-0">
                  {maxed ? 'Max' : `${gCost} G · ${cCost} C`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {sel.landmarkId === 'summon_house' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          {k.lastSummonText && (
            <div className="bg-[#0a101b] border border-amber-400/25 rounded px-2 py-1.5 text-[10px] font-mono-num text-[#ffe49c]">
              Last pull: {k.lastSummonText}
            </div>
          )}
          <button
            type="button"
            disabled={!freeReady}
            onClick={() => engine.summonTreasure('free')}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#9c7227] hover:bg-[#b58732] disabled:bg-[#1a2232] disabled:text-slate-400 text-white border border-[#e7c275]/60 cursor-pointer disabled:cursor-not-allowed"
          >
            {freeReady ? 'Open Free Reliquary' : `Free Pull in ${fmtSecs(k.nextFreeSummonAt - now)}`}
          </button>
          <button
            type="button"
            disabled={snap.res.crystal < 8}
            onClick={() => engine.summonTreasure('crystal')}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#134e6f] hover:bg-[#1a6a96] disabled:bg-[#13202c] disabled:text-slate-500 text-white border border-sky-300/40 cursor-pointer disabled:cursor-not-allowed"
          >
            Royal Summon (8 Crystal · 2.4× Loot)
          </button>
        </div>
      )}

      {sel.landmarkId === 'hospital' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <div className="bg-[#0a101b] border border-emerald-400/25 rounded-md p-2 flex flex-col gap-1 text-[10px] font-mono-num">
            <div className="flex justify-between text-emerald-200">
              <span>Wounded Beds</span>
              <span>{k.woundedTotal} / {k.hospitalCap}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Magar {k.wounded.magar}</span>
              <span>Limbu {k.wounded.limbu}</span>
              <span>Thakuri {k.wounded.thakuri}</span>
            </div>
          </div>
          <button
            type="button"
            disabled={k.woundedTotal === 0 || snap.res.food < healFood || snap.res.gold < healGold}
            onClick={() => engine.healAllWounded()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#047857] hover:bg-[#059669] disabled:bg-[#172b24] disabled:text-slate-500 text-white border border-emerald-300/45 cursor-pointer disabled:cursor-not-allowed"
          >
            {k.woundedTotal === 0
              ? 'No Wounded Troops'
              : `Heal All (${healFood} F · ${healGold} G)`}
          </button>
        </div>
      )}

      {sel.landmarkId === 'alliance_hall' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <button
            type="button"
            disabled={!tributeReady}
            onClick={() => engine.claimAllianceTribute()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#1e40af] hover:bg-[#2563eb] disabled:bg-[#162033] disabled:text-slate-400 text-white border border-sky-300/40 cursor-pointer disabled:cursor-not-allowed"
          >
            {tributeReady ? 'Claim Alliance Tribute' : `Tribute in ${fmtSecs(k.nextTributeAt - now)}`}
          </button>
          <button
            type="button"
            disabled={snap.res.crystal < 5}
            onClick={() => engine.activateAllianceRally()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0e7490] hover:bg-[#0891b2] disabled:bg-[#13202c] disabled:text-slate-500 text-white border border-cyan-300/40 cursor-pointer disabled:cursor-not-allowed"
          >
            {rallyActive
              ? `Rally Active (${fmtSecs(k.rallyBuffUntil - now)})`
              : 'Blow Rally Horn (+25% Yield · 5 C)'}
          </button>
        </div>
      )}

      {sel.landmarkId === 'fountain' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={() => engine.triggerFountainBlessing()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0284c7] hover:bg-[#0ea5e9] text-white border border-sky-300/50 cursor-pointer"
          >
            Trigger Spring Surge (+10 Food)
          </button>
        </div>
      )}

      {sel.landmarkId === 'storage_house' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <div className="bg-[#0a101b] border border-white/10 rounded-md p-2 flex flex-col gap-1 text-[10px] font-mono-num">
            {(Object.keys(RES_META) as ResourceKey[]).map((rk) => (
              <div key={rk} className="flex justify-between">
                <span style={{ color: RES_META[rk].color }}>{RES_META[rk].label}</span>
                <span className="text-slate-200">
                  {Math.floor(snap.res[rk])}
                  {(snap.rates[rk] || 0) > 0 ? ` (+${(snap.rates[rk] || 0).toFixed(1)}/s)` : ''}
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={k.vaultBonus < 1}
            onClick={() => engine.collectVaultSurplus()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#9c7227] hover:bg-[#b58732] disabled:bg-[#22201b] disabled:text-slate-500 text-white border border-[#e7c275]/60 cursor-pointer disabled:cursor-not-allowed"
          >
            {k.vaultBonus >= 1
              ? `Collect Vault Surplus (+${k.vaultBonus} G)`
              : 'Vault Accumulating...'}
          </button>
        </div>
      )}

      {sel.landmarkId === 'caravan_shop' && (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-white/10">
          {TRADE_OFFERS.map((offer) => {
            const ok = snap.res[offer.giveKey] >= offer.giveAmt;
            return (
              <button
                key={offer.id}
                type="button"
                disabled={!ok}
                onClick={() => engine.tradeResources(offer.id)}
                className="w-full px-2.5 py-1.5 rounded-md text-left bg-[#131d2e] hover:bg-[#1e2c44] disabled:bg-[#0f1520] disabled:text-slate-500 border border-white/10 hover:border-amber-300/45 disabled:border-white/5 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <span className="text-[11px] font-semibold text-slate-100 truncate">{offer.label}</span>
                <span className="text-[10px] font-mono-num whitespace-nowrap shrink-0 text-amber-200">
                  {offer.giveAmt}{offer.giveKey[0].toUpperCase()} → {offer.getAmt}{offer.getKey[0].toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {sel.landmarkId === 'bell_tower' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <div className="bg-[#0a101b] border border-amber-400/25 rounded px-2 py-1.5 text-[10px] font-mono-num flex justify-between">
            <span className="text-slate-300">Bell Blessing</span>
            <span className={bellBuffActive ? 'text-[#fde68a]' : 'text-slate-400'}>
              {bellBuffActive ? `+20% SPD (${fmtSecs(k.bellBuffUntil - now)})` : 'Ready'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => engine.ringBigBell()}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#b45309] hover:bg-[#d97706] text-white border border-amber-300/60 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{bellReady ? 'Ring Big Bell (+20% Speed)' : `Ring Bell (${fmtSecs(k.bellCooldownUntil - now)})`}</span>
          </button>
        </div>
      )}

      {sel.landmarkId === 'main_gate' && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={() => engine.setViewMode('world')}
            className="w-full px-3 py-1.5 rounded-md text-xs font-semibold bg-[#0f766e] hover:bg-[#14b8a6] text-white border border-teal-300/50 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Exit to World Map</span>
          </button>
        </div>
      )}
    </section>
  );
}
