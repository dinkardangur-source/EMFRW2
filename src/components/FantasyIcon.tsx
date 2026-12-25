import { useState } from 'react';
import { Sparkles } from 'lucide-react';

export type FantasyIconName =
  | 'castle_island'
  | 'world_map'
  | 'compass'
  | 'kingdom'
  | 'battle'
  | 'ranking'
  | 'quests'
  | 'rewards'
  | 'settings'
  | 'food'
  | 'wood'
  | 'stone'
  | 'gold'
  | 'crystal'
  | 'farm'
  | 'lumber'
  | 'quarry'
  | 'gold_mine'
  | 'crystal_mine'
  | 'monster'
  | 'attack'
  | 'defend'
  | 'troops'
  | 'cavalry'
  | 'archer'
  | 'infantry'
  | 'rally'
  | 'march'
  | 'map'
  | 'castle'
  | 'research'
  | 'hospital'
  | 'storage'
  | 'trading'
  | 'shrine'
  | 'alliance'
  | 'mail'
  | 'gift'
  | 'more';

export function getFantasyIconPath(name: FantasyIconName): string {
  return `/assets/ui-icons/${name}.png`;
}

interface FantasyIconProps {
  name: FantasyIconName;
  size?: number;
  className?: string;
  alt?: string;
}

export function FantasyIcon({ name, size = 24, className = '', alt = '' }: FantasyIconProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center rounded bg-[#2d1d0f] border border-[#d6a244]/50 text-[#f3cb6b] shrink-0 ${className}`}
        aria-hidden={alt === '' ? true : undefined}
      >
        <Sparkles style={{ width: Math.round(size * 0.6), height: Math.round(size * 0.6) }} />
      </span>
    );
  }

  return (
    <img
      src={getFantasyIconPath(name)}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`object-contain shrink-0 select-none pointer-events-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.7)] ${className}`}
    />
  );
}
