import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { sfx } from '../game/audio';
import { RankSortKey, buildKingdomRankings } from '../game/kingdomSystems';
import { GameSnapshot } from '../game/types';
import { FantasyIcon } from './FantasyIcon';

interface RankingPanelProps {
  snap: GameSnapshot;
  onClose: () => void;
}

const SORT_TABS: Array<{ id: RankSortKey; label: string }> = [
  { id: 'power', label: 'Power' },
  { id: 'kills', label: 'Slain' },
  { id: 'shrines', label: 'Shrines' },
];

export function RankingPanel({ snap, onClose }: RankingPanelProps) {
  const [sortBy, setSortBy] = useState<RankSortKey>('power');

  const heldShrines =
    snap.shrineBuffs.capturedC +
    snap.shrineBuffs.capturedB +
    snap.shrineBuffs.capturedA +
    (snap.shrineBuffs.holdsCongress ? 1 : 0);

  const rankings = useMemo(
    () =>
      buildKingdomRankings(
        {
          power: snap.kingdomPower,
          kills: snap.kills,
          shrines: heldShrines,
          castleLevel: snap.citadelLevel,
        },
        sortBy,
      ),
    [snap.kingdomPower, snap.kills, heldShrines, snap.citadelLevel, sortBy],
  );

  const playerRow = rankings.find((r) => r.isPlayer);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <section
        aria-label="Kingdom Ranking"
        onClick={(e) => e.stopPropagation()}
        className="hud-surface rounded-xl w-full max-w-[540px] max-h-[86vh] flex flex-col overflow-hidden"
      >
        {/* Ornate Header */}
        <div className="ornate-panel-header px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <FantasyIcon name="ranking" size={32} />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#ffe49c] leading-tight truncate">
                Kingdom Rankings
              </h2>
              <p className="text-[11px] text-[#c8b08a] truncate">
                Your Rank #{playerRow?.rank ?? '-'} · Power {snap.kingdomPower.toLocaleString()} · {heldShrines} Shrines Held
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#c8b08a] hover:text-[#ffe49c] p-1 rounded cursor-pointer shrink-0"
            aria-label="Close rankings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sort Tabs */}
        <div className="px-4 py-2.5 border-b border-[#d6a244]/25 flex items-center justify-between gap-2 bg-[#160f0a]">
          <div className="flex items-center gap-1.5">
            {SORT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sfx.init();
                  setSortBy(t.id);
                }}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  sortBy === t.id ? 'ornate-btn-active' : 'ornate-btn'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="text-[10.5px] text-[#c8b08a] font-mono-num">
            {rankings.length} Lords
          </span>
        </div>

        {/* Leaderboard Rows */}
        <div className="flex-1 overflow-y-auto ornate-scroll p-3 flex flex-col gap-1.5">
          {rankings.map((entry) => {
            const rankColor =
              entry.rank === 1
                ? 'text-[#f7d272]'
                : entry.rank === 2
                  ? 'text-[#e5e7eb]'
                  : entry.rank === 3
                    ? 'text-[#e6a468]'
                    : 'text-[#c8b08a]';
            return (
              <div
                key={entry.id}
                className={`rounded-lg px-3 py-2 flex items-center justify-between gap-2.5 ${
                  entry.isPlayer
                    ? 'bg-[#3d2914] border border-[#f7d272]'
                    : 'ornate-card'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`font-display font-bold text-sm w-6 text-center shrink-0 ${rankColor}`}>
                    #{entry.rank}
                  </span>
                  <FantasyIcon
                    name={entry.isPlayer ? 'castle' : entry.rank <= 3 ? 'alliance' : 'kingdom'}
                    size={26}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#f7ebd1] truncate">
                      <span className="text-[#f7d272] font-mono-num mr-1">[{entry.allianceTag}]</span>
                      {entry.name}
                      {entry.isPlayer && <span className="text-[#8fd16f] text-[10px] ml-1.5">(You)</span>}
                    </div>
                    <div className="text-[10px] text-[#c8b08a] font-mono-num">
                      Citadel Lv.{entry.castleLevel} · {entry.shrines} Shrines · {entry.kills} Slain
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num text-xs font-semibold text-[#ffe49c]">
                    {sortBy === 'power'
                      ? entry.power.toLocaleString()
                      : sortBy === 'kills'
                        ? entry.kills.toLocaleString()
                        : entry.shrines}
                  </div>
                  <div className="text-[9.5px] text-[#c8b08a]">
                    {sortBy === 'power' ? 'Power' : sortBy === 'kills' ? 'Slain' : 'Shrines'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
