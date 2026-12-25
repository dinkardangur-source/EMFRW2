import {
  Award,
  Coins,
  Crown,
  FastForward,
  Flag,
  Flame,
  FlaskConical,
  Footprints,
  Gem,
  Gift,
  Hammer,
  Handshake,
  Heart,
  HeartPulse,
  Hourglass,
  Pickaxe,
  ScrollText,
  Shield,
  ShoppingCart,
  Sparkles,
  Star,
  Sword,
  Swords,
  Target,
  TowerControl,
  Trophy,
  Wheat,
} from 'lucide-react';
import { InventoryItemDef, TechNodeDef } from '../game/dashboardSystems';
import { FantasyIcon } from './FantasyIcon';

/** Crisp procedural icon helper for Research Lab nodes. */
export function TechNodeIcon({ iconKey, className = 'w-5 h-5' }: { iconKey: TechNodeDef['iconKey']; className?: string }) {
  switch (iconKey) {
    case 'hourglass': return <Hourglass className={`${className} text-[#7dd3fc]`} />;
    case 'swords': return <Swords className={`${className} text-[#fca5a5]`} />;
    case 'shield': return <Shield className={`${className} text-[#93c5fd]`} />;
    case 'heart': return <Heart className={`${className} text-[#f87171]`} />;
    case 'wheat': return <Wheat className={`${className} text-[#f7d272]`} />;
    case 'hammer': return <Hammer className={`${className} text-[#fbbf24]`} />;
    case 'coins': return <Coins className={`${className} text-[#fde047]`} />;
    case 'pickaxe': return <Pickaxe className={`${className} text-[#86efac]`} />;
    case 'boot': return <Footprints className={`${className} text-[#fdba74]`} />;
    case 'cart': return <ShoppingCart className={`${className} text-[#f5d0a9]`} />;
    case 'bow': return <Target className={`${className} text-[#6ee7b7]`} />;
    case 'crown': return <Crown className={`${className} text-[#fde047]`} />;
    case 'tower': return <TowerControl className={`${className} text-[#67e8f9]`} />;
    case 'wall': return <Shield className={`${className} text-[#cbd5e1]`} />;
    case 'handshake': return <Handshake className={`${className} text-[#93c5fd]`} />;
    case 'flag': return <Flag className={`${className} text-[#f87171]`} />;
    case 'gem': return <Gem className={`${className} text-[#7dd3fc]`} />;
  }
}

/** Crisp procedural icon helper for Inventory, Carvern Shop, and Summon items. */
export function ItemGlyph({ iconKey, size = 28 }: { iconKey: InventoryItemDef['iconKey']; size?: number }) {
  const cls = 'shrink-0';
  const px = { width: size, height: size };
  switch (iconKey) {
    case 'food': return <FantasyIcon name="food" size={size} />;
    case 'wood': return <FantasyIcon name="wood" size={size} />;
    case 'stone': return <FantasyIcon name="stone" size={size} />;
    case 'gold': return <FantasyIcon name="gold" size={size} />;
    case 'crystal': return <FantasyIcon name="crystal" size={size} />;
    case 'speedup': return <FastForward style={px} className={`${cls} text-[#4ade80]`} />;
    case 'flask': return <FlaskConical style={px} className={`${cls} text-[#38bdf8]`} />;
    case 'helm': return <Shield style={px} className={`${cls} text-[#fde047]`} />;
    case 'heal': return <HeartPulse style={px} className={`${cls} text-[#fb7185]`} />;
    case 'chest': return <Gift style={px} className={`${cls} text-[#c084fc]`} />;
    case 'scroll': return <ScrollText style={px} className={`${cls} text-[#f5d08a]`} />;
    case 'sword': return <Sword style={px} className={`${cls} text-[#fca5a5]`} />;
    case 'armor': return <Crown style={px} className={`${cls} text-[#f7d272]`} />;
    case 'amulet': return <Sparkles style={px} className={`${cls} text-[#67e8f9]`} />;
    case 'shard': return <Gem style={px} className={`${cls} text-[#a78bfa]`} />;
  }
}

export function AchievementGlyph({ iconKey, className = 'w-6 h-6' }: { iconKey: 'swords' | 'handshake' | 'chest' | 'trophy' | 'star'; className?: string }) {
  switch (iconKey) {
    case 'swords': return <Swords className={`${className} text-[#f7d272]`} />;
    case 'handshake': return <Handshake className={`${className} text-[#60a5fa]`} />;
    case 'chest': return <Gift className={`${className} text-[#6ee7b7]`} />;
    case 'trophy': return <Trophy className={`${className} text-[#fde047]`} />;
    case 'star': return <Star className={`${className} text-[#e879f9]`} />;
  }
}

/** Stylized ornate Nepalese pagoda building emblem (procedural SVG — zero broken image crops). */
export function PagodaCrest({
  variant,
  level,
  className = 'w-full h-28',
}: {
  variant: 'research' | 'storage' | 'shop' | 'summon' | 'barracks' | 'ruler';
  level?: number;
  className?: string;
}) {
  const palette =
    variant === 'research'
      ? { skyTop: '#163868', skyBot: '#2d6ea8', roof: '#8f241c', wall: '#efe2c6', glow: '#5ce1e6' }
      : variant === 'storage'
        ? { skyTop: '#244b7a', skyBot: '#5e8fc2', roof: '#992c24', wall: '#ebd5b0', glow: '#f7d272' }
        : variant === 'shop'
          ? { skyTop: '#1f4f73', skyBot: '#6c9ec4', roof: '#a03324', wall: '#f2ddba', glow: '#fbbf24' }
          : variant === 'summon'
            ? { skyTop: '#2c1f63', skyBot: '#6b3fa0', roof: '#b32d22', wall: '#f4dfbc', glow: '#f7d272' }
            : variant === 'barracks'
              ? { skyTop: '#2c4866', skyBot: '#7ea2bf', roof: '#8b241c', wall: '#e8d6b8', glow: '#fca5a5' }
              : { skyTop: '#284d7a', skyBot: '#7ca7cf', roof: '#9c221a', wall: '#f3e1c2', glow: '#f7d272' };

  return (
    <div className={`relative overflow-hidden rounded-lg border-2 border-[#d6a244]/75 bg-[#120b07] ${className}`}>
      <svg viewBox="0 0 260 128" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`sky-${variant}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.skyTop} />
            <stop offset="100%" stopColor={palette.skyBot} />
          </linearGradient>
          <radialGradient id={`halo-${variant}`} cx="50%" cy="46%" r="36%">
            <stop offset="0%" stopColor={palette.glow} stopOpacity="0.65" />
            <stop offset="100%" stopColor={palette.glow} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="260" height="128" fill={`url(#sky-${variant})`} />
        {/* Himalayan ridge silhouettes */}
        <polygon points="0,98 38,52 72,78 112,38 156,74 196,44 238,76 260,60 260,128 0,128" fill="#1e2f4a" opacity="0.55" />
        <polygon points="112,38 128,54 118,52 106,56 98,51" fill="#edf4ff" opacity="0.7" />
        <polygon points="196,44 210,58 198,56 184,58" fill="#edf4ff" opacity="0.65" />
        <rect y="94" width="260" height="34" fill="#2c4a26" />
        <ellipse cx="130" cy="60" rx="68" ry="42" fill={`url(#halo-${variant})`} />

        {/* Courtyard Pagoda Base */}
        <rect x="64" y="88" width="132" height="18" rx="2" fill="#8f785c" stroke="#f7d272" strokeWidth="1" />
        <rect x="86" y="64" width="88" height="28" fill={palette.wall} stroke="#61371a" strokeWidth="1.5" />
        {/* Doorway */}
        <rect x="120" y="72" width="20" height="20" rx="3" fill="#3b1d0c" stroke="#f7d272" strokeWidth="1.2" />
        {/* Tier 1 Roof */}
        <polygon points="72,66 130,44 188,66" fill={palette.roof} stroke="#f7d272" strokeWidth="1.5" />
        {/* Tier 2 */}
        <rect x="102" y="34" width="56" height="18" fill={palette.wall} stroke="#61371a" strokeWidth="1.2" />
        <polygon points="90,38 130,18 170,38" fill={palette.roof} stroke="#f7d272" strokeWidth="1.4" />
        {/* Spire */}
        <line x1="130" y1="18" x2="130" y2="6" stroke="#ffe8a6" strokeWidth="2.5" />
        <circle cx="130" cy="6" r="3.5" fill="#ffe8a6" />

        {/* Variant Centerpiece Accent */}
        {variant === 'research' && (
          <g>
            <circle cx="130" cy="54" r="10" fill={palette.glow} opacity="0.9" stroke="#ffffff" strokeWidth="1.5" />
            <circle cx="130" cy="54" r="15" fill="none" stroke={palette.glow} strokeWidth="1.2" strokeDasharray="3 2" />
          </g>
        )}
        {variant === 'storage' && (
          <g>
            <rect x="52" y="84" width="16" height="14" rx="2" fill="#b47a32" stroke="#f7d272" strokeWidth="1" />
            <rect x="192" y="84" width="16" height="14" rx="2" fill="#b47a32" stroke="#f7d272" strokeWidth="1" />
          </g>
        )}
        {variant === 'summon' && (
          <g>
            <rect x="118" y="76" width="24" height="16" rx="2" fill="#d97706" stroke="#fff0b5" strokeWidth="1.4" />
            <polygon points="130,74 134,80 130,86 126,80" fill="#38bdf8" />
          </g>
        )}
        {variant === 'barracks' && (
          <g>
            <path d="M78 46 L78 92" stroke="#f7d272" strokeWidth="2" />
            <polygon points="78,48 94,54 78,60" fill="#dc2626" stroke="#ffe49c" strokeWidth="0.8" />
            <path d="M182 46 L182 92" stroke="#f7d272" strokeWidth="2" />
            <polygon points="182,48 166,54 182,60" fill="#dc2626" stroke="#ffe49c" strokeWidth="0.8" />
          </g>
        )}
        {variant === 'ruler' && (
          <g>
            <path d="M122 54 L125 46 L130 51 L135 46 L138 54 Z" fill="#fde047" stroke="#5c3a0b" strokeWidth="1" />
          </g>
        )}
      </svg>
      {typeof level === 'number' && (
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-[#18100a]/90 border border-[#f7d272]/70 text-[10px] font-mono-num font-bold text-[#ffe49c] whitespace-nowrap">
          Lv. {level}
        </div>
      )}
    </div>
  );
}

/** Stylized Nepalese Sovereign crest portrait (matches reference Profile hero card cleanly). */
export function RulerPortraitCard({
  emblem = 'crown',
  allianceName,
}: {
  emblem: 'crown' | 'khukuri' | 'lotus' | 'snowlion';
  allianceName: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border-2 border-[#e3b24e] bg-gradient-to-b from-[#1f4270] via-[#344e78] to-[#23140c] min-h-[210px] flex flex-col items-center justify-end p-3">
      {/* Nepal double-pennant banner */}
      <svg viewBox="0 0 42 56" className="w-10 h-13 absolute top-2.5 left-2.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
        <path d="M3 3 L37 22 L15 22 L37 51 L3 51 Z" fill="#b91c1c" stroke="#1e3a8a" strokeWidth="3.2" strokeLinejoin="round" />
        <circle cx="13" cy="17" r="4" fill="#ffffff" />
        <circle cx="14" cy="39" r="5" fill="#ffffff" />
      </svg>

      {/* Distant Himalayan peaks */}
      <svg viewBox="0 0 220 180" className="absolute inset-0 w-full h-full opacity-55" preserveAspectRatio="xMidYMid slice">
        <polygon points="0,140 50,70 95,112 145,42 195,96 220,76 220,180 0,180" fill="#182a45" />
        <polygon points="145,42 162,65 148,62 135,68 124,60" fill="#eaf2ff" opacity="0.85" />
        <polygon points="50,70 64,88 52,85 38,90" fill="#eaf2ff" opacity="0.65" />
      </svg>

      {/* Radiant Royal Emblem */}
      <div className="relative z-10 flex flex-col items-center gap-2 mb-2">
        <div className="w-24 h-24 rounded-full bg-gradient-to-b from-[#6e241b] via-[#3c140f] to-[#1f0a07] border-[3px] border-[#f7d272] shadow-[0_0_24px_rgba(247,210,114,0.45),inset_0_2px_8px_rgba(255,235,175,0.3)] flex items-center justify-center">
          {emblem === 'crown' && <Crown className="w-12 h-12 text-[#ffe49c]" strokeWidth={1.8} />}
          {emblem === 'khukuri' && <Swords className="w-12 h-12 text-[#ffe49c]" strokeWidth={1.8} />}
          {emblem === 'lotus' && <Sparkles className="w-12 h-12 text-[#ffe49c]" strokeWidth={1.8} />}
          {emblem === 'snowlion' && <Flame className="w-12 h-12 text-[#ffe49c]" strokeWidth={1.8} />}
        </div>
        <div className="px-3 py-0.5 rounded-full bg-[#1a110b]/90 border border-[#d6a244]/70 text-[10px] font-display font-semibold text-[#ffe49c] flex items-center gap-1 whitespace-nowrap">
          <Award className="w-3 h-3 text-[#f7d272]" />
          <span>{allianceName}</span>
        </div>
      </div>
    </div>
  );
}
