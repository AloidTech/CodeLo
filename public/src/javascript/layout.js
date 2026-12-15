const layoutEls = document.querySelectorAll(".layout-el");
const layoutDropdown = document.getElementById("layout-dropdown");
const modeDropdown = document.getElementById("mode-dropdown");

const layouts = [{ layout: "horizontal" }, { layout: "vertical" }];

const modes = [
  { mode: "seperate", editorSize: [33, 33, 34], gutterSize: 8 },
  { mode: "html mixed", editorSize: [100, 0, 0], gutterSize: 0 },
];

const PANE_META = {
  html: { id: "html-panel", label: "HTML", icon: "ti-brand-html5" },
  css: { id: "css-panel", label: "CSS", icon: "ti-brand-css3" },
  js: { id: "js-panel", label: "JS", icon: "ti-brand-javascript" },
  output: { id: "output-panel", label: "Output", icon: "ti-browser" },
};

const minimizedPanes = {
  html: false,
  css: false,
  js: false,
  output: false,
};

let editorSplit = null;
let mainSplit = null;

const editorNavs = document.querySelectorAll("#editor-panel .editor-nav");
editorNavs.forEach((nav) => {
  nav.addEventListener("dblclick", () => SetEditorSize(nav));
});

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
  if (modeDropdown.value.toLowerCase() === "html mixed") {
    SetFullPage();
  } else {
    SeperateCode();
  }
  minimizedPanes.html = false;
  minimizedPanes.css = false;
  minimizedPanes.js = false;
  updateLayout();
});

window.addEventListener("DOMContentLoaded", updateLayout);

const savedIndex = localStorage.getItem("layoutIndex");
const index = savedIndex == null ? 0 : savedIndex;
layoutDropdown.selectedIndex = index;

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

function setDraggingState(isDragging) {
  document.body.classList.toggle("dragging-split", isDragging);
  if (!isDragging && typeof RefreshEditors === "function") {
    RefreshEditors();
  }
}

function destroySplits() {
  if (editorSplit) {
    editorSplit.destroy();
    editorSplit = null;
  }
  if (mainSplit) {
    mainSplit.destroy();
    mainSplit = null;
  }
}

function applyPaneVisibilityAndSplits() {
  const modeType = getCurrentMode();
  const layoutType = layoutDropdown.value.toLowerCase();
  const oppositeLayout = layoutType === "vertical" ? "horizontal" : "vertical";

  layoutEls.forEach((element) => {
    layouts.forEach((item) => {
      element.classList.remove(item.layout);
    });
    element.classList.add(layoutType);
  });

  destroySplits();

  const availableEditors = getAvailableEditorKeys();
  const activeEditorIds = [];

  for (const key of ["html", "css", "js"]) {
    const el = document.getElementById(PANE_META[key].id);
    if (!el) continue;
    const isAvailable = availableEditors.includes(key);
    const isVisible = isAvailable && !minimizedPanes[key];
    el.style.display = isVisible ? "flex" : "none";
    el.style.width = "";
    el.style.height = "";
    if (isVisible) {
      activeEditorIds.push(`#${PANE_META[key].id}`);
    }
  }

  const editorPanel = document.getElementById("editor-panel");
  const outputPanel = document.getElementById("output-panel");
  const emptyState = document.getElementById("all-minimized-empty");

  const hasEditorVisible = activeEditorIds.length > 0;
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

  if (activeEditorIds.length > 1) {
    const equalSizes = activeEditorIds.map(() =>
      Math.floor(100 / activeEditorIds.length),
    );
    equalSizes[equalSizes.length - 1] +=
      100 - equalSizes.reduce((a, b) => a + b, 0);

    editorSplit = Split(activeEditorIds, {
      direction: layoutType,
      sizes: equalSizes,
      minSize: 36,
      snapOffset: 24,
      gutterSize: modeType.gutterSize || 8,
      onDragStart: () => setDraggingState(true),
      onDragEnd: () => setDraggingState(false),
    });
  } else if (activeEditorIds.length === 1) {
    const soloEl = document.querySelector(activeEditorIds[0]);
    if (soloEl) {
      soloEl.style.width = "100%";
      soloEl.style.height = "100%";
    }
  }

  if (hasEditorVisible && hasOutputVisible) {
    mainSplit = Split(["#editor-panel", "#output-panel"], {
      direction: oppositeLayout,
      sizes: [45, 55],
      minSize: 60,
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

  localStorage.setItem("layoutIndex", layouts.indexOf(layoutObj));
  localStorage.setItem("modeIndex", modes.indexOf(modeType));
}

function SetEditorSize(navEl) {
  if (!editorSplit) return;
  const editorSize = JSON.parse(navEl.dataset.size);
  const available = getAvailableEditorKeys();
  const visible = available.filter((k) => !minimizedPanes[k]);
  if (visible.length <= 1) return;

  const targetKey = ["html", "css", "js"][
    editorSize.indexOf(Math.max(...editorSize))
  ];
  const visibleIdx = visible.indexOf(targetKey);
  if (visibleIdx === -1) return;

  const currentSizes = editorSplit.getSizes();
  if (currentSizes[visibleIdx] > 95) {
    applyPaneVisibilityAndSplits();
    return;
  }

  const nextSizes = visible.map((_, idx) => (idx === visibleIdx ? 100 : 0));
  editorSplit.setSizes(nextSizes);
  if (typeof RefreshEditors === "function") RefreshEditors();
}

function ToggleMinimizePane(pane) {
  if (!(pane in minimizedPanes)) return;
  minimizedPanes[pane] = !minimizedPanes[pane];
  applyPaneVisibilityAndSplits();
}

function ToggleMaximizePane(pane) {
  const available = getAvailableEditorKeys();

  if (pane === "output") {
    if (minimizedPanes.output) {
      minimizedPanes.output = false;
      applyPaneVisibilityAndSplits();
      return;
    }
    const anyEditorOpen = available.some((k) => !minimizedPanes[k]);
    if (anyEditorOpen) {
      available.forEach((k) => {
        minimizedPanes[k] = true;
      });
    } else {
      available.forEach((k) => {
        minimizedPanes[k] = false;
      });
    }
    applyPaneVisibilityAndSplits();
    return;
  }

  if (!available.includes(pane)) return;
  const otherEditors = available.filter((k) => k !== pane);
  const isAlreadySolo =
    !minimizedPanes[pane] &&
    minimizedPanes.output &&
    otherEditors.every((k) => minimizedPanes[k]);

  if (isAlreadySolo) {
    RestoreAllPanes();
    return;
  }

  minimizedPanes[pane] = false;
  otherEditors.forEach((k) => {
    minimizedPanes[k] = true;
  });
  minimizedPanes.output = true;
  applyPaneVisibilityAndSplits();
}

function RestoreAllPanes() {
  const available = getAvailableEditorKeys();
  available.forEach((k) => {
    minimizedPanes[k] = false;
  });
  minimizedPanes.output = false;
  if (typeof IsRefrenceMinimized === "function" && IsRefrenceMinimized()) {
    if (typeof ShowRefrence === "function") ShowRefrence();
  }
  applyPaneVisibilityAndSplits();
}

function ToggleMinimizeAll() {
  const available = getAvailableEditorKeys();
  const anyPaneOpen =
    available.some((k) => !minimizedPanes[k]) || !minimizedPanes.output;
  const refOpen =
    typeof refrence !== "undefined" &&
    refrence &&
    refrence.style.display !== "none";

  if (anyPaneOpen || refOpen) {
    available.forEach((k) => {
      minimizedPanes[k] = true;
    });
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
  const available = getAvailableEditorKeys();
  const minimizedList = [...available, "output"].filter(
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

  const anyPaneOpen =
    available.some((k) => !minimizedPanes[k]) || !minimizedPanes.output;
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
