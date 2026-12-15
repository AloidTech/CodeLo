const SHIM_STYLE = `
<style>
  #__modal{position:fixed;inset:0;background:rgba(0,0,0,.5);display:none;
    align-items:center;justify-content:center;z-index:2147483647;font:14px sans-serif}
  #__modal>div{background:#fff;padding:16px;border-radius:8px;min-width:240px;max-width:80%}
  #__modal input{width:100%;margin:8px 0;padding:6px;box-sizing:border-box}
  #__modal button{margin-left:8px;padding:5px 12px}
</style>
`;

const SHIM_DOM = `
<div id="__modal"><div>
  <p id="__msg"></p>
  <input id="__in" hidden>
  <div style="text-align:right">
    <button id="__cancel" hidden>Cancel</button>
    <button id="__ok">OK</button>
  </div>
</div></div>
`;

const SHIM_JS = `
(function(){
  var queue=Promise.resolve();
  function show(text,o){
    o=o||{};
    return queue=queue.then(function(){return new Promise(function(res){
      var m=document.getElementById('__modal'),msg=document.getElementById('__msg'),
          inp=document.getElementById('__in'),ok=document.getElementById('__ok'),
          cancel=document.getElementById('__cancel');
      if(!m||!msg||!inp||!ok||!cancel){res(o.input?null:false);return;}
      msg.textContent=String(text);
      inp.hidden=!o.input; inp.value=o.def||'';
      cancel.hidden=!o.cancelBtn;
      m.style.display='flex';
      function done(v){m.style.display='none';ok.onclick=cancel.onclick=null;res(v);}
      ok.onclick=function(){done(o.input?inp.value:true);};
      cancel.onclick=function(){done(o.input?null:false);};
    });});
  }
  window.alert=function(t){return show(t);};
  window.prompt=function(t,d){return show(t,{input:true,cancelBtn:true,def:d||''});};
  window.confirm=function(t){return show(t,{cancelBtn:true});};

  function formatArg(arg){
    if(arg instanceof Error){return arg.stack||arg.message||String(arg);}
    if(typeof arg==='object'&&arg!==null){
      try{return JSON.stringify(arg);}catch(e){return String(arg);}
    }
    return String(arg);
  }
  function sendConsole(level,args){
    try{
      var parts=[];
      for(var i=0;i<args.length;i++){parts.push(formatArg(args[i]));}
      window.parent.postMessage({type:'codelo-console',level:level,text:parts.join(' ')},'*');
    }catch(e){}
  }
  ['log','info','warn','error'].forEach(function(lvl){
    var orig=console[lvl];
    console[lvl]=function(){
      sendConsole(lvl,arguments);
      if(orig){return orig.apply(console,arguments);}
    };
  });
  window.onerror=function(message,source,lineno,colno,error){
    var rawMsg=String(message||'');
    if(/^script error\.?$/i.test(rawMsg)&&!source&&!lineno&&!colno&&!error){return true;}
    var detail=(error&&(error.stack||error.message))||rawMsg;
    if(lineno&&detail.indexOf('(line ')===-1){detail+=' (line '+lineno+(colno?':'+colno:'')+')';}
    sendConsole('error',[detail]);
    return true;
  };
  window.addEventListener('unhandledrejection',function(ev){
    ev.preventDefault();
    sendConsole('error',['Unhandled Promise Rejection: '+formatArg(ev.reason)]);
  });
})();
`;

const CT = "<" + "/script>";

let timeOutId;
const idleTime = 650;
let consoleLogCount = 0;
let consoleErrCount = 0;

function UpdateConsoleBadges() {
  const logBadge = document.getElementById("console-log-badge");
  const errBadge = document.getElementById("console-err-badge");
  if (logBadge) {
    logBadge.textContent = String(consoleLogCount);
    logBadge.style.display = consoleLogCount > 0 ? "inline-flex" : "none";
  }
  if (errBadge) {
    errBadge.textContent = String(consoleErrCount);
    errBadge.style.display = consoleErrCount > 0 ? "inline-flex" : "none";
  }
}

function ClearConsoleOutput() {
  const out = document.getElementById("console-output");
  if (out) out.innerHTML = "";
  consoleLogCount = 0;
  consoleErrCount = 0;
  UpdateConsoleBadges();
}

function ToggleConsoleDrawer() {
  const drawer = document.getElementById("console-drawer");
  const btn = document.getElementById("console-toggle-btn");
  if (!drawer) return;
  const collapsed = drawer.classList.toggle("collapsed");
  if (btn) {
    btn.innerHTML = collapsed
      ? `<i class="ti ti-chevron-up"></i>`
      : `<i class="ti ti-chevron-down"></i>`;
  }
}

function AppendConsoleLine(level, text) {
  const out = document.getElementById("console-output");
  if (!out) return;

  const row = document.createElement("div");
  row.className = "console-line";
  if (level === "warn") row.classList.add("console-line-warn");
  if (level === "error") row.classList.add("console-line-error");

  const prefix = document.createElement("span");
  prefix.className = "console-line-prefix";
  prefix.textContent = level === "error" ? "ERR" : level === "warn" ? "WARN" : ">";

  const msg = document.createElement("span");
  msg.className = "console-line-text";
  msg.textContent = text;

  row.append(prefix, msg);
  out.appendChild(row);
  out.scrollTop = out.scrollHeight;

  if (level === "error") {
    consoleErrCount++;
  } else {
    consoleLogCount++;
  }
  UpdateConsoleBadges();
}

window.addEventListener("message", (event) => {
  const data = event?.data;
  if (!data || data.type !== "codelo-console") return;
  AppendConsoleLine(data.level || "log", String(data.text ?? ""));
});

function ResetTimer() {
  clearTimeout(timeOutId);
  timeOutId = setTimeout(run, idleTime);
}

const STYLE_LINK_RE =
  /<link\b[^>]*\bhref\s*=\s*["'](?:\.\/|\/)?style\.css(?:\?[^"']*)?["'][^>]*\/?>/gi;
const SCRIPT_SRC_RE =
  /<script\b([^>]*)\bsrc\s*=\s*["'](?:\.\/|\/)?script\.js(?:\?[^"']*)?["']([^>]*)>[\s\S]*?<\/script>/gi;

function run() {
  const html = htmlEditor.getValue();
  const css = cssEditor.getValue();
  const js = jsEditor.getValue();

  SaveToLocalStorage();
  ClearConsoleOutput();

  const isMixed =
    typeof modeDropdown !== "undefined" &&
    modeDropdown &&
    modeDropdown.value.toLowerCase() === "html mixed";

  const rawJs = String(js || "");
  const userJs = rawJs.replace(/<\/script>/gi, "<\\/script>");
  const shimHead = SHIM_STYLE + "<script>" + SHIM_JS + CT;

  let doc = String(html || "");

  if (isMixed) {
    doc = doc.replace(STYLE_LINK_RE, "").replace(SCRIPT_SRC_RE, "");
  } else {
    doc = doc.replace(STYLE_LINK_RE, () => `<style>\n${css}\n</style>`);

    const scriptMatches = Array.from(doc.matchAll(SCRIPT_SRC_RE));
    if (scriptMatches.length > 0) {
      const hasClassicScript = scriptMatches.some(
        (m) => !/\btype\s*=\s*["']module["']/i.test(`${m[1] || ""} ${m[2] || ""}`),
      );

      let syntaxErr = null;
      if (hasClassicScript && rawJs.trim()) {
        try {
          new Function(rawJs);
        } catch (err) {
          syntaxErr = err;
        }
      }

      if (syntaxErr) {
        AppendConsoleLine(
          "error",
          `${syntaxErr.name || "SyntaxError"}: ${syntaxErr.message}`,
        );
        doc = doc.replace(SCRIPT_SRC_RE, "");
      } else if (rawJs.trim()) {
        const deferredScripts = [];
        doc = doc.replace(SCRIPT_SRC_RE, (_, a1, a2) => {
          const attrs = `${a1 || ""} ${a2 || ""}`;
          const isModule = /\btype\s*=\s*["']module["']/i.test(attrs);
          const isDefer = /\bdefer\b/i.test(attrs);
          const tag = isModule
            ? `<script type="module">\n${userJs}\n${CT}`
            : `<script>\n${userJs}\n${CT}`;

          if (isDefer) {
            deferredScripts.push(tag);
            return "";
          }
          return tag;
        });

        if (deferredScripts.length > 0) {
          const deferredBlock = deferredScripts.join("\n");
          if (/<\/body>/i.test(doc)) {
            doc = doc.replace(/<\/body>/i, () => `${deferredBlock}\n</body>`);
          } else {
            doc += `\n${deferredBlock}`;
          }
        }
      } else {
        doc = doc.replace(SCRIPT_SRC_RE, "");
      }
    }
  }

  if (!/<head\b/i.test(doc) && !/<body\b/i.test(doc)) {
    doc = `<!DOCTYPE html><html><head>${shimHead}</head><body>${SHIM_DOM}${doc}</body></html>`;
  } else {
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, () => `${shimHead}</head>`);
    } else if (/<body[^>]*>/i.test(doc)) {
      doc = doc.replace(/(<body[^>]*>)/i, (m) => `${shimHead}${m}`);
    } else {
      doc = shimHead + doc;
    }

    if (/<body[^>]*>/i.test(doc)) {
      doc = doc.replace(/(<body[^>]*>)/i, (m) => `${m}${SHIM_DOM}`);
    } else {
      doc = SHIM_DOM + doc;
    }
  }

  document.getElementById("output").srcdoc = doc;
}
