import { Castle, Globe, Info, Sparkles } from 'lucide-react';

interface CastleActionRingProps {
  anchor: { view: 'world' | 'kingdom'; x: number; y: number };
  castleLevel: number;
  activeSkinName: string;
  enchantLevel: number;
  onToggleView: () => void;
  onOpenSkins: () => void;
  onOpenDetail: () => void;
}

/**
 * Floating 3-icon downward curve anchored directly BELOW the player's own castle
 * on both the World Map and inside Kingdom (keeping the spire, skin aura, and live
 * upgrade timer completely unobstructed above it):
 *   1. Inside Kingdom / World Map
 *   2. Skins & Enchant
 *   3. Detail Info
 */
export function CastleActionRing({
  anchor,
  castleLevel,
  activeSkinName,
  enchantLevel,
  onToggleView,
  onOpenSkins,
  onOpenDetail,
}: CastleActionRingProps) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  // Clamp center so the downward 3-button curve and header tag stay inside the viewport.
  const cx = Math.max(138, Math.min(vw - 138, anchor.x));
  const cy = Math.max(58, Math.min(vh - 160, anchor.y));
  const inKingdom = anchor.view === 'kingdom';

  return (
    <div
      className="fixed z-30 pointer-events-none select-none"
      style={{ left: `${cx}px`, top: `${cy}px`, transform: 'translate(-50%, 0%)' }}
      role="group"
      aria-label="Own Castle Quick Actions"
    >
      {/* 1. Left Flank (same w-12 h-12 circle, curved downward below castle) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleView();
        }}
        className="pointer-events-auto absolute -left-[104px] top-[12px] flex flex-col items-center gap-1 cursor-pointer group"
        aria-label={inKingdom ? 'Go to World Map' : 'Enter Kingdom'}
      >
        <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#2563eb] to-[#1e3a8a] border-2 border-[#fde047] shadow-[0_8px_20px_rgba(0,0,0,0.7)] flex items-center justify-center transition-transform duration-150 group-hover:scale-110">
          {inKingdom ? (
            <Globe className="w-5 h-5 text-[#fef08a]" />
          ) : (
            <Castle className="w-5 h-5 text-[#fef08a]" />
          )}
        </div>
        <span className="whitespace-nowrap rounded bg-[#0f172a]/95 border border-[#d6a244]/70 px-1.5 py-0.5 text-[9.5px] font-bold text-[#ffe49c] shadow">
          {inKingdom ? 'World Map' : 'Inside Kingdom'}
        </span>
      </button>

      {/* 2. Center Bottom (same w-13 h-13 circle, deepest point of downward curve) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenSkins();
        }}
        className="pointer-events-auto absolute left-1/2 top-[44px] -translate-x-1/2 flex flex-col items-center gap-1 cursor-pointer group"
        aria-label="Castle Skins and Enchanting"
      >
        <div className="w-13 h-13 rounded-full bg-gradient-to-b from-[#a855f7] to-[#6b21a8] border-2 border-[#fde047] shadow-[0_10px_24px_rgba(168,85,247,0.55)] flex items-center justify-center transition-transform duration-150 group-hover:scale-110">
          <Sparkles className="w-6 h-6 text-[#fef08a]" />
        </div>
        <span className="whitespace-nowrap rounded bg-[#0f172a]/95 border border-[#c084fc]/80 px-1.5 py-0.5 text-[9.5px] font-bold text-[#f3e8ff] shadow">
          Skins &amp; Enchant
        </span>
      </button>

      {/* 3. Right Flank (same w-12 h-12 circle, curved downward below castle) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenDetail();
        }}
        className="pointer-events-auto absolute left-[52px] top-[12px] flex flex-col items-center gap-1 cursor-pointer group"
        aria-label="Castle Detail Info"
      >
        <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#d97706] to-[#92400e] border-2 border-[#fde047] shadow-[0_8px_20px_rgba(0,0,0,0.7)] flex items-center justify-center transition-transform duration-150 group-hover:scale-110">
          <Info className="w-5 h-5 text-[#fef08a]" />
        </div>
        <span className="whitespace-nowrap rounded bg-[#0f172a]/95 border border-[#d6a244]/70 px-1.5 py-0.5 text-[9.5px] font-bold text-[#ffe49c] shadow">
          Detail Info
        </span>
      </button>

      {/* Compact Castle Header Tag cleanly tucked underneath the curve */}
      <div className="absolute left-1/2 top-[124px] -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#140d08]/95 border border-[#facc15]/80 px-2.5 py-0.5 text-[10.5px] font-bold text-[#ffe49c] shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
        Castle Lv.{castleLevel} · {activeSkinName}{enchantLevel > 0 ? ` +${enchantLevel}` : ''}
      </div>
    </div>
  );
}
