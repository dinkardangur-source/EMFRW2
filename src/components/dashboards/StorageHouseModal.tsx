import { useEffect, useState } from 'react';
import { ArrowUpCircle, PackagePlus, Sparkles, Upload } from 'lucide-react';
import {
  DashboardState,
  computeResearchBonuses,
  fmtCompact,
  formatDuration,
  getStorageCaps,
  getStorageUpgradeCost,
  getStorageUpgradeDurationSec,
  getVipInfo,
} from '../../game/dashboardSystems';
import { GameSnapshot, ResourceKey, formatCost } from '../../game/types';
import { PagodaCrest } from '../DashboardArt';
import { FantasyIcon } from '../FantasyIcon';
import { OrnateModalShell } from '../OrnateModalShell';

interface StorageHouseModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  onUpgradeStorage: () => void;
  onCollectVault: () => void;
  onExpandInstant: () => void;
  onQuickDeposit: () => void;
  onClose: () => void;
}

const RES_ORDER: Array<{ key: ResourceKey; label: string; color: string }> = [
  { key: 'food', label: 'Food', color: '#f59e0b' },
  { key: 'wood', label: 'Wood', color: '#84cc16' },
  { key: 'stone', label: 'Stone', color: '#cbd5e1' },
  { key: 'gold', label: 'Gold', color: '#facc15' },
  { key: 'crystal', label: 'Crystal', color: '#38bdf8' },
];

export function StorageHouseModal({
  snap,
  dash,
  onUpgradeStorage,
  onCollectVault,
  onExpandInstant,
  onQuickDeposit,
  onClose,
}: StorageHouseModalProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const resBonus = computeResearchBonuses(dash.techLevels);
  const vip = getVipInfo(dash.vipPoints).current;
  const totalCapBonusPct = resBonus.storageCapPct + vip.storageCapPct;

  const caps = getStorageCaps(dash.storageLevel, totalCapBonusPct);
  const nextCaps = getStorageCaps(dash.storageLevel + 1, totalCapBonusPct);
  const upCost = getStorageUpgradeCost(dash.storageLevel);
  const upSec = getStorageUpgradeDurationSec(dash.storageLevel, resBonus.buildingSpeedPct);
  const isUpgrading = dash.buildingTimer?.building === 'storage';
  const upRemMs = isUpgrading ? Math.max(0, dash.buildingTimer!.endsAt - now) : 0;

  const canAffordUpgrade = (Object.entries(upCost) as Array<[ResourceKey, number]>).every(
    ([k, v]) => (snap.res[k] || 0) >= v,
  );

  const bankedPacksCount =
    (dash.inventory.chest_food_500 || 0) +
    (dash.inventory.chest_wood_500 || 0) +
    (dash.inventory.chest_stone_500 || 0) +
    (dash.inventory.chest_gold_500 || 0) +
    (dash.inventory.chest_crystal_100 || 0);

  return (
    <OrnateModalShell title="Storage House" subtitle="Royal granary · resource production and vault capacity" accent="gold" maxWidthClass="max-w-[1040px]" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {/* Main 3-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr_250px] gap-3">
          {/* LEFT: Building Overview */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col gap-2.5 text-center">
            <PagodaCrest variant="storage" level={dash.storageLevel} className="w-full h-36" />
            <div>
              <h3 className="font-display text-base font-bold text-[#ffe49c]">Storage House</h3>
              <div className="font-mono-num text-sm font-bold text-[#f7d272]">Lv. {dash.storageLevel}</div>
              <p className="text-[11px] text-[#c8b08a] mt-1 leading-snug">
                Store your resources safely and increase your kingdom storage capacity.
              </p>
            </div>
            <div className="rounded-lg bg-[#150f0a] border border-[#d6a244]/30 p-2 text-[11px] flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="text-[#c8b08a]">Vault Bonus</span>
                <span className="font-mono-num font-bold text-[#fde047]">+{snap.kingdom.vaultBonus} G</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#c8b08a]">Cap Multiplier</span>
                <span className="font-mono-num font-bold text-[#4ade80]">+{totalCapBonusPct}%</span>
              </div>
            </div>
          </div>

          {/* CENTER: Resource Storage Bars */}
          <div className="ornate-card rounded-xl p-3 flex flex-col gap-3">
            <div className="text-center font-display text-sm font-bold text-[#ffe49c] border-b border-[#d6a244]/35 pb-1.5">
              Resource Storage
            </div>
            <div className="flex flex-col gap-3 flex-1 justify-center">
              {RES_ORDER.map(({ key, label, color }) => {
                const cur = Math.floor(snap.res[key] || 0);
                const max = caps[key];
                const pct = Math.min(100, (cur / Math.max(1, max)) * 100);
                return (
                  <div key={key} className="flex items-center gap-2.5">
                    <FantasyIcon name={key} size={28} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-[#f7ebd1]">{label}</span>
                        <span className="font-mono-num text-[#ffe49c]">
                          {cur.toLocaleString()} <span className="text-[#a08968]">/ {max.toLocaleString()}</span>
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#100a06] border border-[#d6a244]/30 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            background: `linear-gradient(90deg, ${color}bb, ${color})`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Upgrade Panel */}
          <div className="ornate-card rounded-xl p-3 flex flex-col gap-2.5 text-center">
            <div className="font-display text-sm font-bold text-[#ffe49c] border-b border-[#d6a244]/35 pb-1.5">
              Upgrade to Lv. {dash.storageLevel + 1}
            </div>
            <PagodaCrest variant="storage" level={dash.storageLevel + 1} className="w-full h-24" />
            <div>
              <div className="text-xs font-semibold text-[#4ade80]">Storage Capacity +25%</div>
              <div className="font-mono-num text-[11px] text-[#f7ebd1]">
                ({nextCaps.food.toLocaleString()} per resource)
              </div>
            </div>
            <div className="rounded-lg bg-[#140e09] border border-[#d6a244]/30 p-2 text-[11px] flex flex-col gap-1">
              <div className="text-[10px] text-[#c8b08a] font-semibold">Upgrade Requirements</div>
              <div className="font-mono-num text-[#ffe49c] leading-snug">
                {formatCost(upCost)}
              </div>
              <div className="text-[10px] text-[#cbd5e1] font-mono-num">
                Time: {isUpgrading ? formatDuration(upRemMs) : formatDuration(upSec, false)}
              </div>
            </div>
            <button
              type="button"
              disabled={isUpgrading || !canAffordUpgrade || !!dash.buildingTimer}
              onClick={onUpgradeStorage}
              className="mt-auto w-full py-2 rounded-lg bg-gradient-to-b from-[#3f8f34] to-[#235d1c] hover:brightness-110 disabled:opacity-45 border border-[#86efac]/60 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>{isUpgrading ? `Upgrading (${formatDuration(upRemMs)})` : 'Upgrade'}</span>
            </button>
          </div>
        </div>

        {/* BOTTOM: Inventory Overview + Action Buttons */}
        <div className="ornate-card rounded-xl p-2.5 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-display font-bold text-[#ffe49c] mb-1.5">
              Inventory Overview
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {RES_ORDER.map(({ key }) => (
                <div
                  key={key}
                  className="rounded-lg bg-[#140e09] border border-[#d6a244]/35 py-1.5 px-1 flex flex-col items-center text-center"
                >
                  <FantasyIcon name={key} size={22} />
                  <span className="font-mono-num text-[11px] font-bold text-[#f7ebd1] mt-0.5">
                    {fmtCompact(snap.res[key] || 0)}
                  </span>
                  <span className="font-mono-num text-[9px] text-[#a08968]">
                    Max {fmtCompact(caps[key])}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 lg:w-[340px] shrink-0">
            <button
              type="button"
              disabled={snap.kingdom.vaultBonus < 1}
              onClick={onCollectVault}
              className="rounded-lg py-2 px-2 bg-gradient-to-b from-[#2563eb] to-[#1e40af] hover:brightness-110 disabled:opacity-45 border border-[#93c5fd]/60 text-[11px] font-bold text-white flex flex-col items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles className="w-4 h-4" />
              <span className="leading-tight text-center">Collect Resources</span>
            </button>
            <button
              type="button"
              disabled={snap.res.crystal < 15}
              onClick={onExpandInstant}
              className="rounded-lg py-2 px-2 bg-gradient-to-b from-[#0d9488] to-[#0f766e] hover:brightness-110 disabled:opacity-45 border border-[#5eead4]/60 text-[11px] font-bold text-white flex flex-col items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <PackagePlus className="w-4 h-4" />
              <span className="leading-tight text-center">Expand Storage</span>
            </button>
            <button
              type="button"
              disabled={bankedPacksCount < 1}
              onClick={onQuickDeposit}
              className="rounded-lg py-2 px-2 bg-gradient-to-b from-[#7e22ce] to-[#581c87] hover:brightness-110 disabled:opacity-45 border border-[#d8b4fe]/60 text-[11px] font-bold text-white flex flex-col items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <Upload className="w-4 h-4" />
              <span className="leading-tight text-center">
                Quick Deposit {bankedPacksCount > 0 ? `(${bankedPacksCount})` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>
    </OrnateModalShell>
  );
}
