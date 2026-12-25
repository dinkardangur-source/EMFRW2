import { Navigation2 } from 'lucide-react';
import { sfx } from '../game/audio';
import { RealmEngine } from '../game/engine';
import { GameSnapshot, HOME_X, HOME_Y, WORLD_TILE_KM, getCompassInfo } from '../game/types';
import { FantasyIcon } from './FantasyIcon';

interface BuildDockProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  onGoToCitadel: () => void;
}

function formatCompactKm(km: number): string {
  if (!Number.isFinite(km) || km < 0.05) return '0 km';
  if (km < 1) return `${km.toFixed(2)} km`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function BuildDock({ snap, onGoToCitadel }: BuildDockProps) {
  const sel = snap.selected;
  const area = snap.selectedArea;

  const selDistKm =
    sel && typeof sel.distanceKm === 'number' && Number.isFinite(sel.distanceKm)
      ? sel.distanceKm
      : null;
  const selLabel = sel && sel.compassLabel ? sel.compassLabel : null;

  let targetName = '';
  let distanceKm: number | null = null;
  let compassLabel: string | null = null;
  let bearingDeg = 0;
  let showReadoutBar = false;

  if (sel && selDistKm !== null && selLabel !== null) {
    targetName = sel.name;
    distanceKm = selDistKm;
    compassLabel = selLabel;
    bearingDeg = Math.round(sel.bearingDeg ?? 0);
    showReadoutBar = true;
  } else if (area && Number.isFinite(area.distanceKm)) {
    targetName = `${area.name} (${area.tx}, ${area.ty})`;
    distanceKm = area.distanceKm;
    compassLabel = area.compassLabel;
    bearingDeg = Math.round(area.bearingDeg);
    showReadoutBar = true;
  } else if (snap.viewMode === 'world') {
    const citadel = snap.minimapBuildings.find((b) => !b.isEnemy && b.isCastle);
    const homeX = citadel ? citadel.x : HOME_X + 0.5;
    const homeZ = citadel ? citadel.z : HOME_Y + 0.5;
    const comp = getCompassInfo(snap.camX - homeX, snap.camY - homeZ, WORLD_TILE_KM);
    distanceKm = comp.km;
    compassLabel = comp.label;
    bearingDeg = Math.round(comp.bearingDeg);
    targetName = snap.biomeName || 'World Area';
    showReadoutBar = comp.km >= 1.5;
  }

  const isAtHome = distanceKm !== null && distanceKm < 0.05;
  const isDistantTarget = (!!sel || !!area) && distanceKm !== null && distanceKm >= 5;
  const iconKmText = distanceKm !== null ? formatCompactKm(distanceKm) : '0 km';

  const formattedRange =
    distanceKm === null || !compassLabel
      ? ''
      : isAtHome
        ? '0.00 km (Citadel)'
        : compassLabel.includes(' · ')
          ? compassLabel.replace(' · ', ` ${bearingDeg}° · `)
          : `${bearingDeg}° · ${compassLabel}`;

  const ariaLabel = showReadoutBar
    ? `Go to Kingdom Citadel — ${targetName} is ${formattedRange} from Citadel`
    : `Go to Kingdom Citadel (${iconKmText} away)`;
  const titleText = showReadoutBar
    ? `Click to go directly to Kingdom Citadel (H) — ${targetName}: ${formattedRange}`
    : 'Click to go directly to Kingdom Citadel (H)';

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
      {showReadoutBar && (
        <div
          role="status"
          aria-live="polite"
          className="ornate-compass-readout rounded-lg px-3 py-1.5 flex items-center gap-2 pointer-events-auto max-w-[calc(100vw-128px)] sm:max-w-[calc(100vw-320px)]"
        >
          <span
            className="flex items-center justify-center shrink-0"
            title={isAtHome ? 'At Kingdom Citadel' : `Bearing ${bearingDeg}°`}
          >
            <Navigation2
              className={`ornate-compass-arrow w-3.5 h-3.5 transition-transform duration-200 ${
                isAtHome ? 'text-[#8fd16f]' : 'text-[#f7d272]'
              }`}
              style={{ transform: `rotate(${isAtHome ? 0 : bearingDeg}deg)` }}
            />
          </span>
          <div className="flex items-center gap-1.5 min-w-0 text-[11px] sm:text-xs leading-none">
            <span className="font-semibold text-[#f7ebd1] truncate max-w-[92px] sm:max-w-[172px]">
              {targetName}
            </span>
            <span className="text-[#c8b08a]/75 shrink-0" aria-hidden="true">·</span>
            <span className="font-mono-num font-bold text-[#ffe49c] whitespace-nowrap shrink-0">
              {formattedRange}
            </span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          sfx.init();
          onGoToCitadel();
        }}
        aria-label={ariaLabel}
        title={titleText}
        className={`relative pointer-events-auto z-10 w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-full flex items-center justify-center cursor-pointer hover:scale-[1.06] active:scale-95 ornate-compass-btn ${
          isAtHome && snap.viewMode === 'world' ? 'ornate-compass-btn-active' : ''
        } ${isDistantTarget ? 'ornate-compass-btn-distant' : ''}`}
      >
        {/* Subtle cardinal rim tick marks */}
        <span
          aria-hidden="true"
          className="absolute top-[2px] left-1/2 -translate-x-1/2 w-[2px] h-[5px] rounded-full bg-[#ffe8a3]/90 pointer-events-none"
        />
        <span
          aria-hidden="true"
          className="absolute left-[2px] top-1/2 -translate-y-1/2 h-[2px] w-[5px] rounded-full bg-[#d6a244]/75 pointer-events-none"
        />
        <span
          aria-hidden="true"
          className="absolute right-[2px] top-1/2 -translate-y-1/2 h-[2px] w-[5px] rounded-full bg-[#d6a244]/75 pointer-events-none"
        />
        <span className="flex items-center justify-center -translate-y-[3px] sm:hidden">
          <FantasyIcon name="compass" size={34} />
        </span>
        <span className="hidden sm:flex items-center justify-center -translate-y-[3px]">
          <FantasyIcon name="compass" size={38} />
        </span>
        <span
          aria-hidden="true"
          className={`absolute bottom-[3px] left-1/2 -translate-x-1/2 font-mono-num text-[9px] font-bold leading-none px-1.5 py-[1.5px] rounded-full bg-[#140c06]/95 border whitespace-nowrap pointer-events-none shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${
            isAtHome
              ? 'border-[#8fd16f]/70 text-[#b7eba0]'
              : 'border-[#e6b553]/80 text-[#ffe49c]'
          }`}
        >
          {iconKmText}
        </span>
      </button>
    </div>
  );
}
