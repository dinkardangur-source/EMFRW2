import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Database,
  Gift,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AdminConsoleTab,
  AdminMailRecord,
  AdminPlayerRow,
  AdminRoleRecord,
  AdminRoleType,
  AllianceRecord,
  BOOTSTRAP_OWNER_EMAIL,
  GameEventRecord,
  ResourceBundle,
  adminBanPlayer,
  adminDeleteAlliance,
  adminDeleteEvent,
  adminDeleteMail,
  adminFetchPlayerBackups,
  adminListAlliances,
  adminListEvents,
  adminListMail,
  adminListPlayers,
  adminListRoles,
  adminRemoveRole,
  adminSaveAlliance,
  adminSaveEvent,
  adminSendMail,
  adminUnbanPlayer,
  adminUpdatePlayerResources,
  adminUpsertRole,
  canAccessAdminTab,
  canManageAdmins,
  formatBanRemaining,
  getAdminRole,
  isValidAdminUid,
  sanitizeResourceBundle,
  signInAdminWithPassword,
} from '../game/adminService';
import { UserBackupRecord, signOutAccount } from '../game/firebase';

type AdminTab = AdminConsoleTab;

interface AdminConsoleModalProps {
  currentUser: User | null;
  onToast: (msg: string) => void;
  onClose: () => void;
}

const EMPTY_RES: ResourceBundle = { food: 0, wood: 0, stone: 0, gold: 0, crystal: 0 };

function fmtNum(n: number): string {
  return Math.floor(Number(n) || 0).toLocaleString();
}

export function AdminConsoleModal({ currentUser, onToast, onClose }: AdminConsoleModalProps) {
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRoleType | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<AdminTab>('players');
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<AdminPlayerRow[]>([]);
  const [alliances, setAlliances] = useState<AllianceRecord[]>([]);
  const [events, setEvents] = useState<GameEventRecord[]>([]);
  const [mails, setMails] = useState<AdminMailRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);

  // Players tab UI state
  const [search, setSearch] = useState('');
  const [banTarget, setBanTarget] = useState<AdminPlayerRow | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banDuration, setBanDuration] = useState<'24' | '168' | '720' | 'permanent'>('24');
  const [backupTarget, setBackupTarget] = useState<AdminPlayerRow | null>(null);
  const [backupRows, setBackupRows] = useState<UserBackupRecord[]>([]);
  const [editResTarget, setEditResTarget] = useState<AdminPlayerRow | null>(null);
  const [editRes, setEditRes] = useState<ResourceBundle>({ ...EMPTY_RES });

  // Alliance form
  const [alId, setAlId] = useState<string | undefined>(undefined);
  const [alName, setAlName] = useState('');
  const [alTag, setAlTag] = useState('');
  const [alDesc, setAlDesc] = useState('');
  const [alLeader, setAlLeader] = useState('');
  const [alCap, setAlCap] = useState(50);

  // Event/Task form
  const [evId, setEvId] = useState<string | undefined>(undefined);
  const [evKind, setEvKind] = useState<'event' | 'task'>('event');
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evActive, setEvActive] = useState(true);
  const [evDays, setEvDays] = useState(7);
  const [evRewards, setEvRewards] = useState<ResourceBundle>({
    food: 1500,
    wood: 1500,
    stone: 1000,
    gold: 2000,
    crystal: 25,
  });

  // Mail / Gift form
  const [mailTarget, setMailTarget] = useState('all');
  const [mailTitle, setMailTitle] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [mailRewards, setMailRewards] = useState<ResourceBundle>({ ...EMPTY_RES });

  // Admins & Moderators form
  const [rolePickerSearch, setRolePickerSearch] = useState('');
  const [roleUid, setRoleUid] = useState('');
  const [roleLabel, setRoleLabel] = useState('');
  const [roleType, setRoleType] = useState<AdminRoleType>('moderator');
  const [roleBusy, setRoleBusy] = useState(false);

  const isSuper = canManageAdmins(adminRole);
  const isOwnerUser = Boolean(
    adminUser?.emailVerified && (adminUser.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL,
  );

  useEffect(() => {
    let active = true;
    const verify = async () => {
      setCheckingAuth(true);
      try {
        if (currentUser) {
          const role = await getAdminRole(currentUser);
          if (active && role) {
            setAdminUser(currentUser);
            setAdminRole(role);
            if (!canAccessAdminTab(role, 'players')) setTab('players');
          } else if (active) {
            setAdminUser(null);
            setAdminRole(null);
          }
        } else if (active) {
          setAdminUser(null);
          setAdminRole(null);
        }
      } finally {
        if (active) setCheckingAuth(false);
      }
    };
    void verify();
    return () => { active = false; };
  }, [currentUser]);

  useEffect(() => {
    if (adminRole && !canAccessAdminTab(adminRole, tab)) {
      setTab('players');
    }
  }, [adminRole, tab]);

  const refreshTab = useCallback(async (targetTab: AdminTab) => {
    setLoading(true);
    try {
      if (targetTab === 'players') {
        setPlayers(await adminListPlayers());
      } else if (targetTab === 'alliances') {
        setAlliances(await adminListAlliances());
      } else if (targetTab === 'events') {
        setEvents(await adminListEvents());
      } else if (targetTab === 'mail') {
        setMails(await adminListMail());
      } else if (targetTab === 'admins') {
        const [roles, playerRows] = await Promise.all([
          adminListRoles(),
          adminListPlayers(),
        ]);
        setAdminRoles(roles);
        setPlayers(playerRows);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (adminUser && adminRole && canAccessAdminTab(adminRole, tab)) {
      void refreshTab(tab);
    }
  }, [adminUser, adminRole, tab, refreshTab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const authed = await signInAdminWithPassword(loginEmail, loginPassword);
      const role = await getAdminRole(authed);
      if (!role) {
        throw new Error('This account does not have Admin role permissions in /admins.');
      }
      setAdminUser(authed);
      setAdminRole(role);
      setTab('players');
      setLoginPassword('');
      onToast(role === 'superadmin' ? 'Superadmin Control Panel unlocked.' : 'Moderator Control Panel unlocked.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminSignOut = async () => {
    await signOutAccount();
    setAdminUser(null);
    setAdminRole(null);
    onClose();
  };

  const filteredPlayers = players.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.displayName.toLowerCase().includes(q) ||
      p.uid.toLowerCase().includes(q) ||
      p.allianceName.toLowerCase().includes(q) ||
      p.kingdomName.toLowerCase().includes(q)
    );
  });

  const handleConfirmBan = async () => {
    if (!adminUser || !banTarget) return;
    try {
      await adminBanPlayer(
        adminUser.uid,
        banTarget.uid,
        banReason,
        banDuration === 'permanent' ? 'permanent' : Number(banDuration),
      );
      onToast(`Suspended ${banTarget.displayName}.`);
      setBanTarget(null);
      setBanReason('');
      await refreshTab('players');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not ban player.');
    }
  };

  const handleUnban = async (p: AdminPlayerRow) => {
    try {
      await adminUnbanPlayer(p.uid);
      onToast(`Unbanned ${p.displayName}.`);
      await refreshTab('players');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not unban player.');
    }
  };

  const openBackups = async (p: AdminPlayerRow) => {
    setBackupTarget(p);
    setBackupRows([]);
    try {
      const list = await adminFetchPlayerBackups(p.uid);
      setBackupRows(list);
      if (list.length > 0 && p.uid === editResTarget?.uid) {
        setEditRes(sanitizeResourceBundle(list[0].res));
      }
    } catch {
      onToast('Could not read backups for this player.');
    }
  };

  const openEditResources = async (p: AdminPlayerRow) => {
    setEditResTarget(p);
    setEditRes({ ...EMPTY_RES });
    try {
      const list = await adminFetchPlayerBackups(p.uid);
      if (list.length > 0) setEditRes(sanitizeResourceBundle(list[0].res));
    } catch {
      // Keep editable zero template
    }
  };

  const handleSaveResources = async () => {
    if (!editResTarget) return;
    try {
      await adminUpdatePlayerResources(editResTarget.uid, editRes);
      onToast(`Updated cloud resources for ${editResTarget.displayName}.`);
      setEditResTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update player resources.');
    }
  };

  const handleSaveAlliance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alName.trim().length < 2 || alTag.trim().length < 1) {
      onToast('Enter alliance name and tag.');
      return;
    }
    try {
      await adminSaveAlliance({
        id: alId,
        name: alName,
        tag: alTag,
        description: alDesc,
        leaderUid: alLeader,
        memberCap: alCap,
      });
      onToast(alId ? 'Alliance updated.' : 'Alliance created.');
      setAlId(undefined); setAlName(''); setAlTag(''); setAlDesc(''); setAlLeader(''); setAlCap(50);
      await refreshTab('alliances');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save alliance.');
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || evTitle.trim().length < 2) {
      onToast('Enter an event or task title.');
      return;
    }
    const now = Date.now();
    try {
      await adminSaveEvent(adminUser.uid, {
        id: evId,
        kind: evKind,
        title: evTitle,
        description: evDesc,
        active: evActive,
        startsAtMs: now,
        endsAtMs: now + Math.max(1, evDays) * 86400 * 1000,
        rewards: evRewards,
      });
      onToast(evId ? 'Updated live event/task.' : 'Published live event/task.');
      setEvId(undefined); setEvTitle(''); setEvDesc(''); setEvActive(true);
      await refreshTab('events');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save event.');
    }
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || mailTitle.trim().length < 2) {
      onToast('Enter a mail title.');
      return;
    }
    try {
      await adminSendMail(adminUser.uid, {
        targetUid: mailTarget.trim() || 'all',
        title: mailTitle,
        body: mailBody,
        rewards: mailRewards,
      });
      onToast(mailTarget.trim() === 'all' ? 'Broadcast sent to all players.' : 'Gift mail sent.');
      setMailTitle(''); setMailBody(''); setMailRewards({ ...EMPTY_RES });
      await refreshTab('mail');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send mail.');
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper || !adminUser) return;
    const cleanUid = roleUid.trim();
    const cleanLabel = roleLabel.trim();
    if (!isValidAdminUid(cleanUid)) {
      onToast('Enter a valid Firebase UID (letters, numbers, _ or - only).');
      return;
    }
    if (!cleanLabel) {
      onToast('Enter a display label for this user.');
      return;
    }
    if (cleanUid === adminUser.uid && roleType !== adminRole) {
      onToast('You cannot demote your own account.');
      return;
    }
    setRoleBusy(true);
    try {
      await adminUpsertRole({ uid: cleanUid, role: roleType, label: cleanLabel });
      onToast(`Saved ${cleanLabel} as ${roleType === 'superadmin' ? 'Superadmin' : 'Moderator'}.`);
      setRoleUid('');
      setRoleLabel('');
      setRoleType('moderator');
      await refreshTab('admins');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save admin role.');
    } finally {
      setRoleBusy(false);
    }
  };

  const handleToggleRole = async (rec: AdminRoleRecord) => {
    if (!isSuper || !adminUser || rec.uid === adminUser.uid) return;
    const nextRole: AdminRoleType = rec.role === 'superadmin' ? 'moderator' : 'superadmin';
    try {
      await adminUpsertRole({ uid: rec.uid, role: nextRole, label: rec.label });
      onToast(`${rec.label} is now ${nextRole === 'superadmin' ? 'Superadmin' : 'Moderator'}.`);
      await refreshTab('admins');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update role.');
    }
  };

  const handleRemoveRole = async (rec: AdminRoleRecord) => {
    if (!isSuper || !adminUser || rec.uid === adminUser.uid) return;
    try {
      await adminRemoveRole(rec.uid);
      onToast(`Removed admin access for ${rec.label}.`);
      await refreshTab('admins');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not remove role.');
    }
  };

  const renderResInputs = (value: ResourceBundle, onChange: (next: ResourceBundle) => void) => (
    <div className="grid grid-cols-5 gap-1.5">
      {(['food', 'wood', 'stone', 'gold', 'crystal'] as const).map((key) => (
        <label key={key} className="block text-[9.5px] uppercase tracking-wider text-[#d5bc90]">
          {key}
          <input
            type="number"
            min={0}
            value={value[key]}
            onChange={(e) => onChange({ ...value, [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
            className="mt-0.5 w-full rounded border border-[#c8a35a]/30 bg-[#120e0a] px-1.5 py-1 text-[11px] font-mono-num text-[#fce7b2] focus:border-[#f6d37b] focus:outline-none"
          />
        </label>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-sm">
      <div className="hud-surface flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-[#d4af37]/75 shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#c8a35a]/30 bg-[#1b140d]/90 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#f6d37b]/50 bg-[#2d2113]">
              <Shield className="h-5 w-5 text-[#f6d37b]" />
            </div>
            <div className="leading-tight">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#ffe49c]">
                  Royal Admin Control Panel
                </h2>
                {adminUser && adminRole && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider border ${
                      adminRole === 'superadmin'
                        ? 'border-[#f6d37b]/70 bg-[#5c4310]/80 text-[#fef08a]'
                        : 'border-[#7dd3fc]/60 bg-[#0c4a6e]/80 text-[#e0f2fe]'
                    }`}
                  >
                    {isOwnerUser ? 'Superadmin · Owner' : adminRole === 'superadmin' ? 'Superadmin' : 'Moderator'}
                  </span>
                )}
              </div>
              <div className="text-[10.5px] text-[#c7af83]">
                {adminUser ? `Authenticated · ${adminUser.email || adminUser.uid}` : 'Firebase Auth Email & Password Required'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {adminUser && (
              <button
                type="button"
                onClick={() => void handleAdminSignOut()}
                className="flex items-center gap-1 rounded-lg border border-[#c8a35a]/35 bg-[#231910] px-2.5 py-1.5 text-[11px] text-[#e5cfa8] hover:bg-[#332517] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Panel"
              className="rounded-lg border border-[#c8a35a]/30 bg-[#1f1710] p-1.5 text-[#e5cfa8] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {checkingAuth ? (
          <div className="flex flex-1 items-center justify-center p-10 text-sm text-[#e5cfa8]">
            Verifying admin access...
          </div>
        ) : !adminUser ? (
          <form onSubmit={handleLogin} className="mx-auto my-8 w-full max-w-md space-y-4 px-5 pb-4">
            <p className="text-xs leading-relaxed text-[#d9c49d]">
              Sign in with your administrator email and password managed in Firebase Authentication
              (enable <strong>Email/Password</strong> in Firebase Console → Authentication).
            </p>
            {authError && (
              <div className="rounded-lg border border-[#ef4444]/60 bg-[#450a0a]/60 px-3 py-2 text-xs text-[#fecaca]">
                {authError}
              </div>
            )}
            <label className="block text-xs text-[#e5cfa8]">
              Admin Email
              <input
                type="email"
                required
                autoComplete="username"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="mt-1 w-full rounded-lg border border-[#c8a35a]/40 bg-[#120e0a] px-3 py-2 text-sm text-[#fff3cf] focus:border-[#f6d37b] focus:outline-none"
              />
            </label>
            <label className="block text-xs text-[#e5cfa8]">
              Admin Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-[#c8a35a]/40 bg-[#120e0a] px-3 py-2 text-sm text-[#fff3cf] focus:border-[#f6d37b] focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={authBusy}
              className="ornate-btn-gold w-full rounded-lg py-2.5 text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {authBusy ? 'Signing In...' : 'Enter Admin Control Panel'}
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c8a35a]/25 bg-[#15100b]/90 px-4 py-2">
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'players', label: 'Players & Bans', icon: Users },
                  { id: 'alliances', label: 'Alliances', icon: Shield },
                  { id: 'events', label: 'Events & Tasks', icon: Calendar },
                  { id: 'mail', label: 'Mail & Gifts', icon: Mail },
                  { id: 'admins', label: 'Admins & Mods', icon: ShieldCheck },
                ] as const)
                  .filter(({ id }) => canAccessAdminTab(adminRole, id))
                  .map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        tab === id
                          ? 'bg-[#d4af37] text-[#1a1208]'
                          : 'bg-[#221a12] text-[#e5cfa8] hover:bg-[#312519]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void refreshTab(tab)}
                className="flex items-center gap-1 rounded-lg border border-[#c8a35a]/30 bg-[#1e1710] px-2.5 py-1.5 text-[11px] text-[#e5cfa8] hover:bg-[#2b2016] cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 text-xs text-[#efe0c2]">
              {tab === 'players' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#b99f72]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by ruler name, UID, kingdom, or alliance..."
                        className="w-full rounded-lg border border-[#c8a35a]/35 bg-[#120e0a] py-2 pl-8 pr-3 text-xs text-[#fff1c9] focus:border-[#f6d37b] focus:outline-none"
                      />
                    </div>
                    <div className="text-[11px] text-[#c7af83] font-mono-num">
                      {filteredPlayers.length} players · {players.filter((p) => !!p.ban).length} banned
                    </div>
                  </div>

                  <div className="space-y-2">
                    {filteredPlayers.length === 0 && (
                      <div className="rounded-xl border border-[#c8a35a]/20 bg-[#17120d]/70 p-6 text-center text-[#c7af83]">
                        {loading ? 'Loading players...' : 'No player records found yet.'}
                      </div>
                    )}
                    {filteredPlayers.map((p) => (
                      <div
                        key={p.uid}
                        className={`rounded-xl border p-3 ${
                          p.ban ? 'border-[#ef4444]/60 bg-[#2a1012]/70' : 'border-[#c8a35a]/25 bg-[#17120d]/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-[#ffe6a3]">
                              {p.displayName}{' '}
                              <span className="font-sans text-[10.5px] font-normal text-[#bfa67c]">
                                · {p.kingdomName}
                              </span>
                            </div>
                            <div className="mt-0.5 font-mono-num text-[10.5px] text-[#c9b288] break-all">
                              UID: {p.uid} · Castle Lv.{p.castleLevel} · Ruler Lv.{p.rulerLevel} · Power {fmtNum(p.totalPower)}
                            </div>
                            <div className="mt-0.5 text-[10.5px] text-[#d5c097]">
                              Alliance: {p.allianceJoined ? `${p.allianceName}${p.allianceTag ? ` [${p.allianceTag}]` : ''}` : 'Not Joined'}
                              {' · '}State: {p.ban ? `Banned (${formatBanRemaining(p.ban)})` : p.accountState}
                            </div>
                            {p.ban && (
                              <div className="mt-1 text-[10.5px] text-[#fca5a5]">
                                Reason: {p.ban.reason}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openBackups(p)}
                              className="flex items-center gap-1 rounded-md border border-[#c8a35a]/35 bg-[#231b13] px-2 py-1 text-[10.5px] hover:bg-[#33271a] cursor-pointer"
                            >
                              <Database className="h-3 w-3 text-[#60a5fa]" />
                              <span>Backups</span>
                            </button>
                            {isSuper && (
                              <button
                                type="button"
                                onClick={() => void openEditResources(p)}
                                className="flex items-center gap-1 rounded-md border border-[#c8a35a]/35 bg-[#231b13] px-2 py-1 text-[10.5px] hover:bg-[#33271a] cursor-pointer"
                              >
                                <Gift className="h-3 w-3 text-[#fbbf24]" />
                                <span>Edit Res</span>
                              </button>
                            )}
                            {p.ban ? (
                              <button
                                type="button"
                                onClick={() => void handleUnban(p)}
                                className="flex items-center gap-1 rounded-md border border-[#34d399]/50 bg-[#064e3b]/60 px-2 py-1 text-[10.5px] font-semibold text-[#a7f3d0] hover:bg-[#065f46] cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Unban</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => { setBanTarget(p); setBanReason(''); setBanDuration('24'); }}
                                className="flex items-center gap-1 rounded-md border border-[#ef4444]/50 bg-[#450a0a]/70 px-2 py-1 text-[10.5px] font-semibold text-[#fecaca] hover:bg-[#7f1d1d] cursor-pointer"
                              >
                                <Ban className="h-3 w-3" />
                                <span>Ban</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'alliances' && (
                <div className="grid gap-4 md:grid-cols-2">
                  <form onSubmit={handleSaveAlliance} className="space-y-2.5 rounded-xl border border-[#c8a35a]/30 bg-[#17120d]/80 p-3.5">
                    <h3 className="font-display text-sm font-bold text-[#ffe49c]">
                      {alId ? 'Edit Alliance' : 'Create Alliance'}
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="col-span-2 text-[10.5px] text-[#d5bc90]">
                        Alliance Name
                        <input value={alName} onChange={(e) => setAlName(e.target.value)} required className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                      </label>
                      <label className="text-[10.5px] text-[#d5bc90]">
                        Tag
                        <input value={alTag} onChange={(e) => setAlTag(e.target.value)} maxLength={8} required className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs uppercase text-[#fff1c9]" />
                      </label>
                    </div>
                    <label className="block text-[10.5px] text-[#d5bc90]">
                      Description
                      <textarea value={alDesc} onChange={(e) => setAlDesc(e.target.value)} rows={2} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10.5px] text-[#d5bc90]">
                        Leader UID
                        <input value={alLeader} onChange={(e) => setAlLeader(e.target.value)} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                      </label>
                      <label className="text-[10.5px] text-[#d5bc90]">
                        Member Cap
                        <input type="number" min={1} max={500} value={alCap} onChange={(e) => setAlCap(Number(e.target.value) || 50)} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs font-mono-num text-[#fff1c9]" />
                      </label>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button type="submit" className="ornate-btn-gold flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer">
                        <Plus className="h-3.5 w-3.5" />
                        <span>{alId ? 'Save Changes' : 'Create Alliance'}</span>
                      </button>
                      {alId && (
                        <button type="button" onClick={() => { setAlId(undefined); setAlName(''); setAlTag(''); setAlDesc(''); setAlLeader(''); }} className="rounded-lg border border-[#c8a35a]/30 px-3 py-1.5 text-xs cursor-pointer">
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="space-y-2">
                    {alliances.length === 0 && (
                      <div className="rounded-xl border border-[#c8a35a]/20 bg-[#17120d]/70 p-6 text-center text-[#c7af83]">
                        No managed alliances yet.
                      </div>
                    )}
                    {alliances.map((a) => (
                      <div key={a.id} className="rounded-xl border border-[#c8a35a]/25 bg-[#17120d]/80 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-sm font-bold text-[#ffe6a3]">
                              [{a.tag}] {a.name}
                            </div>
                            <div className="text-[10.5px] text-[#c7af83]">
                              Members: {a.memberCount}/{a.memberCap} · Leader: {a.leaderUid || 'Unassigned'}
                            </div>
                            {a.description && <p className="mt-1 text-[11px] text-[#dfd0b1]">{a.description}</p>}
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setAlId(a.id); setAlName(a.name); setAlTag(a.tag);
                                setAlDesc(a.description); setAlLeader(a.leaderUid); setAlCap(a.memberCap);
                              }}
                              className="rounded border border-[#c8a35a]/35 bg-[#231b13] px-2 py-1 text-[10.5px] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void adminDeleteAlliance(a.id).then(() => {
                                  onToast(`Disbanded ${a.name}.`);
                                  return refreshTab('alliances');
                                });
                              }}
                              className="rounded border border-[#ef4444]/40 bg-[#450a0a]/60 p-1 text-[#fca5a5] cursor-pointer"
                              aria-label="Disband alliance"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'events' && (
                <div className="grid gap-4 md:grid-cols-2">
                  <form onSubmit={handleSaveEvent} className="space-y-2.5 rounded-xl border border-[#c8a35a]/30 bg-[#17120d]/80 p-3.5">
                    <h3 className="font-display text-sm font-bold text-[#ffe49c]">
                      {evId ? 'Edit Event / Task' : 'Publish Live Event or Task'}
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[10.5px] text-[#d5bc90]">
                        Type
                        <select value={evKind} onChange={(e) => setEvKind(e.target.value as 'event' | 'task')} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]">
                          <option value="event">Event</option>
                          <option value="task">Task</option>
                        </select>
                      </label>
                      <label className="text-[10.5px] text-[#d5bc90]">
                        Duration (days)
                        <input type="number" min={1} max={365} value={evDays} onChange={(e) => setEvDays(Number(e.target.value) || 7)} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs font-mono-num text-[#fff1c9]" />
                      </label>
                      <label className="flex items-end gap-1.5 pb-1.5 text-[11px] text-[#e5cfa8]">
                        <input type="checkbox" checked={evActive} onChange={(e) => setEvActive(e.target.checked)} />
                        <span>Active</span>
                      </label>
                    </div>
                    <label className="block text-[10.5px] text-[#d5bc90]">
                      Title
                      <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} required className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                    </label>
                    <label className="block text-[10.5px] text-[#d5bc90]">
                      Description
                      <textarea value={evDesc} onChange={(e) => setEvDesc(e.target.value)} rows={2} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                    </label>
                    <div className="text-[10px] uppercase tracking-wider text-[#d5bc90]">Reward Bundle</div>
                    {renderResInputs(evRewards, setEvRewards)}
                    <button type="submit" className="ornate-btn-gold flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer">
                      <Plus className="h-3.5 w-3.5" />
                      <span>{evId ? 'Update Event' : 'Publish Live'}</span>
                    </button>
                  </form>

                  <div className="space-y-2">
                    {events.length === 0 && (
                      <div className="rounded-xl border border-[#c8a35a]/20 bg-[#17120d]/70 p-6 text-center text-[#c7af83]">
                        No live events or tasks published yet.
                      </div>
                    )}
                    {events.map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-[#c8a35a]/25 bg-[#17120d]/80 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-sm font-bold text-[#ffe6a3]">
                              {ev.title}{' '}
                              <span className="font-sans text-[10px] font-normal text-[#c9b288]">
                                · {ev.kind.toUpperCase()} · {ev.active ? 'Active' : 'Paused'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#dfd0b1]">{ev.description}</p>
                            <div className="mt-1 font-mono-num text-[10px] text-[#f6d37b]">
                              Rewards: F {ev.rewards.food} · W {ev.rewards.wood} · S {ev.rewards.stone} · G {ev.rewards.gold} · C {ev.rewards.crystal}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEvId(ev.id); setEvKind(ev.kind); setEvTitle(ev.title);
                                setEvDesc(ev.description); setEvActive(ev.active); setEvRewards(ev.rewards);
                              }}
                              className="rounded border border-[#c8a35a]/35 bg-[#231b13] px-2 py-1 text-[10.5px] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void adminDeleteEvent(ev.id).then(() => {
                                  onToast('Deleted event.');
                                  return refreshTab('events');
                                });
                              }}
                              className="rounded border border-[#ef4444]/40 bg-[#450a0a]/60 p-1 text-[#fca5a5] cursor-pointer"
                              aria-label="Delete event"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'mail' && (
                <div className="grid gap-4 md:grid-cols-2">
                  <form onSubmit={handleSendMail} className="space-y-2.5 rounded-xl border border-[#c8a35a]/30 bg-[#17120d]/80 p-3.5">
                    <h3 className="font-display text-sm font-bold text-[#ffe49c]">
                      Send Announcement or Gift Mail
                    </h3>
                    <label className="block text-[10.5px] text-[#d5bc90]">
                      Recipient (`all` for broadcast, or a player UID)
                      <input value={mailTarget} onChange={(e) => setMailTarget(e.target.value)} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 font-mono-num text-xs text-[#fff1c9]" />
                    </label>
                    <label className="block text-[10.5px] text-[#d5bc90]">
                      Title
                      <input value={mailTitle} onChange={(e) => setMailTitle(e.target.value)} required className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                    </label>
                    <label className="block text-[10.5px] text-[#d5bc90]">
                      Message
                      <textarea value={mailBody} onChange={(e) => setMailBody(e.target.value)} rows={3} className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]" />
                    </label>
                    <div className="text-[10px] uppercase tracking-wider text-[#d5bc90]">Optional Gift Resources</div>
                    {renderResInputs(mailRewards, setMailRewards)}
                    <button type="submit" className="ornate-btn-gold flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer">
                      <Gift className="h-3.5 w-3.5" />
                      <span>Send Mail</span>
                    </button>
                  </form>

                  <div className="space-y-2">
                    {mails.length === 0 && (
                      <div className="rounded-xl border border-[#c8a35a]/20 bg-[#17120d]/70 p-6 text-center text-[#c7af83]">
                        No announcements or gift mail sent yet.
                      </div>
                    )}
                    {mails.map((m) => (
                      <div key={m.id} className="rounded-xl border border-[#c8a35a]/25 bg-[#17120d]/80 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-sm font-bold text-[#ffe6a3]">{m.title}</div>
                            <div className="text-[10px] font-mono-num text-[#c7af83]">
                              To: {m.targetUid === 'all' ? 'All Players' : m.targetUid}
                            </div>
                            <p className="mt-1 text-[11px] text-[#dfd0b1]">{m.body}</p>
                            {m.hasRewards && (
                              <div className="mt-1 font-mono-num text-[10px] text-[#fbbf24]">
                                Gift: F {m.rewards.food} · W {m.rewards.wood} · S {m.rewards.stone} · G {m.rewards.gold} · C {m.rewards.crystal}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void adminDeleteMail(m.id).then(() => {
                                onToast('Removed mail.');
                                return refreshTab('mail');
                              });
                            }}
                            className="rounded border border-[#ef4444]/40 bg-[#450a0a]/60 p-1 text-[#fca5a5] cursor-pointer"
                            aria-label="Delete mail"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {tab === 'admins' && isSuper && (() => {
                const pq = rolePickerSearch.trim().toLowerCase();
                const pickMatches = players
                  .filter((p) =>
                    !pq
                    || p.displayName.toLowerCase().includes(pq)
                    || p.uid.toLowerCase().includes(pq)
                    || p.kingdomName.toLowerCase().includes(pq),
                  )
                  .slice(0, 8);
                return (
                  <div className="grid gap-4 md:grid-cols-2">
                    <form onSubmit={handleSaveRole} className="space-y-3 rounded-xl border border-[#c8a35a]/30 bg-[#17120d]/80 p-3.5">
                      <h3 className="font-display text-sm font-bold text-[#ffe49c] flex items-center gap-1.5">
                        <UserPlus className="h-4 w-4 text-[#f6d37b]" />
                        <span>Add or Update Admin / Moderator</span>
                      </h3>
                      <p className="text-[10.5px] leading-relaxed text-[#cbb286]">
                        Pick an existing player below or paste their Firebase UID manually.
                        Moderators can manage <strong>Players &amp; Bans</strong> and <strong>Mail &amp; Gifts</strong> using their own Firebase account.
                      </p>

                      <div className="space-y-1.5 rounded-lg border border-[#c8a35a]/25 bg-[#120e0a]/90 p-2">
                        <div className="text-[10px] uppercase tracking-wider text-[#d5bc90]">
                          Quick-Pick from Players
                        </div>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#b99f72]" />
                          <input
                            type="text"
                            value={rolePickerSearch}
                            onChange={(e) => setRolePickerSearch(e.target.value)}
                            placeholder="Filter players by name, kingdom, or UID..."
                            className="w-full rounded border border-[#c8a35a]/30 bg-[#18120c] py-1 pl-7 pr-2 text-[11px] text-[#fff1c9] focus:border-[#f6d37b] focus:outline-none"
                          />
                        </div>
                        <div className="max-h-32 space-y-1 overflow-y-auto">
                          {pickMatches.length === 0 && (
                            <div className="px-1 py-2 text-[10.5px] text-[#a7926f]">
                              No matching players found — paste a Firebase UID below.
                            </div>
                          )}
                          {pickMatches.map((p) => (
                            <button
                              key={p.uid}
                              type="button"
                              onClick={() => {
                                setRoleUid(p.uid);
                                setRoleLabel(p.displayName);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[10.5px] transition-colors cursor-pointer ${
                                roleUid === p.uid
                                  ? 'bg-[#3c2d14] border border-[#f6d37b]/60 text-[#fef08a]'
                                  : 'bg-[#1d150e] hover:bg-[#2a1f15] text-[#e8d3ab]'
                              }`}
                            >
                              <span className="truncate font-semibold">
                                {p.displayName} <span className="font-normal text-[#b99f72]">· Lv.{p.castleLevel}</span>
                              </span>
                              <span className="shrink-0 font-mono-num text-[9.5px] text-[#c7af83]">
                                {p.uid.slice(0, 10)}…
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="block text-[10.5px] text-[#d5bc90]">
                        Firebase UID
                        <input
                          value={roleUid}
                          onChange={(e) => setRoleUid(e.target.value)}
                          required
                          placeholder="Paste Firebase user UID"
                          className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 font-mono-num text-xs text-[#fff1c9]"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10.5px] text-[#d5bc90]">
                          Display Label
                          <input
                            value={roleLabel}
                            onChange={(e) => setRoleLabel(e.target.value)}
                            required
                            maxLength={64}
                            placeholder="e.g. Support Mod"
                            className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]"
                          />
                        </label>
                        <label className="text-[10.5px] text-[#d5bc90]">
                          Role
                          <select
                            value={roleType}
                            onChange={(e) => setRoleType(e.target.value as AdminRoleType)}
                            className="mt-0.5 w-full rounded border border-[#c8a35a]/35 bg-[#120e0a] px-2 py-1.5 text-xs text-[#fff1c9]"
                          >
                            <option value="moderator">Moderator</option>
                            <option value="superadmin">Superadmin</option>
                          </select>
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={roleBusy}
                        className="ornate-btn-gold flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{roleBusy ? 'Saving...' : 'Save Role'}</span>
                      </button>
                    </form>

                    <div className="space-y-2">
                      <div className="rounded-xl border border-[#f6d37b]/40 bg-[#2a1f10]/80 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-display text-sm font-bold text-[#ffe6a3]">Owner (Always Superadmin)</div>
                          <span className="rounded-full border border-[#f6d37b]/70 bg-[#5c4310]/80 px-2 py-0.5 text-[9.5px] font-bold uppercase text-[#fef08a]">
                            Owner
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono-num text-[10.5px] text-[#d5c097]">
                          {BOOTSTRAP_OWNER_EMAIL} · Also plays as normal kingdom user
                        </div>
                      </div>

                      {adminRoles.length === 0 && (
                        <div className="rounded-xl border border-[#c8a35a]/20 bg-[#17120d]/70 p-6 text-center text-[#c7af83]">
                          {loading ? 'Loading admin registry...' : 'No additional admins or moderators added yet.'}
                        </div>
                      )}
                      {adminRoles.map((r) => {
                        const isSelf = r.uid === adminUser?.uid;
                        return (
                          <div key={r.uid} className="rounded-xl border border-[#c8a35a]/25 bg-[#17120d]/80 p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-display text-sm font-bold text-[#ffe6a3]">{r.label}</span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase ${
                                      r.role === 'superadmin'
                                        ? 'border-[#f6d37b]/65 bg-[#5c4310]/70 text-[#fef08a]'
                                        : 'border-[#7dd3fc]/55 bg-[#0c4a6e]/70 text-[#e0f2fe]'
                                    }`}
                                  >
                                    {r.role === 'superadmin' ? 'Superadmin' : 'Moderator'}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[9.5px] text-[#c7af83]">(You)</span>
                                  )}
                                </div>
                                <div className="mt-0.5 break-all font-mono-num text-[10px] text-[#c9b288]">
                                  UID: {r.uid}
                                </div>
                              </div>
                              {!isSelf && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleRole(r)}
                                    className="rounded border border-[#c8a35a]/35 bg-[#231b13] px-2 py-1 text-[10.5px] text-[#e8d3ab] hover:bg-[#33271a] cursor-pointer"
                                  >
                                    {r.role === 'superadmin' ? 'Make Mod' : 'Make Super'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveRole(r)}
                                    className="rounded border border-[#ef4444]/40 bg-[#450a0a]/60 p-1 text-[#fca5a5] hover:bg-[#7f1d1d] cursor-pointer"
                                    aria-label={`Remove ${r.label}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </>
        )}

        {/* Ban Modal */}
        {banTarget && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4">
            <div className="hud-surface w-full max-w-md space-y-3 rounded-xl border-2 border-[#ef4444]/70 p-4">
              <h3 className="font-display text-base font-bold text-[#fecaca]">
                Suspend {banTarget.displayName}
              </h3>
              <label className="block text-xs text-[#e5cfa8]">
                Reason shown on lock screen
                <textarea value={banReason} onChange={(e) => setBanReason(e.target.value)} rows={2} placeholder="e.g. Exploiting resources or abusive behavior" className="mt-1 w-full rounded border border-[#c8a35a]/40 bg-[#120e0a] px-2.5 py-1.5 text-xs text-[#fff1c9]" />
              </label>
              <label className="block text-xs text-[#e5cfa8]">
                Duration
                <select value={banDuration} onChange={(e) => setBanDuration(e.target.value as '24' | '168' | '720' | 'permanent')} className="mt-1 w-full rounded border border-[#c8a35a]/40 bg-[#120e0a] px-2.5 py-1.5 text-xs text-[#fff1c9]">
                  <option value="24">24 Hours</option>
                  <option value="168">7 Days</option>
                  <option value="720">30 Days</option>
                  <option value="permanent">Permanent</option>
                </select>
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBanTarget(null)} className="rounded-lg border border-[#c8a35a]/30 px-3 py-1.5 text-xs cursor-pointer">Cancel</button>
                <button type="button" onClick={() => void handleConfirmBan()} className="rounded-lg bg-[#dc2626] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#b91c1c] cursor-pointer">
                  Confirm Ban
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Backups Modal */}
        {backupTarget && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4">
            <div className="hud-surface flex max-h-[80dvh] w-full max-w-lg flex-col rounded-xl border border-[#c8a35a]/50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#ffe6a3]">
                  Permanent Backups · {backupTarget.displayName}
                </h3>
                <button type="button" onClick={() => setBackupTarget(null)} className="text-[#c7af83] hover:text-white cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto text-[11px]">
                {backupRows.length === 0 && <div className="text-[#c7af83]">No backup records found.</div>}
                {backupRows.map((b) => (
                  <div key={b.backupId} className="rounded-lg border border-[#c8a35a]/25 bg-[#120e0a]/90 p-2.5 font-mono-num">
                    <div className="text-[#f6d37b]">{b.backupId} · {b.reason} · v{b.appVersion}</div>
                    <div className="text-[#d9c49d]">
                      Castle {b.castleLevel} · Power {fmtNum(b.totalPower)} · Alliance: {b.allianceJoined ? b.allianceName : 'None'}
                    </div>
                    <div className="text-[#bca57c]">
                      F {fmtNum(b.res.food)} · W {fmtNum(b.res.wood)} · S {fmtNum(b.res.stone)} · G {fmtNum(b.res.gold)} · C {fmtNum(b.res.crystal)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Edit Player Resources Modal */}
        {editResTarget && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4">
            <div className="hud-surface w-full max-w-lg space-y-3 rounded-xl border border-[#c8a35a]/60 p-4">
              <h3 className="font-display text-sm font-bold text-[#ffe6a3]">
                Edit Cloud Resources · {editResTarget.displayName}
              </h3>
              {renderResInputs(editRes, setEditRes)}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditResTarget(null)} className="rounded-lg border border-[#c8a35a]/30 px-3 py-1.5 text-xs cursor-pointer">Cancel</button>
                <button type="button" onClick={() => void handleSaveResources()} className="ornate-btn-gold rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer">Save Resources</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
