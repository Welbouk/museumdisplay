import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Play, RotateCcw } from 'lucide-react';
import type { Exhibit, ExhibitPage, Hotspot, PageButton } from '../types/exhibit';
import { CachedImage, CachedVideo } from './CachedMedia';
import type { DrawerPayload } from './DetailDrawer';

interface KioskStageProps {
  exhibit: Exhibit;
  page: ExhibitPage;
  showAllPins: boolean;
  onToggleShowAllPins: () => void;
  onOpenDrawer: (payload: DrawerPayload) => void;
  onNavigatePage: (pageId: string) => void;
  onResetKiosk: () => void;
  onRegisterVideo?: (el: HTMLVideoElement | null) => void;
}

function getPolygonCentroid(points: { x: number; y: number }[]): { x: number; y: number } {
  if (points.length === 0) return { x: 50, y: 50 };
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export function KioskStage({
  exhibit,
  page,
  showAllPins,
  onToggleShowAllPins,
  onOpenDrawer,
  onNavigatePage,
  onResetKiosk,
  onRegisterVideo,
}: KioskStageProps) {
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fittedBox, setFittedBox] = useState<{ width: number; height: number } | null>(null);

  const bgAssetForFit = page.backgroundMediaId ? exhibit.media[page.backgroundMediaId] : undefined;
  const imgNaturalW = bgAssetForFit && bgAssetForFit.width > 0 ? bgAssetForFit.width : 1600;
  const imgNaturalH = bgAssetForFit && bgAssetForFit.height > 0 ? bgAssetForFit.height : 900;

  useEffect(() => {
    setGalleryIndex(0);
    setActiveHotspotId(null);
  }, [exhibit.id, page.pageId]);

  useEffect(() => {
    if (page.layout !== 'hotspot-canvas') {
      setFittedBox(null);
      return;
    }
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      setFittedBox(null);
      return;
    }

    const compute = () => {
      const style = window.getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft || '0') + parseFloat(style.paddingRight || '0');
      const padY = parseFloat(style.paddingTop || '0') + parseFloat(style.paddingBottom || '0');
      const availW = Math.max(0, el.clientWidth - padX);
      const availH = Math.max(0, el.clientHeight - padY);
      if (availW <= 0 || availH <= 0) return;
      const scale = Math.min(availW / imgNaturalW, availH / imgNaturalH);
      setFittedBox({
        width: Math.max(1, Math.floor(imgNaturalW * scale)),
        height: Math.max(1, Math.floor(imgNaturalH * scale)),
      });
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [page.layout, imgNaturalW, imgNaturalH]);

  const handleHotspotActivate = (hs: Hotspot) => {
    setActiveHotspotId(hs.id);

    if (hs.action === 'open_page' && hs.targetPageId) {
      onNavigatePage(hs.targetPageId);
      return;
    }

    const imageAsset = hs.mediaId ? exhibit.media[hs.mediaId] : undefined;
    const videoAsset = hs.videoMediaId ? exhibit.media[hs.videoMediaId] : undefined;

    onOpenDrawer({
      eyebrow: hs.action === 'play_video' ? 'Featured Video' : hs.label,
      title: hs.title || hs.label,
      text: hs.text,
      imageAsset,
      videoAsset,
      autoPlayVideo: hs.action === 'play_video',
      targetPageId: hs.targetPageId,
    });
  };

  const handleButtonActivate = (btn: PageButton) => {
    if (btn.action === 'reset') {
      onResetKiosk();
      return;
    }
    if (btn.action === 'open_page' && btn.targetPageId) {
      onNavigatePage(btn.targetPageId);
      return;
    }
    onOpenDrawer({
      eyebrow: exhibit.title,
      title: btn.title || btn.label,
      text: btn.text || page.bodyText,
      imageAsset: btn.mediaId ? exhibit.media[btn.mediaId] : undefined,
      videoAsset: btn.videoMediaId ? exhibit.media[btn.videoMediaId] : undefined,
      autoPlayVideo: btn.action === 'play_video',
    });
  };

  const renderPageButtons = () => {
    if (!page.buttons || page.buttons.length === 0) return null;
    return (
      <div className="stage-buttons-row">
        {page.buttons.map((btn, idx) => (
          <button
            key={btn.id || idx}
            type="button"
            className={`kiosk-cta-btn ${idx > 0 ? 'secondary' : ''}`}
            onClick={() => handleButtonActivate(btn)}
          >
            {btn.action === 'play_video' ? <Play size={18} /> : null}
            {btn.action === 'reset' ? <RotateCcw size={18} /> : null}
            {btn.label}
          </button>
        ))}
      </div>
    );
  };

  if (page.layout === 'gallery') {
    const mediaIds =
      page.galleryMediaIds && page.galleryMediaIds.length > 0
        ? page.galleryMediaIds.filter((id) => Boolean(exhibit.media[id]))
        : Object.keys(exhibit.media).filter((id) => exhibit.media[id]?.type === 'image');

    const safeIndex = mediaIds.length > 0 ? galleryIndex % mediaIds.length : 0;
    const currentAsset = mediaIds.length > 0 ? exhibit.media[mediaIds[safeIndex]] : undefined;

    return (
      <div className="stage-container">
        <div className="gallery-layout">
          <div className="gallery-main-row">
            <button
              type="button"
              className="gallery-arrow-btn"
              aria-label="Previous image"
              disabled={mediaIds.length <= 1}
              onClick={() =>
                setGalleryIndex((prev) => (prev - 1 + mediaIds.length) % Math.max(1, mediaIds.length))
              }
            >
              <ChevronLeft size={34} />
            </button>

            <figure className="gallery-figure">
              {currentAsset ? (
                <>
                  <CachedImage asset={currentAsset} />
                  <figcaption className="gallery-caption-bar">
                    <div>
                      <div className="media-caption-line">{currentAsset.caption || currentAsset.altText}</div>
                      {currentAsset.credit ? (
                        <div className="media-credit-line">Credit: {currentAsset.credit}</div>
                      ) : null}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 14, whiteSpace: 'nowrap' }}>
                      {safeIndex + 1} / {mediaIds.length}
                    </div>
                  </figcaption>
                </>
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>No gallery images configured for this page.</p>
              )}
            </figure>

            <button
              type="button"
              className="gallery-arrow-btn"
              aria-label="Next image"
              disabled={mediaIds.length <= 1}
              onClick={() => setGalleryIndex((prev) => (prev + 1) % Math.max(1, mediaIds.length))}
            >
              <ChevronRight size={34} />
            </button>
          </div>

          {mediaIds.length > 1 ? (
            <div className="gallery-thumbs" role="tablist" aria-label="Gallery thumbnails">
              {mediaIds.map((id, idx) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeIndex}
                  aria-label={exhibit.media[id]?.caption || `Gallery item ${idx + 1}`}
                  className={`gallery-thumb-btn ${idx === safeIndex ? 'active' : ''}`}
                  onClick={() => setGalleryIndex(idx)}
                >
                  <CachedImage asset={exhibit.media[id]} />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="stage-footer-bar">
          <div className="stage-footer-copy">
            <h1 className="stage-headline">{page.headline}</h1>
            {page.bodyText ? <p className="stage-body">{page.bodyText}</p> : null}
          </div>
          {renderPageButtons()}
        </div>
      </div>
    );
  }

  if (page.layout === 'video-feature') {
    const videoAsset =
      (page.videoMediaId && exhibit.media[page.videoMediaId]) ||
      (page.backgroundMediaId && exhibit.media[page.backgroundMediaId]) ||
      Object.values(exhibit.media).find((m) => m.type === 'video');

    return (
      <div className="stage-container">
        <div className="video-feature-layout">
          <div className="video-player-wrap">
            {videoAsset ? (
              <CachedVideo asset={videoAsset} onVideoRef={onRegisterVideo} />
            ) : (
              <div className="empty-state-box">
                <p>No video asset assigned to this Video Feature page.</p>
              </div>
            )}
          </div>
        </div>
        <div className="stage-footer-bar">
          <div className="stage-footer-copy">
            <h1 className="stage-headline">{page.headline}</h1>
            {page.bodyText ? <p className="stage-body">{page.bodyText}</p> : null}
          </div>
          {renderPageButtons()}
        </div>
      </div>
    );
  }

  if (page.layout === 'article') {
    const heroAsset = page.backgroundMediaId ? exhibit.media[page.backgroundMediaId] : undefined;
    const paragraphs = page.bodyText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);

    return (
      <div className="stage-container">
        <div className="article-layout">
          <figure className="article-media-card" style={{ margin: 0 }}>
            {heroAsset ? (
              <>
                <CachedImage asset={heroAsset} />
                {heroAsset.caption ? (
                  <figcaption className="media-caption-line">{heroAsset.caption}</figcaption>
                ) : null}
                {heroAsset.credit ? (
                  <div className="media-credit-line">Credit: {heroAsset.credit}</div>
                ) : null}
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)', textAlign: 'center' }}>
                Dartmouth Museum · The Butterwalk
              </div>
            )}
          </figure>

          <article className="article-copy-card">
            <h1>{page.headline}</h1>
            <div className="article-paragraphs">
              {paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            {renderPageButtons()}
          </article>
        </div>
      </div>
    );
  }

  // Default layout: hotspot-canvas
  const bgAsset = page.backgroundMediaId ? exhibit.media[page.backgroundMediaId] : undefined;
  const aspectRatio =
    bgAsset && bgAsset.width > 0 && bgAsset.height > 0
      ? `${bgAsset.width} / ${bgAsset.height}`
      : '16 / 9';

  const polygonHotspots = page.hotspots.filter(
    (h) => h.shape === 'polygon' && h.points && h.points.length >= 3
  );

  return (
    <div className="stage-container">
      <div className="hotspot-layout">
        <div className="hotspot-viewport" ref={viewportRef}>
          <div
            className="hotspot-canvas-frame"
            style={
              fittedBox
                ? { width: fittedBox.width, height: fittedBox.height }
                : { aspectRatio, width: '100%', maxHeight: '100%' }
            }
          >
            {bgAsset ? (
              <CachedImage asset={bgAsset} className="hotspot-bg-image" />
            ) : (
              <div className="empty-state-box">
                <p>No background image set for this interactive canvas.</p>
              </div>
            )}

            {page.hotspots.length > 0 ? (
              <div className="hotspot-toolbar-overlay">
                <button
                  type="button"
                  className={`stage-toggle-btn ${showAllPins ? 'active' : ''}`}
                  onClick={onToggleShowAllPins}
                  aria-pressed={showAllPins}
                >
                  {showAllPins ? <EyeOff size={18} /> : <Eye size={18} />}
                  {showAllPins ? 'Hide Pin Labels' : `Show All Pins (${page.hotspots.length})`}
                </button>
              </div>
            ) : null}

            {/* Polygon Hotspots SVG Layer */}
            {polygonHotspots.length > 0 ? (
              <svg
                className="hotspot-polygon-svg"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="false"
              >
                {polygonHotspots.map((hs) => {
                  const pts = (hs.points ?? []).map((p) => `${p.x},${p.y}`).join(' ');
                  return (
                    <polygon
                      key={hs.id}
                      points={pts}
                      role="button"
                      tabIndex={0}
                      aria-label={`${hs.label}: ${hs.title || 'Tap to learn more'}`}
                      className={`hotspot-polygon-shape ${activeHotspotId === hs.id ? 'selected' : ''}`}
                      onClick={() => handleHotspotActivate(hs)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleHotspotActivate(hs);
                        }
                      }}
                    />
                  );
                })}
              </svg>
            ) : null}

            {/* Polygon Labels + Circle Pins + Rect Zones */}
            {page.hotspots.map((hs, index) => {
              const shape = hs.shape || 'circle';

              if (shape === 'polygon' && hs.points && hs.points.length >= 3) {
                const center = getPolygonCentroid(hs.points);
                return (
                  <button
                    key={hs.id}
                    type="button"
                    className={`hotspot-pin-btn ${activeHotspotId === hs.id ? 'selected' : ''}`}
                    style={{ left: `${center.x}%`, top: `${center.y}%` }}
                    aria-label={`${hs.label}: ${hs.title || 'Tap to inspect'}`}
                    onClick={() => handleHotspotActivate(hs)}
                  >
                    <span className="hotspot-pin-dot">{index + 1}</span>
                    {showAllPins ? (
                      <span className="hotspot-floating-label">{hs.label}</span>
                    ) : null}
                  </button>
                );
              }

              if (shape === 'rect') {
                const w = hs.width && hs.width > 0 ? hs.width : 14;
                const h = hs.height && hs.height > 0 ? hs.height : 12;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    className={`hotspot-rect-btn ${activeHotspotId === hs.id ? 'selected' : ''}`}
                    style={{
                      left: `${hs.x}%`,
                      top: `${hs.y}%`,
                      width: `${w}%`,
                      height: `${h}%`,
                    }}
                    aria-label={`${hs.label}: ${hs.title || 'Tap to inspect'}`}
                    onClick={() => handleHotspotActivate(hs)}
                  >
                    {showAllPins ? (
                      <span className="hotspot-zone-tag">
                        {index + 1}. {hs.label}
                      </span>
                    ) : (
                      <span className="hotspot-zone-tag">{index + 1}</span>
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={hs.id}
                  type="button"
                  className={`hotspot-pin-btn ${activeHotspotId === hs.id ? 'selected' : ''}`}
                  style={{ left: `${hs.x}%`, top: `${hs.y}%` }}
                  aria-label={`${hs.label}: ${hs.title || 'Tap to inspect'}`}
                  onClick={() => handleHotspotActivate(hs)}
                >
                  <span className="hotspot-pin-dot">{index + 1}</span>
                  {showAllPins ? (
                    <span className="hotspot-floating-label">{hs.label}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="stage-footer-bar">
          <div className="stage-footer-copy">
            <h1 className="stage-headline">{page.headline}</h1>
            {page.bodyText ? <p className="stage-body">{page.bodyText}</p> : null}
          </div>
          {renderPageButtons()}
        </div>
      </div>
    </div>
  );
}
