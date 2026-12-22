import { useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { MediaAsset } from '../types/exhibit';
import { CachedImage, CachedVideo } from './CachedMedia';

export interface DrawerPayload {
  eyebrow?: string;
  title: string;
  text: string;
  imageAsset?: MediaAsset;
  videoAsset?: MediaAsset;
  autoPlayVideo?: boolean;
  targetPageId?: string;
  targetPageLabel?: string;
}

interface DetailDrawerProps {
  payload: DrawerPayload | null;
  onClose: () => void;
  onNavigatePage?: (pageId: string) => void;
  onRegisterVideo?: (el: HTMLVideoElement | null) => void;
}

export function DetailDrawer({
  payload,
  onClose,
  onNavigatePage,
  onRegisterVideo,
}: DetailDrawerProps) {
  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payload, onClose]);

  if (!payload) return null;

  const paragraphs = payload.text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div
      className="drawer-scrim"
      role="dialog"
      aria-modal="true"
      aria-label={payload.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <div className="drawer-header">
          <div>
            {payload.eyebrow ? <div className="drawer-eyebrow">{payload.eyebrow}</div> : null}
            <h2 className="drawer-title">{payload.title}</h2>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label="Close detail panel"
          >
            <X size={26} />
          </button>
        </div>

        <div className="drawer-content">
          {payload.videoAsset ? (
            <figure className="drawer-figure">
              <CachedVideo
                asset={payload.videoAsset}
                autoPlay={payload.autoPlayVideo}
                onVideoRef={onRegisterVideo}
              />
              {(payload.videoAsset.caption || payload.videoAsset.credit) && (
                <figcaption className="drawer-figcaption">
                  {payload.videoAsset.caption ? <span>{payload.videoAsset.caption}</span> : null}
                  {payload.videoAsset.credit ? (
                    <span className="drawer-credit">Credit: {payload.videoAsset.credit}</span>
                  ) : null}
                </figcaption>
              )}
            </figure>
          ) : null}

          {payload.imageAsset ? (
            <figure className="drawer-figure">
              <CachedImage asset={payload.imageAsset} />
              {(payload.imageAsset.caption || payload.imageAsset.credit) && (
                <figcaption className="drawer-figcaption">
                  {payload.imageAsset.caption ? <span>{payload.imageAsset.caption}</span> : null}
                  {payload.imageAsset.credit ? (
                    <span className="drawer-credit">Credit: {payload.imageAsset.credit}</span>
                  ) : null}
                </figcaption>
              )}
            </figure>
          ) : null}

          <div className="drawer-body">
            {paragraphs.length > 0 ? (
              paragraphs.map((para, idx) => <p key={idx}>{para}</p>)
            ) : (
              <p>No additional notes provided for this item.</p>
            )}
          </div>

          {payload.targetPageId && onNavigatePage ? (
            <div>
              <button
                type="button"
                className="kiosk-cta-btn"
                onClick={() => {
                  const target = payload.targetPageId!;
                  onClose();
                  onNavigatePage(target);
                }}
              >
                {payload.targetPageLabel || 'Explore Related Page'}
                <ArrowRight size={20} />
              </button>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
