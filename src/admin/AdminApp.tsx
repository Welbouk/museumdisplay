import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  History,
  Image as ImageIcon,
  Layers,
  LogOut,
  MapPin,
  Monitor,
  Palette,
  Plus,
  Save,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  canRoleDeleteExhibit,
  canRoleEditExhibit,
  canRoleManageUsers,
  canRoleTransitionStatus,
  createEmptyExhibit,
  createEmptyPage,
  generateId,
  slugify,
  validateExhibitForStatus,
  type ButtonAction,
  type Exhibit,
  type ExhibitPage,
  type ExhibitRevision,
  type ExhibitStatus,
  type PageButton,
  type PageLayout,
  type UserRole,
  type ValidationIssue,
} from '../types/exhibit';
import {
  deleteExhibit,
  duplicateExhibit,
  fetchAllExhibits,
  fetchExhibitRevisions,
  fetchKioskTheme,
  fetchUserRole,
  isFirebaseConfigured,
  rollbackExhibitToRevision,
  saveExhibit,
  saveKioskTheme,
  signInStaff,
  signOutStaff,
  subscribeAuthState,
} from '../lib/firebase';
import { getStoredKioskTheme, type KioskThemeId } from '../lib/theme';
import { downloadExhibitArchiveZip } from '../lib/archive';
import { HotspotEditor } from './components/HotspotEditor';
import { MediaManager } from './components/MediaManager';
import { RevisionHistoryPanel } from './components/RevisionHistoryPanel';
import { UserRolesPanel } from './components/UserRolesPanel';
import { LivePreviewModal } from './components/LivePreviewModal';
import { ThemeSettingsModal } from './components/ThemeSettingsModal';

type EditorTab = 'details' | 'hotspots' | 'media';

interface ActiveStaffSession {
  uid: string;
  email: string;
  role: UserRole;
  isDemo: boolean;
}

export function AdminApp() {
  const firebaseReady = isFirebaseConfigured();

  const [session, setSession] = useState<ActiveStaffSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(firebaseReady);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [exhibits, setExhibits] = useState<Exhibit[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Exhibit | null>(null);
  const [activePageId, setActivePageId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<EditorTab>('details');
  const [statusFilter, setStatusFilter] = useState<'all' | ExhibitStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [revisionNote, setRevisionNote] = useState('');
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<ExhibitRevision[]>([]);
  const [revisionsLoading, setRevisionsLoading] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [kioskTheme, setKioskTheme] = useState<KioskThemeId>(() => getStoredKioskTheme());
  const [savingTheme, setSavingTheme] = useState(false);

  // Subscribe to Firebase Auth state when Firebase is configured
  useEffect(() => {
    if (!firebaseReady) {
      setAuthLoading(false);
      return;
    }
    const unsub = subscribeAuthState(async (user) => {
      if (!user) {
        setSession(null);
        setAuthLoading(false);
        return;
      }
      try {
        const role = await fetchUserRole(user.uid);
        if (!role) {
          setAuthError(
            `Signed in as ${user.email}, but no staff role exists in Firestore users/${user.uid}. Contact an administrator.`
          );
          await signOutStaff();
          setSession(null);
        } else {
          setAuthError(null);
          setSession({
            uid: user.uid,
            email: user.email || user.uid,
            role,
            isDemo: false,
          });
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to verify staff role.');
        setSession(null);
      } finally {
        setAuthLoading(false);
      }
    });
    return unsub;
  }, [firebaseReady]);

  const loadExhibits = useCallback(async (selectAfterId?: string) => {
    const list = await fetchAllExhibits();
    setExhibits(list);
    const chosen =
      (selectAfterId && list.find((e) => e.id === selectAfterId)) ||
      list[0] ||
      null;
    if (chosen) {
      setSelectedId(chosen.id);
      setDraft(structuredClone(chosen));
      setActivePageId(chosen.pages[0]?.pageId || '');
    } else {
      setSelectedId(null);
      setDraft(null);
      setActivePageId('');
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    loadExhibits();
    fetchKioskTheme().then(setKioskTheme);
  }, [session, loadExhibits]);

  const handleSelectKioskTheme = async (nextTheme: KioskThemeId) => {
    if (!session) return;
    setSavingTheme(true);
    try {
      const saved = await saveKioskTheme(nextTheme, session.email);
      setKioskTheme(saved);
      setToast({ type: 'success', text: `Updated kiosk display theme to "${saved}".` });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save kiosk theme.',
      });
    } finally {
      setSavingTheme(false);
    }
  };

  const handleFirebaseSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await signInStaff(emailInput.trim(), passwordInput);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  const enterDemoMode = (role: UserRole) => {
    setSession({
      uid: `demo-${role}`,
      email: `${role}@dartmouthmuseum.org`,
      role,
      isDemo: true,
    });
  };

  const handleSignOut = async () => {
    if (!session?.isDemo) {
      await signOutStaff();
    }
    setSession(null);
    setExhibits([]);
    setDraft(null);
    setToast(null);
  };

  const selectExhibit = (exhibit: Exhibit) => {
    setSelectedId(exhibit.id);
    setDraft(structuredClone(exhibit));
    setActivePageId(exhibit.pages[0]?.pageId || '');
    setValidationIssues([]);
    setToast(null);
  };

  const handleCreateExhibit = async () => {
    if (!session) return;
    const maxOrder = exhibits.reduce((m, e) => Math.max(m, e.order), 0);
    const created = createEmptyExhibit(session.email, maxOrder + 1);
    const saved = await saveExhibit(created, session.email, 'Created new draft', false);
    setToast({ type: 'success', text: `Created draft "${saved.title}".` });
    await loadExhibits(saved.id);
    setActiveTab('details');
  };

  const handleSave = async (targetStatusOverride?: ExhibitStatus) => {
    if (!session || !draft) return;
    const original = exhibits.find((e) => e.id === draft.id);
    const currentStatus = original?.status ?? 'draft';
    const nextStatus = targetStatusOverride ?? draft.status;

    if (!canRoleTransitionStatus(session.role, currentStatus, nextStatus)) {
      setToast({
        type: 'error',
        text: `Role "${session.role}" cannot change status from ${currentStatus} to ${nextStatus}.`,
      });
      return;
    }

    const candidate: Exhibit = { ...draft, status: nextStatus };
    const issues = validateExhibitForStatus(candidate, nextStatus);
    const errors = issues.filter((i) => i.severity === 'error');
    setValidationIssues(issues);

    if (errors.length > 0) {
      setToast({
        type: 'error',
        text: `Fix ${errors.length} validation issue(s) before saving as "${nextStatus.replace('_', ' ')}".`,
      });
      return;
    }

    setSaving(true);
    setToast(null);
    try {
      const note =
        revisionNote.trim() ||
        (nextStatus !== currentStatus
          ? `Status changed: ${currentStatus} → ${nextStatus}`
          : 'Saved exhibit changes');
      const saved = await saveExhibit(candidate, session.email, note, true);
      setRevisionNote('');
      setDraft(structuredClone(saved));
      const all = await fetchAllExhibits();
      setExhibits(all);
      setToast({
        type: 'success',
        text: `Saved "${saved.title}" (v${saved.version}, ${saved.status.replace('_', ' ')}).`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Save failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!session || !draft) return;
    const copy = await duplicateExhibit(draft, session.email);
    setToast({ type: 'success', text: `Duplicated as draft "${copy.title}".` });
    await loadExhibits(copy.id);
  };

  const handleDelete = async () => {
    if (!session || !draft || !canRoleDeleteExhibit(session.role)) return;
    const confirmed = window.confirm(
      `Permanently delete exhibit "${draft.title}" and its revision history?`
    );
    if (!confirmed) return;
    await deleteExhibit(draft.id);
    setToast({ type: 'info', text: `Deleted "${draft.title}".` });
    await loadExhibits();
  };

  const openHistory = async () => {
    if (!draft) return;
    setHistoryOpen(true);
    setRevisionsLoading(true);
    try {
      setRevisions(await fetchExhibitRevisions(draft.id));
    } finally {
      setRevisionsLoading(false);
    }
  };

  const handleRollback = async (revision: ExhibitRevision) => {
    if (!session || !draft) return;
    const confirmed = window.confirm(
      `Restore "${draft.title}" to snapshot v${revision.version}? This creates a new revision.`
    );
    if (!confirmed) return;
    const restored = await rollbackExhibitToRevision(draft, revision, session.email);
    setDraft(structuredClone(restored));
    setActivePageId(restored.pages[0]?.pageId || '');
    setExhibits(await fetchAllExhibits());
    setRevisions(await fetchExhibitRevisions(restored.id));
    setToast({ type: 'success', text: `Rolled back to v${revision.version} (now v${restored.version}).` });
  };

  const handleExportZip = async () => {
    if (!draft) return;
    setExporting(true);
    setToast(null);
    try {
      const res = await downloadExhibitArchiveZip(draft);
      const warnText = res.warnings.length > 0 ? ` (${res.warnings.length} warnings)` : '';
      setToast({
        type: 'success',
        text: `Exported ${res.fileName} (${res.fileCount} files with SHA-256 checksums)${warnText}.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Archive export failed.',
      });
    } finally {
      setExporting(false);
    }
  };

  // Page editing helpers
  const activePage = draft?.pages.find((p) => p.pageId === activePageId) || draft?.pages[0] || null;

  const updatePage = (updated: ExhibitPage) => {
    if (!draft) return;
    setDraft({
      ...draft,
      pages: draft.pages.map((p) => (p.pageId === updated.pageId ? updated : p)),
    });
  };

  const addPage = (layout: PageLayout) => {
    if (!draft) return;
    const next = createEmptyPage(layout);
    setDraft({ ...draft, pages: [...draft.pages, next] });
    setActivePageId(next.pageId);
  };

  const movePage = (index: number, delta: -1 | 1) => {
    if (!draft) return;
    const target = index + delta;
    if (target < 0 || target >= draft.pages.length) return;
    const copy = [...draft.pages];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setDraft({ ...draft, pages: copy });
  };

  const deletePage = (pageId: string) => {
    if (!draft || draft.pages.length <= 1) return;
    const nextPages = draft.pages.filter((p) => p.pageId !== pageId);
    setDraft({ ...draft, pages: nextPages });
    if (activePageId === pageId) {
      setActivePageId(nextPages[0]?.pageId || '');
    }
  };

  const addPageButton = () => {
    if (!activePage) return;
    const btn: PageButton = {
      id: generateId('btn'),
      label: 'Find Out More',
      action: 'open_modal',
      title: 'More Information',
      text: 'Add details revealed when visitors tap this button.',
    };
    updatePage({ ...activePage, buttons: [...activePage.buttons, btn] });
  };

  // ============================================================================
  // Auth Gate
  // ============================================================================
  if (authLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <p style={{ margin: 0, textAlign: 'center', color: 'var(--text-muted)' }}>
            Verifying Dartmouth Museum staff session…
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="admin-crest">DM</div>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--brass-bright)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                  fontWeight: 700,
                }}
              >
                The Butterwalk · Duke St
              </span>
            </div>
            <h1>Dartmouth Museum Staff CMS</h1>
            <p>
              Sign in with your staff Firebase account to edit exhibits, upload media, place
              interactive hotspots, and publish to gallery kiosks.
            </p>
          </div>

          {authError ? <div className="alert-box error">{authError}</div> : null}

          {firebaseReady ? (
            <form onSubmit={handleFirebaseSignIn} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label htmlFor="cms-email">Staff Email</label>
                <input
                  id="cms-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="curator@dartmouthmuseum.org"
                />
              </div>
              <div className="field">
                <label htmlFor="cms-password">Password</label>
                <input
                  id="cms-password"
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ padding: '11px 16px' }}>
                Sign In to Staff CMS
              </button>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="alert-box info">
                <strong>Firebase config not injected yet.</strong> Inject credentials via{' '}
                <code>.env.local</code> or <code>static/firebase-config.js</code> for live
                production Auth/Firestore, or explore the full CMS right now in{' '}
                <strong>Local Demo Mode</strong>:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => enterDemoMode('admin')}
                >
                  Enter Local Demo as Admin (Full Access & Roles)
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => enterDemoMode('editor')}
                >
                  Enter Local Demo as Editor (Publish & Delete)
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => enterDemoMode('contributor')}
                >
                  Enter Local Demo as Contributor (Drafts & Submit Review)
                </button>
              </div>
            </div>
          )}

          <div style={{ textAlign: 'center', fontSize: 13 }}>
            <a href="/" style={{ color: 'var(--brass-bright)', textDecoration: 'none' }}>
              ← Return to Touchscreen Kiosk Player
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // Authenticated CMS Workspace
  // ============================================================================
  const originalExhibit = draft ? exhibits.find((e) => e.id === draft.id) : null;
  const persistedStatus: ExhibitStatus = originalExhibit?.status ?? 'draft';
  const readOnly = draft ? !canRoleEditExhibit(session.role, persistedStatus) : true;
  const canDelete = canRoleDeleteExhibit(session.role);
  const canManageUsers = canRoleManageUsers(session.role);

  const filteredExhibits = exhibits.filter((e) => {
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return e.title.toLowerCase().includes(q) || e.slug.toLowerCase().includes(q);
    }
    return true;
  });

  const allowedStatuses: ExhibitStatus[] =
    session.role === 'contributor'
      ? ['draft', 'in_review']
      : ['draft', 'in_review', 'published', 'archived'];

  const imageEntries = draft
    ? Object.entries(draft.media).filter(([, m]) => m.type === 'image')
    : [];
  const videoEntries = draft
    ? Object.entries(draft.media).filter(([, m]) => m.type === 'video')
    : [];

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-brand">
          <div className="admin-crest">DM</div>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: 18 }}>
              Dartmouth Museum Staff CMS
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Exhibit Authoring · Visual Hotspot Editor · Archival Export
            </div>
          </div>
        </div>

        <div className="admin-user-bar">
          <span className={`role-badge ${session.role}`}>{session.role}</span>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{session.email}</span>

          <button type="button" className="btn btn-sm" onClick={() => setThemeOpen(true)}>
            <Palette size={14} /> Kiosk Theme
          </button>

          {canManageUsers ? (
            <button type="button" className="btn btn-sm" onClick={() => setRolesOpen(true)}>
              <Shield size={14} /> Staff Roles
            </button>
          ) : null}

          <a href="/" target="_blank" rel="noreferrer" className="btn btn-sm">
            <ExternalLink size={14} /> Open Kiosk
          </a>

          <button type="button" className="btn btn-sm" onClick={handleSignOut}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </header>

      {session.isDemo ? (
        <div className="demo-banner">
          <span>
            <strong>Local Demo Mode:</strong> Changes persist in browser storage so you can test
            editing, roles, hotspots, revisions, and ZIP exports offline. Add Firebase credentials
            in <code>.env.local</code> or <code>public/firebase-config.js</code> for live cloud
            sync.
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['contributor', 'editor', 'admin'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                className={`filter-chip ${session.role === r ? 'active' : ''}`}
                onClick={() => enterDemoMode(r)}
              >
                Test as {r}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="admin-workspace">
        {/* Left Sidebar */}
        <aside className="admin-sidebar">
          <button type="button" className="btn btn-primary" onClick={handleCreateExhibit}>
            <FilePlus2 size={16} /> New Exhibit Draft
          </button>

          <div className="field">
            <input
              aria-label="Search exhibits"
              placeholder="Filter exhibits by title or slug…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="status-filter-row" role="group" aria-label="Filter by status">
            {(['all', 'draft', 'in_review', 'published', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-chip ${statusFilter === st ? 'active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all' ? 'All' : st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="exhibit-list">
            {filteredExhibits.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`exhibit-card-item ${selectedId === item.id ? 'active' : ''}`}
                onClick={() => selectExhibit(item)}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span className={`status-pill ${item.status}`}>
                    {item.status.replace('_', ' ')}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    #{item.order} · v{item.version}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{item.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {item.pages.length} page(s) ·{' '}
                  {item.pages.reduce((acc, p) => acc + p.hotspots.length, 0)} hotspot(s)
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Editor */}
        <main className="admin-editor-main">
          {draft ? (
            <>
              {/* Top Action Toolbar */}
              <div className="editor-action-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span className={`status-pill ${draft.status}`}>
                    {draft.status.replace('_', ' ')}
                  </span>
                  <strong style={{ fontSize: 16 }}>{draft.title}</strong>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    v{draft.version} · Schema v{draft.schemaVersion}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    aria-label="Exhibit status"
                    value={draft.status}
                    disabled={readOnly}
                    onChange={(e) =>
                      setDraft({ ...draft, status: e.target.value as ExhibitStatus })
                    }
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-slate)',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                    }}
                  >
                    {allowedStatuses.map((st) => (
                      <option key={st} value={st}>
                        Status: {st.replace('_', ' ')}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={readOnly || saving}
                    onClick={() => handleSave()}
                  >
                    <Save size={15} /> {saving ? 'Saving…' : 'Save'}
                  </button>

                  <button type="button" className="btn" onClick={() => setPreviewOpen(true)}>
                    <Monitor size={15} /> Kiosk Preview
                  </button>

                  <button type="button" className="btn" onClick={openHistory}>
                    <History size={15} /> History
                  </button>

                  <button type="button" className="btn" onClick={handleDuplicate}>
                    <Copy size={15} /> Duplicate
                  </button>

                  <button
                    type="button"
                    className="btn"
                    disabled={exporting}
                    onClick={handleExportZip}
                  >
                    <Download size={15} /> {exporting ? 'Packing…' : 'Export .zip'}
                  </button>

                  {canDelete ? (
                    <button type="button" className="btn btn-danger" onClick={handleDelete}>
                      <Trash2 size={15} /> Delete
                    </button>
                  ) : null}
                </div>
              </div>

              {readOnly ? (
                <div className="alert-box info">
                  <strong>Read-only for Contributor:</strong> This exhibit is currently{' '}
                  <code>{persistedStatus}</code>. Contributors may only edit <code>draft</code> or{' '}
                  <code>in_review</code> exhibits. Use <strong>Duplicate</strong> to create a new
                  draft copy, or ask an Editor/Admin.
                </div>
              ) : null}

              {toast ? <div className={`alert-box ${toast.type}`}>{toast.text}</div> : null}

              {validationIssues.length > 0 ? (
                <div className="alert-box error">
                  <strong>Hygiene & Publication Checks ({validationIssues.length}):</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {validationIssues.map((issue, idx) => (
                      <li key={idx}>
                        {issue.message}{' '}
                        {issue.mediaId ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ marginLeft: 6, padding: '2px 8px' }}
                            onClick={() => setActiveTab('media')}
                          >
                            Fix in Media Library
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Sub-Tabs */}
              <div className="editor-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'details'}
                  className={`editor-tab-btn ${activeTab === 'details' ? 'active' : ''}`}
                  onClick={() => setActiveTab('details')}
                >
                  <Layers size={15} /> Details & Pages ({draft.pages.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'hotspots'}
                  className={`editor-tab-btn ${activeTab === 'hotspots' ? 'active' : ''}`}
                  onClick={() => setActiveTab('hotspots')}
                >
                  <MapPin size={15} /> Visual Hotspot Editor (
                  {activePage?.hotspots.length ?? 0})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'media'}
                  className={`editor-tab-btn ${activeTab === 'media' ? 'active' : ''}`}
                  onClick={() => setActiveTab('media')}
                >
                  <ImageIcon size={15} /> Media Library ({Object.keys(draft.media).length})
                </button>
              </div>

              {/* Tab 1: Details & Pages */}
              {activeTab === 'details' ? (
                <>
                  <section className="cms-card">
                    <h2>Exhibit Metadata</h2>
                    <div className="form-grid-3">
                      <div className="field">
                        <label>Exhibit Title *</label>
                        <input
                          value={draft.title}
                          disabled={readOnly}
                          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label>Slug *</label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            value={draft.slug}
                            disabled={readOnly}
                            onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                          />
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={readOnly}
                            onClick={() => setDraft({ ...draft, slug: slugify(draft.title) })}
                          >
                            Auto
                          </button>
                        </div>
                      </div>
                      <div className="field">
                        <label>Display Order</label>
                        <input
                          type="number"
                          value={draft.order}
                          disabled={readOnly}
                          onChange={(e) =>
                            setDraft({ ...draft, order: Number(e.target.value) || 0 })
                          }
                        />
                      </div>
                    </div>

                    <div className="form-grid-2">
                      <div className="field">
                        <label>Curatorial Summary</label>
                        <textarea
                          value={draft.summary}
                          disabled={readOnly}
                          onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label>Revision Note (optional)</label>
                        <textarea
                          value={revisionNote}
                          disabled={readOnly}
                          placeholder="e.g., Added Newcomen cylinder hotspot and verified credits"
                          onChange={(e) => setRevisionNote(e.target.value)}
                        />
                      </div>
                    </div>
                  </section>

                  <section className="cms-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <h2>Pages ({draft.pages.length})</h2>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={readOnly}
                          onClick={() => addPage('hotspot-canvas')}
                        >
                          <Plus size={14} /> Hotspot Canvas
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={readOnly}
                          onClick={() => addPage('gallery')}
                        >
                          <Plus size={14} /> Gallery
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={readOnly}
                          onClick={() => addPage('video-feature')}
                        >
                          <Plus size={14} /> Video Feature
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={readOnly}
                          onClick={() => addPage('article')}
                        >
                          <Plus size={14} /> Article
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {draft.pages.map((p, idx) => (
                        <div
                          key={p.pageId}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            background:
                              activePage?.pageId === p.pageId
                                ? 'var(--brass-soft)'
                                : 'var(--bg-slate)',
                            border: `1px solid ${activePage?.pageId === p.pageId ? 'var(--brass)' : 'var(--border-muted)'}`,
                            borderRadius: 8,
                            padding: '4px 8px',
                          }}
                        >
                          <button
                            type="button"
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text-primary)',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: '4px 6px',
                            }}
                            onClick={() => setActivePageId(p.pageId)}
                          >
                            {idx + 1}. {p.headline || p.pageId} ({p.layout})
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={readOnly || idx === 0}
                            onClick={() => movePage(idx, -1)}
                            aria-label="Move page earlier"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={readOnly || idx === draft.pages.length - 1}
                            onClick={() => movePage(idx, 1)}
                            aria-label="Move page later"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            disabled={readOnly || draft.pages.length <= 1}
                            onClick={() => deletePage(p.pageId)}
                            aria-label="Delete page"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>

                    {activePage ? (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 14,
                          paddingTop: 10,
                          borderTop: '1px solid var(--border-muted)',
                        }}
                      >
                        <div className="form-grid-3">
                          <div className="field">
                            <label>Page Headline</label>
                            <input
                              value={activePage.headline}
                              disabled={readOnly}
                              onChange={(e) =>
                                updatePage({ ...activePage, headline: e.target.value })
                              }
                            />
                          </div>
                          <div className="field">
                            <label>Page Layout</label>
                            <select
                              value={activePage.layout}
                              disabled={readOnly}
                              onChange={(e) =>
                                updatePage({
                                  ...activePage,
                                  layout: e.target.value as PageLayout,
                                })
                              }
                            >
                              <option value="hotspot-canvas">Hotspot Canvas</option>
                              <option value="gallery">Gallery</option>
                              <option value="video-feature">Video Feature</option>
                              <option value="article">Article</option>
                            </select>
                          </div>
                          <div className="field">
                            <label>
                              {activePage.layout === 'video-feature'
                                ? 'Featured Video Asset'
                                : 'Background / Hero Image'}
                            </label>
                            {activePage.layout === 'video-feature' ? (
                              <select
                                value={activePage.videoMediaId || ''}
                                disabled={readOnly}
                                onChange={(e) =>
                                  updatePage({ ...activePage, videoMediaId: e.target.value })
                                }
                              >
                                <option value="">— Select video —</option>
                                {videoEntries.map(([id, m]) => (
                                  <option key={id} value={id}>
                                    {id} ({m.caption || 'video'})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <select
                                value={activePage.backgroundMediaId}
                                disabled={readOnly}
                                onChange={(e) =>
                                  updatePage({ ...activePage, backgroundMediaId: e.target.value })
                                }
                              >
                                <option value="">— Select image —</option>
                                {imageEntries.map(([id, m]) => (
                                  <option key={id} value={id}>
                                    {id} ({m.caption || 'image'})
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>

                        <div className="field">
                          <label>Body Interpretation Copy</label>
                          <textarea
                            value={activePage.bodyText}
                            disabled={readOnly}
                            onChange={(e) =>
                              updatePage({ ...activePage, bodyText: e.target.value })
                            }
                          />
                        </div>

                        {/* Gallery media checkboxes if gallery layout */}
                        {activePage.layout === 'gallery' ? (
                          <div className="field">
                            <label>Gallery Images (in display order)</label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                              {imageEntries.map(([id, m]) => {
                                const selected = (activePage.galleryMediaIds ?? []).includes(id);
                                return (
                                  <label
                                    key={id}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 6,
                                      padding: '6px 10px',
                                      borderRadius: 8,
                                      border: '1px solid var(--border-muted)',
                                      background: 'var(--bg-slate)',
                                      textTransform: 'none',
                                      color: 'var(--text-primary)',
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      disabled={readOnly}
                                      onChange={(e) => {
                                        const cur = activePage.galleryMediaIds ?? [];
                                        const next = e.target.checked
                                          ? [...cur, id]
                                          : cur.filter((x) => x !== id);
                                        updatePage({ ...activePage, galleryMediaIds: next });
                                      }}
                                    />
                                    {m.caption || id}
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}

                        {/* Page Action Buttons */}
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginBottom: 8,
                            }}
                          >
                            <strong>Page Action Buttons ({activePage.buttons.length})</strong>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={readOnly}
                              onClick={addPageButton}
                            >
                              <Plus size={14} /> Add Button
                            </button>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {activePage.buttons.map((btn, bIdx) => (
                              <div
                                key={btn.id}
                                style={{
                                  background: 'var(--bg-slate)',
                                  border: '1px solid var(--border-muted)',
                                  borderRadius: 8,
                                  padding: 10,
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 160px 1fr auto',
                                  gap: 8,
                                  alignItems: 'end',
                                }}
                              >
                                <div className="field">
                                  <label>Label</label>
                                  <input
                                    value={btn.label}
                                    disabled={readOnly}
                                    onChange={(e) => {
                                      const copy = [...activePage.buttons];
                                      copy[bIdx] = { ...btn, label: e.target.value };
                                      updatePage({ ...activePage, buttons: copy });
                                    }}
                                  />
                                </div>
                                <div className="field">
                                  <label>Action</label>
                                  <select
                                    value={btn.action}
                                    disabled={readOnly}
                                    onChange={(e) => {
                                      const copy = [...activePage.buttons];
                                      copy[bIdx] = {
                                        ...btn,
                                        action: e.target.value as ButtonAction,
                                      };
                                      updatePage({ ...activePage, buttons: copy });
                                    }}
                                  >
                                    <option value="open_modal">Open Modal</option>
                                    <option value="open_page">Open Page</option>
                                    <option value="play_video">Play Video</option>
                                    <option value="reset">Reset Kiosk</option>
                                  </select>
                                </div>
                                <div className="field">
                                  <label>
                                    {btn.action === 'open_page'
                                      ? 'Target Page'
                                      : btn.action === 'play_video'
                                        ? 'Video Asset'
                                        : 'Modal Title / Text'}
                                  </label>
                                  {btn.action === 'open_page' ? (
                                    <select
                                      value={btn.targetPageId || ''}
                                      disabled={readOnly}
                                      onChange={(e) => {
                                        const copy = [...activePage.buttons];
                                        copy[bIdx] = { ...btn, targetPageId: e.target.value };
                                        updatePage({ ...activePage, buttons: copy });
                                      }}
                                    >
                                      <option value="">— Select page —</option>
                                      {draft.pages.map((p) => (
                                        <option key={p.pageId} value={p.pageId}>
                                          {p.headline || p.pageId}
                                        </option>
                                      ))}
                                    </select>
                                  ) : btn.action === 'play_video' ? (
                                    <select
                                      value={btn.videoMediaId || ''}
                                      disabled={readOnly}
                                      onChange={(e) => {
                                        const copy = [...activePage.buttons];
                                        copy[bIdx] = { ...btn, videoMediaId: e.target.value };
                                        updatePage({ ...activePage, buttons: copy });
                                      }}
                                    >
                                      <option value="">— Select video —</option>
                                      {videoEntries.map(([id]) => (
                                        <option key={id} value={id}>
                                          {id}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      value={btn.text || ''}
                                      placeholder="Drawer text when clicked"
                                      disabled={readOnly}
                                      onChange={(e) => {
                                        const copy = [...activePage.buttons];
                                        copy[bIdx] = { ...btn, text: e.target.value };
                                        updatePage({ ...activePage, buttons: copy });
                                      }}
                                    />
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  disabled={readOnly}
                                  onClick={() =>
                                    updatePage({
                                      ...activePage,
                                      buttons: activePage.buttons.filter((_, i) => i !== bIdx),
                                    })
                                  }
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </section>
                </>
              ) : null}

              {/* Tab 2: Visual Hotspot Editor */}
              {activeTab === 'hotspots' && activePage ? (
                <>
                  {draft.pages.length > 1 ? (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Editing page:</span>
                      {draft.pages.map((p, idx) => (
                        <button
                          key={p.pageId}
                          type="button"
                          className={`filter-chip ${activePage.pageId === p.pageId ? 'active' : ''}`}
                          onClick={() => setActivePageId(p.pageId)}
                        >
                          {idx + 1}. {p.headline || p.pageId}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <HotspotEditor
                    exhibit={draft}
                    page={activePage}
                    readOnly={readOnly}
                    onChangePage={updatePage}
                  />
                </>
              ) : null}

              {/* Tab 3: Media Library */}
              {activeTab === 'media' ? (
                <MediaManager
                  exhibit={draft}
                  readOnly={readOnly}
                  canDelete={canDelete}
                  onChangeExhibit={setDraft}
                  onUseAsPageBackground={
                    activePage
                      ? (mediaId) => {
                          updatePage({ ...activePage, backgroundMediaId: mediaId });
                          setToast({
                            type: 'success',
                            text: `Assigned ${mediaId} as background for "${activePage.headline || activePage.pageId}".`,
                          });
                        }
                      : undefined
                  }
                />
              ) : null}
            </>
          ) : (
            <div className="cms-card">
              <h2>Select or Create an Exhibit</h2>
              <p style={{ color: 'var(--text-muted)' }}>
                Choose an exhibit from the sidebar or create a new draft to start authoring.
              </p>
            </div>
          )}
        </main>
      </div>

      {historyOpen && draft ? (
        <RevisionHistoryPanel
          exhibitTitle={draft.title}
          revisions={revisions}
          loading={revisionsLoading}
          canRollback={!readOnly}
          onRollback={handleRollback}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}

      {rolesOpen && canManageUsers ? (
        <UserRolesPanel onClose={() => setRolesOpen(false)} />
      ) : null}

      {previewOpen && draft ? (
        <LivePreviewModal
          exhibit={draft}
          initialPageId={activePage?.pageId || ''}
          initialTheme={kioskTheme}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}

      {themeOpen ? (
        <ThemeSettingsModal
          activeTheme={kioskTheme}
          canEdit={session.role === 'editor' || session.role === 'admin'}
          saving={savingTheme}
          onSelectTheme={handleSelectKioskTheme}
          onClose={() => setThemeOpen(false)}
        />
      ) : null}
    </div>
  );
}
