import { RoyalCrest, RoyalEmblem } from './RoyalCrest';
import { KingdomBuildingArt } from './KingdomBuildingArt';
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

/** Faithful pre-rendered in-game building models, no extra WebGL contexts. */
export function PagodaCrest({ variant, level, className='w-full h-28' }: { variant:'research'|'storage'|'shop'|'summon'|'barracks'|'ruler';level?:number;className?:string }) {
  const ids = {research:'research_lab',storage:'storage_house',shop:'caravan_shop',summon:'summon_house',barracks:'barracks',ruler:'castle'} as const;
  return <KingdomBuildingArt id={ids[variant]} level={level} className={className} />;
}

/** A selectable enamel-and-gold sovereign seal, shared with the HUD. */
export function RulerPortraitCard({emblem,allianceName,rulerName,kingdomName,level}: {emblem:RoyalEmblem;allianceName:string;rulerName:string;kingdomName:string;level:number}) {
  return <div className="royal-portrait relative overflow-hidden rounded-xl flex flex-col items-center justify-center p-3 gap-1.5">
    <svg viewBox="0 0 240 210" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
      <path d="M0 144 47 85 86 115 146 39 174 75 217 55 240 113V210H0Z" fill="#527481" opacity=".29"/>
      <path d="m146 39 23 35-21-9-14 10-9-8zM47 85 60 99 45 95 37 99z" fill="#d5d9d3" opacity=".52"/>
      <path d="M0 166 48 144 94 151 145 120 195 151 240 132V210H0Z" fill="#14252c" opacity=".85"/>
      <path d="M17 0V151M223 0V151" stroke="#ba8c50" strokeWidth="1.5" opacity=".7"/>
      <path d="M19 6h31l-14 14 14 30H19Z" fill="#842831" stroke="#d4a25c"/>
      <path d="M221 6h-31l14 14-14 30h31Z" fill="#842831" stroke="#d4a25c"/>
    </svg>
    <span className="royal-kicker relative z-10">THE SOVEREIGN SEAL</span>
    <RoyalCrest emblem={emblem} size={108}/>
    <div className="relative z-10 text-center min-w-0 max-w-full">
      <h3 className="font-display text-[17px] text-[#fff1c9] font-bold truncate">{rulerName}</h3>
      <p className="text-[10px] text-[#d7c39d] truncate">{kingdomName} · Level {level}</p>
    </div>
    <span className="relative z-10 flex gap-1 items-center text-[10px] border border-[#caa66a]/50 bg-[#171a1e]/90 py-1 px-2 rounded-md text-[#f0d7a6] max-w-full truncate"><Award size={12}/>{allianceName}</span>
  </div>;
}
