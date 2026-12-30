import { ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';

interface OrnateModalShellProps {
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: ReactNode;
  accent?: 'crimson' | 'sapphire' | 'gold';
}

/**
 * Shared ornate Nepalese pagoda-framed modal shell used across all six
 * kingdom & ruler dashboard popups (Research Lab, Storage House, Carvern Shop,
 * Treasure Summon House, Barracks, and Profile).
 */
export function OrnateModalShell({
  title,
  subtitle,
  maxWidthClass = 'max-w-[1060px]',
  onClose,
  children,
  accent = 'crimson',
}: OrnateModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const bannerGrad =
    accent === 'sapphire'
      ? 'from-[#1f4f85] via-[#133257] to-[#0c2038]'
      : accent === 'gold'
        ? 'from-[#9e6f1e] via-[#6e4a11] to-[#4a300a]'
        : 'from-[#a62c22] via-[#7c1d16] to-[#56110c]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-[2px] p-1.5 sm:p-3 [@media(max-height:520px)]:p-1"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`royal-modal royal-modal-${accent} relative w-full ${maxWidthClass} max-h-[94dvh] flex flex-col rounded-xl bg-gradient-to-b from-[#2c1c11] via-[#1d120b] to-[#130c07] border-2 border-[#e3b24e] shadow-[0_0_0_2px_rgba(24,14,8,0.95),0_0_0_4px_rgba(214,162,68,0.38),0_24px_60px_rgba(0,0,0,0.82)]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pagoda crest ornament centered along the top edge (auto-hides on short landscape screens) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:flex [@media(max-height:520px)]:hidden absolute -top-3.5 left-1/2 -translate-x-1/2 items-center justify-center"
        >
          <svg width="240" height="22" viewBox="0 0 240 22" fill="none">
            <path d="M12 18 L52 6 L120 2 L188 6 L228 18 L12 18 Z" fill="#8f241c" stroke="#f7d272" strokeWidth="1.5" />
            <path d="M74 14 L120 4 L166 14" stroke="#ffe8a6" strokeWidth="1.2" opacity="0.75" />
            <circle cx="120" cy="4" r="3" fill="#ffe8a6" />
          </svg>
        </div>

        {/* Carved corner brackets */}
        <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-3.5 h-3.5 border-t-2 border-l-2 border-[#ffe49c]/80 rounded-tl-sm" />
        <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-3.5 h-3.5 border-t-2 border-r-2 border-[#ffe49c]/80 rounded-tr-sm" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-3.5 h-3.5 border-b-2 border-l-2 border-[#ffe49c]/80 rounded-bl-sm" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-3.5 h-3.5 border-b-2 border-r-2 border-[#ffe49c]/80 rounded-br-sm" />

        {/* Crowned Header Banner */}
        <div className="royal-modal-header relative flex items-center justify-center px-11 pt-2 pb-1.5 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-1 border-b border-[#d6a244]/45 bg-gradient-to-b from-[#3d2514] to-[#24150c] rounded-t-[10px]">
          <div className={`px-5 sm:px-8 py-1 rounded-lg bg-gradient-to-b ${bannerGrad} border-2 border-[#f7d272] shadow-[inset_0_1px_0_rgba(255,244,200,0.45),0_4px_12px_rgba(0,0,0,0.55)] text-center`}>
            <h2 className="font-display text-sm sm:text-lg [@media(max-height:520px)]:text-sm font-bold tracking-wide text-[#fff1c7] leading-tight whitespace-nowrap">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[10px] text-[#f5d59c]/85 leading-none mt-0.5 truncate [@media(max-height:520px)]:hidden">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#c83328] to-[#7f1812] hover:from-[#e03e32] hover:to-[#9c2019] border-2 border-[#f7d272] text-[#fff6dc] flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.6)] cursor-pointer transition-transform active:scale-95"
          >
            <X className="w-4 h-4 stroke-[2.6]" />
          </button>
        </div>

        {/* Scrollable Inner Content */}
        <div className="royal-modal-content flex-1 overflow-y-auto ornate-scroll p-2 sm:p-3 [@media(max-height:520px)]:p-2 min-h-0">
          {children}
        </div>
      </div>
    </div>
  );
}
