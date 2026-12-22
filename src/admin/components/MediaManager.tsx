import { useState } from 'react';
import { AlertTriangle, Film, ImagePlus, Subtitles, Trash2 } from 'lucide-react';
import {
  generateId,
  type Exhibit,
  type MediaAsset,
} from '../../types/exhibit';
import {
  formatBytes,
  prepareImageForUpload,
  validateCaptionsForUpload,
  validateVideoForUpload,
} from '../../lib/mediaHygiene';
import { deleteStorageFile, uploadExhibitMedia } from '../../lib/firebase';

interface MediaManagerProps {
  exhibit: Exhibit;
  readOnly: boolean;
  canDelete: boolean;
  onChangeExhibit: (updated: Exhibit) => void;
  onUseAsPageBackground?: (mediaId: string) => void;
}

export function MediaManager({
  exhibit,
  readOnly,
  canDelete,
  onChangeExhibit,
  onUseAsPageBackground,
}: MediaManagerProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(
    null
  );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || readOnly) return;

    setBusy(true);
    setFeedback(null);
    try {
      const prepared = await prepareImageForUpload(file);
      const uploaded = await uploadExhibitMedia(
        exhibit.id,
        prepared.fileName,
        prepared.blob,
        prepared.mimeType
      );
      const mediaId = generateId('img');
      const asset: MediaAsset = {
        type: 'image',
        url: uploaded.url,
        storagePath: uploaded.storagePath,
        altText: '',
        caption: file.name.replace(/\.[^.]+$/, ''),
        credit: '',
        checksum: prepared.checksum,
        width: prepared.width,
        height: prepared.height,
        durationSec: null,
        mimeType: prepared.mimeType,
        sizeBytes: prepared.processedBytes,
      };

      onChangeExhibit({
        ...exhibit,
        media: { ...exhibit.media, [mediaId]: asset },
      });

      const savings =
        prepared.wasReencoded || prepared.wasResized
          ? `Optimized ${formatBytes(prepared.originalBytes)} → ${formatBytes(prepared.processedBytes)} (${prepared.width}×${prepared.height}).`
          : `Uploaded ${formatBytes(prepared.processedBytes)} (${prepared.width}×${prepared.height}).`;
      setFeedback({
        type: 'success',
        text: `${savings} Add required Alt Text and Credit before submitting for review.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Image upload failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || readOnly) return;

    setBusy(true);
    setFeedback(null);
    try {
      const prepared = await validateVideoForUpload(file);
      const uploaded = await uploadExhibitMedia(
        exhibit.id,
        prepared.fileName,
        prepared.blob,
        prepared.mimeType
      );
      const mediaId = generateId('vid');
      const asset: MediaAsset = {
        type: 'video',
        url: uploaded.url,
        storagePath: uploaded.storagePath,
        altText: '',
        caption: file.name.replace(/\.[^.]+$/, ''),
        credit: '',
        checksum: prepared.checksum,
        width: prepared.width,
        height: prepared.height,
        durationSec: prepared.durationSec,
        mimeType: prepared.mimeType,
        sizeBytes: prepared.sizeBytes,
      };

      onChangeExhibit({
        ...exhibit,
        media: { ...exhibit.media, [mediaId]: asset },
      });

      const warnSuffix = prepared.warnings.length > 0 ? ` Note: ${prepared.warnings.join(' ')}` : '';
      setFeedback({
        type: 'success',
        text: `Uploaded video (${formatBytes(prepared.sizeBytes)}, ${prepared.durationSec}s). Add required Alt Text & Credit.${warnSuffix}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Video upload failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCaptionsUpload = async (mediaId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || readOnly) return;

    setBusy(true);
    setFeedback(null);
    try {
      const prepared = await validateCaptionsForUpload(file);
      const uploaded = await uploadExhibitMedia(
        exhibit.id,
        prepared.fileName,
        prepared.blob,
        prepared.mimeType
      );
      const current = exhibit.media[mediaId];
      if (!current) return;
      onChangeExhibit({
        ...exhibit,
        media: {
          ...exhibit.media,
          [mediaId]: {
            ...current,
            captionsUrl: uploaded.url,
            captionsStoragePath: uploaded.storagePath,
            captionsLabel: 'English captions',
          },
        },
      });
      setFeedback({ type: 'success', text: `Attached WebVTT captions to ${mediaId}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Caption upload failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const updateAsset = (mediaId: string, patch: Partial<MediaAsset>) => {
    if (readOnly) return;
    const current = exhibit.media[mediaId];
    if (!current) return;
    onChangeExhibit({
      ...exhibit,
      media: {
        ...exhibit.media,
        [mediaId]: { ...current, ...patch },
      },
    });
  };

  const removeAsset = async (mediaId: string) => {
    if (readOnly || !canDelete) return;
    const asset = exhibit.media[mediaId];
    if (asset?.storagePath) {
      await deleteStorageFile(asset.storagePath);
    }
    if (asset?.captionsStoragePath) {
      await deleteStorageFile(asset.captionsStoragePath);
    }
    const nextMedia = { ...exhibit.media };
    delete nextMedia[mediaId];
    onChangeExhibit({ ...exhibit, media: nextMedia });
  };

  const entries = Object.entries(exhibit.media);

  return (
    <div className="cms-card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2>Exhibit Media Library ({entries.length})</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Images auto-resize to max 2560px WebP/JPEG. Videos accept MP4 (H.264) or WebM up to 150
            MB. Alt Text and Credit are required before review or publication.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label className={`btn btn-primary ${busy || readOnly ? 'disabled' : ''}`}>
            <ImagePlus size={16} />
            {busy ? 'Processing…' : 'Upload Image'}
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png,image/avif,image/svg+xml"
              disabled={busy || readOnly}
              onChange={handleImageUpload}
              style={{ display: 'none' }}
            />
          </label>

          <label className={`btn ${busy || readOnly ? 'disabled' : ''}`}>
            <Film size={16} />
            Upload Video (MP4/WebM)
            <input
              type="file"
              accept="video/mp4,video/webm,.mp4,.webm"
              disabled={busy || readOnly}
              onChange={handleVideoUpload}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {feedback ? <div className={`alert-box ${feedback.type}`}>{feedback.text}</div> : null}

      {entries.length === 0 ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
          No media uploaded for this exhibit yet.
        </p>
      ) : (
        <div className="media-grid">
          {entries.map(([mediaId, asset]) => {
            const missingAlt = !asset.altText.trim();
            const missingCredit = !asset.credit.trim();
            const hasHygieneIssue = missingAlt || missingCredit;

            return (
              <div
                key={mediaId}
                className={`media-card ${hasHygieneIssue ? 'missing-meta' : ''}`}
              >
                <div className="media-thumb-box">
                  {asset.type === 'video' ? (
                    <video src={asset.url} controls muted preload="metadata" />
                  ) : (
                    <img src={asset.url} alt={asset.altText || mediaId} />
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <code style={{ fontSize: 12, color: 'var(--brass-bright)' }}>{mediaId}</code>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {asset.type.toUpperCase()} · {asset.width}×{asset.height}
                    {asset.durationSec ? ` · ${asset.durationSec}s` : ''}
                  </span>
                </div>

                {hasHygieneIssue ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      color: '#f49b94',
                    }}
                  >
                    <AlertTriangle size={14} />
                    Required before review:{' '}
                    {[missingAlt && 'Alt Text', missingCredit && 'Credit']
                      .filter(Boolean)
                      .join(' & ')}
                  </div>
                ) : null}

                <div className="field">
                  <label>Alt Text *</label>
                  <input
                    value={asset.altText}
                    placeholder="Describe this image/video for accessibility"
                    disabled={readOnly}
                    onChange={(e) => updateAsset(mediaId, { altText: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label>Credit / Attribution *</label>
                  <input
                    value={asset.credit}
                    placeholder="e.g., Dartmouth Museum Archive"
                    disabled={readOnly}
                    onChange={(e) => updateAsset(mediaId, { credit: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label>Visitor Caption</label>
                  <input
                    value={asset.caption}
                    placeholder="Optional display caption"
                    disabled={readOnly}
                    onChange={(e) => updateAsset(mediaId, { caption: e.target.value })}
                  />
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                  SHA-256: {asset.checksum ? `${asset.checksum.slice(0, 16)}…` : 'n/a'}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
                  {asset.type === 'image' && onUseAsPageBackground ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={readOnly}
                      onClick={() => onUseAsPageBackground(mediaId)}
                    >
                      Set as Page Background
                    </button>
                  ) : null}

                  {asset.type === 'video' ? (
                    <label className="btn btn-sm">
                      <Subtitles size={13} />
                      {asset.captionsUrl ? 'Replace .vtt' : 'Add .vtt Captions'}
                      <input
                        type="file"
                        accept=".vtt,text/vtt"
                        disabled={busy || readOnly}
                        onChange={(e) => handleCaptionsUpload(mediaId, e)}
                        style={{ display: 'none' }}
                      />
                    </label>
                  ) : null}

                  {canDelete ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={readOnly}
                      onClick={() => removeAsset(mediaId)}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
