(function () {
  function closeAllMenus() {
    document.querySelectorAll(".ide-menu.open").forEach(function (menu) {
      menu.classList.remove("open");
      var trigger = menu.querySelector(".ide-menu-trigger");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    });
  }

  function clampMenuPosition(menu) {
    var dropdown = menu.querySelector(".ide-menu-dropdown");
    if (!dropdown) return;
    dropdown.style.left = "";
    dropdown.style.right = "";
    var rect = dropdown.getBoundingClientRect();
    if (rect.right > window.innerWidth - 8) {
      dropdown.style.left = "auto";
      dropdown.style.right = "0";
    }
    var updatedRect = dropdown.getBoundingClientRect();
    if (updatedRect.left < 8) {
      dropdown.style.right = "auto";
      dropdown.style.left = "0";
    }
  }

  function openMenu(menu) {
    closeAllMenus();
    menu.classList.add("open");
    var trigger = menu.querySelector(".ide-menu-trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "true");
    clampMenuPosition(menu);
  }

  function initIdeMenuBar() {
    var menubar = document.querySelector(".ide-menubar");
    if (!menubar || menubar.dataset.bound === "true") return;
    menubar.dataset.bound = "true";

    menubar.querySelectorAll(".ide-menu").forEach(function (menu) {
      var trigger = menu.querySelector(".ide-menu-trigger");
      if (!trigger) return;

      trigger.addEventListener("click", function (e) {
        e.stopPropagation();
        if (menu.classList.contains("open")) {
          closeAllMenus();
        } else {
          openMenu(menu);
        }
      });

      trigger.addEventListener("mouseenter", function () {
        var anyOpen = menubar.querySelector(".ide-menu.open");
        if (anyOpen && anyOpen !== menu) {
          openMenu(menu);
        }
      });
    });

    menubar.addEventListener("click", function (e) {
      var actionItem = e.target.closest("button.ide-menu-item");
      if (actionItem) {
        setTimeout(closeAllMenus, 0);
      }
    });

    document.addEventListener("click", function (e) {
      if (!e.target.closest(".ide-menubar")) {
        closeAllMenus();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        closeAllMenus();
      }
    });

    window.addEventListener("blur", closeAllMenus);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initIdeMenuBar);
  } else {
    initIdeMenuBar();
  }

  window.CloseIdeMenus = closeAllMenus;
})();
