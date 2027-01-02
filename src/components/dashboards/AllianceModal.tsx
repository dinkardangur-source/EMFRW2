import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  FlaskConical,
  Gift,
  Globe,
  Handshake,
  Landmark,
  LogOut,
  Mail,
  MapPin,
  Plus,
  Scale,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { formatShieldDuration, isShieldActive } from '../../game/worldSearch';
import { adminListAlliances } from '../../game/adminService';
import {
  ALLIANCE_RANK_META,
  ALLIANCE_RANK_ORDER,
  ALLIANCE_SHOP_CATALOG,
  ALLIANCE_TABS,
  AllianceDirectoryEntry,
  AllianceJoinMode,
  AllianceRank,
  AllianceShopItem,
  AllianceState,
  AllianceTabId,
  NEPALESE_PRESET_ALLIANCES,
  applyAllianceExp,
  canActorAddRank,
  canActorChangeRank,
  canActorRemoveMember,
  getAllianceMemberCap,
  getAllianceRankCaps,
  getAllianceRenameCost,
} from '../../game/allianceSystems';
import { DashboardState } from '../../game/dashboardSystems';
import { RealmEngine } from '../../game/engine';
import { GameSnapshot, Resources, formatCost } from '../../game/types';

interface AllianceModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  engine: RealmEngine;
  alliance: AllianceState;
  isSignedIn?: boolean;
  onUpdateAlliance: (next: AllianceState) => void;
  onSyncAllianceName: (name: string) => void;
  onSpendResources: (cost: Partial<Resources>) => boolean;
  onGrantReward: (res?: Partial<Resources>, items?: Record<string, number>) => void;
  onAssistActiveTimers: () => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

type TopSection = 'menu' | 'members' | 'manage';
type ManageTabId = 'list' | 'ranking' | 'applications' | 'invite' | 'setting';

const TAB_ICON: Record<AllianceTabId, typeof Shield> = {
  info: Shield,
  battle: Swords,
  shrine: Landmark,
  building: Crown,
  technology: FlaskConical,
  gift: Gift,
  help: Handshake,
  shop: ShoppingBag,
  governance: Vote,
  distribution: Award,
};

const RANK_BAR_STYLE: Record<Exclude<AllianceRank, 'R5'>, { label: string; bar: string; countBg: string }> = {
  R4: {
    label: 'RANK 4',
    bar: 'from-[#f59e0b] via-[#fbbf24] to-[#d97706] border-[#fef08a]/80',
    countBg: 'bg-[#451a03]/65 text-amber-100',
  },
  R3: {
    label: 'RANK 3',
    bar: 'from-[#2563eb] via-[#3b82f6] to-[#1d4ed8] border-[#93c5fd]/80',
    countBg: 'bg-[#172554]/65 text-blue-100',
  },
  R2: {
    label: 'RANK 2',
    bar: 'from-[#16a34a] via-[#22c55e] to-[#15803d] border-[#86efac]/80',
    countBg: 'bg-[#052e16]/65 text-emerald-100',
  },
  R1: {
    label: 'RANK 1',
    bar: 'from-[#a89f8d] via-[#b8af9e] to-[#7c7465] border-[#e7e5e4]/65',
    countBg: 'bg-[#292524]/65 text-stone-100',
  },
};

function EmblemShield({ tag, size = 'md' }: { tag: string; size?: 'sm' | 'md' | 'lg' }) {
  const clean = (tag || 'AL').toUpperCase().slice(0, 4);
  if (size === 'lg') {
    return (
      <div className="relative w-28 h-28 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-amber-300/35 blur-xl" />
        <div className="relative w-24 h-24 rounded-2xl rotate-45 bg-gradient-to-b from-[#fcd34d] via-[#b45309] to-[#78350f] p-[3px] shadow-[0_10px_28px_rgba(0,0,0,0.65)]">
          <div className="w-full h-full rounded-[13px] bg-gradient-to-b from-[#1e3a8a] to-[#0f172a] flex items-center justify-center">
            <div className="-rotate-45 flex flex-col items-center justify-center">
              <Shield className="w-9 h-9 text-[#fde047]" />
              <span className="font-display text-[11px] font-black text-white tracking-wider -mt-0.5">
                {clean}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (size === 'sm') {
    return (
      <div className="w-9 h-9 rounded-lg bg-gradient-to-b from-[#1e3a8a] to-[#0f172a] border-2 border-[#facc15]/85 flex items-center justify-center shrink-0 shadow">
        <span className="font-display text-[10px] font-black text-[#fef08a] leading-none">
          {clean.slice(0, 4)}
        </span>
      </div>
    );
  }
  return (
    <div className="w-12 h-12 rounded-xl bg-gradient-to-b from-[#2563eb] to-[#1e1b4b] border-2 border-[#fde047] flex items-center justify-center shrink-0 shadow-md">
      <span className="font-display text-xs font-black text-[#fef08a]">{clean}</span>
    </div>
  );
}

function getLeaderName(alliance: AllianceState, fallbackRuler: string): string {
  return alliance.members.find((m) => m.rank === 'R5')?.name || fallbackRuler;
}

export function AllianceModal({
  snap,
  dash,
  engine,
  alliance,
  isSignedIn = false,
  onUpdateAlliance,
  onSyncAllianceName,
  onSpendResources,
  onGrantReward,
  onAssistActiveTimers,
  onToast,
  onClose,
}: AllianceModalProps) {
  const [section, setSection] = useState<TopSection>('menu');
  const [menuTab, setMenuTab] = useState<AllianceTabId>('info');
  const [manageTab, setManageTab] = useState<ManageTabId>('list');
  const [joinView, setJoinView] = useState<'list' | 'create'>('list');

  // Expanded states for Members Rank 4–1 bars
  const [openRanks, setOpenRanks] = useState<Record<Exclude<AllianceRank, 'R5'>, boolean>>({
    R4: true,
    R3: false,
    R2: false,
    R1: false,
  });

  // Live Firestore directory
  const [liveDirectory, setLiveDirectory] = useState<AllianceDirectoryEntry[]>([]);
  const [loadingDir, setLoadingDir] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);

  // Create new alliance form
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createSlogan, setCreateSlogan] = useState('');
  const [createLang, setCreateLang] = useState('all');
  const [createJoinMode, setCreateJoinMode] = useState<AllianceJoinMode>('free');

  // Setting / Charter form (R5)
  const [nameDraft, setNameDraft] = useState(alliance.name || dash.profile.allianceName);
  const [tagDraft, setTagDraft] = useState(alliance.tag);
  const [mottoDraft, setMottoDraft] = useState(alliance.motto);
  const [joinModeDraft, setJoinModeDraft] = useState<AllianceJoinMode>(alliance.joinMode);
  const [languageDraft, setLanguageDraft] = useState(alliance.language || 'all');

  // Confirmations & lightweight overlays
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmSwitchId, setConfirmSwitchId] = useState<string | null>(null);
  const [mailTarget, setMailTarget] = useState<{ tag: string; name: string; leader: string } | null>(null);
  const [mailDraft, setMailDraft] = useState('');

  // Invite / add member form (R5 & R4)
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRank, setNewMemberRank] = useState<AllianceRank>('R1');
  const [newMemberPower, setNewMemberPower] = useState('4200');

  // Governance poll creation state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptA, setPollOptA] = useState('');
  const [pollOptB, setPollOptB] = useState('');

  // Distribution medal payout state
  const [distMemberId, setDistMemberId] = useState(alliance.members[0]?.id || '');
  const [distMedalType, setDistMedalType] = useState<'victor' | 'valor' | 'shrine'>('victor');

  useEffect(() => {
    setNameDraft(alliance.name || dash.profile.allianceName);
    setTagDraft(alliance.tag);
    setMottoDraft(alliance.motto);
    setJoinModeDraft(alliance.joinMode);
    setLanguageDraft(alliance.language || 'all');
  }, [alliance.name, alliance.tag, alliance.motto, alliance.joinMode, alliance.language, dash.profile.allianceName]);

  useEffect(() => {
    if (!isSignedIn) return;
    let active = true;
    setLoadingDir(true);
    adminListAlliances()
      .then((rows) => {
        if (!active) return;
        const mapped: AllianceDirectoryEntry[] = rows.map((r) => ({
          id: r.id,
          name: r.name || 'Unnamed Alliance',
          tag: (r.tag || 'AL').toUpperCase().slice(0, 4),
          slogan: r.description || 'Stand united beneath the Rising Towers.',
          leaderName: r.leaderUid ? `Leader ${r.leaderUid.slice(0, 6)}` : 'Realm Commander',
          power: Math.max(150000, (r.memberCount || 1) * 42000),
          language: 'all',
          joinMode: 'confirm',
          level: r.memberCap >= 200 ? 5 : r.memberCap >= 160 ? 4 : r.memberCap >= 120 ? 3 : r.memberCap >= 80 ? 2 : 1,
          memberCount: r.memberCount || 0,
          memberCap: r.memberCap || 50,
          source: 'live',
        }));
        setLiveDirectory(mapped);
      })
      .catch(() => {
        if (active) setLiveDirectory([]);
      })
      .finally(() => {
        if (active) setLoadingDir(false);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn]);

  const now = Date.now();
  const memberCap = getAllianceMemberCap(alliance.level);
  const rankCaps = getAllianceRankCaps(alliance.level);
  const renameCost = getAllianceRenameCost(alliance);
  const displayName = alliance.name || dash.profile.allianceName;
  const currentLeaderName = getLeaderName(alliance, dash.profile.rulerName);
  const isR5 = alliance.playerRank === 'R5';
  const isR4 = alliance.playerRank === 'R4';
  const canManageMembers = isR5 || isR4;

  const unclaimedGifts = alliance.gifts.filter((g) => !g.claimed).length;
  const pendingHelps = alliance.helpQueue.filter((h) => !h.youHelped).length;
  const activeBattles = snap.activeMissions.filter((m) => m.kind === 'attack');
  const shrinesList = useMemo(() => snap.minimapLandmarks, [snap.minimapLandmarks]);
  const totalPower = alliance.members.reduce((sum, m) => sum + m.power, 0) + snap.kingdomPower;
  const expPct = Math.min(100, Math.round((alliance.exp / Math.max(1, alliance.nextExp)) * 100));
  const tributeReady = now >= snap.kingdom.nextTributeAt;
  const rallyActive = now < snap.kingdom.rallyBuffUntil;

  // Combined alliance directory including current player's alliance (when joined) + live + presets
  const allDirectoryEntries = useMemo(() => {
    const out: AllianceDirectoryEntry[] = [];
    const seen = new Set<string>();
    const add = (entry: AllianceDirectoryEntry) => {
      const key = `${entry.tag.toUpperCase()}:${entry.name.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(entry);
    };
    if (alliance.joined) {
      add({
        id: 'current_alliance',
        name: displayName,
        tag: alliance.tag,
        slogan: alliance.motto,
        leaderName: currentLeaderName,
        power: totalPower,
        language: alliance.language || 'all',
        joinMode: alliance.joinMode,
        level: alliance.level,
        memberCount: alliance.members.length,
        memberCap,
        source: 'live',
      });
    }
    for (const item of [...liveDirectory, ...NEPALESE_PRESET_ALLIANCES]) {
      add(item);
    }
    return out;
  }, [
    alliance.joined,
    alliance.tag,
    alliance.motto,
    alliance.language,
    alliance.joinMode,
    alliance.level,
    alliance.members.length,
    displayName,
    currentLeaderName,
    totalPower,
    memberCap,
    liveDirectory,
  ]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allDirectoryEntries;
    return allDirectoryEntries.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.tag.toLowerCase().includes(q) ||
        e.slogan.toLowerCase().includes(q) ||
        e.leaderName.toLowerCase().includes(q) ||
        e.language.toLowerCase().includes(q),
    );
  }, [allDirectoryEntries, searchQuery]);

  const rankedAlliances = useMemo(
    () => [...allDirectoryEntries].sort((a, b) => b.power - a.power),
    [allDirectoryEntries],
  );

  const selectedEntry = useMemo(() => {
    const found = filteredDirectory.find((e) => e.id === selectedEntryId);
    return found || filteredDirectory[0] || null;
  }, [filteredDirectory, selectedEntryId]);

  const handleJoinEntry = (entry: AllianceDirectoryEntry) => {
    const memberExists = alliance.members.some((m) => m.name === dash.profile.rulerName);
    const nextMembers = memberExists
      ? alliance.members.map((m) =>
          m.name === dash.profile.rulerName
            ? { ...m, rank: 'R1' as AllianceRank, title: ALLIANCE_RANK_META.R1.title }
            : m,
        )
      : [
          ...alliance.members,
          {
            id: `m_you_${Date.now()}`,
            name: dash.profile.rulerName,
            rank: 'R1' as AllianceRank,
            title: ALLIANCE_RANK_META.R1.title,
            power: Math.max(2500, snap.kingdomPower),
            online: true,
            donations: 0,
            medals: 0,
          },
        ];
    onUpdateAlliance({
      ...alliance,
      joined: true,
      name: entry.name,
      tag: entry.tag,
      motto: entry.slogan,
      joinMode: entry.joinMode,
      language: entry.language,
      level: entry.level,
      playerRank: 'R1',
      members: nextMembers,
    });
    onSyncAllianceName(entry.name);
    setConfirmSwitchId(null);
    setSection('menu');
    setMenuTab('info');
    onToast(`Joined [${entry.tag}] ${entry.name}!`);
  };

  const handleCreateAlliance = () => {
    const cleanName = createName.trim();
    const cleanTag = createTag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    const cleanSlogan = createSlogan.trim() || 'Unity of the Peaks — Rise Together.';
    if (cleanName.length < 3) {
      onToast('Enter an alliance name (at least 3 characters).');
      return;
    }
    if (cleanTag.length < 2) {
      onToast('Enter a 2 to 4 character alliance tag.');
      return;
    }
    const leaderMember = {
      id: `m_leader_${Date.now()}`,
      name: dash.profile.rulerName,
      rank: 'R5' as AllianceRank,
      title: 'Maharaja (Leader)',
      power: Math.max(4000, snap.kingdomPower),
      online: true,
      donations: 0,
      medals: 0,
    };
    onUpdateAlliance({
      ...alliance,
      joined: true,
      name: cleanName,
      tag: cleanTag,
      motto: cleanSlogan,
      joinMode: createJoinMode,
      language: createLang,
      playerRank: 'R5',
      renameUsed: false,
      level: 1,
      exp: 0,
      nextExp: 1000,
      members: [leaderMember],
      applications: [],
    });
    onSyncAllianceName(cleanName);
    setCreateName('');
    setCreateTag('');
    setCreateSlogan('');
    setSection('menu');
    setMenuTab('info');
    onToast(`Founded [${cleanTag}] ${cleanName} for free! You are R5 Leader.`);
  };

  const saveSettings = () => {
    if (!isR5) {
      onToast('Only the R5 Leader can modify alliance settings.');
      return;
    }
    const cleanName = nameDraft.trim() || displayName;
    const cleanTag = tagDraft.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || alliance.tag;
    const cleanMotto = mottoDraft.trim() || alliance.motto;
    const identityChanged = cleanName !== displayName || cleanTag !== alliance.tag;

    if (identityChanged && renameCost > 0) {
      if ((snap.res.crystal || 0) < renameCost || !onSpendResources({ crystal: renameCost })) {
        onToast(`Need ${renameCost} Crystals to rename or change tag.`);
        return;
      }
    }

    onUpdateAlliance({
      ...alliance,
      name: cleanName,
      tag: cleanTag,
      motto: cleanMotto,
      joinMode: joinModeDraft,
      language: languageDraft,
      renameUsed: alliance.renameUsed || identityChanged,
    });
    onSyncAllianceName(cleanName);
    if (identityChanged) {
      onToast(
        renameCost > 0
          ? `Alliance updated to [${cleanTag}] ${cleanName} (-${renameCost} Crystals).`
          : `Alliance updated to [${cleanTag}] ${cleanName} (Free first setup!).`,
      );
    } else {
      onToast('Alliance settings & slogan updated.');
    }
  };

  const handleAddMember = () => {
    if (!canManageMembers) return;
    const cleanName = newMemberName.trim();
    if (cleanName.length < 2) {
      onToast('Enter a player name to invite.');
      return;
    }
    if (alliance.members.length >= memberCap) {
      onToast(`Alliance is full (${memberCap}/${memberCap} members). Level up to expand!`);
      return;
    }
    if (!canActorAddRank(alliance.playerRank, newMemberRank)) {
      onToast(`${alliance.playerRank} cannot add members to ${newMemberRank}.`);
      return;
    }
    const currentInRank = alliance.members.filter((m) => m.rank === newMemberRank).length;
    if (currentInRank >= rankCaps[newMemberRank]) {
      onToast(`${newMemberRank} rank is full (${currentInRank}/${rankCaps[newMemberRank]}).`);
      return;
    }
    const parsedPower = Math.max(500, Math.floor(Number(newMemberPower) || 4000));
    onUpdateAlliance({
      ...alliance,
      members: [
        ...alliance.members,
        {
          id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          rank: newMemberRank,
          title: ALLIANCE_RANK_META[newMemberRank].title,
          power: parsedPower,
          online: true,
          donations: 0,
          medals: 0,
        },
      ],
    });
    setNewMemberName('');
    onToast(`Added ${cleanName} as ${newMemberRank} (${ALLIANCE_RANK_META[newMemberRank].title})!`);
  };

  const handleRemoveMember = (memberId: string) => {
    const target = alliance.members.find((m) => m.id === memberId);
    if (!target || !canActorRemoveMember(alliance.playerRank, target.rank)) {
      onToast(`${alliance.playerRank} cannot remove that member.`);
      return;
    }
    onUpdateAlliance({
      ...alliance,
      members: alliance.members.filter((m) => m.id !== memberId),
    });
    onToast(`Removed ${target.name} from the alliance.`);
  };

  const handleChangeRank = (memberId: string, newRank: AllianceRank) => {
    const target = alliance.members.find((m) => m.id === memberId);
    if (!target || !canActorChangeRank(alliance.playerRank, target.rank, newRank)) return;
    const countInTarget = alliance.members.filter((m) => m.rank === newRank).length;
    if (countInTarget >= rankCaps[newRank]) {
      onToast(`${newRank} rank is full (${countInTarget}/${rankCaps[newRank]}).`);
      return;
    }
    onUpdateAlliance({
      ...alliance,
      members: alliance.members.map((m) =>
        m.id === memberId ? { ...m, rank: newRank, title: ALLIANCE_RANK_META[newRank].title } : m,
      ),
    });
    onToast(`${target.name} moved to ${newRank} (${ALLIANCE_RANK_META[newRank].title}).`);
  };

  const handleApproveApplication = (appId: string) => {
    if (!canManageMembers) return;
    const app = alliance.applications.find((a) => a.id === appId);
    if (!app) return;
    if (alliance.members.length >= memberCap) {
      onToast(`Alliance is full (${memberCap}/${memberCap}).`);
      return;
    }
    const targetRank: AllianceRank =
      rankCaps.R1 > alliance.members.filter((m) => m.rank === 'R1').length ? 'R1' : 'R2';
    onUpdateAlliance({
      ...alliance,
      applications: alliance.applications.filter((a) => a.id !== appId),
      members: [
        ...alliance.members,
        {
          id: `m_app_${Date.now()}`,
          name: app.name,
          rank: targetRank,
          title: ALLIANCE_RANK_META[targetRank].title,
          power: app.power,
          online: true,
          donations: 0,
          medals: 0,
        },
      ],
    });
    onToast(`Accepted ${app.name} into the alliance (${targetRank})!`);
  };

  const handleDeclineApplication = (appId: string) => {
    if (!canManageMembers) return;
    const app = alliance.applications.find((a) => a.id === appId);
    onUpdateAlliance({
      ...alliance,
      applications: alliance.applications.filter((a) => a.id !== appId),
    });
    if (app) onToast(`Declined application from ${app.name}.`);
  };

  const handleLeaveAlliance = () => {
    onUpdateAlliance({ ...alliance, joined: false });
    setConfirmLeave(false);
    setConfirmSwitchId(null);
    onToast('You left the alliance. You can join or create another anytime.');
  };

  const handleSendMail = () => {
    if (!mailTarget) return;
    const msg = mailDraft.trim();
    if (!msg) {
      onToast('Write a message before sending.');
      return;
    }
    onToast(`Sent mail to [${mailTarget.tag}] ${mailTarget.name} (${mailTarget.leader}).`);
    setMailDraft('');
    setMailTarget(null);
  };

  const handleDonateStructure = (stId: string) => {
    const st = alliance.structures.find((s) => s.id === stId);
    if (!st || st.level >= st.maxLevel) return;
    if (!onSpendResources(st.donateCost)) {
      onToast('Not enough resources to donate.');
      return;
    }
    const nextStructures = alliance.structures.map((item) => {
      if (item.id !== stId) return item;
      let progress = item.progress + 25;
      let level = item.level;
      if (progress >= item.goal) {
        progress -= item.goal;
        level = Math.min(item.maxLevel, level + 1);
        onToast(`${item.name} upgraded to Lv.${level}!`);
      } else {
        onToast(`Contributed to ${item.name} (+25 Progress, +45 Alliance Pts).`);
      }
      return { ...item, progress, level };
    });
    onUpdateAlliance(applyAllianceExp({ ...alliance, structures: nextStructures, points: alliance.points + 45 }, 35));
  };

  const handleDonateTech = (techId: string) => {
    const t = alliance.techs.find((x) => x.id === techId);
    if (!t || t.level >= t.maxLevel) return;
    if (!onSpendResources(t.donateCost)) {
      onToast('Not enough resources to donate to Alliance Technology.');
      return;
    }
    const nextTechs = alliance.techs.map((item) => {
      if (item.id !== techId) return item;
      let progress = item.progress + 25;
      let level = item.level;
      if (progress >= item.goal) {
        progress -= item.goal;
        level = Math.min(item.maxLevel, level + 1);
        onToast(`${item.name} reached Lv.${level}!`);
      } else {
        onToast(`Donated to ${item.name} (+40 Alliance Pts).`);
      }
      return { ...item, progress, level };
    });
    onUpdateAlliance(applyAllianceExp({ ...alliance, techs: nextTechs, points: alliance.points + 40 }, 30));
  };

  const handleClaimGift = (giftId: string) => {
    const g = alliance.gifts.find((x) => x.id === giftId);
    if (!g || g.claimed) return;
    onGrantReward(g.rewardRes);
    const nextGifts = alliance.gifts.map((item) => (item.id === giftId ? { ...item, claimed: true } : item));
    onUpdateAlliance(applyAllianceExp({ ...alliance, gifts: nextGifts, points: alliance.points + 30 }, g.expGain));
    onToast(`Claimed ${g.title} (+${g.expGain} Alliance EXP)!`);
  };

  const handleHelpAll = () => {
    const targets = alliance.helpQueue.filter((h) => !h.youHelped);
    const ptsGain = Math.max(25, targets.length * 25);
    const nextQueue = alliance.helpQueue.map((h) =>
      h.youHelped ? h : { ...h, youHelped: true, helped: Math.min(h.maxHelp, h.helped + 1) },
    );
    onAssistActiveTimers();
    onUpdateAlliance(
      applyAllianceExp({ ...alliance, helpQueue: nextQueue, points: alliance.points + ptsGain }, targets.length * 20 + 15),
    );
    onToast(`Assisted ${targets.length} allies & sped up active timers (+${ptsGain} Alliance Pts)!`);
  };

  const handleBuyShopItem = (item: AllianceShopItem) => {
    const bought = alliance.shopPurchases[item.id] || 0;
    if (bought >= item.stock) return;
    if (alliance.points < item.costPoints) {
      onToast('Not enough Alliance Points.');
      return;
    }
    const itemsMap = item.itemId ? { [item.itemId]: item.qty } : undefined;
    onGrantReward(item.directRes, itemsMap);
    onUpdateAlliance({
      ...alliance,
      points: alliance.points - item.costPoints,
      shopPurchases: { ...alliance.shopPurchases, [item.id]: bought + 1 },
    });
    onToast(`Purchased ${item.title} from Sangha Pasal!`);
  };

  const handleVote = (pollId: string, optionId: string) => {
    const nextPolls = alliance.polls.map((p) => {
      if (p.id !== pollId || p.closed || p.votedOptionId) return p;
      return {
        ...p,
        votedOptionId: optionId,
        options: p.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o)),
      };
    });
    onUpdateAlliance({ ...alliance, polls: nextPolls });
    onToast('Your vote was recorded in the Sabha.');
  };

  const handleCreatePoll = () => {
    const q = pollQuestion.trim();
    const a = pollOptA.trim();
    const b = pollOptB.trim();
    if (!q || !a || !b) {
      onToast('Enter a poll question and two choices.');
      return;
    }
    const newPoll = {
      id: `poll_${Date.now()}`,
      question: q,
      author: dash.profile.rulerName,
      options: [
        { id: 'opt_1', label: a, votes: 1 },
        { id: 'opt_2', label: b, votes: 0 },
      ],
      votedOptionId: 'opt_1',
      closed: false,
      createdAt: Date.now(),
    };
    onUpdateAlliance({ ...alliance, polls: [newPoll, ...alliance.polls] });
    setPollQuestion('');
    setPollOptA('');
    setPollOptB('');
    onToast('New Sabha poll opened!');
  };

  const handleDistributeMedal = () => {
    if (alliance.medals[distMedalType] <= 0) {
      onToast('No medals left in that pool.');
      return;
    }
    const member = alliance.members.find((m) => m.id === distMemberId);
    if (!member) return;
    const label =
      distMedalType === 'victor'
        ? 'Victor Medal'
        : distMedalType === 'valor'
          ? 'Durga Valor Medal'
          : 'Shrine Keeper Medal';
    onUpdateAlliance({
      ...alliance,
      medals: { ...alliance.medals, [distMedalType]: alliance.medals[distMedalType] - 1 },
      members: alliance.members.map((m) => (m.id === member.id ? { ...m, medals: m.medals + 1 } : m)),
      distributionLog: [
        { id: `dl_${Date.now()}`, memberName: member.name, medalType: label, count: 1, ts: Date.now() },
        ...alliance.distributionLog.slice(0, 14),
      ],
    });
    onToast(`Awarded 1 ${label} to ${member.name}!`);
  };

  const renderAllianceDirectoryView = (mode: 'joined' | 'join_gate') => (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-0">
      {/* Left: Search + Table */}
      <div className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-slate-600/60">
        <div className="p-2.5 bg-[#1b2434] flex items-center gap-2 border-b border-slate-600/50">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search alliance name, tag, leader or slogan..."
            aria-label="Search alliances"
            className="flex-1 rounded bg-[#0c121e] border border-slate-500/60 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#60a5fa] select-text"
          />
          <button
            type="button"
            onClick={() => onToast(filteredDirectory.length ? `Showing ${filteredDirectory.length} alliances.` : 'No matches found.')}
            className="px-2.5 py-1.5 rounded bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border border-sky-200/70 text-white cursor-pointer"
            aria-label="Search alliances"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        {/* Table Header */}
        <div className="grid grid-cols-[minmax(165px,1.8fr)_95px_70px_70px] gap-2 px-3 py-2 bg-[#161e2e] border-b border-slate-600/60 text-[10.5px] font-bold uppercase tracking-wide text-slate-300">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-slate-400" /> Alliance Name
          </div>
          <div className="text-right">Power</div>
          <div className="text-center">Member</div>
          <div className="text-center">Language</div>
        </div>

        {/* Table Rows */}
        <div className="flex-1 overflow-y-auto ornate-scroll divide-y divide-slate-700/50 bg-[#202c41]">
          {loadingDir && (
            <div className="px-3 py-2 text-[11px] text-sky-300">Loading live alliances from realm server...</div>
          )}
          {filteredDirectory.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-300">No alliances match your search.</div>
          ) : (
            filteredDirectory.map((entry) => {
              const selected = selectedEntry?.id === entry.id;
              const isMine = entry.id === 'current_alliance';
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setSelectedEntryId(entry.id);
                    setConfirmSwitchId(null);
                  }}
                  className={`w-full grid grid-cols-[minmax(165px,1.8fr)_95px_70px_70px] gap-2 items-center px-3 py-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#3b529c] text-white'
                      : 'hover:bg-[#2b3b59] text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <EmblemShield tag={entry.tag} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        [{entry.tag}]{entry.name}
                      </div>
                      <div className={`text-[10px] truncate ${selected ? 'text-blue-100' : 'text-slate-300'}`}>
                        {isMine
                          ? 'Your Alliance'
                          : entry.joinMode === 'confirm'
                            ? 'Confirmation needed'
                            : 'Free'}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-[11px] text-right font-semibold tabular-nums">
                    {entry.power.toLocaleString()}
                  </div>
                  <div className="font-mono-num text-[11px] text-center tabular-nums">
                    {entry.memberCount}/{entry.memberCap}
                  </div>
                  <div className="text-[11px] text-center truncate">{entry.language}</div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Preview Card (matching Screenshot 3) */}
      <div className="bg-[#232f44] p-3 flex flex-col gap-2.5">
        {selectedEntry ? (
          <>
            {/* Crimson Ribbon + Power */}
            <div className="relative rounded-lg bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border border-[#facc15]/80 px-3 py-2 text-center shadow-md">
              <div className="font-display text-sm font-black text-white tracking-wide truncate">
                [{selectedEntry.tag}]{selectedEntry.name}
              </div>
              <div className="font-mono-num text-xs font-bold text-[#fde047] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                <Swords className="w-3.5 h-3.5" />
                {selectedEntry.power.toLocaleString()}
              </div>
            </div>

            {/* Leader Row */}
            <div className="flex items-center gap-2.5 px-1">
              <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-[#334155] to-[#0f172a] border-2 border-[#facc15]/80 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5 text-[#fde047]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold text-slate-300">Leader</div>
                <div className="text-sm font-bold text-white truncate">{selectedEntry.leaderName}</div>
                <div className="text-[10px] text-slate-300">
                  Lv.{selectedEntry.level} · {selectedEntry.memberCount}/{selectedEntry.memberCap} ·{' '}
                  {selectedEntry.source === 'live' ? 'Live' : 'Preset'}
                </div>
              </div>
            </div>

            {/* Manifesto / Slogan Box */}
            <div className="flex-1 min-h-[140px] rounded-lg bg-[#141c2b] border border-slate-600/55 p-3 text-xs text-slate-100 leading-relaxed whitespace-pre-wrap overflow-y-auto ornate-scroll flex items-start justify-center text-center">
              <p>{selectedEntry.slogan}</p>
            </div>

            {/* Green INFO / Join + Blue MAIL buttons */}
            {confirmSwitchId === selectedEntry.id ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleJoinEntry(selectedEntry)}
                  className="flex-1 py-2 rounded-lg bg-gradient-to-b from-[#65a30d] to-[#3f6212] border border-[#bef264]/80 text-xs font-black text-white cursor-pointer"
                >
                  Confirm {mode === 'joined' ? 'Switch' : 'Join'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSwitchId(null)}
                  className="px-3 py-2 rounded-lg bg-slate-700 border border-slate-500 text-xs font-bold text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedEntry.id === 'current_alliance') {
                      setSection('menu');
                      setMenuTab('info');
                    } else if (mode === 'join_gate') {
                      handleJoinEntry(selectedEntry);
                    } else {
                      setConfirmSwitchId(selectedEntry.id);
                    }
                  }}
                  className="py-2 rounded-lg bg-gradient-to-b from-[#84cc16] to-[#4d7c0f] border border-[#d9f99d]/75 text-xs font-black text-white uppercase tracking-wide shadow cursor-pointer hover:brightness-110"
                >
                  {selectedEntry.id === 'current_alliance'
                    ? 'Info'
                    : mode === 'join_gate'
                      ? selectedEntry.joinMode === 'confirm'
                        ? 'Apply'
                        : 'Join'
                      : 'Join / Info'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMailTarget({
                      tag: selectedEntry.tag,
                      name: selectedEntry.name,
                      leader: selectedEntry.leaderName,
                    });
                    setMailDraft('');
                  }}
                  className="py-2 rounded-lg bg-gradient-to-b from-[#60a5fa] to-[#2563eb] border border-[#bfdbfe]/80 text-xs font-black text-white uppercase tracking-wide shadow cursor-pointer hover:brightness-110"
                >
                  Mail
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-slate-300">
            Select an alliance to view its info and slogan.
          </div>
        )}
      </div>
    </div>
  );

  // NOT JOINED VIEW (same crisp ALLIANCE frame with Alliance List + Create FREE)
  if (!alliance.joined) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4" onClick={onClose}>
        <div
          role="dialog"
          aria-label="Join or Create Alliance"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[1060px] h-[88vh] max-h-[680px] flex flex-col rounded-xl overflow-hidden bg-[#1e2736] border-2 border-[#e2e8f0]/80 shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
        >
          {/* Metallic Top Header */}
          <div className="h-11 bg-[#dde2ea] flex items-stretch justify-between border-b-2 border-[#94a3b8]">
            <div className="flex items-stretch min-w-0">
              <div className="px-5 bg-[#131b2c] flex items-center font-display text-sm font-black tracking-wider text-white">
                ALLIANCE
              </div>
              <button
                type="button"
                onClick={() => setJoinView('list')}
                className={`px-5 text-xs font-black uppercase tracking-wide cursor-pointer whitespace-nowrap ${
                  joinView === 'list'
                    ? 'bg-gradient-to-b from-[#3b59d4] to-[#1e3a8a] text-white'
                    : 'text-[#64748b] hover:text-[#1e293b]'
                }`}
              >
                Alliance List ({allDirectoryEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setJoinView('create')}
                className={`px-5 text-xs font-black uppercase tracking-wide cursor-pointer whitespace-nowrap ${
                  joinView === 'create'
                    ? 'bg-gradient-to-b from-[#3b59d4] to-[#1e3a8a] text-white'
                    : 'text-[#64748b] hover:text-[#1e293b]'
                }`}
              >
                Create Alliance (FREE)
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 text-[#334155] hover:bg-slate-300 cursor-pointer"
              aria-label="Close Alliance Hub"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {joinView === 'list' ? (
            renderAllianceDirectoryView('join_gate')
          ) : (
            <div className="flex-1 overflow-y-auto p-5 bg-[#1e293b] flex justify-center items-start">
              <div className="w-full max-w-[580px] rounded-xl bg-[#131c2b] border border-slate-600/70 p-5 flex flex-col gap-3.5 shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-black text-white">Create New Alliance</h2>
                  <span className="text-[11px] font-bold text-emerald-300">First Creation FREE</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                    Alliance Name
                    <input
                      value={createName}
                      onChange={(e) => setCreateName(e.target.value)}
                      maxLength={32}
                      placeholder="e.g. Himalayan Defenders"
                      className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs text-white select-text"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                    Tag (2–4 chars)
                    <input
                      value={createTag}
                      onChange={(e) => setCreateTag(e.target.value.toUpperCase())}
                      maxLength={4}
                      placeholder="HMD"
                      className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs uppercase text-white select-text"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                  Alliance Slogan
                  <textarea
                    value={createSlogan}
                    onChange={(e) => setCreateSlogan(e.target.value)}
                    rows={3}
                    maxLength={180}
                    placeholder="Defend the peaks together with courage and honor."
                    className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs text-white select-text resize-none"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                    Join Policy
                    <select
                      value={createJoinMode}
                      onChange={(e) => setCreateJoinMode(e.target.value as AllianceJoinMode)}
                      className="rounded bg-[#0c121e] border border-slate-500/70 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="free">Free</option>
                      <option value="confirm">Confirmation needed</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                    Language
                    <select
                      value={createLang}
                      onChange={(e) => setCreateLang(e.target.value)}
                      className="rounded bg-[#0c121e] border border-slate-500/70 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="all">all</option>
                      <option value="English">English</option>
                      <option value="नेपाली">नेपाली</option>
                    </select>
                  </label>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Starts at <strong>Level 1 (50 max members)</strong> and scales to <strong>Level 5 (200 max members)</strong>. You start as <strong>R5 Leader</strong>. Later name or tag changes cost <strong>500 Crystals</strong>.
                </p>
                <button
                  type="button"
                  onClick={handleCreateAlliance}
                  className="self-start px-5 py-2 rounded-lg bg-gradient-to-b from-[#84cc16] to-[#4d7c0f] border border-[#d9f99d]/80 text-xs font-black text-white cursor-pointer hover:brightness-110"
                >
                  Create Alliance (FREE)
                </button>
              </div>
            </div>
          )}

          {/* Lightweight Mail Composer Overlay */}
          {mailTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setMailTarget(null)}>
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[400px] rounded-xl bg-[#182234] border-2 border-[#60a5fa] p-4 flex flex-col gap-3 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-white inline-flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-sky-300" /> Mail [{mailTarget.tag}] {mailTarget.name}
                  </div>
                  <button type="button" onClick={() => setMailTarget(null)} className="text-slate-300 hover:text-white cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-[11px] text-slate-300">Recipient: {mailTarget.leader}</div>
                <textarea
                  value={mailDraft}
                  onChange={(e) => setMailDraft(e.target.value)}
                  rows={4}
                  placeholder="Write your alliance message..."
                  className="rounded bg-[#0c121e] border border-slate-500/70 p-2.5 text-xs text-white select-text resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setMailTarget(null)} className="px-3 py-1.5 rounded bg-slate-700 text-xs font-bold text-white cursor-pointer">
                    Cancel
                  </button>
                  <button type="button" onClick={handleSendMail} className="px-4 py-1.5 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-bold text-white cursor-pointer">
                    Send Mail
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // JOINED ALLIANCE HUB — EXACT MENU / MEMBERS / MANAGE LAYOUT
  const activeMenuDef = ALLIANCE_TABS.find((t) => t.id === menuTab) || ALLIANCE_TABS[0];

  const manageItems: Array<{ id: ManageTabId; label: string; icon: typeof Shield; badge?: number }> = [
    { id: 'list', label: 'ALLIANCE LIST', icon: Shield },
    { id: 'ranking', label: 'RANKING', icon: Trophy },
    { id: 'applications', label: 'APPLICATION LIST', icon: ScrollText, badge: alliance.applications.length },
    { id: 'invite', label: 'INVITE', icon: Handshake },
    { id: 'setting', label: 'SETTING', icon: Settings },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Alliance Hub"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1120px] h-[90vh] max-h-[700px] flex flex-col rounded-xl overflow-hidden bg-[#1e2736] border-2 border-[#e2e8f0]/85 shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        {/* TOP BAR MATCHING ALL 3 SCREENSHOTS: ALLIANCE | MENU | MEMBERS | MANAGE */}
        <div className="h-11 bg-[#dde2ea] flex items-stretch justify-between border-b-2 border-[#94a3b8] shrink-0">
          <div className="flex items-stretch min-w-0">
            <div className="px-5 sm:px-7 bg-[#121928] flex items-center font-display text-sm sm:text-base font-black tracking-wider text-white shrink-0">
              ALLIANCE
            </div>
            {(
              [
                { id: 'menu', label: 'MENU' },
                { id: 'members', label: 'MEMBERS' },
                { id: 'manage', label: 'MANAGE' },
              ] as Array<{ id: TopSection; label: string }>
            ).map((t) => {
              const active = section === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`px-4 sm:px-7 text-xs sm:text-[13px] font-black uppercase tracking-wide border-r border-[#cbd5e1] cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-gradient-to-b from-[#3b59d4] to-[#1e3a8a] text-white shadow-inner'
                      : 'text-[#64748b] hover:bg-[#cfd6e2] hover:text-[#1e293b]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 text-[#334155] hover:bg-slate-300 cursor-pointer shrink-0"
            aria-label="Close Alliance Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SECTION 1: MENU (Screenshot 1 — Left Rail + Info Shield + Slogan Panel + all 10 Core Tabs) */}
        {section === 'menu' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[192px_1fr]">
            {/* Left Rail */}
            <nav
              aria-label="Alliance Menu Tabs"
              className="bg-[#e5e9f0] border-b md:border-b-0 md:border-r-2 border-[#94a3b8] p-1.5 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto shrink-0"
            >
              {ALLIANCE_TABS.map((item) => {
                const Icon = TAB_ICON[item.id];
                const active = menuTab === item.id;
                const badge =
                  item.id === 'gift'
                    ? unclaimedGifts
                    : item.id === 'help'
                      ? pendingHelps
                      : item.id === 'battle'
                        ? activeBattles.length
                        : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMenuTab(item.id)}
                    className={`relative px-2.5 py-2 rounded-md flex items-center gap-2 text-left cursor-pointer shrink-0 transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#111827] shadow-md'
                        : 'bg-[#d5dbe6] hover:bg-[#c5cede] text-[#475569]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#1e3a8a]' : 'text-[#475569]'}`} />
                    <span className="text-[11px] font-black uppercase tracking-wide whitespace-nowrap flex-1">
                      {item.id === 'info' ? 'INFO' : item.label.toUpperCase()}
                    </span>
                    {badge > 0 && (
                      <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-600 font-mono-num text-[9px] font-bold text-white flex items-center justify-center">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Menu Content */}
            <div className="flex-1 min-h-0 overflow-y-auto ornate-scroll bg-[#1e293b]">
              {menuTab === 'info' ? (
                <div className="h-full grid grid-cols-1 md:grid-cols-[290px_1fr]">
                  {/* Left Emblem Banner + Info Table (matching Screenshot 1) */}
                  <div className="bg-[#233047] border-b md:border-b-0 md:border-r border-slate-600/60 flex flex-col">
                    <div className="relative p-4 flex flex-col items-center gap-3 bg-gradient-to-b from-[#1e2a4a] via-[#1b2e63] to-[#172033]">
                      <div className="w-full rounded-lg bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border border-[#facc15]/80 px-3 py-1.5 text-center shadow">
                        <div className="font-display text-sm font-black text-white truncate">
                          [{alliance.tag}]{displayName}
                        </div>
                        <div className="font-mono-num text-xs font-bold text-[#fde047] inline-flex items-center gap-1 tabular-nums">
                          <Swords className="w-3.5 h-3.5" />
                          {totalPower.toLocaleString()}
                        </div>
                      </div>

                      <EmblemShield tag={alliance.tag} size="lg" />

                      <button
                        type="button"
                        onClick={() => {
                          setMailTarget({
                            tag: alliance.tag,
                            name: displayName,
                            leader: currentLeaderName,
                          });
                          setMailDraft('');
                        }}
                        className="self-end px-3 py-1 rounded bg-gradient-to-b from-[#60a5fa] to-[#2563eb] border border-[#bfdbfe]/80 text-[11px] font-black text-white inline-flex items-center gap-1 cursor-pointer shadow hover:brightness-110"
                      >
                        <Mail className="w-3.5 h-3.5" /> MAIL
                      </button>
                    </div>

                    {/* Clean Tabular Rows */}
                    <div className="divide-y divide-slate-600/50 text-xs">
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300">Alliance commander</span>
                        <span className="font-bold text-white truncate">{currentLeaderName}</span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300">Member</span>
                        <span className="font-mono-num font-bold text-white tabular-nums">
                          {alliance.members.length}/{memberCap}
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300">Alliance Level</span>
                        <span className="font-mono-num font-bold text-white tabular-nums">
                          Lv.{alliance.level}
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300">Join Rule</span>
                        <span className="font-bold text-sky-200">
                          {alliance.joinMode === 'confirm' ? 'Confirmation needed' : 'Free'}
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300">Your Rank</span>
                        <span className="font-bold text-amber-300">
                          {alliance.playerRank} · {ALLIANCE_RANK_META[alliance.playerRank].title}
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-slate-300">Alliance Points</span>
                        <span className="font-mono-num font-bold text-[#fde047] inline-flex items-center gap-1 tabular-nums">
                          <Coins className="w-3.5 h-3.5" /> {alliance.points.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Manifesto / Slogan Panel (matching Screenshot 1) */}
                  <div className="p-4 flex flex-col justify-between gap-4 bg-[#192334]">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-700/70 pb-2">
                        <span className="text-xs font-bold text-slate-300 uppercase tracking-wide">
                          Alliance Slogan · संघ घोषणा
                        </span>
                        {isR5 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSection('manage');
                              setManageTab('setting');
                            }}
                            className="text-[11px] text-sky-300 hover:underline cursor-pointer"
                          >
                            Edit in Settings
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-white/95 leading-relaxed whitespace-pre-wrap pt-1">
                        {alliance.motto}
                      </p>
                    </div>

                    {/* Alliance Progress & Quick Actions */}
                    <div className="flex flex-col gap-2.5 pt-3 border-t border-slate-700/60">
                      <div className="flex items-center justify-between text-[11px] text-slate-300">
                        <span>EXP {alliance.exp}/{alliance.nextExp} (Lv.{alliance.level})</span>
                        <span>Cap: Lv.1 (50) → Lv.5 (200)</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#0c121e] border border-slate-600/60 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-[#d97706] to-[#fde047]" style={{ width: `${expPct}%` }} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!tributeReady}
                          onClick={() => {
                            engine.claimAllianceTribute();
                            onUpdateAlliance(applyAllianceExp({ ...alliance, points: alliance.points + 35 }, 40));
                          }}
                          className="px-3.5 py-2 rounded-lg bg-gradient-to-b from-[#f59e0b] to-[#b45309] border border-[#fef08a]/70 text-xs font-bold text-white cursor-pointer disabled:opacity-45"
                        >
                          {tributeReady ? 'Claim Daily Tribute' : 'Tribute Cooldown'}
                        </button>
                        <button
                          type="button"
                          disabled={rallyActive}
                          onClick={() => {
                            engine.activateAllianceRally();
                            onUpdateAlliance(applyAllianceExp({ ...alliance, points: alliance.points + 25 }, 25));
                          }}
                          className="px-3.5 py-2 rounded-lg bg-gradient-to-b from-[#dc2626] to-[#991b1b] border border-red-300/60 text-xs font-bold text-white cursor-pointer disabled:opacity-45"
                        >
                          {rallyActive ? 'Rally Horn Active (+25%)' : 'Blow Rally Horn (+25%)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSection('manage');
                            setManageTab('list');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#283956] hover:bg-[#33496e] border border-slate-500/60 text-xs font-bold text-sky-200 cursor-pointer"
                        >
                          Other Alliances ({Math.max(0, allDirectoryEntries.length - 1)})
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-600/50">
                    <div>
                      <h2 className="font-display text-sm sm:text-base font-black text-[#ffe49c]">
                        {activeMenuDef.label}{' '}
                        <span className="text-xs font-semibold text-amber-200/75">({activeMenuDef.nepali})</span>
                      </h2>
                      <p className="text-[11px] text-slate-300">{activeMenuDef.desc}</p>
                    </div>
                    {menuTab === 'help' && (
                      <button
                        type="button"
                        onClick={handleHelpAll}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-b from-[#f59e0b] to-[#b45309] border border-[#fef08a]/70 text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1"
                      >
                        <Handshake className="w-3.5 h-3.5" /> Assist All
                      </button>
                    )}
                  </div>

                  {/* BATTLE */}
                  {menuTab === 'battle' && (
                    <div className="flex flex-col gap-2.5">
                      {activeBattles.length === 0 ? (
                        <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-5 text-center text-xs text-slate-300">
                          No active alliance combat marches right now. Dispatch squads on the World Map to track live invasions here!
                        </div>
                      ) : (
                        activeBattles.map((m) => (
                          <div key={m.squadId} className="rounded-xl bg-[#131c2b] border border-red-400/50 p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-red-200 flex items-center gap-1.5">
                                <Swords className="w-4 h-4 text-red-400 shrink-0" />
                                <span className="truncate">Attack on {m.targetName}{m.targetLevel ? ` Lv.${m.targetLevel}` : ''}</span>
                              </div>
                              <div className="text-[10.5px] font-mono-num text-slate-300 mt-0.5">
                                {m.units} troops · {m.km.toFixed(1)} km · Phase: {m.phase}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                engine.focusSquad(m.squadId);
                                onClose();
                              }}
                              className="px-2.5 py-1 rounded bg-[#b45309] text-[11px] font-bold text-white cursor-pointer shrink-0"
                            >
                              Track
                            </button>
                          </div>
                        ))
                      )}
                      <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 text-xs flex items-center justify-between">
                        <span className="text-slate-300">Alliance Rally Attack Buff</span>
                        <span className="font-mono-num font-bold text-[#4ade80]">+{snap.shrineBuffs.atkBonusPct}% ATK</span>
                      </div>
                    </div>
                  )}

                  {/* SHRINE */}
                  {menuTab === 'shrine' && (
                    <div className="flex flex-col gap-2.5">
                      <div className="rounded-lg bg-[#131c2b] border border-[#d6a244]/40 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-200 font-semibold">
                          Territory Cap (C → B → A → Congress)
                        </span>
                        <span
                          className={`font-mono-num font-black ${
                            snap.shrineBuffs.totalHeld >= snap.shrineBuffs.maxAllowed
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {snap.shrineBuffs.totalHeld} / {snap.shrineBuffs.maxAllowed} Held
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                        <div className="rounded-lg bg-[#131c2b] border border-slate-600/50 p-2">
                          <div className="text-[9.5px] text-slate-300">Tier C Shrines</div>
                          <div className="font-mono-num text-sm font-black text-sky-300">{snap.shrineBuffs.capturedC}</div>
                        </div>
                        <div className="rounded-lg bg-[#131c2b] border border-slate-600/50 p-2">
                          <div className="text-[9.5px] text-slate-300">Tier B Shrines</div>
                          <div className="font-mono-num text-sm font-black text-purple-300">{snap.shrineBuffs.capturedB}</div>
                        </div>
                        <div className="rounded-lg bg-[#131c2b] border border-slate-600/50 p-2">
                          <div className="text-[9.5px] text-slate-300">Tier A Shrines</div>
                          <div className="font-mono-num text-sm font-black text-amber-300">{snap.shrineBuffs.capturedA}</div>
                        </div>
                        <div className="rounded-lg bg-[#131c2b] border border-slate-600/50 p-2">
                          <div className="text-[9.5px] text-slate-300">Congress</div>
                          <div className="font-mono-num text-sm font-black text-[#4ade80]">
                            {snap.shrineBuffs.holdsCongress ? 'HELD' : 'OPEN'}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {[...shrinesList]
                          .sort((a, b) => (a.owner === 'player' ? -1 : 1) - (b.owner === 'player' ? -1 : 1))
                          .slice(0, 12)
                          .map((lm) => {
                            const def = engine.getWorldLandmarkDefs().find((d) => d.id === lm.id);
                            const capStatus = engine.getLandmarkCaptureStatus(lm.id);
                            const prettyName =
                              def?.name ?? lm.id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
                            const statusLabel =
                              lm.owner === 'player'
                                ? 'Held'
                                : isShieldActive(lm.shieldUntil, now)
                                  ? `Shield ${formatShieldDuration((lm.shieldUntil || 0) - now)}`
                                  : capStatus.reason === 'limit_reached'
                                    ? 'Cap Full'
                                    : capStatus.reason === 'missing_link'
                                      ? 'Locked'
                                      : 'Open';
                            const statusCls =
                              lm.owner === 'player'
                                ? 'text-[#4ade80]'
                                : isShieldActive(lm.shieldUntil, now)
                                  ? 'text-amber-300'
                                  : capStatus.reason === 'limit_reached'
                                    ? 'text-rose-300'
                                    : capStatus.reason === 'missing_link'
                                      ? 'text-slate-400'
                                      : 'text-sky-300';
                            return (
                              <div key={lm.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-2.5 flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-[#ffe49c] truncate">{prettyName}</div>
                                    <div className="text-[10px] font-mono-num text-slate-300 truncate">
                                      {lm.tier === 'congress' ? 'Congress' : `Tier ${lm.tier}`} ·{' '}
                                      <span className={statusCls}>{statusLabel}</span>
                                      {lm.owner === 'player' && isShieldActive(lm.shieldUntil, now)
                                        ? ` · ${formatShieldDuration((lm.shieldUntil || 0) - now)}`
                                        : ''}{' '}
                                      · ({Math.round(lm.x)}, {Math.round(lm.z)})
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      engine.setViewMode('world');
                                      engine.focusWorldLandmark(lm.id);
                                      onClose();
                                    }}
                                    className="px-2 py-1 rounded bg-[#283956] border border-slate-500/60 text-[10px] font-bold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                                  >
                                    <MapPin className="w-3 h-3 text-[#facc15]" /> Go
                                  </button>
                                </div>
                                {lm.owner === 'player' && (
                                  confirmReleaseId === lm.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] text-rose-200 flex-1">Release to Neutral?</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          engine.releaseLandmark(lm.id);
                                          setConfirmReleaseId(null);
                                        }}
                                        className="px-2 py-0.5 rounded bg-rose-600 text-[10px] font-bold text-white cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmReleaseId(null)}
                                        className="px-2 py-0.5 rounded bg-slate-700 text-[10px] text-slate-100 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmReleaseId(lm.id)}
                                      className="self-start px-2 py-0.5 rounded bg-[#2a171c] hover:bg-[#3a1f26] border border-rose-400/40 text-[10px] font-semibold text-rose-200 cursor-pointer"
                                    >
                                      Release Shrine
                                    </button>
                                  )
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* BUILDING */}
                  {menuTab === 'building' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {alliance.structures.map((st) => {
                        const pct = Math.min(100, (st.progress / st.goal) * 100);
                        const maxed = st.level >= st.maxLevel;
                        return (
                          <div key={st.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-[#ffe49c]">
                                  {st.name} <span className="text-amber-200/70">({st.nepali})</span>
                                </div>
                                <div className="text-[10.5px] text-emerald-300">{st.bonusLabel}</div>
                              </div>
                              <span className="font-mono-num text-xs font-bold text-sky-300">Lv.{st.level}/{st.maxLevel}</span>
                            </div>
                            <div className="w-full h-2 rounded bg-[#090d14] overflow-hidden border border-slate-600/50">
                              <div className="h-full bg-[#38bdf8]" style={{ width: `${maxed ? 100 : pct}%` }} />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span className="font-mono-num text-slate-300">{formatCost(st.donateCost)}</span>
                              <button
                                type="button"
                                disabled={maxed}
                                onClick={() => handleDonateStructure(st.id)}
                                className="px-3 py-1 rounded bg-[#d97706] hover:bg-[#b45309] text-[10.5px] font-bold text-white cursor-pointer disabled:opacity-45"
                              >
                                {maxed ? 'MAX' : 'Donate'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* TECHNOLOGY */}
                  {menuTab === 'technology' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {alliance.techs.map((t) => {
                        const pct = Math.min(100, (t.progress / t.goal) * 100);
                        const maxed = t.level >= t.maxLevel;
                        return (
                          <div key={t.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-[#ffe49c]">
                                  {t.name} <span className="text-amber-200/70">({t.nepali})</span>
                                </div>
                                <div className="text-[10.5px] text-sky-300">{t.perkLabel}</div>
                              </div>
                              <span className="font-mono-num text-xs font-bold text-[#4ade80]">Lv.{t.level}/{t.maxLevel}</span>
                            </div>
                            <div className="w-full h-2 rounded bg-[#090d14] overflow-hidden border border-slate-600/50">
                              <div className="h-full bg-gradient-to-r from-[#a855f7] to-[#38bdf8]" style={{ width: `${maxed ? 100 : pct}%` }} />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span className="font-mono-num text-slate-300">{formatCost(t.donateCost)}</span>
                              <button
                                type="button"
                                disabled={maxed}
                                onClick={() => handleDonateTech(t.id)}
                                className="px-3 py-1 rounded bg-[#d97706] hover:bg-[#b45309] text-[10.5px] font-bold text-white cursor-pointer disabled:opacity-45"
                              >
                                {maxed ? 'MAX' : 'Donate'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* GIFT */}
                  {menuTab === 'gift' && (
                    <div className="flex flex-col gap-2.5">
                      {alliance.gifts.map((g) => (
                        <div key={g.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#ffe49c] flex items-center gap-1.5">
                              <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="truncate">{g.title}</span>
                            </div>
                            <div className="text-[10.5px] text-slate-300 mt-0.5">
                              From {g.from} · +{g.expGain} Alliance EXP · {formatCost(g.rewardRes)}
                            </div>
                          </div>
                          {g.claimed ? (
                            <span className="text-xs font-bold text-[#4ade80] inline-flex items-center gap-1 shrink-0">
                              <Check className="w-3.5 h-3.5" /> Claimed
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleClaimGift(g.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#b45309] text-xs font-bold text-white cursor-pointer shrink-0"
                            >
                              Claim
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* HELP */}
                  {menuTab === 'help' && (
                    <div className="flex flex-col gap-2.5">
                      {alliance.helpQueue.map((h) => {
                        const pct = Math.min(100, (h.helped / h.maxHelp) * 100);
                        return (
                          <div key={h.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#ffe49c]">{h.memberName}</span>
                              <span className="font-mono-num text-sky-300">Helps {h.helped}/{h.maxHelp}</span>
                            </div>
                            <div className="text-[11px] text-slate-300">{h.action}</div>
                            <div className="w-full h-2 rounded bg-[#090d14] overflow-hidden">
                              <div className="h-full bg-[#4ade80]" style={{ width: `${pct}%` }} />
                            </div>
                            <div className="text-right">
                              {h.youHelped ? (
                                <span className="text-[10.5px] font-bold text-[#4ade80]">Assisted</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={handleHelpAll}
                                  className="px-2.5 py-1 rounded bg-[#d97706] hover:bg-[#b45309] text-[10.5px] font-bold text-white cursor-pointer"
                                >
                                  Send Help
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* SHOP */}
                  {menuTab === 'shop' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {ALLIANCE_SHOP_CATALOG.map((item) => {
                        const bought = alliance.shopPurchases[item.id] || 0;
                        const left = Math.max(0, item.stock - bought);
                        const canBuy = left > 0 && alliance.points >= item.costPoints;
                        return (
                          <div key={item.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-[#ffe49c]">{item.title}</div>
                              <div className="text-[10.5px] text-slate-300 mt-0.5">{item.desc}</div>
                            </div>
                            <div className="flex items-center justify-between text-[10.5px] font-mono-num">
                              <span className="text-amber-300 font-bold">{item.costPoints} Pts</span>
                              <span className="text-slate-400">Stock {left}/{item.stock}</span>
                            </div>
                            <button
                              type="button"
                              disabled={!canBuy}
                              onClick={() => handleBuyShopItem(item)}
                              className="w-full py-1.5 rounded bg-[#d97706] hover:bg-[#b45309] text-xs font-bold text-white cursor-pointer disabled:opacity-45"
                            >
                              {left <= 0 ? 'Sold Out' : 'Buy'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* GOVERNANCE */}
                  {menuTab === 'governance' && (
                    <div className="flex flex-col gap-3">
                      <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col gap-2">
                        <div className="text-xs font-bold text-[#ffe49c] flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5" /> Open New Sabha Poll
                        </div>
                        <input
                          value={pollQuestion}
                          onChange={(e) => setPollQuestion(e.target.value)}
                          placeholder="Ask the alliance council a question..."
                          className="rounded bg-[#0c121e] border border-slate-500/60 px-2.5 py-1.5 text-xs text-white select-text"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            value={pollOptA}
                            onChange={(e) => setPollOptA(e.target.value)}
                            placeholder="Option A"
                            className="rounded bg-[#0c121e] border border-slate-500/60 px-2.5 py-1.5 text-xs text-white select-text"
                          />
                          <input
                            value={pollOptB}
                            onChange={(e) => setPollOptB(e.target.value)}
                            placeholder="Option B"
                            className="rounded bg-[#0c121e] border border-slate-500/60 px-2.5 py-1.5 text-xs text-white select-text"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleCreatePoll}
                          className="self-start px-3 py-1.5 rounded bg-[#d97706] hover:bg-[#b45309] text-xs font-bold text-white cursor-pointer"
                        >
                          Create Poll
                        </button>
                      </div>
                      {alliance.polls.map((p) => {
                        const totalVotes = Math.max(1, p.options.reduce((s, o) => s + o.votes, 0));
                        return (
                          <div key={p.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col gap-2">
                            <div className="text-xs font-bold text-[#ffe49c]">{p.question}</div>
                            <div className="text-[10px] text-slate-400">Proposed by {p.author}</div>
                            <div className="flex flex-col gap-1.5">
                              {p.options.map((o) => {
                                const pct = Math.round((o.votes / totalVotes) * 100);
                                const chosen = p.votedOptionId === o.id;
                                return (
                                  <button
                                    key={o.id}
                                    type="button"
                                    disabled={!!p.votedOptionId || p.closed}
                                    onClick={() => handleVote(p.id, o.id)}
                                    className={`relative rounded-lg border px-2.5 py-1.5 text-left overflow-hidden cursor-pointer disabled:cursor-default ${
                                      chosen ? 'border-[#4ade80] bg-[#132b1e]' : 'border-slate-600/60 bg-[#0d1522] hover:border-[#facc15]'
                                    }`}
                                  >
                                    <div className="absolute inset-y-0 left-0 bg-sky-500/25 pointer-events-none" style={{ width: `${pct}%` }} />
                                    <div className="relative flex items-center justify-between text-[11px]">
                                      <span className="font-semibold text-white">{o.label}</span>
                                      <span className="font-mono-num text-[#ffe49c]">{o.votes} ({pct}%)</span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* DISTRIBUTION */}
                  {menuTab === 'distribution' && (
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-2.5">
                          <div className="text-[10px] text-amber-200">Victor Medals</div>
                          <div className="font-mono-num text-lg font-black text-[#facc15]">{alliance.medals.victor}</div>
                        </div>
                        <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-2.5">
                          <div className="text-[10px] text-rose-200">Durga Valor</div>
                          <div className="font-mono-num text-lg font-black text-rose-300">{alliance.medals.valor}</div>
                        </div>
                        <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-2.5">
                          <div className="text-[10px] text-sky-200">Shrine Keeper</div>
                          <div className="font-mono-num text-lg font-black text-sky-300">{alliance.medals.shrine}</div>
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-wrap items-end gap-2">
                        <label className="flex flex-col gap-1 text-[10.5px] text-slate-300 flex-1 min-w-[140px]">
                          Recipient Member
                          <select
                            value={distMemberId}
                            onChange={(e) => setDistMemberId(e.target.value)}
                            className="rounded bg-[#0c121e] border border-slate-500/60 px-2 py-1.5 text-xs text-white"
                          >
                            {alliance.members.map((m) => (
                              <option key={m.id} value={m.id}>
                                [{m.rank}] {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1 text-[10.5px] text-slate-300 flex-1 min-w-[140px]">
                          Event Medal
                          <select
                            value={distMedalType}
                            onChange={(e) => setDistMedalType(e.target.value as 'victor' | 'valor' | 'shrine')}
                            className="rounded bg-[#0c121e] border border-slate-500/60 px-2 py-1.5 text-xs text-white"
                          >
                            <option value="victor">Victor Medal ({alliance.medals.victor})</option>
                            <option value="valor">Durga Valor Medal ({alliance.medals.valor})</option>
                            <option value="shrine">Shrine Keeper Medal ({alliance.medals.shrine})</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={handleDistributeMedal}
                          className="px-4 py-1.5 rounded bg-[#d97706] hover:bg-[#b45309] text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1"
                        >
                          <Scale className="w-3.5 h-3.5" /> Allocate Medal
                        </button>
                      </div>
                      <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-col gap-1.5">
                        <div className="text-xs font-bold text-[#ffe49c] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> Medal Distribution Log
                        </div>
                        {alliance.distributionLog.map((d) => (
                          <div key={d.id} className="flex items-center justify-between text-[11px] border-b border-slate-700/40 pb-1 last:border-b-0">
                            <span className="text-white">
                              <strong>{d.memberName}</strong> received {d.count}× {d.medalType}
                            </span>
                            <span className="font-mono-num text-[10px] text-slate-400">
                              {new Date(d.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 2: MEMBERS (Screenshot 2 — Leader Card + Collapsible Rank 4–1 Color Bars) */}
        {section === 'members' && (
          <div className="flex-1 min-h-0 overflow-y-auto ornate-scroll bg-[#29364a] p-4 flex flex-col gap-3">
            {/* Centered LEADER Spotlight */}
            <div className="flex flex-col items-center gap-2 pb-2">
              <div className="font-display text-sm font-black tracking-widest text-[#facc15] uppercase">
                Leader
              </div>
              <div className="w-full max-w-[300px] border-t-2 border-[#f59e0b]/80 -mt-1" />
              {alliance.members
                .filter((m) => m.rank === 'R5')
                .map((leader) => (
                  <div
                    key={leader.id}
                    className="relative w-full max-w-[300px] rounded-lg bg-[#e8ecf2] border border-slate-300 px-3 py-2 flex items-center gap-3 shadow-lg"
                  >
                    <div className="w-12 h-12 rounded-md bg-gradient-to-br from-[#7c2d12] to-[#1e3a8a] border border-amber-400 flex items-center justify-center shrink-0">
                      <Crown className="w-6 h-6 text-[#fde047]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black text-[#0f172a] truncate">{leader.name}</div>
                      <div className="font-mono-num text-xs font-bold text-[#c2410c] inline-flex items-center gap-1 tabular-nums">
                        <Swords className="w-3.5 h-3.5" /> {leader.power.toLocaleString()}
                      </div>
                    </div>
                    <span
                      className={`absolute top-2 right-2 w-2.5 h-2.5 rounded-full ${leader.online ? 'bg-emerald-500' : 'bg-slate-400'}`}
                      title={leader.online ? 'Online' : 'Offline'}
                    />
                  </div>
                ))}
            </div>

            {/* Collapsible RANK 4 -> RANK 1 Bars */}
            {(['R4', 'R3', 'R2', 'R1'] as Array<Exclude<AllianceRank, 'R5'>>).map((rk) => {
              const bar = RANK_BAR_STYLE[rk];
              const group = alliance.members.filter((m) => m.rank === rk);
              const cap = rankCaps[rk];
              const isOpen = openRanks[rk];
              return (
                <div key={rk} className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOpenRanks((prev) => ({ ...prev, [rk]: !prev[rk] }))}
                    className={`w-full rounded-md border bg-gradient-to-r ${bar.bar} px-3.5 py-2 flex items-center justify-between gap-2 shadow cursor-pointer`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded bg-black/25 border border-white/40 flex items-center justify-center font-display text-sm font-black text-white">
                        {rk.slice(1)}
                      </span>
                      <span className="font-display text-sm font-black tracking-wide text-white drop-shadow">
                        {bar.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded font-mono-num text-xs font-bold inline-flex items-center gap-1.5 tabular-nums ${bar.countBg}`}>
                        <Users className="w-3.5 h-3.5" />
                        {rk === 'R4' ? `${group.length}/${cap}` : `${group.length}/${cap}`}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-5 h-5 text-white" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-white" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="bg-[#1b2434]/90 rounded-md border border-slate-600/50 p-2.5">
                      {group.length === 0 ? (
                        <div className="text-xs text-slate-300 italic text-center py-2">
                          No {rk} members assigned ({cap} open slot{cap === 1 ? '' : 's'}).
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {group.map((m) => {
                            const canRemove = canActorRemoveMember(alliance.playerRank, m.rank);
                            const canRank = isR5 && m.rank !== 'R5';
                            return (
                              <div
                                key={m.id}
                                className="rounded-lg bg-[#e8ecf2] px-2.5 py-2 flex items-center justify-between gap-2 shadow"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-black text-[#0f172a] flex items-center gap-1.5 truncate">
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${m.online ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                    <span className="truncate">{m.name}</span>
                                  </div>
                                  <div className="text-[10.5px] font-mono-num text-[#c2410c] font-bold tabular-nums">
                                    {m.power.toLocaleString()} · {m.medals} medals
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {canRank && (
                                    <select
                                      value={m.rank}
                                      onChange={(e) => handleChangeRank(m.id, e.target.value as AllianceRank)}
                                      aria-label={`Change rank for ${m.name}`}
                                      className="rounded bg-[#1e293b] text-[10px] font-bold text-[#fde047] px-1 py-0.5"
                                    >
                                      {(['R4', 'R3', 'R2', 'R1'] as AllianceRank[]).map((optRk) => (
                                        <option key={optRk} value={optRk}>{optRk}</option>
                                      ))}
                                    </select>
                                  )}
                                  {canRemove && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMember(m.id)}
                                      aria-label={`Remove ${m.name}`}
                                      className="p-1 rounded hover:bg-rose-200 text-rose-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* SECTION 3: MANAGE (Screenshot 3 — Left Rail w/ LEAVE + Alliance List Table & Right Preview Card) */}
        {section === 'manage' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[192px_1fr]">
            {/* Manage Left Rail */}
            <nav
              aria-label="Alliance Manage Tabs"
              className="bg-[#e5e9f0] border-b md:border-b-0 md:border-r-2 border-[#94a3b8] p-1.5 flex md:flex-col justify-between gap-2 overflow-x-auto md:overflow-y-auto shrink-0"
            >
              <div className="flex md:flex-col gap-1">
                {manageItems.map((item) => {
                  const Icon = item.icon;
                  const active = manageTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setManageTab(item.id)}
                      className={`px-2.5 py-2 rounded-md flex items-center gap-2 text-left cursor-pointer shrink-0 transition-colors ${
                        active
                          ? 'bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] text-[#111827] shadow-md'
                          : 'bg-[#d5dbe6] hover:bg-[#c5cede] text-[#475569]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#1e3a8a]' : 'text-[#475569]'}`} />
                      <span className="text-[11px] font-black uppercase tracking-wide whitespace-nowrap flex-1">
                        {item.label}
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-600 font-mono-num text-[9px] font-bold text-white flex items-center justify-center">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {/* LEAVE pinned at bottom of left rail matching Screenshot 3 */}
              <div className="md:pt-2 md:border-t border-slate-300 shrink-0">
                {confirmLeave ? (
                  <div className="flex flex-col gap-1 p-1.5 rounded bg-rose-50 border border-rose-300">
                    <span className="text-[10px] font-bold text-rose-800 text-center">Leave alliance?</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={handleLeaveAlliance}
                        className="flex-1 py-1 rounded bg-rose-600 text-[10px] font-bold text-white cursor-pointer"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(false)}
                        className="flex-1 py-1 rounded bg-slate-300 text-[10px] font-bold text-slate-800 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="w-full py-2 px-3 rounded-md text-xs font-black uppercase tracking-wide text-[#1e293b] hover:bg-rose-100 hover:text-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    LEAVE
                  </button>
                )}
              </div>
            </nav>

            {/* Manage Right Content */}
            <div className="flex-1 min-h-0 flex flex-col bg-[#1e293b] overflow-hidden">
              {manageTab === 'list' && renderAllianceDirectoryView('joined')}

              {manageTab === 'ranking' && (
                <div className="flex-1 overflow-y-auto ornate-scroll p-4 flex flex-col gap-2">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#ffe49c] pb-1">
                    Alliance Power Ranking
                  </div>
                  {rankedAlliances.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className={`rounded-lg px-3 py-2.5 flex items-center justify-between gap-3 border ${
                        entry.id === 'current_alliance'
                          ? 'bg-[#3b529c] border-[#facc15]/80 text-white'
                          : 'bg-[#131c2b] border-slate-600/50 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-center font-mono-num text-sm font-black text-[#fde047]">
                          #{idx + 1}
                        </span>
                        <EmblemShield tag={entry.tag} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">[{entry.tag}]{entry.name}</div>
                          <div className="text-[10.5px] text-slate-300 truncate">
                            Leader: {entry.leaderName} · Lv.{entry.level} · {entry.language}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-xs font-bold text-[#fde047] tabular-nums">
                          {entry.power.toLocaleString()}
                        </div>
                        <div className="font-mono-num text-[10px] text-slate-300 tabular-nums">
                          {entry.memberCount}/{entry.memberCap}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {manageTab === 'applications' && (
                <div className="flex-1 overflow-y-auto ornate-scroll p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#ffe49c]">
                      Pending Join Applications ({alliance.applications.length})
                    </div>
                    {!canManageMembers && (
                      <span className="text-[11px] text-slate-300">R5 / R4 review required</span>
                    )}
                  </div>
                  {alliance.applications.length === 0 ? (
                    <div className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-6 text-center text-xs text-slate-300">
                      No pending alliance applications right now.
                    </div>
                  ) : (
                    alliance.applications.map((app) => (
                      <div key={app.id} className="rounded-xl bg-[#131c2b] border border-slate-600/50 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white">
                            {app.name}{' '}
                            <span className="font-mono-num text-[#fde047] ml-1 tabular-nums">
                              {app.power.toLocaleString()} PWR
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 italic mt-0.5">“{app.message}”</div>
                        </div>
                        {canManageMembers && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApproveApplication(app.id)}
                              className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeclineApplication(app.id)}
                              className="px-3 py-1.5 rounded bg-slate-700 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {manageTab === 'invite' && (
                <div className="flex-1 overflow-y-auto ornate-scroll p-4">
                  <div className="max-w-[540px] rounded-xl bg-[#131c2b] border border-slate-600/60 p-4 flex flex-col gap-3">
                    <div className="text-sm font-bold text-[#ffe49c] flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4" /> Invite / Add Member ({alliance.members.length}/{memberCap})
                    </div>
                    {canManageMembers ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex flex-col gap-1 text-xs text-slate-200 font-semibold">
                            Player Name
                            <input
                              value={newMemberName}
                              onChange={(e) => setNewMemberName(e.target.value)}
                              maxLength={24}
                              placeholder="Enter ruler name"
                              className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs text-white select-text"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-xs text-slate-200 font-semibold">
                            Starting Rank
                            <select
                              value={newMemberRank}
                              onChange={(e) => setNewMemberRank(e.target.value as AllianceRank)}
                              className="rounded bg-[#0c121e] border border-slate-500/70 px-2.5 py-2 text-xs text-white"
                            >
                              {(['R4', 'R3', 'R2', 'R1'] as AllianceRank[])
                                .filter((rk) => canActorAddRank(alliance.playerRank, rk))
                                .map((rk) => (
                                  <option key={rk} value={rk}>
                                    {rk} — {ALLIANCE_RANK_META[rk].title} ({alliance.members.filter((m) => m.rank === rk).length}/{rankCaps[rk]})
                                  </option>
                                ))}
                            </select>
                          </label>
                        </div>
                        <label className="flex flex-col gap-1 text-xs text-slate-200 font-semibold max-w-[200px]">
                          Estimated Power
                          <input
                            type="number"
                            min={500}
                            step={500}
                            value={newMemberPower}
                            onChange={(e) => setNewMemberPower(e.target.value)}
                            className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs font-mono-num text-white select-text"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleAddMember}
                          className="self-start px-5 py-2 rounded-lg bg-gradient-to-b from-[#84cc16] to-[#4d7c0f] border border-[#d9f99d]/80 text-xs font-black text-white cursor-pointer"
                        >
                          Add Member
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-slate-300">
                        Only R5 Leader and R4 Officers can invite or add members directly.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {manageTab === 'setting' && (
                <div className="flex-1 overflow-y-auto ornate-scroll p-4">
                  <div className="max-w-[580px] rounded-xl bg-[#131c2b] border border-slate-600/60 p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-bold text-[#ffe49c]">Alliance Settings</div>
                      <span className="text-[11px] font-bold text-sky-300">
                        {renameCost === 0 ? 'First rename FREE' : `Rename/Tag: ${renameCost} Crystals`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2.5">
                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                        Alliance Name
                        <input
                          value={nameDraft}
                          disabled={!isR5}
                          onChange={(e) => setNameDraft(e.target.value)}
                          maxLength={32}
                          className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs text-white disabled:opacity-55 select-text"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                        Tag (2–4)
                        <input
                          value={tagDraft}
                          disabled={!isR5}
                          onChange={(e) => setTagDraft(e.target.value.toUpperCase())}
                          maxLength={4}
                          className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs uppercase text-white disabled:opacity-55 select-text"
                        />
                      </label>
                    </div>
                    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                      Alliance Slogan (Free to edit)
                      <textarea
                        value={mottoDraft}
                        disabled={!isR5}
                        onChange={(e) => setMottoDraft(e.target.value)}
                        rows={3}
                        maxLength={180}
                        className="rounded bg-[#0c121e] border border-slate-500/70 px-3 py-2 text-xs text-white disabled:opacity-55 select-text resize-none"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                        Join Policy
                        <select
                          value={joinModeDraft}
                          disabled={!isR5}
                          onChange={(e) => setJoinModeDraft(e.target.value as AllianceJoinMode)}
                          className="rounded bg-[#0c121e] border border-slate-500/70 px-2.5 py-2 text-xs text-white disabled:opacity-55"
                        >
                          <option value="free">Free</option>
                          <option value="confirm">Confirmation needed</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-200">
                        Language
                        <select
                          value={languageDraft}
                          disabled={!isR5}
                          onChange={(e) => setLanguageDraft(e.target.value)}
                          className="rounded bg-[#0c121e] border border-slate-500/70 px-2.5 py-2 text-xs text-white disabled:opacity-55"
                        >
                          <option value="all">all</option>
                          <option value="English">English</option>
                          <option value="नेपाली">नेपाली</option>
                        </select>
                      </label>
                    </div>
                    {isR5 ? (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={saveSettings}
                          className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#f59e0b] to-[#b45309] border border-[#fef08a]/75 text-xs font-black text-white cursor-pointer"
                        >
                          {renameCost === 0 ? 'Save Settings (FREE)' : 'Save Settings'}
                        </button>
                        <span className="font-mono-num text-[11px] text-sky-300">
                          Owned Crystals: {Math.floor(snap.res.crystal || 0)}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-300">Only the R5 Leader can modify alliance settings.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Lightweight Mail Composer Overlay */}
        {mailTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setMailTarget(null)}>
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[400px] rounded-xl bg-[#182234] border-2 border-[#60a5fa] p-4 flex flex-col gap-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-white inline-flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-sky-300" /> Mail [{mailTarget.tag}] {mailTarget.name}
                </div>
                <button type="button" onClick={() => setMailTarget(null)} className="text-slate-300 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-[11px] text-slate-300">Recipient: {mailTarget.leader}</div>
              <textarea
                value={mailDraft}
                onChange={(e) => setMailDraft(e.target.value)}
                rows={4}
                placeholder="Write your alliance message..."
                className="rounded bg-[#0c121e] border border-slate-500/70 p-2.5 text-xs text-white select-text resize-none"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setMailTarget(null)} className="px-3 py-1.5 rounded bg-slate-700 text-xs font-bold text-white cursor-pointer">
                  Cancel
                </button>
                <button type="button" onClick={handleSendMail} className="px-4 py-1.5 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-bold text-white cursor-pointer">
                  Send Mail
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
