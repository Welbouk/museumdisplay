export const IMAGE_MAX_DIMENSION = 2560;
export const IMAGE_TARGET_QUALITY = 0.84;
export const IMAGE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB matches storage.rules
export const VIDEO_MAX_BYTES = 150 * 1024 * 1024; // 150 MB matches storage.rules
export const VIDEO_WARN_BYTES = 50 * 1024 * 1024; // 50 MB kiosk cache advisory
export const CAPTIONS_MAX_BYTES = 2 * 1024 * 1024; // 2 MB matches storage.rules

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/avif',
  'image/svg+xml',
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

export interface PreparedImageResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  originalBytes: number;
  processedBytes: number;
  checksum: string;
  wasResized: boolean;
  wasReencoded: boolean;
}

export interface PreparedVideoResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  durationSec: number;
  sizeBytes: number;
  checksum: string;
  warnings: string[];
}

export interface PreparedCaptionsResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
}

/**
 * Reads any Blob/File as Uint8Array, falling back to FileReader for older/jsdom environments.
 */
export async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error('Failed to read binary file contents.'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Reads any Blob/File as UTF-8 text, falling back to FileReader for older/jsdom environments.
 */
export async function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read text file contents.'));
    reader.readAsText(blob);
  });
}

/**
 * Pure TypeScript FIPS 180-4 SHA-256 fallback (used when WebCrypto is unavailable,
 * e.g. non-HTTPS local LAN kiosks or cross-realm test runners).
 */
function sha256PureHex(bytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

/**
 * Computes a lowercase hex SHA-256 checksum for any Blob or ArrayBuffer.
 */
export async function computeSha256Hex(data: Blob | ArrayBuffer | Uint8Array): Promise<string> {
  let bytes: Uint8Array;
  if (data instanceof Blob) {
    bytes = await readBlobBytes(data);
  } else if (data instanceof ArrayBuffer) {
    bytes = new Uint8Array(data);
  } else {
    bytes = data;
  }

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to pure FIPS 180-4 SHA-256 implementation
    }
  }

  return sha256PureHex(bytes);
}

export function calculateScaledDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimension = IMAGE_MAX_DIMENSION
): { width: number; height: number; resized: boolean } {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return { width: naturalWidth, height: naturalHeight, resized: false };
  }
  const longest = Math.max(naturalWidth, naturalHeight);
  if (longest <= maxDimension) {
    return { width: naturalWidth, height: naturalHeight, resized: false };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
    resized: true,
  };
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file. Please verify it is a valid image.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function replaceExtension(fileName: string, newExt: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  return `${base}.${newExt}`;
}

/**
 * Client-side image hygiene:
 * - Validates MIME type
 * - Scales oversized raster images down to max 2560px while preserving aspect ratio
 * - Compresses to WebP (with JPEG fallback) when smaller or resized
 * - Enforces 15 MB upload cap and computes SHA-256 checksum
 */
export async function prepareImageForUpload(
  file: File,
  maxDimension = IMAGE_MAX_DIMENSION,
  quality = IMAGE_TARGET_QUALITY
): Promise<PreparedImageResult> {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]) &&
    !file.type.startsWith('image/')
  ) {
    throw new Error(`Unsupported image type "${file.type || 'unknown'}". Use WebP, JPEG, PNG, or SVG.`);
  }

  // Keep SVG vector diagrams crisp without rasterizing
  if (file.type === 'image/svg+xml') {
    if (file.size > IMAGE_MAX_BYTES) {
      throw new Error(`SVG file exceeds the ${formatBytes(IMAGE_MAX_BYTES)} limit.`);
    }
    const checksum = await computeSha256Hex(file);
    return {
      blob: file,
      fileName: file.name,
      mimeType: 'image/svg+xml',
      width: 1600,
      height: 1000,
      originalBytes: file.size,
      processedBytes: file.size,
      checksum,
      wasResized: false,
      wasReencoded: false,
    };
  }

  const img = await loadImageElement(file);
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  const scaled = calculateScaledDimensions(naturalWidth, naturalHeight, maxDimension);

  const canvas = document.createElement('canvas');
  canvas.width = scaled.width;
  canvas.height = scaled.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser Canvas 2D context is unavailable for image optimization.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, scaled.width, scaled.height);

  // Prefer WebP for crisp museum archival photography at small sizes; fall back to JPEG
  let encoded = await canvasToBlob(canvas, 'image/webp', quality);
  let targetMime = 'image/webp';
  let targetExt = 'webp';

  if (!encoded || encoded.type !== 'image/webp') {
    encoded = await canvasToBlob(canvas, 'image/jpeg', quality);
    targetMime = 'image/jpeg';
    targetExt = 'jpg';
  }

  let finalBlob: Blob = file;
  let finalMime = file.type;
  let finalName = file.name;
  let wasReencoded = false;

  if (encoded && (scaled.resized || encoded.size < file.size || file.size > IMAGE_MAX_BYTES)) {
    finalBlob = encoded;
    finalMime = targetMime;
    finalName = replaceExtension(file.name, targetExt);
    wasReencoded = true;
  }

  if (finalBlob.size > IMAGE_MAX_BYTES) {
    // One stronger compression pass before rejecting
    const tighter = await canvasToBlob(canvas, targetMime, 0.7);
    if (tighter && tighter.size <= IMAGE_MAX_BYTES) {
      finalBlob = tighter;
      finalMime = targetMime;
      finalName = replaceExtension(file.name, targetExt);
      wasReencoded = true;
    } else {
      throw new Error(
        `Optimized image (${formatBytes(finalBlob.size)}) still exceeds the ${formatBytes(IMAGE_MAX_BYTES)} storage limit.`
      );
    }
  }

  const checksum = await computeSha256Hex(finalBlob);

  return {
    blob: finalBlob,
    fileName: finalName,
    mimeType: finalMime,
    width: scaled.width,
    height: scaled.height,
    originalBytes: file.size,
    processedBytes: finalBlob.size,
    checksum,
    wasResized: scaled.resized,
    wasReencoded,
  };
}

function probeVideoMetadata(
  file: Blob
): Promise<{ width: number; height: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
    };

    video.onloadedmetadata = () => {
      const durationSec = Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : 0;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;
      cleanup();
      resolve({ width, height, durationSec });
    };

    video.onerror = () => {
      cleanup();
      reject(
        new Error(
          'Browser could not read video metadata. Ensure the file is encoded as MP4 (H.264/AAC) or WebM (VP9/Opus).'
        )
      );
    };

    video.src = url;
  });
}

/**
 * Validates kiosk video format (MP4/H.264 or WebM), checks size caps, reads metadata, and hashes bytes.
 */
export async function validateVideoForUpload(file: File): Promise<PreparedVideoResult> {
  const lowerName = file.name.toLowerCase();
  const mimeAllowed = ALLOWED_VIDEO_MIME_TYPES.includes(
    file.type as (typeof ALLOWED_VIDEO_MIME_TYPES)[number]
  );
  const extAllowed = lowerName.endsWith('.mp4') || lowerName.endsWith('.webm');

  if (!mimeAllowed && !extAllowed) {
    throw new Error(
      `Unsupported video format "${file.type || file.name}". Please upload MP4 (H.264) or WebM.`
    );
  }

  if (file.size === 0) {
    throw new Error('Video file is empty (0 bytes).');
  }

  if (file.size > VIDEO_MAX_BYTES) {
    throw new Error(
      `Video file (${formatBytes(file.size)}) exceeds the ${formatBytes(VIDEO_MAX_BYTES)} maximum limit. Transcode to 1080p H.264 MP4 before uploading.`
    );
  }

  const warnings: string[] = [];
  if (file.size > VIDEO_WARN_BYTES) {
    warnings.push(
      `Large video (${formatBytes(file.size)}). For smooth offline kiosk caching, consider compressing below 50 MB.`
    );
  }

  const mimeType =
    file.type === 'video/mp4' || file.type === 'video/webm'
      ? file.type
      : lowerName.endsWith('.webm')
        ? 'video/webm'
        : 'video/mp4';

  let width = 1920;
  let height = 1080;
  let durationSec = 0;

  if (typeof document !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const meta = await probeVideoMetadata(file);
      width = meta.width;
      height = meta.height;
      durationSec = meta.durationSec;
    } catch (err) {
      warnings.push(err instanceof Error ? err.message : 'Could not probe video metadata.');
    }
  }

  const checksum = await computeSha256Hex(file);

  return {
    blob: file,
    fileName: file.name,
    mimeType,
    width,
    height,
    durationSec,
    sizeBytes: file.size,
    checksum,
    warnings,
  };
}

/**
 * Validates WebVTT (.vtt) subtitle/caption tracks for accessible museum video playback.
 */
export async function validateCaptionsForUpload(file: File): Promise<PreparedCaptionsResult> {
  if (!file.name.toLowerCase().endsWith('.vtt') && file.type !== 'text/vtt') {
    throw new Error('Captions must be a WebVTT (.vtt) file.');
  }
  if (file.size === 0 || file.size > CAPTIONS_MAX_BYTES) {
    throw new Error(`Caption file must be between 1 byte and ${formatBytes(CAPTIONS_MAX_BYTES)}.`);
  }

  const text = await readBlobText(file);
  if (!text.trimStart().startsWith('WEBVTT')) {
    throw new Error('Invalid WebVTT file: file must begin with the "WEBVTT" header.');
  }

  const checksum = await computeSha256Hex(file);
  return {
    blob: new Blob([text], { type: 'text/vtt' }),
    fileName: file.name,
    mimeType: 'text/vtt',
    sizeBytes: file.size,
    checksum,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
