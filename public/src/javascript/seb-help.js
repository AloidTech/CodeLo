(() => {
  const dropzone = document.getElementById("log-dropzone");
  const fileInput = document.getElementById("log-file-input");
  const filesListEl = document.getElementById("selected-files-list");
  const togglePasteBtn = document.getElementById("toggle-paste-btn");
  const pasteWrap = document.getElementById("paste-wrap");
  const pasteInput = document.getElementById("log-paste-input");
  const studentNameInput = document.getElementById("student-name-input");
  const analyzeBtn = document.getElementById("analyze-btn");
  const formErrorEl = document.getElementById("form-error");
  const diagnosisCard = document.getElementById("diagnosis-card");
  const analyzeAnotherBtn = document.getElementById("analyze-another-btn");

  let selectedFiles = [];

  function showError(msg) {
    if (!formErrorEl) return;
    if (!msg) {
      formErrorEl.style.display = "none";
      formErrorEl.textContent = "";
      return;
    }
    formErrorEl.textContent = msg;
    formErrorEl.style.display = "block";
  }

  function renderSelectedFiles() {
    if (!filesListEl) return;
    filesListEl.innerHTML = "";
    if (selectedFiles.length === 0) {
      filesListEl.style.display = "none";
      return;
    }

    filesListEl.style.display = "flex";
    selectedFiles.forEach((file, idx) => {
      const chip = document.createElement("span");
      chip.className = "file-chip";

      const nameSpan = document.createElement("span");
      nameSpan.textContent = file.name;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.title = "Remove file";
      removeBtn.innerHTML = `<i class="ti ti-x"></i>`;
      removeBtn.addEventListener("click", () => {
        selectedFiles.splice(idx, 1);
        renderSelectedFiles();
      });

      chip.append(nameSpan, removeBtn);
      filesListEl.appendChild(chip);
    });
  }

  function addFiles(fileList) {
    showError("");
    const incoming = Array.from(fileList || []);
    for (const file of incoming) {
      if (selectedFiles.length >= 10) break;
      const already = selectedFiles.some(
        (f) => f.name === file.name && f.size === file.size,
      );
      if (!already) {
        selectedFiles.push(file);
      }
    }
    renderSelectedFiles();
  }

  // Copy path helpers
  document.querySelectorAll(".copy-path-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetId = btn.getAttribute("data-copy-target");
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (!targetEl) return;
      const text = targetEl.textContent || "";
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      const prev = btn.innerHTML;
      btn.innerHTML = `<i class="ti ti-check"></i> Copied`;
      setTimeout(() => {
        btn.innerHTML = prev;
      }, 1500);
    });
  });

  dropzone?.addEventListener("click", () => fileInput?.click());
  dropzone?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput?.click();
    }
  });

  dropzone?.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone?.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });
  dropzone?.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    addFiles(e.dataTransfer?.files);
  });

  fileInput?.addEventListener("change", (e) => {
    addFiles(e.target.files);
    fileInput.value = "";
  });

  togglePasteBtn?.addEventListener("click", () => {
    const visible = pasteWrap.style.display !== "none";
    pasteWrap.style.display = visible ? "none" : "flex";
    if (!visible) {
      pasteInput?.focus();
    }
  });

  function renderDiagnosis(diagnosis) {
    const sev = diagnosis?.severity || "info";
    const sevClass =
      sev === "error" ? "sev-error" : sev === "warning" ? "sev-warning" : "sev-info";

    const iconEl = document.getElementById("diag-severity-icon");
    const badgeEl = document.getElementById("diag-severity-badge");
    const summaryEl = document.getElementById("diag-summary");
    const offendingWrap = document.getElementById("diag-offending-wrap");
    const offendingEl = document.getElementById("diag-offending");
    const explanationEl = document.getElementById("diag-explanation");
    const stepsEl = document.getElementById("diag-steps");
    const metaEl = document.getElementById("diag-meta");
    const techDetails = document.getElementById("tech-details");
    const logLinesEl = document.getElementById("diag-log-lines");
    const sentTimeEl = document.getElementById("sent-time");

    if (iconEl) {
      iconEl.className = `diag-severity-icon ${sevClass}`;
      const iconName =
        sev === "error"
          ? "ti-alert-octagon"
          : sev === "warning"
            ? "ti-alert-triangle"
            : "ti-info-circle";
      iconEl.innerHTML = `<i class="ti ${iconName}"></i>`;
    }

    if (badgeEl) {
      badgeEl.className = `severity-badge ${sevClass}`;
      badgeEl.textContent =
        sev === "error"
          ? "Blocked / Action Required"
          : sev === "warning"
            ? "Check Required"
            : "Info";
    }

    if (summaryEl) {
      summaryEl.textContent = diagnosis?.summary || "Analysis complete";
    }

    const offending = Array.isArray(diagnosis?.offendingItems)
      ? diagnosis.offendingItems
      : [];
    if (offendingWrap && offendingEl) {
      offendingEl.innerHTML = "";
      if (offending.length > 0) {
        offendingWrap.style.display = "block";
        for (const item of offending) {
          const pill = document.createElement("span");
          pill.className = "offending-pill";
          pill.textContent = item;
          offendingEl.appendChild(pill);
        }
      } else {
        offendingWrap.style.display = "none";
      }
    }

    if (explanationEl) {
      explanationEl.textContent = diagnosis?.explanation || "";
    }

    if (stepsEl) {
      stepsEl.innerHTML = "";
      const steps = Array.isArray(diagnosis?.steps) ? diagnosis.steps : [];
      for (const step of steps) {
        const li = document.createElement("li");
        li.textContent = step;
        stepsEl.appendChild(li);
      }
    }

    if (metaEl) {
      metaEl.innerHTML = "";
      const m = diagnosis?.metadata || {};
      const items = [
        m.computerName ? { icon: "ti-device-desktop", text: m.computerName } : null,
        m.sebVersion ? { icon: "ti-shield-lock", text: `SEB ${m.sebVersion}` } : null,
        m.os ? { icon: "ti-cpu", text: m.os } : null,
        m.configFile ? { icon: "ti-file-code", text: m.configFile } : null,
      ].filter(Boolean);

      if (items.length > 0) {
        metaEl.style.display = "flex";
        for (const it of items) {
          const span = document.createElement("span");
          span.className = "meta-pill";
          span.innerHTML = `<i class="ti ${it.icon}"></i>`;
          const txt = document.createTextNode(" " + it.text);
          span.appendChild(txt);
          metaEl.appendChild(span);
        }
      } else {
        metaEl.style.display = "none";
      }
    }

    const keyLines = Array.isArray(diagnosis?.keyLogLines)
      ? diagnosis.keyLogLines
      : [];
    if (techDetails && logLinesEl) {
      if (keyLines.length > 0) {
        techDetails.style.display = "block";
        logLinesEl.textContent = keyLines.join("\n");
      } else {
        techDetails.style.display = "none";
        logLinesEl.textContent = "";
      }
    }

    if (sentTimeEl) {
      sentTimeEl.textContent = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    if (diagnosisCard) {
      diagnosisCard.style.display = "block";
      diagnosisCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  analyzeBtn?.addEventListener("click", async () => {
    showError("");
    const pastedText = String(pasteInput?.value || "");
    if (selectedFiles.length === 0 && !pastedText.trim()) {
      showError(
        "Please select at least one SEB .log file above or paste the log text first.",
      );
      return;
    }

    analyzeBtn.disabled = true;
    const origBtnHtml = analyzeBtn.innerHTML;
    analyzeBtn.innerHTML = `<i class="ti ti-loader-2"></i> Analyzing & Sending...`;

    try {
      const filesPayload = [];
      for (const file of selectedFiles) {
        const content = await file.text();
        if (content.trim()) {
          filesPayload.push({ fileName: file.name, content });
        }
      }
      if (pastedText.trim()) {
        filesPayload.push({
          fileName: "pasted_Runtime.log",
          content: pastedText,
        });
      }

      if (filesPayload.length === 0) {
        showError("The selected file(s) appear to be empty.");
        return;
      }

      const res = await fetch("/seb-logs/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: String(studentNameInput?.value || "").trim(),
          files: filesPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        showError(data?.error || "Could not analyze or send the SEB log.");
        return;
      }

      renderDiagnosis(data.diagnosis);
    } catch (err) {
      showError("Network error while contacting host server. Make sure you are on the exam Wi-Fi.");
    } finally {
      analyzeBtn.disabled = false;
      analyzeBtn.innerHTML = origBtnHtml;
    }
  });

  analyzeAnotherBtn?.addEventListener("click", () => {
    selectedFiles = [];
    renderSelectedFiles();
    if (pasteInput) pasteInput.value = "";
    if (diagnosisCard) diagnosisCard.style.display = "none";
    showError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
})();
