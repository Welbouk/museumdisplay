#!/usr/bin/env node
/**
 * Seeds a local Firebase Emulator with an Admin staff user role and sample Dartmouth Museum exhibits.
 * Usage:
 *   1. Start emulators: firebase emulators:start --project demo-dartmouth-museum
 *   2. Run: node scripts/seed-emulator.mjs [projectId] [adminEmail] [adminPassword]
 */

const projectId = process.argv[2] || 'demo-dartmouth-museum';
const adminEmail = process.argv[3] || 'curator@dartmouthmuseum.org';
const adminPassword = process.argv[4] || 'Dartmouth1640!';

const AUTH_URL = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`;
const FIRESTORE_BASE = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function createAuthUser(email, password) {
  const res = await fetch(AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Auth Emulator error for ${email}: ${JSON.stringify(data)}`);
  }
  return data.localId;
}

async function writeDoc(collectionPath, docId, payload) {
  const url = `${FIRESTORE_BASE}/${collectionPath}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      // Emulator bypasses rules when using Bearer owner token
      Authorization: 'Bearer owner',
    },
    body: JSON.stringify({ fields: toFirestoreValue(payload).mapValue.fields }),
  });
  if (!res.ok) {
    throw new Error(`Firestore Emulator error writing ${collectionPath}/${docId}: ${await res.text()}`);
  }
}

async function main() {
  console.log(`Seeding Firebase Emulator for project "${projectId}"...`);

  const adminUid = await createAuthUser(adminEmail, adminPassword);
  await writeDoc('users', adminUid, {
    email: adminEmail,
    displayName: 'Lead Curator',
    role: 'admin',
    updatedAt: new Date().toISOString(),
  });
  console.log(`Created Admin user: ${adminEmail} (UID: ${adminUid}, role: admin)`);

  const contribEmail = 'volunteer@dartmouthmuseum.org';
  const contribUid = await createAuthUser(contribEmail, adminPassword);
  await writeDoc('users', contribUid, {
    email: contribEmail,
    displayName: 'Archive Volunteer',
    role: 'contributor',
    updatedAt: new Date().toISOString(),
  });
  console.log(`Created Contributor user: ${contribEmail} (UID: ${contribUid}, role: contributor)`);

  const now = new Date().toISOString();
  await writeDoc('exhibits', 'the-butterwalk-1640', {
    schemaVersion: 1,
    title: 'The Butterwalk (1635–1640)',
    slug: 'the-butterwalk-1640',
    summary: 'Explore the Grade I listed 17th-century timber-framed merchant houses on Duke Street.',
    status: 'published',
    order: 1,
    updatedAt: now,
    updatedBy: adminEmail,
    publishedAt: now,
    version: 1,
    pages: [
      {
        pageId: 'butterwalk-facade',
        layout: 'hotspot-canvas',
        headline: 'The Butterwalk — Architectural Elevation',
        bodyText: 'Built between 1635 and 1640 by merchant Mark Hawkings on reclaimed River Dart frontage.',
        backgroundMediaId: 'img-butterwalk-elevation',
        buttons: [],
        hotspots: [
          {
            id: 'hs-granite-columns',
            x: 22,
            y: 77,
            shape: 'circle',
            label: 'Granite Colonnade',
            title: 'Eleven Carved Dartmoor Granite Pillars',
            text: 'Eleven sturdy Dartmoor granite pillars support the overhanging upper storeys where local farmers once sold butter and dairy produce.',
            mediaId: 'img-butterwalk-elevation',
            action: 'open_modal',
          },
        ],
      },
    ],
    media: {
      'img-butterwalk-elevation': {
        type: 'image',
        url: '/demo-assets/butterwalk-elevation.svg',
        storagePath: 'demo/butterwalk-elevation.svg',
        altText: 'Architectural elevation of The Butterwalk on Duke Street, Dartmouth.',
        caption: 'The Butterwalk, Duke Street, Dartmouth (1635–1640).',
        credit: 'Dartmouth Museum Curatorial Archive',
        checksum: 'demo-butterwalk-elevation-v1',
        width: 1600,
        height: 900,
        durationSec: null,
        mimeType: 'image/svg+xml',
      },
    },
  });

  console.log('Seeded starter published exhibit: exhibits/the-butterwalk-1640');
  console.log('Done! Open http://127.0.0.1:5000/ (Kiosk) and http://127.0.0.1:5000/admin (Staff CMS).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
