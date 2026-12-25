import {
  CloudRain,
  CloudSnow,
  Crown,
  Grid3x3,
  Home,
  LayoutDashboard,
  LogOut,
  Moon,
  Music,
  Plus,
  Sun,
  Sunrise,
  Tag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sfx } from '../game/audio';
import { fmtCompact } from '../game/dashboardSystems';
import { RealmEngine } from '../game/engine';
import { GameSnapshot, ResourceKey, TIME_MODES } from '../game/types';
import { FantasyIcon } from './FantasyIcon';
import { BuildingModalId } from './KingdomPanel';

interface TopBarProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  onOpenSave: () => void;
  sfxOn: boolean;
  onToggleSfx: () => void;
  showDashboard: boolean;
  onToggleDashboard: () => void;
  onOpenRanking: () => void;
  onOpenQuests: () => void;
  onOpenRewards: () => void;
  onOpenMail: () => void;
  rewardsReadyCount: number;
  unreadMailCount: number;
  rulerName: string;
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
 * - Top-Left: King Profile plaque + VIP tier badge (works in both Kingdom & World Map).
 * - Top-Right (pinned upward-right): Fixed horizontal Resources Bar (Food, Wood, Stone, Gold, Crystal + quick '+' buttons) + Settings gear.
 * - Sub-header Strip (below Top-Left): Compact single-line action & utility controls keeping the center battlefield wide open.
 */
export function TopBar({
  snap,
  engine,
  onOpenSave,
  sfxOn,
  onToggleSfx,
  showDashboard,
  onToggleDashboard,
  onOpenRanking,
  onOpenQuests,
  onOpenRewards,
  onOpenMail,
  rewardsReadyCount,
  unreadMailCount,
  rulerName,
  rulerLevel,
  vipLevel,
  totalPower,
  profileBadgeCount = 0,
  onOpenProfile,
  onOpenModal,
  onSignOff,
}: TopBarProps) {
  const timeIcon =
    TIME_MODES[snap.timeModeIdx].id === 'day' ? (
      <Sun className="w-3.5 h-3.5 text-amber-300" />
    ) : TIME_MODES[snap.timeModeIdx].id === 'dusk' ? (
      <Sunrise className="w-3.5 h-3.5 text-orange-300" />
    ) : (
      <Moon className="w-3.5 h-3.5 text-sky-300" />
    );

  const weatherIcon =
    snap.weather === 'rain' ? (
      <CloudRain className="w-3.5 h-3.5 text-sky-300" />
    ) : snap.weather === 'snow' ? (
      <CloudSnow className="w-3.5 h-3.5 text-slate-100" />
    ) : (
      <Sun className="w-3.5 h-3.5 text-[#f7d272]" />
    );

  const inKingdom = snap.viewMode === 'kingdom';

  return (
    <header className="fixed top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-3 z-20 flex flex-col gap-1.5 pointer-events-none">
      {/* ROW 1: Top-Left King Profile & VIP  <--->  Top-Right Fixed Resources Bar (League of Kingdoms style) */}
      <div className="flex flex-wrap md:flex-nowrap items-start justify-between gap-1.5 lg:gap-2">
        {/* Top-Left: King Profile Plaque + VIP Badge */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={() => { sfx.init(); onOpenProfile('profile'); }}
            className="relative hud-surface rounded-xl pl-1.5 pr-2 lg:pr-2.5 py-1 flex items-center gap-1.5 lg:gap-2 hover:border-[#ffe49c] cursor-pointer transition-colors shrink-0"
            title="Open Ruler Profile, Quests, Inventory & Reports"
            aria-label="Open Ruler Profile"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#9c2820] to-[#56110c] border border-[#f7d272] flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-[#ffe49c]" />
            </div>
            <div className="flex flex-col items-start leading-tight text-left">
              <span className="font-display text-[11px] font-bold text-[#ffe49c] whitespace-nowrap max-w-[78px] lg:max-w-[96px] truncate">
                {rulerName}
              </span>
              <span className="font-mono-num text-[9.5px] text-[#e5cfa8] whitespace-nowrap">
                Lv.{rulerLevel} · {totalPower.toLocaleString()}
              </span>
            </div>
            {profileBadgeCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#dc2626] border border-[#ffe49c] font-mono-num text-[9px] font-bold text-white flex items-center justify-center">
                {profileBadgeCount > 9 ? '9+' : profileBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => { sfx.init(); onOpenProfile('vip'); }}
            className="rounded-xl px-2 lg:px-2.5 py-2 bg-gradient-to-b from-[#6b21a8] to-[#3b0764] border border-[#e9d5ff]/75 hover:border-[#fde047] font-display text-[10.5px] font-bold text-[#fde047] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
            title="View VIP Benefits & Daily Chest"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>VIP {vipLevel}</span>
          </button>
        </div>

        {/* Top-Right: Fixed Horizontal Resources Ribbon (Food, Wood, Stone, Gold, Crystal + '+' + Settings) */}
        <div className="ml-auto flex items-center gap-1 lg:gap-1.5 pointer-events-auto max-w-full min-w-0">
          <div
            aria-label="Kingdom Resources"
            className="hud-surface rounded-xl px-1 lg:px-2 py-1 flex items-center gap-1 lg:gap-1.5 overflow-x-auto dock-scroll max-w-[calc(100vw-68px)] md:max-w-none"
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
                  className="group relative flex items-center gap-1 rounded-lg bg-[#140c07]/85 hover:bg-[#24160c] border border-[#d6a244]/35 hover:border-[#f7d272] pl-1 pr-1 py-0.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <FantasyIcon name={key} size={19} />
                  <div className="flex flex-col items-end leading-none pr-0.5 min-w-[30px] lg:min-w-[34px]">
                    <span className={`font-mono-num text-[11px] lg:text-[12px] font-bold ${colorClass}`}>
                      {fmtCompact(rawVal)}
                    </span>
                    {rate && (
                      <span className="hidden lg:inline font-mono-num text-[8.5px] text-[#8fd16f] mt-[1px]">
                        {rate}
                      </span>
                    )}
                  </div>
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 rounded-sm bg-gradient-to-b from-[#3f9e34] to-[#1f5c18] border border-[#a7f3d0]/60 text-white flex items-center justify-center group-hover:brightness-115 shrink-0"
                  >
                    <Plus className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => { sfx.init(); onOpenSave(); }}
            className="hud-surface rounded-xl p-2 hover:border-[#ffe49c] flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
            title="Settings & Cloud Save"
            aria-label="Open settings"
          >
            <FantasyIcon name="settings" size={20} />
          </button>

          {onSignOff && (
            <button
              type="button"
              onClick={() => { sfx.init(); onSignOff(); }}
              className="hud-surface rounded-xl p-2 hover:border-[#f87171] text-[#fca5a5] hover:text-white flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
              title="Save & Sign Off"
              aria-label="Sign off"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ROW 2: Compact Left Action & Mainland Utility Bar (clears Top-Right Resources & World Minimap!) */}
      <div
        className={`flex items-center gap-1.5 overflow-x-auto dock-scroll pointer-events-auto pb-0.5 ${
          inKingdom ? 'max-w-full' : 'max-w-full md:max-w-[calc(100vw-156px)]'
        }`}
      >
        <button
          type="button"
          onClick={() => { sfx.init(); engine.toggleViewMode(); }}
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            inKingdom ? 'ornate-btn-active' : 'ornate-btn'
          }`}
          title="Switch between Kingdom Courtyard and World Map (K)"
        >
          <FantasyIcon name={inKingdom ? 'world_map' : 'kingdom'} size={18} />
          <span>{inKingdom ? 'World Map' : 'Kingdom'}</span>
        </button>

        {!inKingdom && (
          <button
            type="button"
            onClick={() => { sfx.init(); engine.spawnMonsterWave(); }}
            className="ornate-btn-danger rounded-lg px-2.5 py-1 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            title="Spawn Battle Monster Wave"
          >
            <FantasyIcon name="battle" size={18} />
            <span>Battle</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => { sfx.init(); onOpenRanking(); }}
          className="ornate-btn rounded-lg px-2 py-1 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Kingdom Rankings"
        >
          <FantasyIcon name="ranking" size={18} />
          <span className="hidden sm:inline">Ranking</span>
        </button>

        <button
          type="button"
          onClick={() => { sfx.init(); onOpenQuests(); }}
          className="ornate-btn rounded-lg px-2 py-1 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Quests"
        >
          <FantasyIcon name="quests" size={18} />
          <span className="hidden sm:inline">Quests</span>
          {snap.claimableQuestsCount > 0 && (
            <span className="font-mono-num text-[10px] font-bold text-[#4ade80]">
              {snap.claimableQuestsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => { sfx.init(); onOpenRewards(); }}
          className="ornate-btn rounded-lg px-2 py-1 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Royal Rewards & Tribute Chests"
        >
          <FantasyIcon name="rewards" size={18} />
          <span className="hidden sm:inline">Rewards</span>
          {rewardsReadyCount > 0 && (
            <span className="font-mono-num text-[10px] font-bold text-[#f7d272]">
              {rewardsReadyCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => { sfx.init(); onOpenMail(); }}
          className="ornate-btn rounded-lg px-2 py-1 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Royal Mail & Battle Reports"
        >
          <FantasyIcon name="mail" size={18} />
          <span className="hidden sm:inline">Mail</span>
          {unreadMailCount > 0 && (
            <span className="font-mono-num text-[10px] font-bold text-[#38bdf8]">
              {unreadMailCount}
            </span>
          )}
        </button>

        {/* Army & Combat Quick-Read Chip */}
        <div
          className="hidden md:flex hud-surface rounded-lg px-2 py-1 items-center gap-2 text-[11px] shrink-0"
          title={`Citadel Lv.${snap.citadelLevel} · Inside: ${snap.garrison.magar} Magar · ${snap.garrison.limbu} Limbu · ${snap.garrison.thakuri} Thakuri | March Limit: ${snap.marchLimit} | Shrines C:${snap.shrineBuffs.capturedC} B:${snap.shrineBuffs.capturedB} A:${snap.shrineBuffs.capturedA}`}
        >
          <span className="flex items-center gap-1 whitespace-nowrap font-mono-num text-[#f7ebd1]">
            <FantasyIcon name="troops" size={15} />
            {snap.troopCount}/{snap.garrisonCapacity}
          </span>
          <span className="text-[#d6a244]/40" aria-hidden="true">·</span>
          <span className="flex items-center gap-1 whitespace-nowrap font-mono-num text-[#fca5a5]">
            <FantasyIcon name="monster" size={15} />
            {snap.kills}
          </span>
        </div>

        <button
          type="button"
          onClick={() => { sfx.init(); onToggleDashboard(); }}
          className={`rounded-lg px-2 py-1.5 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
            showDashboard ? 'ornate-btn-active' : 'ornate-btn'
          }`}
          title="Open Function Dashboard"
          aria-label="Dashboard"
        >
          <LayoutDashboard className="w-3.5 h-3.5 text-[#f7d272]" />
        </button>

        <button
          type="button"
          onClick={() => {
            sfx.init();
            if (inKingdom) engine.centerKingdomView();
            else engine.focusOwnCitadel();
          }}
          className="ornate-btn rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer"
          title={inKingdom ? 'Center Kingdom Courtyard (H)' : 'Center on Citadel (H)'}
          aria-label={inKingdom ? 'Center Courtyard' : 'Center on Citadel'}
        >
          <Home className="w-3.5 h-3.5 text-[#f7d272]" />
        </button>

        {!inKingdom ? (
          <button
            type="button"
            onClick={() => { sfx.init(); engine.toggleGrid(); }}
            className={`rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer ${
              snap.showGrid ? 'ornate-btn-active' : 'ornate-btn'
            }`}
            title="Toggle Tile Grid (G)"
            aria-label="Toggle Tile Grid"
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => { sfx.init(); engine.toggleKingdomLabels(); }}
            className={`rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer ${
              snap.showKingdomLabels ? 'ornate-btn-active' : 'ornate-btn'
            }`}
            title="Toggle Kingdom Building Labels"
            aria-label="Toggle Labels"
          >
            <Tag className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => { sfx.init(); engine.cycleTimeMode(); }}
          className="ornate-btn rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer"
          title={`Lighting: ${TIME_MODES[snap.timeModeIdx].label} (N)`}
          aria-label="Cycle Lighting"
        >
          {timeIcon}
        </button>

        <button
          type="button"
          onClick={() => { sfx.init(); engine.cycleWeather(); }}
          className="ornate-btn rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer"
          title={`Weather: ${snap.weather}`}
          aria-label="Cycle Weather"
        >
          {weatherIcon}
        </button>

        <button
          type="button"
          onClick={() => { sfx.init(); engine.setMusicMuted(!snap.musicMuted); }}
          className={`rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer ${
            !snap.musicMuted && sfxOn ? 'ornate-btn-active' : 'ornate-btn opacity-75'
          }`}
          aria-label={snap.musicMuted ? 'Enable background music' : 'Mute background music'}
          aria-pressed={!snap.musicMuted}
          title={snap.musicMuted ? 'Enable Background Music' : 'Mute Background Music'}
        >
          <Music className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleSfx}
          className="ornate-btn rounded-lg px-2 py-1.5 text-xs flex items-center whitespace-nowrap shrink-0 cursor-pointer"
          aria-label={sfxOn ? 'Mute audio' : 'Unmute audio'}
        >
          {sfxOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-[#c8b08a]" />}
        </button>
      </div>
    </header>
  );
}
