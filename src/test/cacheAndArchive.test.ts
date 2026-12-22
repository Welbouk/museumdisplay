import { beforeEach, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { SEED_EXHIBITS } from '../data/seedExhibits';
import {
  MANIFEST_LS_KEY,
  readCachedManifest,
  syncPublishedExhibits,
} from '../lib/cache';
import { buildExhibitArchiveZip } from '../lib/archive';
import { readBlobBytes } from '../lib/mediaHygiene';
import { SCHEMA_VERSION } from '../types/exhibit';

describe('Offline Manifest Cache & Fallback', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('caches only published exhibits sorted by order and falls back seamlessly when offline', async () => {
    const draftCopy = {
      ...structuredClone(SEED_EXHIBITS[0]),
      id: 'hidden-draft',
      status: 'draft' as const,
      order: 0,
    };
    const reversed = [SEED_EXHIBITS[2], draftCopy, SEED_EXHIBITS[0]];

    const onlineResult = await syncPublishedExhibits(async () => ({
      exhibits: reversed,
      source: 'firebase',
    }));

    expect(onlineResult.usedFallback).toBe(false);
    expect(onlineResult.manifest.exhibits.map((e) => e.id)).toEqual([
      'the-butterwalk-1640',
      'dartmouth-harbour-heritage',
    ]);
    expect(localStorage.getItem(MANIFEST_LS_KEY)).toBeTruthy();

    // Now simulate complete offline network failure
    const offlineResult = await syncPublishedExhibits(async () => {
      throw new Error('Network offline');
    });

    expect(offlineResult.usedFallback).toBe(true);
    expect(offlineResult.manifest.source).toBe('cache');
    expect(offlineResult.manifest.exhibits).toHaveLength(2);
    expect(offlineResult.manifest.exhibits[0].id).toBe('the-butterwalk-1640');

    const stored = await readCachedManifest();
    expect(stored?.exhibits).toHaveLength(2);
  });
});

describe('One-Click Archive Export (.zip)', () => {
  it('bundles versioned manifest.json, media assets, and SHA-256 checksums', async () => {
    const exhibit = structuredClone(SEED_EXHIBITS[0]);
    const svgData = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    exhibit.media['img-butterwalk-elevation'].url = svgData;
    exhibit.media['img-butterwalk-chamber'].url = svgData;

    const { blob, fileName, manifest } = await buildExhibitArchiveZip(exhibit);
    expect(fileName).toMatch(/^dartmouth-museum-the-butterwalk-1640-v1-\d{4}-\d{2}-\d{2}\.zip$/);
    expect(manifest.schemaVersion).toBe(SCHEMA_VERSION);
    expect(manifest.files).toHaveLength(2);

    const zip = await JSZip.loadAsync(await readBlobBytes(blob));
    expect(zip.file('manifest.json')).toBeTruthy();
    expect(zip.file('checksums.sha256')).toBeTruthy();
    expect(zip.file('media/img-butterwalk-elevation.svg')).toBeTruthy();
    expect(zip.file('media/img-butterwalk-chamber.svg')).toBeTruthy();

    const checksumsText = await zip.file('checksums.sha256')!.async('string');
    expect(checksumsText).toContain('manifest.json');
    expect(checksumsText).toContain('media/img-butterwalk-elevation.svg');
  });
});
