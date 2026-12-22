import { History, RotateCcw, X } from 'lucide-react';
import type { ExhibitRevision } from '../../types/exhibit';

interface RevisionHistoryPanelProps {
  exhibitTitle: string;
  revisions: ExhibitRevision[];
  loading: boolean;
  canRollback: boolean;
  onRollback: (revision: ExhibitRevision) => void;
  onClose: () => void;
}

export function RevisionHistoryPanel({
  exhibitTitle,
  revisions,
  loading,
  canRollback,
  onRollback,
  onClose,
}: RevisionHistoryPanelProps) {
  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Version History">
      <div className="admin-modal">
        <div className="admin-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <History size={20} color="var(--brass-bright)" />
            <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              Version History — {exhibitTitle}
            </h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close history">
            <X size={16} />
          </button>
        </div>

        <div className="admin-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading revision snapshots…</p>
          ) : revisions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>
              No snapshots recorded yet. Saving the exhibit creates a versioned snapshot under{' '}
              <code>exhibits/{'{id}'}/revisions</code>.
            </p>
          ) : (
            revisions.map((rev) => {
              const hotspotCount = rev.snapshot.pages.reduce(
                (acc, p) => acc + p.hotspots.length,
                0
              );
              return (
                <div
                  key={rev.revId}
                  style={{
                    background: 'var(--bg-slate)',
                    border: '1px solid var(--border-muted)',
                    borderRadius: 10,
                    padding: 14,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>v{rev.version}</strong>
                      <span className={`status-pill ${rev.snapshot.status}`}>
                        {rev.snapshot.status.replace('_', ' ')}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {new Date(rev.savedAt).toLocaleString()}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>{rev.note || 'Saved snapshot'}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      By {rev.savedBy} · {rev.snapshot.pages.length} page(s) · {hotspotCount}{' '}
                      hotspot(s) · {Object.keys(rev.snapshot.media).length} media item(s)
                    </div>
                  </div>

                  {canRollback ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onRollback(rev)}
                    >
                      <RotateCcw size={14} /> Restore
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
