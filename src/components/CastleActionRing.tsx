import { Castle, Globe, Info, Sparkles, X } from 'lucide-react';

interface CastleActionRingProps {
  anchor: { view: 'world' | 'kingdom'; x: number; y: number };
  castleLevel: number;
  activeSkinName: string;
  enchantLevel: number;
  onToggleView: () => void;
  onOpenSkins: () => void;
  onOpenDetail: () => void;
  onClose?: () => void;
}

/**
 * Compact merged horizontal castle action bar pinned cleanly at bottom-center.
 * Combines Inside Kingdom / World Map, Skins & Enchant, and Detail Info into one
 * small-icon bar that stays fixed in place while dragging or panning the map.
 */
export function CastleActionRing({
  anchor,
  castleLevel,
  activeSkinName,
  enchantLevel,
  onToggleView,
  onOpenSkins,
  onOpenDetail,
  onClose,
}: CastleActionRingProps) {
  const inKingdom = anchor.view === 'kingdom';

  return (
    <div
      className="fixed bottom-[78px] sm:bottom-[88px] left-1/2 -translate-x-1/2 z-30 select-none pointer-events-auto"
      role="group"
      aria-label="Own Castle Quick Actions"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="flex flex-col rounded-xl bg-[#140d08]/95 border border-[#d6a244]/75 shadow-[0_10px_28px_rgba(0,0,0,0.75)] backdrop-blur-md overflow-hidden min-w-[238px]">
        {/* Compact integrated header strip */}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 bg-[#1f140c]/95 border-b border-[#d6a244]/30">
          <span className="text-[10px] font-bold text-[#ffe49c] whitespace-nowrap truncate max-w-[196px]">
            Castle Lv.{castleLevel} · {activeSkinName}
            {enchantLevel > 0 ? ` +${enchantLevel}` : ''}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label="Close castle bar"
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Single compact horizontal row with 3 small icons & tiny short labels below */}
        <div className="flex items-stretch divide-x divide-[#d6a244]/20">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleView();
            }}
            className="flex-1 flex flex-col items-center justify-center gap-1 px-3 py-2 hover:bg-blue-500/15 active:scale-95 transition-all cursor-pointer group"
            aria-label={inKingdom ? 'Go to World Map' : 'Enter Kingdom'}
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e3a8a] border border-[#fde047]/80 flex items-center justify-center shadow group-hover:brightness-110 transition-all">
              {inKingdom ? (
                <Globe className="w-4 h-4 text-[#fef08a]" />
              ) : (
                <Castle className="w-4 h-4 text-[#fef08a]" />
              )}
            </span>
            <span className="text-[9.5px] font-semibold leading-none text-[#e0f2fe] whitespace-nowrap">
              {inKingdom ? 'World' : 'Kingdom'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenSkins();
            }}
            className="flex-1 flex flex-col items-center justify-center gap-1 px-3 py-2 hover:bg-purple-500/15 active:scale-95 transition-all cursor-pointer group"
            aria-label="Castle Skins and Enchanting"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#9333ea] to-[#581c87] border border-[#fde047]/80 flex items-center justify-center shadow group-hover:brightness-110 transition-all">
              <Sparkles className="w-4 h-4 text-[#fef08a]" />
            </span>
            <span className="text-[9.5px] font-semibold leading-none text-[#f3e8ff] whitespace-nowrap">
              Skins
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
            className="flex-1 flex flex-col items-center justify-center gap-1 px-3 py-2 hover:bg-amber-500/15 active:scale-95 transition-all cursor-pointer group"
            aria-label="Castle Detail Info"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#d97706] to-[#78350f] border border-[#fde047]/80 flex items-center justify-center shadow group-hover:brightness-110 transition-all">
              <Info className="w-4 h-4 text-[#fef08a]" />
            </span>
            <span className="text-[9.5px] font-semibold leading-none text-[#fef3c7] whitespace-nowrap">
              Info
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
