(function () {
  const POPULAR_HEX_COLORS = [
    { hex: "#ffffff", name: "White" },
    { hex: "#000000", name: "Black" },
    { hex: "#f8fafc", name: "Slate 50" },
    { hex: "#f1f5f9", name: "Slate 100" },
    { hex: "#e2e8f0", name: "Slate 200" },
    { hex: "#94a3b8", name: "Slate 400" },
    { hex: "#64748b", name: "Slate 500" },
    { hex: "#334155", name: "Slate 700" },
    { hex: "#1e293b", name: "Slate 800" },
    { hex: "#0f172a", name: "Slate 900" },
    { hex: "#111827", name: "Gray 900" },
    { hex: "#ef4444", name: "Red" },
    { hex: "#dc2626", name: "Red Dark" },
    { hex: "#f87171", name: "Red Light" },
    { hex: "#f97316", name: "Orange" },
    { hex: "#ea580c", name: "Orange Dark" },
    { hex: "#f59e0b", name: "Amber" },
    { hex: "#eab308", name: "Yellow" },
    { hex: "#facc15", name: "Yellow Bright" },
    { hex: "#84cc16", name: "Lime" },
    { hex: "#22c55e", name: "Green" },
    { hex: "#16a34a", name: "Green Dark" },
    { hex: "#10b981", name: "Emerald" },
    { hex: "#14b8a6", name: "Teal" },
    { hex: "#06b6d4", name: "Cyan" },
    { hex: "#0ea5e9", name: "Sky" },
    { hex: "#3b82f6", name: "Blue" },
    { hex: "#2563eb", name: "Blue Dark" },
    { hex: "#60a5fa", name: "Blue Light" },
    { hex: "#6366f1", name: "Indigo" },
    { hex: "#4f46e5", name: "Indigo Dark" },
    { hex: "#8b5cf6", name: "Violet" },
    { hex: "#a855f7", name: "Purple" },
    { hex: "#d946ef", name: "Fuchsia" },
    { hex: "#ec4899", name: "Pink" },
    { hex: "#f43f5e", name: "Rose" },
    { hex: "#ff0000", name: "Pure Red" },
    { hex: "#00ff00", name: "Pure Green" },
    { hex: "#0000ff", name: "Pure Blue" },
    { hex: "#ffff00", name: "Pure Yellow" },
    { hex: "#00ffff", name: "Pure Cyan" },
    { hex: "#ff00ff", name: "Magenta" },
  ];

  const QUICK_SWATCHES = [
    "#ef4444",
    "#f97316",
    "#f59e0b",
    "#22c55e",
    "#10b981",
    "#06b6d4",
    "#3b82f6",
    "#6366f1",
    "#8b5cf6",
    "#ec4899",
    "#111827",
    "#ffffff",
  ];

  // Matches #RGB, #RGBA, #RRGGBB, #RRGGBBAA, rgb(), rgba(), hsl(), hsla()
  const COLOR_REGEX =
    /(#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b|\brgba?\(\s*\d{1,3}%?\s*[,\s]\s*\d{1,3}%?\s*[,\s]\s*\d{1,3}%?(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\)|\bhsla?\(\s*\d{1,3}(?:deg)?\s*[,\s]\s*\d{1,3}%\s*[,\s]\s*\d{1,3}%(?:\s*[,/]\s*(?:0|1|0?\.\d+|\d{1,3}%))?\s*\))/gi;

  // ---------------- Color Conversion Utilities ----------------
  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function rgbToHsv(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const s = max === 0 ? 0 : d / max;
    const v = max;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h, s, v };
  }

  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255),
    };
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0,
      s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return {
      h: Math.round(h),
      s: Math.round(s * 100),
      l: Math.round(l * 100),
    };
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255),
    };
  }

  function parseAlpha(val) {
    if (val === undefined || val === null || val === "") return 1;
    const s = String(val).trim();
    if (s.endsWith("%")) return clamp(parseFloat(s) / 100, 0, 1);
    return clamp(parseFloat(s), 0, 1);
  }

  function parseColorString(str) {
    const s = String(str || "").trim();
    if (s.startsWith("#")) {
      const hex = s.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        const a =
          hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
        return { r, g, b, a, format: "hex" };
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a =
          hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        return { r, g, b, a, format: "hex" };
      }
      return null;
    }

    const rgbMatch = s.match(
      /^rgba?\(\s*(\d{1,3}%?)\s*[,\s]\s*(\d{1,3}%?)\s*[,\s]\s*(\d{1,3}%?)(?:\s*[,/]\s*([0-9.%]+))?\s*\)$/i,
    );
    if (rgbMatch) {
      const parseChan = (c) =>
        c.endsWith("%")
          ? Math.round((clamp(parseFloat(c), 0, 100) / 100) * 255)
          : clamp(parseInt(c, 10), 0, 255);
      return {
        r: parseChan(rgbMatch[1]),
        g: parseChan(rgbMatch[2]),
        b: parseChan(rgbMatch[3]),
        a: parseAlpha(rgbMatch[4]),
        format: "rgb",
      };
    }

    const hslMatch = s.match(
      /^hsla?\(\s*(\d{1,3})(?:deg)?\s*[,\s]\s*(\d{1,3})%\s*[,\s]\s*(\d{1,3})%(?:\s*[,/]\s*([0-9.%]+))?\s*\)$/i,
    );
    if (hslMatch) {
      const rgb = hslToRgb(
        parseInt(hslMatch[1], 10),
        parseInt(hslMatch[2], 10),
        parseInt(hslMatch[3], 10),
      );
      return {
        r: rgb.r,
        g: rgb.g,
        b: rgb.b,
        a: parseAlpha(hslMatch[4]),
        format: "hsl",
      };
    }

    return null;
  }

  function toHexByte(n) {
    return clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  }

  function formatColor(r, g, b, a, format) {
    const alphaRounded = Math.round(clamp(a, 0, 1) * 100) / 100;
    if (format === "rgb") {
      if (alphaRounded < 1) {
        return `rgba(${r}, ${g}, ${b}, ${alphaRounded})`;
      }
      return `rgb(${r}, ${g}, ${b})`;
    }
    if (format === "hsl") {
      const hsl = rgbToHsl(r, g, b);
      if (alphaRounded < 1) {
        return `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alphaRounded})`;
      }
      return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
    }
    const baseHex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    if (alphaRounded < 1) {
      return `${baseHex}${toHexByte(alphaRounded * 255)}`;
    }
    return baseHex;
  }

  function isLikelyHexColorInLine(lineText, matchIndex, matchStr) {
    if (!matchStr.startsWith("#")) return true;
    const before = lineText.slice(0, matchIndex);
    const after = lineText.slice(matchIndex + matchStr.length);
    // Avoid CSS ID selectors like "#abc {" or "#def," at the start of a rule
    if (/^\s*\{/.test(after)) return false;
    if (/^\s*$/.test(before) && /^\s*[,>~+.]/.test(after)) return false;
    // Avoid URL fragments like href="#fff" or id="abc"
    if (/\b(?:href|id|for|name)\s*=\s*["']$/i.test(before)) return false;
    // Must not be part of a longer identifier
    if (/[a-zA-Z0-9_-]/.test(after[0] || "")) return false;
    return true;
  }

  // ---------------- VS Code-Style Floating Color Picker ----------------
  let pickerEl = null;
  let pickerState = null;

  function ensurePickerDOM() {
    if (pickerEl) return pickerEl;
    pickerEl = document.createElement("div");
    pickerEl.id = "cm-color-picker";
    pickerEl.className = "cm-color-picker";
    pickerEl.innerHTML = `
      <div class="cm-cp-header">
        <button type="button" class="cm-cp-format-btn" id="cm-cp-format-btn" title="Click to switch format (HEX / RGB / HSL)">
          <span class="cm-cp-preview-chip" id="cm-cp-preview-chip"></span>
          <span id="cm-cp-value-label">#3b82f6</span>
          <span class="cm-cp-format-tag" id="cm-cp-format-tag">HEX</span>
        </button>
        <button type="button" class="cm-cp-close" id="cm-cp-close" title="Close">&times;</button>
      </div>
      <div class="cm-cp-sv-wrap" id="cm-cp-sv-wrap">
        <canvas id="cm-cp-sv-canvas" width="224" height="128"></canvas>
        <div class="cm-cp-sv-handle" id="cm-cp-sv-handle"></div>
      </div>
      <div class="cm-cp-sliders">
        <div class="cm-cp-slider-row">
          <span class="cm-cp-slider-label">H</span>
          <input type="range" id="cm-cp-hue" class="cm-cp-hue" min="0" max="360" value="217" />
        </div>
        <div class="cm-cp-slider-row">
          <span class="cm-cp-slider-label">A</span>
          <div class="cm-cp-alpha-track">
            <div class="cm-cp-alpha-fill" id="cm-cp-alpha-fill"></div>
            <input type="range" id="cm-cp-alpha" class="cm-cp-alpha" min="0" max="100" value="100" />
          </div>
        </div>
      </div>
      <div class="cm-cp-swatches" id="cm-cp-swatches"></div>
    `;
    document.body.appendChild(pickerEl);

    const swatchesWrap = pickerEl.querySelector("#cm-cp-swatches");
    for (const hex of QUICK_SWATCHES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cm-cp-quick-swatch";
      btn.style.backgroundColor = hex;
      btn.title = hex;
      btn.addEventListener("click", () => {
        if (!pickerState) return;
        const parsed = parseColorString(hex);
        if (!parsed) return;
        const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
        pickerState.h = hsv.h;
        pickerState.s = hsv.s;
        pickerState.v = hsv.v;
        pickerState.a = 1;
        updatePickerUIAndCode();
      });
      swatchesWrap.appendChild(btn);
    }

    pickerEl.querySelector("#cm-cp-close").addEventListener("click", closeColorPicker);

    pickerEl.querySelector("#cm-cp-format-btn").addEventListener("click", () => {
      if (!pickerState) return;
      const order = ["hex", "rgb", "hsl"];
      const nextIdx = (order.indexOf(pickerState.format) + 1) % order.length;
      pickerState.format = order[nextIdx];
      updatePickerUIAndCode();
    });

    const hueInput = pickerEl.querySelector("#cm-cp-hue");
    hueInput.addEventListener("input", () => {
      if (!pickerState) return;
      pickerState.h = Number(hueInput.value);
      updatePickerUIAndCode();
    });

    const alphaInput = pickerEl.querySelector("#cm-cp-alpha");
    alphaInput.addEventListener("input", () => {
      if (!pickerState) return;
      pickerState.a = Number(alphaInput.value) / 100;
      updatePickerUIAndCode();
    });

    const svWrap = pickerEl.querySelector("#cm-cp-sv-wrap");
    let draggingSv = false;

    function handleSvPointer(e) {
      if (!pickerState) return;
      const rect = svWrap.getBoundingClientRect();
      const x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      pickerState.s = x;
      pickerState.v = 1 - y;
      updatePickerUIAndCode();
    }

    svWrap.addEventListener("mousedown", (e) => {
      e.preventDefault();
      draggingSv = true;
      handleSvPointer(e);
    });
    window.addEventListener("mousemove", (e) => {
      if (draggingSv) handleSvPointer(e);
    });
    window.addEventListener("mouseup", () => {
      draggingSv = false;
    });

    document.addEventListener("mousedown", (e) => {
      if (!pickerEl || !pickerEl.classList.contains("visible")) return;
      if (
        pickerEl.contains(e.target) ||
        (e.target && e.target.classList && e.target.classList.contains("cm-color-swatch"))
      ) {
        return;
      }
      closeColorPicker();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && pickerEl && pickerEl.classList.contains("visible")) {
        closeColorPicker();
      }
    });

    return pickerEl;
  }

  function drawSvCanvas(hue) {
    const canvas = pickerEl.querySelector("#cm-cp-sv-canvas");
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const pure = hsvToRgb(hue, 1, 1);

    ctx.fillStyle = `rgb(${pure.r}, ${pure.g}, ${pure.b})`;
    ctx.fillRect(0, 0, w, h);

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, "rgba(255,255,255,1)");
    whiteGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, "rgba(0,0,0,0)");
    blackGrad.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }

  function updatePickerUIAndCode() {
    if (!pickerState || !pickerEl) return;
    const { cm, line, ch, h, s, v, a, format } = pickerState;
    const rgb = hsvToRgb(h, s, v);
    const formatted = formatColor(rgb.r, rgb.g, rgb.b, a, format);

    drawSvCanvas(h);

    const handle = pickerEl.querySelector("#cm-cp-sv-handle");
    handle.style.left = `${s * 100}%`;
    handle.style.top = `${(1 - v) * 100}%`;

    pickerEl.querySelector("#cm-cp-hue").value = String(Math.round(h));
    pickerEl.querySelector("#cm-cp-alpha").value = String(Math.round(a * 100));

    const alphaFill = pickerEl.querySelector("#cm-cp-alpha-fill");
    alphaFill.style.background = `linear-gradient(to right, rgba(${rgb.r},${rgb.g},${rgb.b},0), rgb(${rgb.r},${rgb.g},${rgb.b}))`;

    const cssRgba = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
    pickerEl.querySelector("#cm-cp-preview-chip").style.backgroundColor = cssRgba;
    pickerEl.querySelector("#cm-cp-value-label").textContent = formatted;
    pickerEl.querySelector("#cm-cp-format-tag").textContent = format.toUpperCase();

    if (pickerState.swatchInner) {
      pickerState.swatchInner.style.backgroundColor = cssRgba;
    }

    const from = { line, ch };
    const to = { line, ch: ch + pickerState.currentLength };
    const existingText = cm.getRange(from, to);
    if (existingText !== formatted) {
      pickerState.updatingCode = true;
      cm.replaceRange(formatted, from, to, "+colorPicker");
      pickerState.currentLength = formatted.length;
      pickerState.updatingCode = false;
    }
  }

  function openColorPicker(cm, line, ch, colorText, swatchEl, swatchInner) {
    const parsed = parseColorString(colorText);
    if (!parsed) return;
    ensurePickerDOM();

    const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
    pickerState = {
      cm,
      line,
      ch,
      currentLength: colorText.length,
      h: hsv.h,
      s: hsv.s,
      v: hsv.v,
      a: parsed.a,
      format: parsed.format,
      swatchInner,
      updatingCode: false,
    };

    pickerEl.classList.add("visible");
    updatePickerUIAndCode();

    const rect = swatchEl.getBoundingClientRect();
    const pRect = pickerEl.getBoundingClientRect();
    const margin = 10;

    let left = rect.left;
    if (left + pRect.width > window.innerWidth - margin) {
      left = window.innerWidth - pRect.width - margin;
    }
    if (left < margin) left = margin;

    let top = rect.bottom + 6;
    if (top + pRect.height > window.innerHeight - margin) {
      top = rect.top - pRect.height - 6;
    }
    if (top < margin) top = margin;

    pickerEl.style.left = `${Math.round(left)}px`;
    pickerEl.style.top = `${Math.round(top)}px`;
  }

  function closeColorPicker() {
    if (pickerEl) {
      pickerEl.classList.remove("visible");
    }
    if (pickerState) {
      const cm = pickerState.cm;
      pickerState = null;
      scheduleColorScan(cm);
    }
  }

  // ---------------- Inline Color Swatch Decorations ----------------
  const editorBookmarks = new WeakMap();
  const scanTimers = new WeakMap();

  function clearBookmarks(cm) {
    const list = editorBookmarks.get(cm);
    if (list) {
      for (const bm of list) {
        try {
          bm.clear();
        } catch {
          // ignore
        }
      }
    }
    editorBookmarks.set(cm, []);
  }

  function scanEditorColors(cm) {
    if (pickerState && pickerState.cm === cm && pickerState.updatingCode) {
      return;
    }
    clearBookmarks(cm);
    const bookmarks = [];
    const lineCount = cm.lineCount();

    for (let line = 0; line < lineCount; line++) {
      const text = cm.getLine(line);
      if (!text || (text.indexOf("#") === -1 && !/rgb|hsl/i.test(text))) {
        continue;
      }

      COLOR_REGEX.lastIndex = 0;
      let match;
      while ((match = COLOR_REGEX.exec(text)) !== null) {
        const colorStr = match[0];
        const ch = match.index;
        if (!isLikelyHexColorInLine(text, ch, colorStr)) continue;
        const parsed = parseColorString(colorStr);
        if (!parsed) continue;

        const swatch = document.createElement("span");
        swatch.className = "cm-color-swatch";
        swatch.title = `${colorStr} — click to open color picker`;

        const inner = document.createElement("span");
        inner.className = "cm-color-swatch-inner";
        inner.style.backgroundColor = `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${parsed.a})`;
        swatch.appendChild(inner);

        ((capturedLine, capturedCh, capturedText, capturedSwatch, capturedInner) => {
          capturedSwatch.addEventListener("mousedown", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const currentLineText = cm.getLine(capturedLine) || "";
            const freshText = currentLineText.slice(capturedCh);
            COLOR_REGEX.lastIndex = 0;
            const freshMatch = COLOR_REGEX.exec(freshText);
            const actualText =
              freshMatch && freshMatch.index === 0 ? freshMatch[0] : capturedText;
            openColorPicker(
              cm,
              capturedLine,
              capturedCh,
              actualText,
              capturedSwatch,
              capturedInner,
            );
          });
        })(line, ch, colorStr, swatch, inner);

        const bm = cm.setBookmark(
          { line, ch },
          { widget: swatch, insertLeft: true, handleMouseEvents: true },
        );
        bookmarks.push(bm);
      }
    }

    editorBookmarks.set(cm, bookmarks);
  }

  function scheduleColorScan(cm) {
    if (pickerState && pickerState.cm === cm && pickerState.updatingCode) {
      return;
    }
    const existing = scanTimers.get(cm);
    if (existing) clearTimeout(existing);
    scanTimers.set(
      cm,
      setTimeout(() => scanEditorColors(cm), 120),
    );
  }

  // ---------------- Popular Hex (#) Autocomplete ----------------
  function getHexColorHints(cm) {
    const cur = cm.getCursor();
    const line = cm.getLine(cur.line) || "";
    const before = line.slice(0, cur.ch);
    const match = before.match(/#[0-9a-zA-Z]*$/);
    if (!match) return null;

    const token = match[0];
    const query = token.slice(1).toLowerCase();
    const from = { line: cur.line, ch: cur.ch - token.length };
    const to = cur;

    const filtered = POPULAR_HEX_COLORS.filter((item) => {
      if (!query) return true;
      return (
        item.hex.slice(1).toLowerCase().startsWith(query) ||
        item.name.toLowerCase().includes(query)
      );
    });

    if (filtered.length === 0) return null;

    const list = filtered.map((item) => ({
      text: item.hex,
      displayText: item.hex,
      render: function (el) {
        const row = document.createElement("span");
        row.className = "cm-hint-color-row";

        const box = document.createElement("span");
        box.className = "cm-hint-color-swatch";
        box.style.backgroundColor = item.hex;

        const hexSpan = document.createElement("span");
        hexSpan.className = "cm-hint-color-hex";
        hexSpan.textContent = item.hex;

        const nameSpan = document.createElement("span");
        nameSpan.className = "cm-hint-color-name";
        nameSpan.textContent = item.name;

        row.append(box, hexSpan, nameSpan);
        el.appendChild(row);
      },
    }));

    return { list, from, to };
  }

  function attachColorTools(cm, getAutocompleteEnabled, shouldOfferHexHint) {
    cm.on("change", () => scheduleColorScan(cm));
    scheduleColorScan(cm);

    cm.on("inputRead", (instance, changeObj) => {
      if (typeof getAutocompleteEnabled === "function" && !getAutocompleteEnabled()) {
        return;
      }
      const typed = changeObj?.text?.[0] || "";
      if (!typed) return;
      const cur = instance.getCursor();
      const before = (instance.getLine(cur.line) || "").slice(0, cur.ch);
      if (/#[0-9a-zA-Z]*$/.test(before)) {
        if (typeof shouldOfferHexHint === "function" && !shouldOfferHexHint(instance)) {
          return;
        }
        const hints = getHexColorHints(instance);
        if (hints && hints.list.length > 0) {
          instance.showHint({
            hint: () => getHexColorHints(instance),
            completeSingle: false,
          });
        }
      }
    });
  }

  window.CodeLoColorTools = {
    attachColorTools,
    getHexColorHints,
    scanEditorColors,
  };
})();
