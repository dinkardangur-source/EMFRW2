import { useEffect, useState } from 'react';
import {
  Check,
  FastForward,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DashboardState,
  TECH_NODES,
  TechNodeDef,
  computeAcademyPower,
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

interface ResearchLabModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  onStartResearch: (nodeId: string) => void;
  onInstantFinish: () => void;
  onAccelerate: () => void;
  onCancelResearch: () => void;
  onClose: () => void;
}

type AcademyTab = 'battle' | 'production' | 'advanced';

interface TreeColumn {
  rootId: string;
  branches: Array<{ parentId: string; childId?: string }>;
}

const ACADEMY_TABS: Array<{ id: AcademyTab; label: string }> = [
  { id: 'battle', label: 'BATTLE' },
  { id: 'production', label: 'PRODUCTION' },
  { id: 'advanced', label: 'ADVANCED' },
];

const ACADEMY_TREES: Record<AcademyTab, TreeColumn> = {
  battle: {
    rootId: 'troop_atk_1',
    branches: [
      { parentId: 'mil_khukuri', childId: 'mil_drill' },
      { parentId: 'mil_composite_bow', childId: 'mil_war_banners' },
      { parentId: 'mil_barding', childId: 'troop_def_1' },
      { parentId: 'def_masonry', childId: 'def_star_optics' },
    ],
  },
  production: {
    rootId: 'research_speed_1',
    branches: [
      { parentId: 'resource_yield_1', childId: 'econ_irrigation' },
      { parentId: 'gathering_speed_1', childId: 'econ_crystal_sieve' },
      { parentId: 'marching_speed_1', childId: 'load_capacity_1' },
      { parentId: 'econ_granary', childId: 'building_speed_1' },
    ],
  },
  advanced: {
    rootId: 'resource_yield_1',
    branches: [
      { parentId: 'adv_inf_hp_vs_arc', childId: 'adv_inf_def_vs_arc' },
      { parentId: 'adv_arc_hp_vs_cav', childId: 'adv_arc_def_vs_cav' },
      { parentId: 'adv_cav_hp_vs_inf', childId: 'adv_cav_def_vs_inf' },
    ],
  },
};

function findNode(id?: string): TechNodeDef | undefined {
  return id ? TECH_NODES.find((n) => n.id === id) : undefined;
}

function TechTreeCard({
  node,
  level,
  unlocked,
  selected,
  researching,
  onSelect,
}: {
  node: TechNodeDef;
  level: number;
  unlocked: boolean;
  selected: boolean;
  researching: boolean;
  onSelect: () => void;
}) {
  const maxed = level >= node.maxLevel;
  const pct = Math.min(100, (level / Math.max(1, node.maxLevel)) * 100);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`relative w-[178px] sm:w-[196px] rounded-xl bg-gradient-to-b from-[#f8fafc] to-[#e2e8f0] border-2 px-2.5 py-2 flex items-center gap-2.5 text-left shadow-md cursor-pointer transition-all shrink-0 ${
        selected
          ? 'border-[#38bdf8] ring-2 ring-[#38bdf8]/60 scale-[1.02]'
          : researching
            ? 'border-[#a855f7] ring-2 ring-[#a855f7]/50'
            : maxed
              ? 'border-[#22c55e]'
              : unlocked
                ? 'border-slate-300 hover:border-[#38bdf8]'
                : 'border-slate-400/70 opacity-75'
      }`}
    >
      <div className="w-10 h-10 rounded-lg bg-gradient-to-b from-[#1e3a5f] to-[#0f1f38] border-2 border-[#facc15] flex items-center justify-center shrink-0 relative">
        <TechNodeIcon iconKey={node.iconKey} className="w-5 h-5" />
        {!unlocked && (
          <Lock className="w-3 h-3 text-slate-300 absolute -top-1 -right-1 bg-[#0f172a] rounded-full p-0.5" />
        )}
        {maxed && (
          <Check className="w-3.5 h-3.5 text-[#4ade80] absolute -top-1 -right-1 bg-[#0f172a] rounded-full p-0.5" />
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className="text-[11px] font-bold text-slate-900 leading-tight line-clamp-2">
          {node.name}
        </span>
        <div className="relative h-3.5 w-full rounded bg-[#111827] overflow-hidden border border-slate-600/70">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              background: maxed
                ? '#22c55e'
                : 'linear-gradient(90deg, #9333ea, #c084fc)',
            }}
          />
          <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[9.5px] font-bold text-white drop-shadow">
            {level}/{node.maxLevel}
          </span>
        </div>
      </div>
    </button>
  );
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
  const [tab, setTab] = useState<AcademyTab>('advanced');
  const [selectedId, setSelectedId] = useState<string>('resource_yield_1');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const bonuses = computeResearchBonuses(dash.techLevels);
  const vip = getVipInfo(dash.vipPoints).current;
  const totalSpeedPct = bonuses.researchSpeedPct + vip.researchSpeedPct;
  const totalGatherPct = bonuses.gatheringSpeedPct + vip.gatherSpeedPct;
  const academyPower = computeAcademyPower(dash.techLevels, dash.researchLabLevel);

  const selectedNode = findNode(selectedId) || TECH_NODES[0];
  const selLv = dash.techLevels[selectedNode.id] || 0;
  const selMaxed = selLv >= selectedNode.maxLevel;
  const selUnlocked = isTechUnlocked(selectedNode, dash.techLevels);
  const selNextLv = selMaxed ? selLv : selLv + 1;
  const selCost = getTechNodeCost(selectedNode, selNextLv);
  const selDuration = getTechNodeDurationSec(selectedNode, selNextLv, totalSpeedPct);
  const canAffordSel = snap.res.gold >= selCost.gold && snap.res.crystal >= selCost.crystal;
  const queueBusy = !!dash.researchQueue;
  const isThisResearching = dash.researchQueue?.nodeId === selectedNode.id;

  const queueNode = dash.researchQueue ? findNode(dash.researchQueue.nodeId) : null;
  const remMs = dash.researchQueue ? Math.max(0, dash.researchQueue.endsAt - now) : 0;
  const totalMs = dash.researchQueue ? Math.max(1000, dash.researchQueue.durationSec * 1000) : 1000;
  const qPct = dash.researchQueue ? Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100)) : 0;
  const instantCost = getSpeedUpCrystalCost(remMs);
  const quickCount = dash.inventory.speedup_5m || 0;

  const tree = ACADEMY_TREES[tab];
  const rootNode = findNode(tree.rootId) || TECH_NODES[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Academy Research Lab"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1100px] max-h-[92vh] overflow-y-auto md:overflow-hidden rounded-2xl bg-[#344354] border-2 border-[#d6a244]/85 shadow-[0_24px_64px_rgba(0,0,0,0.82)] grid grid-cols-1 md:grid-cols-[248px_1fr]"
      >
        {/* LEFT PANEL: ACADEMY Ribbon + Building Crest + Light Scholar Power Card */}
        <div className="bg-gradient-to-b from-[#e2d9cb] via-[#d2c8ba] to-[#b9afa0] p-3 flex flex-col items-center gap-2 border-b md:border-b-0 md:border-r border-[#334155]/60">
          <div className="px-6 py-1 rounded bg-gradient-to-b from-[#e11d48] to-[#9f1239] border-2 border-[#facc15] shadow-[0_4px_12px_rgba(0,0,0,0.45)] font-display text-sm font-black tracking-[0.14em] text-white uppercase">
            ACADEMY
          </div>

          <PagodaCrest variant="research" level={dash.researchLabLevel} className="w-full h-32" />

          <div className="-mt-4 z-10 px-4 py-0.5 rounded-md bg-[#111827] border-2 border-[#e2e8f0] shadow font-display text-xs font-extrabold text-[#fef08a]">
            Lv. {dash.researchLabLevel}
          </div>

          {/* Scholar Description & Live Power Breakdown (matching Image 2) */}
          <div className="w-full rounded-xl bg-white/92 border border-slate-300 shadow-sm p-2.5 text-slate-800 flex flex-col gap-1.5 mt-0.5">
            <p className="text-[10.5px] text-slate-600 leading-snug text-center">
              Academy is a place for scholars to study advanced technologies
            </p>
            <div className="divide-y divide-slate-200 text-[11px]">
              <div className="py-1 flex justify-between font-semibold">
                <span className="text-slate-600">Research Speed</span>
                <span className="font-mono-num text-slate-900">+{totalSpeedPct.toFixed(1)}%</span>
              </div>
              <div className="py-1 flex justify-between font-semibold">
                <span className="text-slate-600">Gathering Power</span>
                <span className="font-mono-num text-emerald-700">+{totalGatherPct.toFixed(1)}%</span>
              </div>
              <div className="py-1 flex justify-between font-semibold">
                <span className="text-slate-600">Attack Power</span>
                <span className="font-mono-num text-rose-700">+{bonuses.troopAtkPct.toFixed(1)}%</span>
              </div>
              <div className="py-1 flex justify-between font-semibold">
                <span className="text-slate-600">Production</span>
                <span className="font-mono-num text-amber-700">+{bonuses.resourceYieldPct.toFixed(1)}%</span>
              </div>
              <div className="py-1 flex justify-between font-semibold">
                <span className="text-slate-600">Defense / HP</span>
                <span className="font-mono-num text-sky-700">
                  +{bonuses.troopDefPct}% / +{bonuses.troopHpPct}%
                </span>
              </div>
              <div className="py-1 flex justify-between font-semibold">
                <span className="text-slate-600">March / Load</span>
                <span className="font-mono-num text-indigo-700">
                  +{bonuses.marchingSpeedPct}% / +{bonuses.loadCapPct}%
                </span>
              </div>
              <div className="pt-1.5 flex justify-between font-black text-xs">
                <span className="text-slate-800">Power</span>
                <span className="font-mono-num text-[#1d4ed8]">+{academyPower.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: ACADEMY | BATTLE | PRODUCTION | ADVANCED + Horizontal Tree + Bottom Action Strip */}
        <div className="flex flex-col bg-[#38495c]">
          {/* Header Bar */}
          <div className="flex items-stretch justify-between bg-[#f1f5f9] border-b-2 border-[#1e293b]">
            <div className="px-4 py-2 bg-[#161f2b] text-white font-display text-sm sm:text-base font-black tracking-wider flex items-center shrink-0">
              ACADEMY
            </div>
            <div className="flex flex-1 items-stretch overflow-x-auto">
              {ACADEMY_TABS.map((ct) => {
                const active = ct.id === tab;
                return (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => {
                      setTab(ct.id);
                      setSelectedId(ACADEMY_TREES[ct.id].rootId);
                    }}
                    className={`flex-1 min-w-[92px] px-2 py-2 font-display text-[11px] sm:text-xs font-extrabold tracking-wide border-r border-slate-300 cursor-pointer transition-colors ${
                      active
                        ? 'bg-gradient-to-b from-[#3b4cca] to-[#2e38a8] text-white'
                        : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-slate-600'
                    }`}
                  >
                    {ct.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 bg-[#161f2b] hover:bg-[#2a384a] text-slate-200 hover:text-white cursor-pointer flex items-center justify-center shrink-0"
              aria-label="Close Academy"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Horizontal Branched Tech Tree with Cyan Orthogonal Connectors (matching Image 2) */}
          <div className="flex-1 p-4 sm:p-5 overflow-x-auto dock-scroll flex items-center">
            <div className="flex items-center min-w-[610px]">
              {/* Root Node */}
              <TechTreeCard
                node={rootNode}
                level={dash.techLevels[rootNode.id] || 0}
                unlocked={isTechUnlocked(rootNode, dash.techLevels)}
                selected={selectedNode.id === rootNode.id}
                researching={dash.researchQueue?.nodeId === rootNode.id}
                onSelect={() => setSelectedId(rootNode.id)}
              />

              {/* Horizontal connector into vertical cyan spine */}
              <div className="w-5 h-1 bg-[#22d3ee] shrink-0" />

              {/* Branched Rows */}
              <div className="flex flex-col">
                {tree.branches.map((br, idx) => {
                  const pNode = findNode(br.parentId);
                  const cNode = findNode(br.childId);
                  if (!pNode) return null;
                  const isFirst = idx === 0;
                  const isLast = idx === tree.branches.length - 1;
                  return (
                    <div key={`${tab}-${pNode.id}`} className="relative flex items-center py-2.5">
                      {/* Vertical cyan spine segment */}
                      <div
                        aria-hidden="true"
                        className="absolute left-0 w-1 bg-[#22d3ee]"
                        style={{
                          top: isFirst ? '50%' : 0,
                          bottom: isLast ? '50%' : 0,
                        }}
                      />
                      {/* Horizontal elbow */}
                      <div aria-hidden="true" className="w-6 h-1 bg-[#22d3ee] shrink-0" />

                      <TechTreeCard
                        node={pNode}
                        level={dash.techLevels[pNode.id] || 0}
                        unlocked={isTechUnlocked(pNode, dash.techLevels)}
                        selected={selectedNode.id === pNode.id}
                        researching={dash.researchQueue?.nodeId === pNode.id}
                        onSelect={() => setSelectedId(pNode.id)}
                      />

                      {cNode && (
                        <>
                          <div
                            aria-hidden="true"
                            className={`w-6 h-1 shrink-0 ${
                              isTechUnlocked(cNode, dash.techLevels) ? 'bg-[#22d3ee]' : 'bg-slate-600'
                            }`}
                          />
                          <TechTreeCard
                            node={cNode}
                            level={dash.techLevels[cNode.id] || 0}
                            unlocked={isTechUnlocked(cNode, dash.techLevels)}
                            selected={selectedNode.id === cNode.id}
                            researching={dash.researchQueue?.nodeId === cNode.id}
                            onSelect={() => setSelectedId(cNode.id)}
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Interactive Action Strip: Selected Node Details + Queue + Instant + Accelerate */}
          <div className="bg-[#182330] border-t-2 border-[#d6a244]/50 p-3 grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-2.5">
            {/* Selected Node Action Card */}
            <div className="rounded-xl bg-[#0f1722] border border-[#38bdf8]/40 p-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-lg bg-[#1e3a5f] border border-[#facc15] flex items-center justify-center shrink-0">
                  <TechNodeIcon iconKey={selectedNode.iconKey} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#ffe49c] truncate">
                    {selectedNode.name} · Lv.{selLv}/{selectedNode.maxLevel}
                  </div>
                  <div className="text-[10.5px] text-slate-300 truncate">
                    {selectedNode.desc}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#4ade80]">
                    Active +{selLv * selectedNode.perLevelPct}% {!selMaxed ? `→ Next +${selNextLv * selectedNode.perLevelPct}%` : '(Max)'}
                  </div>
                </div>
              </div>

              {selMaxed ? (
                <span className="px-3 py-1.5 rounded-lg bg-[#163623] border border-[#4ade80]/60 text-xs font-bold text-[#86efac] inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> MAX
                </span>
              ) : (
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <div className="flex items-center gap-2 font-mono-num text-[10.5px]">
                    <span className={`inline-flex items-center gap-0.5 ${snap.res.gold >= selCost.gold ? 'text-[#fde047]' : 'text-rose-400'}`}>
                      <FantasyIcon name="gold" size={14} /> {selCost.gold}
                    </span>
                    <span className={`inline-flex items-center gap-0.5 ${snap.res.crystal >= selCost.crystal ? 'text-[#7dd3fc]' : 'text-rose-400'}`}>
                      <FantasyIcon name="crystal" size={14} /> {selCost.crystal}
                    </span>
                    <span className="text-slate-300">{formatDuration(selDuration, false)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={!selUnlocked || !canAffordSel || queueBusy}
                    onClick={() => onStartResearch(selectedNode.id)}
                    className="ornate-btn-gold px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {!selUnlocked
                      ? 'Prereq Locked'
                      : isThisResearching
                        ? 'Researching...'
                        : queueBusy
                          ? 'Queue Busy'
                          : `Research Lv.${selNextLv}`}
                  </button>
                </div>
              )}
            </div>

            {/* Active Queue + Speedups */}
            <div className="rounded-xl bg-[#0f1722] border border-slate-600/50 p-2.5 flex flex-col justify-between gap-1.5">
              {dash.researchQueue && queueNode ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-white truncate">
                      {queueNode.name} Lv.{dash.researchQueue.toLevel}
                    </span>
                    <span className="font-mono-num text-[#fde047] shrink-0">
                      {formatDuration(remMs)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded bg-[#090d14] overflow-hidden border border-slate-600/60">
                    <div
                      className="h-full transition-all duration-200"
                      style={{ width: `${qPct}%`, background: 'linear-gradient(90deg, #a855f7, #38bdf8)' }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={snap.res.crystal < instantCost}
                      onClick={onInstantFinish}
                      className="flex-1 py-1 rounded bg-purple-700 hover:bg-purple-600 disabled:opacity-45 text-[10.5px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" /> Finish ({instantCost} C)
                    </button>
                    <button
                      type="button"
                      disabled={quickCount < 1}
                      onClick={onAccelerate}
                      className="flex-1 py-1 rounded bg-blue-700 hover:bg-blue-600 disabled:opacity-45 text-[10.5px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FastForward className="w-3 h-3" /> 5m ({quickCount})
                    </button>
                    <button
                      type="button"
                      onClick={onCancelResearch}
                      className="px-2 py-1 rounded bg-rose-900/80 hover:bg-rose-800 text-[10.5px] font-bold text-rose-100 cursor-pointer"
                      aria-label="Cancel research"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-slate-300 my-auto text-center">
                  Academy idle — pick any glowing tech node to strengthen gathering, attack, defense, or production.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
