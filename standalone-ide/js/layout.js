const layoutEls = document.querySelectorAll(".layout-el");
const layoutDropdown = document.getElementById("layout-dropdown");
const modeDropdown = document.getElementById("mode-dropdown");

const layouts = [{ layout: "vertical" }, { layout: "horizontal" }];

const modes = [
  { mode: "seperate", editorSize: [33, 33, 34], gutterSize: 8 },
  { mode: "html mixed", editorSize: [100, 0, 0], gutterSize: 0 },
];

const EDITOR_TAB_META = {
  html: {
    panelId: "html-panel",
    tabId: "tab-html",
    file: "index.html",
    icon: "ti-brand-html5",
    iconClass: "tab-icon-html",
  },
  css: {
    panelId: "css-panel",
    tabId: "tab-css",
    file: "style.css",
    icon: "ti-brand-css3",
    iconClass: "tab-icon-css",
  },
  js: {
    panelId: "js-panel",
    tabId: "tab-js",
    file: "script.js",
    icon: "ti-brand-javascript",
    iconClass: "tab-icon-js",
  },
};

const PANE_META = {
  editor: { id: "editor-panel", label: "Editor", icon: "ti-code" },
  output: { id: "output-panel", label: "Output", icon: "ti-browser" },
};

const minimizedPanes = {
  editor: false,
  output: false,
};

let activeEditorTab = localStorage.getItem("activeEditorTab") || "html";
if (!EDITOR_TAB_META[activeEditorTab]) {
  activeEditorTab = "html";
}

let mainSplit = null;

const tabsBarEl = document.getElementById("editor-tabs-bar");
if (tabsBarEl) {
  tabsBarEl.addEventListener("dblclick", (e) => {
    if (e.target.closest("button")) return;
    ToggleMaximizePane("editor");
  });
}

const outputNav = document.getElementById("output-nav");
if (outputNav) {
  outputNav.addEventListener("dblclick", () => ToggleMaximizePane("output"));
}

layouts.forEach((layout) => {
  layoutDropdown.innerHTML += `
      <option>
        ${layout.layout.toUpperCase()}
      </option>
    `;
});

modes.forEach((mode) => {
  modeDropdown.innerHTML += `
      <option>
        ${mode.mode.toUpperCase()}
      </option>
    `;
});

layoutDropdown.addEventListener("change", () => {
  updateLayout();
});

modeDropdown.addEventListener("change", () => {
  const isMixed = modeDropdown.value.toLowerCase() === "html mixed";
  if (isMixed) {
    SetFullPage();
    activeEditorTab = "html";
  } else {
    SeperateCode();
  }
  minimizedPanes.editor = false;
  updateLayout();
});

window.addEventListener("DOMContentLoaded", updateLayout);

const savedLayoutMode = (localStorage.getItem("layoutMode") || "vertical").toLowerCase();
const initialLayoutIdx = layouts.findIndex((l) => l.layout === savedLayoutMode);
layoutDropdown.selectedIndex = initialLayoutIdx >= 0 ? initialLayoutIdx : 0;

const savedModeIndex = localStorage.getItem("modeIndex");
const modeIndex = savedModeIndex == null ? 0 : savedModeIndex;
modeDropdown.selectedIndex = modeIndex;

function getCurrentMode() {
  let modeType = modes[0];
  modes.forEach((mode) => {
    if (mode.mode.toLowerCase() === modeDropdown.value.toLowerCase()) {
      modeType = mode;
    }
  });
  return modeType;
}

function getAvailableEditorKeys() {
  const modeType = getCurrentMode();
  return modeType.mode === "html mixed" ? ["html"] : ["html", "css", "js"];
}

function GetActiveEditorTab() {
  return activeEditorTab;
}
window.GetActiveEditorTab = GetActiveEditorTab;

function SwitchEditorTab(tabKey, options = {}) {
  const { focus = true } = options;
  const available = getAvailableEditorKeys();
  const nextTab = available.includes(tabKey) ? tabKey : available[0] || "html";
  activeEditorTab = nextTab;
  localStorage.setItem("activeEditorTab", nextTab);

  for (const key of ["html", "css", "js"]) {
    const meta = EDITOR_TAB_META[key];
    const tabBtn = document.getElementById(meta.tabId);
    const panelEl = document.getElementById(meta.panelId);
    const isAvailable = available.includes(key);
    const isActive = isAvailable && key === nextTab;

    if (tabBtn) {
      tabBtn.style.display = isAvailable ? "inline-flex" : "none";
      tabBtn.classList.toggle("active", isActive);
      tabBtn.setAttribute("aria-selected", isActive ? "true" : "false");
    }
    if (panelEl) {
      panelEl.style.display = isActive ? "flex" : "none";
      panelEl.style.width = isActive ? "100%" : "";
      panelEl.style.height = isActive ? "100%" : "";
    }
  }

  const activeMeta = EDITOR_TAB_META[nextTab];
  const breadcrumbIcon = document.getElementById("breadcrumb-icon");
  const breadcrumbFile = document.getElementById("breadcrumb-filename");
  if (breadcrumbIcon && activeMeta) {
    breadcrumbIcon.className = `ti ${activeMeta.icon} tab-icon ${activeMeta.iconClass}`;
  }
  if (breadcrumbFile && activeMeta) {
    breadcrumbFile.textContent = activeMeta.file;
  }

  if (typeof RefreshEditors === "function") {
    RefreshEditors();
  }

  if (focus) {
    const adapter =
      nextTab === "css"
        ? typeof cssEditor !== "undefined" && cssEditor
        : nextTab === "js"
          ? typeof jsEditor !== "undefined" && jsEditor
          : typeof htmlEditor !== "undefined" && htmlEditor;
    if (adapter && typeof adapter.focus === "function") {
      adapter.focus();
    }
  }
}
window.SwitchEditorTab = SwitchEditorTab;

function setDraggingState(isDragging) {
  document.body.classList.toggle("dragging-split", isDragging);
  if (!isDragging && typeof RefreshEditors === "function") {
    RefreshEditors();
  }
}

function destroySplits() {
  if (mainSplit) {
    mainSplit.destroy();
    mainSplit = null;
  }
}

function normalizePaneKey(pane) {
  if (pane === "html" || pane === "css" || pane === "js") return "editor";
  return pane;
}

function applyPaneVisibilityAndSplits() {
  const layoutType = layoutDropdown.value.toLowerCase();
  const oppositeLayout = layoutType === "vertical" ? "horizontal" : "vertical";

  layoutEls.forEach((element) => {
    layouts.forEach((item) => {
      element.classList.remove(item.layout);
    });
    element.classList.add(layoutType);
  });

  destroySplits();

  SwitchEditorTab(activeEditorTab, { focus: false });

  const editorPanel = document.getElementById("editor-panel");
  const outputPanel = document.getElementById("output-panel");
  const emptyState = document.getElementById("all-minimized-empty");

  const hasEditorVisible = !minimizedPanes.editor;
  const hasOutputVisible = !minimizedPanes.output;

  if (editorPanel) {
    editorPanel.style.display = hasEditorVisible ? "flex" : "none";
    editorPanel.style.width = "";
    editorPanel.style.height = "";
  }
  if (outputPanel) {
    outputPanel.style.display = hasOutputVisible ? "flex" : "none";
    outputPanel.style.width = "";
    outputPanel.style.height = "";
  }
  if (emptyState) {
    emptyState.style.display =
      !hasEditorVisible && !hasOutputVisible ? "flex" : "none";
  }

  if (hasEditorVisible && hasOutputVisible) {
    mainSplit = Split(["#editor-panel", "#output-panel"], {
      direction: oppositeLayout,
      sizes: [50, 50],
      minSize: 80,
      snapOffset: 24,
      gutterSize: 8,
      onDragStart: () => setDraggingState(true),
      onDragEnd: () => setDraggingState(false),
    });
  } else if (hasEditorVisible && editorPanel) {
    editorPanel.style.width = "100%";
    editorPanel.style.height = "100%";
  } else if (hasOutputVisible && outputPanel) {
    outputPanel.style.width = "100%";
    outputPanel.style.height = "100%";
  }

  if (typeof RefreshEditors === "function") {
    RefreshEditors();
  }
  RenderMinimizedDock();
}

function updateLayout() {
  const modeType = getCurrentMode();
  const layoutType = layoutDropdown.value.toLowerCase();
  let layoutObj = layouts[0];
  layouts.forEach((element) => {
    if (element.layout === layoutType) layoutObj = element;
  });

  applyPaneVisibilityAndSplits();

  localStorage.setItem("layoutMode", layoutObj.layout);
  localStorage.setItem("modeIndex", modes.indexOf(modeType));
}

function ToggleMinimizePane(pane) {
  const key = normalizePaneKey(pane);
  if (!(key in minimizedPanes)) return;
  minimizedPanes[key] = !minimizedPanes[key];
  applyPaneVisibilityAndSplits();
}

function ToggleMaximizePane(pane) {
  const key = normalizePaneKey(pane);

  if (key === "output") {
    if (minimizedPanes.output) {
      minimizedPanes.output = false;
      applyPaneVisibilityAndSplits();
      return;
    }
    minimizedPanes.editor = !minimizedPanes.editor;
    applyPaneVisibilityAndSplits();
    return;
  }

  if (key === "editor") {
    if (minimizedPanes.editor) {
      minimizedPanes.editor = false;
      minimizedPanes.output = true;
      applyPaneVisibilityAndSplits();
      return;
    }
    minimizedPanes.output = !minimizedPanes.output;
    applyPaneVisibilityAndSplits();
  }
}

function RestoreAllPanes() {
  minimizedPanes.editor = false;
  minimizedPanes.output = false;
  if (typeof IsRefrenceMinimized === "function" && IsRefrenceMinimized()) {
    if (typeof ShowRefrence === "function") ShowRefrence();
  }
  applyPaneVisibilityAndSplits();
}

function ToggleMinimizeAll() {
  const anyPaneOpen = !minimizedPanes.editor || !minimizedPanes.output;
  const refOpen =
    typeof refrence !== "undefined" &&
    refrence &&
    refrence.style.display !== "none";

  if (anyPaneOpen || refOpen) {
    minimizedPanes.editor = true;
    minimizedPanes.output = true;
    if (refOpen && typeof MinimizeRefrence === "function") {
      MinimizeRefrence();
    }
    applyPaneVisibilityAndSplits();
  } else {
    RestoreAllPanes();
  }
}

function RenderMinimizedDock() {
  const dock = document.getElementById("minimized-dock");
  const minAllBtn = document.getElementById("minimize-all-btn");
  if (!dock) return;

  dock.innerHTML = "";
  const minimizedList = ["editor", "output"].filter(
    (key) => minimizedPanes[key],
  );

  const refMin =
    typeof IsRefrenceMinimized === "function" && IsRefrenceMinimized();

  for (const key of minimizedList) {
    const meta = PANE_META[key];
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "dock-restore-chip";
    chip.innerHTML = `<i class="ti ${meta.icon}"></i><span>${meta.label}</span>`;
    chip.title = `Restore ${meta.label}`;
    chip.addEventListener("click", () => {
      minimizedPanes[key] = false;
      applyPaneVisibilityAndSplits();
    });
    dock.appendChild(chip);
  }

  if (refMin) {
    const refChip = document.createElement("button");
    refChip.type = "button";
    refChip.className = "dock-restore-chip";
    refChip.innerHTML = `<i class="ti ti-photo"></i><span>Reference</span>`;
    refChip.title = "Restore Reference";
    refChip.addEventListener("click", () => {
      if (typeof ShowRefrence === "function") ShowRefrence();
    });
    dock.appendChild(refChip);
  }

  if (minimizedList.length > 0) {
    const restoreAllChip = document.createElement("button");
    restoreAllChip.type = "button";
    restoreAllChip.className = "dock-restore-chip dock-restore-all";
    restoreAllChip.innerHTML = `<i class="ti ti-arrows-maximize"></i><span>Restore All</span>`;
    restoreAllChip.addEventListener("click", RestoreAllPanes);
    dock.appendChild(restoreAllChip);
  }

  const anyPaneOpen = !minimizedPanes.editor || !minimizedPanes.output;
  if (minAllBtn) {
    if (minAllBtn.classList.contains("ide-menu-item")) {
      minAllBtn.innerHTML = anyPaneOpen
        ? `<i class="ti ti-arrows-minimize"></i><span>Minimize All Windows</span>`
        : `<i class="ti ti-arrows-maximize"></i><span>Restore All Windows</span>`;
    } else {
      minAllBtn.innerHTML = anyPaneOpen
        ? `<i class="ti ti-arrows-minimize"></i>`
        : `<i class="ti ti-arrows-maximize"></i>`;
    }
    minAllBtn.title = anyPaneOpen
      ? "Minimize All Windows"
      : "Restore All Windows";
  }
}
