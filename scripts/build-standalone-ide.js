const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const MONACO_VS_DIR = path.join(ROOT, "node_modules", "monaco-editor", "min", "vs");
const EMMET_MIN_JS = path.join(
  ROOT,
  "node_modules",
  "emmet-monaco-es",
  "dist",
  "emmet-monaco.min.js",
);

const SINGLE_OUTPUT = path.join(ROOT, "codelo-ide.html");
const SEPARATED_DIR = path.join(ROOT, "standalone-ide");

const THEMES = [
  "default-dark",
  "default",
  "vdb-theme",
  "dracula",
  "vscode",
  "frosted-flowers",
  "q-ocean",
];

const WORKERS = [
  { id: "monaco-worker-editor", file: "editor.worker.b64.js", prefix: "editor.worker-" },
  { id: "monaco-worker-html", file: "html.worker.b64.js", prefix: "html.worker-" },
  { id: "monaco-worker-css", file: "css.worker.b64.js", prefix: "css.worker-" },
  { id: "monaco-worker-ts", file: "ts.worker.b64.js", prefix: "ts.worker-" },
  { id: "monaco-worker-json", file: "json.worker.b64.js", prefix: "json.worker-" },
];

const PRETTIER_FILES = [
  "vendor/prettier/standalone.js",
  "vendor/prettier/html.js",
  "vendor/prettier/postcss.js",
  "vendor/prettier/babel.js",
  "vendor/prettier/estree.js",
];

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function readUtf8(absPath) {
  return stripBom(fs.readFileSync(absPath, "utf8"));
}

function readPublic(relPath) {
  return readUtf8(path.join(PUBLIC_DIR, relPath));
}

function readPublicBinary(relPath) {
  return fs.readFileSync(path.join(PUBLIC_DIR, relPath));
}

function writeFileEnsureDir(absPath, content) {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, content);
}

function escapeScriptContent(js) {
  return js.replace(/<\/script/gi, "<\\/script");
}

function findAssetByPrefix(assetsDir, prefix) {
  const files = fs.readdirSync(assetsDir);
  const match = files.find((f) => f.startsWith(prefix) && f.endsWith(".js"));
  if (!match) {
    throw new Error(`Could not find Monaco worker asset starting with ${prefix}`);
  }
  return path.join(assetsDir, match);
}

function patchEditorMain(src) {
  const envStart = src.indexOf("self.MonacoEnvironment={");
  const envEnd = src.indexOf("globalThis.monaco=l.monaco;");
  if (envStart === -1 || envEnd === -1) {
    throw new Error("Could not locate self.MonacoEnvironment block in editor.main.js");
  }

  const inlineEnv = `self.MonacoEnvironment={getWorker:function(t,n){var id="monaco-worker-editor";if(n==="json")id="monaco-worker-json";else if(n==="css"||n==="scss"||n==="less")id="monaco-worker-css";else if(n==="html"||n==="handlebars"||n==="razor")id="monaco-worker-html";else if(n==="typescript"||n==="javascript")id="monaco-worker-ts";var b64=(globalThis.__CODELO_WORKERS__&&globalThis.__CODELO_WORKERS__[id])||(document.getElementById(id)&&document.getElementById(id).textContent.trim())||"";var bin=atob(b64);var bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);var tail=new TextEncoder().encode("\\nglobalThis.postMessage({ type: 'vscode-worker-ready' });\\n");var blob=new Blob([bytes,tail],{type:"application/javascript"});return new Worker(URL.createObjectURL(blob));}};`;

  src = src.slice(0, envStart) + inlineEnv + src.slice(envEnd);

  src = src.replace(
    /const b=p\.toUrl\("vs\/editor\/editor\.main\.css"\),c=document\.createElement\("link"\);c\.rel="stylesheet",c\.href=b,document\.head\.appendChild\(c\),/,
    "",
  );

  return src;
}

function collectMonacoAmdModules() {
  const entryModules = [
    "vs/nls.messages-loader",
    "vs/editor/editor.main",
    "vs/htmlMode-DFBg6CMj",
    "vs/cssMode-DpEkhVlW",
    "vs/tsMode-DgC3tGu_",
    "vs/jsonMode-Dz4r0pwo",
    "vs/html-DTxBj26n",
    "vs/css-CaeNmE3S",
    "vs/javascript-BiL3JN6i",
    "vs/typescript-PjDChiYw",
  ];

  const visited = new Set();
  const visiting = new Set();
  const modules = [];

  const resolveMod = (fromMod, dep) => {
    if (dep.startsWith(".")) {
      return path.posix.normalize(path.posix.join(path.posix.dirname(fromMod), dep));
    }
    return dep;
  };

  function visit(mod) {
    if (
      visited.has(mod) ||
      visiting.has(mod) ||
      mod === "exports" ||
      mod === "require" ||
      mod === "module" ||
      mod.includes("!")
    ) {
      return;
    }

    const relJs = mod.replace(/^vs\//, "") + ".js";
    const absPath = path.join(MONACO_VS_DIR, relJs);
    if (!fs.existsSync(absPath)) {
      console.warn("Missing Monaco module:", mod);
      return;
    }

    visiting.add(mod);
    let src = readUtf8(absPath);

    const deps = [];
    const defMatch = src.match(/define\([^,]+,\s*\[([^\]]*)\]/);
    if (defMatch) {
      for (const m of defMatch[1].matchAll(/['"]([^'"]+)['"]/g)) {
        deps.push(resolveMod(mod, m[1]));
      }
    }
    for (const dyn of src.matchAll(/require\(\s*\[([^\]]*)\]/g)) {
      for (const m of dyn[1].matchAll(/['"]([^'"]+)['"]/g)) {
        deps.push(resolveMod(mod, m[1]));
      }
    }

    for (const dep of deps) {
      visit(dep);
    }

    visiting.delete(mod);
    visited.add(mod);

    if (mod === "vs/editor/editor.main") {
      src = patchEditorMain(src);
    }

    modules.push({ mod, relJs, src });
  }

  for (const entry of entryModules) {
    visit(entry);
  }

  return modules;
}

function buildEditorJs() {
  let code = readPublic("src/javascript/editor.js");
  const marker = 'const refrence = document.getElementById("refrence");';
  const idx = code.indexOf(marker);
  if (idx !== -1) {
    code = code.slice(0, idx);
  }

  code = code.replace(
    /require\.config\(\{\s*paths:\s*\{\s*vs:\s*["']\/vendor\/monaco\/vs["']\s*\}\s*\}\);\s*/,
    "",
  );

  code += `
function IsRefrenceMinimized() {
  return false;
}
function ShowRefrence() {}
function MinimizeRefrence() {}
function EnableRefrenceBtn() {}
`;
  return code;
}

function buildStandaloneExtraCss() {
  return `
html,
body {
  height: 100%;
  margin: 0;
  padding: 0;
}

body {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

nav {
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 8px;
}

#container {
  flex: 1 1 0%;
  min-height: 0;
  height: auto !important;
}

.nav-panel.right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.editor-nav-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

#fs-launch-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(10, 12, 18, 0.72);
  backdrop-filter: blur(6px);
}

#fs-launch-overlay.hidden {
  display: none !important;
}

.fs-launch-card {
  width: 100%;
  max-width: 400px;
  padding: 22px 24px;
  border-radius: 14px;
  background: var(--bg-overlay, #1c1f24);
  color: var(--ink, #e8e6e1);
  border: 1px solid var(--rule-strong, rgba(255, 255, 255, 0.14));
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  text-align: center;
}

.fs-launch-icon {
  width: 44px;
  height: 44px;
  margin: 0 auto 12px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(240, 86, 63, 0.16);
  color: var(--accent, #f0563f);
  font-size: 22px;
}

.fs-launch-card h2 {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 700;
}

.fs-launch-card p {
  margin: 0 0 18px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ink-muted, #94a3b8);
}

.fs-launch-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
}

#fs-hint-toast {
  position: fixed;
  top: 14px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px);
  z-index: 10001;
  pointer-events: none;
  opacity: 0;
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.16);
  font-size: 13px;
  font-weight: 500;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  transition: opacity 0.35s ease, transform 0.35s ease;
  white-space: nowrap;
}

#fs-hint-toast.visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

#output-panel.preview-fullscreen {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  height: 100dvh !important;
  z-index: 9500 !important;
  margin: 0 !important;
  border-radius: 0 !important;
}

#output-panel.preview-fullscreen .editor-nav,
#output-panel.preview-fullscreen #console-drawer {
  display: none !important;
}

#output-panel.preview-fullscreen #output {
  flex: 1 1 0% !important;
  height: 100% !important;
}

#exit-preview-fs-btn {
  display: none;
  position: fixed;
  top: 12px;
  right: 12px;
  z-index: 9600;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(15, 23, 42, 0.86);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  backdrop-filter: blur(8px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
}

#output-panel.preview-fullscreen #exit-preview-fs-btn {
  display: inline-flex;
}

@media (max-width: 768px) {
  nav {
    height: auto !important;
    min-height: 44px;
    padding: 5px 8px !important;
    gap: 4px;
    overflow: visible !important;
  }

  .nav-panel.left {
    flex: 1 1 auto;
    min-width: 0;
  }

  #session-name {
    font-size: 14px !important;
    white-space: nowrap;
  }

  .nav-panel.right {
    flex: 0 0 auto;
    justify-content: flex-end;
  }

  .nav-panel.right button {
    min-height: 32px;
    min-width: 32px;
    flex: 0 0 auto;
  }

  #minimized-dock.nav-panel.center {
    order: 3;
    flex: 1 0 100%;
    justify-content: flex-start;
    overflow-x: auto;
    padding-top: 2px;
  }

  #minimized-dock.nav-panel.center:empty {
    display: none;
  }
}

@media (max-width: 480px) {
  #session-name {
    font-size: 13px !important;
  }
}
`;
}

function buildStandaloneFeaturesJs() {
  return `(function () {
  var fsHintTimer = null;
  var popoutWin = null;
  var previewFsActive = false;
  var lastSyncedHtml = "";

  function ShowFullscreenHint(message) {
    var toast = document.getElementById("fs-hint-toast");
    if (!toast) return;
    toast.textContent = message || "Press Back or Esc to exit fullscreen";
    toast.classList.add("visible");
    if (fsHintTimer) clearTimeout(fsHintTimer);
    fsHintTimer = setTimeout(function () {
      toast.classList.remove("visible");
    }, 3500);
  }

  function DismissLaunchFullscreen() {
    var overlay = document.getElementById("fs-launch-overlay");
    if (overlay) overlay.classList.add("hidden");
  }

  function EnterAppFullscreenFromLaunch() {
    DismissLaunchFullscreen();
    var root = document.documentElement;
    if (root && root.requestFullscreen) {
      root
        .requestFullscreen()
        .then(function () {
          ShowFullscreenHint("Press Back or Esc to exit fullscreen");
        })
        .catch(function () {
          ShowFullscreenHint("Fullscreen unavailable — use the navbar toggle");
        });
    }
  }

  function SyncAppFullscreenButton() {
    var isFs = !!document.fullscreenElement;
    var btn = document.getElementById("ide-fullscreen-btn");
    if (btn) {
      var icon = btn.querySelector("i");
      btn.title = isFs ? "Exit Browser Fullscreen" : "Enter Browser Fullscreen";
      if (icon) {
        icon.className = isFs ? "ti ti-arrows-minimize" : "ti ti-arrows-maximize";
      }
    }
    var menuBtn = document.getElementById("ide-fullscreen-menu-btn");
    if (menuBtn) {
      var menuIcon = menuBtn.querySelector("i");
      var menuSpan = menuBtn.querySelector("span");
      if (menuIcon) {
        menuIcon.className = isFs ? "ti ti-arrows-minimize" : "ti ti-arrows-maximize";
      }
      if (menuSpan) {
        menuSpan.textContent = isFs ? "Exit Browser Fullscreen" : "Browser Fullscreen";
      }
    }
  }

  function ToggleAppFullscreen() {
    DismissLaunchFullscreen();
    if (document.fullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
      return;
    }
    var root = document.documentElement;
    if (root && root.requestFullscreen) {
      root
        .requestFullscreen()
        .then(function () {
          ShowFullscreenHint("Press Back or Esc to exit fullscreen");
        })
        .catch(function () {
          if (typeof AlertMsg === "function") {
            AlertMsg("Fullscreen blocked", "Your browser prevented automatic fullscreen.", "warning");
          }
        });
    }
  }

  function WritePreviewWindow(win, html) {
    if (!win || win.closed) return;
    try {
      win.document.open();
      win.document.write(html || "<!doctype html><html><body></body></html>");
      win.document.close();
      win.document.title = "CodeLo Live Preview";
    } catch (_err) {}
  }

  function GetCurrentPreviewDoc() {
    var frame = document.getElementById("output");
    if (frame && frame.srcdoc) return frame.srcdoc;
    return lastSyncedHtml || "<!doctype html><html><body></body></html>";
  }

  function PopOutPreview() {
    var doc = GetCurrentPreviewDoc();
    if (!popoutWin || popoutWin.closed) {
      popoutWin = window.open("", "codelo-standalone-preview");
    }
    if (!popoutWin) {
      if (typeof AlertMsg === "function") {
        AlertMsg("Popup Blocked", "Allow popups for this page to open preview in a new page.", "warning");
      }
      return;
    }
    WritePreviewWindow(popoutWin, doc);
    try {
      popoutWin.focus();
    } catch (_err) {}
    if (
      typeof minimizedPanes !== "undefined" &&
      !minimizedPanes.output &&
      typeof ToggleMinimizePane === "function"
    ) {
      ToggleMinimizePane("output");
    }
  }

  function UpdatePreviewFsButton() {
    var btn = document.getElementById("fullscreen-preview-btn");
    if (!btn) return;
    var icon = btn.querySelector("i");
    btn.title = previewFsActive ? "Exit Preview Fullscreen" : "Preview Fullscreen";
    if (icon) {
      icon.className = previewFsActive ? "ti ti-arrows-minimize" : "ti ti-maximize";
    }
  }

  function ExitPreviewFullscreen(skipExitNative) {
    var panel = document.getElementById("output-panel");
    previewFsActive = false;
    if (panel) panel.classList.remove("preview-fullscreen");
    UpdatePreviewFsButton();
    if (
      !skipExitNative &&
      document.fullscreenElement === panel &&
      document.exitFullscreen
    ) {
      document.exitFullscreen().catch(function () {});
    }
  }

  function TogglePreviewFullscreen() {
    if (previewFsActive) {
      ExitPreviewFullscreen(false);
      return;
    }
    if (
      typeof minimizedPanes !== "undefined" &&
      minimizedPanes.output &&
      typeof ToggleMinimizePane === "function"
    ) {
      ToggleMinimizePane("output");
    }
    var panel = document.getElementById("output-panel");
    if (!panel) return;
    panel.classList.add("preview-fullscreen");
    previewFsActive = true;
    UpdatePreviewFsButton();
    if (!document.fullscreenElement && panel.requestFullscreen) {
      panel
        .requestFullscreen()
        .then(function () {
          if (
            !previewFsActive &&
            document.fullscreenElement === panel &&
            document.exitFullscreen
          ) {
            document.exitFullscreen().catch(function () {});
          }
        })
        .catch(function () {});
    }
  }

  if (typeof window.run === "function") {
    var origRun = window.run;
    window.run = function () {
      var res = origRun.apply(this, arguments);
      var frame = document.getElementById("output");
      if (frame && frame.srcdoc) {
        lastSyncedHtml = frame.srcdoc;
        if (popoutWin && !popoutWin.closed) {
          WritePreviewWindow(popoutWin, lastSyncedHtml);
        }
      }
      return res;
    };
  }

  document.addEventListener("fullscreenchange", function () {
    SyncAppFullscreenButton();
    var panel = document.getElementById("output-panel");
    if (document.fullscreenElement === panel && !previewFsActive && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
      return;
    }
    if (!document.fullscreenElement && previewFsActive) {
      ExitPreviewFullscreen(true);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && previewFsActive && !document.fullscreenElement) {
      ExitPreviewFullscreen(true);
    }
  });

  window.EnterAppFullscreenFromLaunch = EnterAppFullscreenFromLaunch;
  window.DismissLaunchFullscreen = DismissLaunchFullscreen;
  window.ToggleAppFullscreen = ToggleAppFullscreen;
  window.PopOutPreview = PopOutPreview;
  window.TogglePreviewFullscreen = TogglePreviewFullscreen;
  window.ExitPreviewFullscreen = ExitPreviewFullscreen;
  window.ShowFullscreenHint = ShowFullscreenHint;
})();
`;
}

function buildStandaloneBodyMarkup() {
  return `    <div id="fs-launch-overlay" role="dialog" aria-modal="true" aria-labelledby="fs-launch-title">
      <div class="fs-launch-card">
        <div class="fs-launch-icon"><i class="ti ti-arrows-maximize"></i></div>
        <h2 id="fs-launch-title">Open in Fullscreen?</h2>
        <p>Use fullscreen for a distraction-free workspace. Press <strong>Back</strong> or <strong>Esc</strong> anytime to exit.</p>
        <div class="fs-launch-actions">
          <button type="button" class="modal-btn modal-btn-secondary" onclick="DismissLaunchFullscreen()">Not Now</button>
          <button type="button" class="modal-btn modal-btn-primary" onclick="EnterAppFullscreenFromLaunch()">Enter Fullscreen</button>
        </div>
      </div>
    </div>

    <div id="fs-hint-toast" role="status" aria-live="polite">Press Back or Esc to exit fullscreen</div>

    <div id="alert" role="status" aria-live="polite">
      <div class="alert-icon" id="alert-icon-wrap"></div>
      <div class="alert-content">
        <div id="alert-title"></div>
        <div id="alert-sub"></div>
      </div>
    </div>

    <div id="overlay">
      <div class="overlay-div" id="prompt">
        <p id="prompt-question">
          Are you sure you wanna delete your current project?
        </p>
        <div class="field switch-actions">
          <button id="accept-btn" class="modal-btn modal-btn-primary">Yes</button>
          <button class="modal-btn modal-btn-secondary close-btn">No</button>
        </div>
      </div>
    </div>

    <nav>
      <div class="nav-panel left">
        <h1 id="session-name">CodeLo IDE</h1>

        <div class="ide-menubar" role="menubar" aria-label="IDE Menu">
          <div class="ide-menu" data-menu="file">
            <button
              type="button"
              class="ide-menu-trigger"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <span>File</span>
            </button>
            <div class="ide-menu-dropdown" role="menu">
              <button
                type="button"
                class="ide-menu-item"
                role="menuitem"
                onclick="if (typeof Format === 'function') Format()"
              >
                <i class="ti ti-wand"></i>
                <span>Format Code</span>
                <span class="ide-menu-kbd">Shift+Alt+F</span>
              </button>
              <button
                type="button"
                id="wipe-btn"
                class="ide-menu-item ide-menu-item-danger"
                role="menuitem"
                title="Reset Project"
                onclick="
                  Prompt('Are you sure you wanna start over again?', WipeProject)
                "
              >
                <i class="ti ti-trash"></i>
                <span>Reset Project</span>
              </button>
            </div>
          </div>

          <div class="ide-menu" data-menu="view">
            <button
              type="button"
              class="ide-menu-trigger"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <span>View</span>
            </button>
            <div class="ide-menu-dropdown" role="menu">
              <button
                type="button"
                id="minimize-all-btn"
                class="ide-menu-item"
                role="menuitem"
                onclick="ToggleMinimizeAll()"
                title="Minimize All Windows"
              >
                <i class="ti ti-arrows-minimize"></i>
                <span>Minimize All Windows</span>
              </button>
              <button
                type="button"
                class="ide-menu-item"
                role="menuitem"
                onclick="ToggleConsoleDrawer()"
              >
                <i class="ti ti-terminal-2"></i>
                <span>Toggle Console</span>
              </button>
              <div class="ide-menu-sep"></div>
              <button
                type="button"
                id="ide-fullscreen-menu-btn"
                class="ide-menu-item"
                role="menuitem"
                onclick="ToggleAppFullscreen()"
              >
                <i class="ti ti-arrows-maximize"></i>
                <span>Browser Fullscreen</span>
              </button>
              <button
                type="button"
                class="ide-menu-item"
                role="menuitem"
                onclick="TogglePreviewFullscreen()"
              >
                <i class="ti ti-maximize"></i>
                <span>Preview Fullscreen</span>
              </button>
              <button
                type="button"
                class="ide-menu-item"
                role="menuitem"
                onclick="PopOutPreview()"
              >
                <i class="ti ti-external-link"></i>
                <span>Pop Out Preview</span>
              </button>
            </div>
          </div>

          <div class="ide-menu" data-menu="settings">
            <button
              type="button"
              class="ide-menu-trigger"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <span>Settings</span>
            </button>
            <div class="ide-menu-dropdown" role="menu">
              <div class="ide-menu-field">
                <label for="mode-dropdown">Editor Mode</label>
                <select id="mode-dropdown"></select>
              </div>
              <div class="ide-menu-field">
                <label for="layout-dropdown">Split Layout</label>
                <select id="layout-dropdown"></select>
              </div>
              <div class="ide-menu-field">
                <label for="theme-dropdown">Theme</label>
                <select id="theme-dropdown"></select>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="minimized-dock" class="nav-panel center"></div>

      <div class="nav-panel right">
        <button
          id="ide-fullscreen-btn"
          onclick="ToggleAppFullscreen()"
          title="Enter Browser Fullscreen"
        >
          <i class="ti ti-arrows-maximize"></i>
        </button>
      </div>
    </nav>

    <div id="container" class="vertical layout-el">
      <div id="editor-panel" class="vertical layout-el">
        <div id="html-panel" class="editor vertical layout-el">
          <div class="editor-nav" data-size="[100, 0, 0]">
            <i class="editor-icon ti ti-brand-html5"></i>
            <span class="editor-name">index.html</span>
            <div class="editor-nav-actions">
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ToggleMinimizePane('html')"
                title="Minimize HTML"
              >
                <i class="ti ti-minus"></i>
              </button>
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ToggleMaximizePane('html')"
                title="Maximize / Restore HTML"
              >
                <i class="ti ti-square"></i>
              </button>
            </div>
          </div>
          <div id="editor-html" class="monaco-host"></div>
        </div>

        <div id="css-panel" class="editor vertical layout-el">
          <div class="editor-nav" data-size="[0, 100, 0]">
            <i class="editor-icon ti ti-brand-css3"></i>
            <span class="editor-name">style.css</span>
            <div class="editor-nav-actions">
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ToggleMinimizePane('css')"
                title="Minimize CSS"
              >
                <i class="ti ti-minus"></i>
              </button>
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ToggleMaximizePane('css')"
                title="Maximize / Restore CSS"
              >
                <i class="ti ti-square"></i>
              </button>
            </div>
          </div>
          <div id="editor-css" class="monaco-host"></div>
        </div>

        <div id="js-panel" class="editor vertical layout-el">
          <div class="editor-nav" data-size="[0, 0, 100]">
            <i class="editor-icon ti ti-brand-javascript"></i>
            <span class="editor-name">script.js</span>
            <div class="editor-nav-actions">
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ToggleMinimizePane('js')"
                title="Minimize JS"
              >
                <i class="ti ti-minus"></i>
              </button>
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ToggleMaximizePane('js')"
                title="Maximize / Restore JS"
              >
                <i class="ti ti-square"></i>
              </button>
            </div>
          </div>
          <div id="editor-js" class="monaco-host"></div>
        </div>
      </div>

      <div id="output-panel" class="editor layout-el">
        <div class="editor-nav" id="output-nav">
          <i class="editor-icon ti ti-browser"></i>
          <span class="editor-name">OUTPUT</span>
          <div class="editor-nav-actions">
            <button
              type="button"
              id="popout-preview-btn"
              class="pane-win-btn"
              onclick="event.stopPropagation(); PopOutPreview()"
              title="Open Preview in New Page"
            >
              <i class="ti ti-external-link"></i>
            </button>
            <button
              type="button"
              id="fullscreen-preview-btn"
              class="pane-win-btn"
              onclick="event.stopPropagation(); TogglePreviewFullscreen()"
              title="Preview Fullscreen"
            >
              <i class="ti ti-maximize"></i>
            </button>
            <button
              type="button"
              class="pane-win-btn"
              onclick="event.stopPropagation(); ToggleMinimizePane('output')"
              title="Minimize Output"
            >
              <i class="ti ti-minus"></i>
            </button>
            <button
              type="button"
              class="pane-win-btn"
              onclick="event.stopPropagation(); ToggleMaximizePane('output')"
              title="Maximize / Restore Output"
            >
              <i class="ti ti-square"></i>
            </button>
          </div>
        </div>
        <button
          type="button"
          id="exit-preview-fs-btn"
          onclick="ExitPreviewFullscreen()"
          title="Exit Preview Fullscreen"
        >
          <i class="ti ti-arrows-minimize"></i>
          <span>Exit Preview</span>
        </button>
        <iframe id="output" frameborder="0" sandbox="allow-scripts"></iframe>
        <div id="console-drawer" class="console-drawer collapsed">
          <div class="console-header" onclick="ToggleConsoleDrawer()">
            <div class="console-header-left">
              <i class="ti ti-terminal-2"></i>
              <span>CONSOLE</span>
              <span id="console-log-badge" class="console-badge" style="display: none">0</span>
              <span id="console-err-badge" class="console-badge console-badge-err" style="display: none">0</span>
            </div>
            <div class="console-header-actions">
              <button
                type="button"
                class="pane-win-btn"
                onclick="event.stopPropagation(); ClearConsoleOutput()"
                title="Clear Console"
              >
                <i class="ti ti-ban"></i>
              </button>
              <button
                type="button"
                class="pane-win-btn"
                id="console-toggle-btn"
                title="Toggle Console"
              >
                <i class="ti ti-chevron-up"></i>
              </button>
            </div>
          </div>
          <div id="console-output" class="console-output"></div>
        </div>
      </div>

      <div id="all-minimized-empty" style="display: none">
        <i class="ti ti-layout-off"></i>
        <p>All windows are minimized</p>
        <button type="button" onclick="RestoreAllPanes()">Restore All</button>
      </div>
    </div>`;
}

function inlineJetBrainsMonoCss() {
  const cssDir = "vendor/fonts/jetbrains-mono";
  let css = readPublic(`${cssDir}/jetbrains-mono.css`);
  css = css.replace(/url\(\.\/([^)]+\.woff2)\)/g, (_, file) => {
    const b64 = readPublicBinary(`${cssDir}/${file}`).toString("base64");
    return `url("data:font/woff2;base64,${b64}")`;
  });
  return css;
}

function inlineTablerIconsCss() {
  const cssDir = "vendor/tabler-icons";
  let css = readPublic(`${cssDir}/tabler-icons.min.css`);
  const woff2B64 = readPublicBinary(`${cssDir}/fonts/tabler-icons.woff2`).toString(
    "base64",
  );
  css = css.replace(
    /src:url\("\.\/fonts\/tabler-icons\.woff2"\)[^}]+\}/,
    `src:url("data:font/woff2;base64,${woff2B64}") format("woff2")}`,
  );
  return css;
}

function buildInlineThemesScript() {
  const map = {};
  for (const name of THEMES) {
    map[name] = readPublic(`src/styling/themes/${name}/${name}.css`);
  }

  return `
const themes = ${JSON.stringify(THEMES)};
const THEME_CSS = ${JSON.stringify(map)};

const themeStylePage = document.createElement("style");
themeStylePage.id = "theme-style-page";
document.head.appendChild(themeStylePage);

const themeDropdown = document.getElementById("theme-dropdown");
themes.forEach((theme) => {
  themeDropdown.innerHTML += \`<option>\${theme.toUpperCase()}</option>\`;
});

const themeIndex = Number(localStorage.getItem("themeIndex")) || 0;
themeDropdown.selectedIndex = themeIndex;
SetTheme(themes[themeIndex] || "default-dark");

themeDropdown.addEventListener("change", () => {
  SetTheme(themeDropdown.value.toLowerCase());
});

window.addEventListener("beforeunload", () => {
  localStorage.setItem(
    "themeIndex",
    themes.indexOf(themeDropdown.value.toLowerCase()),
  );
});

function SetTheme(theme) {
  themeStylePage.textContent = THEME_CSS[theme] || THEME_CSS["default-dark"] || "";
  if (typeof ApplyMonacoTheme === "function") {
    ApplyMonacoTheme(theme);
  }
}
`;
}

function buildSingleFile(monacoModules) {
  const styleCss =
    readPublic("src/styling/style.css").replace(
      /@import\s+url\(["'][^"']*jetbrains-mono\.css["']\);\s*/i,
      "",
    ) +
    "\n" +
    buildStandaloneExtraCss();
  const monacoCss = readUtf8(path.join(MONACO_VS_DIR, "editor", "editor.main.css"));

  const prettierScripts = PRETTIER_FILES.map(
    (p) => `<script>${escapeScriptContent(readPublic(p))}</script>`,
  ).join("\n    ");

  const assetsDir = path.join(MONACO_VS_DIR, "assets");
  const workerEls = WORKERS.map(({ id, prefix }) => {
    const b64 = fs.readFileSync(findAssetByPrefix(assetsDir, prefix)).toString("base64");
    return `<script type="text/plain" id="${id}">${b64}</script>`;
  }).join("\n    ");

  const preAppScripts = [
    `var settings = { autocompleteHtml: true, autocompleteCss: true, autocompleteJs: true };\nvar assets = null;`,
    readPublic("vendor/splitjs/split.min.js"),
    readUtf8(EMMET_MIN_JS),
    readUtf8(path.join(MONACO_VS_DIR, "loader.js")),
  ]
    .map((js) => `<script>${escapeScriptContent(js)}</script>`)
    .join("\n    ");

  const monacoModuleScripts = monacoModules
    .map((m) => `<script>${escapeScriptContent(m.src)}</script>`)
    .join("\n    ");

  const appScripts = [
    readPublic("src/javascript/overlay.js"),
    readPublic("src/javascript/menubar.js"),
    readPublic("src/javascript/layout.js"),
    readPublic("src/javascript/run.js"),
    readPublic("src/javascript/alert.js"),
    buildEditorJs(),
    buildInlineThemesScript(),
    readPublic("src/javascript/prompt.js"),
    buildStandaloneFeaturesJs(),
  ]
    .map((js) => `<script>${escapeScriptContent(js)}</script>`)
    .join("\n    ");

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CodeLo IDE</title>
    <style id="jetbrains-mono-css">
${inlineJetBrainsMonoCss()}
    </style>
    <style id="tabler-icons-css">
${inlineTablerIconsCss()}
    </style>
    <style id="monaco-editor-css">
${monacoCss}
    </style>
    <style id="codelo-ide-css">
${styleCss}
    </style>
    ${prettierScripts}
  </head>

  <body>
${buildStandaloneBodyMarkup()}

    ${workerEls}
    ${preAppScripts}
    ${monacoModuleScripts}
    ${appScripts}
  </body>
</html>
`;

  fs.writeFileSync(SINGLE_OUTPUT, html, "utf8");
  console.log(
    `[single] Generated ${SINGLE_OUTPUT} (${(Buffer.byteLength(html, "utf8") / 1024 / 1024).toFixed(2)} MB)`,
  );
}

function buildSeparatedFiles(monacoModules) {
  fs.rmSync(SEPARATED_DIR, { recursive: true, force: true });
  fs.mkdirSync(SEPARATED_DIR, { recursive: true });

  // 1. CSS & Themes
  const styleCss =
    readPublic("src/styling/style.css").replace(
      /@import\s+url\(["'][^"']*jetbrains-mono\.css["']\);/i,
      '@import url("../vendor/fonts/jetbrains-mono/jetbrains-mono.css");',
    ) +
    "\n" +
    buildStandaloneExtraCss();
  writeFileEnsureDir(path.join(SEPARATED_DIR, "css", "style.css"), styleCss);

  for (const name of THEMES) {
    writeFileEnsureDir(
      path.join(SEPARATED_DIR, "css", "themes", name, `${name}.css`),
      readPublic(`src/styling/themes/${name}/${name}.css`),
    );
  }

  // 2. Vendor: JetBrains Mono
  const jbDir = path.join(PUBLIC_DIR, "vendor", "fonts", "jetbrains-mono");
  for (const file of fs.readdirSync(jbDir)) {
    writeFileEnsureDir(
      path.join(SEPARATED_DIR, "vendor", "fonts", "jetbrains-mono", file),
      fs.readFileSync(path.join(jbDir, file)),
    );
  }

  // 3. Vendor: Tabler Icons (woff2 only for offline compatibility & compact size)
  let tablerCss = readPublic("vendor/tabler-icons/tabler-icons.min.css").replace(
    /src:url\("\.\/fonts\/tabler-icons\.woff2"\)[^}]+\}/,
    'src:url("./fonts/tabler-icons.woff2") format("woff2")}',
  );
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "vendor", "tabler-icons", "tabler-icons.min.css"),
    tablerCss,
  );
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "vendor", "tabler-icons", "fonts", "tabler-icons.woff2"),
    readPublicBinary("vendor/tabler-icons/fonts/tabler-icons.woff2"),
  );

  // 4. Vendor: Prettier, Split.js, Emmet
  for (const rel of PRETTIER_FILES) {
    writeFileEnsureDir(path.join(SEPARATED_DIR, rel), readPublicBinary(rel));
  }
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "vendor", "splitjs", "split.min.js"),
    readPublicBinary("vendor/splitjs/split.min.js"),
  );
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "vendor", "emmet", "emmet-monaco.min.js"),
    fs.readFileSync(EMMET_MIN_JS),
  );

  // 5. Vendor: Monaco CSS, loader, AMD modules, and separated base64 worker scripts
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "vendor", "monaco", "vs", "editor", "editor.main.css"),
    fs.readFileSync(path.join(MONACO_VS_DIR, "editor", "editor.main.css")),
  );
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "vendor", "monaco", "vs", "loader.js"),
    fs.readFileSync(path.join(MONACO_VS_DIR, "loader.js")),
  );

  for (const m of monacoModules) {
    writeFileEnsureDir(
      path.join(SEPARATED_DIR, "vendor", "monaco", "vs", m.relJs),
      m.src,
    );
  }

  const assetsDir = path.join(MONACO_VS_DIR, "assets");
  const workerScriptTags = [];
  for (const { id, file, prefix } of WORKERS) {
    const b64 = fs.readFileSync(findAssetByPrefix(assetsDir, prefix)).toString("base64");
    const workerJs = `window.__CODELO_WORKERS__ = window.__CODELO_WORKERS__ || {};\nwindow.__CODELO_WORKERS__[${JSON.stringify(id)}] = ${JSON.stringify(b64)};\n`;
    writeFileEnsureDir(
      path.join(SEPARATED_DIR, "vendor", "monaco", "workers", file),
      workerJs,
    );
    workerScriptTags.push(`<script src="./vendor/monaco/workers/${file}"></script>`);
  }

  // 6. App JS
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "js", "bootstrap.js"),
    `var settings = { autocompleteHtml: true, autocompleteCss: true, autocompleteJs: true };\nvar assets = null;\n`,
  );
  for (const name of ["overlay.js", "menubar.js", "layout.js", "run.js", "alert.js", "prompt.js"]) {
    writeFileEnsureDir(
      path.join(SEPARATED_DIR, "js", name),
      readPublic(`src/javascript/${name}`),
    );
  }
  writeFileEnsureDir(path.join(SEPARATED_DIR, "js", "editor.js"), buildEditorJs());
  const themeJs = readPublic("src/javascript/theme.js").replace(
    "./src/styling/themes/",
    "./css/themes/",
  );
  writeFileEnsureDir(path.join(SEPARATED_DIR, "js", "theme.js"), themeJs);
  writeFileEnsureDir(
    path.join(SEPARATED_DIR, "js", "standalone-features.js"),
    buildStandaloneFeaturesJs(),
  );

  // 7. index.html
  const prettierTags = PRETTIER_FILES.map(
    (rel) => `<script src="./${rel}"></script>`,
  ).join("\n    ");
  const monacoModuleTags = monacoModules
    .map((m) => `<script src="./vendor/monaco/vs/${m.relJs}"></script>`)
    .join("\n    ");

  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CodeLo IDE</title>
    <link rel="stylesheet" href="./vendor/tabler-icons/tabler-icons.min.css" />
    <link rel="stylesheet" href="./vendor/monaco/vs/editor/editor.main.css" />
    <link rel="stylesheet" href="./css/style.css" />
    ${prettierTags}
  </head>

  <body>
${buildStandaloneBodyMarkup()}

    <script src="./js/bootstrap.js"></script>
    <script src="./vendor/splitjs/split.min.js"></script>
    <script src="./vendor/emmet/emmet-monaco.min.js"></script>
    ${workerScriptTags.join("\n    ")}
    <script src="./vendor/monaco/vs/loader.js"></script>
    ${monacoModuleTags}
    <script src="./js/overlay.js"></script>
    <script src="./js/menubar.js"></script>
    <script src="./js/layout.js"></script>
    <script src="./js/run.js"></script>
    <script src="./js/alert.js"></script>
    <script src="./js/editor.js"></script>
    <script src="./js/theme.js"></script>
    <script src="./js/prompt.js"></script>
    <script src="./js/standalone-features.js"></script>
  </body>
</html>
`;

  writeFileEnsureDir(path.join(SEPARATED_DIR, "index.html"), indexHtml);
  console.log(`[separated] Generated ${SEPARATED_DIR}\\index.html`);
}

const args = new Set(process.argv.slice(2));
const onlySingle = args.has("--single") && !args.has("--separated");
const onlySeparated = args.has("--separated") && !args.has("--single");

const monacoModules = collectMonacoAmdModules();
console.log(`Resolved ${monacoModules.length} Monaco AMD modules + ${WORKERS.length} web workers.`);

if (!onlySingle) {
  buildSeparatedFiles(monacoModules);
}
if (!onlySeparated) {
  buildSingleFile(monacoModules);
}
