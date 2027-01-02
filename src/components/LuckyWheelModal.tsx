import { useEffect, useState } from 'react';
import { Crown, Flame, Gift, Sparkles, X } from 'lucide-react';
import { sfx } from '../game/audio';
import { RewardBundle } from '../game/kingdomSystems';

export interface WheelPrize {
  id: string;
  label: string;
  short: string;
  color: string;
  bundle: RewardBundle;
  isJackpot?: boolean;
}

export const WHEEL_PRIZES: WheelPrize[] = [
  { id: 'food', label: '1,500 Food', short: '1.5k F', color: '#15803d', bundle: { food: 1500 } },
  { id: 'crystal_sm', label: '15 Crystals', short: '15 C', color: '#0e7490', bundle: { crystal: 15 } },
  { id: 'wood', label: '1,500 Wood', short: '1.5k W', color: '#92400e', bundle: { wood: 1500 } },
  { id: 'gold', label: '2,500 Gold', short: '2.5k G', color: '#b45309', bundle: { gold: 2500 } },
  { id: 'stone', label: '1,200 Stone', short: '1.2k S', color: '#475569', bundle: { stone: 1200 } },
  { id: 'crystal_lg', label: '30 Crystals', short: '30 C', color: '#6d28d9', bundle: { crystal: 30 } },
  { id: 'feast', label: '2k Food + Wood', short: '2k F+W', color: '#166534', bundle: { food: 2000, wood: 2000 } },
  {
    id: 'jackpot',
    label: 'JACKPOT: 5k Gold + 50 C',
    short: 'JACKPOT',
    color: '#be123c',
    bundle: { gold: 5000, crystal: 50 },
    isJackpot: true,
  },
];

export const FREE_SPIN_COOLDOWN_MS = 2 * 60 * 60 * 1000;
const STORAGE_KEY = 'emfrw2_lucky_wheel_v1';

export interface LuckyWheelState {
  lastFreeSpinAt: number;
  lastClaimedKillMilestone: number;
  bonusSpins: number;
  totalSpins: number;
}

export function readLuckyWheelState(): LuckyWheelState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { lastFreeSpinAt: 0, lastClaimedKillMilestone: 0, bonusSpins: 1, totalSpins: 0 };
    const p = JSON.parse(raw) as Partial<LuckyWheelState>;
    return {
      lastFreeSpinAt: Number(p.lastFreeSpinAt) || 0,
      lastClaimedKillMilestone: Number(p.lastClaimedKillMilestone) || 0,
      bonusSpins: Math.max(0, Math.floor(Number(p.bonusSpins) || 0)),
      totalSpins: Math.max(0, Math.floor(Number(p.totalSpins) || 0)),
    };
  } catch {
    return { lastFreeSpinAt: 0, lastClaimedKillMilestone: 0, bonusSpins: 1, totalSpins: 0 };
  }
}

export function writeLuckyWheelState(st: LuckyWheelState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch {
    // ignore storage quota errors
  }
}

export function getAvailableSpins(st: LuckyWheelState, kills: number, now = Date.now()): {
  freeReady: boolean;
  freeCooldownMs: number;
  earnedBonus: number;
  totalAvailable: number;
} {
  const freeCooldownMs = Math.max(0, st.lastFreeSpinAt + FREE_SPIN_COOLDOWN_MS - now);
  const freeReady = freeCooldownMs === 0;
  const milestone = Math.floor(kills / 3);
  const earnedBonus = Math.max(0, milestone - st.lastClaimedKillMilestone);
  return {
    freeReady,
    freeCooldownMs,
    earnedBonus,
    totalAvailable: (freeReady ? 1 : 0) + st.bonusSpins + earnedBonus,
  };
}

function formatCd(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

interface LuckyWheelModalProps {
  wheelState: LuckyWheelState;
  kills: number;
  onSpinComplete: (prize: WheelPrize, usedFree: boolean, nextState: LuckyWheelState) => void;
  onClose: () => void;
}

export function LuckyWheelModal({
  wheelState,
  kills,
  onSpinComplete,
  onClose,
}: LuckyWheelModalProps) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonPrize, setWonPrize] = useState<WheelPrize | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const avail = getAvailableSpins(wheelState, kills, now);
  const segAngle = 360 / WHEEL_PRIZES.length;
  const killsUntilNextBonus = 3 - (kills % 3);

  const conicStops = WHEEL_PRIZES.map(
    (p, i) => `${p.color} ${i * segAngle}deg ${(i + 1) * segAngle}deg`,
  ).join(', ');

  const handleSpin = () => {
    if (spinning || avail.totalAvailable <= 0) return;
    sfx.init();
    sfx.bell();
    setWonPrize(null);
    setSpinning(true);

    const winIdx = Math.floor(Math.random() * WHEEL_PRIZES.length);
    const prize = WHEEL_PRIZES[winIdx];
    const wedgeCenter = winIdx * segAngle + segAngle / 2;
    const targetMod = (360 - wedgeCenter) % 360;
    const curMod = ((rotation % 360) + 360) % 360;
    const delta = (targetMod - curMod + 360) % 360;
    const nextRot = rotation + 360 * 5 + delta;
    setRotation(nextRot);

    const usedFree = avail.freeReady;
    const milestone = Math.floor(kills / 3);
    const mergedBonus = wheelState.bonusSpins + avail.earnedBonus;

    window.setTimeout(() => {
      setSpinning(false);
      setWonPrize(prize);
      if (prize.isJackpot) sfx.kill();
      else sfx.build();
      const nextState: LuckyWheelState = {
        lastFreeSpinAt: usedFree ? Date.now() : wheelState.lastFreeSpinAt,
        lastClaimedKillMilestone: milestone,
        bonusSpins: usedFree ? mergedBonus : Math.max(0, mergedBonus - 1),
        totalSpins: wheelState.totalSpins + 1,
      };
      onSpinComplete(prize, usedFree, nextState);
    }, 3400);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] rounded-2xl bg-[#140d08]/95 border border-[#d6a244]/80 shadow-[0_18px_48px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#20140b] border-b border-[#d6a244]/35">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#facc15]" />
            <h2 className="font-display text-sm font-bold text-[#ffe49c]">Royal Fortune Wheel</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close fortune wheel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex flex-col items-center gap-3">
          {/* Wheel Container */}
          <div className="relative w-[228px] h-[228px] flex items-center justify-center">
            {/* Pointer Triangle */}
            <div
              className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0"
              style={{
                borderLeft: '9px solid transparent',
                borderRight: '9px solid transparent',
                borderTop: '16px solid #fde047',
                filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))',
              }}
            />

            {/* Rotating Wheel */}
            <div
              className="relative w-full h-full rounded-full border-4 border-[#facc15] shadow-[0_0_24px_rgba(250,204,21,0.35),inset_0_0_18px_rgba(0,0,0,0.55)] overflow-hidden"
              style={{
                background: `conic-gradient(${conicStops})`,
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? 'transform 3.3s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
              }}
            >
              {WHEEL_PRIZES.map((p, i) => {
                const angle = i * segAngle + segAngle / 2;
                return (
                  <div
                    key={p.id}
                    className="absolute top-1/2 left-1/2 origin-left flex items-center justify-end pr-2.5 text-[9.5px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                    style={{
                      width: '108px',
                      transform: `translateY(-50%) rotate(${angle - 90}deg)`,
                    }}
                  >
                    <span className={p.isJackpot ? 'text-[#fef08a] tracking-tight' : ''}>
                      {p.short}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Center Cap */}
            <div className="absolute w-12 h-12 rounded-full bg-gradient-to-b from-[#f59e0b] to-[#92400e] border-2 border-[#fef08a] shadow-lg flex items-center justify-center z-10">
              <Sparkles className="w-5 h-5 text-[#fef08a]" />
            </div>
          </div>

          {/* Win Banner */}
          {wonPrize ? (
            <div className="w-full rounded-lg px-3 py-2 text-center bg-emerald-950/75 border border-emerald-400/60">
              <div className="text-[10px] font-semibold text-emerald-300 uppercase tracking-wider">
                {wonPrize.isJackpot ? 'Royal Jackpot!' : 'You Won!'}
              </div>
              <div className="text-sm font-bold text-[#fef08a]">{wonPrize.label}</div>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between text-[10.5px] font-mono-num px-2.5 py-1.5 rounded-lg bg-[#0b111d] border border-white/10 text-slate-300">
              <span className="flex items-center gap-1">
                <Gift className="w-3.5 h-3.5 text-amber-300" />
                Spins: <strong className="text-[#ffe49c]">{avail.totalAvailable}</strong>
              </span>
              <span className="flex items-center gap-1 text-orange-300">
                <Flame className="w-3.5 h-3.5" />
                {killsUntilNextBonus} kill{killsUntilNextBonus === 1 ? '' : 's'} → +1 spin
              </span>
            </div>
          )}

          {/* Spin Button */}
          <button
            type="button"
            disabled={spinning || avail.totalAvailable <= 0}
            onClick={handleSpin}
            className="w-full py-2.5 rounded-xl font-display text-sm font-bold tracking-wide bg-gradient-to-b from-[#eab308] to-[#a16207] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-[#1c1005] border border-[#fef08a]/80 shadow-lg cursor-pointer transition-all"
          >
            {spinning
              ? 'Spinning...'
              : avail.totalAvailable > 0
                ? avail.freeReady
                  ? 'SPIN FREE!'
                  : `SPIN (${avail.totalAvailable} Left)`
                : `Next Free Spin in ${formatCd(avail.freeCooldownMs)}`}
          </button>

          <p className="text-[10px] text-slate-400 text-center">
            Free spin every 2h · Defeat every 3 monsters for a bonus spin
          </p>
        </div>
      </div>
    </div>
  );
}
