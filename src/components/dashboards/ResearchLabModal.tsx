import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  FastForward,
  Lock,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DashboardState,
  RESEARCH_CATEGORIES,
  ResearchCategory,
  TECH_NODES,
  computeResearchBonuses,
  formatDuration,
  getTechNodeCost,
  getTechNodeDurationSec,
  getVipInfo,
  isTechUnlocked,
} from '../../game/dashboardSystems';
import { GameSnapshot, getSpeedUpCrystalCost } from '../../game/types';
import { PagodaCrest, TechNodeIcon } from '../DashboardArt';
import { FantasyIcon } from '../FantasyIcon';
import { OrnateModalShell } from '../OrnateModalShell';

interface ResearchLabModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  onStartResearch: (nodeId: string) => void;
  onInstantFinish: () => void;
  onAccelerate: () => void;
  onCancelResearch: () => void;
  onClose: () => void;
}

export function ResearchLabModal({
  snap,
  dash,
  onStartResearch,
  onInstantFinish,
  onAccelerate,
  onCancelResearch,
  onClose,
}: ResearchLabModalProps) {
  const [category, setCategory] = useState<ResearchCategory>('technology');
  const [selectedId, setSelectedId] = useState<string>('research_speed_1');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const nodesInTab = TECH_NODES.filter((n) => n.category === category);
  const selectedNode =
    nodesInTab.find((n) => n.id === selectedId) || nodesInTab[0] || TECH_NODES[0];

  const researchBonuses = computeResearchBonuses(dash.techLevels);
  const vip = getVipInfo(dash.vipPoints).current;
  const totalSpeedPct = researchBonuses.researchSpeedPct + vip.researchSpeedPct;

  const selLv = dash.techLevels[selectedNode.id] || 0;
  const selMaxed = selLv >= selectedNode.maxLevel;
  const selUnlocked = isTechUnlocked(selectedNode, dash.techLevels);
  const selNextLv = selMaxed ? selLv : selLv + 1;
  const selCost = getTechNodeCost(selectedNode, selNextLv);
  const selDuration = getTechNodeDurationSec(selectedNode, selNextLv, totalSpeedPct);
  const canAffordSel = snap.res.gold >= selCost.gold && snap.res.crystal >= selCost.crystal;
  const queueBusy = !!dash.researchQueue;
  const isThisResearching = dash.researchQueue?.nodeId === selectedNode.id;

  const queueNode = dash.researchQueue
    ? TECH_NODES.find((n) => n.id === dash.researchQueue!.nodeId)
    : null;
  const remMs = dash.researchQueue ? Math.max(0, dash.researchQueue.endsAt - now) : 0;
  const totalMs = dash.researchQueue ? Math.max(1000, dash.researchQueue.durationSec * 1000) : 1000;
  const qPct = dash.researchQueue ? Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100)) : 0;
  const instantCost = getSpeedUpCrystalCost(remMs);
  const quickCount = dash.inventory.speedup_5m || 0;

  const maxCol = Math.max(...nodesInTab.map((n) => n.col), 1);

  return (
    <OrnateModalShell title="Research Lab" subtitle="Royal observatory · technology and permanent bonuses" accent="sapphire" maxWidthClass="max-w-[1080px]" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {/* Main 3-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-[210px_1fr_240px] gap-3">
          {/* LEFT: Building Info & Active Buff */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col gap-2.5">
            <PagodaCrest variant="research" level={dash.researchLabLevel} className="w-full h-32" />
            <div className="text-center">
              <div className="font-display text-sm font-bold text-[#ffe49c]">
                Research Lab
              </div>
              <div className="font-mono-num text-xs text-[#f7d272] font-semibold">
                Lv. {dash.researchLabLevel}
              </div>
              <p className="text-[11px] text-[#c8b08a] mt-1 leading-snug">
                Research advanced technologies to strengthen your kingdom.
              </p>
            </div>

            <div className="rounded-lg bg-[#10203a] border border-[#3b82f6]/45 p-2 text-center">
              <div className="text-[10px] font-semibold text-[#93c5fd] uppercase tracking-wide">
                Current Buff
              </div>
              <div className="text-xs font-semibold text-[#f7ebd1] mt-1">
                Research Speed
              </div>
              <div className="font-mono-num text-base font-bold text-[#4ade80]">
                +{totalSpeedPct}%
              </div>
              <div className="text-[9.5px] text-[#93c5fd]/80 mt-0.5 font-mono-num">
                Tech +{researchBonuses.researchSpeedPct}% · VIP +{vip.researchSpeedPct}%
              </div>
            </div>
          </div>

          {/* CENTER: Category Tabs + Tech Tree */}
          <div className="flex flex-col rounded-xl bg-gradient-to-b from-[#112a52] via-[#0c1f3d] to-[#081529] border border-[#d6a244]/55 overflow-hidden">
            {/* Horizontal Category Tabs */}
            <div className="flex items-center gap-1 p-1.5 bg-[#1b120b]/95 border-b border-[#d6a244]/40 overflow-x-auto dock-scroll">
              {RESEARCH_CATEGORIES.map((cat) => {
                const active = cat.id === category;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      const first = TECH_NODES.find((n) => n.category === cat.id);
                      if (first) setSelectedId(first.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] border border-[#7dd3fc] text-white shadow-[0_0_10px_rgba(56,189,248,0.35)]'
                        : 'bg-[#2a1c12] border border-[#d6a244]/30 text-[#d9c19c] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Tech Node Grid with Connecting Arrows */}
            <div className="flex-1 p-3 sm:p-4 overflow-x-auto dock-scroll">
              <div
                className="grid gap-3 min-w-[460px] items-center"
                style={{ gridTemplateColumns: `repeat(${maxCol + 1}, minmax(112px, 1fr))` }}
              >
                {[0, 1, 2].map((rowIdx) =>
                  Array.from({ length: maxCol + 1 }, (_, colIdx) => {
                    const node = nodesInTab.find((n) => n.row === rowIdx && n.col === colIdx);
                    if (!node) return <div key={`${colIdx}-${rowIdx}`} className="h-[74px]" />;

                    const lv = dash.techLevels[node.id] || 0;
                    const maxed = lv >= node.maxLevel;
                    const unlocked = isTechUnlocked(node, dash.techLevels);
                    const isSelected = node.id === selectedNode.id;
                    const isResearching = dash.researchQueue?.nodeId === node.id;

                    return (
                      <div key={node.id} className="relative flex items-center">
                        {node.prereq && (
                          <ArrowRight
                            aria-hidden="true"
                            className={`w-3.5 h-3.5 shrink-0 -ml-3 mr-0.5 ${
                              unlocked ? 'text-[#f7d272]' : 'text-[#64748b]'
                            }`}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedId(node.id)}
                          className={`relative w-full min-h-[76px] rounded-xl p-2 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-gradient-to-b from-[#3f2c12] to-[#24180a] border-2 border-[#ffe49c] shadow-[0_0_16px_rgba(247,210,114,0.45)]'
                              : isResearching
                                ? 'bg-[#17355c] border-2 border-[#38bdf8]'
                                : maxed
                                  ? 'bg-[#1c3525] border border-[#4ade80]/70'
                                  : unlocked
                                    ? 'bg-[#152d4f] hover:bg-[#1d3c68] border border-[#7dd3fc]/50'
                                    : 'bg-[#0f1c30]/80 border border-slate-600/50 opacity-75'
                          }`}
                        >
                          {!unlocked && (
                            <Lock className="w-3 h-3 text-slate-400 absolute top-1.5 right-1.5" />
                          )}
                          {maxed && (
                            <Check className="w-3.5 h-3.5 text-[#4ade80] absolute top-1.5 right-1.5" />
                          )}
                          <TechNodeIcon iconKey={node.iconKey} className="w-5 h-5" />
                          <span className="text-[10.5px] font-semibold text-[#f7ebd1] leading-tight">
                            {node.name}
                          </span>
                          <span className={`font-mono-num text-[10px] font-bold ${
                            maxed ? 'text-[#4ade80]' : unlocked ? 'text-[#ffe49c]' : 'text-slate-400'
                          }`}>
                            ({lv}/{node.maxLevel})
                          </span>
                        </button>
                      </div>
                    );
                  }),
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: Selected Technology Details */}
          <div className="rounded-xl bg-gradient-to-b from-[#13294d] to-[#0a182d] border border-[#d6a244]/60 p-3 flex flex-col items-center text-center gap-2.5">
            <div className="font-display text-sm font-bold text-[#ffe49c] border-b border-[#d6a244]/35 w-full pb-1.5">
              {selectedNode.name}
            </div>
            <div className="w-16 h-16 rounded-full bg-gradient-to-b from-[#1e4b85] to-[#0e2645] border-2 border-[#f7d272] shadow-[0_0_20px_rgba(92,225,230,0.35)] flex items-center justify-center">
              <TechNodeIcon iconKey={selectedNode.iconKey} className="w-8 h-8" />
            </div>
            <p className="text-[11.5px] text-[#dbeafe] leading-snug">
              {selectedNode.desc}
            </p>
            <div className="w-full rounded-lg bg-[#0b192e] border border-[#38bdf8]/30 p-2 text-[11px] flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="text-[#93c5fd]">Current Level</span>
                <span className="font-mono-num font-bold text-[#f7ebd1]">
                  {selLv}/{selectedNode.maxLevel} {selMaxed ? '(Max)' : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#93c5fd]">Active Bonus</span>
                <span className="font-mono-num font-bold text-[#4ade80]">
                  +{selLv * selectedNode.perLevelPct}%
                </span>
              </div>
              {!selMaxed && (
                <div className="flex justify-between">
                  <span className="text-[#fde68a]">Next Level</span>
                  <span className="font-mono-num font-bold text-[#ffe49c]">
                    +{selNextLv * selectedNode.perLevelPct}%
                  </span>
                </div>
              )}
            </div>

            {!selMaxed && !selUnlocked && (
              <div className="w-full py-2 px-3 rounded-lg bg-[#241c14] border border-amber-500/40 text-[11px] text-amber-200 flex items-center justify-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Research prerequisite first</span>
              </div>
            )}

            {selMaxed ? (
              <div className="w-full py-2 rounded-lg bg-[#163623] border border-[#4ade80]/60 text-xs font-bold text-[#86efac] flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>Max Level Reached</span>
              </div>
            ) : (
              <div className="w-full flex flex-col gap-2 mt-auto">
                <div className="flex items-center justify-center gap-3 text-[11px] font-mono-num">
                  <span className={`flex items-center gap-1 ${snap.res.gold >= selCost.gold ? 'text-[#f7d272]' : 'text-red-400'}`}>
                    <FantasyIcon name="gold" size={16} />
                    {selCost.gold}
                  </span>
                  <span className={`flex items-center gap-1 ${snap.res.crystal >= selCost.crystal ? 'text-[#9ee8ff]' : 'text-red-400'}`}>
                    <FantasyIcon name="crystal" size={16} />
                    {selCost.crystal}
                  </span>
                  <span className="text-[#cbd5e1]">
                    {formatDuration(selDuration, false)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!selUnlocked || !canAffordSel || queueBusy}
                  onClick={() => onStartResearch(selectedNode.id)}
                  className="ornate-btn-gold w-full py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isThisResearching
                    ? 'Researching Now...'
                    : queueBusy
                      ? 'Queue Occupied'
                      : `Research Lv. ${selNextLv}`}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM STRIP: Queue + Instant Research + Quick Accelerate + Advisor */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.25fr_0.9fr_0.9fr_1.15fr] gap-2.5">
          {/* Research Queue */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col justify-between gap-1.5">
            <div className="text-[11px] font-bold text-[#ffe49c] flex items-center justify-between">
              <span>Research Queue</span>
              {dash.researchQueue && (
                <button
                  type="button"
                  onClick={onCancelResearch}
                  className="text-red-300 hover:text-red-200 cursor-pointer flex items-center gap-0.5 text-[10px]"
                  title="Cancel research & refund"
                >
                  <X className="w-3 h-3" /> Cancel
                </button>
              )}
            </div>
            {dash.researchQueue && queueNode ? (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-[#f7ebd1] truncate flex items-center gap-1.5">
                    <TechNodeIcon iconKey={queueNode.iconKey} className="w-4 h-4 shrink-0" />
                    {queueNode.name} Lv.{dash.researchQueue.toLevel}
                  </span>
                  <span className="font-mono-num text-[#ffe49c] shrink-0">
                    {formatDuration(remMs)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#120b07] border border-[#d6a244]/30 overflow-hidden">
                  <div
                    className="h-full transition-all duration-200"
                    style={{ width: `${qPct}%`, background: 'linear-gradient(90deg, #d97706, #fde047)' }}
                  />
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-[#c8b08a] py-1">
                Observatory is idle — select a technology node above to begin.
              </div>
            )}
          </div>

          {/* Instant Research */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col items-center justify-between gap-1.5 text-center">
            <div className="text-[11px] font-bold text-[#ffe49c]">Instant Research</div>
            <div className="font-mono-num text-xs text-[#9ee8ff] flex items-center gap-1">
              <FantasyIcon name="crystal" size={16} />
              <span>{dash.researchQueue ? instantCost : 0}</span>
            </div>
            <button
              type="button"
              disabled={!dash.researchQueue || snap.res.crystal < instantCost}
              onClick={onInstantFinish}
              className="w-full py-1.5 rounded-lg bg-gradient-to-b from-[#7e22ce] to-[#581c87] hover:brightness-110 disabled:opacity-45 border border-[#d8b4fe]/60 text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Finish Now</span>
            </button>
          </div>

          {/* Quick Research Speedup */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-col items-center justify-between gap-1.5 text-center">
            <div className="text-[11px] font-bold text-[#ffe49c]">Quick Research</div>
            <div className="font-mono-num text-xs text-[#4ade80]">
              5m ({quickCount} owned)
            </div>
            <button
              type="button"
              disabled={!dash.researchQueue || quickCount < 1}
              onClick={onAccelerate}
              className="w-full py-1.5 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e40af] hover:brightness-110 disabled:opacity-45 border border-[#93c5fd]/60 text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Accelerate</span>
            </button>
          </div>

          {/* Advisor Guidance Box */}
          <div className="rounded-xl bg-gradient-to-b from-[#efe0be] to-[#d6bd8b] border-2 border-[#c8963e] p-2.5 text-[#2b1a0c] flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#3d2514] border-2 border-[#f7d272] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#ffe49c]" />
            </div>
            <p className="text-[11px] font-semibold leading-snug">
              {selectedNode.advisorTip}
            </p>
          </div>
        </div>
      </div>
    </OrnateModalShell>
  );
}
