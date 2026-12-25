import { useEffect, useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { sfx } from '../game/audio';
import {
  REWARD_CHESTS,
  RewardChestDef,
  RewardMetrics,
  RewardsState,
  canClaimChest,
  formatBundle,
} from '../game/kingdomSystems';
import { GameSnapshot } from '../game/types';
import { FantasyIcon } from './FantasyIcon';

interface RewardsPanelProps {
  snap: GameSnapshot;
  rewards: RewardsState;
  onClaimDaily: () => void;
  onClaimChest: (def: RewardChestDef) => void;
  onClose: () => void;
}

function fmtCooldown(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem.toString().padStart(2, '0')}s`;
}

export function RewardsPanel({
  snap,
  rewards,
  onClaimDaily,
  onClaimChest,
  onClose,
}: RewardsPanelProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const heldShrines =
    snap.shrineBuffs.capturedC +
    snap.shrineBuffs.capturedB +
    snap.shrineBuffs.capturedA +
    (snap.shrineBuffs.holdsCongress ? 1 : 0);

  const metrics: RewardMetrics = {
    kills: snap.kills,
    power: snap.kingdomPower,
    shrines: heldShrines,
    castleLevel: snap.citadelLevel,
    troops: snap.troopCount,
    buildings: snap.buildingsCount,
  };

  const dailyReady = now >= rewards.nextDailyTributeAt;
  const dailyMsLeft = Math.max(0, rewards.nextDailyTributeAt - now);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <section
        aria-label="Royal Rewards"
        onClick={(e) => e.stopPropagation()}
        className="hud-surface rounded-xl w-full max-w-[540px] max-h-[86vh] flex flex-col overflow-hidden"
      >
        <div className="ornate-panel-header px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <FantasyIcon name="rewards" size={32} />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#ffe49c] leading-tight truncate">
                Royal Treasury & Rewards
              </h2>
              <p className="text-[11px] text-[#c8b08a] truncate">
                Claim timed tribute chests and milestone spoils · {rewards.claimedIds.length}/{REWARD_CHESTS.length} Claimed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#c8b08a] hover:text-[#ffe49c] p-1 rounded cursor-pointer shrink-0"
            aria-label="Close rewards"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ornate-scroll p-3.5 flex flex-col gap-3">
          {/* Timed Royal Tribute Chest */}
          <div className="rounded-lg p-3 bg-[#362311] border border-[#d6a244]/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FantasyIcon name="gift" size={44} />
              <div className="min-w-0">
                <h3 className="font-display text-sm font-semibold text-[#ffe49c]">
                  Royal Tribute Chest
                </h3>
                <p className="text-[11px] text-[#c8b08a] leading-snug">
                  Claim recurring supplies for your Citadel · Streak #{rewards.dailyClaimsCount + 1}
                </p>
                <p className="text-[10px] font-mono-num text-[#8fd16f] mt-0.5">
                  Gold · Wood · Stone · Food · Crystal
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!dailyReady}
              onClick={() => {
                sfx.init();
                onClaimDaily();
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                dailyReady
                  ? 'ornate-btn-gold cursor-pointer'
                  : 'bg-[#22160e] text-[#c8b08a] border border-[#d6a244]/25 cursor-not-allowed'
              }`}
            >
              {dailyReady ? (
                <span>Claim Chest</span>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span className="font-mono-num">{fmtCooldown(dailyMsLeft)}</span>
                </>
              )}
            </button>
          </div>

          {/* Milestone Chests */}
          <div className="flex flex-col gap-2">
            <h3 className="font-display text-xs font-semibold text-[#e8c87e] tracking-wide px-0.5">
              Kingdom Milestones
            </h3>
            {REWARD_CHESTS.map((def) => {
              const claimed = rewards.claimedIds.includes(def.id);
              const claimable = canClaimChest(def, metrics, rewards);
              const current = metrics[def.metric];
              const pct = Math.min(100, Math.round((current / def.target) * 100));
              return (
                <div
                  key={def.id}
                  className="ornate-card rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <FantasyIcon name={def.icon} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#f7ebd1] truncate">
                        {def.title}
                      </div>
                      <div className="text-[10.5px] text-[#c8b08a] leading-snug">
                        {def.desc}
                      </div>
                      <div className="text-[10px] font-mono-num text-[#f7d272] mt-0.5">
                        {formatBundle(def.bundle)}
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-[#120b07] overflow-hidden border border-[#d6a244]/25">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${pct}%`,
                              background: claimed || claimable ? '#4ade80' : '#d6a244',
                            }}
                          />
                        </div>
                        <span className="text-[9.5px] font-mono-num text-[#c8b08a] shrink-0">
                          {Math.min(current, def.target)}/{def.target}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {claimed ? (
                      <span className="text-[10.5px] font-semibold text-[#8fd16f] flex items-center gap-1 px-2">
                        <Check className="w-3.5 h-3.5" />
                        Claimed
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!claimable}
                        onClick={() => {
                          sfx.init();
                          onClaimChest(def);
                        }}
                        className={`px-3 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                          claimable
                            ? 'ornate-btn-gold cursor-pointer'
                            : 'bg-[#1a120c] text-[#948063] border border-[#d6a244]/20 cursor-not-allowed'
                        }`}
                      >
                        {claimable ? 'Claim' : 'Locked'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
