# Dartmouth Museum — Interactive Touchscreen Kiosk & Staff CMS

Production-ready, low-maintenance, offline-resilient interactive touchscreen gallery kiosk player and self-service Staff CMS built for **Dartmouth Museum** (*The Butterwalk, Duke St, Dartmouth*).

Hosted as static assets on **Firebase Hosting** with **Cloud Firestore**, **Firebase Storage**, and **Firebase Authentication**, and engineered for unattended operation on a refurbished **Dell OptiPlex Micro (x86)** running **Windows 11 Assigned Access** or **Linux Chromium Kiosk Mode**.

---

## Architecture & Project Layout

```text
├── firebase.json                     # Hosting rewrites (/ -> index.html, /admin -> admin.html) & Emulator ports
├── firestore.rules                   # Role-based RBAC (public published-only, contributor/editor/admin)
├── firestore.indexes.json            # Composite index for published exhibits ordered by `order`
├── storage.rules                     # Authenticated staff uploads under media/ with MIME & size caps
├── index.html                        # Vite entry for Touchscreen Kiosk Player (builds to public/index.html)
├── admin.html                        # Vite entry for Staff CMS & Hotspot Editor (builds to public/admin.html)
├── static/
│   ├── firebase-config.example.js    # Optional runtime config injection template
│   └── demo-assets/                  # Local Dartmouth Museum starter illustrations
├── scripts/
│   └── seed-emulator.mjs             # Seeds Admin/Contributor users & starter exhibit in Firebase Emulator
└── src/
    ├── types/exhibit.ts              # Versioned schema (schemaVersion: 1), role rules & hygiene validators
    ├── lib/
    │   ├── firebase.ts               # Firebase init, typed CRUD, revision snapshots, roles, Local Demo fallback
    │   ├── cache.ts                  # Local-first Cache Storage + IndexedDB/localStorage offline sync engine
    │   ├── archive.ts                # One-click .zip archival exporter (manifest.json + media + SHA-256)
    │   └── mediaHygiene.ts           # Client-side image resize/WebP compression, video & VTT validation
    ├── components/
    │   ├── CachedMedia.tsx           # Cache-Storage-first <img> and <video> with WebVTT captions toggle
    │   ├── DetailDrawer.tsx          # Touch slide-over detail panel with images, copy, and video
    │   └── KioskStage.tsx            # Shared stage renderer (hotspot-canvas, gallery, video-feature, article)
    ├── kiosk/KioskApp.tsx            # Full-bleed touchscreen player, 15m sync, idle reset, 5-tap maintenance
    └── admin/
        ├── AdminApp.tsx              # Staff CMS, status filters, duplicate, revision rollback, live preview
        └── components/
            ├── HotspotEditor.tsx     # Visual click/drag pin, box, and polygon hotspot editor (% coords)
            ├── MediaManager.tsx      # Media uploader with client-side hygiene & altText/credit checks
            ├── RevisionHistoryPanel.tsx
            ├── UserRolesPanel.tsx    # Admin-only users/{uid}.role manager
            └── LivePreviewModal.tsx  # 16:9 interactive kiosk preview inside CMS
```

---

## 1. Local Setup & Firebase Configuration

### Prerequisites
- Node.js 20+ (`node -v`)
- Firebase CLI (`npm install -g firebase-tools`)
- Java 17+ (only required if running the local Firestore/Storage Emulators)

### Install & Run Locally
```bash
npm install
npm run dev
```
- Kiosk Player: `http://localhost:5173/`
- Staff CMS: `http://localhost:5173/admin.html`

> **Note (Zero-Config Demo Mode):** Until Firebase credentials are injected, the app boots cleanly in **Local Demo Mode** with three starter Dartmouth Museum exhibits (*The Butterwalk*, *Thomas Newcomen*, *Dartmouth Harbour*) so you can evaluate the kiosk, visual hotspot editor, role restrictions, revision rollback, and `.zip` archive export immediately.

### Inject Firebase Credentials
Choose **either** build-time env vars or runtime config injection:

1. **Build-time (`.env.local`)**:
   Copy `.env.example` to `.env.local` and fill in your Firebase Web App keys:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project
   VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_USE_EMULATORS=false
   ```
2. **Runtime (`static/firebase-config.js` → copied to `public/firebase-config.js`)**:
   Copy `static/firebase-config.example.js` to `static/firebase-config.js` and populate `window.__DARTMOUTH_FIREBASE_CONFIG__`.

---

## 2. Firebase Project & Staff Role Seeding

1. In the [Firebase Console](https://console.firebase.google.com/):
   - Enable **Authentication → Email/Password** sign-in.
   - Create a **Cloud Firestore** database (Production mode).
   - Enable **Firebase Storage**.
2. Create your initial curator account in **Authentication → Users** and copy its **User UID**.
3. In **Firestore Database**, create the initial admin role document so `firestore.rules` grants CMS access:
   - Collection: `users`
   - Document ID: `<ADMIN_USER_UID>`
   - Fields:
     ```json
     {
       "email": "curator@dartmouthmuseum.org",
       "displayName": "Lead Curator",
       "role": "admin",
       "updatedAt": "2026-01-01T00:00:00.000Z"
     }
     ```
4. Once signed in at `/admin` as an `admin`, use the built-in **Staff Roles** button in the top bar to assign `contributor`, `editor`, or `admin` roles to additional staff UIDs.

### Role Permissions Matrix (Enforced in `firestore.rules` & `storage.rules`)

| Capability | Public Kiosk | `contributor` | `editor` | `admin` |
| --- | :---: | :---: | :---: | :---: |
| Read `published` exhibits | Yes | Yes | Yes | Yes |
| Read `draft` / `in_review` / `archived` | No | Yes | Yes | Yes |
| Create/Edit `draft` & submit `in_review` | No | Yes | Yes | Yes |
| Publish (`published`) / Archive / Delete | No | No | Yes | Yes |
| Upload media under `media/` (size/MIME checked) | No | Yes | Yes | Yes |
| Delete media files in Storage | No | No | Yes | Yes |
| Manage `users/{uid}.role` | No | No | No | Yes |

---

## 3. Emulator & Production Deployment Commands

### Build Static Bundle into `public/`
```bash
npm run build
```
This compiles TypeScript and outputs `public/index.html`, `public/admin.html`, and hashed static assets.

### Local Firebase Emulators
```bash
# 1. Build static assets
npm run build

# 2. Start Auth, Firestore, Storage, and Hosting emulators
firebase emulators:start --project demo-dartmouth-museum

# 3. In a second terminal, seed Admin + Contributor accounts & starter exhibit
node scripts/seed-emulator.mjs demo-dartmouth-museum
```
- Emulated Kiosk: `http://127.0.0.1:5000/`
- Emulated Staff CMS: `http://127.0.0.1:5000/admin`
- Emulator UI: `http://127.0.0.1:4000/`

### Production Deploy to Firebase
```bash
firebase login
firebase use --add   # select your Dartmouth Museum Firebase project
npm run build
firebase deploy
```
To deploy security rules independently:
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

---

## 4. Dell OptiPlex Micro (x86) Kiosk Hardware & Launch Guide

### BIOS / UEFI Settings (Press `F2` on Boot)
Configure once for zero-maintenance daily operation at The Butterwalk:
- **Power Management → AC Recovery**: `Power On` (kiosk boots automatically when gallery power switches on).
- **Power Management → Auto On Time**: Optional `Weekdays` / `Every Day` at `09:45` (15 minutes before museum opening).
- **Power Management → Deep Sleep Control**: `Disabled`.
- **System Configuration → USB Wake Support**: `Disabled` (prevents unintended wakeups after closing).
- **POST Behavior → Numlock / Keyboard Errors**: Disable halt-on-keyboard-error so the micro PC boots cleanly with no keyboard attached.

### Option A: Windows 11 Assigned Access (Recommended for Museum IT)
1. Create a local standard account named `MuseumKiosk`.
2. Disable Windows Sleep & Screen Timeout (`Power & battery → Never`), disable Windows Update auto-restart during gallery hours (`Active Hours: 09:00–18:00`), and turn off touch edge-swipe gestures via Group Policy (`Computer Configuration → Administrative Templates → Windows Components → Edge UI → Allow edge swipe = Disabled`).
3. Configure **Settings → Accounts → Other users → Set up a kiosk (Assigned Access)** using Microsoft Edge in **Digital/Interactive Signage** mode pointing to `https://<your-site>.web.app/`.
4. Or launch Chromium/Edge via Startup Task with locked kiosk flags:
   ```powershell
   msedge.exe --kiosk https://YOUR-PROJECT.web.app/ --edge-kiosk-type=fullscreen --no-first-run --disable-pinch --overscroll-history-navigation=0 --autoplay-policy=no-user-gesture-required --kiosk-idle-timeout-minutes=0
   ```
   *(Set `--kiosk-idle-timeout-minutes=0` so the web app's built-in 120-second attract reset manages idle state cleanly without reloading the page when offline.)*

### Option B: Linux (Ubuntu / Debian) Chromium Kiosk Mode
1. Install minimal kiosk packages:
   ```bash
   sudo apt update && sudo apt install -y chromium-browser xserver-xorg x11-xserver-utils openbox unclutter
   ```
2. Create `~/.config/openbox/autostart` for the auto-logged-in `kiosk` user:
   ```bash
   #!/usr/bin/env bash
   xset s off
   xset s noblank
   xset -dpms
   unclutter -idle 1 -root &

   while true; do
     chromium-browser \
       --kiosk "https://YOUR-PROJECT.web.app/" \
       --noerrdialogs \
       --disable-infobars \
       --disable-pinch \
       --overscroll-history-navigation=0 \
       --autoplay-policy=no-user-gesture-required \
       --check-for-update-interval=31536000 \
       --disable-session-crashed-bubble
     sleep 2
   done
   ```
3. Configure Getty autologin on `tty1` + `startx` in `~/.bash_profile` so the OptiPlex boots straight into the kiosk display.

### Staff Maintenance Gesture on the Kiosk
Tap the **Dartmouth Museum crest** (top-left) or the **Online/Offline status pill** (bottom-left) **5 times within 3 seconds** to open the **Kiosk Maintenance** overlay:
- Trigger an immediate **Force Sync Now**
- Inspect cached exhibit/media counts and local storage usage
- Switch the **Kiosk Colour Theme** locally or globally via Staff CMS (**Kiosk Theme** button):
  - **Dartmouth Heritage Red** (Light gallery white/alabaster with Dartmouth Museum `#800000` & `#510000` reds — default)
  - **Gallery Alabaster** (Bright white & warm limestone with museum navy & antique bronze)
  - **Maritime Slate & Brass** (Low-glare dark slate `#10161d` & warm brass `#d99b26`)
  - **Dartmouth Crimson Dark** (Low-light burgundy `#510000` / `#800000` & warm parchment/gold)
- Adjust the **Attract / Idle Reset Timer** (default `120s`)
- Jump directly to `/admin`

---

## 5. Smoke-Test Checklist

Run `npm test` for automated unit/component coverage, then perform this quick manual verification before putting a kiosk on the gallery floor:

- [ ] **Offline Kiosk Fallback**:
  1. Load `/` while online and confirm the bottom-left pill reads `Online · Cached HH:MM`.
  2. Open DevTools → **Network → Offline** (or unplug the Ethernet cable on the OptiPlex) and reload `/`.
  3. Confirm all published exhibits, hotspot images, drawers, and galleries still render with zero broken images and the status pill switches to `Offline · Cached HH:MM`.
- [ ] **Attract / Idle Reset**:
  1. Open a slide-over detail drawer or play a video, set idle timeout to `15s` in the 5-tap Maintenance panel, and wait 15 seconds without touching the screen.
  2. Confirm video pauses/rewinds, drawer closes, pin labels reset, and the display returns to Exhibit 1 / Page 1.
- [ ] **Media Hygiene Gate**:
  1. In `/admin`, upload an oversized (>3000px) PNG/JPEG and confirm it auto-resizes to ≤2560px WebP/JPEG with size reduction reported.
  2. Leave `Alt Text` or `Credit` blank and attempt to change status to `in_review` or `published`. Confirm the CMS blocks the transition and highlights the missing fields.
- [ ] **Visual Hotspot Editor & Live Preview**:
  1. Drop a circle pin, draw a rectangle box, and outline a polygon on an image; drag a pin to reposition and verify percentage coordinates update (`0–100`).
  2. Open **Kiosk Preview** and verify hotspot click targets open the drawer accurately.
- [ ] **Revision Rollback & `.zip` Archive Export**:
  1. Edit and save an exhibit twice, open **History**, and roll back to an earlier revision.
  2. Click **Export `.zip`** and confirm the downloaded archive contains `manifest.json`, `checksums.sha256`, and `media/*`.
- [ ] **Firestore & Storage Role Enforcement**:
  1. As an unauthenticated client (`/`), verify only `status == "published"` exhibits are readable; attempting to read a `draft` exhibit is denied by `firestore.rules`.
  2. Sign in to `/admin` as a `contributor`: verify creating/updating `draft` and `in_review` works, while attempting to set `published`, edit an already-published exhibit, or delete an exhibit is blocked both in UI and by `firestore.rules`.
  3. Sign in as `editor` / `admin`: verify publishing, archiving, deleting, and (for `admin` only) editing `users/{uid}.role` succeeds.
