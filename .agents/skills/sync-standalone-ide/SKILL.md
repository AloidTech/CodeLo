---
name: sync-standalone-ide
description: >-
  Syncs CodeLo's standalone offline IDE outputs (both the separated-files
  standalone-ide/ folder and the single-file codelo-ide.html bundle) with the
  latest editor, styling, theme, and console changes in public/. Use whenever
  the user asks to sync, update, or rebuild the standalone IDE from the main
  CodeLo student editor.
---

# Sync Standalone CodeLo IDE

Synchronizes CodeLo's standalone IDE targets from `public/` without including
server, exam-session, reference-image, or submission UI:

- **Separated files:** `standalone-ide/` (`index.html`, `css/`, `js/`, `vendor/`)
- **Single self-contained HTML:** `codelo-ide.html`

## Steps

1. **Check for structural changes in `public/`:**
   Inspect `public/editor.html` and `public/src/javascript/` for any newly added
   scripts, CSS files, DOM containers/drawers, or Monaco modules/workers since
   the last sync.
   - If new non-server IDE scripts, styles, or DOM panels were added (for
     example, a new drawer or toolbar button), update
     [`scripts/build-standalone-ide.js`](../../../scripts/build-standalone-ide.js)
     so both `buildSeparatedFiles` and `buildSingleFile` include them while
     keeping server/session/submission/reference controls excluded.
2. **Run the sync generator:**
   ```powershell
   npm run sync:ide --prefix C:\GitHub\CodeLo
   ```
   (Or run `node C:\GitHub\CodeLo\scripts\build-standalone-ide.js` directly; pass
   `--separated` or `--single` to update only one target.)
3. **Verify both outputs via `file://`:**
   Launch or open both `file:///C:/GitHub/CodeLo/standalone-ide/index.html` and
   `file:///C:/GitHub/CodeLo/codelo-ide.html` in a headless/CDP Chromium or
   Electron session and verify:
   - **0** uncaught JavaScript exceptions and **0** failed resource/network loads.
   - **Monaco Editor** mounts all 3 panes (`html`, `css`, `js`) with Emmet loaded.
   - **Tabler Icons** and **JetBrains Mono** fonts load cleanly.
   - **Top-bar `#minimized-dock`**, **Console drawer**, **theme switching**, and
     **live preview (`#output`)** work in both Separate (`<link>`/`<script src>`)
     and Mixed modes.
   - No server/submission controls (`file-upload-btn`, `logout-btn`, `retry-btn`,
     `refrence-btn`, `session-time`, `submission-counter-wrap`, `refrence`) are
     present.
