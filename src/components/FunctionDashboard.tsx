import type { DashboardState } from '../game/dashboardSystems';
import { KingdomBuildingArt } from './KingdomBuildingArt';
import { FantasyIcon, FantasyIconName } from './FantasyIcon';
import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Box,
  Castle,
  Check,
  Clock,
  Compass,
  Droplets,
  FlaskConical,
  Gift,
  HeartPulse,
  Pickaxe,
  Shield,
  Sparkles,
  Swords,
  Warehouse,
  X,
} from 'lucide-react';
import { RealmEngine } from '../game/engine';
import {
  COURTYARD_UNIT_KM,
  GameSnapshot,
  KINGDOM_LANDMARKS,
  KingdomLandmarkId,
  TROOP_TRAIN_SECONDS,
  TROOP_TYPES,
  TroopType,
  formatCost,
  getCompassInfo,
  getSpeedUpCrystalCost,
  getUpgradeDurationSec,
  kingdomLocalToWorld,
} from '../game/types';

import { BuildingModalId } from './KingdomPanel';

interface FunctionDashboardProps {
  snap: GameSnapshot;
  dash?: DashboardState;
  engine: RealmEngine;
  initialTab?: 'functions' | 'compass' | 'timers' | 'quests';
  onOpenTroopPreview?: (troop: TroopType) => void;
  onOpenModal?: (modal: BuildingModalId) => void;
  onClose: () => void;
}

const TROOP_ORDER: TroopType[] = ['magar', 'limbu', 'thakuri'];

function fmtSecs(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    return `${m}m ${s % 60}s`;
  }
  return `${s}s`;
}

function getLandmarkIcon(id: KingdomLandmarkId) {
  switch (id) {
    case 'castle':        return <Castle className="w-3.5 h-3.5 text-[#f7d06b] shrink-0" />;
    case 'research_lab':  return <FlaskConical className="w-3.5 h-3.5 text-[#5ce1e6] shrink-0" />;
    case 'summon_house':  return <Gift className="w-3.5 h-3.5 text-[#fde68a] shrink-0" />;
    case 'hospital':      return <HeartPulse className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" />;
    case 'alliance_hall': return <Shield className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" />;
    case 'fountain':      return <Droplets className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />;
    case 'storage_house': return <Warehouse className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />;
    case 'caravan_shop':  return <ArrowLeftRight className="w-3.5 h-3.5 text-[#f4a261] shrink-0" />;
    case 'bell_tower':    return <Bell className="w-3.5 h-3.5 text-[#fde68a] shrink-0" />;
    case 'main_gate':     return <Compass className="w-3.5 h-3.5 text-[#5eead4] shrink-0" />;
  }
}

export function FunctionDashboard({ snap, dash, engine, initialTab = 'functions', onOpenTroopPreview, onOpenModal, onClose }: FunctionDashboardProps) {
  const [tab, setTab] = useState<'functions' | 'compass' | 'timers' | 'quests'>(initialTab);
  const [originId, setOriginId] = useState<KingdomLandmarkId>('castle');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Keep reference origin in sync if the player clicks a landmark
  useEffect(() => {
    if (snap.selected?.kind === 'kingdom_landmark' && snap.selected.landmarkId) {
      setOriginId(snap.selected.landmarkId);
    }
  }, [snap.selected]);

  const k = snap.kingdom;
  const originDef =
    KINGDOM_LANDMARKS.find((l) => l.id === originId) || KINGDOM_LANDMARKS[0];

  const getStatusText = (id: KingdomLandmarkId): string => {
    switch (id) {
      case 'castle': {
        const upJob = snap.upgradeJobs.find(
          (j) => j.kind === 'kingdom_castle' || (j.kind === 'world_building' && j.label.includes('Citadel')),
        );
        return upJob
          ? `Lv.${snap.citadelLevel} · Up ${fmtSecs(upJob.endsAt - now)}`
          : `Lv.${snap.citadelLevel} · ${snap.castleRotationDeg}° · ${snap.troopCount}/${snap.garrisonCapacity}`;
      }
      case 'research_lab': {
        if(dash) return `Lv.${dash.researchLabLevel} · ${Object.values(dash.techLevels).reduce((a,b)=>a+b,0)} Tech Lv`;
        const sum = k.research.infantry + k.research.archer + k.research.cavalry + k.research.harvest;
        return `${sum}/20 Tech Lv`;
      }
      case 'summon_house':
        return `${dash?'Lv.'+dash.summonHouseLevel+' · ':''}${now >= k.nextFreeSummonAt ? 'Free Pull Ready' : `Pull in ${fmtSecs(k.nextFreeSummonAt - now)}`}`;
      case 'hospital':
        return `${k.woundedTotal}/${k.hospitalCap} Wounded`;
      case 'alliance_hall':
        return now >= k.rallyBuffUntil
          ? now >= k.nextTributeAt
            ? 'Tribute Ready'
            : `Next ${fmtSecs(k.nextTributeAt - now)}`
          : `Rally +25% (${fmtSecs(k.rallyBuffUntil - now)})`;
      case 'fountain':
        return 'Spring Flowing';
      case 'storage_house':
        return `${dash?'Lv.'+dash.storageLevel+' · ':''}Vault +${k.vaultBonus} G`;
      case 'caravan_shop':
        return 'Carvern Shop Open';
      case 'bell_tower':
        return now < k.bellBuffUntil
          ? `Buff +20% (${fmtSecs(k.bellBuffUntil - now)})`
          : now >= k.bellCooldownUntil
            ? 'Ready to Ring'
            : `CD ${fmtSecs(k.bellCooldownUntil - now)}`;
      case 'main_gate':
        return snap.viewMode === 'kingdom' ? 'Exit to World' : 'Enter Kingdom';
    }
  };

  // Compass range entries strictly between NON-PRODUCTION functional buildings (rotated to match 45° fortress world orientation)
  const rangeRows = KINGDOM_LANDMARKS.filter((l) => l.id !== originDef.id).map((l) => {
    const worldDelta = kingdomLocalToWorld(l.x - originDef.x, l.z - originDef.z);
    const dx = worldDelta.x;
    const dz = worldDelta.z;
    const info = getCompassInfo(dx, dz, COURTYARD_UNIT_KM);
    return { def: l, dx, dz, ...info };
  });

  const maxDistUnits = Math.max(1, ...rangeRows.map((r) => Math.hypot(r.dx, r.dz)));
  const isFull = snap.troopCount >= snap.garrisonCapacity;

  return (
    <div className="royal-court-panel fixed right-3 top-[64px] bottom-[68px] z-30 w-[408px] max-w-[calc(100vw-24px)] hud-surface rounded-xl flex flex-col overflow-hidden">
      {/* Header */}
      <div className="ornate-panel-header px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-[#ffe49c] leading-tight truncate">
            Royal Court
          </h2>
          <p className="text-[10px] text-[#c8b08a] truncate">
            Building management · Castle {snap.castleRotationDeg}°
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[#c8b08a] hover:text-[#ffe49c] p-1 rounded cursor-pointer shrink-0"
          aria-label="Close dashboard"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-[#d6a244]/30 bg-[#1a110b]">
        {([
          ['functions', 'Court'],
          ['compass', 'Compass'],
          ['timers', `Timers${(snap.trainingQueue.length + snap.upgradeJobs.length) > 0 ? ` (${snap.trainingQueue.length + snap.upgradeJobs.length})` : ''}`],
          ['quests', `Quests${snap.claimableQuestsCount > 0 ? ` (${snap.claimableQuestsCount})` : ''}`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap px-1 ${
              tab === id
                ? 'bg-[#6e4a18]/65 text-[#ffe49c] border-b-2 border-[#f7d06b]'
                : id === 'quests' && snap.claimableQuestsCount > 0
                  ? 'text-[#fde68a] hover:text-white border-b-2 border-transparent'
                  : 'text-[#c8b08a] hover:text-[#f7ebd1] border-b-2 border-transparent'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto ornate-scroll p-3 flex flex-col gap-3">
        {tab === 'functions' && (
          <>
            {/* Quick-Launch Ornate Dashboards */}
            {onOpenModal && (
              <div className="ornate-card rounded-lg p-2.5 flex flex-col gap-1.5">
                <div className="text-[11px] font-semibold text-[#ffe49c]">
                  Kingdom Dashboards
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['profile', 'Profile', 'kingdom'],
                    ['research', 'Academy', 'research'],
                    ['storage', 'Storage', 'storage'],
                    ['shop', 'Carvern Shop', 'trading'],
                    ['summon', 'Summon', 'gift'],
                    ['barracks', 'Barracks', 'troops'],
                    ['alliance', 'Alliance', 'alliance'],
                  ] as const).map(([id, label, icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onOpenModal(id)}
                      className="royal-launch ornate-btn px-1.5 py-1.5 rounded text-[10px] font-bold text-[#ffe49c] cursor-pointer whitespace-nowrap truncate"
                    >
                      <FantasyIcon name={icon} size={24}/><span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* All Non-Production Functional Buildings */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[10px] text-[#c8b08a] px-0.5">
                <span>Functional Buildings ({KINGDOM_LANDMARKS.length})</span>
                <span>Production excluded</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
              {KINGDOM_LANDMARKS.map((l) => {
                const castle = KINGDOM_LANDMARKS[0];
                const worldDelta = kingdomLocalToWorld(l.x - castle.x, l.z - castle.z);
                const fromCastle =
                  l.id === 'castle'
                    ? { bearingDeg: 0, cardinal: 'HOME', km: 0, label: '0.00 km' }
                    : getCompassInfo(worldDelta.x, worldDelta.z, COURTYARD_UNIT_KM);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      if (l.id === 'main_gate') {
                        engine.toggleViewMode();
                        onClose();
                      } else if (onOpenModal && l.id === 'research_lab') {
                        onOpenModal('research');
                      } else if (onOpenModal && l.id === 'storage_house') {
                        onOpenModal('storage');
                      } else if (onOpenModal && l.id === 'caravan_shop') {
                        onOpenModal('shop');
                      } else if (onOpenModal && l.id === 'summon_house') {
                        onOpenModal('summon');
                      } else if (onOpenModal && l.id === 'alliance_hall') {
                        onOpenModal('alliance');
                      } else {
                        engine.focusKingdomLandmark(l.id);
                        onClose();
                      }
                    }}
                    className="royal-building-card ornate-btn rounded-lg text-left cursor-pointer overflow-hidden min-w-0"
                  >
                    <KingdomBuildingArt id={l.id} compact className="h-[92px]"/>
                    <div className="p-2 min-w-0 flex flex-col gap-1">
                      <span className="font-display text-[11px] font-bold text-[#ffe4ab] leading-tight">{l.name}</span>
                      <span className="text-[10px] text-[#c6d8cc] font-mono-num leading-tight">{getStatusText(l.id)}</span>
                      <span className="text-[9px] font-mono-num text-[#d9bb84]">{l.id==='castle'?`${snap.castleRotationDeg}°`:fromCastle.label} <span aria-hidden="true">›</span></span>
                    </div>
                  </button>
                );
              })}
              </div>
            </div>

            {/* Quick Timed Troop Training */}
            <div className="ornate-card rounded-lg p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#ffe49c]">Train Troops (Timed)</span>
                <div className="flex items-center gap-1.5">
                  {onOpenTroopPreview && (
                    <button
                      type="button"
                      onClick={() => onOpenTroopPreview('magar')}
                      className="ornate-btn px-1.5 py-0.5 rounded text-[9px] font-semibold text-[#ffe49c] flex items-center gap-1 cursor-pointer"
                      title="Inspect 3D Magar, Limbu & Thakuri models and animations"
                    >
                      <Box className="w-2.5 h-2.5" />
                      <span>Troops 3D</span>
                    </button>
                  )}
                  <span className="font-mono-num text-[10px] text-[#c8b08a]">
                    {snap.troopCount}/{snap.garrisonCapacity}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {TROOP_ORDER.map((t) => {
                  const td = TROOP_TYPES[t];
                  const sec = TROOP_TRAIN_SECONDS[t];
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={isFull}
                      onClick={() => engine.trainTroopFromCastle(t, 'Dashboard')}
                      className="ornate-btn px-1.5 py-1.5 rounded disabled:opacity-45 flex flex-col items-center gap-0.5 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span className="text-[10px] font-semibold text-[#f7ebd1] truncate">
                        {td.id === 'magar' ? 'Magar' : td.id === 'limbu' ? 'Limbu' : 'Thakuri'}
                      </span>
                      <span className="text-[9px] font-mono-num text-[#f7d272]">{sec}s</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Missions (Attacking & Mining) with Compass km */}
            <div className="ornate-card rounded-lg p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#f7ebd1] flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#f7d272]" />
                  <span>Attack & Mining Missions</span>
                </span>
                <span className="font-mono-num text-[10px] text-[#c8b08a]">
                  {snap.activeMissions.length} Active
                </span>
              </div>
              {snap.activeMissions.length === 0 ? (
                <p className="text-[10px] text-[#c8b08a]">
                  No squads currently deployed. Click a monster or resource on the World Map to dispatch.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {snap.activeMissions.map((m) => (
                    <div
                      key={m.squadId}
                      className="px-2 py-1.5 rounded bg-[#18100a] border border-[#d6a244]/25 flex items-center justify-between gap-2 text-[10px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {m.kind === 'attack' ? (
                          <Swords className="w-3 h-3 text-red-400 shrink-0" />
                        ) : (
                          <Pickaxe className="w-3 h-3 text-emerald-400 shrink-0" />
                        )}
                        <span className="text-[#f7ebd1] font-medium truncate">
                          {m.units} · {m.targetName}
                        </span>
                      </div>
                      <div className="flex flex-col items-end shrink-0">
                        <span className="font-mono-num text-[#ffe49c] whitespace-nowrap">
                          {m.compassLabel}
                        </span>
                        <span className="font-mono-num text-[9px] text-[#5eead4] whitespace-nowrap">
                          ETA {m.etaSec >= 60 ? `${Math.floor(m.etaSec / 60)}m ${m.etaSec % 60}s` : `${m.etaSec}s`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </>
        )}

        {tab === 'compass' && (
          <>
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] text-slate-400 font-medium">
                Measure Compass Range From
              </label>
              <select
                value={originId}
                onChange={(e) => setOriginId(e.target.value as KingdomLandmarkId)}
                className="ornate-input w-full rounded-md px-2.5 py-1.5 text-xs"
              >
                {KINGDOM_LANDMARKS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Interactive SVG Compass Rose */}
            <div className="ornate-card rounded-lg p-2 flex flex-col items-center">
              <svg viewBox="0 0 220 220" className="w-[186px] h-[186px]">
                <circle cx="110" cy="110" r="88" fill="#18100a" stroke="rgba(218,166,70,0.42)" strokeWidth="1.2" />
                <circle cx="110" cy="110" r="56" fill="none" stroke="rgba(218,166,70,0.2)" strokeDasharray="3 3" />
                <circle cx="110" cy="110" r="28" fill="none" stroke="rgba(218,166,70,0.16)" strokeDasharray="2 3" />
                <line x1="110" y1="18" x2="110" y2="202" stroke="rgba(218,166,70,0.18)" />
                <line x1="18" y1="110" x2="202" y2="110" stroke="rgba(218,166,70,0.18)" />
                <text x="110" y="13" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="700">N</text>
                <text x="110" y="215" textAnchor="middle" fill="#c8b08a" fontSize="9">S</text>
                <text x="210" y="113" textAnchor="middle" fill="#c8b08a" fontSize="9">E</text>
                <text x="10" y="113" textAnchor="middle" fill="#c8b08a" fontSize="9">W</text>

                {rangeRows.map((row) => {
                  const ratio = Math.min(1, Math.hypot(row.dx, row.dz) / maxDistUnits);
                  const rad = (row.bearingDeg * Math.PI) / 180;
                  const px = 110 + Math.sin(rad) * ratio * 74;
                  const py = 110 - Math.cos(rad) * ratio * 74;
                  return (
                    <g key={row.def.id}>
                      <line
                        x1="110"
                        y1="110"
                        x2={px}
                        y2={py}
                        stroke="rgba(247,210,114,0.26)"
                        strokeWidth="1"
                      />
                      <circle cx={px} cy={py} r="4.5" fill="#f7d272" stroke="#18100a" strokeWidth="1" />
                      <text
                        x={px}
                        y={py - 7}
                        textAnchor="middle"
                        fill="#f7ebd1"
                        fontSize="7.5"
                      >
                        {row.def.shortName}
                      </text>
                    </g>
                  );
                })}
                <circle cx="110" cy="110" r="5.5" fill="#ffe396" stroke="#18100a" strokeWidth="1.5" />
              </svg>
              <span className="text-[10px] text-[#c8b08a] font-mono-num">
                Origin: {originDef.name} · Scale: 1m wall = 0.02 km
              </span>
            </div>

            {/* Bearing & km Table */}
            <div className="flex flex-col gap-1">
              {rangeRows
                .slice()
                .sort((a, b) => a.km - b.km)
                .map((row) => (
                  <button
                    key={row.def.id}
                    type="button"
                    onClick={() => engine.focusKingdomLandmark(row.def.id)}
                    className="ornate-btn w-full px-2.5 py-1.5 rounded flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {getLandmarkIcon(row.def.id)}
                      <span className="text-[11px] text-[#f7ebd1] truncate">{row.def.shortName}</span>
                    </div>
                    <span className="font-mono-num text-[10px] text-[#f7d272] whitespace-nowrap shrink-0">
                      {row.cardinal} {row.bearingDeg}° · {row.km.toFixed(2)} km
                    </span>
                  </button>
                ))}
            </div>
          </>
        )}

        {tab === 'timers' && (
          <>
            {/* Upgrade Queue */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#ffe49c] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Building Upgrades</span>
                </span>
                <span className="font-mono-num text-[10px] text-slate-400">
                  Next Castle: {getUpgradeDurationSec(snap.citadelLevel)}s
                </span>
              </div>
              {snap.upgradeJobs.length === 0 ? (
                <p className="text-[10px] text-[#c8b08a] ornate-card rounded p-2">
                  No building upgrades currently active.
                </p>
              ) : (
                snap.upgradeJobs.map((job) => {
                  const totalMs = job.durationSec * 1000;
                  const remMs = Math.max(0, job.endsAt - now);
                  const pct = Math.max(0, Math.min(100, ((totalMs - remMs) / totalMs) * 100));
                  return (
                    <div key={job.id} className="ornate-card border-amber-400/45 rounded-lg p-2 flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="text-[#f7ebd1] font-semibold truncate">
                          {job.label} → Lv.{job.toLevel}
                        </span>
                        <span className="font-mono-num text-[#ffe49c] shrink-0">
                          {fmtSecs(remMs)}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-[#120b07] overflow-hidden border border-[#d6a244]/20">
                        <div
                          className="h-full transition-all duration-200"
                          style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #d97706, #fde047)' }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => engine.speedUpUpgradeJob(job.id)}
                          disabled={snap.res.crystal < getSpeedUpCrystalCost(remMs)}
                          className="px-2 py-0.5 rounded bg-cyan-900/60 hover:bg-cyan-800/80 disabled:bg-[#111722] disabled:text-slate-500 border border-cyan-400/40 disabled:border-white/10 text-[10px] font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>Speed Up ({getSpeedUpCrystalCost(remMs)} C)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => engine.cancelUpgradeJob(job.id)}
                          className="text-[10px] text-red-300 hover:text-red-200 cursor-pointer"
                        >
                          Cancel (Refund)
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Troop Training Queue */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#93c5fd]">Troop Training Queue</span>
                <span className="font-mono-num text-[10px] text-slate-400">
                  {snap.trainingQueue.length} Queued
                </span>
              </div>
              {snap.trainingQueue.length === 0 ? (
                <p className="text-[10px] text-[#c8b08a] ornate-card rounded p-2">
                  Training queue is empty. Queue Magar ({TROOP_TRAIN_SECONDS.magar}s), Limbu ({TROOP_TRAIN_SECONDS.limbu}s), or Thakuri ({TROOP_TRAIN_SECONDS.thakuri}s).
                </p>
              ) : (
                snap.trainingQueue.map((job) => {
                  const totalMs = job.durationSec * 1000;
                  const remMs = Math.max(0, job.endsAt - now);
                  const elapsedMs = Math.max(0, now - job.startedAt);
                  const pct = now < job.startedAt ? 0 : Math.max(0, Math.min(100, (elapsedMs / totalMs) * 100));
                  const speedCost = getSpeedUpCrystalCost(remMs);
                  return (
                    <div key={job.id} className="ornate-card rounded-lg p-2 flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="text-[#f7ebd1] font-semibold truncate">
                          {TROOP_TYPES[job.type].name}
                        </span>
                        <span className="font-mono-num text-[#f7d272] shrink-0">
                          {now < job.startedAt ? `Queued · ${fmtSecs(remMs)}` : fmtSecs(remMs)}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-[#120b07] overflow-hidden border border-[#d6a244]/20">
                        <div
                          className="h-full transition-all duration-200"
                          style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #0284c7, #5eead4)' }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
                        <button
                          type="button"
                          onClick={() => engine.speedUpTrainingJob(job.id)}
                          disabled={snap.res.crystal < speedCost}
                          className="px-2 py-0.5 rounded bg-cyan-900/60 hover:bg-cyan-800/80 disabled:bg-[#111722] disabled:text-slate-500 border border-cyan-400/40 disabled:border-white/10 font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed shrink-0"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>Speed Up ({speedCost} C)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => engine.cancelTrainingJob(job.id)}
                          className="text-red-300 hover:text-red-200 cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {tab === 'quests' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#ffe49c]">Guided Royal Quests</span>
              <span className="font-mono-num text-[10px] text-[#c8b08a]">
                {snap.quests.filter((q) => q.claimed).length}/{snap.quests.length} Claimed
              </span>
            </div>
            {snap.quests.map((q) => {
              const pct = Math.min(100, (q.progress / Math.max(1, q.goal)) * 100);
              return (
                <div
                  key={q.id}
                  className={`rounded-lg p-2.5 border flex flex-col gap-1.5 ${
                    q.claimed
                      ? 'bg-[#150f0a]/75 border-[#d6a244]/15 opacity-65'
                      : q.complete
                        ? 'bg-[#2a2212] border-[#f7d06b]/70'
                        : 'ornate-card'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#f7ebd1] leading-tight">
                        {q.title}
                      </div>
                      <div className="text-[10px] text-[#c8b08a] mt-0.5 leading-snug">
                        {q.desc}
                      </div>
                    </div>
                    <span className="font-mono-num text-[10px] text-[#f7d272] shrink-0">
                      {q.progress}/{q.goal}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded bg-[#120b07] overflow-hidden border border-[#d6a244]/20">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${pct}%`,
                        background: q.complete
                          ? 'linear-gradient(90deg, #d8a13d, #fde047)'
                          : 'linear-gradient(90deg, #2b6b45, #8fd16f)',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono-num text-[#ffe49c] truncate">
                      {formatCost(q.reward)}
                    </span>
                    {q.claimed ? (
                      <span className="text-[#8fd16f] font-semibold flex items-center gap-0.5 shrink-0">
                        <Check className="w-3 h-3" /> Claimed
                      </span>
                    ) : q.complete ? (
                      <button
                        type="button"
                        onClick={() => engine.claimQuest(q.id)}
                        className="ornate-btn-gold px-2.5 py-0.5 rounded font-bold cursor-pointer shrink-0"
                      >
                        Claim
                      </button>
                    ) : (
                      <span className="text-[#a08968] shrink-0">In Progress</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
