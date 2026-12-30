import { Capacitor } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { APP_VERSION } from './appUpdates';
import { DashboardState } from './dashboardSystems';
import { SavePayload } from './types';

export type AccountState = 'active' | 'signed_off' | 'reset' | 'banned';
export type BackupReason = 'auto_sync' | 'sign_off' | 'manual_backup' | 'pre_reset';

export interface UserBackupRecord {
  uid: string;
  backupId: string;
  displayName: string;
  accountState: AccountState;
  allianceJoined: boolean;
  allianceName: string;
  allianceTag: string;
  kingdomName: string;
  castleLevel: number;
  rulerLevel: number;
  totalPower: number;
  kills: number;
  troopTotal: number;
  res: { food: number; wood: number; stone: number; gold: number; crystal: number };
  garrison: { magar: number; limbu: number; thakuri: number };
  appVersion: string;
  reason: BackupReason;
  updatedAtMs: number;
}

const LOCAL_BACKUP_KEY = 'emfrw2_local_backup_v1';

/** Deterministically determines whether a player has joined an alliance or not. */
export function deriveAllianceStatus(rawName?: string): {
  allianceJoined: boolean;
  allianceName: string;
  allianceTag: string;
} {
  const cleaned = (rawName || '').trim().slice(0, 64);
  const lower = cleaned.toLowerCase();
  const isUnjoined =
    !cleaned ||
    lower === 'none' ||
    lower === 'no alliance' ||
    lower === 'unaffiliated' ||
    lower === 'solo' ||
    lower === 'not joined';
  if (isUnjoined) {
    return { allianceJoined: false, allianceName: 'None', allianceTag: '' };
  }
  const words = cleaned.split(/\s+/).filter(Boolean);
  const tag =
    words.length >= 2
      ? words.slice(0, 4).map((w) => w[0].toUpperCase()).join('')
      : cleaned.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
  return { allianceJoined: true, allianceName: cleaned, allianceTag: tag.slice(0, 16) };
}

export function writeLocalBackupRecord(record: UserBackupRecord): void {
  try {
    window.localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function readLocalBackupRecord(): UserBackupRecord | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserBackupRecord;
    return parsed && typeof parsed.uid === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Non-fatal fallback to default auth persistence
});
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function onAuthChange(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  if (isNativeAndroidApp()) return null;
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (isNativeAndroidApp()) {
    throw new Error('NATIVE_WEBVIEW_GOOGLE_BLOCKED');
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      msg.includes('popup-blocked') ||
      msg.includes('operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function formatAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('NATIVE_WEBVIEW_GOOGLE_BLOCKED') || msg.includes('disallowed_useragent')) {
    return 'Google blocks OAuth inside Android APK WebViews. Tap "Play on Device" to play & save locally, or open the web link in Chrome for Google Cloud Login.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return 'This domain is not authorized for Google Sign-In in Firebase Console (auth/unauthorized-domain). Tap "Play on Device" to play locally.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || msg.includes('operation-not-supported-in-this-environment')) {
    return 'Google popup login is not supported in this Android/browser view. Tap "Play on Device" to play locally.';
  }
  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'Sign-in window closed before completing login.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return 'Popup blocked by browser. Redirecting to Google Sign-In or allow popups and retry.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Network unavailable. Check your connection or tap "Play on Device".';
  }
  if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
    return 'Sign-in cancelled. Please tap Sign in again.';
  }
  return code
    ? `Could not sign in (${code}). Tap "Play on Device" to play locally.`
    : 'Could not sign in right now. Tap "Play on Device" to play locally.';
}

/** Converts SavePayload into Firestore-safe native maps (avoiding nested arrays like [x, y]). */
function toFirestoreSave(
  uid: string,
  payload: SavePayload,
  dashboard: DashboardState | undefined,
  castleLevel: number,
  isCreate: boolean,
  existingCreatedAt?: unknown,
): Record<string, unknown> {
  const clampStr = (s: string | undefined, max: number, fallback: string) =>
    (s || fallback).slice(0, max);

  const safeWeather =
    payload.weather === 'rain' || payload.weather === 'snow' ? payload.weather : 'clear';

  const base: Record<string, unknown> = {
    uid,
    version: Math.max(1, Math.min(20, Math.floor(payload.version || 4))),
    seed: Math.max(0, Math.floor(payload.seed || 204877)),
    savedAt: Math.max(0, Math.floor(payload.savedAt || Date.now())),
    castleLevel: Math.max(1, Math.min(100, Math.floor(castleLevel || 1))),
    kills: Math.max(0, Math.floor(payload.kills || 0)),
    timeModeIdx: Math.max(0, Math.min(10, Math.floor(payload.timeModeIdx || 0))),
    weather: safeWeather,
    showGrid: !!payload.showGrid,
    res: {
      food: Math.max(0, Math.min(1_000_000_000, Number(payload.res?.food) || 0)),
      wood: Math.max(0, Math.min(1_000_000_000, Number(payload.res?.wood) || 0)),
      stone: Math.max(0, Math.min(1_000_000_000, Number(payload.res?.stone) || 0)),
      gold: Math.max(0, Math.min(1_000_000_000, Number(payload.res?.gold) || 0)),
      crystal: Math.max(0, Math.min(100_000_000, Number(payload.res?.crystal) || 0)),
    },
    garrison: {
      magar: Math.max(0, Math.min(1_000_000, Math.floor(payload.garrison?.magar || 0))),
      limbu: Math.max(0, Math.min(1_000_000, Math.floor(payload.garrison?.limbu || 0))),
      thakuri: Math.max(0, Math.min(1_000_000, Math.floor(payload.garrison?.thakuri || 0))),
    },
    cam: payload.cam || { x: 1024.5, z: 1064.5, yaw: 0.65, pitch: 0.82, dist: 28 },
    buildings: (payload.buildings || []).slice(0, 400),
    troops: (payload.troops || []).slice(0, 300),
    roads: (payload.roads || []).slice(0, 1500).map((p) => ({ x: p[0], y: p[1] })),
    removedRes: (payload.removedRes || []).slice(0, 1500).map((p) => ({ x: p[0], y: p[1] })),
    killedM: (payload.killedM || []).slice(0, 1500),
    removedEnemyCastles: (payload.removedEnemyCastles || []).slice(0, 500),
    kingdom: payload.kingdom || {},
    trainingQueue: (payload.trainingQueue || []).slice(0, 50),
    upgradeJobs: (payload.upgradeJobs || []).slice(0, 50),
    settings: payload.settings || {},
    quests: payload.quests || {},
    worldLandmarks: payload.worldLandmarks || {},
    updatedAt: serverTimestamp(),
  };

  if (dashboard) {
    base.dashboard = {
      ...dashboard,
      profile: {
        ...dashboard.profile,
        rulerName: clampStr(dashboard.profile.rulerName, 64, 'Ruler'),
        allianceName: clampStr(dashboard.profile.allianceName, 64, 'Himalayan Guard'),
        kingdomName: clampStr(dashboard.profile.kingdomName, 64, 'Rising Towers'),
        email: '', // Keep email isolated in /users/{uid}/private/info
      },
    };
  }

  if (isCreate) {
    base.createdAt = serverTimestamp();
  } else if (existingCreatedAt) {
    base.createdAt = existingCreatedAt;
  }

  return base;
}

function fromFirestoreSave(data: Record<string, unknown>): {
  save: SavePayload;
  dashboard: DashboardState | null;
} {
  const unpackPairs = (arr: unknown): Array<[number, number]> => {
    if (!Array.isArray(arr)) return [];
    const out: Array<[number, number]> = [];
    for (const item of arr) {
      if (Array.isArray(item) && item.length >= 2) {
        out.push([Number(item[0]), Number(item[1])]);
      } else if (item && typeof item === 'object' && 'x' in item && 'y' in item) {
        const obj = item as { x: number; y: number };
        out.push([Number(obj.x), Number(obj.y)]);
      }
    }
    return out;
  };

  const save: SavePayload = {
    version: Number(data.version) || 4,
    seed: Number(data.seed) || 204877,
    savedAt: Number(data.savedAt) || Date.now(),
    res: (data.res as SavePayload['res']) || {
      food: 10000,
      wood: 10000,
      stone: 10000,
      gold: 10000,
      crystal: 100,
    },
    kills: Number(data.kills) || 0,
    timeModeIdx: Number(data.timeModeIdx) || 0,
    weather:
      data.weather === 'rain' || data.weather === 'snow' ? data.weather : 'clear',
    showGrid: typeof data.showGrid === 'boolean' ? data.showGrid : true,
    cam: (data.cam as SavePayload['cam']) || {
      x: 1024.5,
      z: 1064.5,
      yaw: 0.65,
      pitch: 0.82,
      dist: 28,
    },
    buildings: Array.isArray(data.buildings) ? (data.buildings as SavePayload['buildings']) : [],
    garrison: data.garrison as SavePayload['garrison'],
    troops: Array.isArray(data.troops) ? (data.troops as SavePayload['troops']) : [],
    roads: unpackPairs(data.roads),
    removedRes: unpackPairs(data.removedRes),
    killedM: Array.isArray(data.killedM) ? (data.killedM as string[]) : [],
    removedEnemyCastles: Array.isArray(data.removedEnemyCastles)
      ? (data.removedEnemyCastles as string[])
      : [],
    kingdom: data.kingdom as SavePayload['kingdom'],
    trainingQueue: Array.isArray(data.trainingQueue)
      ? (data.trainingQueue as SavePayload['trainingQueue'])
      : [],
    upgradeJobs: Array.isArray(data.upgradeJobs)
      ? (data.upgradeJobs as SavePayload['upgradeJobs'])
      : [],
    settings: data.settings as SavePayload['settings'],
    quests: data.quests as SavePayload['quests'],
    worldLandmarks: data.worldLandmarks as SavePayload['worldLandmarks'],
  };

  const dashboard =
    data.dashboard && typeof data.dashboard === 'object'
      ? (data.dashboard as DashboardState)
      : null;

  return { save, dashboard };
}

export async function ensureUserDocs(
  user: User,
  summary: {
    rulerLevel: number;
    castleLevel: number;
    totalPower: number;
    allianceName?: string;
    kingdomName?: string;
    accountState?: AccountState;
  },
): Promise<void> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const displayName = (user.displayName || 'Himalayan Ruler').trim().slice(0, 64) || 'Himalayan Ruler';
  const photoUrl = (user.photoURL || '').slice(0, 512);
  const email = (user.email || '').slice(0, 254);
  const al = deriveAllianceStatus(summary.allianceName);
  const accountState: AccountState =
    summary.accountState === 'signed_off' || summary.accountState === 'reset'
      ? summary.accountState
      : 'active';

  try {
    const profileRef = doc(db, 'users', uid);
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid,
        displayName,
        photoUrl,
        allianceJoined: al.allianceJoined,
        allianceName: al.allianceName,
        allianceTag: al.allianceTag,
        accountState,
        kingdomName: (summary.kingdomName || 'Rising Towers').slice(0, 64),
        rulerLevel: Math.max(1, Math.min(999, Math.floor(summary.rulerLevel || 1))),
        castleLevel: Math.max(1, Math.min(100, Math.floor(summary.castleLevel || 1))),
        totalPower: Math.max(0, Math.min(1_000_000_000, Math.floor(summary.totalPower || 0))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        profileRef,
        {
          displayName,
          photoUrl,
          allianceJoined: al.allianceJoined,
          allianceName: al.allianceName,
          allianceTag: al.allianceTag,
          accountState,
          kingdomName: (summary.kingdomName || 'Rising Towers').slice(0, 64),
          rulerLevel: Math.max(1, Math.min(999, Math.floor(summary.rulerLevel || 1))),
          castleLevel: Math.max(1, Math.min(100, Math.floor(summary.castleLevel || 1))),
          totalPower: Math.max(0, Math.min(1_000_000_000, Math.floor(summary.totalPower || 0))),
          createdAt: snap.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }

  if (email.length >= 3) {
    try {
      const privateRef = doc(db, 'users', uid, 'private', 'info');
      const pSnap = await getDoc(privateRef);
      if (!pSnap.exists()) {
        await setDoc(privateRef, {
          uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          privateRef,
          {
            uid,
            email,
            createdAt: pSnap.data().createdAt,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privatePath);
    }
  }
}

export async function loadCloudKingdom(uid: string): Promise<{
  save: SavePayload | null;
  dashboard: DashboardState | null;
}> {
  const path = `users/${uid}/saves/main`;
  try {
    const ref = doc(db, 'users', uid, 'saves', 'main');
    const snap = await getDoc(ref);
    if (!snap.exists()) return { save: null, dashboard: null };
    return fromFirestoreSave(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCloudKingdom(
  uid: string,
  payload: SavePayload,
  dashboard: DashboardState | undefined,
  castleLevel: number,
): Promise<void> {
  const path = `users/${uid}/saves/main`;
  try {
    const ref = doc(db, 'users', uid, 'saves', 'main');
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, toFirestoreSave(uid, payload, dashboard, castleLevel, true));
    } else {
      await setDoc(
        ref,
        toFirestoreSave(uid, payload, dashboard, castleLevel, false, existing.data().createdAt),
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function writeUserBackup(
  user: User,
  input: {
    displayName?: string;
    accountState: AccountState;
    allianceName?: string;
    kingdomName?: string;
    castleLevel: number;
    rulerLevel: number;
    totalPower: number;
    kills: number;
    res: { food: number; wood: number; stone: number; gold: number; crystal: number };
    garrison: { magar: number; limbu: number; thakuri: number };
    troopTotal?: number;
    reason: BackupReason;
  },
): Promise<UserBackupRecord> {
  const uid = user.uid;
  const al = deriveAllianceStatus(input.allianceName);
  const safeRes = {
    food: Math.max(0, Math.min(1_000_000_000, Number(input.res?.food) || 0)),
    wood: Math.max(0, Math.min(1_000_000_000, Number(input.res?.wood) || 0)),
    stone: Math.max(0, Math.min(1_000_000_000, Number(input.res?.stone) || 0)),
    gold: Math.max(0, Math.min(1_000_000_000, Number(input.res?.gold) || 0)),
    crystal: Math.max(0, Math.min(100_000_000, Number(input.res?.crystal) || 0)),
  };
  const safeGarrison = {
    magar: Math.max(0, Math.min(1_000_000, Math.floor(input.garrison?.magar || 0))),
    limbu: Math.max(0, Math.min(1_000_000, Math.floor(input.garrison?.limbu || 0))),
    thakuri: Math.max(0, Math.min(1_000_000, Math.floor(input.garrison?.thakuri || 0))),
  };
  const garrisonSum = safeGarrison.magar + safeGarrison.limbu + safeGarrison.thakuri;
  const safeDisplayName =
    (input.displayName || user.displayName || 'Himalayan Ruler').trim().slice(0, 64) || 'Himalayan Ruler';
  const safeKingdomName = (input.kingdomName || 'Rising Towers').trim().slice(0, 64) || 'Rising Towers';
  const safeVersion = (APP_VERSION || '1.0.0').slice(0, 32);
  const safeCastle = Math.max(1, Math.min(100, Math.floor(input.castleLevel || 1)));
  const safeRuler = Math.max(1, Math.min(999, Math.floor(input.rulerLevel || 1)));
  const safePower = Math.max(0, Math.min(1_000_000_000, Math.floor(input.totalPower || 0)));
  const safeKills = Math.max(0, Math.min(100_000_000, Math.floor(input.kills || 0)));
  const safeTroopTotal = Math.max(
    garrisonSum,
    Math.min(10_000_000, Math.floor(input.troopTotal || garrisonSum)),
  );
  const nowMs = Date.now();

  const buildPayload = (backupId: string, isCreate: boolean, existingCreatedAt?: unknown) => ({
    uid,
    backupId,
    displayName: safeDisplayName,
    accountState: input.accountState,
    allianceJoined: al.allianceJoined,
    allianceName: al.allianceName,
    allianceTag: al.allianceTag,
    kingdomName: safeKingdomName,
    castleLevel: safeCastle,
    rulerLevel: safeRuler,
    totalPower: safePower,
    kills: safeKills,
    troopTotal: safeTroopTotal,
    res: safeRes,
    garrison: safeGarrison,
    appVersion: safeVersion,
    reason: input.reason,
    createdAt: isCreate ? serverTimestamp() : existingCreatedAt,
    updatedAt: serverTimestamp(),
  });

  const latestPath = `users/${uid}/backups/latest`;
  try {
    const latestRef = doc(db, 'users', uid, 'backups', 'latest');
    const existing = await getDoc(latestRef);
    if (!existing.exists()) {
      await setDoc(latestRef, buildPayload('latest', true));
    } else {
      await setDoc(latestRef, buildPayload('latest', false, existing.data().createdAt));
    }

    // Create an immutable point-in-time snapshot on critical lifecycle events
    if (input.reason === 'sign_off' || input.reason === 'manual_backup' || input.reason === 'pre_reset') {
      const snapId = `snap_${nowMs}`;
      const snapRef = doc(db, 'users', uid, 'backups', snapId);
      await setDoc(snapRef, buildPayload(snapId, true));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, latestPath);
  }

  const record: UserBackupRecord = {
    uid,
    backupId: 'latest',
    displayName: safeDisplayName,
    accountState: input.accountState,
    allianceJoined: al.allianceJoined,
    allianceName: al.allianceName,
    allianceTag: al.allianceTag,
    kingdomName: safeKingdomName,
    castleLevel: safeCastle,
    rulerLevel: safeRuler,
    totalPower: safePower,
    kills: safeKills,
    troopTotal: safeTroopTotal,
    res: safeRes,
    garrison: safeGarrison,
    appVersion: safeVersion,
    reason: input.reason,
    updatedAtMs: nowMs,
  };
  writeLocalBackupRecord(record);
  return record;
}

export async function loadLatestUserBackup(uid: string): Promise<UserBackupRecord | null> {
  const path = `users/${uid}/backups/latest`;
  try {
    const ref = doc(db, 'users', uid, 'backups', 'latest');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const updated = d.updatedAt as { toMillis?: () => number } | undefined;
    return {
      uid: String(d.uid || uid),
      backupId: String(d.backupId || 'latest'),
      displayName: String(d.displayName || 'Himalayan Ruler'),
      accountState:
        d.accountState === 'signed_off' || d.accountState === 'reset' ? d.accountState : 'active',
      allianceJoined: Boolean(d.allianceJoined),
      allianceName: String(d.allianceName || 'None'),
      allianceTag: String(d.allianceTag || ''),
      kingdomName: String(d.kingdomName || 'Rising Towers'),
      castleLevel: Number(d.castleLevel) || 1,
      rulerLevel: Number(d.rulerLevel) || 1,
      totalPower: Number(d.totalPower) || 0,
      kills: Number(d.kills) || 0,
      troopTotal: Number(d.troopTotal) || 0,
      res: (d.res as UserBackupRecord['res']) || {
        food: 0,
        wood: 0,
        stone: 0,
        gold: 0,
        crystal: 0,
      },
      garrison: (d.garrison as UserBackupRecord['garrison']) || {
        magar: 0,
        limbu: 0,
        thakuri: 0,
      },
      appVersion: String(d.appVersion || APP_VERSION),
      reason:
        d.reason === 'sign_off' || d.reason === 'manual_backup' || d.reason === 'pre_reset'
          ? d.reason
          : 'auto_sync',
      updatedAtMs: typeof updated?.toMillis === 'function' ? updated.toMillis() : Date.now(),
    };
  } catch {
    return readLocalBackupRecord();
  }
}

export async function deleteCloudKingdom(uid: string): Promise<void> {
  const path = `users/${uid}/saves/main`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'saves', 'main'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
