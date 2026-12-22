import { useState } from 'react';
import { Monitor, X } from 'lucide-react';
import type { Exhibit } from '../../types/exhibit';
import { KIOSK_THEMES, type KioskThemeId } from '../../lib/theme';
import { KioskStage } from '../../components/KioskStage';
import { DetailDrawer, type DrawerPayload } from '../../components/DetailDrawer';
import '../../styles/kiosk.css';

interface LivePreviewModalProps {
  exhibit: Exhibit;
  initialPageId: string;
  initialTheme: KioskThemeId;
  onClose: () => void;
}

export function LivePreviewModal({
  exhibit,
  initialPageId,
  initialTheme,
  onClose,
}: LivePreviewModalProps) {
  const [pageId, setPageId] = useState(initialPageId || exhibit.pages[0]?.pageId || '');
  const [previewTheme, setPreviewTheme] = useState<KioskThemeId>(initialTheme);
  const [showAllPins, setShowAllPins] = useState(false);
  const [drawerPayload, setDrawerPayload] = useState<DrawerPayload | null>(null);

  const activePage = exhibit.pages.find((p) => p.pageId === pageId) || exhibit.pages[0];

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kiosk Preview">
      <div className="admin-modal preview-modal">
        <div className="admin-modal-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Monitor size={19} color="var(--brass-bright)" />
            <strong>Live Kiosk Preview — {exhibit.title}</strong>
            <span className={`status-pill ${exhibit.status}`}>
              {exhibit.status.replace('_', ' ')}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {KIOSK_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`filter-chip ${previewTheme === t.id ? 'active' : ''}`}
                onClick={() => setPreviewTheme(t.id)}
              >
                {t.name}
              </button>
            ))}
            <button type="button" className="btn btn-sm" onClick={onClose}>
              <X size={16} /> Close
            </button>
          </div>
        </div>

        <div className="preview-kiosk-frame" data-theme={previewTheme}>
          {exhibit.pages.length > 1 ? (
            <div className="kiosk-subnav">
              {exhibit.pages.map((p, idx) => (
                <button
                  key={p.pageId}
                  type="button"
                  className={`kiosk-subnav-btn ${activePage?.pageId === p.pageId ? 'active' : ''}`}
                  onClick={() => {
                    setDrawerPayload(null);
                    setPageId(p.pageId);
                  }}
                >
                  {idx + 1}. {p.headline || `Page ${idx + 1}`}
                </button>
              ))}
            </div>
          ) : null}

          {activePage ? (
            <KioskStage
              exhibit={exhibit}
              page={activePage}
              showAllPins={showAllPins}
              onToggleShowAllPins={() => setShowAllPins((prev) => !prev)}
              onOpenDrawer={(payload) => setDrawerPayload(payload)}
              onNavigatePage={(nextId) => {
                setDrawerPayload(null);
                setPageId(nextId);
              }}
              onResetKiosk={() => {
                setDrawerPayload(null);
                setShowAllPins(false);
                setPageId(exhibit.pages[0]?.pageId || '');
              }}
            />
          ) : null}

          <DetailDrawer
            payload={drawerPayload}
            onClose={() => setDrawerPayload(null)}
            onNavigatePage={(nextId) => {
              setDrawerPayload(null);
              setPageId(nextId);
            }}
          />
        </div>
      </div>
    </div>
  );
}
