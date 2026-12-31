import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Box,
  Check,
  Clock,
  Footprints,
  Heart,
  Lock,
  Minus,
  Plus,
  Shield,
  Swords,
  Target,
  X,
} from 'lucide-react';
import {
  BARRACKS_TIERS,
  DashboardState,
  computeEquipmentBonuses,
  computeResearchBonuses,
  fmtCompact,
  formatDuration,
  getBarracksTierUnlockLevel,
  getBarracksTrainingBatch,
  getBarracksUpgradeCost,
  getVipInfo,
} from '../../game/dashboardSystems';
import { RealmEngine } from '../../game/engine';
import { GameSnapshot, ResourceKey, TROOP_TYPES, TroopType } from '../../game/types';
import { PagodaCrest } from '../DashboardArt';
import { FantasyIcon } from '../FantasyIcon';

interface BarracksModalProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  dash: DashboardState;
  onUpgradeBarracks: () => void;
  onOpenTroopPreview: (troop: TroopType) => void;
  onTrainBatch: (
    troop: TroopType,
    tier: number,
    qty: number,
    durationSec: number,
    cost: Partial<Record<ResourceKey, number>>,
  ) => void;
  onClose: () => void;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;

const CLASS_TABS: Array<{
  type: TroopType;
  label: string;
  roleLabel: string;
  accent: string;
  ring: string;
  icon: typeof Swords;
}> = [
  { type: 'magar', label: 'INFANTRY', roleLabel: 'Infantry / Magar Warrior', accent: '#0ea5e9', ring: 'border-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.65)]', icon: Swords },
  { type: 'limbu', label: 'ARCHER', roleLabel: 'Archer / Limbu Bowmen', accent: '#a855f7', ring: 'border-purple-300 shadow-[0_0_16px_rgba(192,132,252,0.65)]', icon: Target },
  { type: 'thakuri', label: 'CAVALRY', roleLabel: 'Cavalry / Thakuri Rider', accent: '#f59e0b', ring: 'border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.65)]', icon: Shield },
];

const TIER_STYLES = [
  'from-[#1e4a5f] to-[#0e222e]',
  'from-[#253b6e] to-[#111c36]',
  'from-[#5c4814] to-[#261e09]',
  'from-[#4c1d6e] to-[#210b33]',
  'from-[#6e2414] to-[#2b0c06]',
];

export function BarracksModal({
  snap,
  engine,
  dash,
  onUpgradeBarracks,
  onOpenTroopPreview,
  onTrainBatch,
  onClose,
}: BarracksModalProps) {
  const [selectedTroop, setSelectedTroop] = useState<TroopType>('magar');
  const [selectedTier, setSelectedTier] = useState<number>(Math.min(5, Math.max(1, dash.barracksLevel)));
  const [qty, setQty] = useState<number>(Math.max(1, dash.barracksTrainQty || 10));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const resBonus = computeResearchBonuses(dash.techLevels);
  const eqBonus = computeEquipmentBonuses(dash.equipped);
  const vip = getVipInfo(dash.vipPoints).current;
  const speedPct = (dash.barracksLevel - 1) * 8 + resBonus.trainingSpeedPct + vip.trainingSpeedPct;

  const activeClass = CLASS_TABS.find((c) => c.type === selectedTroop) || CLASS_TABS[0];
  const tiers = BARRACKS_TIERS[selectedTroop];
  const selectedRow = tiers.find((t) => t.tier === selectedTier) || tiers[0];
  const baseDef = TROOP_TYPES[selectedTroop];
  const ownedClassCount = snap.garrison[selectedTroop] || 0;

  // Real bonus stats from Academy Research + Equipped Gear
  const hpBonus = Math.round(selectedRow.hp * (resBonus.troopHpPct / 100) + eqBonus.hp * 0.25);
  const atkBonus = Math.round(selectedRow.atk * (resBonus.troopAtkPct / 100) + eqBonus.atk * 0.35);
  const defBonus = Math.round(selectedRow.def * (resBonus.troopDefPct / 100) + eqBonus.def * 0.35);
  const baseSpeed = Math.round(baseDef.speed * 10);
  const spdBonus = Math.round(baseSpeed * (resBonus.marchingSpeedPct / 100));

  const batch = getBarracksTrainingBatch(selectedTroop, selectedTier, qty, speedPct);
  const costEntries = Object.entries(batch.cost) as Array<[ResourceKey, number]>;
  const canAfford = costEntries.every(([k, v]) => (snap.res[k] || 0) >= v);

  const upCost = getBarracksUpgradeCost(dash.barracksLevel);
  const canAffordUpgrade = (Object.entries(upCost) as Array<[ResourceKey, number]>).every(
    ([k, v]) => (snap.res[k] || 0) >= v,
  );
  const isUpgrading = dash.buildingTimer?.building === 'barracks';
  const upRemMs = isUpgrading ? Math.max(0, dash.buildingTimer!.endsAt - now) : 0;
  const remainingRoom = Math.max(0, snap.garrisonCapacity - snap.troopCount);
  const garrisonFull = remainingRoom <= 0;

  const computeMaxQty = () => {
    const cap = Math.min(100, Math.max(1, remainingRoom || 1));
    let best = 1;
    for (let n = cap; n >= 1; n--) {
      const b = getBarracksTrainingBatch(selectedTroop, selectedTier, n, speedPct);
      const ok = (Object.entries(b.cost) as Array<[ResourceKey, number]>).every(
        ([k, v]) => (snap.res[k] || 0) >= v,
      );
      if (ok) {
        best = n;
        break;
      }
    }
    return best;
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Barrack Training"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1060px] max-h-[92vh] overflow-y-auto md:overflow-hidden rounded-2xl bg-[#111926] border-2 border-[#d6a244]/85 shadow-[0_24px_64px_rgba(0,0,0,0.8)] grid grid-cols-1 md:grid-cols-[248px_1fr]"
      >
        {/* LEFT SHOWCASE: BARRACK Ribbon Banner + Building Crest + Lv + Queue + Upgrade */}
        <div className="relative bg-gradient-to-b from-[#2b3f2b] via-[#1b291d] to-[#111815] p-3 flex flex-col items-center gap-2.5 border-b md:border-b-0 md:border-r border-[#d6a244]/50">
          {/* Red-Gold Ribbon Banner */}
          <div className="relative w-full flex items-center justify-center mt-1">
            <div className="px-6 py-1 rounded bg-gradient-to-b from-[#e11d48] to-[#9f1239] border-2 border-[#facc15] shadow-[0_4px_12px_rgba(0,0,0,0.55)] font-display text-sm font-black tracking-[0.14em] text-white uppercase">
              BARRACK
            </div>
          </div>

          <PagodaCrest variant="barracks" level={dash.barracksLevel} className="w-full h-32 sm:h-36" />

          {/* Dark Shield Level Badge */}
          <div className="-mt-4 z-10 px-4 py-0.5 rounded-md bg-[#111827] border-2 border-[#cbd5e1] shadow-md font-display text-xs font-extrabold text-[#fef08a]">
            Lv. {dash.barracksLevel}
          </div>

          <div className="w-full rounded-lg bg-[#0d141c]/90 border border-[#d6a244]/35 p-2 text-[10.5px] flex flex-col gap-1">
            <div className="flex justify-between">
              <span className="text-slate-300">Garrison</span>
              <span className="font-mono-num font-bold text-[#fef08a]">
                {snap.troopCount}/{snap.garrisonCapacity}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Training Speed</span>
              <span className="font-mono-num font-bold text-[#4ade80]">+{speedPct}%</span>
            </div>
          </div>

          {/* Active Training Queue */}
          <div className="w-full rounded-lg bg-[#0d141c]/90 border border-slate-500/35 p-2 flex flex-col gap-1.5">
            <div className="text-[10.5px] font-bold text-[#ffe49c] flex items-center justify-between">
              <span>Training Queue</span>
              <span className="font-mono-num text-[#7dd3fc]">{snap.trainingQueue.length}</span>
            </div>
            {snap.trainingQueue.length === 0 ? (
              <p className="text-[10px] text-slate-400">Ready to train new squads.</p>
            ) : (
              <div className="flex flex-col gap-1 max-h-[82px] overflow-y-auto ornate-scroll pr-0.5">
                {snap.trainingQueue.slice(0, 3).map((job) => {
                  const totalMs = Math.max(1000, job.durationSec * 1000);
                  const remMs = Math.max(0, job.endsAt - now);
                  const elapsed = Math.max(0, now - job.startedAt);
                  const pct = now < job.startedAt ? 0 : Math.min(100, (elapsed / totalMs) * 100);
                  return (
                    <div key={job.id} className="rounded bg-[#1a2433] border border-slate-500/30 p-1 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-1 text-[9.5px]">
                        <span className="font-semibold text-white truncate">
                          {job.count && job.count > 1 ? `${job.count}× ` : ''}
                          {TROOP_TYPES[job.type].name.split(' ')[0]}
                          {job.tier ? ` T${job.tier}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => engine.cancelTrainingJob(job.id)}
                          className="text-red-300 hover:text-red-200 cursor-pointer shrink-0"
                          aria-label="Cancel training job"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="w-full h-1.5 rounded bg-[#090d14] overflow-hidden">
                        <div className="h-full bg-[#4ade80]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="font-mono-num text-[9px] text-[#fde047] text-right">
                        {formatDuration(remMs)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="w-full flex gap-1.5 mt-auto">
            <button
              type="button"
              onClick={() => onOpenTroopPreview(selectedTroop)}
              className="ornate-btn px-2.5 py-2 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer shrink-0"
              title="Inspect selected unit in 3D"
            >
              <Box className="w-3.5 h-3.5 text-[#ffe49c]" />
              <span>3D</span>
            </button>
            <button
              type="button"
              disabled={isUpgrading || !canAffordUpgrade || !!dash.buildingTimer}
              onClick={onUpgradeBarracks}
              className="flex-1 py-2 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e40af] hover:brightness-110 disabled:opacity-45 border border-[#93c5fd]/60 text-[10.5px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isUpgrading ? formatDuration(upRemMs) : `Upgrade Lv.${dash.barracksLevel + 1}`}
              </span>
            </button>
          </div>
        </div>

        {/* RIGHT TRAINING BOARD: Header Tabs + 5 Tier Cards + 2-Col Stats/Costs + Slider Train Bar */}
        <div className="flex flex-col bg-[#1b2738]">
          {/* Header Strip: TRAINING | INFANTRY | ARCHER | CAVALRY | Close */}
          <div className="flex items-stretch justify-between bg-[#e2e8f0] border-b-2 border-[#334155]">
            <div className="px-4 py-2 bg-gradient-to-r from-[#1e293b] to-[#334155] text-white font-display text-sm sm:text-base font-black tracking-wider flex items-center shrink-0">
              TRAINING
            </div>
            <div className="flex flex-1 items-stretch overflow-x-auto">
              {CLASS_TABS.map((ct) => {
                const active = ct.type === selectedTroop;
                return (
                  <button
                    key={ct.type}
                    type="button"
                    onClick={() => setSelectedTroop(ct.type)}
                    className={`flex-1 min-w-[82px] px-2 py-2 font-display text-[11px] sm:text-xs font-extrabold tracking-wide border-r border-slate-300 cursor-pointer transition-colors ${
                      active
                        ? 'bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] text-white shadow-inner'
                        : 'bg-[#e2e8f0] hover:bg-[#cbd5e1] text-slate-600'
                    }`}
                  >
                    {ct.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 bg-[#1e293b] hover:bg-[#334155] text-slate-200 hover:text-white cursor-pointer flex items-center justify-center shrink-0"
              aria-label="Close Barracks"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 p-3 sm:p-4 flex flex-col gap-3">
            {/* 5 Roman-Numeral Tier Cards Row (I .. V) */}
            <div className="grid grid-cols-5 gap-2">
              {tiers.map((t, idx) => {
                const unlockLv = getBarracksTierUnlockLevel(t.tier);
                const unlocked = dash.barracksLevel >= unlockLv;
                const isSelected = selectedTier === t.tier;
                const Icon = activeClass.icon;
                return (
                  <button
                    key={`${selectedTroop}-t${t.tier}`}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setSelectedTier(t.tier)}
                    className={`relative rounded-xl overflow-hidden border-2 p-2 flex flex-col items-center justify-between min-h-[104px] sm:min-h-[118px] transition-all cursor-pointer disabled:cursor-not-allowed bg-gradient-to-b ${TIER_STYLES[idx]} ${
                      isSelected
                        ? `${activeClass.ring} scale-[1.02]`
                        : unlocked
                          ? 'border-slate-400/55 hover:border-[#facc15]'
                          : 'border-slate-700 opacity-60 grayscale-[0.4]'
                    }`}
                  >
                    {/* Roman numeral corner shield */}
                    <span className="absolute top-1 right-1 min-w-[20px] h-5 px-1 rounded bg-[#0f172a]/90 border border-[#facc15]/70 font-display text-[10px] font-black text-[#fef08a] flex items-center justify-center">
                      {ROMAN[idx]}
                    </span>

                    <div
                      className="w-11 h-11 sm:w-12 sm:h-12 mt-2 rounded-full border-2 border-white/40 flex items-center justify-center shadow-lg"
                      style={{ backgroundColor: activeClass.accent }}
                    >
                      <Icon className="w-6 h-6 text-white drop-shadow" />
                    </div>

                    <div className="w-full -mx-2 -mb-2 px-1 py-1 bg-[#0b111b]/90 text-center font-mono-num text-[10px] font-bold text-white border-t border-white/15">
                      {unlocked ? (
                        isSelected ? ownedClassCount.toLocaleString() : `Lv.${t.tier}`
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-slate-300">
                          <Lock className="w-2.5 h-2.5" /> LOCK
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 2-Column Stat Comparison & Resource Requirement Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Left Column: Troop Stats with Research/Gear Bonuses */}
              <div className="rounded-xl bg-[#131d2b] border border-slate-600/50 divide-y divide-slate-700/60 overflow-hidden text-xs">
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300 flex items-center gap-2">
                    <activeClass.icon className="w-3.5 h-3.5 text-sky-300" />
                    Troop Type
                  </span>
                  <span className="font-bold text-white text-right truncate">
                    {activeClass.roleLabel}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300 flex items-center gap-2">
                    <Heart className="w-3.5 h-3.5 text-rose-400" />
                    Troops HP
                  </span>
                  <span className="font-mono-num font-bold text-white">
                    {selectedRow.hp}{' '}
                    <span className="text-[#4ade80]">+{hpBonus}</span>
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300 flex items-center gap-2">
                    <Swords className="w-3.5 h-3.5 text-amber-300" />
                    Troops Attack
                  </span>
                  <span className="font-mono-num font-bold text-white">
                    {selectedRow.atk}{' '}
                    <span className="text-[#4ade80]">+{atkBonus}</span>
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300 flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-sky-300" />
                    Troops Defense
                  </span>
                  <span className="font-mono-num font-bold text-white">
                    {selectedRow.def}{' '}
                    <span className="text-[#4ade80]">+{defBonus}</span>
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300 flex items-center gap-2">
                    <Footprints className="w-3.5 h-3.5 text-emerald-300" />
                    Troops Speed
                  </span>
                  <span className="font-mono-num font-bold text-white">
                    {baseSpeed}{' '}
                    <span className="text-[#4ade80]">+{spdBonus}</span>
                  </span>
                </div>
              </div>

              {/* Right Column: Owned / Required Resource Checks */}
              <div className="rounded-xl bg-[#131d2b] border border-slate-600/50 divide-y divide-slate-700/60 overflow-hidden text-xs">
                {costEntries.map(([resKey, needed]) => {
                  const owned = Math.floor(snap.res[resKey] || 0);
                  const ok = owned >= needed;
                  return (
                    <div key={resKey} className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-slate-200 font-semibold capitalize">
                        <span
                          className={`w-5 h-5 rounded flex items-center justify-center border ${
                            ok
                              ? 'bg-emerald-900/60 border-emerald-400/70 text-[#4ade80]'
                              : 'bg-rose-950/70 border-rose-400/60 text-rose-400'
                          }`}
                        >
                          {ok ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <X className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                        <FantasyIcon name={resKey} size={18} />
                        <span>{resKey}</span>
                      </span>
                      <span className={`font-mono-num font-bold ${ok ? 'text-[#facc15]' : 'text-rose-400'}`}>
                        {fmtCompact(owned)} / {fmtCompact(needed)}
                      </span>
                    </div>
                  );
                })}
                <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-[#0e1622]">
                  <span className="flex items-center gap-2 text-slate-300">
                    <Clock className="w-4 h-4 text-sky-300" />
                    <span>Training Time</span>
                  </span>
                  <span className="font-mono-num font-bold text-[#93c5fd]">
                    {formatDuration(batch.durationSec, false)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Training Bar: Quantity Slider + MAX + Green TRAIN Button */}
            <div className="mt-auto rounded-xl bg-[#101824] border border-slate-600/55 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-1 min-w-[210px]">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 5))}
                  aria-label="Decrease quantity"
                  className="w-7 h-7 rounded bg-gradient-to-b from-[#65a30d] to-[#3f6212] border border-lime-300/70 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="flex-1 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between font-mono-num text-[11px] font-bold">
                    <span className="text-sky-300">{qty.toLocaleString()} Troops</span>
                    <button
                      type="button"
                      onClick={() => setQty(computeMaxQty())}
                      className="text-[#facc15] hover:underline cursor-pointer text-[10px]"
                    >
                      MAX
                    </button>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={Math.min(100, Math.max(1, remainingRoom || 100))}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                    aria-label="Training quantity"
                    className="w-full accent-[#22c55e] cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(100, q + 5))}
                  aria-label="Increase quantity"
                  className="w-7 h-7 rounded bg-gradient-to-b from-[#65a30d] to-[#3f6212] border border-lime-300/70 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canAfford || garrisonFull}
                onClick={() => onTrainBatch(selectedTroop, selectedTier, qty, batch.durationSec, batch.cost)}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-b from-[#4ade80] via-[#16a34a] to-[#15803d] hover:brightness-110 disabled:opacity-45 border-2 border-[#bbf7d0] font-display text-sm font-black tracking-wider text-white shadow-[0_6px_16px_rgba(22,163,74,0.45)] cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {garrisonFull ? 'GARRISON FULL' : 'TRAIN'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
