import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crosshair,
  Hexagon,
  MousePointer2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  clampPercent,
  generateId,
  type Exhibit,
  type ExhibitPage,
  type Hotspot,
  type HotspotAction,
  type HotspotShape,
  type PolygonPoint,
} from '../../types/exhibit';

type EditorTool = 'select' | 'pin' | 'rect' | 'polygon';

interface HotspotEditorProps {
  exhibit: Exhibit;
  page: ExhibitPage;
  readOnly: boolean;
  onChangePage: (updated: ExhibitPage) => void;
}

function getPolygonCenter(points: PolygonPoint[]): { x: number; y: number } {
  if (points.length === 0) return { x: 50, y: 50 };
  const s = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: clampPercent(s.x / points.length), y: clampPercent(s.y / points.length) };
}

export function HotspotEditor({ exhibit, page, readOnly, onChangePage }: HotspotEditorProps) {
  const [tool, setTool] = useState<EditorTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(page.hotspots[0]?.id ?? null);
  const [draftRect, setDraftRect] = useState<{
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [draftPolygon, setDraftPolygon] = useState<PolygonPoint[]>([]);
  const [dragging, setDragging] = useState<{
    hotspotId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const bgAsset = page.backgroundMediaId ? exhibit.media[page.backgroundMediaId] : undefined;

  const selectedHotspot = page.hotspots.find((h) => h.id === selectedId) || null;

  const toPercent = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 50, y: 50 };
    return {
      x: clampPercent(((clientX - rect.left) / rect.width) * 100),
      y: clampPercent(((clientY - rect.top) / rect.height) * 100),
    };
  };

  const updateHotspots = (next: Hotspot[]) => {
    onChangePage({ ...page, hotspots: next });
  };

  const updateSelected = (patch: Partial<Hotspot>) => {
    if (!selectedId || readOnly) return;
    updateHotspots(page.hotspots.map((h) => (h.id === selectedId ? { ...h, ...patch } : h)));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || !bgAsset) return;
    const pt = toPercent(e.clientX, e.clientY);

    if (tool === 'pin') {
      const created: Hotspot = {
        id: generateId('hs'),
        x: pt.x,
        y: pt.y,
        shape: 'circle',
        label: `Pin ${page.hotspots.length + 1}`,
        title: 'New Interpretive Point',
        text: 'Add museum curatorial notes for visitors.',
        action: 'open_modal',
      };
      updateHotspots([...page.hotspots, created]);
      setSelectedId(created.id);
      setTool('select');
      return;
    }

    if (tool === 'rect') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftRect({ startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, width: 0, height: 0 });
      return;
    }

    if (tool === 'polygon') {
      setDraftPolygon((prev) => [...prev, pt]);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const pt = toPercent(e.clientX, e.clientY);

    if (draftRect) {
      const x = Math.min(draftRect.startX, pt.x);
      const y = Math.min(draftRect.startY, pt.y);
      const width = Math.abs(pt.x - draftRect.startX);
      const height = Math.abs(pt.y - draftRect.startY);
      setDraftRect({ ...draftRect, x, y, width, height });
      return;
    }

    if (dragging) {
      const hs = page.hotspots.find((h) => h.id === dragging.hotspotId);
      if (!hs) return;
      const shape = hs.shape || 'circle';
      if (shape === 'rect') {
        const w = hs.width || 14;
        const h = hs.height || 12;
        const nextX = clampPercent(Math.min(100 - w, Math.max(0, pt.x - dragging.offsetX)));
        const nextY = clampPercent(Math.min(100 - h, Math.max(0, pt.y - dragging.offsetY)));
        updateHotspots(
          page.hotspots.map((item) =>
            item.id === hs.id ? { ...item, x: nextX, y: nextY } : item
          )
        );
      } else {
        updateHotspots(
          page.hotspots.map((item) => (item.id === hs.id ? { ...item, x: pt.x, y: pt.y } : item))
        );
      }
    }
  };

  const handleCanvasPointerUp = () => {
    if (draftRect) {
      if (draftRect.width >= 2 && draftRect.height >= 2) {
        const created: Hotspot = {
          id: generateId('hs'),
          x: clampPercent(draftRect.x),
          y: clampPercent(draftRect.y),
          width: clampPercent(draftRect.width),
          height: clampPercent(draftRect.height),
          shape: 'rect',
          label: `Zone ${page.hotspots.length + 1}`,
          title: 'Highlighted Region',
          text: 'Describe what visitors are looking at in this area.',
          action: 'open_modal',
        };
        updateHotspots([...page.hotspots, created]);
        setSelectedId(created.id);
        setTool('select');
      }
      setDraftRect(null);
    }
    if (dragging) {
      setDragging(null);
    }
  };

  const finishPolygon = () => {
    if (draftPolygon.length < 3) return;
    const center = getPolygonCenter(draftPolygon);
    const created: Hotspot = {
      id: generateId('hs'),
      x: center.x,
      y: center.y,
      shape: 'polygon',
      points: draftPolygon,
      label: `Area ${page.hotspots.length + 1}`,
      title: 'Outlined Feature',
      text: 'Add historical context for this outlined feature.',
      action: 'open_modal',
    };
    updateHotspots([...page.hotspots, created]);
    setSelectedId(created.id);
    setDraftPolygon([]);
    setTool('select');
  };

  const moveHotspot = (index: number, delta: -1 | 1) => {
    if (readOnly) return;
    const target = index + delta;
    if (target < 0 || target >= page.hotspots.length) return;
    const copy = [...page.hotspots];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateHotspots(copy);
  };

  const deleteHotspot = (id: string) => {
    if (readOnly) return;
    const next = page.hotspots.filter((h) => h.id !== id);
    updateHotspots(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? null);
    }
  };

  const imageAssets = Object.entries(exhibit.media).filter(([, m]) => m.type === 'image');
  const videoAssets = Object.entries(exhibit.media).filter(([, m]) => m.type === 'video');

  return (
    <div className="hotspot-editor-grid">
      <div className="cms-card">
        <div className="hotspot-tool-bar">
          <button
            type="button"
            className={`btn btn-sm ${tool === 'select' ? 'btn-primary' : ''}`}
            disabled={readOnly}
            onClick={() => {
              setDraftPolygon([]);
              setTool('select');
            }}
          >
            <MousePointer2 size={15} /> Select / Drag
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tool === 'pin' ? 'btn-primary' : ''}`}
            disabled={readOnly || !bgAsset}
            onClick={() => {
              setDraftPolygon([]);
              setTool('pin');
            }}
          >
            <Crosshair size={15} /> Place Pin
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tool === 'rect' ? 'btn-primary' : ''}`}
            disabled={readOnly || !bgAsset}
            onClick={() => {
              setDraftPolygon([]);
              setTool('rect');
            }}
          >
            <Square size={15} /> Draw Box
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tool === 'polygon' ? 'btn-primary' : ''}`}
            disabled={readOnly || !bgAsset}
            onClick={() => {
              setDraftPolygon([]);
              setTool('polygon');
            }}
          >
            <Hexagon size={15} /> Draw Polygon
          </button>

          {tool === 'polygon' && draftPolygon.length > 0 ? (
            <>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={draftPolygon.length < 3}
                onClick={finishPolygon}
              >
                <Check size={14} /> Finish ({draftPolygon.length} pts)
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setDraftPolygon([])}
              >
                <X size={14} /> Cancel
              </button>
            </>
          ) : null}
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: -8 }}>
          {tool === 'select' && 'Click a hotspot to inspect it, or drag pins/boxes to reposition.'}
          {tool === 'pin' && 'Click anywhere on the exhibit image to drop a percentage-anchored pin.'}
          {tool === 'rect' && 'Click and drag across the image to draw a rectangular hotspot zone.'}
          {tool === 'polygon' &&
            'Click 3 or more points around a feature, then click Finish to save the polygon.'}
        </div>

        {bgAsset ? (
          <div
            ref={canvasRef}
            className="hotspot-editor-canvas"
            style={{
              cursor:
                tool === 'pin' || tool === 'rect' || tool === 'polygon' ? 'crosshair' : 'default',
            }}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
          >
            <img src={bgAsset.url} alt={bgAsset.altText || 'Background canvas'} draggable={false} />

            {/* Existing Polygons + Draft Polygon SVG */}
            <svg
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                zIndex: 6,
              }}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              {page.hotspots
                .filter((h) => h.shape === 'polygon' && h.points && h.points.length >= 3)
                .map((hs) => (
                  <polygon
                    key={hs.id}
                    points={(hs.points ?? []).map((p) => `${p.x},${p.y}`).join(' ')}
                    fill={
                      selectedId === hs.id
                        ? 'rgba(62, 201, 130, 0.3)'
                        : 'rgba(217, 155, 38, 0.22)'
                    }
                    stroke={selectedId === hs.id ? '#3ec982' : '#ebb244'}
                    strokeWidth="0.55"
                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(hs.id);
                    }}
                  />
                ))}

              {draftPolygon.length > 0 ? (
                <polyline
                  points={draftPolygon.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(62, 201, 130, 0.16)"
                  stroke="#3ec982"
                  strokeWidth="0.6"
                  strokeDasharray="1 0.6"
                />
              ) : null}
            </svg>

            {/* Draft Rectangle Preview */}
            {draftRect ? (
              <div
                className="editor-rect-marker selected"
                style={{
                  left: `${draftRect.x}%`,
                  top: `${draftRect.y}%`,
                  width: `${draftRect.width}%`,
                  height: `${draftRect.height}%`,
                  pointerEvents: 'none',
                }}
              />
            ) : null}

            {/* Existing Pins & Rectangles */}
            {page.hotspots.map((hs, idx) => {
              const shape = hs.shape || 'circle';
              if (shape === 'rect') {
                return (
                  <div
                    key={hs.id}
                    className={`editor-rect-marker ${selectedId === hs.id ? 'selected' : ''}`}
                    style={{
                      left: `${hs.x}%`,
                      top: `${hs.y}%`,
                      width: `${hs.width || 14}%`,
                      height: `${hs.height || 12}%`,
                    }}
                    onPointerDown={(e) => {
                      if (tool !== 'select') return;
                      e.stopPropagation();
                      setSelectedId(hs.id);
                      if (!readOnly) {
                        const pt = toPercent(e.clientX, e.clientY);
                        setDragging({
                          hotspotId: hs.id,
                          offsetX: pt.x - hs.x,
                          offsetY: pt.y - hs.y,
                        });
                      }
                    }}
                  >
                    <span
                      style={{
                        background: 'rgba(16, 22, 29, 0.9)',
                        color: '#ebb244',
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: 4,
                      }}
                    >
                      {idx + 1}. {hs.label}
                    </span>
                  </div>
                );
              }

              const pos =
                shape === 'polygon' && hs.points && hs.points.length >= 3
                  ? getPolygonCenter(hs.points)
                  : { x: hs.x, y: hs.y };

              return (
                <button
                  key={hs.id}
                  type="button"
                  className={`editor-pin-marker ${selectedId === hs.id ? 'selected' : ''}`}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  title={`${idx + 1}. ${hs.label} (${pos.x}%, ${pos.y}%)`}
                  onPointerDown={(e) => {
                    if (tool !== 'select') return;
                    e.stopPropagation();
                    setSelectedId(hs.id);
                    if (!readOnly && shape === 'circle') {
                      setDragging({ hotspotId: hs.id, offsetX: 0, offsetY: 0 });
                    }
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="alert-box info">
            Select a <strong>Background Image</strong> for this page in the <em>Details & Pages</em>{' '}
            or <em>Media Library</em> tab before placing visual hotspots.
          </div>
        )}
      </div>

      {/* Right Column: Hotspot List + Inspector */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="cms-card">
          <h3>Hotspots ({page.hotspots.length})</h3>
          {page.hotspots.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              No hotspots yet. Choose <strong>Place Pin</strong>, <strong>Draw Box</strong>, or{' '}
              <strong>Draw Polygon</strong> and click on the image.
            </p>
          ) : (
            <div className="editor-hotspot-list">
              {page.hotspots.map((hs, idx) => (
                <div
                  key={hs.id}
                  className={`editor-hotspot-row ${selectedId === hs.id ? 'selected' : ''}`}
                  onClick={() => setSelectedId(hs.id)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {idx + 1}. {hs.label || 'Unnamed'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {hs.shape || 'circle'} · ({hs.x}%, {hs.y}%) · {hs.action}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={readOnly || idx === 0}
                      aria-label="Move hotspot up"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveHotspot(idx, -1);
                      }}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={readOnly || idx === page.hotspots.length - 1}
                      aria-label="Move hotspot down"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveHotspot(idx, 1);
                      }}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={readOnly}
                      aria-label="Delete hotspot"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteHotspot(hs.id);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {selectedHotspot ? (
          <div className="cms-card">
            <h3>Selected Hotspot Inspector</h3>
            <div className="form-grid-2">
              <div className="field">
                <label>Pin Label</label>
                <input
                  value={selectedHotspot.label}
                  disabled={readOnly}
                  onChange={(e) => updateSelected({ label: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Shape</label>
                <select
                  value={selectedHotspot.shape || 'circle'}
                  disabled={readOnly}
                  onChange={(e) => {
                    const shape = e.target.value as HotspotShape;
                    updateSelected({
                      shape,
                      width: shape === 'rect' ? selectedHotspot.width || 16 : undefined,
                      height: shape === 'rect' ? selectedHotspot.height || 14 : undefined,
                    });
                  }}
                >
                  <option value="circle">Circle Pin</option>
                  <option value="rect">Rectangle Zone</option>
                  <option value="polygon">Polygon Area</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>X (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={selectedHotspot.x}
                  disabled={readOnly}
                  onChange={(e) => updateSelected({ x: clampPercent(Number(e.target.value)) })}
                />
              </div>
              <div className="field">
                <label>Y (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={selectedHotspot.y}
                  disabled={readOnly}
                  onChange={(e) => updateSelected({ y: clampPercent(Number(e.target.value)) })}
                />
              </div>
            </div>

            {selectedHotspot.shape === 'rect' ? (
              <div className="form-grid-2">
                <div className="field">
                  <label>Width (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    max={100}
                    value={selectedHotspot.width ?? 16}
                    disabled={readOnly}
                    onChange={(e) =>
                      updateSelected({ width: clampPercent(Number(e.target.value)) })
                    }
                  />
                </div>
                <div className="field">
                  <label>Height (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    max={100}
                    value={selectedHotspot.height ?? 14}
                    disabled={readOnly}
                    onChange={(e) =>
                      updateSelected({ height: clampPercent(Number(e.target.value)) })
                    }
                  />
                </div>
              </div>
            ) : null}

            <div className="field">
              <label>Action on Tap</label>
              <select
                value={selectedHotspot.action}
                disabled={readOnly}
                onChange={(e) => updateSelected({ action: e.target.value as HotspotAction })}
              >
                <option value="open_modal">Open Slide-Over Detail Drawer</option>
                <option value="open_page">Navigate to Another Page</option>
                <option value="play_video">Play Video in Detail Drawer</option>
              </select>
            </div>

            {selectedHotspot.action === 'open_page' ? (
              <div className="field">
                <label>Target Page</label>
                <select
                  value={selectedHotspot.targetPageId || ''}
                  disabled={readOnly}
                  onChange={(e) => updateSelected({ targetPageId: e.target.value || undefined })}
                >
                  <option value="">— Select page —</option>
                  {exhibit.pages.map((p) => (
                    <option key={p.pageId} value={p.pageId}>
                      {p.headline || p.pageId}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="field">
              <label>Drawer Headline</label>
              <input
                value={selectedHotspot.title}
                disabled={readOnly}
                onChange={(e) => updateSelected({ title: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Drawer Interpretation Copy</label>
              <textarea
                value={selectedHotspot.text}
                disabled={readOnly}
                onChange={(e) => updateSelected({ text: e.target.value })}
              />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>Secondary Image</label>
                <select
                  value={selectedHotspot.mediaId || ''}
                  disabled={readOnly}
                  onChange={(e) => updateSelected({ mediaId: e.target.value || undefined })}
                >
                  <option value="">None</option>
                  {imageAssets.map(([id, m]) => (
                    <option key={id} value={id}>
                      {id} {m.caption ? `(${m.caption.slice(0, 26)})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Video Asset</label>
                <select
                  value={selectedHotspot.videoMediaId || ''}
                  disabled={readOnly}
                  onChange={(e) => updateSelected({ videoMediaId: e.target.value || undefined })}
                >
                  <option value="">None</option>
                  {videoAssets.map(([id, m]) => (
                    <option key={id} value={id}>
                      {id} {m.caption ? `(${m.caption.slice(0, 26)})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
