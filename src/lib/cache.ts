import { SCHEMA_VERSION, type Exhibit } from '../types/exhibit';

export const MEDIA_CACHE_NAME = 'dartmouth-museum-media-v1';
export const MANIFEST_LS_KEY = 'dartmouth_museum_manifest_v1';
export const IDLE_TIMEOUT_LS_KEY = 'dartmouth_museum_idle_sec_v1';
export const IDB_NAME = 'dartmouth-museum-kiosk-db';
export const IDB_STORE = 'kv';
export const IDB_MANIFEST_KEY = 'published_manifest';

export interface CachedManifest {
  schemaVersion: typeof SCHEMA_VERSION;
  syncedAt: string;
  source: 'firebase' | 'demo' | 'cache';
  exhibits: Exhibit[];
  cachedAssetUrls: string[];
}

export interface SyncProgress {
  totalAssets: number;
  cachedAssets: number;
  failedAssets: number;
}

export interface SyncResult {
  manifest: CachedManifest;
  progress: SyncProgress;
  usedFallback: boolean;
  error?: string;
}

function openKioskDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openKioskDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openKioskDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readCachedManifest(): Promise<CachedManifest | null> {
  const fromIdb = await idbGet<CachedManifest>(IDB_MANIFEST_KEY);
  if (fromIdb && Array.isArray(fromIdb.exhibits)) {
    return fromIdb;
  }

  try {
    const raw = localStorage.getItem(MANIFEST_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedManifest;
    if (parsed && Array.isArray(parsed.exhibits)) {
      return parsed;
    }
  } catch {
    // Ignore corrupted storage
  }
  return null;
}

export async function writeCachedManifest(manifest: CachedManifest): Promise<void> {
  await idbSet(IDB_MANIFEST_KEY, manifest);
  try {
    localStorage.setItem(MANIFEST_LS_KEY, JSON.stringify(manifest));
  } catch {
    // localStorage quota may be tighter than IndexedDB; IDB remains authoritative
  }
}

export function collectExhibitAssetUrls(exhibits: Exhibit[]): string[] {
  const urls = new Set<string>();
  for (const exhibit of exhibits) {
    for (const asset of Object.values(exhibit.media)) {
      if (asset.url && !asset.url.startsWith('data:')) {
        urls.add(asset.url);
      }
      if (asset.captionsUrl && !asset.captionsUrl.startsWith('data:')) {
        urls.add(asset.captionsUrl);
      }
    }
  }
  return Array.from(urls);
}

/**
 * Pre-caches all exhibit images, videos, and VTT captions into the Cache Storage API
 * and prunes orphaned entries no longer referenced by any published exhibit.
 */
export async function preCacheExhibitAssets(
  exhibits: Exhibit[],
  onProgress?: (progress: SyncProgress) => void
): Promise<{ cachedUrls: string[]; progress: SyncProgress }> {
  const urls = collectExhibitAssetUrls(exhibits);
  const progress: SyncProgress = {
    totalAssets: urls.length,
    cachedAssets: 0,
    failedAssets: 0,
  };
  onProgress?.({ ...progress });

  if (typeof caches === 'undefined' || urls.length === 0) {
    return { cachedUrls: [], progress };
  }

  const cache = await caches.open(MEDIA_CACHE_NAME);
  const cachedUrls: string[] = [];

  for (const url of urls) {
    try {
      const existing = await cache.match(url);
      if (existing && existing.ok) {
        cachedUrls.push(url);
        progress.cachedAssets += 1;
        onProgress?.({ ...progress });
        continue;
      }

      const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (response.ok) {
        await cache.put(url, response.clone());
        cachedUrls.push(url);
        progress.cachedAssets += 1;
      } else {
        progress.failedAssets += 1;
      }
    } catch {
      progress.failedAssets += 1;
    }
    onProgress?.({ ...progress });
  }

  // Prune stale assets no longer referenced by the current published manifest
  try {
    const activeSet = new Set(urls.map((u) => new URL(u, window.location.origin).href));
    const existingKeys = await cache.keys();
    for (const req of existingKeys) {
      if (!activeSet.has(req.url)) {
        await cache.delete(req);
      }
    }
  } catch {
    // Non-fatal cleanup error
  }

  return { cachedUrls, progress };
}

/**
 * Resolves a media URL from Cache Storage first (returning a Blob URL for seamless offline playback),
 * falling back to the original network/data URL if not in Cache Storage.
 */
export async function resolveCachedMediaUrl(url: string): Promise<{
  resolvedUrl: string;
  fromCache: boolean;
  revoke?: () => void;
}> {
  if (!url || url.startsWith('data:') || url.startsWith('blob:') || typeof caches === 'undefined') {
    return { resolvedUrl: url, fromCache: url.startsWith('data:') };
  }

  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const match = await cache.match(url);
    if (match && match.ok) {
      const blob = await match.blob();
      const objectUrl = URL.createObjectURL(blob);
      return {
        resolvedUrl: objectUrl,
        fromCache: true,
        revoke: () => URL.revokeObjectURL(objectUrl),
      };
    }
  } catch {
    // Fall back to direct URL
  }

  return { resolvedUrl: url, fromCache: false };
}

/**
 * Fetches fresh published exhibits, updates the local manifest & Cache Storage,
 * and falls back seamlessly to the last cached manifest when offline or unreachable.
 */
export async function syncPublishedExhibits(
  fetcher: () => Promise<{ exhibits: Exhibit[]; source: 'firebase' | 'demo' }>,
  onProgress?: (progress: SyncProgress) => void
): Promise<SyncResult> {
  const existing = await readCachedManifest();

  try {
    const { exhibits, source } = await fetcher();
    const published = exhibits
      .filter((e) => e.status === 'published')
      .sort((a, b) => a.order - b.order);

    const { cachedUrls, progress } = await preCacheExhibitAssets(published, onProgress);

    const manifest: CachedManifest = {
      schemaVersion: SCHEMA_VERSION,
      syncedAt: new Date().toISOString(),
      source,
      exhibits: published,
      cachedAssetUrls: cachedUrls,
    };
    await writeCachedManifest(manifest);

    return {
      manifest,
      progress,
      usedFallback: false,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach server.';
    if (existing) {
      return {
        manifest: { ...existing, source: 'cache' },
        progress: {
          totalAssets: existing.cachedAssetUrls.length,
          cachedAssets: existing.cachedAssetUrls.length,
          failedAssets: 0,
        },
        usedFallback: true,
        error: message,
      };
    }

    return {
      manifest: {
        schemaVersion: SCHEMA_VERSION,
        syncedAt: new Date().toISOString(),
        source: 'cache',
        exhibits: [],
        cachedAssetUrls: [],
      },
      progress: { totalAssets: 0, cachedAssets: 0, failedAssets: 0 },
      usedFallback: true,
      error: message,
    };
  }
}

export async function getCacheDiagnostics(): Promise<{
  cachedEntries: number;
  estimatedUsageBytes: number | null;
  estimatedQuotaBytes: number | null;
}> {
  let cachedEntries = 0;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MEDIA_CACHE_NAME);
      cachedEntries = (await cache.keys()).length;
    } catch {
      cachedEntries = 0;
    }
  }

  let estimatedUsageBytes: number | null = null;
  let estimatedQuotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      estimatedUsageBytes = est.usage ?? null;
      estimatedQuotaBytes = est.quota ?? null;
    } catch {
      // Optional browser API
    }
  }

  return { cachedEntries, estimatedUsageBytes, estimatedQuotaBytes };
}

export function getStoredIdleTimeoutSec(defaultSec = 120): number {
  try {
    const raw = localStorage.getItem(IDLE_TIMEOUT_LS_KEY);
    if (!raw) return defaultSec;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 3600) {
      return Math.round(parsed);
    }
  } catch {
    // Ignore
  }
  return defaultSec;
}

export function setStoredIdleTimeoutSec(seconds: number): number {
  const clamped = Math.round(Math.min(3600, Math.max(15, seconds)));
  try {
    localStorage.setItem(IDLE_TIMEOUT_LS_KEY, String(clamped));
  } catch {
    // Ignore
  }
  return clamped;
}
