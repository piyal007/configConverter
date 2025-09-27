// Config ➜ .env Converter logic
// Clean, readable JS with friendly comments for maintainability

(function () {
  "use strict";

  // ---------- DOM helpers ----------
  const $ = (sel) => document.querySelector(sel);

  const inputConfig = $("#inputConfig");
  const prefixInput = $("#prefixInput");
  const keepComma = $("#keepComma");

  const convertBtn = $("#convertBtn");
  const clearAllBtn = $("#clearAllBtn");

  const envOutput = $("#envOutput");
  const jsOutput = $("#jsOutput");

  const copyInputBtn = $("#copyInputBtn");
  const copyEnvBtn = $("#copyEnvBtn");
  const copyJsBtn = $("#copyJsBtn");

  const inputMeta = $("#inputMeta");
  const envMeta = $("#envMeta");
  const jsMeta = $("#jsMeta");

  const hotToast = $("#hotToast");

  // ---------- Utilities ----------

  /**
   * Show a tiny toast message for UX feedback (e.g., after copying).
   */
  function showToast(message, variant = "default") {
    if (!hotToast) return;
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const bg = variant === "error" ? "bg-rose-600/90" : variant === "success" ? "bg-emerald-600/90" : "bg-slate-800/90";
    const el = document.createElement("div");
    el.id = id;
    el.className = `rounded-md ${bg} text-white text-xs px-3 py-2 shadow-xl border border-white/10 opacity-0 translate-y-2`;
    el.textContent = message;
    hotToast.appendChild(el);
    // Animate in (GSAP)
    if (window.gsap) {
      gsap.to(el, { duration: 0.18, opacity: 1, y: 0, ease: "power2.out" });
    } else {
      el.style.opacity = "1";
      el.style.transform = "translateY(0)";
    }
    // Auto dismiss
    setTimeout(() => dismissToast(id), 1600);
  }

  function dismissToast(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (window.gsap) {
      gsap.to(el, {
        duration: 0.18,
        opacity: 0,
        y: -6,
        ease: "power2.in",
        onComplete: () => el.remove(),
      });
    } else {
      el.remove();
    }
  }

  /**
   * Convert camelCase or mixedCase to SCREAMING_SNAKE_CASE
   * Examples: apiKey -> API_KEY, messagingSenderId -> MESSAGING_SENDER_ID
   */
  function toScreamingSnakeCase(key) {
    return key
      .replace(/([a-z\d])([A-Z])/g, "$1_$2")
      .replace(/[-\s]+/g, "_")
      .toUpperCase();
  }

  /**
   * Remove surrounding quotes from a value (single, double, or backtick).
   * If value is quoted like "abc" or 'abc' or `abc`, returns abc.
   */
  function stripWrappingQuotes(value) {
    const trimmed = value.trim();
    if (!trimmed) return trimmed;
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'") || (first === "`" && last === "`")) {
      return trimmed.slice(1, -1);
    }
    return trimmed;
  }

  /**
   * Remove inline // comments that are outside quotes.
   * This helps keep values like "https://..." intact while dropping trailing comments.
   */
  function stripInlineCommentsOutsideQuotes(line) {
    let inSingle = false;
    let inDouble = false;
    let inBack = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const prev = line[i - 1];
      if (c === "'" && !inDouble && !inBack && prev !== "\\") inSingle = !inSingle;
      else if (c === '"' && !inSingle && !inBack && prev !== "\\") inDouble = !inDouble;
      else if (c === "`" && !inSingle && !inDouble && prev !== "\\") inBack = !inBack;
      else if (!inSingle && !inDouble && !inBack && c === "/" && line[i + 1] === "/") {
        return line.slice(0, i);
      }
    }
    return line;
  }

  /**
   * Normalize prefix: uppercase, spaces -> underscore, collapse repeats, ensure trailing underscore.
   */
  function normalizePrefix(prefixRaw) {
    const upper = (prefixRaw || "").toUpperCase();
    const spaced = upper.replace(/\s+/g, "_");
    const collapsed = spaced.replace(/_+/g, "_");
    return collapsed.endsWith("_") ? collapsed : `${collapsed}_`;
  }

  /**
   * Parse the input text into an array of entries { keyOriginal, keyEnv, valueRaw }.
   * - Ignores lines that are not in `key: value` shape
   * - Trims trailing commas
   * - Preserves original key spelling for JS-left side
   */
  function parseConfigText(text) {
    const lines = text.split(/\r?\n/);
    const entries = [];

    const kvPattern = /^\s*"?([A-Za-z_$][\w$]*)"?\s*:\s*(.*?)\s*,?\s*$/;

    for (const rawLine of lines) {
      const lineNoComments = stripInlineCommentsOutsideQuotes(rawLine);
      const line = lineNoComments.trim();
      if (!line) continue;
      if (line.startsWith("{") || line.startsWith("}")) continue;
      if (/^const\s|^let\s|^var\s|^export\s/.test(line)) continue;

      const m = line.match(kvPattern);
      if (!m) continue;
      const keyOriginal = m[1];
      let valueRaw = m[2].trim();

      // Drop trailing comma if still present (edge cases)
      if (valueRaw.endsWith(",")) valueRaw = valueRaw.slice(0, -1).trim();

      const keyEnv = toScreamingSnakeCase(keyOriginal);
      entries.push({ keyOriginal, keyEnv, valueRaw });
    }

    return entries;
  }

  /**
   * Build .env lines (KEY=VALUE without quotes)
   */
  function buildEnvLines(entries, prefix) {
    return entries
      .map((e) => `${prefix}${e.keyEnv}=${stripWrappingQuotes(e.valueRaw)}`)
      .join("\n");
  }

  /**
   * Build JS config lines using process.env
   * Example: apiKey: process.env.NEXT_PUBLIC_API_KEY,
   */
  function buildJsLines(entries, prefix, keepTrailingComma) {
    return entries
      .map((e) => {
        const comma = keepTrailingComma ? "," : "";
        return `  ${e.keyOriginal}: process.env.${prefix}${e.keyEnv}${comma}`;
      })
      .join("\n");
  }

  /**
   * Perform conversion and update the UI.
   */
  function convert() {
    const prefix = normalizePrefix(prefixInput.value);
    const keepTrailingComma = true; // always keep trailing commas as requested
    const entries = parseConfigText(inputConfig.value || "");

    envOutput.value = buildEnvLines(entries, prefix);
    jsOutput.value = buildJsLines(entries, prefix, keepTrailingComma);

    inputMeta.textContent = `${entries.length} key${entries.length === 1 ? "" : "s"}`;
    envMeta.textContent = `${entries.length} key${entries.length === 1 ? "" : "s"}`;
    jsMeta.textContent = `${entries.length} key${entries.length === 1 ? "" : "s"}`;

    // subtle pulse on convert
    if (window.gsap) {
      gsap.fromTo(envOutput, { outlineColor: "#6366f1", outlineWidth: 0 }, { duration: 0.25, outlineWidth: 2, yoyo: true, repeat: 1, ease: "power1.inOut" });
      gsap.fromTo(jsOutput, { outlineColor: "#6366f1", outlineWidth: 0 }, { duration: 0.25, outlineWidth: 2, yoyo: true, repeat: 1, ease: "power1.inOut" });
    }
  }

  // ---------- Clipboard helpers ----------
  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for older browsers
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      showToast("Copied to clipboard");
    } catch (err) {
      console.error("Copy failed", err);
      showToast("Copy failed");
    }
  }

  // ---------- Sample ----------
  const sample = `apiKey: "AIzaSyC3Y72sca8vgGL-5eib1mMZWn1hcDmwwZQ",
authDomain: "second-brain-51718.firebaseapp.com",
projectId: "second-brain-51718",
storageBucket: "second-brain-51718.firebasestorage.app",
messagingSenderId: "819025664243",
appId: "1:819025664243:web:8821ea64d761041acdbf86"`;

  // ---------- Events ----------
  inputConfig.addEventListener("input", convert);
  inputConfig.addEventListener("keyup", convert);
  prefixInput.addEventListener("input", (e) => {
    const cur = e.target.value || "";
    const normalized = normalizePrefix(cur);
    const pos = e.target.selectionStart;
    e.target.value = normalized;
    if (typeof pos === "number") {
      // Keep caret in place when possible
      e.target.setSelectionRange(Math.min(pos, normalized.length), Math.min(pos, normalized.length));
    }
    convert();
  });
  prefixInput.addEventListener("keyup", convert);
  prefixInput.addEventListener("change", convert);
  convertBtn.addEventListener("click", convert);

  copyInputBtn.addEventListener("click", () => copyToClipboard(inputConfig.value || ""));
  copyEnvBtn.addEventListener("click", () => copyToClipboard(envOutput.value || ""));
  copyJsBtn.addEventListener("click", () => copyToClipboard(jsOutput.value || ""));

  // Always keep trailing comma enabled via hidden checkbox
  if (keepComma) keepComma.checked = true;

  // Entry animations
  window.addEventListener("load", () => {
    if (!window.gsap) return;
    const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
    tl.from("header", { duration: 0.25, y: -20, opacity: 0 })
      .from("main section", { duration: 0.2, y: 10, opacity: 0, stagger: 0.05 }, "<+0.05");
  });

  clearAllBtn.addEventListener("click", () => {
    inputConfig.value = "";
    envOutput.value = "";
    jsOutput.value = "";
    inputMeta.textContent = "0 keys";
    envMeta.textContent = "0 keys";
    jsMeta.textContent = "0 keys";
  });

  // Initial render
  convert();
})();


