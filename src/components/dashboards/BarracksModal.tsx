import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Box,
  CheckCircle2,
  Clock,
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
  computeResearchBonuses,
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
import { OrnateModalShell } from '../OrnateModalShell';

interface BarracksModalProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  dash: DashboardState;
  onUpgradeBarracks: () => void;
  onOpenTroopPreview: (troop: TroopType) => void;
  onTrainBatch: (troop: TroopType, tier: number, qty: number, durationSec: number, cost: Partial<Record<ResourceKey, number>>) => void;
  onClose: () => void;
}

const TROOP_ROWS: Array<{
  type: TroopType;
  label: string;
  tagline: string;
  accent: string;
  icon: typeof Swords;
}> = [
  { type: 'magar', label: 'Infantry', tagline: 'Magar · Frontline', accent: '#dc2626', icon: Swords },
  { type: 'limbu', label: 'Archers', tagline: 'Limbu · Long range', accent: '#9333ea', icon: Target },
  { type: 'thakuri', label: 'Cavalry', tagline: 'Thakuri · Fast charge', accent: '#2563eb', icon: Shield },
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
  const vip = getVipInfo(dash.vipPoints).current;
  const speedPct = (dash.barracksLevel - 1) * 8 + resBonus.trainingSpeedPct + vip.trainingSpeedPct;

  const batch = getBarracksTrainingBatch(selectedTroop, selectedTier, qty, speedPct);
  const canAfford = (Object.entries(batch.cost) as Array<[ResourceKey, number]>).every(
    ([k, v]) => (snap.res[k] || 0) >= v,
  );
  const upCost = getBarracksUpgradeCost(dash.barracksLevel);
  const canAffordUpgrade = (Object.entries(upCost) as Array<[ResourceKey, number]>).every(
    ([k, v]) => (snap.res[k] || 0) >= v,
  );
  const isUpgrading = dash.buildingTimer?.building === 'barracks';
  const upRemMs = isUpgrading ? Math.max(0, dash.buildingTimer!.endsAt - now) : 0;
  const garrisonFull = snap.troopCount >= snap.garrisonCapacity;

  return (
    <OrnateModalShell title="Barracks" subtitle="Royal army · train Magar, Limbu and Thakuri troops" accent="crimson" maxWidthClass="max-w-[1100px]" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 lg:grid-cols-[225px_1fr] gap-3">
          {/* LEFT: Barracks Info, Training Queue, Stats & Upgrade */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col gap-2.5">
            <PagodaCrest variant="barracks" level={dash.barracksLevel} className="w-full h-28" />
            <div className="text-center">
              <div className="font-display text-sm font-bold text-[#ffe49c]">Barracks</div>
              <div className="font-mono-num text-xs font-bold text-[#f7d272]">Lv. {dash.barracksLevel}</div>
              <p className="text-[10.5px] text-[#c8b08a] mt-0.5 leading-snug">
                Train powerful troops for your kingdom army.
              </p>
            </div>

            {/* Active Training Queue */}
            <div className="rounded-lg bg-[#120b07] border border-[#d6a244]/40 p-2 flex flex-col gap-1.5">
              <div className="text-[10.5px] font-bold text-[#ffe49c] flex items-center justify-between">
                <span>Training Queue</span>
                <span className="font-mono-num text-[#93c5fd]">{snap.trainingQueue.length}</span>
              </div>
              {snap.trainingQueue.length === 0 ? (
                <p className="text-[10px] text-[#a08968]">Queue is open — pick a unit tier and train below.</p>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[115px] overflow-y-auto ornate-scroll pr-0.5">
                  {snap.trainingQueue.slice(0, 4).map((job) => {
                    const totalMs = Math.max(1000, job.durationSec * 1000);
                    const remMs = Math.max(0, job.endsAt - now);
                    const elapsed = Math.max(0, now - job.startedAt);
                    const pct = now < job.startedAt ? 0 : Math.min(100, (elapsed / totalMs) * 100);
                    return (
                      <div key={job.id} className="rounded bg-[#1e150e] border border-[#d6a244]/25 p-1.5 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="font-semibold text-[#f7ebd1] truncate">
                            {job.count && job.count > 1 ? `${job.count}× ` : ''}
                            {TROOP_TYPES[job.type].name.split(' ')[0]}
                            {job.tier ? ` Lv.${job.tier}` : ''}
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
                        <div className="w-full h-1.5 rounded bg-[#0c0704] overflow-hidden">
                          <div className="h-full bg-[#4ade80]" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="font-mono-num text-[9.5px] text-[#ffe49c] text-right">
                          {formatDuration(remMs)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Barrack Info Stats */}
            <div className="rounded-lg bg-[#120b07] border border-[#d6a244]/35 p-2 text-[11px] flex flex-col gap-1">
              <div className="text-[10.5px] font-bold text-[#ffe49c] text-center border-b border-[#d6a244]/25 pb-1">
                Barrack Info
              </div>
              <div className="flex justify-between">
                <span className="text-[#c8b08a]">Capacity</span>
                <span className="font-mono-num font-bold text-[#f7ebd1]">
                  {snap.troopCount}/{snap.garrisonCapacity}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#c8b08a]">Training Speed</span>
                <span className="font-mono-num font-bold text-[#4ade80]">+{speedPct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#c8b08a]">Troop Power</span>
                <span className="font-mono-num font-bold text-[#ffe49c]">
                  {snap.kingdomPower.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isUpgrading || !canAffordUpgrade || !!dash.buildingTimer}
              onClick={onUpgradeBarracks}
              className="w-full py-2 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e40af] hover:brightness-110 disabled:opacity-45 border border-[#93c5fd]/60 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed mt-auto"
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>{isUpgrading ? `Upgrading (${formatDuration(upRemMs)})` : `Upgrade to Lv.${dash.barracksLevel + 1}`}</span>
            </button>
          </div>

          {/* RIGHT: 3 Troop Rows (Infantry / Archers / Cavalry) × Lv. 1–5 Tier Cards */}
          <div className="flex flex-col gap-2.5">
            {TROOP_ROWS.map((row) => {
              const Icon = row.icon;
              const tiers = BARRACKS_TIERS[row.type];
              return (
                <div
                  key={row.type}
                  className="ornate-card rounded-xl p-2 grid grid-cols-1 xl:grid-cols-[175px_1fr] gap-2 items-stretch"
                >
                  {/* Row Identity + Live 3D View Link */}
                  <div className="rounded-lg bg-gradient-to-b from-[#243959] to-[#131d2e] border border-[#d6a244]/45 p-2 flex flex-row xl:flex-col items-center xl:items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center border border-[#ffe49c]/60 shrink-0"
                        style={{ backgroundColor: row.accent }}
                      >
                        <Icon className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-[#ffe49c] leading-tight">
                          {row.label}
                        </div>
                        <div className="text-[10px] text-[#cbd5e1] truncate">{row.tagline}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenTroopPreview(row.type)}
                      className="ornate-btn-gold px-2.5 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>3D View</span>
                    </button>
                  </div>

                  {/* Lv. 1–5 Cards */}
                  <div className="grid grid-cols-5 gap-1.5 overflow-x-auto">
                    {tiers.map((t) => {
                      const unlockLv = getBarracksTierUnlockLevel(t.tier);
                      const unlocked = dash.barracksLevel >= unlockLv;
                      const isSelected = selectedTroop === row.type && selectedTier === t.tier;
                      return (
                        <button
                          key={`${row.type}-${t.tier}`}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            setSelectedTroop(row.type);
                            setSelectedTier(t.tier);
                          }}
                          className={`relative rounded-lg p-1.5 flex flex-col items-center justify-between gap-1 text-center transition-all cursor-pointer disabled:cursor-not-allowed ${
                            isSelected
                              ? 'bg-gradient-to-b from-[#4d3414] to-[#26180a] border-2 border-[#ffe49c] shadow-[0_0_14px_rgba(247,210,114,0.45)]'
                              : unlocked
                                ? 'bg-gradient-to-b from-[#1e2f48] to-[#111b2a] border border-[#7dd3fc]/35 hover:border-[#f7d272]'
                                : 'bg-[#120e0b]/80 border border-slate-700/50 opacity-55'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between text-[10px] font-mono-num font-bold">
                            <span className={isSelected ? 'text-[#ffe49c]' : 'text-[#cbd5e1]'}>
                              Lv. {t.tier}
                            </span>
                            {isSelected ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80]" />
                            ) : !unlocked ? (
                              <Lock className="w-3 h-3 text-slate-400" />
                            ) : null}
                          </div>

                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center border border-white/25"
                            style={{ backgroundColor: `${row.accent}cc` }}
                          >
                            <Icon className="w-4 h-4 text-white" />
                          </div>

                          <div className="w-full flex flex-col gap-0.5 text-[9.5px] font-mono-num">
                            <div className="flex items-center justify-between text-[#fca5a5]">
                              <Heart className="w-2.5 h-2.5" />
                              <span>{t.hp}</span>
                            </div>
                            <div className="flex items-center justify-between text-[#fde68a]">
                              <Swords className="w-2.5 h-2.5" />
                              <span>{t.atk}</span>
                            </div>
                            <div className="flex items-center justify-between text-[#93c5fd]">
                              <Shield className="w-2.5 h-2.5" />
                              <span>{t.def}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* BOTTOM BAR: Quantity Stepper + Dynamic Costs + Time + Train Now */}
        <div className="ornate-card rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#ffe49c] whitespace-nowrap">
              Select Quantity:
            </span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 5))}
              aria-label="Decrease quantity"
              className="w-7 h-7 rounded bg-[#1d4ed8] border border-[#93c5fd]/60 text-white flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              min={1}
              max={100}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
              aria-label="Training quantity"
              className="ornate-input w-14 text-center rounded py-1 text-xs font-mono-num font-bold select-text"
            />
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(100, q + 5))}
              aria-label="Increase quantity"
              className="w-7 h-7 rounded bg-[#1d4ed8] border border-[#93c5fd]/60 text-white flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
            {(Object.entries(batch.cost) as Array<[ResourceKey, number]>).map(([k, v]) => (
              <span
                key={k}
                className={`flex items-center gap-1 ${
                  (snap.res[k] || 0) >= v ? 'text-[#f7ebd1]' : 'text-red-400'
                }`}
              >
                <FantasyIcon name={k} size={16} />
                {v}
              </span>
            ))}
            <span className="flex items-center gap-1 text-[#93c5fd]">
              <Clock className="w-3.5 h-3.5" />
              {formatDuration(batch.durationSec, false)}
            </span>
          </div>

          <button
            type="button"
            disabled={!canAfford || garrisonFull}
            onClick={() => onTrainBatch(selectedTroop, selectedTier, qty, batch.durationSec, batch.cost)}
            className="px-6 py-2 rounded-lg bg-gradient-to-b from-[#3f9e34] to-[#21611a] hover:brightness-110 disabled:opacity-45 border-2 border-[#a7f3d0]/70 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {garrisonFull ? 'Garrison Full' : 'Train Now'}
          </button>
        </div>
      </div>
    </OrnateModalShell>
  );
}
