import JSZip from 'jszip';
import { SCHEMA_VERSION, type Exhibit } from '../types/exhibit';
import { MEDIA_CACHE_NAME } from './cache';
import { computeSha256Hex, readBlobBytes } from './mediaHygiene';

export interface ArchiveFileRecord {
  path: string;
  mediaId?: string;
  type: 'manifest' | 'image' | 'video' | 'captions';
  sha256: string;
  sizeBytes: number;
}

export interface ArchiveManifest {
  archiveFormat: 'dartmouth-museum-exhibit-bundle';
  schemaVersion: typeof SCHEMA_VERSION;
  exportedAt: string;
  exhibitId: string;
  exhibitVersion: number;
  exhibit: Exhibit;
  files: ArchiveFileRecord[];
  warnings: string[];
}

function extensionFromMedia(mimeType?: string, url?: string, fallback = 'bin'): string {
  if (mimeType) {
    if (mimeType.includes('webp')) return 'webp';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
    if (mimeType.includes('png')) return 'png';
    if (mimeType.includes('svg')) return 'svg';
    if (mimeType.includes('avif')) return 'avif';
    if (mimeType.includes('mp4')) return 'mp4';
    if (mimeType.includes('webm')) return 'webm';
    if (mimeType.includes('vtt')) return 'vtt';
  }
  if (url && !url.startsWith('data:')) {
    const clean = url.split('?')[0];
    const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
    if (match) return match[1].toLowerCase();
  }
  return fallback;
}

function decodeDataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('Malformed data URL');
  }
  const header = dataUrl.slice(5, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.endsWith(';base64');
  const mimeType = (isBase64 ? header.slice(0, -7) : header) || 'application/octet-stream';

  if (isBase64) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

async function fetchAssetBlob(url: string): Promise<Blob> {
  if (url.startsWith('data:')) {
    return decodeDataUrlToBlob(url);
  }

  // Prefer Cache Storage when offline
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MEDIA_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        return cached.blob();
      }
    } catch {
      // Fall through to network
    }
  }

  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${url}`);
  }
  return response.blob();
}

/**
 * Builds a complete, self-contained .zip archive containing:
 * - manifest.json (versioned exhibit JSON + file inventory + checksums)
 * - checksums.sha256 (standard verification digest list)
 * - media/<mediaId>.<ext> (all images, videos, and optional WebVTT captions)
 */
export async function buildExhibitArchiveZip(exhibit: Exhibit): Promise<{
  blob: Blob;
  fileName: string;
  manifest: ArchiveManifest;
}> {
  const zip = new JSZip();
  const files: ArchiveFileRecord[] = [];
  const warnings: string[] = [];

  const mediaFolder = zip.folder('media');

  for (const [mediaId, asset] of Object.entries(exhibit.media)) {
    if (!asset.url) {
      warnings.push(`Skipped media "${mediaId}": empty URL.`);
      continue;
    }

    try {
      const blob = await fetchAssetBlob(asset.url);
      const bytes = await readBlobBytes(blob);
      const ext = extensionFromMedia(
        asset.mimeType || blob.type,
        asset.url,
        asset.type === 'video' ? 'mp4' : 'webp'
      );
      const relPath = `media/${mediaId}.${ext}`;
      const sha256 = await computeSha256Hex(bytes);

      mediaFolder?.file(`${mediaId}.${ext}`, bytes);
      files.push({
        path: relPath,
        mediaId,
        type: asset.type,
        sha256,
        sizeBytes: bytes.byteLength,
      });
    } catch (err) {
      warnings.push(
        `Could not bundle media "${mediaId}": ${err instanceof Error ? err.message : 'fetch failed'}`
      );
    }

    if (asset.captionsUrl) {
      try {
        const capBlob = await fetchAssetBlob(asset.captionsUrl);
        const capBytes = await readBlobBytes(capBlob);
        const capPath = `media/${mediaId}.vtt`;
        const capSha = await computeSha256Hex(capBytes);
        mediaFolder?.file(`${mediaId}.vtt`, capBytes);
        files.push({
          path: capPath,
          mediaId,
          type: 'captions',
          sha256: capSha,
          sizeBytes: capBytes.byteLength,
        });
      } catch (err) {
        warnings.push(
          `Could not bundle captions for "${mediaId}": ${err instanceof Error ? err.message : 'fetch failed'}`
        );
      }
    }
  }

  const manifest: ArchiveManifest = {
    archiveFormat: 'dartmouth-museum-exhibit-bundle',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    exhibitId: exhibit.id,
    exhibitVersion: exhibit.version,
    exhibit,
    files,
    warnings,
  };

  const manifestJson = JSON.stringify(manifest, null, 2);
  const manifestBytes = new TextEncoder().encode(manifestJson);
  const manifestSha = await computeSha256Hex(manifestBytes);

  zip.file('manifest.json', manifestJson);

  const checksumLines = [
    `${manifestSha}  manifest.json`,
    ...files.map((f) => `${f.sha256}  ${f.path}`),
  ];
  zip.file('checksums.sha256', checksumLines.join('\n') + '\n');

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeSlug = (exhibit.slug || exhibit.id).replace(/[^a-z0-9-_]/gi, '-');
  const fileName = `dartmouth-museum-${safeSlug}-v${exhibit.version}-${dateStamp}.zip`;

  return { blob, fileName, manifest };
}

export async function downloadExhibitArchiveZip(exhibit: Exhibit): Promise<{
  fileName: string;
  fileCount: number;
  warnings: string[];
}> {
  const { blob, fileName, manifest } = await buildExhibitArchiveZip(exhibit);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return {
    fileName,
    fileCount: manifest.files.length + 2, // media files + manifest.json + checksums.sha256
    warnings: manifest.warnings,
  };
}
