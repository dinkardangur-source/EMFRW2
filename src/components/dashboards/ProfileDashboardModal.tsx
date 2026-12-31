import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Database,
  Download,
  Edit3,
  Gift,
  HelpCircle,
  LogOut,
  Music,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  APK_SIGNING_SETUP_STEPS,
  APP_BUILD,
  APP_VERSION,
  DEFAULT_GITHUB_REPO,
  DEVELOPER_NAME,
  ReleaseInfo,
  applyInGameOtaUpdate,
  checkLatestGithubRelease,
  downloadAndInstallApk,
  formatBytesMb,
  getDirectReleaseApkUrl,
  getDirectReleasesPageUrl,
  getEffectiveAppVersion,
  readUpdateConfig,
  writeUpdateConfig,
} from '../../game/appUpdates';
import {
  UserBackupRecord,
  deriveAllianceStatus,
} from '../../game/firebase';
import {
  ACHIEVEMENT_DEFS,
  DashboardState,
  RulerProfile,
  VIP_TIERS,
  computeEquipmentBonuses,
  formatDuration,
  getVipInfo,
} from '../../game/dashboardSystems';
import { GameSnapshot } from '../../game/types';
import { AchievementGlyph, PagodaCrest, RulerPortraitCard } from '../DashboardArt';
import { FantasyIcon, FantasyIconName } from '../FantasyIcon';
import { RoyalCrest, RoyalEmblem } from '../RoyalCrest';
import { OrnateModalShell } from '../OrnateModalShell';

export type ProfileTabId = 'profile' | 'vip';

interface ProfileDashboardModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  initialTab?: ProfileTabId;
  onUpdateProfile: (patch: Partial<RulerProfile>) => void;
  onClaimVipDaily: () => void;
  onClaimAchievement: (achId: string) => void;
  onToggleViewMode: () => void;
  onToggleAudio: () => void;
  onToggleMusic: () => void;
  onOpenSettings: () => void;
  onResetKingdom: () => void;
  onSignOff?: () => void;
  userUid?: string | null;
  backupInfo?: UserBackupRecord | null;
  backupBusy?: boolean;
  onBackupNow?: () => void;
  initialRelease?: ReleaseInfo | null;
  onOpenAdmin?: () => void;
  onClose: () => void;
}

export function ProfileDashboardModal({
  snap,
  dash,
  initialTab = 'profile',
  onUpdateProfile,
  onClaimVipDaily,
  onClaimAchievement,
  onToggleViewMode,
  onToggleAudio,
  onToggleMusic,
  onOpenSettings,
  onResetKingdom,
  onSignOff,
  userUid = null,
  backupInfo = null,
  backupBusy = false,
  onBackupNow,
  initialRelease = null,
  onOpenAdmin,
  onClose,
}: ProfileDashboardModalProps) {
  const [tab, setTab] = useState<ProfileTabId>(initialTab);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<RulerProfile>(dash.profile);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [updCfg, setUpdCfg] = useState(() => readUpdateConfig());
  const [repoDraft, setRepoDraft] = useState(() => readUpdateConfig().repo);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseInfo | null>(initialRelease);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [installedVer, setInstalledVer] = useState<string>(APP_VERSION);
  const [updatingNow, setUpdatingNow] = useState(false);
  const [updatePct, setUpdatePct] = useState<number | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [showSigningGuide, setShowSigningGuide] = useState(Boolean(initialRelease?.isDebugApk));

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const runUpdateCheck = useCallback(async (repoToCheck: string) => {
    setCheckingUpdate(true);
    setUpdateError(null);
    setUpdateMsg(null);
    const effectiveVer = await getEffectiveAppVersion(APP_VERSION);
    setInstalledVer(effectiveVer);
    const res = await checkLatestGithubRelease(repoToCheck, effectiveVer);
    const nextCfg = { ...updCfg, repo: repoToCheck.trim(), lastCheckedAt: Date.now() };
    setUpdCfg(nextCfg);
    writeUpdateConfig(nextCfg);
    if (res.ok) {
      setReleaseInfo(res.release);
    } else {
      setReleaseInfo(null);
      setUpdateError(res.error);
    }
    setCheckingUpdate(false);
  }, [updCfg]);

  const handleProfileUpdateNow = useCallback(async (rel: ReleaseInfo) => {
    if (updatingNow) return;
    setUpdatingNow(true);
    setUpdateError(null);
    setUpdateMsg(null);
    setUpdatePct(0);
    try {
      if (rel.webBundleUrl) {
        const otaRes = await applyInGameOtaUpdate(rel.webBundleUrl, rel.version, (pct) => {
          setUpdatePct(pct);
        });
        if (otaRes.mode === 'ota_applied') {
          setUpdateMsg(`Updated to ${rel.tagName}! Reloading...`);
          window.setTimeout(() => window.location.reload(), 600);
          return;
        }
        if (otaRes.mode === 'failed') {
          setUpdateError(otaRes.error || 'In-game update failed. Try Direct APK download.');
          return;
        }
      }
      if (rel.apkUrl && !rel.isDebugApk) {
        const apkRes = await downloadAndInstallApk(rel.apkUrl, 'EMFRW2-release.apk', (pct) => {
          setUpdatePct(pct);
        });
        if (apkRes.mode === 'native_started') {
          setUpdateMsg('Android installer opened. Tap Update to finish.');
        } else if (apkRes.mode === 'needs_permission') {
          setUpdateMsg('Allow "Install unknown apps" for EMFRW2, then tap Update Now again.');
        } else if (apkRes.error) {
          setUpdateError(apkRes.error);
        } else {
          setUpdateMsg('APK download started.');
        }
      }
    } finally {
      setUpdatingNow(false);
      setUpdatePct(null);
    }
  }, [updatingNow]);

  useEffect(() => {
    void getEffectiveAppVersion(APP_VERSION).then(setInstalledVer);
    if (updCfg.autoCheck && updCfg.repo.trim()) {
      void runUpdateCheck(updCfg.repo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vipInfo = getVipInfo(dash.vipPoints);
  const eqBonus = computeEquipmentBonuses(dash.equipped);
  const totalPower = snap.kingdomPower + eqBonus.power;
  const kingdomLv = snap.citadelLevel;
  const rulerLv = Math.max(1, kingdomLv * 4 + Math.floor(Object.values(dash.techLevels).reduce((a, b) => a + b, 0) / 2));
  const researchTotal = Object.values(dash.techLevels).reduce((a, b) => a + b, 0);

  const metrics = {
    kills: snap.kills,
    researchTotal,
    troops: snap.troopCount,
    buildings: snap.buildingsCount,
    power: totalPower,
  };

  const claimableAch = ACHIEVEMENT_DEFS.filter(
    (a) => !dash.claimedAchievements.includes(a.id) && metrics[a.metric] >= a.target,
  ).length;
  const vipDailyReady = Date.now() >= dash.nextVipClaimAt;

  const navItems: Array<{ id: ProfileTabId; label: string; icon: typeof User; badge?: number }> = [
    { id: 'profile', label: 'Profile', icon: User, badge: claimableAch || undefined },
    { id: 'vip', label: 'VIP', icon: Crown, badge: vipDailyReady ? 1 : undefined },
  ];

  const tabIcon: Record<ProfileTabId, FantasyIconName> = { profile: 'kingdom', vip: 'rewards' };

  const saveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      ...draft,
      rulerName: draft.rulerName.trim() || 'King Dinkar',
      region: draft.region.trim() || 'Nepal',
      language: draft.language.trim() || 'English',
      email: draft.email.trim() || 'dinkar@empire.realm',
    });
    setEditing(false);
  };

  return (
    <OrnateModalShell title="Profile" subtitle="Royal court · ruler records and realm management" accent="gold" maxWidthClass="max-w-[1060px]" onClose={onClose}>
      <div className="grid grid-cols-1 md:grid-cols-[96px_1fr] gap-3">
        {/* LEFT VERTICAL ICON RAIL (horizontal on mobile!) */}
        <div className="flex md:flex-col gap-1.5 overflow-x-auto dock-scroll pb-1 md:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-pressed={active}
                className={`royal-tab relative rounded-xl px-2 py-2.5 flex flex-col items-center justify-center gap-1 min-w-[68px] cursor-pointer transition-all shrink-0 ${
                  active
                    ? 'bg-gradient-to-b from-[#9c6f20] to-[#5d3d0c] border-2 border-[#ffe49c] text-[#fff6d6]'
                    : 'ornate-btn text-[#d9c19c]'
                }`}
              >
                <FantasyIcon name={tabIcon[item.id]} size={27} />
                <span className="text-[10.5px] font-bold">{item.label}</span>
                {item.badge && item.badge > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#dc2626] border border-[#ffe49c] text-[9.5px] font-mono-num font-bold text-white flex items-center justify-center">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* MAIN CONTENT AREA */}
        <div className="min-w-0">
          {tab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-3">
              {/* Ruler Portrait & Royal Register */}
              <div className="flex flex-col gap-2.5">
                <RulerPortraitCard
                  emblem={dash.profile.avatarEmblem}
                  allianceName={dash.profile.allianceName}
                  rulerName={dash.profile.rulerName} kingdomName={dash.profile.kingdomName} level={rulerLv}
                />

                <div className="royal-parchment rounded-xl border-2 border-[#c8963e] p-2.5 text-[#2b1a0c]">
                  <div className="font-display text-xs font-bold text-center border-b border-[#b07d32]/40 pb-1 mb-2">
                    Royal Register
                  </div>
                  {!editing ? (
                    <div className="flex flex-col gap-1 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <span className="opacity-75">Email:</span>
                        <span className="font-semibold truncate">{dash.profile.email}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="opacity-75">Language:</span>
                        <span className="font-semibold">{dash.profile.language}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="opacity-75">Region:</span>
                        <span className="font-semibold">{dash.profile.region}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="opacity-75">Join Date:</span>
                        <span className="font-mono-num font-semibold">{dash.profile.joinDate}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(dash.profile);
                          setEditing(true);
                        }}
                        className="mt-2 w-full py-1.5 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e40af] text-white text-xs font-bold border border-[#93c5fd]/60 cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Change Info</span>
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={saveDraft} className="flex flex-col gap-1.5 text-[11px]">
                      <input
                        value={draft.rulerName}
                        onChange={(e) => setDraft({ ...draft, rulerName: e.target.value })}
                        placeholder="Ruler Name"
                        className="rounded border border-[#8f6020]/60 bg-white/85 px-2 py-1 text-[#2b1a0c] select-text"
                      />
                      <input
                        value={draft.email}
                        onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                        placeholder="Email"
                        className="rounded border border-[#8f6020]/60 bg-white/85 px-2 py-1 text-[#2b1a0c] select-text"
                      />
                      <div className="grid grid-cols-2 gap-1">
                        <input
                          value={draft.language}
                          onChange={(e) => setDraft({ ...draft, language: e.target.value })}
                          placeholder="Language"
                          className="rounded border border-[#8f6020]/60 bg-white/85 px-2 py-1 text-[#2b1a0c] select-text"
                        />
                        <input
                          value={draft.region}
                          onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                          placeholder="Region"
                          className="rounded border border-[#8f6020]/60 bg-white/85 px-2 py-1 text-[#2b1a0c] select-text"
                        />
                      </div>
                      <div className="mt-1 text-[10px] font-bold uppercase tracking-wide">Choose your royal crest</div>
                      <div className="grid grid-cols-4 gap-1">
                        {(['crown','khukuri','lotus','snowlion'] as RoyalEmblem[]).map(emblem=><button key={emblem} type="button" aria-label={`Set ${emblem} crest`} aria-pressed={draft.avatarEmblem===emblem} onClick={()=>setDraft({...draft,avatarEmblem:emblem})} className={`rounded p-1 border ${draft.avatarEmblem===emblem?'border-[#81501f] bg-[#c6a367]':'border-[#a8803d]/35'}`}><RoyalCrest emblem={emblem} size={30}/></button>)}
                      </div>
                      <div className="flex gap-1 pt-0.5">
                        <button
                          type="submit"
                          className="flex-1 py-1 rounded bg-[#235c1a] text-white font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(false)}
                          className="px-2 py-1 rounded bg-[#7c1d16] text-white font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>

              {/* Right Column: Ruler Summary, VIP Card, Achievements, Kingdom Overview & Quick Actions */}
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_0.9fr] gap-2.5">
                  <div className="ornate-card rounded-xl p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#ffe49c] flex items-center gap-1.5 truncate">
                        <Crown className="w-5 h-5 text-[#fde047] shrink-0" />
                        <span className="truncate">{dash.profile.rulerName}</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(dash.profile);
                          setEditing(true);
                        }}
                        aria-label="Edit ruler name"
                        className="p-1 rounded bg-[#362415] border border-[#d6a244]/50 text-[#ffe49c] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs text-[#e5cfa8] flex flex-col gap-1">
                      <div>Alliance: <span className="font-bold text-[#93c5fd]">{dash.profile.allianceName}</span></div>
                      <div>Kingdom: <span className="font-bold text-[#f7d272]">{dash.profile.kingdomName}</span></div>
                      <div className="royal-power mt-2">
                        <span className="royal-kicker">KINGDOM POWER</span>
                        <strong className="font-mono-num text-2xl text-[#ffe4ac]">{totalPower.toLocaleString()}</strong>
                        <div className="grid grid-cols-3 gap-1 text-center">
                          {[['Ruler Lv.',rulerLv],['Victories',snap.kills],['Research',researchTotal]].map(([label,value])=><div className="royal-stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* VIP Card */}
                  <div className="royal-vip rounded-xl border-2 border-[#c084fc] bg-gradient-to-b from-[#4c1d95] via-[#311068] to-[#1a0938] p-3 flex flex-col items-center justify-between text-center gap-1.5">
                    <div className="flex items-center gap-2">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-[#f59e0b] to-[#b45309] border-2 border-[#fef08a] flex flex-col items-center justify-center leading-none">
                        <span className="text-[8px] font-bold text-[#fff8dc]">VIP</span>
                        <span className="font-mono-num text-lg font-extrabold text-white">{vipInfo.current.level}</span>
                      </div>
                      <div className="text-left">
                        <div className="font-display text-sm font-bold text-[#fde047]">
                          VIP Level {vipInfo.current.level}
                        </div>
                        <div className="text-[10px] text-[#e9d5ff]">Enjoy more benefits!</div>
                      </div>
                    </div>
                    <div className="royal-vip-stats w-full">
                      <span className="text-[9px] uppercase tracking-wide text-[#e9d5ff]">{vipInfo.next ? `Next rank · VIP ${vipInfo.next.level}`:'Highest rank'}</span>
                      <div className="h-2 rounded-full bg-[#150d25] border border-[#c084fc]/50 overflow-hidden"><div className="h-full bg-gradient-to-r from-[#d19b35] to-[#ffe6a1]" style={{width:`${vipInfo.progressPct}%`}}/></div>
                      <div className="text-[10px] text-[#e9d5ff] font-mono-num">{dash.vipPoints.toLocaleString()}{vipInfo.next?` / ${vipInfo.next.pointsRequired.toLocaleString()}`:''} VIP pts</div>
                      <div className="grid grid-cols-2 gap-1 mt-1 text-[10px] text-[#f3e6ff]">
                        <span>+{vipInfo.current.trainingSpeedPct}% training</span><span>+{vipInfo.current.gatherSpeedPct}% gathering</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('vip')}
                      className="ornate-btn-gold w-full py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      View Benefits
                    </button>
                  </div>
                </div>

                {/* Achievements Row */}
                <div className="ornate-card rounded-xl p-3">
                  <div className="font-display text-xs font-bold text-[#ffe49c] text-center mb-2">
                    Achievements
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {ACHIEVEMENT_DEFS.map((ach) => {
                      const val = metrics[ach.metric];
                      const done = val >= ach.target;
                      const claimed = dash.claimedAchievements.includes(ach.id);
                      return (
                        <button
                          key={ach.id}
                          type="button"
                          onClick={() => {
                            if (done && !claimed) onClaimAchievement(ach.id);
                          }}
                          disabled={!done || claimed}
                          className={`rounded-lg p-2 flex flex-col items-center text-center gap-1 border transition-colors ${
                            claimed
                              ? 'bg-[#173021] border-[#4ade80]/55 opacity-80 cursor-default'
                              : done
                                ? 'bg-[#3d2d11] border-[#fde047] cursor-pointer hover:brightness-110'
                                : 'bg-[#150e09] border-[#d6a244]/25 opacity-65 cursor-default'
                          }`}
                          title={`${ach.desc} (${val}/${ach.target})`}
                        >
                          <AchievementGlyph iconKey={ach.iconKey} className="w-6 h-6" />
                          <span className="text-[10px] font-bold text-[#f7ebd1] leading-tight">
                            {ach.title}
                          </span>
                          <span className={`font-mono-num text-[9.5px] font-bold ${
                            claimed ? 'text-[#4ade80]' : done ? 'text-[#fde047]' : 'text-[#a08968]'
                          }`}>
                            {claimed ? 'Claimed' : done ? 'Claim!' : `${val}/${ach.target}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Kingdom Overview + Utility Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_0.9fr] gap-2.5">
                  <div className="royal-parchment rounded-xl border-2 border-[#c8963e] p-2.5 text-[#2b1a0c] flex flex-col gap-2">
                    <div className="font-display text-xs font-bold text-center border-b border-[#b07d32]/40 pb-1">
                      Kingdom Overview
                    </div>
                    <div className="flex items-center gap-2.5">
                      <PagodaCrest variant="ruler" level={kingdomLv} className="w-28 h-20 shrink-0" />
                      <div className="text-[11px] flex flex-col gap-0.5 flex-1 min-w-0">
                        <div>Kingdom Lv. <span className="font-mono-num font-bold">{kingdomLv}</span></div>
                        <div>Garrison: <span className="font-mono-num font-bold">{snap.troopCount}/{snap.garrisonCapacity}</span></div>
                        <div>Open plots: <span className="font-mono-num font-bold">{snap.kingdom.unlockedPlots}/{snap.kingdom.totalPlots}</span></div>
                        <div>Total Power: <span className="font-mono-num font-bold">{totalPower.toLocaleString()}</span></div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleViewMode();
                        onClose();
                      }}
                      className="w-full py-1.5 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e40af] text-white text-xs font-bold border border-[#93c5fd]/60 cursor-pointer"
                    >
                      {snap.viewMode === 'kingdom' ? 'View World Map' : 'View Kingdom'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onToggleAudio}
                      aria-pressed={!snap.audioMuted}
                      className={`rounded-xl p-2 flex flex-col items-center justify-center gap-1 text-xs font-bold cursor-pointer hover:brightness-110 border ${
                        !snap.audioMuted
                          ? 'bg-gradient-to-b from-[#1e6a3c] to-[#124225] border-[#86efac]/70 text-[#ecfdf5]'
                          : 'bg-gradient-to-b from-[#33271e] to-[#1e1712] border-[#c8b08a]/40 text-[#c8b08a]'
                      }`}
                    >
                      {snap.audioMuted ? (
                        <VolumeX className="w-5 h-5 text-[#fca5a5]" />
                      ) : (
                        <Volume2 className="w-5 h-5 text-[#86efac]" />
                      )}
                      <span>Audio: {snap.audioMuted ? 'Off' : 'On'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleMusic}
                      aria-pressed={!snap.musicMuted}
                      className={`rounded-xl p-2 flex flex-col items-center justify-center gap-1 text-xs font-bold cursor-pointer hover:brightness-110 border ${
                        !snap.musicMuted
                          ? 'bg-gradient-to-b from-[#784f12] to-[#4a300a] border-[#fde047]/70 text-[#fef9c3]'
                          : 'bg-gradient-to-b from-[#33271e] to-[#1e1712] border-[#c8b08a]/40 text-[#c8b08a]'
                      }`}
                    >
                      <Music className={`w-5 h-5 ${snap.musicMuted ? 'text-[#c8b08a]' : 'text-[#fde047]'}`} />
                      <span>Music: {snap.musicMuted ? 'Off' : 'On'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                      className="rounded-xl bg-gradient-to-b from-[#1e4e8c] to-[#12325c] border border-[#7dd3fc]/60 text-white p-2 flex flex-col items-center justify-center gap-1 text-xs font-bold cursor-pointer hover:brightness-110"
                    >
                      <Settings className="w-5 h-5 text-[#93c5fd]" />
                      <span>Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHelp((v) => !v)}
                      className="rounded-xl bg-gradient-to-b from-[#1e4e8c] to-[#12325c] border border-[#7dd3fc]/60 text-white p-2 flex flex-col items-center justify-center gap-1 text-xs font-bold cursor-pointer hover:brightness-110"
                    >
                      <HelpCircle className="w-5 h-5 text-[#6ee7b7]" />
                      <span>Help</span>
                    </button>
                    {onSignOff ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSignOff();
                        }}
                        className="col-span-2 rounded-xl bg-gradient-to-b from-[#8b2b23] to-[#581813] border border-red-300/50 text-red-100 py-2 px-3 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer hover:brightness-110"
                      >
                        <LogOut className="w-4 h-4 text-[#fde047]" />
                        <span>Sign Off</span>
                      </button>
                    ) : !confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="col-span-2 rounded-xl bg-gradient-to-b from-[#8b2b23] to-[#581813] border border-red-300/50 text-red-100 py-2 px-3 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer hover:brightness-110"
                      >
                        <LogOut className="w-4 h-4 text-[#fde047]" />
                        <span>Reset</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onResetKingdom}
                        className="col-span-2 rounded-xl bg-[#dc2626] border-2 border-[#ffe49c] text-white py-2 px-3 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                      >
                        <span>Confirm Reset?</span>
                      </button>
                    )}
                  </div>
                </div>

                {showHelp && (
                  <div className="ornate-card rounded-xl p-2.5 text-[11px] text-[#e5cfa8] leading-relaxed">
                    <strong className="text-[#ffe49c]">Quick Guide:</strong> Click your Ruler plaque anytime (inside Kingdom or on the World Map) to open Profile, VIP, Quests, Inventory, and Reports. Promo codes for Carvern Shop: <span className="font-mono-num text-[#fde047]">NEPAL2026</span>, <span className="font-mono-num text-[#fde047]">GURKHA100</span>, <span className="font-mono-num text-[#fde047]">TOWER50</span>.
                  </div>
                )}

                {/* Permanent Account Backup DB Card (UID, State, Resources & Alliance Joined/Not Joined) */}
                {(() => {
                  const al = deriveAllianceStatus(dash.profile.allianceName);
                  const displayUid = userUid || backupInfo?.uid || 'local-device';
                  const stateLabel =
                    backupInfo?.accountState === 'signed_off'
                      ? 'Signed Off'
                      : backupInfo?.accountState === 'reset'
                        ? 'Reset Snapshot'
                        : 'Active';
                  return (
                    <div className="ornate-card rounded-xl p-3 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Database className="w-4 h-4 text-[#7dd3fc] shrink-0" />
                          <div>
                            <div className="font-display text-xs font-bold text-[#ffe49c]">
                              Permanent Kingdom Backup DB
                            </div>
                            <div className="text-[10px] text-[#c8b08a] font-mono-num truncate max-w-[220px]">
                              UID: {displayUid}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {onOpenAdmin && (
                            <button
                              type="button"
                              onClick={onOpenAdmin}
                              className="ornate-btn rounded-lg px-2.5 py-1 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Shield className="w-3 h-3 text-[#f6d37b]" />
                              <span>Admin</span>
                            </button>
                          )}
                          {onBackupNow && (
                            <button
                              type="button"
                              disabled={backupBusy}
                              onClick={onBackupNow}
                              className="ornate-btn rounded-lg px-2.5 py-1 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                            >
                              <RefreshCw className={`w-3 h-3 ${backupBusy ? 'animate-spin' : ''}`} />
                              <span>{backupBusy ? 'Backing up...' : 'Backup Now'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                        <div className="rounded-lg bg-[#140c07]/90 border border-[#d6a244]/30 px-2 py-1">
                          <div className="text-[9px] uppercase text-[#c8b08a]">State</div>
                          <div className="font-bold text-[#86efac]">{stateLabel}</div>
                        </div>
                        <div className="rounded-lg bg-[#140c07]/90 border border-[#d6a244]/30 px-2 py-1">
                          <div className="text-[9px] uppercase text-[#c8b08a]">Alliance</div>
                          <div className={`font-bold truncate ${al.allianceJoined ? 'text-[#93c5fd]' : 'text-[#fde68a]'}`}>
                            {al.allianceJoined ? `Joined (${al.allianceTag})` : 'Not Joined'}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#140c07]/90 border border-[#d6a244]/30 px-2 py-1">
                          <div className="text-[9px] uppercase text-[#c8b08a]">Castle / Troops</div>
                          <div className="font-mono-num font-bold text-[#ffe49c]">
                            Lv.{snap.citadelLevel} · {snap.troopCount + snap.garrison.magar + snap.garrison.limbu + snap.garrison.thakuri}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#140c07]/90 border border-[#d6a244]/30 px-2 py-1">
                          <div className="text-[9px] uppercase text-[#c8b08a]">Resources</div>
                          <div className="font-mono-num font-bold text-[#fde68a] truncate">
                            {Math.floor(snap.res.gold).toLocaleString()}G · {Math.floor(snap.res.crystal)}C
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-[#c8b08a]">
                        <span>
                          {backupInfo
                            ? `Last backup: ${new Date(backupInfo.updatedAtMs).toLocaleString()} (${backupInfo.reason.replace('_', ' ')})`
                            : 'Auto-backup activates on cloud sync, sign-off, reset, or manual save.'}
                        </span>
                        <span className="text-[#93c5fd]">
                          {userUid ? 'Cloud Firestore (Non-deletable)' : 'Device Local Mirror'}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Game Updates & Release APK Auto-Updater */}
                <div className="ornate-card rounded-xl p-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-[#fde047] shrink-0" />
                      <div>
                        <div className="font-display text-xs font-bold text-[#ffe49c]">
                          Game Updates &amp; Android Release
                        </div>
                        <div className="text-[10px] text-[#c8b08a] font-mono-num">
                          Installed: v{installedVer}{APP_BUILD > 0 ? ` (#${APP_BUILD})` : ''} · Developed by {DEVELOPER_NAME}
                        </div>
                      </div>
                    </div>

                    <label className="flex items-center gap-1.5 text-[10.5px] text-[#e5cfa8] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={updCfg.autoCheck}
                        onChange={(e) => {
                          const next = { ...updCfg, autoCheck: e.target.checked };
                          setUpdCfg(next);
                          writeUpdateConfig(next);
                        }}
                        className="accent-[#f7d272]"
                      />
                      <span>Auto-check</span>
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-1.5">
                    <input
                      type="text"
                      value={repoDraft}
                      onChange={(e) => setRepoDraft(e.target.value)}
                      placeholder={DEFAULT_GITHUB_REPO}
                      aria-label="GitHub repository for updates"
                      className="ornate-input flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-num text-[#ffe49c] select-text"
                    />
                    {repoDraft.trim().toLowerCase() !== DEFAULT_GITHUB_REPO.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => {
                          setRepoDraft(DEFAULT_GITHUB_REPO);
                          void runUpdateCheck(DEFAULT_GITHUB_REPO);
                        }}
                        className="ornate-btn rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Official
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={checkingUpdate}
                      onClick={() => { void runUpdateCheck(repoDraft); }}
                      className="ornate-btn rounded-lg px-3 py-1.5 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                      <span>{checkingUpdate ? 'Checking...' : 'Check Update'}</span>
                    </button>
                  </div>

                  {updateMsg && (
                    <div className="text-[10.5px] text-[#86efac] leading-snug">
                      {updateMsg}
                    </div>
                  )}

                  {updateError && (
                    <div className="rounded-lg bg-[#1c1010]/90 border border-rose-400/40 p-2.5 flex flex-col gap-2 text-[10.5px]">
                      <div className="text-[#fca5a5] leading-snug">{updateError}</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={getDirectReleaseApkUrl(repoDraft || DEFAULT_GITHUB_REPO)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ornate-btn-gold rounded-lg px-2.5 py-1 text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download Latest APK</span>
                        </a>
                        <a
                          href={getDirectReleasesPageUrl(repoDraft || DEFAULT_GITHUB_REPO)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ornate-btn rounded-lg px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap"
                        >
                          Open Releases
                        </a>
                      </div>
                    </div>
                  )}

                  {releaseInfo && (
                    <div className="rounded-lg bg-[#140c07]/90 border border-[#d6a244]/40 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-num font-bold text-[#ffe49c]">
                            {releaseInfo.tagName}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                              releaseInfo.isNewer
                                ? 'bg-[#854d0e] text-[#fef08a] border border-[#facc15]/60'
                                : 'bg-[#14532d] text-[#86efac] border border-[#4ade80]/50'
                            }`}
                          >
                            {releaseInfo.isNewer ? 'Update Available' : 'Up to Date'}
                          </span>
                          {(releaseInfo.webBundleSizeBytes || releaseInfo.apkSizeBytes) ? (
                            <span className="font-mono-num text-[10px] text-[#c8b08a]">
                              {formatBytesMb(releaseInfo.webBundleSizeBytes || releaseInfo.apkSizeBytes)}
                            </span>
                          ) : null}
                        </div>
                        {releaseInfo.publishedAt && (
                          <div className="text-[10px] text-[#c8b08a] mt-0.5">
                            Released {new Date(releaseInfo.publishedAt).toLocaleDateString()}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {releaseInfo.isDebugApk ? (
                          <button
                            type="button"
                            onClick={() => setShowSigningGuide(true)}
                            className="rounded-lg px-3 py-1.5 bg-rose-900/80 border border-rose-400/70 text-[11px] font-bold text-rose-100 whitespace-nowrap cursor-pointer"
                          >
                            Debug Key — Fix
                          </button>
                        ) : (releaseInfo.webBundleUrl || releaseInfo.apkUrl) ? (
                          <button
                            type="button"
                            disabled={updatingNow}
                            onClick={() => { void handleProfileUpdateNow(releaseInfo); }}
                            className="ornate-btn-gold rounded-lg px-3 py-1.5 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {updatingNow
                                ? updatePct !== null && updatePct >= 0
                                  ? `Updating ${updatePct}%`
                                  : 'Updating...'
                                : 'Update Now'}
                            </span>
                          </button>
                        ) : (
                          <a
                            href={releaseInfo.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ornate-btn rounded-lg px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
                          >
                            View Release
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowSigningGuide((v) => !v)}
                      className="text-[10.5px] font-semibold text-[#7dd3fc] hover:underline cursor-pointer"
                    >
                      {showSigningGuide ? 'Hide Package Conflict Fix Guide' : 'Getting "package conflicts" error? View fix guide'}
                    </button>
                  </div>

                  {showSigningGuide && (
                    <div className="rounded-lg bg-[#1c1010]/90 border border-rose-400/50 p-2.5 text-[10.5px] text-rose-100 leading-relaxed flex flex-col gap-1">
                      <div className="font-bold text-[#fde047]">
                        Why package conflict happens &amp; permanent fix:
                      </div>
                      <ol className="list-decimal list-inside space-y-0.5 text-rose-100/95">
                        {APK_SIGNING_SETUP_STEPS.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'vip' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border-2 border-[#c084fc] bg-gradient-to-r from-[#4c1d95] via-[#2e1065] to-[#1e1b4b] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-display text-lg font-bold text-[#fde047]">
                    VIP Level {vipInfo.current.level}
                  </div>
                  <div className="font-mono-num text-xs text-[#e9d5ff]">
                    Points: {dash.vipPoints.toLocaleString()}
                    {vipInfo.next ? ` / ${vipInfo.next.pointsRequired.toLocaleString()} to VIP ${vipInfo.next.level}` : ' (MAX)'}
                  </div>
                  <div className="w-56 h-2 rounded-full bg-[#120b07] mt-1.5 overflow-hidden border border-[#f7d272]/40">
                    <div className="h-full bg-[#fde047]" style={{ width: `${vipInfo.progressPct}%` }} />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!vipDailyReady}
                  onClick={onClaimVipDaily}
                  className="ornate-btn-gold px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Gift className="w-4 h-4" />
                  <span>{vipDailyReady ? 'Claim Daily VIP Chest' : `Next in ${formatDuration(dash.nextVipClaimAt - Date.now())}`}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  ['Research Speed', `+${vipInfo.current.researchSpeedPct}%`],
                  ['Training Speed', `+${vipInfo.current.trainingSpeedPct}%`],
                  ['Storage Cap', `+${vipInfo.current.storageCapPct}%`],
                  ['Gather Speed', `+${vipInfo.current.gatherSpeedPct}%`],
                  ['Summon Drop', `+${vipInfo.current.dropBuffPct}%`],
                ].map(([label, val]) => (
                  <div key={label} className="ornate-card rounded-xl p-2.5 text-center">
                    <div className="text-[10.5px] text-[#c8b08a]">{label}</div>
                    <div className="font-mono-num text-base font-bold text-[#4ade80] mt-0.5">{val}</div>
                  </div>
                ))}
              </div>

              <div className="ornate-card rounded-xl p-3 overflow-x-auto">
                <div className="font-display text-xs font-bold text-[#ffe49c] mb-2">All VIP Tier Perks</div>
                <table className="w-full text-xs font-mono-num min-w-[460px]">
                  <thead>
                    <tr className="text-[#c8b08a] border-b border-[#d6a244]/30 text-left">
                      <th className="py-1">Tier</th>
                      <th>Points</th>
                      <th>Research</th>
                      <th>Training</th>
                      <th>Storage</th>
                      <th>Daily Scrolls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {VIP_TIERS.map((v) => (
                      <tr
                        key={v.level}
                        className={`border-b border-white/5 ${
                          v.level === vipInfo.current.level ? 'bg-[#3d2b12]/70 text-[#ffe49c] font-bold' : 'text-[#e5cfa8]'
                        }`}
                      >
                        <td className="py-1.5">VIP {v.level}</td>
                        <td>{v.pointsRequired}</td>
                        <td className="text-[#4ade80]">+{v.researchSpeedPct}%</td>
                        <td className="text-[#93c5fd]">+{v.trainingSpeedPct}%</td>
                        <td className="text-[#fde047]">+{v.storageCapPct}%</td>
                        <td>×{v.dailyScrolls}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>
    </OrnateModalShell>
  );
}
