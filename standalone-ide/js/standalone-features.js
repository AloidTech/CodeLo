(function () {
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
