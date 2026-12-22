import { Check, Palette, X } from 'lucide-react';
import { KIOSK_THEMES, type KioskThemeId } from '../../lib/theme';

interface ThemeSettingsModalProps {
  activeTheme: KioskThemeId;
  canEdit: boolean;
  saving: boolean;
  onSelectTheme: (theme: KioskThemeId) => void;
  onClose: () => void;
}

export function ThemeSettingsModal({
  activeTheme,
  canEdit,
  saving,
  onSelectTheme,
  onClose,
}: ThemeSettingsModalProps) {
  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kiosk Theme">
      <div className="admin-modal">
        <div className="admin-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Palette size={20} color="var(--brass-bright)" />
            <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              Kiosk Display Theme
            </h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close theme settings">
            <X size={16} />
          </button>
        </div>

        <div className="admin-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Choose the colour palette displayed on gallery touchscreens. Light themes work well in
            brightly lit reception areas; dark themes reduce glare in oak-panelled historic rooms.
            {!canEdit ? ' (Only Editors and Admins can change the global kiosk theme.)' : ''}
          </p>

          <div className="form-grid-2">
            {KIOSK_THEMES.map((theme) => {
              const selected = activeTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  disabled={!canEdit || saving}
                  onClick={() => onSelectTheme(theme.id)}
                  style={{
                    textAlign: 'left',
                    padding: 14,
                    borderRadius: 12,
                    border: `2px solid ${selected ? 'var(--brass-bright)' : 'var(--border-muted)'}`,
                    background: selected ? 'var(--surface-2)' : 'var(--bg-slate)',
                    color: 'var(--text-primary)',
                    cursor: canEdit ? 'pointer' : 'not-allowed',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  {/* Visual mini-preview strip */}
                  <div
                    style={{
                      height: 44,
                      borderRadius: 8,
                      overflow: 'hidden',
                      border: '1px solid rgba(255,255,255,0.16)',
                      display: 'grid',
                      gridTemplateColumns: '1.2fr 1fr 1fr 1fr',
                    }}
                  >
                    <div style={{ background: theme.swatches[1] }} title={`Header ${theme.swatches[1]}`} />
                    <div style={{ background: theme.swatches[2] }} title={`Accent ${theme.swatches[2]}`} />
                    <div style={{ background: theme.swatches[0] }} title={`Background ${theme.swatches[0]}`} />
                    <div style={{ background: theme.swatches[3] }} title={`Surface ${theme.swatches[3]}`} />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 15 }}>{theme.name}</strong>
                    <span
                      style={{
                        fontSize: 11,
                        textTransform: 'uppercase',
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: 'var(--surface-3)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {theme.mode}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    {theme.subtitle}
                  </div>

                  {selected ? (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#7ee3ae',
                      }}
                    >
                      <Check size={14} /> Active Kiosk Theme
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
