import { useEffect, useState } from 'react';
import { Castle, Gem, X } from 'lucide-react';
import { getSpeedUpCrystalCost } from '../game/types';

export interface CastleTimerAnchor {
  view: 'world' | 'kingdom';
  x: number;
  y: number;
  jobId: number;
  fromLevel: number;
  toLevel: number;
  startedAt: number;
  endsAt: number;
  durationSec: number;
}

interface CastleUpgradeTimerChipProps {
  anchor: CastleTimerAnchor;
  crystals: number;
  onSpeedUp: (jobId: number) => void;
}

function formatTimer(remMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Live floating Castle Upgrade Timer chip anchored above the player's own castle
 * on both the World Map and inside Kingdom whenever an upgrade is running.
 * Clicking the chip opens a quick Speed Up confirmation with exact crystal cost.
 */
export function CastleUpgradeTimerChip({
  anchor,
  crystals,
  onSpeedUp,
}: CastleUpgradeTimerChipProps) {
  const [now, setNow] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setConfirmOpen(false);
  }, [anchor.jobId]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const cx = Math.max(88, Math.min(vw - 88, anchor.x));
  const cy = Math.max(58, Math.min(vh - 110, anchor.y));

  const totalMs = Math.max(1000, anchor.endsAt - anchor.startedAt);
  const remMs = Math.max(0, anchor.endsAt - now);
  const pct = Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100));
  const speedCost = getSpeedUpCrystalCost(remMs);
  const canAfford = crystals >= speedCost;

  return (
    <div
      className="fixed z-30 pointer-events-none select-none flex flex-col items-center gap-1.5"
      style={{ left: `${cx}px`, top: `${cy}px`, transform: 'translate(-50%, -100%)' }}
    >
      {confirmOpen && (
        <div
          className="pointer-events-auto rounded-xl bg-[#140d08]/95 border-2 border-[#facc15] px-2.5 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.85)] flex flex-col items-center gap-1.5 min-w-[164px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-[10.5px] font-black text-[#ffe49c]">
              Speed Up Lv.{anchor.toLevel}?
            </span>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="text-amber-200/70 hover:text-amber-100 cursor-pointer"
              aria-label="Close Speed Up"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            disabled={!canAfford}
            onClick={() => {
              onSpeedUp(anchor.jobId);
              setConfirmOpen(false);
            }}
            className="w-full ornate-btn-gold rounded-lg px-2.5 py-1 text-[10.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <Gem className="w-3 h-3 text-[#0c4a6e]" />
            <span>Instant ({speedCost} C)</span>
          </button>
          {!canAfford && (
            <span className="text-[9.5px] text-rose-300 font-semibold">
              Need {speedCost} Crystals
            </span>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setConfirmOpen((v) => !v);
        }}
        className="pointer-events-auto rounded-xl bg-[#140d08]/95 border-2 border-[#f59e0b] hover:border-[#fde047] px-2.5 py-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.78)] flex items-center gap-2 cursor-pointer transition-transform duration-150 hover:scale-105"
        aria-label={`Castle upgrading to level ${anchor.toLevel}, ${formatTimer(remMs)} remaining. Click to speed up.`}
      >
        <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-[#d97706] to-[#78350f] border border-[#fde047] flex items-center justify-center shrink-0">
          <Castle className="w-4 h-4 text-[#fef08a]" />
        </div>
        <div className="flex flex-col items-start min-w-[84px]">
          <div className="w-full flex items-center justify-between gap-1.5 leading-none">
            <span className="text-[9.5px] font-bold text-[#fde68a]">
              → Lv.{anchor.toLevel}
            </span>
            <span className="font-mono-num text-[10.5px] font-black text-white">
              {formatTimer(remMs)}
            </span>
          </div>
          <div className="w-full h-1.5 mt-1 rounded-full bg-[#2a1d10] border border-[#d6a244]/50 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fde047] transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </button>
    </div>
  );
}
