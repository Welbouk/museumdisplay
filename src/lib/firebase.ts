import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  connectAuthEmulator,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  connectFirestoreEmulator,
  type Firestore,
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  connectStorageEmulator,
  type FirebaseStorage,
} from 'firebase/storage';
import {
  SCHEMA_VERSION,
  extractDocumentPayload,
  generateId,
  normalizeExhibit,
  slugify,
  type Exhibit,
  type ExhibitRevision,
  type StaffUser,
  type UserRole,
} from '../types/exhibit';
import { SEED_EXHIBITS } from '../data/seedExhibits';
import {
  DEFAULT_KIOSK_THEME,
  getStoredKioskTheme,
  isValidKioskTheme,
  setStoredKioskTheme,
  type KioskThemeId,
} from './theme';

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  useEmulators?: boolean;
}

declare global {
  interface Window {
    __DARTMOUTH_FIREBASE_CONFIG__?: Partial<FirebaseRuntimeConfig> | null;
  }
}

export function resolveFirebaseConfig(): FirebaseRuntimeConfig | null {
  const runtime = typeof window !== 'undefined' ? window.__DARTMOUTH_FIREBASE_CONFIG__ : null;
  const env = import.meta.env;

  const apiKey = (runtime?.apiKey || env.VITE_FIREBASE_API_KEY || '').trim();
  const authDomain = (runtime?.authDomain || env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
  const projectId = (runtime?.projectId || env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const storageBucket = (runtime?.storageBucket || env.VITE_FIREBASE_STORAGE_BUCKET || '').trim();
  const messagingSenderId = (
    runtime?.messagingSenderId ||
    env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    ''
  ).trim();
  const appId = (runtime?.appId || env.VITE_FIREBASE_APP_ID || '').trim();
  const useEmulators =
    runtime?.useEmulators === true || String(env.VITE_USE_EMULATORS).toLowerCase() === 'true';

  if (!apiKey || !projectId) {
    return null;
  }

  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: storageBucket || `${projectId}.appspot.com`,
    messagingSenderId,
    appId,
    useEmulators,
  };
}

export function isFirebaseConfigured(): boolean {
  return resolveFirebaseConfig() !== null;
}

interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
}

let cachedServices: FirebaseServices | null = null;
let emulatorsConnected = false;

export function getFirebaseServices(): FirebaseServices | null {
  const config = resolveFirebaseConfig();
  if (!config) return null;

  if (cachedServices) return cachedServices;

  const existing = getApps();
  const app = existing.length > 0 ? existing[0] : initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = getStorage(app);

  if (config.useEmulators && !emulatorsConnected) {
    emulatorsConnected = true;
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  }

  cachedServices = { app, auth, db, storage };
  return cachedServices;
}

// ============================================================================
// Local Demo Mode Store (used automatically when Firebase credentials are unset)
// ============================================================================

const DEMO_EXHIBITS_KEY = 'dartmouth_museum_demo_exhibits_v1';
const DEMO_REVISIONS_KEY = 'dartmouth_museum_demo_revisions_v1';
const DEMO_USERS_KEY = 'dartmouth_museum_demo_users_v1';

function readDemoExhibits(): Exhibit[] {
  try {
    const raw = localStorage.getItem(DEMO_EXHIBITS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Exhibit[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((e) => normalizeExhibit(e.id, e as unknown as Record<string, unknown>));
      }
    }
  } catch {
    // Fall back to seed data
  }
  const seeded = structuredClone(SEED_EXHIBITS);
  try {
    localStorage.setItem(DEMO_EXHIBITS_KEY, JSON.stringify(seeded));
  } catch {
    // Ignore
  }
  return seeded;
}

function writeDemoExhibits(exhibits: Exhibit[]): void {
  try {
    localStorage.setItem(DEMO_EXHIBITS_KEY, JSON.stringify(exhibits));
  } catch {
    // Ignore
  }
}

function readDemoRevisionsMap(): Record<string, ExhibitRevision[]> {
  try {
    const raw = localStorage.getItem(DEMO_REVISIONS_KEY);
    if (raw) {
      return JSON.parse(raw) as Record<string, ExhibitRevision[]>;
    }
  } catch {
    // Ignore
  }
  return {};
}

function writeDemoRevisionsMap(map: Record<string, ExhibitRevision[]>): void {
  try {
    localStorage.setItem(DEMO_REVISIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

function readDemoUsers(): StaffUser[] {
  try {
    const raw = localStorage.getItem(DEMO_USERS_KEY);
    if (raw) return JSON.parse(raw) as StaffUser[];
  } catch {
    // Ignore
  }
  const initial: StaffUser[] = [
    {
      uid: 'demo-admin',
      email: 'curator@dartmouthmuseum.org',
      displayName: 'Lead Curator (Demo)',
      role: 'admin',
      updatedAt: new Date().toISOString(),
    },
    {
      uid: 'demo-editor',
      email: 'editor@dartmouthmuseum.org',
      displayName: 'Gallery Editor (Demo)',
      role: 'editor',
      updatedAt: new Date().toISOString(),
    },
    {
      uid: 'demo-contributor',
      email: 'volunteer@dartmouthmuseum.org',
      displayName: 'Archive Volunteer (Demo)',
      role: 'contributor',
      updatedAt: new Date().toISOString(),
    },
  ];
  try {
    localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(initial));
  } catch {
    // Ignore
  }
  return initial;
}

function writeDemoUsers(users: StaffUser[]): void {
  try {
    localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignore
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode local media file.'));
    reader.readAsDataURL(blob);
  });
}

// ============================================================================
// Authentication & Roles
// ============================================================================

export async function signInStaff(email: string, password: string): Promise<User> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured. Use Local Demo Mode or inject firebase-config.js.');
  }
  const cred = await signInWithEmailAndPassword(services.auth, email, password);
  return cred.user;
}

export async function signOutStaff(): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  await signOut(services.auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  const services = getFirebaseServices();
  if (!services) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(services.auth, callback);
}

export async function fetchUserRole(uid: string): Promise<UserRole | null> {
  const services = getFirebaseServices();
  if (!services) return null;
  const snap = await getDoc(doc(services.db, 'users', uid));
  if (!snap.exists()) return null;
  const role = snap.data()?.role;
  if (role === 'contributor' || role === 'editor' || role === 'admin') {
    return role;
  }
  return null;
}

export async function fetchStaffUsers(): Promise<StaffUser[]> {
  const services = getFirebaseServices();
  if (!services) {
    return readDemoUsers();
  }
  const snap = await getDocs(collection(services.db, 'users'));
  return snap.docs.map((d) => {
    const data = d.data();
    const role: UserRole =
      data.role === 'admin' || data.role === 'editor' || data.role === 'contributor'
        ? data.role
        : 'contributor';
    return {
      uid: d.id,
      email: typeof data.email === 'string' ? data.email : '',
      displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
      role,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    };
  });
}

export async function upsertStaffUserRole(user: StaffUser): Promise<void> {
  const services = getFirebaseServices();
  const payload = {
    email: user.email.trim(),
    displayName: user.displayName?.trim() || '',
    role: user.role,
    updatedAt: new Date().toISOString(),
  };

  if (!services) {
    const users = readDemoUsers();
    const idx = users.findIndex((u) => u.uid === user.uid);
    const updated: StaffUser = { uid: user.uid, ...payload };
    if (idx >= 0) users[idx] = updated;
    else users.push(updated);
    writeDemoUsers(users);
    return;
  }

  await setDoc(doc(services.db, 'users', user.uid.trim()), payload, { merge: true });
}

export async function deleteStaffUserRole(uid: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) {
    const users = readDemoUsers().filter((u) => u.uid !== uid);
    writeDemoUsers(users);
    return;
  }
  await deleteDoc(doc(services.db, 'users', uid));
}

// ============================================================================
// Exhibits CRUD & Revision Snapshots
// ============================================================================

export async function fetchPublishedExhibits(): Promise<{
  exhibits: Exhibit[];
  source: 'firebase' | 'demo';
}> {
  const services = getFirebaseServices();
  if (!services) {
    const demo = readDemoExhibits()
      .filter((e) => e.status === 'published')
      .sort((a, b) => a.order - b.order);
    return { exhibits: demo, source: 'demo' };
  }

  const q = query(
    collection(services.db, 'exhibits'),
    where('status', '==', 'published'),
    orderBy('order', 'asc')
  );
  const snap = await getDocs(q);
  const exhibits = snap.docs
    .map((d) => normalizeExhibit(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => a.order - b.order);

  return { exhibits, source: 'firebase' };
}

export async function fetchAllExhibits(): Promise<Exhibit[]> {
  const services = getFirebaseServices();
  if (!services) {
    return readDemoExhibits().sort((a, b) => a.order - b.order);
  }

  const snap = await getDocs(collection(services.db, 'exhibits'));
  return snap.docs
    .map((d) => normalizeExhibit(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => a.order - b.order);
}

export async function saveExhibit(
  exhibit: Exhibit,
  savedBy: string,
  revisionNote = 'Saved changes',
  incrementVersion = true
): Promise<Exhibit> {
  const now = new Date().toISOString();
  const nextVersion = incrementVersion ? Math.max(1, exhibit.version + 1) : Math.max(1, exhibit.version);

  const updated: Exhibit = {
    ...exhibit,
    schemaVersion: SCHEMA_VERSION,
    slug: slugify(exhibit.slug || exhibit.title),
    updatedAt: now,
    updatedBy: savedBy,
    publishedAt:
      exhibit.status === 'published' ? exhibit.publishedAt || now : exhibit.publishedAt,
    version: nextVersion,
  };

  const docPayload = extractDocumentPayload(updated);
  const revId = `v${String(updated.version).padStart(4, '0')}-${Date.now().toString(36)}`;
  const revision: ExhibitRevision = {
    revId,
    version: updated.version,
    savedAt: now,
    savedBy,
    note: revisionNote,
    snapshot: docPayload,
  };

  const services = getFirebaseServices();
  if (!services) {
    const all = readDemoExhibits();
    const idx = all.findIndex((e) => e.id === updated.id);
    if (idx >= 0) all[idx] = updated;
    else all.push(updated);
    writeDemoExhibits(all);

    const revMap = readDemoRevisionsMap();
    const list = revMap[updated.id] || [];
    list.unshift(revision);
    revMap[updated.id] = list.slice(0, 30);
    writeDemoRevisionsMap(revMap);
    return updated;
  }

  await setDoc(doc(services.db, 'exhibits', updated.id), docPayload);
  await setDoc(doc(services.db, 'exhibits', updated.id, 'revisions', revId), {
    version: revision.version,
    savedAt: revision.savedAt,
    savedBy: revision.savedBy,
    note: revision.note,
    snapshot: revision.snapshot,
  });

  return updated;
}

export async function duplicateExhibit(source: Exhibit, createdBy: string): Promise<Exhibit> {
  const now = new Date().toISOString();
  const clone: Exhibit = {
    ...structuredClone(source),
    id: generateId('exhibit'),
    title: `${source.title} (Copy)`,
    slug: `${slugify(source.slug)}-copy-${Date.now().toString(36).slice(-3)}`,
    status: 'draft',
    order: source.order + 1,
    updatedAt: now,
    updatedBy: createdBy,
    publishedAt: null,
    version: 1,
  };
  return saveExhibit(clone, createdBy, `Duplicated from "${source.title}" (v${source.version})`, false);
}

export async function deleteExhibit(exhibitId: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) {
    writeDemoExhibits(readDemoExhibits().filter((e) => e.id !== exhibitId));
    const revMap = readDemoRevisionsMap();
    delete revMap[exhibitId];
    writeDemoRevisionsMap(revMap);
    return;
  }

  // Delete revisions subcollection documents first, then parent exhibit doc
  const revSnap = await getDocs(collection(services.db, 'exhibits', exhibitId, 'revisions'));
  for (const revDoc of revSnap.docs) {
    await deleteDoc(revDoc.ref);
  }
  await deleteDoc(doc(services.db, 'exhibits', exhibitId));
}

export async function fetchExhibitRevisions(exhibitId: string): Promise<ExhibitRevision[]> {
  const services = getFirebaseServices();
  if (!services) {
    const revMap = readDemoRevisionsMap();
    return (revMap[exhibitId] || []).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  const snap = await getDocs(collection(services.db, 'exhibits', exhibitId, 'revisions'));
  return snap.docs
    .map((d) => {
      const data = d.data();
      const normalized = normalizeExhibit(
        exhibitId,
        (data.snapshot ?? {}) as Record<string, unknown>
      );
      return {
        revId: d.id,
        version: typeof data.version === 'number' ? data.version : normalized.version,
        savedAt: typeof data.savedAt === 'string' ? data.savedAt : normalized.updatedAt,
        savedBy: typeof data.savedBy === 'string' ? data.savedBy : 'unknown',
        note: typeof data.note === 'string' ? data.note : '',
        snapshot: extractDocumentPayload(normalized),
      };
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function rollbackExhibitToRevision(
  current: Exhibit,
  revision: ExhibitRevision,
  rolledBackBy: string
): Promise<Exhibit> {
  const restored: Exhibit = {
    ...structuredClone(revision.snapshot),
    id: current.id,
    version: current.version,
  };
  return saveExhibit(
    restored,
    rolledBackBy,
    `Rolled back to v${revision.version} (${revision.savedAt.slice(0, 16).replace('T', ' ')})`,
    true
  );
}

// ============================================================================
// Storage Media Uploads
// ============================================================================

export async function uploadExhibitMedia(
  exhibitId: string,
  fileName: string,
  blob: Blob,
  mimeType: string
): Promise<{ url: string; storagePath: string }> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `media/${exhibitId}/${Date.now()}-${safeName}`;
  const services = getFirebaseServices();

  if (!services) {
    // In Local Demo Mode without Firebase Storage, store smaller files as Data URLs
    // and larger local files as session Object URLs so the editor remains interactive
    const url =
      blob.size <= 3 * 1024 * 1024 ? await blobToDataUrl(blob) : URL.createObjectURL(blob);
    return { url, storagePath };
  }

  const fileRef = ref(services.storage, storagePath);
  await uploadBytes(fileRef, blob, {
    contentType: mimeType,
    cacheControl: 'public, max-age=31536000, immutable',
  });
  const url = await getDownloadURL(fileRef);
  return { url, storagePath };
}

export async function deleteStorageFile(storagePath: string): Promise<void> {
  if (!storagePath || storagePath.startsWith('demo/')) return;
  const services = getFirebaseServices();
  if (!services) return;
  try {
    await deleteObject(ref(services.storage, storagePath));
  } catch {
    // File may already have been deleted or referenced elsewhere
  }
}

// ============================================================================
// Global Kiosk Display Settings (Theme)
// ============================================================================

export async function fetchKioskTheme(): Promise<KioskThemeId> {
  const services = getFirebaseServices();
  if (!services) {
    return getStoredKioskTheme();
  }
  try {
    const snap = await getDoc(doc(services.db, 'settings', 'kiosk'));
    if (snap.exists()) {
      const theme = snap.data()?.theme;
      if (isValidKioskTheme(theme)) {
        setStoredKioskTheme(theme);
        return theme;
      }
    }
  } catch {
    // Fall back to cached local theme when offline
  }
  return getStoredKioskTheme() || DEFAULT_KIOSK_THEME;
}

export async function saveKioskTheme(theme: KioskThemeId, updatedBy: string): Promise<KioskThemeId> {
  const valid = setStoredKioskTheme(theme);
  const services = getFirebaseServices();
  if (!services) {
    return valid;
  }
  await setDoc(
    doc(services.db, 'settings', 'kiosk'),
    {
      theme: valid,
      updatedAt: new Date().toISOString(),
      updatedBy,
    },
    { merge: true }
  );
  return valid;
}
