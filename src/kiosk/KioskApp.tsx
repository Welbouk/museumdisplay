import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, RotateCcw, Settings, Wifi, WifiOff, X } from 'lucide-react';
import type { Exhibit } from '../types/exhibit';
import { fetchKioskTheme, fetchPublishedExhibits, isFirebaseConfigured } from '../lib/firebase';
import {
  KIOSK_THEMES,
  THEME_LS_KEY,
  getStoredKioskTheme,
  isValidKioskTheme,
  setStoredKioskTheme,
  type KioskThemeId,
} from '../lib/theme';
import {
  getCacheDiagnostics,
  getStoredIdleTimeoutSec,
  readCachedManifest,
  setStoredIdleTimeoutSec,
  syncPublishedExhibits,
  type SyncProgress,
} from '../lib/cache';
import { formatBytes } from '../lib/mediaHygiene';
import { KioskStage } from '../components/KioskStage';
import { DetailDrawer, type DrawerPayload } from '../components/DetailDrawer';

const BACKGROUND_SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const CORNER_GESTURE_TAPS = 5;
const CORNER_GESTURE_WINDOW_MS = 3000;

function formatClockTime(iso: string | null): string {
  if (!iso) return 'Never';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Unknown';
  }
}

export function KioskApp() {
  const [exhibits, setExhibits] = useState<Exhibit[]>([]);
  const [activeExhibitId, setActiveExhibitId] = useState<string>('');
  const [activePageId, setActivePageId] = useState<string>('');
  const [showAllPins, setShowAllPins] = useState<boolean>(false);
  const [drawerPayload, setDrawerPayload] = useState<DrawerPayload | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncSource, setSyncSource] = useState<'firebase' | 'demo' | 'cache'>('cache');
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [idleTimeoutSec, setIdleTimeoutSec] = useState<number>(() => getStoredIdleTimeoutSec(120));
  const [theme, setTheme] = useState<KioskThemeId>(() => getStoredKioskTheme());
  const [isAttractState, setIsAttractState] = useState<boolean>(false);
  const [maintenanceOpen, setMaintenanceOpen] = useState<boolean>(false);
  const [diagnostics, setDiagnostics] = useState<{
    cachedEntries: number;
    estimatedUsageBytes: number | null;
    estimatedQuotaBytes: number | null;
  } | null>(null);

  const activeVideosRef = useRef<Set<HTMLVideoElement>>(new Set());
  const gestureTapsRef = useRef<number[]>([]);
  const idleTimerRef = useRef<number | null>(null);

  const registerVideo = useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    activeVideosRef.current.add(el);
  }, []);

  const pauseAllVideos = useCallback(() => {
    for (const video of activeVideosRef.current) {
      try {
        video.pause();
        video.currentTime = 0;
      } catch {
        // Element may have unmounted
      }
    }
    document.querySelectorAll('video').forEach((v) => {
      try {
        v.pause();
        v.currentTime = 0;
      } catch {
        // Ignore
      }
    });
  }, []);

  const resetKioskView = useCallback(
    (enterAttract = false) => {
      pauseAllVideos();
      setDrawerPayload(null);
      setShowAllPins(false);
      setMaintenanceOpen(false);
      setIsAttractState(enterAttract);
      if (exhibits.length > 0) {
        const first = exhibits[0];
        setActiveExhibitId(first.id);
        setActivePageId(first.pages[0]?.pageId || '');
      }
    },
    [exhibits, pauseAllVideos]
  );

  const runSync = useCallback(async (manual = false) => {
    setSyncing(true);
    if (manual) setSyncNotice(null);

    const [result, remoteTheme] = await Promise.all([
      syncPublishedExhibits(fetchPublishedExhibits, (progress) => {
        setSyncProgress(progress);
      }),
      fetchKioskTheme(),
    ]);

    setTheme(remoteTheme);
    setExhibits(result.manifest.exhibits);
    setLastSyncedAt(result.manifest.syncedAt);
    setSyncSource(result.manifest.source);
    setSyncProgress(result.progress);

    if (result.usedFallback && result.error) {
      setSyncNotice(`Using offline cache (${result.error})`);
    } else if (manual) {
      setSyncNotice(
        `Synced ${result.manifest.exhibits.length} exhibits (${result.progress.cachedAssets}/${result.progress.totalAssets} assets cached).`
      );
    }

    setActiveExhibitId((prevId) => {
      const stillExists = result.manifest.exhibits.some((e) => e.id === prevId);
      if (stillExists) return prevId;
      const first = result.manifest.exhibits[0];
      if (first) {
        setActivePageId(first.pages[0]?.pageId || '');
        return first.id;
      }
      return '';
    });

    setSyncing(false);
  }, []);

  // Hydrate immediately from local cache, then run background sync + 15-minute schedule
  useEffect(() => {
    let mounted = true;
    readCachedManifest().then((cached) => {
      if (!mounted || !cached || cached.exhibits.length === 0) return;
      setExhibits(cached.exhibits);
      setLastSyncedAt(cached.syncedAt);
      setSyncSource('cache');
      setActiveExhibitId(cached.exhibits[0].id);
      setActivePageId(cached.exhibits[0].pages[0]?.pageId || '');
    });

    runSync(false);

    const intervalId = window.setInterval(() => {
      runSync(false);
    }, BACKGROUND_SYNC_INTERVAL_MS);

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, [runSync]);

  // Monitor browser online/offline state
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      runSync(false);
    };
    const handleOffline = () => setIsOnline(false);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_LS_KEY && isValidKioskTheme(e.newValue)) {
        setTheme(e.newValue);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleStorage);
    };
  }, [runSync]);

  // Block accidental context menu / image dragging on kiosk touchscreens
  useEffect(() => {
    const preventContext = (e: MouseEvent) => e.preventDefault();
    const preventDrag = (e: DragEvent) => e.preventDefault();
    window.addEventListener('contextmenu', preventContext);
    window.addEventListener('dragstart', preventDrag);
    return () => {
      window.removeEventListener('contextmenu', preventContext);
      window.removeEventListener('dragstart', preventDrag);
    };
  }, []);

  // Configurable Attract / Idle Reset timer
  useEffect(() => {
    const bumpIdleTimer = () => {
      setIsAttractState(false);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        resetKioskView(true);
      }, idleTimeoutSec * 1000);
    };

    bumpIdleTimer();
    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointermove',
      'touchstart',
      'keydown',
      'wheel',
    ];
    events.forEach((ev) => window.addEventListener(ev, bumpIdleTimer, { passive: true }));

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      events.forEach((ev) => window.removeEventListener(ev, bumpIdleTimer));
    };
  }, [idleTimeoutSec, resetKioskView]);

  // Load cache diagnostics when maintenance modal opens
  useEffect(() => {
    if (!maintenanceOpen) return;
    getCacheDiagnostics().then(setDiagnostics);
  }, [maintenanceOpen, lastSyncedAt]);

  // Hidden 5-tap admin corner gesture
  const handleAdminGestureTap = () => {
    const now = Date.now();
    const recent = gestureTapsRef.current.filter((t) => now - t < CORNER_GESTURE_WINDOW_MS);
    recent.push(now);
    gestureTapsRef.current = recent;
    if (recent.length >= CORNER_GESTURE_TAPS) {
      gestureTapsRef.current = [];
      setMaintenanceOpen(true);
    }
  };

  const activeExhibit = exhibits.find((e) => e.id === activeExhibitId) || exhibits[0] || null;
  const activePage =
    activeExhibit?.pages.find((p) => p.pageId === activePageId) || activeExhibit?.pages[0] || null;

  const handleSelectExhibit = (exhibit: Exhibit) => {
    pauseAllVideos();
    setDrawerPayload(null);
    setActiveExhibitId(exhibit.id);
    setActivePageId(exhibit.pages[0]?.pageId || '');
  };

  const handleNavigatePage = (pageId: string) => {
    if (!activeExhibit) return;
    if (activeExhibit.pages.some((p) => p.pageId === pageId)) {
      pauseAllVideos();
      setDrawerPayload(null);
      setActivePageId(pageId);
    }
  };

  const statusLabel = isOnline
    ? syncSource === 'demo'
      ? `Demo Mode · Cached ${formatClockTime(lastSyncedAt)}`
      : `Online · Cached ${formatClockTime(lastSyncedAt)}`
    : `Offline · Cached ${formatClockTime(lastSyncedAt)}`;

  return (
    <div className="kiosk-shell" data-theme={theme}>
      {/* Top Gallery Bar */}
      <header className="kiosk-topbar">
        <button
          type="button"
          className="kiosk-brand"
          onClick={handleAdminGestureTap}
          title="Dartmouth Museum — The Butterwalk"
        >
          <div className="kiosk-brand-crest" aria-hidden="true">
            DM
          </div>
          <div>
            <div className="kiosk-brand-title">Dartmouth Museum</div>
            <div className="kiosk-brand-sub">The Butterwalk · Duke St</div>
          </div>
        </button>

        <nav className="kiosk-nav-scroll" aria-label="Published exhibits">
          {exhibits.map((exhibit) => (
            <button
              key={exhibit.id}
              type="button"
              className={`kiosk-nav-pill ${activeExhibit?.id === exhibit.id ? 'active' : ''}`}
              aria-current={activeExhibit?.id === exhibit.id ? 'page' : undefined}
              onClick={() => handleSelectExhibit(exhibit)}
            >
              {exhibit.title}
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="kiosk-reset-btn"
          onClick={() => resetKioskView(false)}
          aria-label="Reset display to start"
        >
          <RotateCcw size={18} />
          Reset
        </button>
      </header>

      {/* Multi-Page Tabs if the Active Exhibit Has Multiple Pages */}
      {activeExhibit && activeExhibit.pages.length > 1 ? (
        <div className="kiosk-subnav" role="tablist" aria-label="Exhibit pages">
          {activeExhibit.pages.map((p, idx) => (
            <button
              key={p.pageId}
              type="button"
              role="tab"
              aria-selected={activePage?.pageId === p.pageId}
              className={`kiosk-subnav-btn ${activePage?.pageId === p.pageId ? 'active' : ''}`}
              onClick={() => handleNavigatePage(p.pageId)}
            >
              {idx + 1}. {p.headline || `Page ${idx + 1}`}
            </button>
          ))}
        </div>
      ) : null}

      {/* Main Interactive Stage */}
      <main className="kiosk-main">
        {activeExhibit && activePage ? (
          <KioskStage
            exhibit={activeExhibit}
            page={activePage}
            showAllPins={showAllPins}
            onToggleShowAllPins={() => setShowAllPins((prev) => !prev)}
            onOpenDrawer={(payload) => setDrawerPayload(payload)}
            onNavigatePage={handleNavigatePage}
            onResetKiosk={() => resetKioskView(false)}
            onRegisterVideo={registerVideo}
          />
        ) : (
          <div className="empty-state-box">
            <h1 style={{ fontFamily: 'var(--font-serif)', marginTop: 0 }}>
              {syncing ? 'Loading Dartmouth Museum Exhibits…' : 'No Published Exhibits Available'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {syncing
                ? 'Syncing published gallery content and warming the offline media cache.'
                : 'Publish an exhibit in the Staff CMS (/admin) and sync this kiosk to begin.'}
            </p>
          </div>
        )}
      </main>

      {/* Slide-over Detail Drawer */}
      <DetailDrawer
        payload={drawerPayload}
        onClose={() => {
          pauseAllVideos();
          setDrawerPayload(null);
        }}
        onNavigatePage={handleNavigatePage}
        onRegisterVideo={registerVideo}
      />

      {/* Subtle Offline/Online Cache Status Indicator (5 taps opens Maintenance Overlay) */}
      <button
        type="button"
        className="kiosk-status-pill"
        onClick={handleAdminGestureTap}
        aria-label={`Kiosk sync status: ${statusLabel}. Tap 5 times for staff maintenance.`}
      >
        <span className={`status-dot ${!isOnline ? 'offline' : ''}`} aria-hidden="true" />
        {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
        <span>{syncing ? 'Syncing…' : statusLabel}</span>
      </button>

      {isAttractState ? (
        <div className="attract-badge" aria-live="polite">
          Tap any glowing pin to explore Dartmouth’s history
        </div>
      ) : null}

      {/* Hidden Staff Maintenance Overlay */}
      {maintenanceOpen ? (
        <div
          className="maintenance-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Kiosk Maintenance"
        >
          <div className="maintenance-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Settings size={22} color="var(--brass-bright)" />
                <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)' }}>Kiosk Maintenance</h2>
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setMaintenanceOpen(false)}
                aria-label="Close maintenance panel"
              >
                <X size={22} />
              </button>
            </div>

            <div className="maintenance-grid">
              <div className="maintenance-stat">
                <div className="maintenance-stat-label">Network & Backend</div>
                <div className="maintenance-stat-value">
                  {isOnline ? 'Online' : 'Offline'} ·{' '}
                  {isFirebaseConfigured() ? 'Firebase' : 'Local Demo'}
                </div>
              </div>
              <div className="maintenance-stat">
                <div className="maintenance-stat-label">Last Sync</div>
                <div className="maintenance-stat-value">{formatClockTime(lastSyncedAt)}</div>
              </div>
              <div className="maintenance-stat">
                <div className="maintenance-stat-label">Published Exhibits</div>
                <div className="maintenance-stat-value">{exhibits.length}</div>
              </div>
              <div className="maintenance-stat">
                <div className="maintenance-stat-label">Cached Media Files</div>
                <div className="maintenance-stat-value">
                  {diagnostics ? diagnostics.cachedEntries : syncProgress?.cachedAssets ?? 0}
                  {diagnostics?.estimatedUsageBytes != null
                    ? ` (${formatBytes(diagnostics.estimatedUsageBytes)})`
                    : ''}
                </div>
              </div>
            </div>

            <div className="maintenance-stat">
              <label
                htmlFor="idle-timeout-input"
                className="maintenance-stat-label"
                style={{ display: 'block', marginBottom: 8 }}
              >
                Attract / Idle Reset Timer (seconds, default 120s)
              </label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  id="idle-timeout-input"
                  type="number"
                  min={15}
                  max={3600}
                  value={idleTimeoutSec}
                  onChange={(e) => setIdleTimeoutSec(setStoredIdleTimeoutSec(Number(e.target.value)))}
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                    padding: '10px 12px',
                    fontSize: 16,
                    width: 120,
                  }}
                />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Pauses video, closes drawers, and returns to the first exhibit.
                </span>
              </div>
            </div>

            <div className="maintenance-stat">
              <div className="maintenance-stat-label">Kiosk Colour Theme</div>
              <div className="maintenance-theme-grid">
                {KIOSK_THEMES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`maintenance-theme-btn ${theme === opt.id ? 'active' : ''}`}
                    onClick={() => setTheme(setStoredKioskTheme(opt.id))}
                  >
                    <span>{opt.name}</span>
                    <span className="theme-swatches" aria-hidden="true">
                      <span className="theme-swatch-dot" style={{ background: opt.swatches[1] }} />
                      <span className="theme-swatch-dot" style={{ background: opt.swatches[2] }} />
                      <span className="theme-swatch-dot" style={{ background: opt.swatches[0] }} />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {syncNotice ? (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--brass-soft)',
                  border: '1px solid var(--brass)',
                  fontSize: 14,
                }}
              >
                {syncNotice}
              </div>
            ) : null}

            <div className="maintenance-actions">
              <a
                href="/admin.html"
                className="kiosk-cta-btn secondary"
                style={{ textDecoration: 'none' }}
              >
                Open Staff CMS
              </a>
              <button
                type="button"
                className="kiosk-cta-btn"
                disabled={syncing}
                onClick={() => runSync(true)}
              >
                <RefreshCw size={18} />
                {syncing ? 'Syncing…' : 'Force Sync Now'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
