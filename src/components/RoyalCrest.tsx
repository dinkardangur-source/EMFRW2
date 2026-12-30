import { useId } from 'react';
import { Crown, Flame, Sparkles, Swords } from 'lucide-react';
import type { RulerProfile } from '../game/dashboardSystems';

export type RoyalEmblem = RulerProfile['avatarEmblem'];
export function RoyalCrest({ emblem = 'crown', size = 100 }: { emblem?: RoyalEmblem; size?: number }) {
  const id = useId().replace(/:/g, '');
  const Icon = emblem === 'khukuri' ? Swords : emblem === 'lotus' ? Sparkles : emblem === 'snowlion' ? Flame : Crown;
  const enamel = { crown: '#711d26', khukuri: '#243f63', lotus: '#315c51', snowlion: '#452963' }[emblem];
  return <span className="royal-crest" style={{width:size,height:size}} aria-hidden="true">
    <svg viewBox="0 0 110 110" className="absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id={id+'metal'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0ba"/><stop offset=".34" stopColor="#b67a35"/><stop offset=".55" stopColor="#ffe4a0"/><stop offset="1" stopColor="#784821"/></linearGradient>
        <radialGradient id={id+'enamel'}><stop stopColor={enamel}/><stop offset="1" stopColor="#151517"/></radialGradient>
      </defs>
      <path d="M55 2 65 13 84 8 87 26 103 34 96 53 105 70 87 79 82 98 64 96 55 108 46 96 28 98 23 79 5 70 14 53 7 34 23 26 26 8 45 13Z" fill="#35201a" stroke={`url(#${id}metal)`} strokeWidth="3"/>
      <circle cx="55" cy="55" r="43" fill={`url(#${id}metal)`} stroke="#fff0b4" strokeWidth=".8"/>
      <circle cx="55" cy="55" r="37.5" fill={`url(#${id}enamel)`} stroke="#361f16" strokeWidth="2"/>
      <circle cx="55" cy="55" r="32.5" fill="none" stroke="#f6d28c" strokeDasharray="1 3.5" strokeWidth="1.4" opacity=".66"/>
      {[0,90,180,270].map(a=><path key={a} d="M55 8 60 16 55 24 50 16Z" transform={`rotate(${a} 55 55)`} fill="#85c5d4" stroke="#ffedab" strokeWidth="1"/>)}
    </svg>
    <Icon strokeWidth={1.65} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#ffe2a3]" style={{width:size*.43,height:size*.43,filter:'drop-shadow(0 2px 1px #3a1c10)'}}/>
  </span>;
}
