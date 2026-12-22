export const SCHEMA_VERSION = 1 as const;

export type ExhibitStatus = 'draft' | 'in_review' | 'published' | 'archived';

export type UserRole = 'contributor' | 'editor' | 'admin';

export type PageLayout = 'hotspot-canvas' | 'gallery' | 'video-feature' | 'article';

export type HotspotShape = 'circle' | 'rect' | 'polygon';

export type HotspotAction = 'open_modal' | 'open_page' | 'play_video';

export type ButtonAction = 'open_modal' | 'open_page' | 'play_video' | 'reset';

export interface PolygonPoint {
  x: number;
  y: number;
}

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  shape?: HotspotShape;
  width?: number;
  height?: number;
  points?: PolygonPoint[];
  label: string;
  title: string;
  text: string;
  mediaId?: string;
  videoMediaId?: string;
  action: HotspotAction;
  targetPageId?: string;
}

export interface PageButton {
  id: string;
  label: string;
  action: ButtonAction;
  targetPageId?: string;
  title?: string;
  text?: string;
  mediaId?: string;
  videoMediaId?: string;
}

export interface ExhibitPage {
  pageId: string;
  layout: PageLayout;
  headline: string;
  bodyText: string;
  backgroundMediaId: string;
  galleryMediaIds?: string[];
  videoMediaId?: string;
  buttons: PageButton[];
  hotspots: Hotspot[];
}

export interface MediaAsset {
  type: 'image' | 'video';
  url: string;
  storagePath: string;
  altText: string;
  caption: string;
  credit: string;
  checksum: string;
  width: number;
  height: number;
  durationSec: number | null;
  mimeType?: string;
  sizeBytes?: number;
  captionsUrl?: string;
  captionsStoragePath?: string;
  captionsLabel?: string;
}

export interface ExhibitDocument {
  schemaVersion: typeof SCHEMA_VERSION;
  title: string;
  slug: string;
  summary: string;
  status: ExhibitStatus;
  order: number;
  updatedAt: string;
  updatedBy: string;
  publishedAt: string | null;
  version: number;
  pages: ExhibitPage[];
  media: Record<string, MediaAsset>;
}

export interface Exhibit extends ExhibitDocument {
  id: string;
}

export interface ExhibitRevision {
  revId: string;
  version: number;
  savedAt: string;
  savedBy: string;
  note: string;
  snapshot: ExhibitDocument;
}

export interface StaffUser {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  updatedAt?: string;
}

export interface ValidationIssue {
  field: string;
  message: string;
  severity: 'error' | 'warning';
  mediaId?: string;
  pageId?: string;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)) * 100) / 100;
}

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled-exhibit';
}

export function generateId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}`;
}

export function createEmptyPage(layout: PageLayout = 'hotspot-canvas'): ExhibitPage {
  return {
    pageId: generateId('page'),
    layout,
    headline: 'New Gallery Page',
    bodyText: 'Add visitor-friendly interpretation text for this screen.',
    backgroundMediaId: '',
    galleryMediaIds: [],
    videoMediaId: '',
    buttons: [],
    hotspots: [],
  };
}

export function createEmptyExhibit(updatedBy: string, order = 10): Exhibit {
  const now = new Date().toISOString();
  return {
    id: generateId('exhibit'),
    schemaVersion: SCHEMA_VERSION,
    title: 'Untitled Exhibit',
    slug: `untitled-exhibit-${Date.now().toString(36).slice(-4)}`,
    summary: '',
    status: 'draft',
    order,
    updatedAt: now,
    updatedBy,
    publishedAt: null,
    version: 1,
    pages: [createEmptyPage('hotspot-canvas')],
    media: {},
  };
}

export function extractDocumentPayload(exhibit: Exhibit): ExhibitDocument {
  const { id: _ignored, ...doc } = exhibit;
  return {
    ...doc,
    schemaVersion: SCHEMA_VERSION,
  };
}

function toIsoString(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

export function normalizeExhibit(id: string, raw: Record<string, unknown>): Exhibit {
  const now = new Date().toISOString();
  const statusVal = raw.status;
  const status: ExhibitStatus =
    statusVal === 'draft' ||
    statusVal === 'in_review' ||
    statusVal === 'published' ||
    statusVal === 'archived'
      ? statusVal
      : 'draft';

  const pagesRaw = Array.isArray(raw.pages) ? raw.pages : [];
  const pages: ExhibitPage[] = pagesRaw.map((p, idx) => {
    const page = (p ?? {}) as Record<string, unknown>;
    const layoutVal = page.layout;
    const layout: PageLayout =
      layoutVal === 'hotspot-canvas' ||
      layoutVal === 'gallery' ||
      layoutVal === 'video-feature' ||
      layoutVal === 'article'
        ? layoutVal
        : 'hotspot-canvas';

    const hotspotsRaw = Array.isArray(page.hotspots) ? page.hotspots : [];
    const hotspots: Hotspot[] = hotspotsRaw.map((h, hIdx) => {
      const hs = (h ?? {}) as Record<string, unknown>;
      const shapeVal = hs.shape;
      const shape: HotspotShape =
        shapeVal === 'circle' || shapeVal === 'rect' || shapeVal === 'polygon'
          ? shapeVal
          : 'circle';
      const actionVal = hs.action;
      const action: HotspotAction =
        actionVal === 'open_modal' || actionVal === 'open_page' || actionVal === 'play_video'
          ? actionVal
          : 'open_modal';

      const points = Array.isArray(hs.points)
        ? hs.points
            .filter(
              (pt): pt is { x: number; y: number } =>
                Boolean(pt) &&
                typeof (pt as { x: unknown }).x === 'number' &&
                typeof (pt as { y: unknown }).y === 'number'
            )
            .map((pt) => ({ x: clampPercent(pt.x), y: clampPercent(pt.y) }))
        : undefined;

      return {
        id: typeof hs.id === 'string' && hs.id ? hs.id : `hs-${idx}-${hIdx}`,
        x: clampPercent(typeof hs.x === 'number' ? hs.x : 50),
        y: clampPercent(typeof hs.y === 'number' ? hs.y : 50),
        shape,
        width: typeof hs.width === 'number' ? clampPercent(hs.width) : undefined,
        height: typeof hs.height === 'number' ? clampPercent(hs.height) : undefined,
        points,
        label: typeof hs.label === 'string' ? hs.label : `Point ${hIdx + 1}`,
        title: typeof hs.title === 'string' ? hs.title : '',
        text: typeof hs.text === 'string' ? hs.text : '',
        mediaId: typeof hs.mediaId === 'string' && hs.mediaId ? hs.mediaId : undefined,
        videoMediaId:
          typeof hs.videoMediaId === 'string' && hs.videoMediaId ? hs.videoMediaId : undefined,
        action,
        targetPageId:
          typeof hs.targetPageId === 'string' && hs.targetPageId ? hs.targetPageId : undefined,
      };
    });

    const buttonsRaw = Array.isArray(page.buttons) ? page.buttons : [];
    const buttons: PageButton[] = buttonsRaw.map((b, bIdx) => {
      const btn = (b ?? {}) as Record<string, unknown>;
      const actionVal = btn.action;
      const action: ButtonAction =
        actionVal === 'open_modal' ||
        actionVal === 'open_page' ||
        actionVal === 'play_video' ||
        actionVal === 'reset'
          ? actionVal
          : 'open_modal';
      return {
        id: typeof btn.id === 'string' && btn.id ? btn.id : `btn-${idx}-${bIdx}`,
        label: typeof btn.label === 'string' ? btn.label : 'Learn More',
        action,
        targetPageId:
          typeof btn.targetPageId === 'string' && btn.targetPageId ? btn.targetPageId : undefined,
        title: typeof btn.title === 'string' ? btn.title : undefined,
        text: typeof btn.text === 'string' ? btn.text : undefined,
        mediaId: typeof btn.mediaId === 'string' && btn.mediaId ? btn.mediaId : undefined,
        videoMediaId:
          typeof btn.videoMediaId === 'string' && btn.videoMediaId ? btn.videoMediaId : undefined,
      };
    });

    return {
      pageId: typeof page.pageId === 'string' && page.pageId ? page.pageId : `page-${idx + 1}`,
      layout,
      headline: typeof page.headline === 'string' ? page.headline : '',
      bodyText: typeof page.bodyText === 'string' ? page.bodyText : '',
      backgroundMediaId: typeof page.backgroundMediaId === 'string' ? page.backgroundMediaId : '',
      galleryMediaIds: Array.isArray(page.galleryMediaIds)
        ? page.galleryMediaIds.filter((v): v is string => typeof v === 'string')
        : undefined,
      videoMediaId: typeof page.videoMediaId === 'string' ? page.videoMediaId : undefined,
      buttons,
      hotspots,
    };
  });

  const mediaRaw = (raw.media && typeof raw.media === 'object' ? raw.media : {}) as Record<
    string,
    unknown
  >;
  const media: Record<string, MediaAsset> = {};
  for (const [mediaId, entry] of Object.entries(mediaRaw)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    media[mediaId] = {
      type: item.type === 'video' ? 'video' : 'image',
      url: typeof item.url === 'string' ? item.url : '',
      storagePath: typeof item.storagePath === 'string' ? item.storagePath : '',
      altText: typeof item.altText === 'string' ? item.altText : '',
      caption: typeof item.caption === 'string' ? item.caption : '',
      credit: typeof item.credit === 'string' ? item.credit : '',
      checksum: typeof item.checksum === 'string' ? item.checksum : '',
      width: typeof item.width === 'number' ? item.width : 0,
      height: typeof item.height === 'number' ? item.height : 0,
      durationSec: typeof item.durationSec === 'number' ? item.durationSec : null,
      mimeType: typeof item.mimeType === 'string' ? item.mimeType : undefined,
      sizeBytes: typeof item.sizeBytes === 'number' ? item.sizeBytes : undefined,
      captionsUrl: typeof item.captionsUrl === 'string' ? item.captionsUrl : undefined,
      captionsStoragePath:
        typeof item.captionsStoragePath === 'string' ? item.captionsStoragePath : undefined,
      captionsLabel: typeof item.captionsLabel === 'string' ? item.captionsLabel : undefined,
    };
  }

  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    title: typeof raw.title === 'string' ? raw.title : 'Untitled Exhibit',
    slug: typeof raw.slug === 'string' && raw.slug ? raw.slug : slugify(id),
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    status,
    order: typeof raw.order === 'number' ? raw.order : 10,
    updatedAt: toIsoString(raw.updatedAt, now),
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'unknown',
    publishedAt: raw.publishedAt ? toIsoString(raw.publishedAt, now) : null,
    version: typeof raw.version === 'number' && raw.version >= 1 ? raw.version : 1,
    pages,
    media,
  };
}

export function getReferencedMediaIds(exhibit: Exhibit): Set<string> {
  const used = new Set<string>();
  for (const page of exhibit.pages) {
    if (page.backgroundMediaId) used.add(page.backgroundMediaId);
    if (page.videoMediaId) used.add(page.videoMediaId);
    for (const id of page.galleryMediaIds ?? []) {
      if (id) used.add(id);
    }
    for (const btn of page.buttons) {
      if (btn.mediaId) used.add(btn.mediaId);
      if (btn.videoMediaId) used.add(btn.videoMediaId);
    }
    for (const hs of page.hotspots) {
      if (hs.mediaId) used.add(hs.mediaId);
      if (hs.videoMediaId) used.add(hs.videoMediaId);
    }
  }
  return used;
}

export function validateExhibitForStatus(
  exhibit: Exhibit,
  targetStatus: ExhibitStatus
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!exhibit.title.trim()) {
    issues.push({ field: 'title', message: 'Exhibit title is required.', severity: 'error' });
  }
  if (!exhibit.slug.trim()) {
    issues.push({ field: 'slug', message: 'Exhibit slug is required.', severity: 'error' });
  }
  if (exhibit.pages.length === 0) {
    issues.push({
      field: 'pages',
      message: 'Exhibit must contain at least one page.',
      severity: 'error',
    });
  }

  const pageIds = new Set(exhibit.pages.map((p) => p.pageId));
  const requiresStrictHygiene = targetStatus === 'in_review' || targetStatus === 'published';

  for (const page of exhibit.pages) {
    if (!page.headline.trim() && requiresStrictHygiene) {
      issues.push({
        field: `pages.${page.pageId}.headline`,
        message: `Page "${page.pageId}" is missing a headline.`,
        severity: 'error',
        pageId: page.pageId,
      });
    }
    if (page.layout === 'hotspot-canvas' && !page.backgroundMediaId && requiresStrictHygiene) {
      issues.push({
        field: `pages.${page.pageId}.backgroundMediaId`,
        message: `Hotspot Canvas page "${page.headline || page.pageId}" needs a background image.`,
        severity: 'error',
        pageId: page.pageId,
      });
    }
    if (page.layout === 'video-feature' && !page.videoMediaId && requiresStrictHygiene) {
      issues.push({
        field: `pages.${page.pageId}.videoMediaId`,
        message: `Video Feature page "${page.headline || page.pageId}" needs a video asset.`,
        severity: 'error',
        pageId: page.pageId,
      });
    }

    for (const hs of page.hotspots) {
      if (hs.action === 'open_page' && (!hs.targetPageId || !pageIds.has(hs.targetPageId))) {
        issues.push({
          field: `pages.${page.pageId}.hotspots.${hs.id}`,
          message: `Hotspot "${hs.label}" targets a missing page.`,
          severity: 'error',
          pageId: page.pageId,
        });
      }
      if (hs.action === 'play_video' && (!hs.videoMediaId || !exhibit.media[hs.videoMediaId])) {
        issues.push({
          field: `pages.${page.pageId}.hotspots.${hs.id}`,
          message: `Hotspot "${hs.label}" is set to play video but has no valid video assigned.`,
          severity: 'error',
          pageId: page.pageId,
        });
      }
    }

    for (const btn of page.buttons) {
      if (btn.action === 'open_page' && (!btn.targetPageId || !pageIds.has(btn.targetPageId))) {
        issues.push({
          field: `pages.${page.pageId}.buttons.${btn.id}`,
          message: `Button "${btn.label}" targets a missing page.`,
          severity: 'error',
          pageId: page.pageId,
        });
      }
    }
  }

  // Enforce altText and credit on all media items before review or publication
  if (requiresStrictHygiene) {
    const usedIds = getReferencedMediaIds(exhibit);
    for (const mediaId of usedIds) {
      if (!exhibit.media[mediaId]) {
        issues.push({
          field: `media.${mediaId}`,
          message: `Referenced media asset "${mediaId}" does not exist in the media map.`,
          severity: 'error',
          mediaId,
        });
      }
    }

    for (const [mediaId, asset] of Object.entries(exhibit.media)) {
      if (!asset.altText || !asset.altText.trim()) {
        issues.push({
          field: `media.${mediaId}.altText`,
          message: `Media "${mediaId}" is missing required accessibility Alt Text.`,
          severity: 'error',
          mediaId,
        });
      }
      if (!asset.credit || !asset.credit.trim()) {
        issues.push({
          field: `media.${mediaId}.credit`,
          message: `Media "${mediaId}" is missing required Credit / Attribution.`,
          severity: 'error',
          mediaId,
        });
      }
    }
  }

  return issues;
}

export function canRoleEditExhibit(role: UserRole, status: ExhibitStatus): boolean {
  if (role === 'admin' || role === 'editor') return true;
  return status === 'draft' || status === 'in_review';
}

export function canRoleTransitionStatus(
  role: UserRole,
  currentStatus: ExhibitStatus,
  nextStatus: ExhibitStatus
): boolean {
  if (role === 'admin' || role === 'editor') return true;
  // Contributors may only work within draft <-> in_review
  return (
    (currentStatus === 'draft' || currentStatus === 'in_review') &&
    (nextStatus === 'draft' || nextStatus === 'in_review')
  );
}

export function canRoleDeleteExhibit(role: UserRole): boolean {
  return role === 'admin' || role === 'editor';
}

export function canRoleManageUsers(role: UserRole): boolean {
  return role === 'admin';
}
