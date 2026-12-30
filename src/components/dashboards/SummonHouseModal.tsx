import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Gift, ScrollText, Sparkles, Swords } from 'lucide-react';
import {
  DashboardState,
  INVENTORY_CATALOG,
  POSSIBLE_SUMMON_REWARDS,
  SUMMON_TIERS,
  SummonTierDef,
  SummonTierId,
  formatDuration,
  getVipInfo,
} from '../../game/dashboardSystems';
import { GameSnapshot } from '../../game/types';
import { ItemGlyph, PagodaCrest } from '../DashboardArt';
import { OrnateModalShell } from '../OrnateModalShell';

interface SummonHouseModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  onSummon: (tier: SummonTierDef, times: number, isFree?: boolean) => void;
  onToggleAutoSummon: () => void;
  onClose: () => void;
}

export function SummonHouseModal({
  snap,
  dash,
  onSummon,
  onToggleAutoSummon,
  onClose,
}: SummonHouseModalProps) {
  const [selectedTierId, setSelectedTierId] = useState<SummonTierId>('advanced');
  const [times, setTimes] = useState(1);
  const [bursting, setBursting] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const vip = getVipInfo(dash.vipPoints).current;
  const equipDropPct = dash.summonHouseLevel * 5 + vip.dropBuffPct;
  const scrollsOwned = dash.inventory.summon_scroll || 0;
  const selectedTier = SUMMON_TIERS.find((t) => t.id === selectedTierId) || SUMMON_TIERS[1];
  const totalScrollCost = selectedTier.scrollCost * times;
  const freeReady = now >= snap.kingdom.nextFreeSummonAt;

  const triggerPull = (tier: SummonTierDef, qty: number, isFree = false) => {
    setBursting(true);
    window.setTimeout(() => setBursting(false), 550);
    onSummon(tier, qty, isFree);
  };

  // Auto-summon gently pulses once every 2.4s while enabled & enough scrolls remain
  useEffect(() => {
    if (!dash.autoSummon) return;
    if (scrollsOwned < selectedTier.scrollCost) return;
    const id = window.setInterval(() => {
      if ((dash.inventory.summon_scroll || 0) >= selectedTier.scrollCost) {
        triggerPull(selectedTier, 1, false);
      }
    }, 2400);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dash.autoSummon, selectedTier.id, scrollsOwned]);

  const rarityStyle =
    dash.lastSummonRarity === 'legendary'
      ? 'border-[#fde047] text-[#fef08a] bg-[#452408]/90'
      : dash.lastSummonRarity === 'epic'
        ? 'border-[#fb923c] text-[#fed7aa] bg-[#3b1908]/90'
        : dash.lastSummonRarity === 'rare'
          ? 'border-[#c084fc] text-[#e9d5ff] bg-[#2a1045]/90'
          : 'border-[#d6a244]/50 text-[#f7ebd1] bg-[#1a110b]/90';

  return (
    <OrnateModalShell title="Treasure Summon House" subtitle="Golden reliquary · summon rewards and collect treasures" accent="gold" maxWidthClass="max-w-[1080px]" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {/* TOP 3-COLUMN STAGE */}
        <div className="grid grid-cols-1 lg:grid-cols-[210px_1fr_235px] gap-3">
          {/* LEFT: Building Info & Buffs */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col gap-2.5 text-center">
            <PagodaCrest variant="summon" level={dash.summonHouseLevel} className="w-full h-32" />
            <div>
              <h3 className="font-display text-sm font-bold text-[#ffe49c]">Treasure Summon House</h3>
              <div className="font-mono-num text-xs font-bold text-[#f7d272]">Lv. {dash.summonHouseLevel}</div>
              <p className="text-[11px] text-[#c8b08a] mt-1 leading-snug">
                Summon rare treasures and legendary equipment.
              </p>
            </div>
            <div className="rounded-lg bg-[#16100b] border border-[#d6a244]/40 p-2">
              <div className="text-[10px] text-[#c8b08a] font-semibold">Current Buff</div>
              <div className="flex items-center justify-center gap-1.5 mt-1 text-xs font-bold text-[#4ade80]">
                <Swords className="w-3.5 h-3.5 text-[#f7d272]" />
                <span>Equipment Drop +{equipDropPct}%</span>
              </div>
            </div>
            <div className="rounded-lg bg-[#130d09] border border-[#d6a244]/35 px-2.5 py-1.5 flex items-center justify-between text-xs">
              <span className="text-[#e5cfa8] flex items-center gap-1">
                <ScrollText className="w-3.5 h-3.5 text-[#f7d272]" />
                Scrolls
              </span>
              <span className="font-mono-num font-bold text-[#ffe49c]">{scrollsOwned}</span>
            </div>
            <button
              type="button"
              onClick={onToggleAutoSummon}
              className={`w-full py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                dash.autoSummon
                  ? 'bg-gradient-to-b from-[#3b8a2f] to-[#235c1a] border-[#86efac] text-white'
                  : 'bg-gradient-to-b from-[#1e4e8c] to-[#12325c] border-[#7dd3fc]/60 text-white'
              }`}
            >
              Auto-Summon: {dash.autoSummon ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* CENTER: Glowing Courtyard Chest Stage */}
          <div className="relative overflow-hidden rounded-xl border-2 border-[#e3b24e] bg-gradient-to-b from-[#1c2f59] via-[#34235e] to-[#181018] min-h-[240px] flex flex-col items-center justify-center p-4 gap-3">
            {/* Radiant rings */}
            <div
              className={`relative flex items-center justify-center w-36 h-36 rounded-full transition-transform duration-300 ${
                bursting ? 'scale-110' : 'scale-100'
              }`}
              style={{
                background: 'radial-gradient(circle, rgba(253,224,71,0.45) 0%, rgba(168,85,247,0.22) 45%, rgba(0,0,0,0) 72%)',
              }}
            >
              <div className="w-28 h-28 rounded-full border-2 border-[#38bdf8]/75 bg-[#0f2342]/65 shadow-[0_0_32px_rgba(56,189,248,0.55),inset_0_0_18px_rgba(253,224,71,0.4)] flex items-center justify-center">
                <Gift className="w-16 h-16 text-[#fde047] drop-shadow-[0_0_16px_rgba(253,224,71,0.85)]" />
              </div>
              <Sparkles className="w-6 h-6 text-[#93c5fd] absolute top-2 right-3" />
              <Sparkles className="w-5 h-5 text-[#fde047] absolute bottom-3 left-2" />
            </div>

            {dash.lastSummonSummary.length > 0 ? (
              <div className={`rounded-lg border px-3 py-1.5 text-center max-w-md ${rarityStyle}`}>
                <div className="text-[9.5px] font-bold uppercase tracking-wider opacity-85">
                  Latest Pull · {dash.lastSummonRarity}
                </div>
                <div className="text-[11px] font-semibold leading-snug mt-0.5">
                  {dash.lastSummonSummary.slice(0, 4).join(' · ')}
                  {dash.lastSummonSummary.length > 4 ? ` +${dash.lastSummonSummary.length - 4} more` : ''}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#e9d5ff] text-center max-w-xs">
                Channel a Reliquary Scroll below or claim your Free Summon when ready.
              </div>
            )}
          </div>

          {/* RIGHT: Possible Rewards Grid */}
          <div className="rounded-xl bg-gradient-to-b from-[#13294d] to-[#0a182d] border border-[#d6a244]/60 p-2.5 flex flex-col gap-2">
            <div className="font-display text-sm font-bold text-[#ffe49c] text-center border-b border-[#d6a244]/35 pb-1">
              Possible Rewards
            </div>
            <div className="grid grid-cols-2 gap-1.5 flex-1">
              {POSSIBLE_SUMMON_REWARDS.map((rew) => {
                const def = INVENTORY_CATALOG[rew.itemId];
                if (!def) return null;
                return (
                  <div
                    key={rew.itemId}
                    className="rounded-lg bg-[#0d1e38] border border-[#7dd3fc]/35 p-1.5 flex flex-col items-center justify-center gap-0.5 text-center"
                    title={def.desc}
                  >
                    <ItemGlyph iconKey={def.iconKey} size={24} />
                    <span className="text-[9.5px] font-semibold text-[#e2e8f0] leading-tight">
                      {rew.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="text-[10px] text-[#93c5fd] text-center">
              And more great rewards...
            </div>
          </div>
        </div>

        {/* BOTTOM: 4 Summon Tiers + Quantity Control */}
        <div className="grid grid-cols-2 lg:grid-cols-[repeat(4,1fr)_185px] gap-2.5">
          {SUMMON_TIERS.map((tier) => {
            const active = selectedTierId === tier.id;
            const affordable = scrollsOwned >= tier.scrollCost;
            return (
              <div
                key={tier.id}
                onClick={() => setSelectedTierId(tier.id)}
                className={`rounded-xl p-2.5 flex flex-col items-center text-center gap-2 border-2 cursor-pointer transition-all ${
                  active
                    ? 'bg-gradient-to-b from-[#332215] to-[#1a110b] border-[#ffe49c] shadow-[0_0_16px_rgba(247,210,114,0.32)]'
                    : 'bg-gradient-to-b from-[#1e1613] to-[#120d0a] border-[#d6a244]/40 hover:border-[#f7d272]/80'
                }`}
              >
                <div className="font-display text-xs font-bold" style={{ color: tier.accentHex }}>
                  {tier.name}
                </div>
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center border-2"
                  style={{
                    borderColor: tier.accentHex,
                    background: `radial-gradient(circle, ${tier.accentHex}44 0%, #120b07 85%)`,
                  }}
                >
                  <Gift className="w-8 h-8" style={{ color: tier.accentHex }} />
                </div>
                <div className="text-[10px] text-[#d9c19c]">{tier.tagline}</div>
                <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-[#ffe49c]">
                  <ScrollText className="w-3.5 h-3.5 text-[#f7d272]" />
                  <span>{tier.scrollCost}</span>
                </div>
                <button
                  type="button"
                  disabled={!affordable}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedTierId(tier.id);
                    triggerPull(tier, 1, false);
                  }}
                  className="w-full py-1.5 rounded-lg text-xs font-bold text-white border border-white/30 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110"
                  style={{ backgroundColor: tier.accentHex }}
                >
                  Summon
                </button>
              </div>
            );
          })}

          {/* Multi-Pull & Free Timer Control Column */}
          <div className="col-span-2 lg:col-span-1 ornate-card rounded-xl p-2.5 flex flex-col items-center justify-between gap-2 text-center">
            <div className="text-[10.5px] font-semibold text-[#ffe49c]">Select Times</div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTimes((v) => Math.max(1, v - 1))}
                aria-label="Decrease pull count"
                className="w-7 h-7 rounded bg-[#1d4ed8] border border-[#93c5fd]/60 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-sm font-bold text-[#f7ebd1] w-8 text-center">
                {times}
              </span>
              <button
                type="button"
                onClick={() => setTimes((v) => Math.min(10, v + 1))}
                aria-label="Increase pull count"
                className="w-7 h-7 rounded bg-[#1d4ed8] border border-[#93c5fd]/60 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!freeReady && scrollsOwned < totalScrollCost}
              onClick={() => {
                if (freeReady) triggerPull(SUMMON_TIERS[0], 1, true);
                else triggerPull(selectedTier, times, false);
              }}
              className="ornate-btn-gold w-full py-2 rounded-lg text-[11px] font-bold leading-tight cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {freeReady ? 'Claim Free Pull' : `${selectedTier.name.split(' ')[0]} (${totalScrollCost})`}
            </button>

            <div className="text-[10px] font-mono-num text-[#c8b08a]">
              {freeReady ? (
                <span className="text-[#4ade80] font-bold">Free Pull Ready!</span>
              ) : (
                <span>Free in: {formatDuration(snap.kingdom.nextFreeSummonAt - now)}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </OrnateModalShell>
  );
}
