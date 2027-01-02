import {
  User,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, UserBackupRecord, auth, db, handleFirestoreError } from './firebase';

export const BOOTSTRAP_OWNER_EMAIL = 'dinkardangur@gmail.com';

export interface ResourceBundle {
  food: number;
  wood: number;
  stone: number;
  gold: number;
  crystal: number;
}

export type AdminRoleType = 'superadmin' | 'moderator';

export type AdminConsoleTab = 'players' | 'alliances' | 'events' | 'mail' | 'admins';

export interface AdminRoleRecord {
  uid: string;
  role: AdminRoleType;
  label: string;
}

export interface PlayerBanRecord {
  uid: string;
  active: boolean;
  reason: string;
  permanent: boolean;
  expiresAtMs: number;
  bannedByUid: string;
}

export interface AdminPlayerRow {
  uid: string;
  displayName: string;
  kingdomName: string;
  allianceJoined: boolean;
  allianceName: string;
  allianceTag: string;
  accountState: string;
  castleLevel: number;
  rulerLevel: number;
  totalPower: number;
  updatedAtMs: number;
  ban: PlayerBanRecord | null;
}

export interface AllianceRecord {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderUid: string;
  memberCap: number;
  memberCount: number;
}

export interface AllianceMemberRecord {
  uid: string;
  displayName: string;
  role: 'leader' | 'officer' | 'member';
}

export interface GameEventRecord {
  id: string;
  kind: 'event' | 'task';
  title: string;
  description: string;
  active: boolean;
  startsAtMs: number;
  endsAtMs: number;
  rewards: ResourceBundle;
  createdByUid: string;
}

export interface AdminMailRecord {
  id: string;
  targetUid: string;
  title: string;
  body: string;
  rewards: ResourceBundle;
  hasRewards: boolean;
  sentByUid: string;
  createdAtMs: number;
}

/** Validates and clamps any resource bundle within Firestore security rule bounds. */
export function sanitizeResourceBundle(input?: Partial<ResourceBundle>): ResourceBundle {
  const clamp = (v: unknown, max: number) =>
    Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  return {
    food: clamp(input?.food, 1_000_000_000),
    wood: clamp(input?.wood, 1_000_000_000),
    stone: clamp(input?.stone, 1_000_000_000),
    gold: clamp(input?.gold, 1_000_000_000),
    crystal: clamp(input?.crystal, 100_000_000),
  };
}

export function bundleHasAnyReward(bundle: ResourceBundle): boolean {
  return bundle.food > 0 || bundle.wood > 0 || bundle.stone > 0 || bundle.gold > 0 || bundle.crystal > 0;
}

/** Generates a Firestore-safe document ID matching ^[a-zA-Z0-9_-]+$. */
export function makeSafeDocId(prefix: string, seed?: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const cleanSeed = (seed || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return cleanSeed ? `${cleanPrefix}_${cleanSeed}_${stamp}` : `${cleanPrefix}_${stamp}_${rand}`;
}

/** Checks whether a PlayerBanRecord is actively enforced at `nowMs`. */
export function isBanCurrentlyActive(
  ban: Pick<PlayerBanRecord, 'active' | 'permanent' | 'expiresAtMs'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!ban || !ban.active) return false;
  if (ban.permanent) return true;
  return ban.expiresAtMs > nowMs;
}

/** Human-readable ban countdown timer string. */
export function formatBanRemaining(
  ban: Pick<PlayerBanRecord, 'permanent' | 'expiresAtMs'>,
  nowMs: number = Date.now(),
): string {
  if (ban.permanent) return 'Permanent Suspension';
  const remSec = Math.max(0, Math.ceil((ban.expiresAtMs - nowMs) / 1000));
  if (remSec <= 0) return 'Suspension Expired';
  const d = Math.floor(remSec / 86400);
  const h = Math.floor((remSec % 86400) / 3600);
  const m = Math.floor((remSec % 3600) / 60);
  const s = remSec % 60;
  if (d > 0) return `${d}d ${h}h ${String(m).padStart(2, '0')}m remaining`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s remaining`;
  return `${m}m ${String(s).padStart(2, '0')}s remaining`;
}

/** Validates a Firebase UID against the Firestore document ID pattern. */
export function isValidAdminUid(uid: string): boolean {
  const clean = uid.trim();
  return clean.length > 0 && clean.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(clean);
}

/** Normalizes and clamps an admin/moderator display label (1–64 chars). */
export function sanitizeAdminLabel(label: string): string {
  return label.trim().slice(0, 64);
}

export function canManageAdmins(role: AdminRoleType | null): boolean {
  return role === 'superadmin';
}

export function canAccessAdminTab(role: AdminRoleType | null, tab: AdminConsoleTab): boolean {
  if (!role) return false;
  if (role === 'superadmin') return true;
  return tab === 'players' || tab === 'mail';
}

/** Returns the server-enforced admin role ('superadmin' | 'moderator' | null) for a signed-in user. */
export async function getAdminRole(user: User | null): Promise<AdminRoleType | null> {
  if (!user) return null;
  if (user.emailVerified && (user.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL) {
    return 'superadmin';
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) return null;
    const role = snap.data()?.role;
    return role === 'superadmin' ? 'superadmin' : 'moderator';
  } catch {
    return null;
  }
}

/** Checks if the current signed-in user holds server-enforced Admin authority. */
export async function checkIsAdmin(user: User | null): Promise<boolean> {
  return (await getAdminRole(user)) !== null;
}

export async function adminListRoles(): Promise<AdminRoleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(100)));
    const out: AdminRoleRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      out.push({
        uid: String(d.uid || docSnap.id),
        role: d.role === 'superadmin' ? 'superadmin' : 'moderator',
        label: String(d.label || 'Admin'),
      });
    });
    out.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'superadmin' ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function adminUpsertRole(input: {
  uid: string;
  role: AdminRoleType;
  label: string;
}): Promise<void> {
  const uid = input.uid.trim();
  const label = sanitizeAdminLabel(input.label);
  if (!isValidAdminUid(uid)) {
    throw new Error('Enter a valid Firebase UID (letters, numbers, _ or - only).');
  }
  if (!label) {
    throw new Error('Enter a display label for this admin or moderator.');
  }
  const ref = doc(db, 'admins', uid);
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      uid,
      role: input.role === 'superadmin' ? 'superadmin' : 'moderator',
      label,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }
}

export async function adminRemoveRole(uid: string): Promise<void> {
  const clean = uid.trim();
  if (!isValidAdminUid(clean)) {
    throw new Error('Invalid admin UID.');
  }
  try {
    await deleteDoc(doc(db, 'admins', clean));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${clean}`);
  }
}

/** Authenticates an admin using Firebase Auth Email/Password (never hardcoded client secrets). */
export async function signInAdminWithPassword(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new Error('Enter both admin email and password.');
  }
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const ok = await checkIsAdmin(cred.user);
  if (!ok) {
    throw new Error('This account does not have Admin role permissions in /admins.');
  }
  // Ensure bootstrap owner has an explicit /admins/{uid} document for full auditability.
  if (cred.user.emailVerified && (cred.user.email || '').toLowerCase() === BOOTSTRAP_OWNER_EMAIL) {
    const roleRef = doc(db, 'admins', cred.user.uid);
    const snap = await getDoc(roleRef);
    if (!snap.exists()) {
      await setDoc(roleRef, {
        uid: cred.user.uid,
        role: 'superadmin',
        label: 'Owner (Dinkar)',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }
  return cred.user;
}

export async function fetchPlayerBan(uid: string): Promise<PlayerBanRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'bans', uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const rec: PlayerBanRecord = {
      uid: String(d.uid || uid),
      active: Boolean(d.active),
      reason: String(d.reason || 'Suspended by administrator'),
      permanent: Boolean(d.permanent),
      expiresAtMs: Number(d.expiresAtMs) || 0,
      bannedByUid: String(d.bannedByUid || ''),
    };
    return isBanCurrentlyActive(rec) ? rec : null;
  } catch {
    return null;
  }
}

export async function adminListPlayers(): Promise<AdminPlayerRow[]> {
  try {
    const [usersSnap, bansSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(150))),
      getDocs(query(collection(db, 'bans'), limit(150))),
    ]);
    const banMap = new Map<string, PlayerBanRecord>();
    bansSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const ban: PlayerBanRecord = {
        uid: String(d.uid || docSnap.id),
        active: Boolean(d.active),
        reason: String(d.reason || ''),
        permanent: Boolean(d.permanent),
        expiresAtMs: Number(d.expiresAtMs) || 0,
        bannedByUid: String(d.bannedByUid || ''),
      };
      if (isBanCurrentlyActive(ban)) banMap.set(ban.uid, ban);
    });

    const rows: AdminPlayerRow[] = [];
    usersSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const updated = d.updatedAt as { toMillis?: () => number } | undefined;
      const uid = String(d.uid || docSnap.id);
      rows.push({
        uid,
        displayName: String(d.displayName || 'Himalayan Ruler'),
        kingdomName: String(d.kingdomName || 'Rising Towers'),
        allianceJoined: Boolean(d.allianceJoined),
        allianceName: String(d.allianceName || 'None'),
        allianceTag: String(d.allianceTag || ''),
        accountState: String(d.accountState || 'active'),
        castleLevel: Number(d.castleLevel) || 1,
        rulerLevel: Number(d.rulerLevel) || 1,
        totalPower: Number(d.totalPower) || 0,
        updatedAtMs: typeof updated?.toMillis === 'function' ? updated.toMillis() : 0,
        ban: banMap.get(uid) ?? null,
      });
    });
    rows.sort((a, b) => b.totalPower - a.totalPower);
    return rows;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function adminFetchPlayerBackups(uid: string): Promise<UserBackupRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'backups'), limit(20)));
    const out: UserBackupRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const updated = d.updatedAt as { toMillis?: () => number } | undefined;
      out.push({
        uid: String(d.uid || uid),
        backupId: String(d.backupId || docSnap.id),
        displayName: String(d.displayName || 'Himalayan Ruler'),
        accountState:
          d.accountState === 'signed_off' || d.accountState === 'reset' || d.accountState === 'banned'
            ? d.accountState
            : 'active',
        allianceJoined: Boolean(d.allianceJoined),
        allianceName: String(d.allianceName || 'None'),
        allianceTag: String(d.allianceTag || ''),
        kingdomName: String(d.kingdomName || 'Rising Towers'),
        castleLevel: Number(d.castleLevel) || 1,
        rulerLevel: Number(d.rulerLevel) || 1,
        totalPower: Number(d.totalPower) || 0,
        kills: Number(d.kills) || 0,
        troopTotal: Number(d.troopTotal) || 0,
        res: sanitizeResourceBundle(d.res as Partial<ResourceBundle>),
        garrison: (d.garrison as UserBackupRecord['garrison']) || { magar: 0, limbu: 0, thakuri: 0 },
        appVersion: String(d.appVersion || '1.0.0'),
        reason:
          d.reason === 'sign_off' || d.reason === 'manual_backup' || d.reason === 'pre_reset'
            ? d.reason
            : 'auto_sync',
        updatedAtMs: typeof updated?.toMillis === 'function' ? updated.toMillis() : 0,
      });
    });
    out.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/backups`);
  }
}

export async function adminBanPlayer(
  adminUid: string,
  targetUid: string,
  reason: string,
  durationHours: number | 'permanent',
): Promise<void> {
  const safeReason = (reason.trim() || 'Violated kingdom rules.').slice(0, 300);
  const permanent = durationHours === 'permanent';
  const expiresAtMs = permanent ? 0 : Date.now() + Math.max(1, durationHours) * 3600 * 1000;
  try {
    const banRef = doc(db, 'bans', targetUid);
    const existing = await getDoc(banRef);
    await setDoc(banRef, {
      uid: targetUid,
      active: true,
      reason: safeReason,
      permanent,
      expiresAtMs,
      bannedByUid: adminUid,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const userRef = doc(db, 'users', targetUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        accountState: 'banned',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bans/${targetUid}`);
  }
}

export async function adminUnbanPlayer(targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bans', targetUid));
    const userRef = doc(db, 'users', targetUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        accountState: 'active',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `bans/${targetUid}`);
  }
}

export async function adminUpdatePlayerResources(
  targetUid: string,
  res: ResourceBundle,
): Promise<void> {
  const safeRes = sanitizeResourceBundle(res);
  try {
    const saveRef = doc(db, 'users', targetUid, 'saves', 'main');
    const snap = await getDoc(saveRef);
    if (!snap.exists()) {
      throw new Error('Player has no cloud save yet.');
    }
    await updateDoc(saveRef, {
      res: safeRes,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}/saves/main`);
  }
}

export async function adminListAlliances(): Promise<AllianceRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'alliances'), limit(100)));
    const out: AllianceRecord[] = [];
    snap.forEach((dSnap) => {
      const d = dSnap.data() as Record<string, unknown>;
      out.push({
        id: String(d.id || dSnap.id),
        name: String(d.name || ''),
        tag: String(d.tag || ''),
        description: String(d.description || ''),
        leaderUid: String(d.leaderUid || ''),
        memberCap: Number(d.memberCap) || 50,
        memberCount: Number(d.memberCount) || 0,
      });
    });
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'alliances');
  }
}

export async function adminSaveAlliance(input: {
  id?: string;
  name: string;
  tag: string;
  description: string;
  leaderUid: string;
  memberCap: number;
  memberCount?: number;
}): Promise<string> {
  const id = input.id || makeSafeDocId('al', input.tag || input.name);
  const ref = doc(db, 'alliances', id);
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      id,
      name: input.name.trim().slice(0, 64),
      tag: input.tag.trim().toUpperCase().slice(0, 8),
      description: input.description.trim().slice(0, 300),
      leaderUid: input.leaderUid.trim().slice(0, 128),
      memberCap: Math.max(1, Math.min(500, Math.floor(input.memberCap || 50))),
      memberCount: Math.max(
        0,
        Math.min(500, Math.floor(input.memberCount ?? (existing.exists() ? existing.data().memberCount : 0))),
      ),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `alliances/${id}`);
  }
}

export async function adminDeleteAlliance(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'alliances', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `alliances/${id}`);
  }
}

export async function adminListEvents(): Promise<GameEventRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'game_events'), limit(100)));
    const out: GameEventRecord[] = [];
    snap.forEach((dSnap) => {
      const d = dSnap.data() as Record<string, unknown>;
      out.push({
        id: String(d.id || dSnap.id),
        kind: d.kind === 'task' ? 'task' : 'event',
        title: String(d.title || ''),
        description: String(d.description || ''),
        active: Boolean(d.active),
        startsAtMs: Number(d.startsAtMs) || 0,
        endsAtMs: Number(d.endsAtMs) || 0,
        rewards: sanitizeResourceBundle(d.rewards as Partial<ResourceBundle>),
        createdByUid: String(d.createdByUid || ''),
      });
    });
    out.sort((a, b) => b.startsAtMs - a.startsAtMs);
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'game_events');
  }
}

export async function adminSaveEvent(
  adminUid: string,
  input: {
    id?: string;
    kind: 'event' | 'task';
    title: string;
    description: string;
    active: boolean;
    startsAtMs: number;
    endsAtMs: number;
    rewards: ResourceBundle;
  },
): Promise<string> {
  const id = input.id || makeSafeDocId(input.kind, input.title);
  const ref = doc(db, 'game_events', id);
  const start = Math.max(0, Math.floor(input.startsAtMs || Date.now()));
  const end = Math.max(start, Math.floor(input.endsAtMs || start + 7 * 86400 * 1000));
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      id,
      kind: input.kind,
      title: input.title.trim().slice(0, 80),
      description: input.description.trim().slice(0, 400),
      active: Boolean(input.active),
      startsAtMs: start,
      endsAtMs: end,
      rewards: sanitizeResourceBundle(input.rewards),
      createdByUid: existing.exists() ? existing.data().createdByUid : adminUid,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `game_events/${id}`);
  }
}

export async function adminDeleteEvent(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'game_events', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `game_events/${id}`);
  }
}

export async function adminListMail(): Promise<AdminMailRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admin_mail'), limit(100)));
    const out: AdminMailRecord[] = [];
    snap.forEach((dSnap) => {
      const d = dSnap.data() as Record<string, unknown>;
      const created = d.createdAt as { toMillis?: () => number } | undefined;
      out.push({
        id: String(d.id || dSnap.id),
        targetUid: String(d.targetUid || 'all'),
        title: String(d.title || ''),
        body: String(d.body || ''),
        rewards: sanitizeResourceBundle(d.rewards as Partial<ResourceBundle>),
        hasRewards: Boolean(d.hasRewards),
        sentByUid: String(d.sentByUid || ''),
        createdAtMs: typeof created?.toMillis === 'function' ? created.toMillis() : 0,
      });
    });
    out.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_mail');
  }
}

export async function adminSendMail(
  adminUid: string,
  input: {
    targetUid: string;
    title: string;
    body: string;
    rewards: ResourceBundle;
  },
): Promise<string> {
  const id = makeSafeDocId('mail');
  const rewards = sanitizeResourceBundle(input.rewards);
  const targetUid = input.targetUid.trim() || 'all';
  try {
    await setDoc(doc(db, 'admin_mail', id), {
      id,
      targetUid: targetUid.slice(0, 128),
      title: input.title.trim().slice(0, 80),
      body: input.body.trim().slice(0, 600),
      rewards,
      hasRewards: bundleHasAnyReward(rewards),
      sentByUid: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admin_mail/${id}`);
  }
}

export async function adminDeleteMail(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admin_mail', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admin_mail/${id}`);
  }
}

/** Fetches live admin mail visible to this player (broadcast 'all' + direct UID). */
export async function fetchPlayerAdminMail(uid: string): Promise<AdminMailRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'admin_mail'), where('targetUid', 'in', ['all', uid]), limit(50)),
    );
    const out: AdminMailRecord[] = [];
    snap.forEach((dSnap) => {
      const d = dSnap.data() as Record<string, unknown>;
      const created = d.createdAt as { toMillis?: () => number } | undefined;
      out.push({
        id: String(d.id || dSnap.id),
        targetUid: String(d.targetUid || 'all'),
        title: String(d.title || ''),
        body: String(d.body || ''),
        rewards: sanitizeResourceBundle(d.rewards as Partial<ResourceBundle>),
        hasRewards: Boolean(d.hasRewards),
        sentByUid: String(d.sentByUid || ''),
        createdAtMs: typeof created?.toMillis === 'function' ? created.toMillis() : 0,
      });
    });
    out.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return out;
  } catch {
    return [];
  }
}

export async function fetchClaimedRewardIds(uid: string): Promise<Set<string>> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'claimed_rewards'), limit(200)));
    const ids = new Set<string>();
    snap.forEach((d) => ids.add(d.id));
    return ids;
  } catch {
    return new Set();
  }
}

/** Records an immutable single-claim receipt before crediting event/mail rewards. */
export async function recordRewardClaim(
  uid: string,
  rewardId: string,
  kind: 'event' | 'mail',
): Promise<boolean> {
  const ref = doc(db, 'users', uid, 'claimed_rewards', rewardId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) return false;
    await setDoc(ref, {
      uid,
      rewardId,
      kind,
      claimedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}
