import { useEffect, useState } from 'react';
import { RoyalCrest, RoyalEmblem } from './RoyalCrest';
import {
  Clock,
  CornerDownLeft,
  Crown,
  HeartPulse,
  LogOut,
  Navigation,
  Pickaxe,
  Plus,
  Sparkles,
  Swords,
  Tag,
} from 'lucide-react';
import { sfx } from '../game/audio';
import { fmtCompact } from '../game/dashboardSystems';
import { RealmEngine } from '../game/engine';
import { formatCompactDuration } from '../game/pacing';
import { GameSnapshot, ResourceKey } from '../game/types';
import { FantasyIcon } from './FantasyIcon';
import { BuildingModalId } from './KingdomPanel';

interface TopBarProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  onOpenRanking: () => void;
  onOpenRewards: () => void;
  rewardsReadyCount: number;
  onOpenWheel?: () => void;
  wheelSpinsReady?: number;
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

function formatClock24(date: Date): string {
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  const ss = date.getSeconds().toString().padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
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
  onOpenWheel,
  wheelSpinsReady,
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
  const [showAllMissions, setShowAllMissions] = useState(false);
  const [clockText, setClockText] = useState(() => formatClock24(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setClockText(formatClock24(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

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
            title="Open Ruler Profile & VIP"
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

          {/* Live 24-hour local clock beside VIP */}
          <div
            className="hud-surface rounded-lg px-1.5 py-1.5 border border-[#d6a244]/65 flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
            title="Live Local Time (24-Hour)"
            aria-label={`Current local time ${clockText}`}
          >
            <Clock className="w-2.5 h-2.5 text-[#f7d272] shrink-0" />
            <span className="font-mono-num text-[9.5px] font-bold text-[#ffe49c] tracking-tight tabular-nums">
              {clockText}
            </span>
          </div>

          {/* Left-side alert & mission stack below Profile (Wounded Hospital chip + Live Missions) */}
          {(snap.kingdom.woundedTotal > 0 || snap.activeMissions.length > 0) && (
            <div className="fixed left-[max(8px,env(safe-area-inset-left))] top-[calc(max(6px,env(safe-area-inset-top))+48px)] z-20 flex flex-col items-start gap-1 pointer-events-auto max-w-[178px]">
              {snap.kingdom.woundedTotal > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.init();
                    engine.focusKingdomLandmark('hospital');
                  }}
                  title={`${snap.kingdom.woundedTotal} injured troops awaiting healing — Click to open Royal Hospital`}
                  aria-label={`Open Royal Hospital for ${snap.kingdom.woundedTotal} wounded troops`}
                  className="hud-surface rounded-lg px-1.5 py-1 border border-red-400/80 bg-[#2a0c0e]/92 hover:bg-[#3f1114] flex items-center gap-1.5 cursor-pointer transition-all w-full text-left shadow-[0_4px_12px_rgba(127,29,29,0.45)]"
                >
                  <span className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-red-300/45 bg-red-500/25">
                    <HeartPulse className="w-3.5 h-3.5 text-red-300 animate-pulse" />
                  </span>
                  <div className="flex flex-col leading-tight min-w-0 flex-1">
                    <span className="font-display text-[9.5px] font-bold text-red-200 truncate">
                      Wounded: {snap.kingdom.woundedTotal}
                    </span>
                    <span className="font-mono-num text-[8.5px] text-amber-200/90 whitespace-nowrap">
                      Tap to Heal · Hospital
                    </span>
                  </div>
                </button>
              )}
              {(showAllMissions ? snap.activeMissions : snap.activeMissions.slice(0, 4)).map((m) => {
                const isAttack = m.kind === 'attack';
                const isGather = m.kind === 'gather';
                const isReturn = m.kind === 'return';
                const accent = isAttack
                  ? 'border-red-400/60 text-red-200'
                  : isGather
                    ? 'border-emerald-400/60 text-emerald-200'
                    : isReturn
                      ? 'border-amber-400/60 text-amber-200'
                      : 'border-sky-400/60 text-sky-200';
                const barColor = isAttack ? '#ef4444' : isGather ? '#10b981' : isReturn ? '#fbbf24' : '#38bdf8';
                const isActiveAtTarget = m.phase === 'fighting' || m.phase === 'mining';
                const primaryTime = isActiveAtTarget && m.finishSec !== undefined
                  ? `${m.phase === 'mining' ? 'Mine' : 'Battle'} ${formatCompactDuration(m.finishSec)}`
                  : `ETA ${formatCompactDuration(m.etaSec)}`;
                return (
                  <button
                    key={m.squadId}
                    type="button"
                    onClick={() => { sfx.init(); engine.focusSquad(m.squadId); }}
                    title={`${m.targetName}${m.targetLevel ? ` Lv.${m.targetLevel}` : ''} · ${m.units} troops · ${m.km.toFixed(1)} km · ${primaryTime}${m.finishSec !== undefined && !isActiveAtTarget ? ` · Limit ${formatCompactDuration(m.finishSec)}` : ''}`}
                    className={`hud-surface rounded-lg px-1.5 py-1 border ${accent} flex items-center gap-1.5 hover:brightness-115 cursor-pointer transition-all w-full text-left`}
                  >
                    <span
                      className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-white/15"
                      style={{ backgroundColor: `${barColor}28` }}
                    >
                      {isAttack ? (
                        <Swords className="w-3.5 h-3.5 text-red-300" />
                      ) : isGather ? (
                        <Pickaxe className="w-3.5 h-3.5 text-emerald-300" />
                      ) : isReturn ? (
                        <CornerDownLeft className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <Navigation className="w-3.5 h-3.5 text-sky-300" />
                      )}
                    </span>
                    <div className="flex flex-col leading-tight min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 font-mono-num text-[9.5px] font-bold">
                        <span className="truncate text-[#ffe49c]">
                          {isAttack ? 'Atk' : isGather ? 'Mine' : isReturn ? 'Home' : 'Move'}
                          {m.targetLevel ? ` L${m.targetLevel}` : ''}
                        </span>
                        <span className="text-[#f7ebd1] shrink-0">{m.km.toFixed(1)}km</span>
                      </div>
                      <div className="flex items-center justify-between gap-1 font-mono-num text-[8.5px] text-slate-300">
                        <span className="whitespace-nowrap">{primaryTime}</span>
                        {!isActiveAtTarget && m.finishSec !== undefined && (
                          <span className="text-amber-300/90 whitespace-nowrap">
                            ~{formatCompactDuration(m.finishSec)}
                          </span>
                        )}
                      </div>
                      {m.remainingPct !== undefined && (
                        <div className="w-full h-1 rounded bg-[#0a0f18] overflow-hidden mt-0.5">
                          <div
                            className="h-full transition-all duration-300"
                            style={{ width: `${m.remainingPct}%`, backgroundColor: barColor }}
                          />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
              {snap.activeMissions.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllMissions((v) => !v)}
                  className="hud-surface rounded-md px-2 py-0.5 font-mono-num text-[8.5px] font-bold text-[#ffe49c] border border-[#d6a244]/40 cursor-pointer"
                >
                  {showAllMissions ? 'Show Less' : `+${snap.activeMissions.length - 4} more`}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Fixed Horizontal Resources Ribbon (Food, Wood, Stone, Gold, Crystal + '+') */}
        <div className="ml-auto flex items-center gap-1 pointer-events-auto min-w-0">
          <div
            aria-label="Kingdom Resources"
            className="hud-surface rounded-lg px-1 py-0.5 flex items-center gap-1 overflow-x-auto dock-scroll max-w-[calc(100vw-256px)] sm:max-w-none"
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

        {onOpenWheel && (
          <button
            type="button"
            onClick={() => { sfx.init(); onOpenWheel(); }}
            className="relative ornate-btn rounded-lg px-1.5 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap shrink-0 cursor-pointer"
            title="Spin Royal Fortune Wheel for Gold, Resources & Crystals"
          >
            <Sparkles className="w-[21px] h-[21px] text-[#fde047]" />
            <span className="text-[8.5px] font-bold text-[#fef08a]">Wheel</span>
            {(wheelSpinsReady ?? 0) > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#be123c] border border-[#fde047] font-mono-num text-[8px] font-bold text-[#fef08a] flex items-center justify-center">
                {wheelSpinsReady}
              </span>
            )}
          </button>
        )}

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
