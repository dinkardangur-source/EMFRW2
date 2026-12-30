import { RoyalCrest, RoyalEmblem } from './RoyalCrest';
import {
  Crown,
  LogOut,
  Plus,
  Tag,
} from 'lucide-react';
import { sfx } from '../game/audio';
import { fmtCompact } from '../game/dashboardSystems';
import { RealmEngine } from '../game/engine';
import { GameSnapshot, ResourceKey } from '../game/types';
import { FantasyIcon } from './FantasyIcon';
import { BuildingModalId } from './KingdomPanel';

interface TopBarProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  onOpenRanking: () => void;
  onOpenRewards: () => void;
  rewardsReadyCount: number;
  rulerName: string;
  rulerEmblem?: RoyalEmblem;
  courtOpen?: boolean;
  onOpenCourt?: () => void;
  rulerLevel: number;
  vipLevel: number;
  totalPower: number;
  profileBadgeCount?: number;
  onOpenProfile: (tab?: 'profile' | 'vip') => void;
  onOpenModal?: (modal: BuildingModalId) => void;
  onSignOff?: () => void;
}

const RESOURCE_SLOTS: Array<{
  key: ResourceKey;
  label: string;
  colorClass: string;
  targetModal: BuildingModalId;
}> = [
  { key: 'food', label: 'Food', colorClass: 'text-[#fde68a]', targetModal: 'storage' },
  { key: 'wood', label: 'Wood', colorClass: 'text-[#f7ebd1]', targetModal: 'storage' },
  { key: 'stone', label: 'Stone', colorClass: 'text-[#e2e8f0]', targetModal: 'storage' },
  { key: 'gold', label: 'Gold', colorClass: 'text-[#f7d272]', targetModal: 'storage' },
  { key: 'crystal', label: 'Crystal', colorClass: 'text-[#9ee8ff]', targetModal: 'shop' },
];

function fmtRate(v?: number): string {
  if (!v || v <= 0) return '';
  return `+${v.toFixed(1)}/s`;
}

/**
 * League of Kingdoms mainland HUD layout:
 * - Top-Left: King Profile plaque + VIP tier badge (contains Audio On/Off & Settings inside Profile).
 * - Top-Right (pinned upward-right): Fixed horizontal Resources Bar (Food, Wood, Stone, Gold, Crystal + quick '+' buttons).
 * - Sub-header Strip (below Top-Left): Compact single-line action & utility controls keeping the center battlefield wide open.
 */
export function TopBar({
  snap,
  engine,
  onOpenRanking,
  onOpenRewards,
  rewardsReadyCount,
  rulerName,
  rulerEmblem, courtOpen, onOpenCourt,
  rulerLevel,
  vipLevel,
  totalPower,
  profileBadgeCount = 0,
  onOpenProfile,
  onOpenModal,
  onSignOff,
}: TopBarProps) {
  const inKingdom = snap.viewMode === 'kingdom';

  return (
    <header
      className="fixed z-20 flex flex-col gap-1 pointer-events-none"
      style={{
        top: 'max(6px, env(safe-area-inset-top))',
        left: 'max(8px, env(safe-area-inset-left))',
        right: 'max(8px, env(safe-area-inset-right))',
      }}
    >
      {/* ROW 1: Top-Left King Profile & VIP  <--->  Top-Right Fixed Resources Bar (mobile-landscape compact default) */}
      <div className="flex flex-nowrap items-start justify-between gap-1">
        {/* Top-Left: King Profile Plaque + VIP Badge */}
        <div className="flex items-center gap-1 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={() => { sfx.init(); onOpenProfile('profile'); }}
            className="royal-hud-profile relative hud-surface rounded-lg pl-1 pr-1.5 py-0.5 flex items-center gap-1.5 hover:border-[#ffe49c] cursor-pointer transition-colors shrink-0"
            title="Open Ruler Profile, Quests, Inventory & Reports"
            aria-label="Open Ruler Profile"
          >
            <RoyalCrest emblem={rulerEmblem} size={38}/>
            <div className="flex flex-col items-start leading-tight text-left">
              <span className="font-display text-[10.5px] font-bold text-[#ffe49c] whitespace-nowrap max-w-[72px] sm:max-w-[92px] truncate">
                {rulerName}
              </span>
              <span className="font-mono-num text-[9px] text-[#e5cfa8] whitespace-nowrap">
                Lv.{rulerLevel} · {totalPower.toLocaleString()}
              </span>
            </div>
            {profileBadgeCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#dc2626] border border-[#ffe49c] font-mono-num text-[8.5px] font-bold text-white flex items-center justify-center">
                {profileBadgeCount > 9 ? '9+' : profileBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => { sfx.init(); onOpenProfile('vip'); }}
            className="royal-hud-vip rounded-lg px-1.5 py-1.5 bg-gradient-to-b from-[#6b21a8] to-[#3b0764] border border-[#e9d5ff]/75 hover:border-[#fde047] font-display text-[9.5px] font-bold text-[#fde047] flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            title="View VIP Benefits & Daily Chest"
          >
            <Crown className="w-3 h-3" />
            <span>VIP {vipLevel}</span>
          </button>
        </div>

        {/* Top-Right: Fixed Horizontal Resources Ribbon (Food, Wood, Stone, Gold, Crystal + '+') */}
        <div className="ml-auto flex items-center gap-1 pointer-events-auto min-w-0">
          <div
            aria-label="Kingdom Resources"
            className="hud-surface rounded-lg px-1 py-0.5 flex items-center gap-1 overflow-x-auto dock-scroll max-w-[calc(100vw-200px)] sm:max-w-none"
          >
            {RESOURCE_SLOTS.map(({ key, label, colorClass, targetModal }) => {
              const rate = fmtRate(snap.rates[key]);
              const rawVal = Math.floor(snap.res[key] || 0);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    sfx.init();
                    if (onOpenModal) onOpenModal(targetModal);
                  }}
                  title={`${label}: ${rawVal.toLocaleString()}${rate ? ` (${rate})` : ''} — Click to open ${targetModal === 'shop' ? 'Carvern Shop' : 'Storage House'}`}
                  className="group relative flex items-center gap-0.5 rounded-md bg-[#140c07]/85 hover:bg-[#24160c] border border-[#d6a244]/35 hover:border-[#f7d272] pl-0.5 pr-0.5 py-0.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <FantasyIcon name={key} size={16} />
                  <div className="flex flex-col items-end leading-none pr-0.5 min-w-[26px]">
                    <span className={`font-mono-num text-[10px] font-bold ${colorClass}`}>
                      {fmtCompact(rawVal)}
                    </span>
                    {rate && (
                      <span className="hidden xl:inline font-mono-num text-[8px] text-[#8fd16f] mt-[1px]">
                        {rate}
                      </span>
                    )}
                  </div>
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-sm bg-gradient-to-b from-[#3f9e34] to-[#1f5c18] border border-[#a7f3d0]/60 text-white flex items-center justify-center group-hover:brightness-115 shrink-0"
                  >
                    <Plus className="w-2 h-2 stroke-[3]" />
                  </span>
                </button>
              );
            })}
          </div>

          {onSignOff && (
            <button
              type="button"
              onClick={() => { sfx.init(); onSignOff(); }}
              className="hud-surface rounded-lg p-1.5 hover:border-[#f87171] text-[#fca5a5] hover:text-white flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
              title="Save & Sign Off"
              aria-label="Sign off"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Action & Utility Bar (icon-up, text-down compact tiles organized downward) */}
      <div
        className="royal-dock fixed z-20 flex items-center gap-1 overflow-x-auto dock-scroll pointer-events-auto hud-surface rounded-xl px-1.5 py-1"
        style={{
          bottom: 'max(6px, env(safe-area-inset-bottom))',
          left: 'max(8px, env(safe-area-inset-left))',
          maxWidth: 'calc(100vw - 190px - env(safe-area-inset-left) - env(safe-area-inset-right))',
        }}
      >
        <button
          type="button"
          onClick={() => { sfx.init(); engine.toggleViewMode(); }}
          className={`rounded-lg px-1.5 py-1 min-w-[44px] flex flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap shrink-0 cursor-pointer ${
            inKingdom ? 'ornate-btn-active' : 'ornate-btn'
          }`}
          title="Switch between Kingdom Courtyard and World Map (K)"
        >
          <FantasyIcon name={inKingdom ? 'world_map' : 'kingdom'} size={22} />
          <span className="text-[8.5px] font-bold text-[#ffe49c]">{inKingdom ? 'World' : 'Kingdom'}</span>
        </button>

        {inKingdom && onOpenCourt && (
          <button type="button" onClick={()=>{sfx.init();onOpenCourt();}} aria-label="Open Kingdom Court" aria-pressed={!!courtOpen} title="Open all building functions, compass, timers and quests" className={`royal-court-button rounded-lg px-1.5 py-1 min-w-[44px] flex flex-col items-center justify-center gap-0.5 leading-none shrink-0 cursor-pointer ${courtOpen?'ornate-btn-active':'ornate-btn'}`}>
            <FantasyIcon name="castle" size={22}/><span className="text-[9px] font-bold text-[#ffe49c]">Court</span>
          </button>
        )}
        {!inKingdom && (
          <button
            type="button"
            onClick={() => { sfx.init(); engine.spawnMonsterWave(); }}
            className="ornate-btn-danger rounded-lg px-1.5 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap shrink-0 cursor-pointer"
            title="Spawn Battle Monster Wave"
          >
            <FantasyIcon name="battle" size={22} />
            <span className="text-[8.5px] font-bold">Battle</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => { sfx.init(); onOpenRanking(); }}
          className="ornate-btn rounded-lg px-1.5 py-1 min-w-[40px] flex flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Kingdom Rankings"
        >
          <FantasyIcon name="ranking" size={22} />
          <span className="text-[8.5px] font-bold text-[#f7ebd1]">Rank</span>
        </button>

        <button
          type="button"
          onClick={() => { sfx.init(); onOpenRewards(); }}
          className="relative ornate-btn rounded-lg px-1.5 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Royal Rewards & Tribute Chests"
        >
          <FantasyIcon name="rewards" size={22} />
          <span className="text-[8.5px] font-bold text-[#f7ebd1]">Reward</span>
          {rewardsReadyCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#b45309] border border-[#ffe49c] font-mono-num text-[8px] font-bold text-[#fef08a] flex items-center justify-center">
              {rewardsReadyCount}
            </span>
          )}
        </button>

        {/* Army & Combat Quick-Read Chip (compact stacked) */}
        <div
          className="hud-surface rounded-lg px-1.5 py-1 flex items-center gap-1.5 text-[8.5px] leading-none shrink-0"
          title={`Citadel Lv.${snap.citadelLevel} · Inside: ${snap.garrison.magar} Magar · ${snap.garrison.limbu} Limbu · ${snap.garrison.thakuri} Thakuri | March Limit: ${snap.marchLimit} | Shrines C:${snap.shrineBuffs.capturedC} B:${snap.shrineBuffs.capturedB} A:${snap.shrineBuffs.capturedA}`}
        >
          <span className="flex flex-col items-center justify-center gap-0.5 whitespace-nowrap font-mono-num text-[#f7ebd1]">
            <FantasyIcon name="troops" size={15} />
            <span>{snap.troopCount}/{snap.garrisonCapacity}</span>
          </span>
          <span className="h-5 w-px bg-[#d6a244]/30" aria-hidden="true" />
          <span className="flex flex-col items-center justify-center gap-0.5 whitespace-nowrap font-mono-num text-[#fca5a5]">
            <FantasyIcon name="monster" size={15} />
            <span>{snap.kills}</span>
          </span>
        </div>

        {inKingdom && (
          <button
            type="button"
            onClick={() => { sfx.init(); engine.toggleKingdomLabels(); }}
            className={`rounded-lg px-1.5 py-1 min-w-[38px] flex flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap shrink-0 cursor-pointer ${
              snap.showKingdomLabels ? 'ornate-btn-active' : 'ornate-btn'
            }`}
            title="Toggle Kingdom Building Labels"
            aria-label="Toggle Labels"
          >
            <Tag className="w-[17px] h-[17px]" />
            <span className="text-[8.5px] font-bold text-[#f7ebd1]">Labels</span>
          </button>
        )}
      </div>
    </header>
  );
}
