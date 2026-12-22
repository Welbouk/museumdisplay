import { describe, expect, it } from 'vitest';
import {
  SCHEMA_VERSION,
  canRoleDeleteExhibit,
  canRoleEditExhibit,
  canRoleManageUsers,
  canRoleTransitionStatus,
  clampPercent,
  normalizeExhibit,
  slugify,
  validateExhibitForStatus,
} from '../types/exhibit';
import { SEED_EXHIBITS } from '../data/seedExhibits';
import {
  VIDEO_MAX_BYTES,
  calculateScaledDimensions,
  computeSha256Hex,
  validateCaptionsForUpload,
  validateVideoForUpload,
} from '../lib/mediaHygiene';

describe('Versioned Exhibit Schema & Role Rules', () => {
  it('normalizes raw Firestore documents into schemaVersion 1', () => {
    const normalized = normalizeExhibit('test-id', {
      title: 'Test Exhibit',
      status: 'published',
      order: 2,
      pages: [
        {
          pageId: 'p1',
          layout: 'hotspot-canvas',
          headline: 'Main',
          bodyText: 'Details',
          backgroundMediaId: 'm1',
          buttons: [],
          hotspots: [{ id: 'h1', x: 140, y: -12, label: 'Edge', title: 'T', text: 'B', action: 'open_modal' }],
        },
      ],
      media: {},
    });

    expect(normalized.schemaVersion).toBe(SCHEMA_VERSION);
    expect(normalized.pages[0].hotspots[0].x).toBe(100);
    expect(normalized.pages[0].hotspots[0].y).toBe(0);
    expect(clampPercent(42.346)).toBe(42.35);
    expect(slugify('The Butterwalk (1640)!')).toBe('the-butterwalk-1640');
  });

  it('requires altText and credit on media before in_review or published', () => {
    const exhibit = structuredClone(SEED_EXHIBITS[0]);
    exhibit.media['img-butterwalk-elevation'].altText = '';
    exhibit.media['img-butterwalk-elevation'].credit = '   ';

    // Drafts may still be saved while work is in progress
    const draftIssues = validateExhibitForStatus(exhibit, 'draft');
    expect(draftIssues.filter((i) => i.severity === 'error')).toHaveLength(0);

    // Review and Published strictly enforce altText and credit
    const reviewIssues = validateExhibitForStatus(exhibit, 'in_review');
    expect(reviewIssues.some((i) => i.field.endsWith('.altText'))).toBe(true);
    expect(reviewIssues.some((i) => i.field.endsWith('.credit'))).toBe(true);

    const publishIssues = validateExhibitForStatus(exhibit, 'published');
    expect(publishIssues.length).toBeGreaterThanOrEqual(2);
  });

  it('passes validation for complete seed exhibits', () => {
    for (const exhibit of SEED_EXHIBITS) {
      expect(validateExhibitForStatus(exhibit, 'published')).toHaveLength(0);
    }
  });

  it('enforces contributor, editor, and admin role permissions', () => {
    expect(canRoleEditExhibit('contributor', 'draft')).toBe(true);
    expect(canRoleEditExhibit('contributor', 'in_review')).toBe(true);
    expect(canRoleEditExhibit('contributor', 'published')).toBe(false);
    expect(canRoleTransitionStatus('contributor', 'draft', 'in_review')).toBe(true);
    expect(canRoleTransitionStatus('contributor', 'in_review', 'published')).toBe(false);
    expect(canRoleDeleteExhibit('contributor')).toBe(false);
    expect(canRoleManageUsers('contributor')).toBe(false);

    expect(canRoleEditExhibit('editor', 'published')).toBe(true);
    expect(canRoleTransitionStatus('editor', 'in_review', 'published')).toBe(true);
    expect(canRoleDeleteExhibit('editor')).toBe(true);
    expect(canRoleManageUsers('editor')).toBe(false);

    expect(canRoleManageUsers('admin')).toBe(true);
    expect(canRoleDeleteExhibit('admin')).toBe(true);
  });
});

describe('Client-Side Media Hygiene', () => {
  it('scales oversized image dimensions while preserving aspect ratio', () => {
    const scaled = calculateScaledDimensions(5120, 2880, 2560);
    expect(scaled).toEqual({ width: 2560, height: 1440, resized: true });

    const untouched = calculateScaledDimensions(1600, 900, 2560);
    expect(untouched).toEqual({ width: 1600, height: 900, resized: false });
  });

  it('validates video format and rejects oversized or unsupported video files', async () => {
    const badFile = new File(['hello'], 'clip.avi', { type: 'video/x-msvideo' });
    await expect(validateVideoForUpload(badFile)).rejects.toThrow(/Unsupported video format/i);

    const validMp4 = new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], 'intro.mp4', {
      type: 'video/mp4',
    });
    const res = await validateVideoForUpload(validMp4);
    expect(res.mimeType).toBe('video/mp4');
    expect(res.checksum.length).toBeGreaterThanOrEqual(16);

    const oversizedStub = {
      name: 'huge.mp4',
      type: 'video/mp4',
      size: VIDEO_MAX_BYTES + 1024,
    } as File;
    await expect(validateVideoForUpload(oversizedStub)).rejects.toThrow(/exceeds/i);
  });

  it('validates WebVTT subtitle files', async () => {
    const goodVtt = new File(
      ['WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nWelcome to Dartmouth Museum.\n'],
      'captions.vtt',
      { type: 'text/vtt' }
    );
    const parsed = await validateCaptionsForUpload(goodVtt);
    expect(parsed.mimeType).toBe('text/vtt');
    expect(parsed.checksum.length).toBeGreaterThanOrEqual(16);

    const badVtt = new File(['1\n00:00:00,000 --> 00:00:02,000\nNot VTT'], 'captions.vtt', {
      type: 'text/vtt',
    });
    await expect(validateCaptionsForUpload(badVtt)).rejects.toThrow(/WEBVTT/i);
  });

  it('computes deterministic SHA-256 hex checksums', async () => {
    const bytes = new TextEncoder().encode('Dartmouth Museum');
    const h1 = await computeSha256Hex(bytes);
    const h2 = await computeSha256Hex(bytes);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
  });
});
