const VSCODE_HTML_BOILERPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Document</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  
  <script src="script.js"></script>
</body>
</html>`;

const DEFAULT_CSS_BOILERPLATE = `* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: sans-serif;
}`;

const DEFAULT_JS_BOILERPLATE = `// Write your JavaScript here
`;

const VSCODE_MIXED_BOILERPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Document</title>
  <style>
${DEFAULT_CSS_BOILERPLATE}
  </style>
</head>
<body>
  
  <script>
${DEFAULT_JS_BOILERPLATE}  </script>
</body>
</html>`;

const POPULAR_HEX_COLORS = [
  { hex: "#ffffff", name: "White" },
  { hex: "#000000", name: "Black" },
  { hex: "#f8fafc", name: "Slate 50" },
  { hex: "#e2e8f0", name: "Slate 200" },
  { hex: "#94a3b8", name: "Slate 400" },
  { hex: "#64748b", name: "Slate 500" },
  { hex: "#334155", name: "Slate 700" },
  { hex: "#1e293b", name: "Slate 800" },
  { hex: "#0f172a", name: "Slate 900" },
  { hex: "#111827", name: "Gray 900" },
  { hex: "#ef4444", name: "Red" },
  { hex: "#dc2626", name: "Red Dark" },
  { hex: "#f97316", name: "Orange" },
  { hex: "#f59e0b", name: "Amber" },
  { hex: "#eab308", name: "Yellow" },
  { hex: "#84cc16", name: "Lime" },
  { hex: "#22c55e", name: "Green" },
  { hex: "#16a34a", name: "Green Dark" },
  { hex: "#10b981", name: "Emerald" },
  { hex: "#14b8a6", name: "Teal" },
  { hex: "#06b6d4", name: "Cyan" },
  { hex: "#0ea5e9", name: "Sky" },
  { hex: "#3b82f6", name: "Blue" },
  { hex: "#2563eb", name: "Blue Dark" },
  { hex: "#6366f1", name: "Indigo" },
  { hex: "#8b5cf6", name: "Violet" },
  { hex: "#a855f7", name: "Purple" },
  { hex: "#d946ef", name: "Fuchsia" },
  { hex: "#ec4899", name: "Pink" },
  { hex: "#f43f5e", name: "Rose" },
];

let monacoRef = null;
let pendingMonacoTheme = "default-dark";

function createMonacoEditorAdapter(containerId, language) {
  let instance = null;
  let pendingValue = "";
  let pendingAutocomplete = true;
  let suppressChange = false;
  const changeListeners = [];
  let resizeObserver = null;

  function buildSuggestOptions(enabled) {
    return {
      quickSuggestions: enabled
        ? { other: true, comments: false, strings: true }
        : false,
      suggestOnTriggerCharacters: Boolean(enabled),
      wordBasedSuggestions: enabled ? "currentDocument" : "off",
      tabCompletion: enabled ? "on" : "off",
      snippetSuggestions: enabled ? "inline" : "none",
    };
  }

  return {
    getValue() {
      return instance ? instance.getValue() : pendingValue;
    },
    setValue(val) {
      const next = String(val ?? "");
      pendingValue = next;
      if (instance && instance.getValue() !== next) {
        instance.setValue(next);
      }
    },
    hasTextFocus() {
      return Boolean(instance && instance.hasTextFocus());
    },
    focus() {
      if (instance) {
        instance.focus();
      }
    },
    getInstance() {
      return instance;
    },
    applyFormattedValue(val) {
      const next = String(val ?? "");
      pendingValue = next;
      if (!instance) return;
      if (instance.getValue() === next) return;
      const model = instance.getModel();
      if (!model) {
        instance.setValue(next);
        return;
      }
      instance.pushUndoStop();
      const applied = instance.executeEdits("codelo-format", [
        { range: model.getFullModelRange(), text: next },
      ]);
      if (!applied) {
        model.pushStackElement();
        model.pushEditOperations(
          [],
          [{ range: model.getFullModelRange(), text: next }],
          () => null,
        );
        model.pushStackElement();
      } else {
        instance.pushUndoStop();
      }
    },
    refresh() {
      if (instance) {
        instance.layout();
      }
    },
    getCursor() {
      if (!instance) return { line: 0, ch: 0 };
      const pos = instance.getPosition();
      return pos ? { line: pos.lineNumber - 1, ch: pos.column - 1 } : { line: 0, ch: 0 };
    },
    setCursor(pos) {
      if (!instance || !pos) return;
      instance.setPosition({
        lineNumber: Math.max(1, (pos.line || 0) + 1),
        column: Math.max(1, (pos.ch || 0) + 1),
      });
    },
    on(eventName, cb) {
      if (eventName === "change" && typeof cb === "function") {
        changeListeners.push(cb);
      }
    },
    setAutocompleteEnabled(enabled) {
      pendingAutocomplete = Boolean(enabled);
      if (instance) {
        instance.updateOptions(buildSuggestOptions(pendingAutocomplete));
      }
    },
    _mount(monaco) {
      const selfAdapter = this;
      const container = document.getElementById(containerId);
      if (!container) return;

      const suggestOpts = buildSuggestOptions(pendingAutocomplete);
      suppressChange = true;
      instance = monaco.editor.create(container, {
        value: pendingValue,
        language,
        theme: resolveMonacoThemeId(pendingMonacoTheme),
        automaticLayout: true,
        fontFamily: '"JetBrains Mono", Consolas, "Courier New", monospace',
        fontSize: 13,
        lineHeight: 20,
        tabSize: 2,
        insertSpaces: true,
        minimap: { enabled: false },
        colorDecorators: true,
        "semanticHighlighting.enabled": true,
        bracketPairColorization: { enabled: true },
        autoClosingBrackets: "always",
        autoClosingQuotes: "always",
        autoClosingOvertype: "always",
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        renderLineHighlight: "line",
        padding: { top: 8, bottom: 8 },
        fixedOverflowWidgets: true,
        ...suggestOpts,
      });
      suppressChange = false;

      instance.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
        if (typeof Format === "function") {
          const parser = language === "javascript" ? "babel" : language;
          Format(selfAdapter, parser);
        }
      });

      instance.onDidChangeModelContent(() => {
        pendingValue = instance.getValue();
        if (suppressChange) return;
        for (const cb of changeListeners) {
          cb();
        }
      });

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          instance?.layout();
        });
        resizeObserver.observe(container);
      }
    },
  };
}

const htmlEditor = createMonacoEditorAdapter("editor-html", "html");
const cssEditor = createMonacoEditorAdapter("editor-css", "css");
const jsEditor = createMonacoEditorAdapter("editor-js", "javascript");

htmlEditor.on("change", ResetTimer);
cssEditor.on("change", ResetTimer);
jsEditor.on("change", ResetTimer);

function resolveMonacoThemeId(themeName) {
  const name = String(themeName || "default-dark").toLowerCase();
  if (name === "default" || name === "frosted-flowers") {
    return "codelo-light-plus";
  }
  if (name === "dracula") {
    return "codelo-dracula";
  }
  return "codelo-dark-plus";
}

function ApplyMonacoTheme(themeName) {
  pendingMonacoTheme = themeName || "default-dark";
  if (monacoRef) {
    monacoRef.editor.setTheme(resolveMonacoThemeId(pendingMonacoTheme));
  }
}

function ApplyEditorAutocompleteSettings(cfg) {
  if (!cfg) return;
  htmlEditor.setAutocompleteEnabled(
    Boolean(cfg.autocompleteHtml || cfg.autocompleteCss || cfg.autocompleteJs),
  );
  cssEditor.setAutocompleteEnabled(Boolean(cfg.autocompleteCss));
  jsEditor.setAutocompleteEnabled(Boolean(cfg.autocompleteJs));
}

function registerHexColorCompletion(monaco) {
  const provider = {
    triggerCharacters: ["#"],
    provideCompletionItems(model, position) {
      const lang = model.getLanguageId();
      if (lang === "html") {
        const htmlText = model.getValue();
        const offset = model.getOffsetAt(position);
        const { ranges: jsRanges } = extractEmbeddedJsMask(htmlText);
        if (isOffsetInsideRanges(offset, jsRanges)) {
          return { suggestions: [] };
        }
        const { ranges: cssRanges } = extractEmbeddedCssMask(htmlText);
        const inCss = isOffsetInsideRanges(offset, cssRanges);
        if (typeof settings !== "undefined" && settings) {
          if (inCss && !settings.autocompleteCss) return { suggestions: [] };
          if (!inCss && !settings.autocompleteHtml) return { suggestions: [] };
        }
      } else if (typeof settings !== "undefined" && settings) {
        if (lang === "css" && !settings.autocompleteCss) return { suggestions: [] };
      }

      const linePrefix = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      });
      const match = linePrefix.match(/#[0-9a-fA-F]*$/);
      if (!match) return { suggestions: [] };

      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: position.column - match[0].length,
        endColumn: position.column,
      };

      const suggestions = POPULAR_HEX_COLORS.map((item) => ({
        label: item.hex,
        kind: monaco.languages.CompletionItemKind.Color,
        detail: item.name,
        documentation: item.hex,
        insertText: item.hex,
        filterText: `${item.hex} ${item.name}`,
        range,
      }));

      return { suggestions };
    },
  };

  monaco.languages.registerCompletionItemProvider("css", provider);
  monaco.languages.registerCompletionItemProvider("html", provider);
}

const JS_SEMANTIC_LEGEND = {
  tokenTypes: [
    "keyword",
    "variable",
    "property",
    "function",
    "method",
    "class",
    "parameter",
  ],
  tokenModifiers: ["readonly", "control"],
};

const JS_CONTROL_KEYWORDS = new Set([
  "if",
  "else",
  "return",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "try",
  "catch",
  "finally",
  "throw",
  "await",
  "yield",
  "import",
  "export",
  "from",
  "as",
  "default",
  "with",
  "debugger",
]);

const JS_RESERVED_KEYWORDS = new Set([
  "let",
  "const",
  "var",
  "function",
  "class",
  "new",
  "async",
  "typeof",
  "instanceof",
  "in",
  "of",
  "void",
  "delete",
  "this",
  "super",
  "extends",
  "static",
  "get",
  "set",
  "true",
  "false",
  "null",
  "undefined",
  "NaN",
  "Infinity",
]);

const JS_BUILTIN_CLASSES = new Set([
  "Array",
  "Object",
  "String",
  "Number",
  "Boolean",
  "Date",
  "Math",
  "JSON",
  "Promise",
  "Map",
  "Set",
  "RegExp",
  "Error",
  "URL",
  "FormData",
  "Event",
  "CustomEvent",
  "Image",
  "Audio",
  "Worker",
  "WebSocket",
  "HTMLElement",
]);

const JS_REGEX_PREFIX_KEYWORDS = new Set([
  "return",
  "typeof",
  "void",
  "delete",
  "throw",
  "await",
  "yield",
  "case",
  "in",
  "of",
  "else",
  "new",
]);

function scanJsCodeTokens(source) {
  const src = String(source || "");
  const tokens = [];
  const len = src.length;
  let i = 0;
  let line = 0;
  let col = 0;
  let templateBraceStack = [];
  let inTemplateText = false;

  function canStartRegex() {
    if (tokens.length === 0) return true;
    const prev = tokens[tokens.length - 1];
    if (prev.type === "ident") {
      return JS_REGEX_PREFIX_KEYWORDS.has(prev.value);
    }
    return prev.type === "punct" && !["]", ")", "++", "--"].includes(prev.value);
  }

  function advanceChar(ch) {
    if (ch === "\n") {
      line++;
      col = 0;
    } else if (ch !== "\r") {
      col++;
    }
  }

  function skipLineComment() {
    i += 2;
    col += 2;
    while (i < len && src[i] !== "\n") {
      advanceChar(src[i]);
      i++;
    }
  }

  function skipBlockComment() {
    i += 2;
    col += 2;
    while (i < len) {
      if (src[i] === "*" && src[i + 1] === "/") {
        i += 2;
        col += 2;
        break;
      }
      advanceChar(src[i]);
      i++;
    }
  }

  function skipQuotedString(quote) {
    advanceChar(src[i]);
    i++;
    while (i < len) {
      const ch = src[i];
      if (ch === "\\") {
        advanceChar(ch);
        i++;
        if (i < len) {
          advanceChar(src[i]);
          i++;
        }
        continue;
      }
      if (ch === quote || ch === "\n") {
        advanceChar(ch);
        i++;
        break;
      }
      advanceChar(ch);
      i++;
    }
  }

  function skipRegexLiteral() {
    advanceChar(src[i]);
    i++;
    let inClass = false;
    while (i < len) {
      const ch = src[i];
      if (ch === "\\") {
        advanceChar(ch);
        i++;
        if (i < len && src[i] !== "\n") {
          advanceChar(src[i]);
          i++;
        }
        continue;
      }
      if (ch === "\n") break;
      if (ch === "[") inClass = true;
      else if (ch === "]") inClass = false;
      else if (ch === "/" && !inClass) {
        advanceChar(ch);
        i++;
        while (i < len && /[a-zA-Z]/.test(src[i])) {
          advanceChar(src[i]);
          i++;
        }
        break;
      }
      advanceChar(ch);
      i++;
    }
  }

  function scanTemplateText() {
    while (i < len) {
      const ch = src[i];
      if (ch === "\\") {
        advanceChar(ch);
        i++;
        if (i < len) {
          advanceChar(src[i]);
          i++;
        }
        continue;
      }
      if (ch === "`") {
        advanceChar(ch);
        i++;
        inTemplateText = false;
        return;
      }
      if (ch === "$" && src[i + 1] === "{") {
        tokens.push({ type: "punct", value: "${", line, col, length: 2 });
        i += 2;
        col += 2;
        inTemplateText = false;
        templateBraceStack.push(0);
        return;
      }
      advanceChar(ch);
      i++;
    }
  }

  while (i < len) {
    if (inTemplateText) {
      scanTemplateText();
      continue;
    }

    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advanceChar(ch);
      i++;
      continue;
    }

    if (ch === "/" && src[i + 1] === "/") {
      skipLineComment();
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      skipBlockComment();
      continue;
    }
    if (ch === "'" || ch === '"') {
      skipQuotedString(ch);
      tokens.push({ type: "literal", value: ch, line, col, length: 0 });
      continue;
    }
    if (ch === "`") {
      advanceChar(ch);
      i++;
      inTemplateText = true;
      tokens.push({ type: "literal", value: "`", line, col, length: 0 });
      continue;
    }
    if (ch === "/" && canStartRegex()) {
      skipRegexLiteral();
      tokens.push({ type: "literal", value: "/", line, col, length: 0 });
      continue;
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      const startIdx = i;
      while (i < len && /[a-zA-Z0-9_$]/.test(src[i])) {
        advanceChar(src[i]);
        i++;
      }
      tokens.push({
        type: "ident",
        value: src.slice(startIdx, i),
        line: startLine,
        col: startCol,
        length: i - startIdx,
      });
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const startIdx = i;
      while (i < len && /[0-9a-fA-FxXoObBn._]/.test(src[i])) {
        advanceChar(src[i]);
        i++;
      }
      tokens.push({
        type: "literal",
        value: src.slice(startIdx, i),
        line,
        col,
        length: 0,
      });
      continue;
    }

    if (ch === "?" && src[i + 1] === ".") {
      tokens.push({ type: "punct", value: "?.", line, col, length: 2 });
      i += 2;
      col += 2;
      continue;
    }
    if (ch === "=" && src[i + 1] === ">") {
      tokens.push({ type: "punct", value: "=>", line, col, length: 2 });
      i += 2;
      col += 2;
      continue;
    }
    if (
      (ch === "+" && src[i + 1] === "+") ||
      (ch === "-" && src[i + 1] === "-")
    ) {
      tokens.push({ type: "punct", value: src.slice(i, i + 2), line, col, length: 2 });
      i += 2;
      col += 2;
      continue;
    }

    if (templateBraceStack.length > 0) {
      if (ch === "{") {
        templateBraceStack[templateBraceStack.length - 1]++;
      } else if (ch === "}") {
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          tokens.push({ type: "punct", value: "}", line, col, length: 1 });
          advanceChar(ch);
          i++;
          inTemplateText = true;
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1]--;
      }
    }

    tokens.push({ type: "punct", value: ch, line, col, length: 1 });
    advanceChar(ch);
    i++;
  }

  return tokens;
}

function tokenizeJsSemantic(source) {
  const tokens = scanJsCodeTokens(source);
  const constNames = new Set();
  const funcNames = new Set();
  const classNames = new Set(JS_BUILTIN_CLASSES);

  function isFunctionInitializerAt(idx) {
    let cur = idx;
    if (tokens[cur]?.type === "ident" && tokens[cur].value === "async") {
      cur++;
    }
    if (tokens[cur]?.type === "ident" && tokens[cur].value === "function") {
      return true;
    }
    if (tokens[cur]?.type === "ident" && tokens[cur + 1]?.value === "=>") {
      return true;
    }
    if (tokens[cur]?.value === "(") {
      let depth = 0;
      for (let k = cur; k < tokens.length; k++) {
        if (tokens[k].value === "(") depth++;
        else if (tokens[k].value === ")") {
          depth--;
          if (depth === 0) {
            return tokens[k + 1]?.value === "=>";
          }
        }
      }
    }
    return false;
  }

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.type !== "ident") continue;

    if (tok.value === "class" && tokens[idx + 1]?.type === "ident") {
      classNames.add(tokens[idx + 1].value);
    } else if (tok.value === "function" && tokens[idx + 1]?.type === "ident") {
      funcNames.add(tokens[idx + 1].value);
    } else if (
      (tok.value === "const" || tok.value === "let" || tok.value === "var") &&
      tokens[idx + 1]?.type === "ident"
    ) {
      const declName = tokens[idx + 1].value;
      const isFnAssign =
        tokens[idx + 2]?.value === "=" && isFunctionInitializerAt(idx + 3);
      if (isFnAssign) {
        funcNames.add(declName);
      } else if (tok.value === "const") {
        constNames.add(declName);
      }
    }
  }

  const rawData = [];
  let prevLine = 0;
  let prevCol = 0;

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.type !== "ident") continue;

    let typeIdx = -1;
    let modMask = 0;

    if (JS_CONTROL_KEYWORDS.has(tok.value)) {
      typeIdx = 0;
      modMask = 2; // control
    } else if (JS_RESERVED_KEYWORDS.has(tok.value)) {
      typeIdx = 0;
      modMask = 0;
    } else {
      const prev = tokens[idx - 1];
      const next = tokens[idx + 1];
      const afterDot = prev && (prev.value === "." || prev.value === "?.");
      const beforeCall = next && next.value === "(";
      const prevKeyword = prev?.type === "ident" ? prev.value : "";
      const isPascalCase =
        /^[A-Z][a-zA-Z0-9_$]*$/.test(tok.value) &&
        !/^[A-Z0-9_$]+$/.test(tok.value);

      if (afterDot) {
        typeIdx = beforeCall ? 4 : 2; // method : property
      } else if (beforeCall) {
        if (prevKeyword === "new" || classNames.has(tok.value) || isPascalCase) {
          typeIdx = 5; // class
        } else {
          typeIdx = 3; // function
        }
      } else if (
        prevKeyword === "class" ||
        prevKeyword === "extends" ||
        prevKeyword === "new" ||
        classNames.has(tok.value)
      ) {
        typeIdx = 5; // class
      } else if (funcNames.has(tok.value)) {
        typeIdx = 3; // function
      } else if (constNames.has(tok.value)) {
        typeIdx = 1; // variable
        modMask = 1; // readonly
      } else {
        typeIdx = 1; // variable
      }
    }

    if (typeIdx < 0) continue;
    const deltaLine = tok.line - prevLine;
    const deltaStartChar = deltaLine === 0 ? tok.col - prevCol : tok.col;
    rawData.push(deltaLine, deltaStartChar, tok.length, typeIdx, modMask);
    prevLine = tok.line;
    prevCol = tok.col;
  }

  return new Uint32Array(rawData);
}

function extractEmbeddedJsMask(htmlText) {
  const html = String(htmlText || "");
  const chars = Array.from(html, (ch) =>
    ch === "\n" || ch === "\r" ? ch : " ",
  );
  const ranges = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)(?:<\/script>|$)/gi;
  let match;

  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1] || "";
    const body = match[2] || "";
    if (/\bsrc\s*=/i.test(attrs)) continue;

    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    if (typeMatch) {
      const mime = typeMatch[1].trim().toLowerCase();
      if (
        mime &&
        mime !== "text/javascript" &&
        mime !== "application/javascript" &&
        mime !== "module"
      ) {
        continue;
      }
    }

    const gtOffset = match[0].indexOf(">");
    if (gtOffset === -1) continue;
    const start = match.index + gtOffset + 1;
    const end = start + body.length;
    ranges.push({ start, end });
    for (let i = start; i < end; i++) {
      chars[i] = html[i];
    }
  }

  return { maskedJs: chars.join(""), ranges };
}

function extractEmbeddedCssMask(htmlText) {
  const html = String(htmlText || "");
  const chars = Array.from(html, (ch) =>
    ch === "\n" || ch === "\r" ? ch : " ",
  );
  const ranges = [];
  const blockTagRanges = [];

  const scriptSpanRe = /<script\b[^>]*>[\s\S]*?(?:<\/script>|$)/gi;
  let sm;
  while ((sm = scriptSpanRe.exec(html)) !== null) {
    blockTagRanges.push({ start: sm.index, end: sm.index + sm[0].length });
  }

  const styleBlockRe = /<style\b([^>]*)>([\s\S]*?)(?:<\/style>|$)/gi;
  let match;
  while ((match = styleBlockRe.exec(html)) !== null) {
    blockTagRanges.push({
      start: match.index,
      end: match.index + match[0].length,
    });
    const attrs = match[1] || "";
    const body = match[2] || "";
    const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    if (typeMatch) {
      const mime = typeMatch[1].trim().toLowerCase();
      if (mime && mime !== "text/css") {
        continue;
      }
    }

    const gtOffset = match[0].indexOf(">");
    if (gtOffset === -1) continue;
    const start = match.index + gtOffset + 1;
    const end = start + body.length;
    ranges.push({ start, end, kind: "block" });
    for (let i = start; i < end; i++) {
      chars[i] = html[i];
    }
  }

  const inlineStyleRe = /\bstyle\s*=\s*(["'])([\s\S]*?)(?:\1|$)/gi;
  let appendCloseBrace = false;
  while ((match = inlineStyleRe.exec(html)) !== null) {
    if (isOffsetInsideRanges(match.index, blockTagRanges)) continue;
    const quote = match[1];
    const body = match[2] || "";
    const quoteIdx = html.indexOf(quote, match.index);
    if (quoteIdx === -1) continue;
    const valStart = quoteIdx + 1;
    const valEnd = valStart + body.length;
    if (valStart >= 2) {
      chars[valStart - 2] = "*";
      chars[valStart - 1] = "{";
      for (let i = valStart; i < valEnd; i++) {
        chars[i] = html[i];
      }
      if (valEnd < chars.length) {
        if (chars[valEnd] !== "\n" && chars[valEnd] !== "\r") {
          chars[valEnd] = "}";
        }
      } else {
        appendCloseBrace = true;
      }
      ranges.push({ start: valStart, end: valEnd, kind: "inline" });
    }
  }

  let maskedCss = chars.join("");
  if (appendCloseBrace) {
    maskedCss += "}";
  }

  return { maskedCss, ranges };
}

function isOffsetInsideRanges(offset, ranges) {
  if (!Array.isArray(ranges) || ranges.length === 0) return false;
  for (const r of ranges) {
    if (offset >= r.start && offset <= r.end) return true;
  }
  return false;
}

function mapTsCompletionKind(monaco, tsKind) {
  const K = monaco.languages.CompletionItemKind;
  switch (tsKind) {
    case "primitive type":
    case "keyword":
      return K.Keyword;
    case "var":
    case "local var":
    case "let":
    case "const":
      return K.Variable;
    case "parameter":
      return K.Variable;
    case "property":
    case "getter":
    case "setter":
    case "JSX attribute":
      return K.Property;
    case "function":
    case "local function":
      return K.Function;
    case "method":
      return K.Method;
    case "class":
    case "local class":
    case "type":
      return K.Class;
    case "constructor":
      return K.Constructor;
    case "interface":
      return K.Interface;
    case "module":
    case "external module name":
      return K.Module;
    case "enum":
      return K.Enum;
    default:
      return K.Text;
  }
}

function registerJsSemanticHighlighting(monaco) {
  monaco.languages.registerDocumentSemanticTokensProvider("javascript", {
    getLegend() {
      return JS_SEMANTIC_LEGEND;
    },
    provideDocumentSemanticTokens(model) {
      return {
        data: tokenizeJsSemantic(model.getValue()),
        resultId: null,
      };
    },
    releaseDocumentSemanticTokens() {},
  });
}

function registerEmbeddedHtmlJsSupport(monaco) {
  const embeddedJsModel = monaco.editor.createModel(
    "",
    "javascript",
    monaco.Uri.parse("inmemory://codelo-embedded-script.js"),
  );

  async function getJsWorkerClient(uri) {
    if (!monaco.languages.typescript?.getJavaScriptWorker) {
      return null;
    }
    try {
      const factory = await monaco.languages.typescript.getJavaScriptWorker();
      return await factory(uri);
    } catch {
      await new Promise((r) => setTimeout(r, 120));
      try {
        const factory = await monaco.languages.typescript.getJavaScriptWorker();
        return await factory(uri);
      } catch {
        return null;
      }
    }
  }

  const jsProvider = {
    triggerCharacters: ["."],
    async provideCompletionItems(model, position) {
      if (model.isDisposed() || model.getLanguageId() !== "html") {
        return { suggestions: [] };
      }
      if (typeof settings !== "undefined" && settings && !settings.autocompleteJs) {
        return { suggestions: [] };
      }

      const htmlText = model.getValue();
      const offset = model.getOffsetAt(position);
      const { maskedJs, ranges } = extractEmbeddedJsMask(htmlText);
      if (!isOffsetInsideRanges(offset, ranges)) {
        return { suggestions: [] };
      }

      if (embeddedJsModel.getValue() !== maskedJs) {
        embeddedJsModel.setValue(maskedJs);
      }

      const client = await getJsWorkerClient(embeddedJsModel.uri);
      if (!client || model.isDisposed()) {
        return { suggestions: [] };
      }
      const info = await client.getCompletionsAtPosition(
        embeddedJsModel.uri.toString(),
        offset,
      );
      if (!info || !Array.isArray(info.entries) || model.isDisposed()) {
        return { suggestions: [] };
      }

      const word = model.getWordUntilPosition(position);
      const defaultRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const suggestions = info.entries.map((entry) => {
        let range = defaultRange;
        if (entry.replacementSpan) {
          const startPos = embeddedJsModel.getPositionAt(entry.replacementSpan.start);
          const endPos = embeddedJsModel.getPositionAt(
            entry.replacementSpan.start + entry.replacementSpan.length,
          );
          range = new monaco.Range(
            startPos.lineNumber,
            startPos.column,
            endPos.lineNumber,
            endPos.column,
          );
        }
        const tags = [];
        if (
          entry.kindModifiers !== undefined &&
          String(entry.kindModifiers).includes("deprecated")
        ) {
          tags.push(monaco.languages.CompletionItemTag.Deprecated);
        }
        return {
          label: entry.name,
          insertText: entry.name,
          sortText: entry.sortText,
          kind: mapTsCompletionKind(monaco, entry.kind),
          tags,
          range,
          _embeddedOffset: offset,
        };
      });

      return { suggestions };
    },
    async resolveCompletionItem(item) {
      if (typeof item?._embeddedOffset !== "number") {
        return item;
      }
      const client = await getJsWorkerClient(embeddedJsModel.uri);
      if (!client) return item;
      const details = await client.getCompletionEntryDetails(
        embeddedJsModel.uri.toString(),
        item._embeddedOffset,
        typeof item.label === "string" ? item.label : item.label?.label,
      );
      if (!details) return item;
      const detailText = Array.isArray(details.displayParts)
        ? details.displayParts.map((p) => p.text).join("")
        : "";
      const docText = Array.isArray(details.documentation)
        ? details.documentation.map((p) => p.text).join("")
        : "";
      return {
        ...item,
        detail: detailText || item.detail,
        documentation: docText ? { value: docText } : item.documentation,
      };
    },
  };

  monaco.languages.registerCompletionItemProvider("html", jsProvider);
  monaco.languages.registerCompletionItemProvider("javascript", jsProvider);

  setTimeout(() => {
    getJsWorkerClient(embeddedJsModel.uri).catch(() => {});
  }, 300);

  monaco.languages.registerDocumentSemanticTokensProvider("html", {
    getLegend() {
      return JS_SEMANTIC_LEGEND;
    },
    provideDocumentSemanticTokens(model) {
      const { maskedJs, ranges } = extractEmbeddedJsMask(model.getValue());
      if (ranges.length === 0) {
        return { data: new Uint32Array(0), resultId: null };
      }
      return {
        data: tokenizeJsSemantic(maskedJs),
        resultId: null,
      };
    },
    releaseDocumentSemanticTokens() {},
  });
}

function mapLspCompletionKind(monaco, lspKind) {
  const K = monaco.languages.CompletionItemKind;
  switch (lspKind) {
    case 1:
      return K.Text;
    case 2:
      return K.Method;
    case 3:
      return K.Function;
    case 4:
      return K.Constructor;
    case 5:
      return K.Field;
    case 6:
      return K.Variable;
    case 7:
      return K.Class;
    case 8:
      return K.Interface;
    case 9:
      return K.Module;
    case 10:
      return K.Property;
    case 11:
      return K.Unit;
    case 12:
      return K.Value;
    case 13:
      return K.Enum;
    case 14:
      return K.Keyword;
    case 15:
      return K.Snippet;
    case 16:
      return K.Color;
    case 17:
      return K.File;
    case 18:
      return K.Reference;
    default:
      return K.Property;
  }
}

function lspRangeToMonaco(monaco, r) {
  return new monaco.Range(
    r.start.line + 1,
    r.start.character + 1,
    r.end.line + 1,
    r.end.character + 1,
  );
}

function registerEmbeddedHtmlCssSupport(monaco) {
  const embeddedCssModel = monaco.editor.createModel(
    "",
    "css",
    monaco.Uri.parse("inmemory://codelo-embedded-style.css"),
  );

  let cssWorkerManagerPromise = null;

  function getCssWorkerClient(uri) {
    if (!cssWorkerManagerPromise) {
      cssWorkerManagerPromise = new Promise((resolve) => {
        if (typeof require === "function") {
          try {
            require(
              ["vs/cssMode-DpEkhVlW"],
              (cssMode) => {
                const defaults = monaco.languages.css?.cssDefaults;
                if (cssMode?.WorkerManager && defaults) {
                  resolve(new cssMode.WorkerManager(defaults));
                } else {
                  resolve(null);
                }
              },
              () => resolve(null),
            );
          } catch {
            resolve(null);
          }
        } else {
          resolve(null);
        }
      });
    }
    return cssWorkerManagerPromise.then((wm) =>
      wm ? wm.getLanguageServiceWorker(uri) : null,
    );
  }

  const cssProvider = {
    triggerCharacters: ["/", "-", ":", " "],
    async provideCompletionItems(model, position) {
      if (model.isDisposed() || model.getLanguageId() !== "html") {
        return { suggestions: [] };
      }
      if (typeof settings !== "undefined" && settings && !settings.autocompleteCss) {
        return { suggestions: [] };
      }

      const htmlText = model.getValue();
      const offset = model.getOffsetAt(position);
      const { maskedCss, ranges } = extractEmbeddedCssMask(htmlText);
      if (!isOffsetInsideRanges(offset, ranges)) {
        return { suggestions: [] };
      }

      if (embeddedCssModel.getValue() !== maskedCss) {
        embeddedCssModel.setValue(maskedCss);
      }

      const client = await getCssWorkerClient(embeddedCssModel.uri);
      if (!client || model.isDisposed()) {
        return { suggestions: [] };
      }

      const list = await client.doComplete(embeddedCssModel.uri.toString(), {
        line: position.lineNumber - 1,
        character: position.column - 1,
      });
      if (!list || !Array.isArray(list.items) || model.isDisposed()) {
        return { suggestions: [] };
      }

      const word = model.getWordUntilPosition(position);
      const defaultRange = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      );

      const suggestions = list.items.map((d) => {
        const item = {
          label: d.label,
          insertText: d.insertText || d.label,
          sortText: d.sortText,
          filterText: d.filterText,
          documentation: d.documentation,
          detail: d.detail,
          range: defaultRange,
          kind: mapLspCompletionKind(monaco, d.kind),
        };
        if (d.textEdit) {
          if (d.textEdit.insert && d.textEdit.replace) {
            item.range = {
              insert: lspRangeToMonaco(monaco, d.textEdit.insert),
              replace: lspRangeToMonaco(monaco, d.textEdit.replace),
            };
          } else if (d.textEdit.range) {
            item.range = lspRangeToMonaco(monaco, d.textEdit.range);
          }
          item.insertText = d.textEdit.newText;
        }
        if (d.insertTextFormat === 2) {
          item.insertTextRules =
            monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
        }
        if (Array.isArray(d.additionalTextEdits)) {
          item.additionalTextEdits = d.additionalTextEdits.map((ed) => ({
            range: lspRangeToMonaco(monaco, ed.range),
            text: ed.newText,
          }));
        }
        if (d.command && d.command.command === "editor.action.triggerSuggest") {
          item.command = {
            id: d.command.command,
            title: d.command.title,
            arguments: d.command.arguments,
          };
        }
        return item;
      });

      return { isIncomplete: Boolean(list.isIncomplete), suggestions };
    },
  };

  monaco.languages.registerCompletionItemProvider("html", cssProvider);
  monaco.languages.registerCompletionItemProvider("css", cssProvider);

  const colorProvider = {
    async provideDocumentColors(model) {
      if (model.isDisposed() || model.getLanguageId() !== "html") {
        return [];
      }
      const { maskedCss, ranges } = extractEmbeddedCssMask(model.getValue());
      if (ranges.length === 0) {
        return [];
      }
      if (embeddedCssModel.getValue() !== maskedCss) {
        embeddedCssModel.setValue(maskedCss);
      }
      const client = await getCssWorkerClient(embeddedCssModel.uri);
      if (!client || model.isDisposed()) return [];
      const colors = await client.findDocumentColors(
        embeddedCssModel.uri.toString(),
      );
      if (!Array.isArray(colors) || model.isDisposed()) return [];
      return colors.map((c) => ({
        color: c.color,
        range: lspRangeToMonaco(monaco, c.range),
      }));
    },
    async provideColorPresentations(model, colorInfo) {
      if (model.isDisposed() || model.getLanguageId() !== "html") {
        return [];
      }
      const { maskedCss, ranges } = extractEmbeddedCssMask(model.getValue());
      if (ranges.length === 0) return [];
      if (embeddedCssModel.getValue() !== maskedCss) {
        embeddedCssModel.setValue(maskedCss);
      }
      const client = await getCssWorkerClient(embeddedCssModel.uri);
      if (!client || model.isDisposed()) return [];
      const lspRange = {
        start: {
          line: colorInfo.range.startLineNumber - 1,
          character: colorInfo.range.startColumn - 1,
        },
        end: {
          line: colorInfo.range.endLineNumber - 1,
          character: colorInfo.range.endColumn - 1,
        },
      };
      const presentations = await client.getColorPresentations(
        embeddedCssModel.uri.toString(),
        colorInfo.color,
        lspRange,
      );
      if (!Array.isArray(presentations)) return [];
      return presentations.map((p) => {
        const res = { label: p.label };
        if (p.textEdit) {
          res.textEdit = {
            range: lspRangeToMonaco(monaco, p.textEdit.range),
            text: p.textEdit.newText,
          };
        }
        if (Array.isArray(p.additionalTextEdits)) {
          res.additionalTextEdits = p.additionalTextEdits.map((ed) => ({
            range: lspRangeToMonaco(monaco, ed.range),
            text: ed.newText,
          }));
        }
        return res;
      });
    },
  };

  monaco.languages.registerColorProvider("html", colorProvider);
  monaco.languages.registerColorProvider("css", colorProvider);

  setTimeout(() => {
    getCssWorkerClient(embeddedCssModel.uri).catch(() => {});
  }, 400);
}

GetFromLocalStorage();

if (typeof require === "function" && typeof require.config === "function") {
  require.config({ paths: { vs: "/vendor/monaco/vs" } });
  require(["vs/editor/editor.main"], function (monaco) {
    monacoRef = monaco;

    monaco.editor.defineTheme("codelo-dark-plus", {
      base: "vs-dark",
      inherit: true,
      semanticHighlighting: true,
      rules: [
        { token: "keyword", foreground: "569CD6" },
        { token: "keyword.control", foreground: "C586C0" },
        { token: "variable", foreground: "9CDCFE" },
        { token: "variable.readonly", foreground: "4FC1FF" },
        { token: "parameter", foreground: "9CDCFE" },
        { token: "property", foreground: "9CDCFE" },
        { token: "function", foreground: "DCDCAA" },
        { token: "method", foreground: "DCDCAA" },
        { token: "class", foreground: "4EC9B0" },
        { token: "type", foreground: "4EC9B0" },
        { token: "number", foreground: "B5CEA8" },
        { token: "string", foreground: "CE9178" },
        { token: "comment", foreground: "6A9955" },
      ],
      colors: {
        "editor.background": "#1E1E1E",
        "editor.foreground": "#D4D4D4",
      },
    });

    monaco.editor.defineTheme("codelo-light-plus", {
      base: "vs",
      inherit: true,
      semanticHighlighting: true,
      rules: [
        { token: "keyword", foreground: "0000FF" },
        { token: "keyword.control", foreground: "AF00DB" },
        { token: "variable", foreground: "001080" },
        { token: "variable.readonly", foreground: "0070C1" },
        { token: "parameter", foreground: "001080" },
        { token: "property", foreground: "001080" },
        { token: "function", foreground: "795E26" },
        { token: "method", foreground: "795E26" },
        { token: "class", foreground: "267F99" },
        { token: "type", foreground: "267F99" },
        { token: "number", foreground: "098658" },
        { token: "string", foreground: "A31515" },
        { token: "comment", foreground: "008000" },
      ],
      colors: {},
    });

    monaco.editor.defineTheme("codelo-dracula", {
      base: "vs-dark",
      inherit: true,
      semanticHighlighting: true,
      rules: [
        { token: "comment", foreground: "6272A4" },
        { token: "string", foreground: "F1FA8C" },
        { token: "keyword", foreground: "FF79C6" },
        { token: "keyword.control", foreground: "FF79C6" },
        { token: "number", foreground: "BD93F9" },
        { token: "variable", foreground: "F8F8F2" },
        { token: "variable.readonly", foreground: "BD93F9" },
        { token: "property", foreground: "F8F8F2" },
        { token: "parameter", foreground: "FFB86C" },
        { token: "function", foreground: "50FA7B" },
        { token: "method", foreground: "50FA7B" },
        { token: "class", foreground: "8BE9FD" },
        { token: "type", foreground: "8BE9FD" },
      ],
      colors: {
        "editor.background": "#282a36",
        "editor.foreground": "#f8f8f2",
        "editorLineNumber.foreground": "#6272a4",
        "editor.selectionBackground": "#44475a",
        "editor.lineHighlightBackground": "#44475a66",
      },
    });

    if (monaco.languages.typescript?.javascriptDefaults) {
      monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
        target: monaco.languages.typescript.ScriptTarget.ES2020,
        allowNonTsExtensions: true,
        allowJs: true,
        checkJs: false,
      });
      monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
        noSemanticValidation: false,
        noSyntaxValidation: false,
      });
      monaco.languages.typescript.javascriptDefaults.setEagerModelSync(true);
    }

    try {
      if (window.emmetMonaco) {
        if (typeof window.emmetMonaco.emmetHTML === "function") {
          window.emmetMonaco.emmetHTML(monaco);
        }
        if (typeof window.emmetMonaco.emmetCSS === "function") {
          window.emmetMonaco.emmetCSS(monaco);
        }
      }
    } catch (err) {
      console.warn("Emmet registration warning:", err);
    }

    registerHexColorCompletion(monaco);
    registerJsSemanticHighlighting(monaco);
    registerEmbeddedHtmlJsSupport(monaco);
    registerEmbeddedHtmlCssSupport(monaco);

    htmlEditor._mount(monaco);
    cssEditor._mount(monaco);
    jsEditor._mount(monaco);

    ApplyMonacoTheme(pendingMonacoTheme);
    if (typeof settings !== "undefined" && settings) {
      ApplyEditorAutocompleteSettings(settings);
    }

    if (typeof run === "function") {
      run();
    }
  });
}

function RefreshEditors() {
  htmlEditor.refresh();
  cssEditor.refresh();
  jsEditor.refresh();
}

function buildCleanMixedHtml(rawHtml) {
  const trimmed = String(rawHtml || "").trim();
  if (/<!doctype|<html\b/i.test(trimmed)) {
    return rawHtml;
  }
  if (/<head\b|<body\b/i.test(trimmed)) {
    return `<!DOCTYPE html>\n<html lang="en">\n${rawHtml}\n</html>`;
  }
  return `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Document</title>\n</head>\n<body>\n${rawHtml}\n</body>\n</html>`;
}

function GetFullHtml(noHtmlTag = false) {
  const html = htmlEditor.getValue();
  const css = cssEditor.getValue();
  const js = jsEditor.getValue();

  const hasDocStructure = /<!doctype|<html\b|<body\b/i.test(html);
  if (hasDocStructure && !css.trim() && !js.trim()) {
    if (noHtmlTag) {
      return html
        .replace(/<!doctype[^>]*>/i, "")
        .replace(/<\/?html[^>]*>/gi, "")
        .trim();
    }
    return buildCleanMixedHtml(html);
  }

  const inner = `<head>
<style>
${css}
</style>
</head>
<body>
${html}
<script>
${js.replace(/<\/script>/gi, "<\\/script>")}
</script>
</body>`;

  if (noHtmlTag) {
    return inner;
  }

  return `<!DOCTYPE html>
<html>
${inner}
</html>`;
}

function GetSubmissionPayload() {
  const isMixed =
    typeof modeDropdown !== "undefined" &&
    modeDropdown &&
    modeDropdown.value.toLowerCase() === "html mixed";

  if (isMixed) {
    return {
      mode: "mixed",
      html: buildCleanMixedHtml(htmlEditor.getValue()),
      css: "",
      js: "",
    };
  }

  return {
    mode: "separate",
    html: htmlEditor.getValue(),
    css: cssEditor.getValue(),
    js: jsEditor.getValue(),
  };
}

function GetFromLocalStorage() {
  const isMixed =
    typeof modeDropdown !== "undefined" &&
    modeDropdown &&
    modeDropdown.value.toLowerCase() === "html mixed";

  const savedHtml = localStorage.getItem("htmlCode");
  const savedCss = localStorage.getItem("cssCode");
  const savedJs = localStorage.getItem("jsCode");
  const allEmpty =
    !(savedHtml || "").trim() &&
    !(savedCss || "").trim() &&
    !(savedJs || "").trim();

  if (savedHtml === null || allEmpty) {
    htmlEditor.setValue(
      isMixed ? VSCODE_MIXED_BOILERPLATE : VSCODE_HTML_BOILERPLATE,
    );
  } else {
    htmlEditor.setValue(savedHtml);
  }

  if (savedCss === null || allEmpty) {
    cssEditor.setValue(isMixed ? "" : DEFAULT_CSS_BOILERPLATE);
  } else {
    cssEditor.setValue(savedCss);
  }

  if (savedJs === null || allEmpty) {
    jsEditor.setValue(isMixed ? "" : DEFAULT_JS_BOILERPLATE);
  } else {
    jsEditor.setValue(savedJs);
  }
}

function SaveToLocalStorage() {
  localStorage.setItem("htmlCode", htmlEditor.getValue());
  localStorage.setItem("cssCode", cssEditor.getValue());
  localStorage.setItem("jsCode", jsEditor.getValue());
}

function WipeProject() {
  const htmlCode = typeof assets !== "undefined" && assets?.code ? assets.code : "";
  const isMixed =
    typeof modeDropdown !== "undefined" &&
    modeDropdown &&
    modeDropdown.value.toLowerCase() === "html mixed";

  if (htmlCode.trim()) {
    if (isMixed) {
      htmlEditor.setValue(htmlCode);
      cssEditor.setValue("");
      jsEditor.setValue("");
      if (
        !/<head\b|<body\b|<html\b/i.test(htmlCode) ||
        /<link\b[^>]*\bhref\s*=\s*["'](?:\.\/|\/)?style\.css(?:\?[^"']*)?["']|<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/|\/)?script\.js(?:\?[^"']*)?["']/i.test(
          htmlCode,
        )
      ) {
        SetFullPage();
      }
    } else {
      htmlEditor.setValue(htmlCode);
      SeperateCode();
    }
  } else if (isMixed) {
    htmlEditor.setValue(VSCODE_MIXED_BOILERPLATE);
    cssEditor.setValue("");
    jsEditor.setValue("");
  } else {
    htmlEditor.setValue(VSCODE_HTML_BOILERPLATE);
    cssEditor.setValue(DEFAULT_CSS_BOILERPLATE);
    jsEditor.setValue(DEFAULT_JS_BOILERPLATE);
  }

  SaveToLocalStorage();
}

function DisableEditor(htmlEnable, cssEnable, jsEnable) {
  document.getElementById("html-panel").style.display = htmlEnable
    ? "flex"
    : "none";
  document.getElementById("css-panel").style.display = cssEnable
    ? "flex"
    : "none";
  document.getElementById("js-panel").style.display = jsEnable
    ? "flex"
    : "none";
}

function SetFullPage() {
  let html = htmlEditor.getValue();
  const css = cssEditor.getValue();
  const js = jsEditor.getValue();

  const styleLinkRe =
    /<link\b[^>]*\bhref\s*=\s*["'](?:\.\/|\/)?style\.css(?:\?[^"']*)?["'][^>]*\/?>/gi;
  const scriptSrcRe =
    /<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/|\/)?script\.js(?:\?[^"']*)?["'][^>]*>[\s\S]*?<\/script>/gi;

  if (/<head\b/i.test(html) && /<body\b/i.test(html)) {
    if (html.search(styleLinkRe) !== -1) {
      let replacedFirstStyle = false;
      html = html.replace(styleLinkRe, () => {
        if (!replacedFirstStyle && css.trim()) {
          replacedFirstStyle = true;
          return `<style>\n${css}\n</style>`;
        }
        return "";
      });
    } else if (css.trim()) {
      if (/<style\b[^>]*>[\s\S]*?<\/style>/i.test(html)) {
        html = html.replace(
          /<style\b[^>]*>[\s\S]*?<\/style>/i,
          () => `<style>\n${css}\n</style>`,
        );
      } else {
        html = html.replace(
          /<\/head>/i,
          () => `  <style>\n${css}\n  </style>\n</head>`,
        );
      }
    }

    const safeJs = js.replace(/<\/script>/gi, "<\\/script>");
    if (html.search(scriptSrcRe) !== -1) {
      let replacedFirstScript = false;
      html = html.replace(scriptSrcRe, () => {
        if (!replacedFirstScript && js.trim()) {
          replacedFirstScript = true;
          return `<script>\n${safeJs}\n</script>`;
        }
        return "";
      });
    } else if (js.trim()) {
      if (/<script\b[^>]*>[\s\S]*?<\/script>/i.test(html)) {
        html = html.replace(
          /<script\b[^>]*>[\s\S]*?<\/script>/i,
          () => `<script>\n${safeJs}\n</script>`,
        );
      } else {
        html = html.replace(
          /<\/body>/i,
          () => `  <script>\n${safeJs}\n  </script>\n</body>`,
        );
      }
    }
    htmlEditor.setValue(buildCleanMixedHtml(html));
  } else {
    htmlEditor.setValue(GetFullHtml(false));
  }

  cssEditor.setValue("");
  jsEditor.setValue("");
  Format(htmlEditor, "html");
}

function SeperateCode() {
  const fullPage = htmlEditor.getValue();

  const styleMatch = fullPage.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i);
  const scriptMatch = fullPage.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i);

  const css = styleMatch ? styleMatch[1].trim() : "";
  const js = scriptMatch
    ? scriptMatch[1].replace(/<\\\/script>/gi, "</script>").trim()
    : "";

  let insertedStyleLink = /href\s*=\s*["'](?:\.\/)?style\.css["']/i.test(fullPage);
  let insertedScriptSrc = /src\s*=\s*["'](?:\.\/)?script\.js["']/i.test(fullPage);

  let html = fullPage
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>\s*/gi, () => {
      if (insertedStyleLink) return "";
      insertedStyleLink = true;
      return '<link rel="stylesheet" href="style.css" />\n';
    })
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>\s*/gi, () => {
      if (insertedScriptSrc) return "";
      insertedScriptSrc = true;
      return '<script src="script.js"></script>\n';
    })
    .trim();

  if (!html) {
    html = VSCODE_HTML_BOILERPLATE;
  }

  htmlEditor.setValue(html);
  cssEditor.setValue(css);
  jsEditor.setValue(js);
}

async function Format(editor, parser) {
  if (typeof prettier === "undefined" || typeof prettierPlugins === "undefined") {
    return;
  }
  const pluginsList = Array.isArray(prettierPlugins)
    ? prettierPlugins
    : Object.values(prettierPlugins);
  let formatted;
  try {
    formatted = await prettier.format(editor.getValue(), {
      parser: parser,
      plugins: pluginsList,
    });
  } catch (err) {
    console.warn("Format skipped:", err?.message || err);
    return;
  }
  const cursor = editor.getCursor();
  if (typeof editor.applyFormattedValue === "function") {
    editor.applyFormattedValue(formatted);
  } else {
    editor.setValue(formatted);
  }
  editor.setCursor(cursor);
  if (typeof SaveToLocalStorage === "function") {
    SaveToLocalStorage();
  }
}

function getFocusedEditorEntry(fallbackToActiveTab = false) {
  const entries = [
    { key: "html", id: "editor-html", editor: htmlEditor, parser: "html" },
    { key: "css", id: "editor-css", editor: cssEditor, parser: "css" },
    { key: "js", id: "editor-js", editor: jsEditor, parser: "babel" },
  ];
  const activeEl = document.activeElement;
  if (activeEl) {
    for (const entry of entries) {
      const container = document.getElementById(entry.id);
      if (container && container.contains(activeEl)) {
        return entry;
      }
    }
  }
  if (fallbackToActiveTab) {
    const activeTab =
      typeof GetActiveEditorTab === "function" ? GetActiveEditorTab() : "html";
    return entries.find((e) => e.key === activeTab) || entries[0];
  }
  return null;
}

async function FormatActiveEditor() {
  const active = getFocusedEditorEntry(true);
  if (active) {
    await Format(active.editor, active.parser);
  }
}

(function installSebIsolatedClipboardBridge() {
  function isSebClipboardPresent() {
    return Boolean(
      typeof window !== "undefined" &&
        window.SafeExamBrowser &&
        window.SafeExamBrowser.clipboard,
    );
  }

  function findMonacoEntryForTarget(target) {
    const entries = [
      { id: "editor-html", editor: htmlEditor },
      { id: "editor-css", editor: cssEditor },
      { id: "editor-js", editor: jsEditor },
    ];
    const nodes = [target, document.activeElement].filter(Boolean);
    for (const node of nodes) {
      if (!(node instanceof Node)) continue;
      for (const entry of entries) {
        const container = document.getElementById(entry.id);
        if (container && container.contains(node)) {
          return entry.editor.getInstance();
        }
      }
    }
    return null;
  }

  function writeSebClipboard(text) {
    const clip = window.SafeExamBrowser?.clipboard;
    if (!clip) return;
    if (typeof clip.clear === "function") clip.clear();
    clip.ranges = [];
    clip.text = String(text ?? "");
    if (
      typeof window.CefSharp?.PostMessage === "function" &&
      typeof clip.getContentEncoded === "function"
    ) {
      try {
        window.CefSharp.PostMessage({
          Type: "Clipboard",
          Id: clip.id,
          Content: clip.getContentEncoded(),
        });
      } catch {}
    }
  }

  function readSebClipboard() {
    return String(window.SafeExamBrowser?.clipboard?.text ?? "");
  }

  function sebMonacoCopy(instance) {
    const model = instance?.getModel();
    const selections = instance?.getSelections();
    if (!model || !selections || selections.length === 0) return false;
    const eol = model.getEOL();
    const parts = selections.map((sel) => {
      if (sel.isEmpty()) {
        return model.getLineContent(sel.positionLineNumber) + eol;
      }
      return model.getValueInRange(sel);
    });
    const text = parts.join(eol);
    writeSebClipboard(text);
    return true;
  }

  function sebMonacoCut(instance) {
    const model = instance?.getModel();
    const selections = instance?.getSelections();
    if (!model || !selections || selections.length === 0) return false;
    if (!sebMonacoCopy(instance)) return false;

    const edits = selections.map((sel) => {
      if (!sel.isEmpty()) {
        return { range: sel, text: "", forceMoveMarkers: true };
      }
      const lineNum = sel.positionLineNumber;
      const maxCol = model.getLineMaxColumn(lineNum);
      const nextLine = lineNum + 1 <= model.getLineCount() ? lineNum + 1 : lineNum;
      const endCol = nextLine > lineNum ? 1 : maxCol;
      return {
        range: {
          startLineNumber: lineNum,
          startColumn: 1,
          endLineNumber: nextLine,
          endColumn: endCol,
        },
        text: "",
        forceMoveMarkers: true,
      };
    });

    instance.pushUndoStop();
    instance.executeEdits("seb-cut", edits);
    instance.pushUndoStop();
    return true;
  }

  function sebMonacoPaste(instance) {
    const model = instance?.getModel();
    const selections = instance?.getSelections();
    if (!model || !selections || selections.length === 0) return false;
    const text = readSebClipboard();
    if (text === "") return true;

    const edits = selections.map((sel) => ({
      range: sel,
      text,
      forceMoveMarkers: true,
    }));

    instance.pushUndoStop();
    instance.executeEdits("seb-paste", edits);
    instance.pushUndoStop();
    return true;
  }

  window.addEventListener(
    "copy",
    (e) => {
      if (!isSebClipboardPresent()) return;
      const instance = findMonacoEntryForTarget(e.target);
      if (!instance) return;
      sebMonacoCopy(instance);
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );

  window.addEventListener(
    "cut",
    (e) => {
      if (!isSebClipboardPresent()) return;
      const instance = findMonacoEntryForTarget(e.target);
      if (!instance) return;
      sebMonacoCut(instance);
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );

  window.addEventListener(
    "paste",
    (e) => {
      if (!isSebClipboardPresent()) return;
      const instance = findMonacoEntryForTarget(e.target);
      if (!instance) return;
      sebMonacoPaste(instance);
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );

  window.addEventListener(
    "keydown",
    (e) => {
      if (!isSebClipboardPresent()) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const key = String(e.key || "").toLowerCase();
      if (key !== "c" && key !== "x" && key !== "v") return;

      const instance = findMonacoEntryForTarget(e.target);
      if (!instance) return;

      if (key === "c") sebMonacoCopy(instance);
      else if (key === "x") sebMonacoCut(instance);
      else if (key === "v") sebMonacoPaste(instance);

      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
})();

window.addEventListener(
  "keydown",
  (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      (String(e.key || "").toLowerCase() === "s" || e.code === "KeyS")
    ) {
      e.preventDefault();
      e.stopPropagation();
      FormatActiveEditor();
    }
  },
  true,
);

const refrence = document.getElementById("refrence");
const refrenceImg = document.getElementById("refrence-img");
const refrenceControls = document.getElementById("refrence-controls");
const refrenceCounter = document.getElementById("refrence-counter");
let referenceImages = [];
let referenceIndex = 0;

function RenderReferenceImage() {
  if (!refrenceImg || referenceImages.length === 0) return;
  refrenceImg.src = referenceImages[referenceIndex];
  if (refrenceControls && refrenceCounter) {
    refrenceControls.style.display =
      referenceImages.length > 1 ? "flex" : "none";
    refrenceCounter.textContent = `${referenceIndex + 1} / ${referenceImages.length}`;
  }
}

function SetReferenceImages(urls) {
  const next = Array.isArray(urls) ? urls : [];
  if (JSON.stringify(next) === JSON.stringify(referenceImages)) return;
  referenceImages = next;
  referenceIndex = 0;
  RenderReferenceImage();
}

function PrevRefrence() {
  if (referenceImages.length <= 1) return;
  referenceIndex =
    (referenceIndex - 1 + referenceImages.length) % referenceImages.length;
  RenderReferenceImage();
}

function NextRefrence() {
  if (referenceImages.length <= 1) return;
  referenceIndex = (referenceIndex + 1) % referenceImages.length;
  RenderReferenceImage();
}

const refrenceBtn = document.getElementById("refrence-btn");

let visible = false;
function ShowRefrence() {
  const nextShow = visible;
  refrence.style.display = nextShow ? "flex" : "none";
  visible = !visible;
  if (refrenceBtn) {
    refrenceBtn.classList.toggle("active", nextShow);
  }
  if (typeof RenderMinimizedDock === "function") {
    RenderMinimizedDock();
  }
}
ShowRefrence();

function MinimizeRefrence() {
  refrence.style.display = "none";
  visible = true;
  if (refrenceBtn) {
    refrenceBtn.classList.remove("active");
  }
  if (typeof RenderMinimizedDock === "function") {
    RenderMinimizedDock();
  }
}

function IsRefrenceMinimized() {
  return (
    refrenceBtn &&
    refrenceBtn.style.display !== "none" &&
    refrence.style.display === "none"
  );
}

function EnableRefrenceBtn(enable) {
  if (!refrenceBtn) return;
  refrenceBtn.style.display = enable
    ? refrenceBtn.classList.contains("ide-menu-item")
      ? "flex"
      : "inline-flex"
    : "none";
  if (refrenceBtn) {
    refrenceBtn.classList.toggle("active", refrence.style.display !== "none");
  }
  if (typeof RenderMinimizedDock === "function") {
    RenderMinimizedDock();
  }
}
