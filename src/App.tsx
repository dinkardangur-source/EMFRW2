import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Backpack, Bookmark, Download, RotateCw, X } from 'lucide-react';
import { AuthPortal3D } from './components/AuthPortal3D';
import { BookmarksPanel } from './components/BookmarksPanel';
import { BuildDock } from './components/BuildDock';
import { ChatPanel } from './components/ChatPanel';
import { FantasyIcon } from './components/FantasyIcon';
import { FunctionDashboard } from './components/FunctionDashboard';
import { InspectorPanel } from './components/InspectorPanel';
import { TroopPreviewModal } from './components/TroopPreviewModal';
import { MinimapPanel } from './components/MinimapPanel';
import { RankingPanel } from './components/RankingPanel';
import { RewardsPanel } from './components/RewardsPanel';
import { SaveModal } from './components/SaveModal';
import { SearchPanel } from './components/SearchPanel';
import { TopBar } from './components/TopBar';
import { WorldAtlasPanel } from './components/WorldAtlasPanel';
import {
  LuckyWheelModal,
  LuckyWheelState,
  WheelPrize,
  getAvailableSpins,
  readLuckyWheelState,
  writeLuckyWheelState,
} from './components/LuckyWheelModal';
import { BuildingModalId } from './components/KingdomPanel';
import { ResearchLabModal } from './components/dashboards/ResearchLabModal';
import { StorageHouseModal } from './components/dashboards/StorageHouseModal';
import { CarvernShopModal } from './components/dashboards/CarvernShopModal';
import { SummonHouseModal } from './components/dashboards/SummonHouseModal';
import { BarracksModal } from './components/dashboards/BarracksModal';
import { ProfileDashboardModal, ProfileTabId } from './components/dashboards/ProfileDashboardModal';
import { CourtShortcutsModal, CourtShortcutView } from './components/dashboards/CourtShortcutsModal';
import { AllianceModal } from './components/dashboards/AllianceModal';
import { CastleActionRing } from './components/CastleActionRing';
import { CastleUpgradeTimerChip } from './components/CastleUpgradeTimerChip';
import { CastleModalTab, CastleSkinsModal } from './components/dashboards/CastleSkinsModal';
import {
  CastleSkinDef,
  CastleSkinState,
  MAX_CASTLE_ENCHANT_LEVEL,
  getCastleSkinDef,
  getEnchantUpgradeCost,
  readCastleSkinState,
  writeCastleSkinState,
} from './game/castleSkins';
import { AllianceState, readAllianceState, writeAllianceState } from './game/allianceSystems';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { BannedLockScreen } from './components/BannedLockScreen';
import {
  PlayerBanRecord,
  fetchClaimedRewardIds,
  fetchPlayerAdminMail,
  fetchPlayerBan,
  recordRewardClaim,
} from './game/adminService';
import { sfx } from './game/audio';
import {
  ACHIEVEMENT_DEFS,
  DashboardState,
  INVENTORY_CATALOG,
  LIMITED_TIME_OFFER,
  RulerProfile,
  SHOP_REFRESH_COOLDOWN_MS,
  ShopDealDef,
  SummonTierDef,
  TECH_NODES,
  computeEquipmentBonuses,
  computeResearchBonuses,
  createInitialDashboardState,
  getBarracksUpgradeCost,
  getStorageCaps,
  getStorageUpgradeCost,
  getStorageUpgradeDurationSec,
  getTechNodeCost,
  getTechNodeDurationSec,
  getVipInfo,
  isTechUnlocked,
  readDashboardState,
  rollSummonRewards,
  validatePromoCode,
  writeDashboardState,
} from './game/dashboardSystems';
import {
  APP_VERSION,
  ReleaseInfo,
  applyInGameOtaUpdate,
  checkLatestGithubRelease,
  downloadAndInstallApk,
  formatBytesMb,
  getEffectiveAppVersion,
  readUpdateConfig,
  shouldAutoCheck,
  writeUpdateConfig,
} from './game/appUpdates';
import {
  UserBackupRecord,
  consumeGoogleRedirectResult,
  deleteCloudKingdom,
  deriveAllianceStatus,
  ensureUserDocs,
  formatAuthError,
  isNativeAndroidApp,
  loadCloudKingdom,
  loadLatestUserBackup,
  onAuthChange,
  readLocalBackupRecord,
  saveCloudKingdom,
  signInWithGoogle,
  signOutAccount,
  writeLocalBackupRecord,
  writeUserBackup,
} from './game/firebase';
import {
  MailItem,
  REWARD_CHESTS,
  RewardChestDef,
  RewardsState,
  addMailItem,
  canClaimChest,
  claimChestOnce,
  claimDailyTribute,
  claimMailGift,
  deleteMailItem,
  formatBundle,
  getUnreadMailCount,
  markAllMailRead,
  markMailRead,
  readMailState,
  readRewardsState,
  writeMailState,
  writeRewardsState,
} from './game/kingdomSystems';
import {
  BookmarkKind,
  MapBookmark,
  addOrUpdateBookmark,
  createBookmark,
  isLocationBookmarked,
  readBookmarks,
  removeBookmark,
  renameBookmark,
  writeBookmarks,
} from './game/bookmarks';
import { RealmEngine } from './game/engine';
import {
  CASTLE_ROTATION_DEG,
  GameSnapshot,
  HOME_X,
  HOME_Y,
  KINGDOM_PLOT_SLOTS,
  ResourceKey,
  SavePayload,
  STARTER_CASTLE_LEVEL,
  STARTER_GARRISON,
  STARTER_RESOURCES,
  clearSavedGame,
  getSpeedUpCrystalCost,
} from './game/types';
import {
  ChatChannel,
  ChatMessage,
  PLAYER_ALLIANCE_TAG,
  PLAYER_NAME,
  SIMULATED_ALLIANCE_CHATTER,
  SIMULATED_WORLD_CHATTER,
  createSeedChatMessages,
  generateWorldLandmarks,
  readChatMessages,
  sanitizeChatText,
  writeChatMessages,
} from './game/worldSearch';

const INITIAL_SNAP: GameSnapshot = {
  viewMode: 'world',
  kingdom: {
    unlockedPlots: 5,
    builtPlots: 0,
    totalPlots: KINGDOM_PLOT_SLOTS.length,
    plots: KINGDOM_PLOT_SLOTS.map((s) => ({
      slotId: s.slotId,
      buildingType: null,
      level: 0,
      unlockLevel: s.unlockLevel,
      unlocked: s.unlockLevel <= 1,
    })),
    research: { infantry: 0, archer: 0, cavalry: 0, harvest: 0 },
    wounded: { magar: 0, limbu: 0, thakuri: 0 },
    woundedTotal: 0,
    hospitalCap: 40,
    nextFreeSummonAt: 0,
    nextTributeAt: 0,
    vaultBonus: 24,
    bellCooldownUntil: 0,
    bellBuffUntil: 0,
    rallyBuffUntil: 0,
    castleShieldUntil: 0,
    lastSummonText: '',
  },
  res: { ...STARTER_RESOURCES },
  rates: { wood: 0, stone: 0, gold: 0, food: 0, crystal: 0 },
  kills: 0,
  troopCount: STARTER_GARRISON.magar + STARTER_GARRISON.limbu + STARTER_GARRISON.thakuri,
  garrison: { ...STARTER_GARRISON },
  garrisonCapacity: 300,
  citadelLevel: STARTER_CASTLE_LEVEL,
  deployedCount: 0,
  queuedCount: 0,
  availableTroops: { ...STARTER_GARRISON },
  marchLimit: 50,
  activeMarches: 0,
  selectedTroopCount: 0,
  buildingsCount: 0,
  castlesCount: 0,
  roadsCount: 0,
  removedResCount: 0,
  mode: 'select',
  showGrid: true,
  showKingdomLabels: true,
  timeModeIdx: 0,
  weather: 'clear',
  camX: HOME_X,
  camY: HOME_Y,
  camDist: 28,
  hoverX: HOME_X,
  hoverY: HOME_Y,
  biomeName: 'Grassland',
  selected: null,
  selectedArea: null,
  lastSavedAt: null,
  lastSaveBytes: 0,
  dirtySave: false,
  minimapBuildings: [],
  minimapLandmarks: [],
  minimapTroops: [],
  kingdomPower: 0,
  shrineBuffs: {
    capturedC: 0,
    capturedB: 0,
    capturedA: 0,
    holdsCongress: false,
    totalHeld: 0,
    maxAllowed: 5,
    rateBonusPct: 0,
    atkBonusPct: 0,
  },
  trainingQueue: [],
  upgradeJobs: [],
  activeMissions: [],
  castleRotationDeg: CASTLE_ROTATION_DEG,
  quests: [],
  claimableQuestsCount: 0,
  graphicsQuality: 'high',
  audioVolume: 0.75,
  audioMuted: false,
  musicVolume: 0.52,
  musicMuted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RealmEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<'functions' | 'compass' | 'timers' | 'quests'>('functions');
  const [showRanking, setShowRanking] = useState(false);
  const [showRewards, setShowRewards] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showWorldAtlas, setShowWorldAtlas] = useState(false);
  const [showWheel, setShowWheel] = useState(false);
  const [wheelState, setWheelState] = useState<LuckyWheelState>(() => readLuckyWheelState());
  const [previewTroop, setPreviewTroop] = useState<'magar' | 'limbu' | 'thakuri' | null>(null);
  const [activeModal, setActiveModal] = useState<BuildingModalId | null>(null);
  const [castleModalTab, setCastleModalTab] = useState<CastleModalTab | null>(null);
  const [courtShortcut, setCourtShortcut] = useState<CourtShortcutView | null>(null);
  const [profileInitialTab, setProfileInitialTab] = useState<ProfileTabId>('profile');
  const [dash, setDash] = useState<DashboardState>(() => readDashboardState());
  const [alliance, setAlliance] = useState<AllianceState>(() => readAllianceState());
  const [castleSkins, setCastleSkins] = useState<CastleSkinState>(() => readCastleSkinState());
  const [bookmarks, setBookmarks] = useState<MapBookmark[]>(() => readBookmarks());
  const [rewards, setRewards] = useState<RewardsState>(() => readRewardsState());
  const [mail, setMail] = useState<MailItem[]>(() => readMailState());
  const [chatChannel, setChatChannel] = useState<ChatChannel>('world');
  const [unreadChat, setUnreadChat] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readChatMessages(createSeedChatMessages(generateWorldLandmarks())),
  );
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAP);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [localMode, setLocalMode] = useState(false);
  const [engineSessionKey, setEngineSessionKey] = useState(0);
  const [signedOffOnce, setSignedOffOnce] = useState(false);
  const [lastSignedOffName, setLastSignedOffName] = useState<string | null>(null);
  const [backupInfo, setBackupInfo] = useState<UserBackupRecord | null>(() => readLocalBackupRecord());
  const [backupBusy, setBackupBusy] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<ReleaseInfo | null>(null);
  const [currentAppVersion, setCurrentAppVersion] = useState<string>(APP_VERSION);
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(() => readUpdateConfig().dismissedTag || null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [activeBan, setActiveBan] = useState<PlayerBanRecord | null>(null);
  const [showAdminConsole, setShowAdminConsole] = useState(false);
  const autoUpdateStartedTagRef = useRef<string | null>(null);
  const updateInFlightRef = useRef(false);
  const isNativeApk = isNativeAndroidApp();
  const [isPortraitPhone, setIsPortraitPhone] = useState(false);
  const [hideRotateHint, setHideRotateHint] = useState(false);
  const cloudSaveRef = useRef<SavePayload | null>(null);
  const hasSaved = useRef(false);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const latestDashRef = useRef<DashboardState>(dash);
  const latestSnapRef = useRef<GameSnapshot>(snap);
  const userRef = useRef<User | null>(user);
  const showChatRef = useRef(showChat);
  const chatterIdxRef = useRef(0);
  const lastAutoOpenedSelRef = useRef<string>('');

  useEffect(() => {
    latestDashRef.current = dash;
  }, [dash]);

  useEffect(() => {
    latestSnapRef.current = snap;
  }, [snap]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    writeDashboardState(dash);
  }, [dash]);

  useEffect(() => {
    writeBookmarks(bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    writeRewardsState(rewards);
  }, [rewards]);

  useEffect(() => {
    writeMailState(mail);
  }, [mail]);

  useEffect(() => {
    showChatRef.current = showChat;
    if (showChat) setUnreadChat(0);
  }, [showChat]);

  useEffect(() => {
    writeChatMessages(chatMessages);
  }, [chatMessages]);

  const closeAllOverlays = useCallback(() => {
    setShowSearch(false);
    setShowChat(false);
    setShowBookmarks(false);
    setShowWorldAtlas(false);
    setShowDashboard(false);
    setShowRanking(false);
    setShowRewards(false);
    setShowWheel(false);
    setShowSaveModal(false);
    setPreviewTroop(null);
    setActiveModal(null);
    setCastleModalTab(null);
    setCourtShortcut(null);
  }, []);

  const openModal = useCallback((modal: BuildingModalId, tab?: ProfileTabId) => {
    closeAllOverlays();
    if (modal === 'profile' && tab) setProfileInitialTab(tab);
    setActiveModal(modal);
  }, [closeAllOverlays]);

  // Automatically pop open the full ornate modal when clicking a Kingdom building landmark or Barracks plot!
  useEffect(() => {
    const sel = snap.selected;
    if (!sel) {
      lastAutoOpenedSelRef.current = '';
      return;
    }
    if ((sel.kind === 'kingdom_plot' || sel.kind === 'building') && sel.buildingType === 'barracks') {
      const pKey = `plot:barracks:${sel.id}`;
      if (lastAutoOpenedSelRef.current !== pKey) {
        lastAutoOpenedSelRef.current = pKey;
        openModal('barracks');
      }
      return;
    }
    if (sel.kind !== 'kingdom_landmark' || !sel.landmarkId) {
      lastAutoOpenedSelRef.current = '';
      return;
    }
    const key = `lm:${sel.landmarkId}:${sel.id}`;
    if (lastAutoOpenedSelRef.current === key) return;
    lastAutoOpenedSelRef.current = key;

    if (sel.landmarkId === 'research_lab') openModal('research');
    else if (sel.landmarkId === 'storage_house') openModal('storage');
    else if (sel.landmarkId === 'caravan_shop') openModal('shop');
    else if (sel.landmarkId === 'summon_house') openModal('summon');
    else if (sel.landmarkId === 'alliance_hall') openModal('alliance');
  }, [snap.selected, openModal]);

  useEffect(() => {
    writeAllianceState(alliance);
  }, [alliance]);

  useEffect(() => {
    writeCastleSkinState(castleSkins);
    engineRef.current?.applyCastleSkin(
      castleSkins.equippedId,
      castleSkins.enchantLevels[castleSkins.equippedId] || 0,
    );
  }, [castleSkins]);

  const appendChatMessage = useCallback((msg: ChatMessage, countUnread = false) => {
    setChatMessages((prev) => [...prev.slice(-79), msg]);
    if (countUnread && !showChatRef.current) {
      setUnreadChat((n) => n + 1);
    }
  }, []);

  const handleSendChat = useCallback(
    (
      channel: ChatChannel,
      text: string,
      coords?: { x: number; y: number; label?: string },
    ) => {
      const clean = sanitizeChatText(text);
      if (!clean) return;
      appendChatMessage(
        {
          id: `player_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          channel,
          sender: PLAYER_NAME,
          allianceTag: PLAYER_ALLIANCE_TAG,
          text: clean,
          timestamp: Date.now(),
          coords,
          isPlayer: true,
        },
        false,
      );
    },
    [appendChatMessage],
  );

  const handleWorldEvent = useCallback(
    (
      msg: string,
      coords?: { x: number; y: number; label?: string },
      channel: ChatChannel = 'world',
    ) => {
      appendChatMessage(
        {
          id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          channel,
          sender: channel === 'alliance' ? 'Rally Horn' : 'Royal Herald',
          allianceTag: channel === 'alliance' ? PLAYER_ALLIANCE_TAG : 'SYS',
          text: sanitizeChatText(msg),
          timestamp: Date.now(),
          coords,
          isSystem: true,
        },
        true,
      );
      setMail((prev) =>
        addMailItem(prev, {
          category: 'battle',
          title: coords?.label ? `Dispatch — ${coords.label}` : 'Kingdom Report',
          sender: channel === 'alliance' ? 'Rally Horn' : 'Royal Herald',
          body: sanitizeChatText(msg),
          ts: Date.now(),
          read: false,
          coords,
        }),
      );
    },
    [appendChatMessage],
  );

  const handleShareToChat = useCallback(
    (
      msg: string,
      coords: { x: number; y: number; label?: string },
      channel: ChatChannel,
    ) => {
      handleSendChat(channel, msg, coords);
      setChatChannel(channel);
      setShowSearch(false);
      setShowDashboard(false);
      setShowChat(true);
    },
    [handleSendChat],
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2800);
  }, []);

  const handleToggleBookmark = useCallback(
    (kind: BookmarkKind, label: string, tx: number, ty: number, colorHex?: string) => {
      sfx.init();
      setBookmarks((prev) => {
        if (isLocationBookmarked(prev, kind, tx, ty)) {
          const rx = Math.round(tx);
          const ry = Math.round(ty);
          showToast(`Removed bookmark: ${label}`);
          return prev.filter((b) => !(b.kind === kind && b.tx === rx && b.ty === ry));
        }
        showToast(`Bookmarked ${label} (${Math.round(tx)}, ${Math.round(ty)})`);
        return addOrUpdateBookmark(prev, createBookmark({ kind, label, tx, ty, colorHex }));
      });
    },
    [showToast],
  );

  const handleAddCurrentBookmark = useCallback(
    (kind: BookmarkKind, label: string) => {
      const sel = snap.selected;
      const tx = sel && sel.tx !== undefined ? sel.tx : snap.camX;
      const ty = sel && sel.ty !== undefined ? sel.ty : snap.camY;
      setBookmarks((prev) =>
        addOrUpdateBookmark(prev, createBookmark({ kind, label, tx, ty, colorHex: sel?.colorHex })),
      );
      showToast(`Saved bookmark: ${label}`);
    },
    [snap.selected, snap.camX, snap.camY, showToast],
  );

  const handleRenameBookmark = useCallback((id: string, label: string) => {
    setBookmarks((prev) => renameBookmark(prev, id, label));
  }, []);

  const handleRemoveBookmark = useCallback(
    (id: string) => {
      setBookmarks((prev) => removeBookmark(prev, id));
      showToast('Bookmark deleted.');
    },
    [showToast],
  );

  const handleClaimDailyReward = useCallback(() => {
    const res = claimDailyTribute(rewards);
    const granted = res.granted;
    if (!granted) {
      showToast('Royal Tribute chest is still recharging.');
      return;
    }
    setRewards(res.state);
    engineRef.current?.grantRewardBundle(granted, 'Tribute');
    showToast(`Claimed Royal Tribute: ${formatBundle(granted)}`);
    setMail((prev) =>
      addMailItem(prev, {
        category: 'reward',
        title: 'Royal Tribute Claimed',
        sender: 'Imperial Treasury',
        body: `Your recurring tribute chest yielded: ${formatBundle(granted)}.`,
        ts: Date.now(),
        read: true,
      }),
    );
  }, [rewards, showToast]);

  const handleClaimMilestoneChest = useCallback(
    (def: RewardChestDef) => {
      const heldShrines =
        snap.shrineBuffs.capturedC +
        snap.shrineBuffs.capturedB +
        snap.shrineBuffs.capturedA +
        (snap.shrineBuffs.holdsCongress ? 1 : 0);
      const metrics = {
        kills: snap.kills,
        power: snap.kingdomPower,
        shrines: heldShrines,
        castleLevel: snap.citadelLevel,
        troops: snap.troopCount,
        buildings: snap.buildingsCount,
      };
      const res = claimChestOnce(def, metrics, rewards);
      if (!res.granted) return;
      setRewards(res.state);
      engineRef.current?.grantRewardBundle(res.granted, def.title);
      showToast(`${def.title}: ${formatBundle(res.granted)}`);
    },
    [rewards, snap, showToast],
  );

  const handleClaimMailGift = useCallback(
    (id: string) => {
      const res = claimMailGift(mail, id);
      if (!res.granted) return;
      setMail(res.list);
      engineRef.current?.grantRewardBundle(res.granted, 'Mail Gift');
      showToast(`Claimed gift: ${formatBundle(res.granted)}`);
      if (id.startsWith('admin_') && userRef.current?.uid) {
        void recordRewardClaim(userRef.current.uid, id.slice('admin_'.length), 'mail');
      }
    },
    [mail, showToast],
  );

  const heldShrinesTotal =
    snap.shrineBuffs.capturedC +
    snap.shrineBuffs.capturedB +
    snap.shrineBuffs.capturedA +
    (snap.shrineBuffs.holdsCongress ? 1 : 0);
  const rewardMetrics = {
    kills: snap.kills,
    power: snap.kingdomPower,
    shrines: heldShrinesTotal,
    castleLevel: snap.citadelLevel,
    troops: snap.troopCount,
    buildings: snap.buildingsCount,
  };
  const rewardsReadyCount =
    (Date.now() >= rewards.nextDailyTributeAt ? 1 : 0) +
    REWARD_CHESTS.filter((c) => canClaimChest(c, rewardMetrics, rewards)).length;
  const unreadMailCount = getUnreadMailCount(mail);

  // Live 1s timer finalizing queued Research Lab & Building Upgrade jobs + Shop refresh reset
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setDash((prev) => {
        let next = prev;
        if (prev.researchQueue && now >= prev.researchQueue.endsAt) {
          const job = prev.researchQueue;
          const node = TECH_NODES.find((n) => n.id === job.nodeId);
          next = {
            ...next,
            techLevels: { ...next.techLevels, [job.nodeId]: job.toLevel },
            researchQueue: null,
            vipPoints: next.vipPoints + 25,
          };
          if (node) {
            showToast(`Research completed: ${node.name} Lv.${job.toLevel}!`);
            setMail((m) =>
              addMailItem(m, {
                category: 'system',
                title: 'Research Completed',
                sender: 'Royal Observatory',
                body: `${node.name} reached Lv.${job.toLevel} (+${node.perLevelPct}% ${node.effectUnit}).`,
                ts: now,
                read: true,
              }),
            );
            // Sync major combat/economy milestones into engine
            if (node.id === 'mil_khukuri') engineRef.current?.syncResearchLevel('infantry', job.toLevel);
            else if (node.id === 'mil_composite_bow') engineRef.current?.syncResearchLevel('archer', job.toLevel);
            else if (node.id === 'mil_barding') engineRef.current?.syncResearchLevel('cavalry', job.toLevel);
            else if (node.id === 'resource_yield_1' || node.id === 'econ_irrigation') {
              engineRef.current?.syncResearchLevel('harvest', job.toLevel);
            }
          }
        }
        if (prev.buildingTimer && now >= prev.buildingTimer.endsAt) {
          const bt = prev.buildingTimer;
          if (bt.building === 'storage') {
            next = { ...next, storageLevel: bt.toLevel, buildingTimer: null, vipPoints: next.vipPoints + 35 };
            showToast(`Storage House upgraded to Lv.${bt.toLevel}!`);
          } else if (bt.building === 'barracks') {
            next = { ...next, barracksLevel: bt.toLevel, buildingTimer: null, vipPoints: next.vipPoints + 35 };
            showToast(`Barracks upgraded to Lv.${bt.toLevel}! New troop tier unlocked.`);
          } else if (bt.building === 'research_lab') {
            next = { ...next, researchLabLevel: bt.toLevel, buildingTimer: null, vipPoints: next.vipPoints + 35 };
            showToast(`Research Lab upgraded to Lv.${bt.toLevel}!`);
          } else if (bt.building === 'summon_house') {
            next = { ...next, summonHouseLevel: bt.toLevel, buildingTimer: null, vipPoints: next.vipPoints + 35 };
            showToast(`Treasure Summon House upgraded to Lv.${bt.toLevel}!`);
          }
        }
        if (now >= prev.shopRefreshAt) {
          next = { ...next, shopRefreshAt: now + SHOP_REFRESH_COOLDOWN_MS, shopPurchases: {} };
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [showToast]);

  // ── Ornate Dashboard Action Handlers ──
  const handleStartResearch = useCallback((nodeId: string) => {
    const node = TECH_NODES.find((n) => n.id === nodeId);
    if (!node || !engineRef.current) return;
    if (dash.researchQueue) {
      showToast('Research queue is currently busy.');
      return;
    }
    if (!isTechUnlocked(node, dash.techLevels)) {
      showToast('Unlock the prerequisite technology first.');
      return;
    }
    const cur = dash.techLevels[nodeId] || 0;
    if (cur >= node.maxLevel) return;
    const cost = getTechNodeCost(node, cur + 1);
    if (!engineRef.current.spendResources(cost)) {
      showToast(`Need ${cost.gold} Gold & ${cost.crystal} Crystal.`);
      return;
    }
    const speedPct = computeResearchBonuses(dash.techLevels).researchSpeedPct + getVipInfo(dash.vipPoints).current.researchSpeedPct;
    const durationSec = getTechNodeDurationSec(node, cur + 1, speedPct);
    const now = Date.now();
    setDash((prev) => ({
      ...prev,
      researchQueue: { nodeId, toLevel: cur + 1, startedAt: now, endsAt: now + durationSec * 1000, durationSec },
    }));
    sfx.build();
    showToast(`Started ${node.name} Lv.${cur + 1} (${durationSec}s).`);
  }, [dash, showToast]);

  const handleInstantResearch = useCallback(() => {
    if (!dash.researchQueue || !engineRef.current) return;
    const remMs = Math.max(0, dash.researchQueue.endsAt - Date.now());
    const crystalCost = getSpeedUpCrystalCost(remMs);
    if (!engineRef.current.spendResources({ crystal: crystalCost })) {
      showToast(`Need ${crystalCost} Crystal to finish immediately.`);
      return;
    }
    const finished = dash.researchQueue;
    const node = TECH_NODES.find((n) => n.id === finished.nodeId);
    setDash((prev) => ({
      ...prev,
      techLevels: { ...prev.techLevels, [finished.nodeId]: finished.toLevel },
      researchQueue: null,
      vipPoints: prev.vipPoints + 25,
    }));
    sfx.summon();
    showToast(`Finished ${node?.name || 'Technology'} Lv.${finished.toLevel}!`);
  }, [dash.researchQueue, showToast]);

  const handleAccelerateResearch = useCallback(() => {
    if (!dash.researchQueue || (dash.inventory.speedup_5m || 0) < 1) return;
    setDash((prev) => {
      if (!prev.researchQueue) return prev;
      return {
        ...prev,
        inventory: { ...prev.inventory, speedup_5m: Math.max(0, (prev.inventory.speedup_5m || 0) - 1) },
        researchQueue: {
          ...prev.researchQueue,
          startedAt: prev.researchQueue.startedAt - 300_000,
          endsAt: prev.researchQueue.endsAt - 300_000,
        },
      };
    });
    sfx.coin();
    showToast('Applied 5min Speedup to active research!');
  }, [dash.researchQueue, dash.inventory.speedup_5m, showToast]);

  const handleCancelResearch = useCallback(() => {
    if (!dash.researchQueue || !engineRef.current) return;
    const node = TECH_NODES.find((n) => n.id === dash.researchQueue!.nodeId);
    if (node) {
      const refund = getTechNodeCost(node, dash.researchQueue.toLevel);
      engineRef.current.grantRewardBundle(refund, 'Research Refund');
    }
    setDash((prev) => ({ ...prev, researchQueue: null }));
    showToast('Research cancelled (cost refunded).');
  }, [dash.researchQueue, showToast]);

  const handleUpgradeStorage = useCallback(() => {
    if (!engineRef.current || dash.buildingTimer) return;
    const cost = getStorageUpgradeCost(dash.storageLevel);
    if (!engineRef.current.spendResources(cost)) {
      showToast('Not enough resources to upgrade Storage House.');
      return;
    }
    const sec = getStorageUpgradeDurationSec(dash.storageLevel, computeResearchBonuses(dash.techLevels).buildingSpeedPct);
    const now = Date.now();
    setDash((prev) => ({
      ...prev,
      buildingTimer: { building: 'storage', toLevel: prev.storageLevel + 1, startedAt: now, endsAt: now + sec * 1000, durationSec: sec },
    }));
    sfx.build();
    showToast(`Storage House upgrading to Lv.${dash.storageLevel + 1} (${sec}s).`);
  }, [dash, showToast]);

  const handleExpandStorageInstant = useCallback(() => {
    if (!engineRef.current?.spendResources({ crystal: 15 })) {
      showToast('Need 15 Crystal to expand Storage House immediately.');
      return;
    }
    setDash((prev) => ({ ...prev, storageLevel: prev.storageLevel + 1, vipPoints: prev.vipPoints + 30 }));
    sfx.summon();
    showToast(`Storage House expanded to Lv.${dash.storageLevel + 1}!`);
  }, [dash.storageLevel, showToast]);

  const handleQuickDeposit = useCallback(() => {
    if (!engineRef.current) return;
    const caps = getStorageCaps(dash.storageLevel, computeResearchBonuses(dash.techLevels).storageCapPct + getVipInfo(dash.vipPoints).current.storageCapPct);
    const packs: Array<[string, ResourceKey, number]> = [
      ['chest_food_500', 'food', 500],
      ['chest_wood_500', 'wood', 500],
      ['chest_stone_500', 'stone', 500],
      ['chest_gold_500', 'gold', 500],
      ['chest_crystal_100', 'crystal', 100],
    ];
    const nextInv = { ...dash.inventory };
    const bundle: Partial<Record<ResourceKey, number>> = {};
    let used = 0;
    for (const [id, rk, amt] of packs) {
      while ((nextInv[id] || 0) > 0 && (snap.res[rk] || 0) + (bundle[rk] || 0) < caps[rk]) {
        nextInv[id]--;
        bundle[rk] = (bundle[rk] || 0) + amt;
        used++;
      }
    }
    if (used === 0) {
      showToast('No banked packs available or storage is already full.');
      return;
    }
    setDash((prev) => ({ ...prev, inventory: nextInv }));
    engineRef.current.grantRewardBundle(bundle, 'Quick Deposit');
    showToast(`Deposited ${used} resource pack${used === 1 ? '' : 's'} into storage.`);
  }, [dash, snap.res, showToast]);

  const handleBuyShopDeal = useCallback((deal: ShopDealDef) => {
    if (!engineRef.current) return;
    const savings = Math.min(35, computeResearchBonuses(dash.techLevels).shopSavingsPct);
    const cost = Math.max(1, Math.round(deal.costCrystal * (1 - savings / 100)));
    if ((dash.shopPurchases[deal.id] || 0) >= deal.stockLimit) {
      showToast('This deal is sold out until the next refresh.');
      return;
    }
    if (!engineRef.current.spendResources({ crystal: cost })) {
      showToast(`Need ${cost} Crystal for ${deal.title}.`);
      return;
    }
    setDash((prev) => ({
      ...prev,
      shopPurchases: { ...prev.shopPurchases, [deal.id]: (prev.shopPurchases[deal.id] || 0) + 1 },
      inventory: deal.itemId
        ? { ...prev.inventory, [deal.itemId]: (prev.inventory[deal.itemId] || 0) + deal.qty }
        : prev.inventory,
      vipPoints: prev.vipPoints + 15,
    }));
    if (deal.directRes) engineRef.current.grantRewardBundle(deal.directRes, 'Carvern Shop');
    engineRef.current.recordTradeDone();
    sfx.coin();
    showToast(`Purchased ${deal.title}!`);
    setMail((m) =>
      addMailItem(m, {
        category: 'reward',
        title: 'Carvern Shop Receipt',
        sender: 'Carvern Merchant',
        body: `Bought ${deal.title} (×${deal.qty}) for ${cost} Crystal.`,
        ts: Date.now(),
        read: true,
      }),
    );
  }, [dash.techLevels, dash.shopPurchases, showToast]);

  const handleBuyLimitedOffer = useCallback(() => {
    if (dash.ltoPurchased || !engineRef.current) return;
    if (!engineRef.current.spendResources({ crystal: LIMITED_TIME_OFFER.saleCrystal })) {
      showToast(`Need ${LIMITED_TIME_OFFER.saleCrystal} Crystal for Limited Offer.`);
      return;
    }
    setDash((prev) => {
      const inv = { ...prev.inventory };
      for (const [id, qty] of Object.entries(LIMITED_TIME_OFFER.rewardItems)) {
        inv[id] = (inv[id] || 0) + qty;
      }
      return { ...prev, ltoPurchased: true, inventory: inv, vipPoints: prev.vipPoints + 100 };
    });
    engineRef.current.grantRewardBundle(LIMITED_TIME_OFFER.rewardRes, 'Crystal Chest (L)');
    engineRef.current.recordTradeDone();
    sfx.summon();
    showToast('Claimed Limited Time Offer: Crystal Chest (L)!');
  }, [dash.ltoPurchased, showToast]);

  const handleRefreshShop = useCallback((instant: boolean) => {
    if (instant && !engineRef.current?.spendResources({ crystal: 5 })) {
      showToast('Need 5 Crystal for an instant refresh.');
      return;
    }
    setDash((prev) => ({
      ...prev,
      shopRefreshAt: Date.now() + SHOP_REFRESH_COOLDOWN_MS,
      shopPurchases: {},
    }));
    sfx.coin();
    showToast('Carvern Shop deals refreshed!');
  }, [showToast]);

  const handleRedeemCode = useCallback((raw: string): { ok: boolean; message: string } => {
    const res = validatePromoCode(raw, dash.redeemedCodes);
    if (!res.ok) return { ok: false, message: res.error };
    const { def } = res;
    setDash((prev) => {
      const inv = { ...prev.inventory };
      if (def.items) {
        for (const [id, qty] of Object.entries(def.items)) inv[id] = (inv[id] || 0) + qty;
      }
      return { ...prev, redeemedCodes: [...prev.redeemedCodes, def.code], inventory: inv, vipPoints: prev.vipPoints + 50 };
    });
    if (def.res) engineRef.current?.grantRewardBundle(def.res, def.code);
    sfx.summon();
    showToast(`Redeemed ${def.code}: ${def.label}!`);
    return { ok: true, message: `Claimed ${def.label}! Check your storage & Inventory.` };
  }, [dash.redeemedCodes, showToast]);

  const handleSummon = useCallback((tier: SummonTierDef, times: number, isFree = false) => {
    const scrollCost = isFree ? 0 : tier.scrollCost * times;
    if (!isFree && (dash.inventory.summon_scroll || 0) < scrollCost) {
      showToast(`Need ${scrollCost} Reliquary Scrolls.`);
      return;
    }
    const vipDrop = getVipInfo(dash.vipPoints).current.dropBuffPct;
    const result = rollSummonRewards(tier, isFree ? 1 : times, dash.summonHouseLevel * 5 + vipDrop, dash.summonSeed + Date.now() % 9973);
    setDash((prev) => {
      const inv = { ...prev.inventory };
      if (!isFree) inv.summon_scroll = Math.max(0, (inv.summon_scroll || 0) - scrollCost);
      for (const [id, qty] of Object.entries(result.items)) inv[id] = (inv[id] || 0) + qty;
      return {
        ...prev,
        inventory: inv,
        summonSeed: prev.summonSeed + 7919,
        lastSummonSummary: result.summaryLines,
        lastSummonRarity: result.rarityHit,
        vipPoints: prev.vipPoints + (isFree ? 10 : scrollCost * 5),
      };
    });
    engineRef.current?.recordSummonDone(result.summaryLines.slice(0, 2).join(', '), isFree ? Date.now() + 90_000 : undefined);
    sfx.summon();
    showToast(`Summoned: ${result.summaryLines.slice(0, 3).join(' · ')}`);
    setMail((m) =>
      addMailItem(m, {
        category: 'reward',
        title: `${tier.name} Loot`,
        sender: 'Golden Reliquary',
        body: result.summaryLines.join(', '),
        ts: Date.now(),
        read: true,
      }),
    );
  }, [dash, showToast]);

  const handleUpgradeBarracks = useCallback(() => {
    if (!engineRef.current || dash.buildingTimer) return;
    const cost = getBarracksUpgradeCost(dash.barracksLevel);
    if (!engineRef.current.spendResources(cost)) {
      showToast('Not enough resources to upgrade Barracks.');
      return;
    }
    const sec = 25 + dash.barracksLevel * 20;
    const now = Date.now();
    setDash((prev) => ({
      ...prev,
      buildingTimer: { building: 'barracks', toLevel: prev.barracksLevel + 1, startedAt: now, endsAt: now + sec * 1000, durationSec: sec },
    }));
    sfx.build();
    showToast(`Barracks upgrading to Lv.${dash.barracksLevel + 1} (${sec}s).`);
  }, [dash, showToast]);

  const handleUnlockCastleSkin = useCallback((skin: CastleSkinDef) => {
    if (castleSkins.unlockedIds.includes(skin.id)) return;
    const levelMet = latestSnapRef.current.citadelLevel >= skin.unlockCastleLv;
    if (!levelMet && !engineRef.current?.spendResources(skin.unlockCost)) {
      showToast(`Not enough resources to unlock ${skin.name}.`);
      return;
    }
    sfx.build();
    showToast(`Unlocked & equipped ${skin.name}!`);
    setCastleSkins((prev) =>
      prev.unlockedIds.includes(skin.id)
        ? prev
        : {
            ...prev,
            unlockedIds: [...prev.unlockedIds, skin.id],
            equippedId: skin.id,
          },
    );
  }, [castleSkins.unlockedIds, showToast]);

  const handleEquipCastleSkin = useCallback((skinId: string) => {
    const def = getCastleSkinDef(skinId);
    if (!castleSkins.unlockedIds.includes(def.id) || castleSkins.equippedId === def.id) return;
    sfx.click();
    showToast(`Equipped ${def.name} on your Royal Castle.`);
    setCastleSkins((prev) =>
      !prev.unlockedIds.includes(def.id) || prev.equippedId === def.id
        ? prev
        : { ...prev, equippedId: def.id },
    );
  }, [castleSkins.equippedId, castleSkins.unlockedIds, showToast]);

  const handleEnchantCastleSkin = useCallback((skinId: string) => {
    const def = getCastleSkinDef(skinId);
    if (!castleSkins.unlockedIds.includes(def.id)) return;
    const curLv = castleSkins.enchantLevels[def.id] || 0;
    if (curLv >= MAX_CASTLE_ENCHANT_LEVEL) {
      showToast(`${def.name} is already at max enchant (+${MAX_CASTLE_ENCHANT_LEVEL}).`);
      return;
    }
    const cost = getEnchantUpgradeCost(curLv);
    if (!engineRef.current?.spendResources(cost)) {
      showToast(`Not enough Gold or Crystals to enchant ${def.name}.`);
      return;
    }
    const nextLv = curLv + 1;
    sfx.summon();
    showToast(`Enchanted ${def.name} to +${nextLv}!`);
    setCastleSkins((prev) => ({
      ...prev,
      enchantLevels: { ...prev.enchantLevels, [def.id]: nextLv },
    }));
  }, [castleSkins.enchantLevels, castleSkins.unlockedIds, showToast]);

  const handleClaimVipDaily = useCallback(() => {
    if (Date.now() < dash.nextVipClaimAt) return;
    const vip = getVipInfo(dash.vipPoints).current;
    engineRef.current?.grantRewardBundle(vip.dailyBundle, `VIP ${vip.level} Chest`);
    setDash((prev) => ({
      ...prev,
      nextVipClaimAt: Date.now() + 1000 * 60 * 60 * 12,
      inventory: {
        ...prev.inventory,
        summon_scroll: (prev.inventory.summon_scroll || 0) + vip.dailyScrolls,
      },
    }));
    showToast(`Claimed VIP ${vip.level} Daily Chest (+${vip.dailyScrolls} Scrolls)!`);
  }, [dash, showToast]);

  const handleClaimAchievement = useCallback((achId: string) => {
    const def = ACHIEVEMENT_DEFS.find((a) => a.id === achId);
    if (!def || dash.claimedAchievements.includes(achId)) return;
    engineRef.current?.grantRewardBundle(def.rewardRes, def.title);
    setDash((prev) => ({
      ...prev,
      claimedAchievements: [...prev.claimedAchievements, achId],
      vipPoints: prev.vipPoints + 60,
      inventory: {
        ...prev.inventory,
        summon_scroll: (prev.inventory.summon_scroll || 0) + def.rewardScrolls,
      },
    }));
    sfx.summon();
    showToast(`Achievement Claimed: ${def.title} (+${def.rewardScrolls} Scrolls)!`);
  }, [dash.claimedAchievements, showToast]);

  const handleUseInventoryItem = useCallback((itemId: string) => {
    const def = INVENTORY_CATALOG[itemId];
    if (!def || (dash.inventory[itemId] || 0) < 1) return;
    if (def.equipSlot) {
      setDash((prev) => {
        const cur = prev.equipped[def.equipSlot!];
        const nextEq = { ...prev.equipped };
        if (cur === itemId) delete nextEq[def.equipSlot!];
        else nextEq[def.equipSlot!] = itemId;
        return { ...prev, equipped: nextEq };
      });
      showToast(dash.equipped[def.equipSlot] === itemId ? `Unequipped ${def.name}.` : `Equipped ${def.name}!`);
      return;
    }
    if (def.resBundle) {
      engineRef.current?.grantRewardBundle(def.resBundle, def.name);
      setDash((prev) => ({ ...prev, inventory: { ...prev.inventory, [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1) } }));
      return;
    }
    if (def.speedupMinutes) {
      const ms = def.speedupMinutes * 60_000;
      if (def.speedupTarget === 'research' && dash.researchQueue) {
        setDash((prev) => ({
          ...prev,
          inventory: { ...prev.inventory, [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1) },
          researchQueue: prev.researchQueue ? { ...prev.researchQueue, startedAt: prev.researchQueue.startedAt - ms, endsAt: prev.researchQueue.endsAt - ms } : null,
        }));
        showToast(`Used ${def.name} on active research!`);
      } else if (engineRef.current?.accelerateTrainingQueue(ms)) {
        setDash((prev) => ({ ...prev, inventory: { ...prev.inventory, [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1) } }));
        showToast(`Used ${def.name} on Barracks training!`);
      } else if (dash.researchQueue) {
        setDash((prev) => ({
          ...prev,
          inventory: { ...prev.inventory, [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1) },
          researchQueue: prev.researchQueue ? { ...prev.researchQueue, startedAt: prev.researchQueue.startedAt - ms, endsAt: prev.researchQueue.endsAt - ms } : null,
        }));
        showToast(`Used ${def.name} on active research!`);
      } else {
        showToast('No active Research or Training queue to accelerate.');
      }
      return;
    }
    if (itemId === 'mat_equip_chest') {
      const pool = ['eq_royal_helm', 'eq_surya_armor', 'eq_khukuri_blade', 'eq_lotus_amulet'];
      const pick = pool[Math.floor(Date.now() / 100) % pool.length];
      setDash((prev) => ({
        ...prev,
        inventory: {
          ...prev.inventory,
          mat_equip_chest: Math.max(0, (prev.inventory.mat_equip_chest || 0) - 1),
          [pick]: (prev.inventory[pick] || 0) + 1,
        },
      }));
      sfx.summon();
      showToast(`Opened Equipment Chest: received ${INVENTORY_CATALOG[pick].name}!`);
    }
  }, [dash, showToast]);

  const vipInfo = getVipInfo(dash.vipPoints);
  const eqBonus = computeEquipmentBonuses(dash.equipped);
  const totalPowerWithGear = snap.kingdomPower + eqBonus.power;
  const rulerLevel = Math.max(1, snap.citadelLevel * 4 + Math.floor(Object.values(dash.techLevels).reduce((a, b) => a + b, 0) / 2));
  const achReadyCount = ACHIEVEMENT_DEFS.filter((a) => {
    if (dash.claimedAchievements.includes(a.id)) return false;
    const metricVal =
      a.metric === 'kills' ? snap.kills
        : a.metric === 'researchTotal' ? Object.values(dash.techLevels).reduce((x, y) => x + y, 0)
          : a.metric === 'troops' ? snap.troopCount
            : a.metric === 'buildings' ? snap.buildingsCount
              : totalPowerWithGear;
    return metricVal >= a.target;
  }).length;
  const profileBadgeCount = achReadyCount + snap.claimableQuestsCount + (Date.now() >= dash.nextVipClaimAt ? 1 : 0);

  // Gentle ambient simulated community chatter (League of Kingdoms / Frost Kingdoms feel)
  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => {
      const idx = chatterIdxRef.current++;
      const useAlliance = idx % 2 === 1;
      if (useAlliance) {
        const item = SIMULATED_ALLIANCE_CHATTER[Math.floor(idx / 2) % SIMULATED_ALLIANCE_CHATTER.length];
        if (!item) return;
        appendChatMessage(
          {
            id: `npc_${Date.now()}_${idx}`,
            channel: 'alliance',
            sender: item.sender,
            allianceTag: PLAYER_ALLIANCE_TAG,
            text: item.text,
            timestamp: Date.now(),
          },
          true,
        );
      } else {
        const item = SIMULATED_WORLD_CHATTER[Math.floor(idx / 2) % SIMULATED_WORLD_CHATTER.length];
        if (!item) return;
        appendChatMessage(
          {
            id: `npc_${Date.now()}_${idx}`,
            channel: 'world',
            sender: item.sender,
            allianceTag: item.tag,
            text: item.text,
            timestamp: Date.now(),
          },
          true,
        );
      }
    }, 45_000);
    return () => window.clearInterval(id);
  }, [ready, appendChatMessage]);

  // Keyboard shortcuts: F = Search, C = Chat, B = Bookmarks, M = World Atlas, Esc = Close panels
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA';
      if (e.key === 'Escape') {
        closeAllOverlays();
        return;
      }
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        setShowSearch((prev) => {
          const next = !prev;
          if (next) {
            setShowChat(false);
            setShowBookmarks(false);
            setShowDashboard(false);
            setShowWorldAtlas(false);
          }
          return next;
        });
      } else if (k === 'c') {
        e.preventDefault();
        setShowChat((prev) => {
          const next = !prev;
          if (next) {
            setShowSearch(false);
            setShowBookmarks(false);
            setShowDashboard(false);
            setShowWorldAtlas(false);
          }
          return next;
        });
      } else if (k === 'b') {
        e.preventDefault();
        setShowBookmarks((prev) => {
          const next = !prev;
          if (next) {
            setShowSearch(false);
            setShowChat(false);
            setShowDashboard(false);
            setShowWorldAtlas(false);
          }
          return next;
        });
      } else if (k === 'm') {
        e.preventDefault();
        setShowWorldAtlas((prev) => {
          const next = !prev;
          if (next) {
            setShowSearch(false);
            setShowChat(false);
            setShowBookmarks(false);
            setShowDashboard(false);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeAllOverlays]);

  // Firebase Auth listener & per-account cloud kingdom loader
  useEffect(() => {
    let active = true;
    void consumeGoogleRedirectResult();
    const unsub = onAuthChange(async (nextUser) => {
      if (!active) return;
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      setUser(nextUser);
      setAuthError(null);
      setErrorMsg('');
      if (!nextUser) {
        cloudSaveRef.current = null;
        hasSaved.current = false;
        setCloudLoaded(false);
        setReady(false);
        setAuthReady(true);
        return;
      }
      setLocalMode(false);
      setAuthReady(true);
      setCloudLoaded(false);
      setReady(false);
      try {
        const { save, dashboard } = await loadCloudKingdom(nextUser.uid);
        if (!active) return;
        cloudSaveRef.current = save;
        hasSaved.current = !!save;
        if (dashboard) {
          setDash({
            ...dashboard,
            profile: {
              ...dashboard.profile,
              email: nextUser.email || dashboard.profile.email,
            },
          });
        } else {
          const fresh = createInitialDashboardState();
          setDash({
            ...fresh,
            profile: {
              ...fresh.profile,
              rulerName: nextUser.displayName || fresh.profile.rulerName,
              email: nextUser.email || fresh.profile.email,
            },
          });
        }
        setSnap(INITIAL_SNAP);
        setEngineSessionKey((k) => k + 1);
        void loadLatestUserBackup(nextUser.uid).then((rec) => {
          if (active && rec) setBackupInfo(rec);
        });
        setCloudLoaded(true);
      } catch (err) {
        if (!active) return;
        setAuthError(err instanceof Error ? err.message : 'Failed to load cloud kingdom.');
        cloudSaveRef.current = null;
        setCloudLoaded(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const refreshPlayerBan = useCallback(async (uid?: string | null) => {
    const target = uid ?? userRef.current?.uid;
    if (!target) {
      setActiveBan(null);
      return;
    }
    const ban = await fetchPlayerBan(target);
    setActiveBan(ban);
  }, []);

  // Check active suspension & sync live admin broadcast/gift mail on sign-in
  useEffect(() => {
    if (!user?.uid) {
      setActiveBan(null);
      return;
    }
    let active = true;
    void fetchPlayerBan(user.uid).then((ban) => {
      if (active) setActiveBan(ban);
    });
    void (async () => {
      const [adminMails, claimed] = await Promise.all([
        fetchPlayerAdminMail(user.uid),
        fetchClaimedRewardIds(user.uid),
      ]);
      if (!active || adminMails.length === 0) return;
      for (const am of adminMails) {
        const localId = `admin_${am.id}`;
        const hasAlready = mail.some((m) => m.id === localId);
        if (!hasAlready) {
          const isClaimed = claimed.has(am.id);
          setMail((prev) =>
            prev.some((m) => m.id === localId)
              ? prev
              : [
                  {
                    id: localId,
                    category: 'system',
                    title: am.title,
                    sender: 'Royal Admin',
                    body: am.body,
                    ts: am.createdAtMs || Date.now(),
                    read: false,
                    gift: am.hasRewards ? am.rewards : undefined,
                    giftClaimed: isClaimed,
                  },
                  ...prev,
                ],
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const handleInstallUpdate = useCallback(
    async (release: ReleaseInfo) => {
      if (updateBusy || updateInFlightRef.current) return;
      updateInFlightRef.current = true;
      try {
        // Layer 1: True in-game OTA update (EMFRW2-web.zip) — zero APK reinstall, zero package conflict!
        if (isNativeApk && release.webBundleUrl) {
          setUpdateBusy(true);
          setUpdateProgress(0);
          const ota = await applyInGameOtaUpdate(
            release.webBundleUrl,
            release.version,
            (pct) => setUpdateProgress(pct >= 0 ? pct : null),
          );
          if (ota.mode === 'ota_applied') {
            showToast(`Updated inside game to ${release.tagName}! Reloading...`);
            window.setTimeout(() => window.location.reload(), 1100);
            return;
          }
          if (ota.mode === 'failed' && !release.apkUrl) {
            autoUpdateStartedTagRef.current = null;
            showToast(`In-game update failed: ${ota.error || 'Please retry.'}`);
            return;
          }
        }

        // Layer 2: Fallback to signed APK download/installer for older pre-OTA APKs or web downloads.
        if (!release.apkUrl) return;
        if (release.isDebugApk) {
          showToast('Old debug APK detected — uninstall old EMFRW2 once, then install the signed Release APK from GitHub.');
          return;
        }
        setUpdateBusy(true);
        setUpdateProgress(isNativeApk ? 0 : null);
        const outcome = await downloadAndInstallApk(
          release.apkUrl,
          'EMFRW2-release.apk',
          (pct) => setUpdateProgress(pct >= 0 ? pct : null),
        );
        if (outcome.mode === 'needs_permission') {
          autoUpdateStartedTagRef.current = null;
          showToast('Enable "Allow from this source" once — return to EMFRW2 and the update will download automatically.');
        } else if (outcome.mode === 'native_started') {
          showToast('Update verified & ready! Tap Install to upgrade without losing data.');
        } else if (outcome.error) {
          autoUpdateStartedTagRef.current = null;
          showToast(`Update download failed: ${outcome.error}`);
        } else {
          showToast('Downloading latest signed EMFRW2 release APK...');
        }
      } finally {
        updateInFlightRef.current = false;
        setUpdateBusy(false);
        setUpdateProgress(null);
      }
    },
    [isNativeApk, showToast, updateBusy],
  );

  // Permanent GitHub Release auto-update checker (bound to dinkardangur-source/EMFRW2)
  useEffect(() => {
    let active = true;
    const runCheck = async (force = false) => {
      const cfg = readUpdateConfig();
      if (!cfg.autoCheck) return;
      if (!force && !shouldAutoCheck(cfg)) return;
      const effectiveVer = await getEffectiveAppVersion(APP_VERSION);
      if (active) setCurrentAppVersion(effectiveVer);
      const res = await checkLatestGithubRelease(cfg.repo, effectiveVer);
      writeUpdateConfig({ ...cfg, lastCheckedAt: Date.now() });
      if (active && res.ok) {
        setAvailableUpdate(res.release);
      }
    };
    void runCheck(true);
    const onVis = () => {
      if (document.visibilityState === 'visible') void runCheck(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // On native Android APKs, automatically download & apply newer updates inside the game.
  useEffect(() => {
    if (!isNativeApk || !availableUpdate?.isNewer) return;
    if (!availableUpdate.webBundleUrl && (!availableUpdate.apkUrl || availableUpdate.isDebugApk)) return;
    const maybeStart = () => {
      if (autoUpdateStartedTagRef.current === availableUpdate.tagName) return;
      autoUpdateStartedTagRef.current = availableUpdate.tagName;
      void handleInstallUpdate(availableUpdate);
    };
    maybeStart();
    const onVisible = () => {
      if (document.visibilityState === 'visible') maybeStart();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [availableUpdate, handleInstallUpdate, isNativeApk]);

  const scheduleCloudSave = useCallback((payload: SavePayload) => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    if (cloudSaveTimerRef.current !== null) window.clearTimeout(cloudSaveTimerRef.current);
    cloudSaveTimerRef.current = window.setTimeout(() => {
      cloudSaveTimerRef.current = null;
      const curUser = userRef.current;
      if (!curUser) return;
      const curDash = latestDashRef.current;
      const curSnap = latestSnapRef.current;
      const cLevel = Math.max(1, curSnap.citadelLevel || 1);
      const rLevel = Math.max(1, cLevel * 4 + Math.floor(Object.values(curDash.techLevels).reduce((a, b) => a + b, 0) / 2));
      const pwr = curSnap.kingdomPower + computeEquipmentBonuses(curDash.equipped).power;
      void saveCloudKingdom(curUser.uid, payload, curDash, cLevel).catch(() => { /* logged in handleFirestoreError */ });
      void ensureUserDocs(curUser, {
        rulerLevel: rLevel,
        castleLevel: cLevel,
        totalPower: pwr,
        allianceName: curDash.profile.allianceName,
        kingdomName: curDash.profile.kingdomName,
        accountState: 'active',
      }).catch(() => { /* logged in handleFirestoreError */ });
      void writeUserBackup(curUser, {
        displayName: curDash.profile.rulerName || curUser.displayName || 'Himalayan Ruler',
        accountState: 'active',
        allianceName: curDash.profile.allianceName,
        kingdomName: curDash.profile.kingdomName,
        castleLevel: cLevel,
        rulerLevel: rLevel,
        totalPower: pwr,
        kills: curSnap.kills || 0,
        res: payload.res,
        garrison: payload.garrison || curSnap.garrison,
        troopTotal:
          curSnap.troopCount +
          (curSnap.garrison.magar || 0) +
          (curSnap.garrison.limbu || 0) +
          (curSnap.garrison.thakuri || 0),
        reason: 'auto_sync',
      })
        .then((rec) => setBackupInfo(rec))
        .catch(() => { /* logged in handleFirestoreError */ });
    }, 2500);
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setSignedOffOnce(false);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handlePlayOffline = useCallback(() => {
    setAuthError(null);
    setErrorMsg('');
    setSignedOffOnce(false);
    cloudSaveRef.current = null;
    hasSaved.current = false;
    setDash(readDashboardState());
    setSnap(INITIAL_SNAP);
    setReady(false);
    setEngineSessionKey((k) => k + 1);
    setLocalMode(true);
    showToast('Playing in Device Mode — progress saves automatically on this phone.');
  }, [showToast]);

  const handleSignOff = useCallback(async () => {
    const activeUser = userRef.current;
    const displayName = activeUser?.displayName || latestDashRef.current.profile.rulerName;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    closeAllOverlays();
    if (activeUser && engineRef.current) {
      try {
        const payload = engineRef.current.serializeSave();
        const curDash = latestDashRef.current;
        const curSnap = latestSnapRef.current;
        const cLevel = Math.max(1, curSnap.citadelLevel || 1);
        const rLevel = Math.max(1, cLevel * 4 + Math.floor(Object.values(curDash.techLevels).reduce((a, b) => a + b, 0) / 2));
        const pwr = curSnap.kingdomPower + computeEquipmentBonuses(curDash.equipped).power;
        await saveCloudKingdom(activeUser.uid, payload, curDash, cLevel);
        await ensureUserDocs(activeUser, {
          rulerLevel: rLevel,
          castleLevel: cLevel,
          totalPower: pwr,
          allianceName: curDash.profile.allianceName,
          kingdomName: curDash.profile.kingdomName,
          accountState: 'signed_off',
        });
        const rec = await writeUserBackup(activeUser, {
          displayName: curDash.profile.rulerName || activeUser.displayName || 'Himalayan Ruler',
          accountState: 'signed_off',
          allianceName: curDash.profile.allianceName,
          kingdomName: curDash.profile.kingdomName,
          castleLevel: cLevel,
          rulerLevel: rLevel,
          totalPower: pwr,
          kills: curSnap.kills || 0,
          res: payload.res,
          garrison: payload.garrison || curSnap.garrison,
          troopTotal:
            curSnap.troopCount +
            (curSnap.garrison.magar || 0) +
            (curSnap.garrison.limbu || 0) +
            (curSnap.garrison.thakuri || 0),
          reason: 'sign_off',
        });
        setBackupInfo(rec);
      } catch {
        // Proceed with sign out even if offline
      }
    } else if (localMode && engineRef.current) {
      engineRef.current.saveGameNow(false);
      const curDash = latestDashRef.current;
      const curSnap = latestSnapRef.current;
      const al = deriveAllianceStatus(curDash.profile.allianceName);
      const rec: UserBackupRecord = {
        uid: 'local-device',
        backupId: 'latest',
        displayName: curDash.profile.rulerName,
        accountState: 'signed_off',
        allianceJoined: al.allianceJoined,
        allianceName: al.allianceName,
        allianceTag: al.allianceTag,
        kingdomName: curDash.profile.kingdomName,
        castleLevel: Math.max(1, curSnap.citadelLevel || 1),
        rulerLevel: Math.max(1, (curSnap.citadelLevel || 1) * 4),
        totalPower: curSnap.kingdomPower + computeEquipmentBonuses(curDash.equipped).power,
        kills: curSnap.kills || 0,
        troopTotal: curSnap.troopCount + curSnap.garrison.magar + curSnap.garrison.limbu + curSnap.garrison.thakuri,
        res: { ...curSnap.res },
        garrison: { ...curSnap.garrison },
        appVersion: APP_VERSION,
        reason: 'sign_off',
        updatedAtMs: Date.now(),
      };
      writeLocalBackupRecord(rec);
      setBackupInfo(rec);
    }
    engineRef.current?.dispose();
    engineRef.current = null;
    setReady(false);
    setCloudLoaded(false);
    setLocalMode(false);
    setLastSignedOffName(displayName);
    setSignedOffOnce(true);
    if (activeUser) {
      try {
        await signOutAccount();
      } catch {
        setUser(null);
      }
    }
  }, [closeAllOverlays, localMode]);

  const handleBackupNow = useCallback(async () => {
    setBackupBusy(true);
    try {
      const activeUser = userRef.current;
      const curDash = latestDashRef.current;
      const curSnap = latestSnapRef.current;
      const cLevel = Math.max(1, curSnap.citadelLevel || 1);
      const rLevel = Math.max(1, cLevel * 4 + Math.floor(Object.values(curDash.techLevels).reduce((a, b) => a + b, 0) / 2));
      const pwr = curSnap.kingdomPower + computeEquipmentBonuses(curDash.equipped).power;
      const troopTotal =
        curSnap.troopCount +
        (curSnap.garrison.magar || 0) +
        (curSnap.garrison.limbu || 0) +
        (curSnap.garrison.thakuri || 0);
      if (activeUser && engineRef.current) {
        const payload = engineRef.current.serializeSave();
        await saveCloudKingdom(activeUser.uid, payload, curDash, cLevel);
        const rec = await writeUserBackup(activeUser, {
          displayName: curDash.profile.rulerName || activeUser.displayName || 'Himalayan Ruler',
          accountState: 'active',
          allianceName: curDash.profile.allianceName,
          kingdomName: curDash.profile.kingdomName,
          castleLevel: cLevel,
          rulerLevel: rLevel,
          totalPower: pwr,
          kills: curSnap.kills || 0,
          res: payload.res,
          garrison: payload.garrison || curSnap.garrison,
          troopTotal,
          reason: 'manual_backup',
        });
        setBackupInfo(rec);
        showToast('Permanent cloud backup saved (UID, resources, state & alliance status).');
      } else {
        engineRef.current?.saveGameNow(false);
        const al = deriveAllianceStatus(curDash.profile.allianceName);
        const rec: UserBackupRecord = {
          uid: 'local-device',
          backupId: 'latest',
          displayName: curDash.profile.rulerName,
          accountState: 'active',
          allianceJoined: al.allianceJoined,
          allianceName: al.allianceName,
          allianceTag: al.allianceTag,
          kingdomName: curDash.profile.kingdomName,
          castleLevel: cLevel,
          rulerLevel: rLevel,
          totalPower: pwr,
          kills: curSnap.kills || 0,
          troopTotal,
          res: { ...curSnap.res },
          garrison: { ...curSnap.garrison },
          appVersion: APP_VERSION,
          reason: 'manual_backup',
          updatedAtMs: Date.now(),
        };
        writeLocalBackupRecord(rec);
        setBackupInfo(rec);
        showToast('Device backup saved (state, resources & alliance status).');
      }
    } catch {
      showToast('Could not complete cloud backup right now. Check connection.');
    } finally {
      setBackupBusy(false);
    }
  }, [showToast]);

  const handleResetWorld = useCallback(async () => {
    const activeUser = userRef.current;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    closeAllOverlays();
    if (activeUser) {
      try {
        const curDash = latestDashRef.current;
        const curSnap = latestSnapRef.current;
        const cLevel = Math.max(1, curSnap.citadelLevel || 1);
        const rLevel = Math.max(1, cLevel * 4 + Math.floor(Object.values(curDash.techLevels).reduce((a, b) => a + b, 0) / 2));
        const pwr = curSnap.kingdomPower + computeEquipmentBonuses(curDash.equipped).power;
        await writeUserBackup(activeUser, {
          displayName: curDash.profile.rulerName || activeUser.displayName || 'Himalayan Ruler',
          accountState: 'reset',
          allianceName: curDash.profile.allianceName,
          kingdomName: curDash.profile.kingdomName,
          castleLevel: cLevel,
          rulerLevel: rLevel,
          totalPower: pwr,
          kills: curSnap.kills || 0,
          res: curSnap.res,
          garrison: curSnap.garrison,
          troopTotal:
            curSnap.troopCount +
            (curSnap.garrison.magar || 0) +
            (curSnap.garrison.limbu || 0) +
            (curSnap.garrison.thakuri || 0),
          reason: 'pre_reset',
        });
      } catch {
        // Continue reset even if pre-reset backup fails offline
      }
      try {
        await deleteCloudKingdom(activeUser.uid);
      } catch {
        // Ignore if doc did not exist yet
      }
    } else if (localMode) {
      clearSavedGame();
    }
    try {
      window.localStorage.removeItem('empire_of_2048_dashboards_v1');
    } catch {
      // Ignore storage errors
    }
    const fresh = createInitialDashboardState();
    setDash({
      ...fresh,
      profile: {
        ...fresh.profile,
        rulerName: activeUser?.displayName || fresh.profile.rulerName,
        email: activeUser?.email || fresh.profile.email,
      },
    });
    cloudSaveRef.current = null;
    hasSaved.current = false;
    setSnap(INITIAL_SNAP);
    setReady(false);
    setEngineSessionKey((k) => k + 1);
    showToast('Kingdom reset with 50K resources, 100 Crystals, 100×3 T1 troops & Castle Lv.1!');
  }, [closeAllOverlays, showToast, localMode]);

  // Mount RealmEngine strictly AFTER Firebase Auth + Cloud Save check resolves OR Device Mode starts
  useEffect(() => {
    const canEnter = Boolean((user && cloudLoaded) || localMode);
    if (!authReady || !canEnter) return;
    const mount = mountRef.current;
    const fx = fxRef.current;
    if (!mount || !fx) return;

    const timer = window.setTimeout(() => {
      const engine = new RealmEngine(mount, fx, {
        onSnapshot: (next) => setSnap(next),
        onToast: showToast,
        onReady: () => {
          setReady(true);
          sfx.coronationFanfare();
        },
        onError: (msg) => setErrorMsg(msg),
        onWorldEvent: handleWorldEvent,
        useExplicitInitialSave: !localMode,
        initialSave: localMode ? null : cloudSaveRef.current,
        onCloudSave: localMode ? undefined : scheduleCloudSave,
        onResetWorld: () => {
          void handleResetWorld();
        },
      });
      engineRef.current = engine;
      engine.init();
    }, 30);

    return () => {
      window.clearTimeout(timer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [authReady, user, cloudLoaded, localMode, engineSessionKey, showToast, handleWorldEvent, scheduleCloudSave, handleResetWorld]);

  const handleToggleAudio = useCallback(() => {
    sfx.init();
    const eng = engineRef.current;
    if (eng) {
      eng.setAudioMuted(!latestSnapRef.current.audioMuted);
    } else {
      sfx.setEnabled(latestSnapRef.current.audioMuted);
    }
  }, []);

  const handleToggleMusic = useCallback(() => {
    sfx.init();
    const eng = engineRef.current;
    if (eng) {
      eng.setMusicMuted(!latestSnapRef.current.musicMuted);
    }
  }, []);

  // Unlock background Himalayan theme on first user gesture and play studio UI click on buttons
  useEffect(() => {
    sfx.bindAutoUnlock();
    const onGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest?.('button');
      if (btn && !btn.hasAttribute('disabled')) {
        sfx.init();
        sfx.click();
      }
    };
    window.addEventListener('click', onGlobalClick, true);
    return () => {
      window.removeEventListener('click', onGlobalClick, true);
    };
  }, []);

  useEffect(() => {
    const checkOrientation = () => {
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      setIsPortraitPhone(vh > vw && vw < 600);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', checkOrientation);

    // Attempt soft landscape lock on supported mobile browsers/WebViews after first gesture
    const tryLockLandscape = () => {
      try {
        const ori = window.screen?.orientation as unknown as { lock?: (mode: string) => Promise<void> } | undefined;
        if (ori?.lock) {
          void ori.lock('landscape').catch(() => {});
        }
      } catch {
        // unsupported on desktop browsers
      }
    };
    window.addEventListener('pointerdown', tryLockLandscape, { once: true });

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', checkOrientation);
      window.removeEventListener('pointerdown', tryLockLandscape);
    };
  }, []);

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#0b1018]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="fixed inset-0 z-0" />
      {/* Screen-space floating damage numbers & HP bars */}
      <div ref={fxRef} className="fixed inset-0 z-10 pointer-events-none overflow-hidden" />

      {(!authReady || ((!user || !cloudLoaded) && !localMode)) && (
        <AuthPortal3D
          mode={!authReady || (user && !cloudLoaded) ? 'loading_cloud' : signedOffOnce ? 'signed_off' : 'login'}
          busy={authBusy || !authReady}
          errorMsg={authError}
          lastSignedOffName={lastSignedOffName}
          isNativeApk={isNativeApk}
          onSignIn={() => { void handleSignIn(); }}
          onPlayOffline={handlePlayOffline}
          onOpenAdmin={() => setShowAdminConsole(true)}
        />
      )}

      {((user && cloudLoaded) || localMode) && !ready && !errorMsg && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#0b111c] px-6 text-center">
          <div className="spinner-ring" />
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f6d37b] tracking-wide">
            Empire of the Rising Towers
          </h1>
          <p className="text-sm text-slate-300 max-w-md leading-relaxed">
            {localMode
              ? 'Loading your 2048×2048 kingdom saved on this device.'
              : hasSaved.current
                ? 'Restoring your 2048×2048 cloud kingdom, citadel, towers, and troops.'
                : 'Forging your Level 1 Castle with 10,000 of each resource, 100 Blue Crystals, and 100 each T1 Lv.1 troops.'}
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0b111c] px-6 text-center">
          <h1 className="font-display text-xl font-bold text-red-300">WebGL Unavailable</h1>
          <p className="text-sm text-slate-300 max-w-md">{errorMsg}</p>
        </div>
      )}

      {ready && engineRef.current && (
        <>
          <TopBar
            snap={snap}
            engine={engineRef.current}
            onOpenRanking={() => {
              const next = !showRanking;
              closeAllOverlays();
              setShowRanking(next);
            }}
            onOpenRewards={() => {
              const next = !showRewards;
              closeAllOverlays();
              setShowRewards(next);
            }}
            rewardsReadyCount={rewardsReadyCount}
            onOpenWheel={() => {
              const next = !showWheel;
              closeAllOverlays();
              setShowWheel(next);
            }}
            wheelSpinsReady={getAvailableSpins(wheelState, snap.kills).totalAvailable}
            rulerName={dash.profile.rulerName}
            rulerEmblem={dash.profile.avatarEmblem}
            courtOpen={showDashboard}
            onOpenCourt={() => { const next=!showDashboard; closeAllOverlays(); setDashboardTab('functions'); setShowDashboard(next); }}
            rulerLevel={rulerLevel}
            vipLevel={vipInfo.current.level}
            totalPower={totalPowerWithGear}
            profileBadgeCount={profileBadgeCount}
            onOpenProfile={(tab) => openModal('profile', tab || 'profile')}
            onOpenModal={(m) => openModal(m)}
            onSignOff={() => { void handleSignOff(); }}
          />
          {snap.viewMode === 'world' && !showDashboard && (
            <MinimapPanel
              snap={snap}
              engine={engineRef.current}
              bookmarks={bookmarks}
              onOpenWorldAtlas={() => {
                closeAllOverlays();
                setShowWorldAtlas(true);
              }}
            />
          )}
          {showDashboard && (
            <FunctionDashboard
              snap={snap}
              dash={dash}
              engine={engineRef.current}
              initialTab={dashboardTab}
              onOpenTroopPreview={(troop) => {
                setShowDashboard(false);
                setPreviewTroop(troop);
              }}
              onOpenModal={(m) => openModal(m)}
              onClose={() => setShowDashboard(false)}
            />
          )}
          {showRanking && (
            <RankingPanel snap={snap} onClose={() => setShowRanking(false)} />
          )}
          {showRewards && (
            <RewardsPanel
              snap={snap}
              rewards={rewards}
              onClaimDaily={handleClaimDailyReward}
              onClaimChest={handleClaimMilestoneChest}
              onClose={() => setShowRewards(false)}
            />
          )}
          {showSearch && (
            <SearchPanel
              snap={snap}
              engine={engineRef.current}
              onClose={() => setShowSearch(false)}
            />
          )}
          {showChat && (
            <ChatPanel
              snap={snap}
              engine={engineRef.current}
              messages={chatMessages}
              activeChannel={chatChannel}
              onChannelChange={setChatChannel}
              onSendMessage={handleSendChat}
              onClose={() => setShowChat(false)}
            />
          )}
          {showBookmarks && (
            <BookmarksPanel
              snap={snap}
              engine={engineRef.current}
              bookmarks={bookmarks}
              onAddCurrent={handleAddCurrentBookmark}
              onRename={handleRenameBookmark}
              onRemove={handleRemoveBookmark}
              onClose={() => setShowBookmarks(false)}
            />
          )}
          {showWorldAtlas && (
            <WorldAtlasPanel
              snap={snap}
              engine={engineRef.current}
              bookmarks={bookmarks}
              onClose={() => setShowWorldAtlas(false)}
            />
          )}
          {!showSearch && !showChat && !showBookmarks && !snap.selectedCastleAnchor && (
            <InspectorPanel
              sel={snap.selected}
              snap={snap}
              engine={engineRef.current}
              bookmarks={bookmarks}
              onToggleBookmark={handleToggleBookmark}
              onShareToChat={handleShareToChat}
              onOpenTroopPreview={(troop) => setPreviewTroop(troop)}
              onOpenModal={(m) => openModal(m)}
            />
          )}
          {snap.selectedCastleAnchor &&
            !activeModal &&
            !castleModalTab &&
            !showDashboard &&
            !showAdminConsole &&
            !courtShortcut &&
            !previewTroop &&
            !showBookmarks &&
            !showWorldAtlas &&
            !showSearch &&
            !showChat && (
              <CastleActionRing
                anchor={snap.selectedCastleAnchor}
                castleLevel={snap.citadelLevel}
                activeSkinName={getCastleSkinDef(castleSkins.equippedId).name}
                enchantLevel={castleSkins.enchantLevels[castleSkins.equippedId] || 0}
                onToggleView={() => {
                  sfx.init();
                  engineRef.current?.toggleViewMode();
                }}
                onOpenSkins={() => {
                  sfx.init();
                  closeAllOverlays();
                  setCastleModalTab('skins');
                }}
                onOpenDetail={() => {
                  sfx.init();
                  closeAllOverlays();
                  setCastleModalTab('info');
                }}
                onClose={() => {
                  sfx.init();
                  engineRef.current?.clearSelection();
                }}
              />
            )}
          {snap.ownCastleTimerAnchor &&
            !activeModal &&
            !castleModalTab &&
            !showDashboard &&
            !showAdminConsole &&
            !courtShortcut &&
            !previewTroop &&
            !showBookmarks &&
            !showWorldAtlas &&
            !showSearch &&
            !showChat && (
              <CastleUpgradeTimerChip
                anchor={snap.ownCastleTimerAnchor}
                crystals={snap.res.crystal}
                onSpeedUp={(jobId) => {
                  sfx.init();
                  engineRef.current?.speedUpUpgradeJob(jobId);
                }}
              />
            )}

          {/* Left-Side Compact Vertical Quick Dock: Search, Chat, Bookmarks & Atlas (icon up, text down) */}
          <nav
            aria-label="World utilities"
            className="royal-utility-dock fixed z-20 flex flex-col items-stretch gap-1"
            style={{
              left: 'max(8px, env(safe-area-inset-left))',
              bottom: 'calc(max(6px, env(safe-area-inset-bottom)) + 60px)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                sfx.init();
                const next = !showSearch;
                closeAllOverlays();
                setShowSearch(next);
              }}
              className={`rounded-lg px-1 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                showSearch ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Search world map"
              aria-pressed={showSearch}
              title="Search resources, monsters, shrines & Congress (F)"
            >
              <FantasyIcon name="map" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Search</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.init();
                const next = !showChat;
                closeAllOverlays();
                setShowChat(next);
              }}
              className={`relative rounded-lg px-1 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                showChat ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open chat"
              aria-pressed={showChat}
              title="Alliance & World Chat (C)"
            >
              <FantasyIcon name="alliance" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Chat</span>
              {!showChat && unreadChat > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#b45309] border border-[#ffe49c] font-mono-num text-[8px] font-bold text-[#fef08a] flex items-center justify-center">
                  {unreadChat > 9 ? '9+' : unreadChat}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.init();
                const next = !showBookmarks;
                closeAllOverlays();
                setShowBookmarks(next);
              }}
              className={`relative rounded-lg px-1 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                showBookmarks ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open bookmarks"
              aria-pressed={showBookmarks}
              title="Saved Monster, Building, Resource & Shrine Bookmarks (B)"
            >
              <Bookmark className="w-[17px] h-[17px] text-[#ffe49c] drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]" />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Marks</span>
              {bookmarks.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#1e3a8a] border border-[#ffe49c] font-mono-num text-[8px] font-bold text-[#bfdbfe] flex items-center justify-center">
                  {bookmarks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.init();
                const next = !showWorldAtlas;
                closeAllOverlays();
                setShowWorldAtlas(next);
              }}
              className={`rounded-lg px-1 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                showWorldAtlas ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open world shrines and Congress map"
              aria-pressed={showWorldAtlas}
              title="World Atlas — Shrines (250+ km apart) & Center Congress (M)"
            >
              <FantasyIcon name="world_map" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Atlas</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.init();
                openModal('alliance');
              }}
              className={`relative rounded-lg px-1 py-1 min-w-[42px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                activeModal === 'alliance' ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open Alliance Hub"
              aria-pressed={activeModal === 'alliance'}
              title={alliance.joined ? 'Alliance Hub (10 Core Nepalese Tabs)' : 'Join or Create Alliance (1st time FREE)'}
            >
              <FantasyIcon name="alliance" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Alliance</span>
              {alliance.joined && alliance.gifts.some((g) => !g.claimed) && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#dc2626] border border-[#ffe49c] font-mono-num text-[8px] font-bold text-white flex items-center justify-center">
                  {alliance.gifts.filter((g) => !g.claimed).length}
                </span>
              )}
            </button>
          </nav>

          {/* Bottom-right Mainland Dock: Quest, Inventory & Report (compact icon-up, text-down row) */}
          <nav
            aria-label="Quest, Inventory and Report"
            className="royal-dock fixed z-20 flex flex-row items-center gap-1 hud-surface rounded-xl px-1.5 py-1"
            style={{
              right: 'max(8px, env(safe-area-inset-right))',
              bottom: 'max(6px, env(safe-area-inset-bottom))',
            }}
          >
            <button
              type="button"
              onClick={() => {
                sfx.init();
                closeAllOverlays();
                setCourtShortcut('quest');
              }}
              className={`relative rounded-lg px-1.5 py-1 min-w-[44px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                courtShortcut === 'quest' ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open Quests & Festival Events"
              title="Quests & Nepalese Festival Events"
            >
              <FantasyIcon name="quests" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Quest</span>
              {snap.claimableQuestsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#16a34a] border border-[#ffe49c] font-mono-num text-[8px] font-bold text-white flex items-center justify-center">
                  {snap.claimableQuestsCount > 9 ? '9+' : snap.claimableQuestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.init();
                closeAllOverlays();
                setCourtShortcut('inventory');
              }}
              className={`relative rounded-lg px-1.5 py-1 min-w-[48px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                courtShortcut === 'inventory' ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open Inventory"
              title="Inventory"
            >
              <FantasyIcon name="storage" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Inventory</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.init();
                closeAllOverlays();
                setCourtShortcut('report');
              }}
              className={`relative rounded-lg px-1.5 py-1 min-w-[44px] flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer ${
                courtShortcut === 'report' ? 'ornate-btn-active' : 'ornate-btn'
              }`}
              aria-label="Open Reports"
              title="Reports & Royal Mail"
            >
              <FantasyIcon name="mail" size={22} />
              <span className="text-[8.5px] font-bold text-[#ffe49c]">Report</span>
              {unreadMailCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#0284c7] border border-[#ffe49c] font-mono-num text-[8px] font-bold text-white flex items-center justify-center">
                  {unreadMailCount > 9 ? '9+' : unreadMailCount}
                </span>
              )}
            </button>
          </nav>

          <BuildDock
            snap={snap}
            engine={engineRef.current}
            onGoToCitadel={() => {
              closeAllOverlays();
              engineRef.current?.focusOwnCitadel();
            }}
          />
          {showSaveModal && (
            <SaveModal
              snap={snap}
              engine={engineRef.current}
              userDisplayName={user?.displayName || dash.profile.rulerName}
              userEmail={user?.email || null}
              onSignOff={() => { void handleSignOff(); }}
              onClose={() => setShowSaveModal(false)}
              onToast={showToast}
            />
          )}
          {previewTroop && (
            <TroopPreviewModal
              initialTroop={previewTroop}
              onClose={() => setPreviewTroop(null)}
            />
          )}
          {activeModal === 'research' && (
            <ResearchLabModal
              snap={snap}
              dash={dash}
              onStartResearch={handleStartResearch}
              onInstantFinish={handleInstantResearch}
              onAccelerate={handleAccelerateResearch}
              onCancelResearch={handleCancelResearch}
              onClose={() => setActiveModal(null)}
            />
          )}
          {activeModal === 'storage' && (
            <StorageHouseModal
              snap={snap}
              dash={dash}
              onUpgradeStorage={handleUpgradeStorage}
              onCollectVault={() => {
                const amt = engineRef.current?.claimVaultSurplusAmount() || 0;
                if (amt > 0) showToast(`Collected +${amt} Gold vault surplus!`);
              }}
              onExpandInstant={handleExpandStorageInstant}
              onQuickDeposit={handleQuickDeposit}
              onClose={() => setActiveModal(null)}
            />
          )}
          {activeModal === 'shop' && (
            <CarvernShopModal
              snap={snap}
              dash={dash}
              onBuyDeal={handleBuyShopDeal}
              onBuyLimitedOffer={handleBuyLimitedOffer}
              onRefreshShop={handleRefreshShop}
              onRedeemCode={handleRedeemCode}
              onClose={() => setActiveModal(null)}
            />
          )}
          {activeModal === 'summon' && (
            <SummonHouseModal
              snap={snap}
              dash={dash}
              onSummon={handleSummon}
              onToggleAutoSummon={() => setDash((prev) => ({ ...prev, autoSummon: !prev.autoSummon }))}
              onClose={() => setActiveModal(null)}
            />
          )}
          {activeModal === 'barracks' && (
            <BarracksModal
              snap={snap}
              engine={engineRef.current}
              dash={dash}
              onUpgradeBarracks={handleUpgradeBarracks}
              onOpenTroopPreview={(troop) => {
                setActiveModal(null);
                setPreviewTroop(troop);
              }}
              onTrainBatch={(troop, tier, qty, durationSec, cost) => {
                const ok = engineRef.current?.trainTroopBatch(troop, qty, durationSec, cost, tier, 'Barracks');
                if (ok) {
                  setDash((prev) => ({ ...prev, barracksTrainQty: qty }));
                }
              }}
              onClose={() => setActiveModal(null)}
            />
          )}
          {activeModal === 'profile' && (
            <ProfileDashboardModal
              snap={snap}
              dash={dash}
              initialTab={profileInitialTab}
              onUpdateProfile={(patch: Partial<RulerProfile>) => {
                setDash((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
                showToast('Ruler profile updated.');
              }}
              onClaimVipDaily={handleClaimVipDaily}
              onClaimAchievement={handleClaimAchievement}
              onToggleViewMode={() => engineRef.current?.toggleViewMode()}
              onToggleAudio={handleToggleAudio}
              onToggleMusic={handleToggleMusic}
              onOpenSettings={() => setShowSaveModal(true)}
              onResetKingdom={() => {
                void handleResetWorld();
              }}
              onSignOff={() => { void handleSignOff(); }}
              userUid={user?.uid ?? null}
              backupInfo={backupInfo}
              backupBusy={backupBusy}
              onBackupNow={() => { void handleBackupNow(); }}
              initialRelease={availableUpdate}
              onOpenAdmin={() => setShowAdminConsole(true)}
              onClose={() => setActiveModal(null)}
            />
          )}
          {activeModal === 'alliance' && (
            <AllianceModal
              snap={snap}
              dash={dash}
              engine={engineRef.current}
              alliance={alliance}
              isSignedIn={Boolean(user)}
              onUpdateAlliance={setAlliance}
              onSyncAllianceName={(name) => {
                setDash((prev) => ({ ...prev, profile: { ...prev.profile, allianceName: name } }));
              }}
              onSpendResources={(cost) => engineRef.current?.spendResources(cost) ?? false}
              onGrantReward={(res, items) => {
                if (res) engineRef.current?.grantRewardBundle(res, 'Alliance reward');
                if (items) {
                  setDash((prev) => {
                    const inv = { ...prev.inventory };
                    for (const [k, v] of Object.entries(items)) {
                      inv[k] = (inv[k] || 0) + v;
                    }
                    return { ...prev, inventory: inv };
                  });
                }
              }}
              onAssistActiveTimers={() => {
                setDash((prev) => ({
                  ...prev,
                  researchQueue: prev.researchQueue
                    ? { ...prev.researchQueue, endsAt: Math.max(Date.now(), prev.researchQueue.endsAt - 30_000) }
                    : null,
                  buildingTimer: prev.buildingTimer
                    ? { ...prev.buildingTimer, endsAt: Math.max(Date.now(), prev.buildingTimer.endsAt - 30_000) }
                    : null,
                }));
              }}
              onToast={showToast}
              onClose={() => setActiveModal(null)}
            />
          )}
          {courtShortcut && (
            <CourtShortcutsModal
              view={courtShortcut}
              snap={snap}
              dash={dash}
              mail={mail}
              onClaimQuest={(qId) => engineRef.current?.claimQuest(qId)}
              onUseInventoryItem={handleUseInventoryItem}
              onReadMail={(id) => setMail((prev) => markMailRead(prev, id))}
              onReadAllMail={() => setMail((prev) => markAllMailRead(prev))}
              onClaimMailGift={handleClaimMailGift}
              onDeleteMail={(id) => setMail((prev) => deleteMailItem(prev, id))}
              onJumpToMailCoords={(x, y) => {
                sfx.init();
                if (snap.viewMode === 'kingdom') engineRef.current?.setViewMode('world');
                engineRef.current?.teleportTo(x + 0.5, y + 0.5);
              }}
              onClose={() => setCourtShortcut(null)}
            />
          )}
          {castleModalTab && (
            <CastleSkinsModal
              snap={snap}
              skinState={castleSkins}
              initialTab={castleModalTab}
              onUnlockSkin={handleUnlockCastleSkin}
              onEquipSkin={handleEquipCastleSkin}
              onEnchantSkin={handleEnchantCastleSkin}
              onEnterKingdom={() => engineRef.current?.toggleViewMode()}
              onUpgradeCastle={() => engineRef.current?.upgradeKingdomCastle()}
              onClose={() => setCastleModalTab(null)}
            />
          )}
          {showWheel && (
            <LuckyWheelModal
              wheelState={wheelState}
              kills={snap.kills}
              onSpinComplete={(prize: WheelPrize, _usedFree: boolean, nextState: LuckyWheelState) => {
                setWheelState(nextState);
                writeLuckyWheelState(nextState);
                engineRef.current?.grantRewardBundle(prize.bundle, prize.isJackpot ? 'ROYAL JACKPOT!' : prize.label);
                showToast(
                  prize.isJackpot
                    ? `ROYAL JACKPOT! Won ${prize.label}!`
                    : `Fortune Wheel Prize: ${prize.label}!`,
                );
              }}
              onClose={() => setShowWheel(false)}
            />
          )}
          {snap.huntCombo && snap.huntCombo.count >= 2 && (
            <div
              className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2 rounded-full bg-[#241106]/92 border border-[#facc15]/80 px-3 py-1 shadow-[0_6px_20px_rgba(245,158,11,0.4)]"
              style={{ top: 'max(54px, calc(env(safe-area-inset-top) + 48px))' }}
            >
              <span className="text-[11px] font-display font-bold text-[#fde047] whitespace-nowrap">
                🔥 x{snap.huntCombo.count} HUNT COMBO
              </span>
              <span className="text-[10px] font-mono-num font-bold text-emerald-300 whitespace-nowrap">
                +{snap.huntCombo.bonusPct}% Loot
              </span>
              <span className="text-[10px] font-mono-num text-amber-200/90 whitespace-nowrap">
                {snap.huntCombo.remainingSec}s
              </span>
            </div>
          )}
        </>
      )}

      {/* Automatic GitHub Android APK Update Notification Banner */}
      {availableUpdate?.isNewer && dismissedUpdateTag !== availableUpdate.tagName && (
        <div
          role="alert"
          className="fixed z-50 left-1/2 -translate-x-1/2 hud-surface rounded-xl border-2 border-[#facc15] px-3 py-2 flex items-center gap-2.5 max-w-[94vw] shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          style={{ top: 'max(50px, calc(env(safe-area-inset-top) + 46px))' }}
        >
          <Download className="w-4 h-4 text-[#fde047] shrink-0 animate-bounce" />
          <div className="min-w-0 leading-tight">
            <div className="font-display text-[11.5px] font-bold text-[#ffe49c] whitespace-nowrap">
              {isNativeApk && availableUpdate.webBundleUrl
                ? `In-Game Update ${availableUpdate.tagName}`
                : `Update ${availableUpdate.tagName} Available`}
            </div>
            <div className="text-[9.5px] text-[#e5cfa8] font-mono-num truncate">
              v{currentAppVersion} → v{availableUpdate.version}
              {availableUpdate.webBundleSizeBytes && isNativeApk
                ? ` · ${formatBytesMb(availableUpdate.webBundleSizeBytes)}`
                : availableUpdate.apkSizeBytes > 0
                  ? ` · ${formatBytesMb(availableUpdate.apkSizeBytes)}`
                  : ''}
            </div>
          </div>
          {availableUpdate.webBundleUrl || availableUpdate.apkUrl ? (
            <button
              type="button"
              disabled={updateBusy}
              onClick={() => { void handleInstallUpdate(availableUpdate); }}
              className="ornate-btn-gold rounded-lg px-2.5 py-1 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-75"
            >
              <Download className="w-3 h-3" />
              <span>
                {updateBusy
                  ? updateProgress !== null
                    ? `${updateProgress}%`
                    : 'Updating...'
                  : 'Update Now'}
              </span>
            </button>
          ) : (
            <a
              href={availableUpdate.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ornate-btn-gold rounded-lg px-2.5 py-1 text-[10.5px] font-bold whitespace-nowrap shrink-0"
            >
              Download
            </a>
          )}
          <button
            type="button"
            aria-label="Dismiss update notification"
            onClick={() => {
              const cfg = readUpdateConfig();
              writeUpdateConfig({ ...cfg, dismissedTag: availableUpdate.tagName });
              setDismissedUpdateTag(availableUpdate.tagName);
            }}
            className="text-[#c8b08a] hover:text-white p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isPortraitPhone && !hideRotateHint && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 hud-surface rounded-xl px-3 py-2 flex items-center gap-2 text-[11px] text-[#ffe49c] max-w-[92vw]"
        >
          <RotateCw className="w-4 h-4 text-[#f7d272] shrink-0 animate-pulse" />
          <span className="font-medium leading-tight">Rotate phone to landscape for best play view</span>
          <button
            type="button"
            onClick={() => setHideRotateHint(true)}
            className="text-[#c8b08a] hover:text-white p-0.5 cursor-pointer shrink-0"
            aria-label="Dismiss rotate tip"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 hud-surface rounded-lg px-4 py-2 text-xs font-medium text-[#ffe9b0] pointer-events-none whitespace-nowrap max-w-[90vw] truncate">
          {toastMsg}
        </div>
      )}

      {/* Banned Player Full-Screen Lock */}
      {user && activeBan && (
        <BannedLockScreen
          ban={activeBan}
          uid={user.uid}
          onRefresh={() => refreshPlayerBan(user.uid)}
          onSignOut={() => {
            void signOutAccount().then(() => {
              setActiveBan(null);
              setUser(null);
            });
          }}
        />
      )}

      {/* Royal Admin Control Panel */}
      {showAdminConsole && (
        <AdminConsoleModal
          currentUser={user}
          onToast={showToast}
          onClose={() => setShowAdminConsole(false)}
        />
      )}
    </div>
  );
}
