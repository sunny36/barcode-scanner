# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

**Regenerate PWA icons:**
```bash
node generate-icons.js
```

There is no build step, package manager, test suite, or linter. This is a zero-dependency vanilla JS project — open `index.html` directly in a browser or serve with any static file server.

## Architecture

This is a single-page PWA for Bluetooth HID barcode scanners. All logic lives in `app.js` as three classes:

**`BarcodeScanner`** — Listens for `keydown` events on `document`. Buffers keystrokes into a string and uses a 100ms debounce timer to detect when a scan is complete (scanner sends characters rapidly, then emits Enter). Fires a callback with the scanned barcode if it's ≥3 characters. Uses private fields (`#buffer`, `#timer`, etc.) for encapsulation.

**`ScanHistory`** — Persists scans to `localStorage` under the key `barcode-scanner-history`. Keeps the 10 most recent scans (newest-first). Handles storage errors gracefully.

**`UI`** — Renders the hero card (last scan) and the recent scans list. Uses `textContent` exclusively (no `innerHTML`) to prevent XSS. Drives a CSS pulse animation and status badge on each scan.

**Bootstrap IIFE** — Wires the three classes together and registers the service worker.

**`sw.js`** — Stale-while-revalidate service worker that caches the full app shell (`index.html`, `app.js`, `styles.css`, `manifest.json`, icons) under cache name `barcode-scanner-v1`.

## Styling

`styles.css` uses CSS Custom Properties for the entire design system (colors, radius, font). Key variables: `--bg`, `--bg-card`, `--accent`, `--success`, `--text`, `--text-muted`, `--font-mono`. Two keyframe animations (`dot-flash`, `ring-expand`) fire on each scan.
