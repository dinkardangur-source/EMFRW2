import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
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
import { DashboardState } from './dashboardSystems';
import { SavePayload } from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user')) return 'Sign-in window closed before completing login.';
  if (msg.includes('popup-blocked')) return 'Popup blocked by browser. Allow popups for this site and retry.';
  if (msg.includes('network-request-failed')) return 'Network unavailable. Check your connection and try again.';
  if (msg.includes('cancelled-popup-request')) return 'Sign-in cancelled. Please click Sign in again.';
  return 'Could not sign in right now. Please try again.';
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
  summary: { rulerLevel: number; castleLevel: number; totalPower: number; allianceName?: string; kingdomName?: string },
): Promise<void> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const displayName = (user.displayName || 'Himalayan Ruler').trim().slice(0, 64) || 'Himalayan Ruler';
  const photoUrl = (user.photoURL || '').slice(0, 512);
  const email = (user.email || '').slice(0, 254);

  try {
    const profileRef = doc(db, 'users', uid);
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid,
        displayName,
        photoUrl,
        allianceName: (summary.allianceName || 'Himalayan Guard').slice(0, 64),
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
          allianceName: (summary.allianceName || 'Himalayan Guard').slice(0, 64),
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

export async function deleteCloudKingdom(uid: string): Promise<void> {
  const path = `users/${uid}/saves/main`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'saves', 'main'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
