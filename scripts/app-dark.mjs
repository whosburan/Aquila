// Builds src/app/app/app-dark.css: the app's dark theme (light is the app's own styles), to match the landing page.
// Usage: node scripts/app-dark.mjs
//
// The app's styles are written for a light page and live in several files, some of
// them as CSS strings inside components. Rather than edit those files, this script
// reads every rule that sets a colour and writes a darker copy of it, scoped under
// [data-theme="dark"] .inv-shell, so light mode, the landing and the print page stay as they are. Run it again after
// the app's styles change.
import postcss from "postcss";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SCOPE = ':root[data-theme="dark"] .inv-shell';

function cssFromTsx(file, marker) {
  const src = readFileSync(file, "utf8");
  const start = src.indexOf(marker);
  if (start < 0) return "";
  const open = src.indexOf("`", start) + 1;
  return src.slice(open, src.indexOf("`", open));
}

const SOURCES = [
  ["src/app/globals.css", readFileSync("src/app/globals.css", "utf8")],
  ["src/investigate/InvestigateShell.tsx", cssFromTsx("src/investigate/InvestigateShell.tsx", "const SHELL_CSS")],
  ["src/investigate/InvestigatePage.tsx", cssFromTsx("src/investigate/InvestigatePage.tsx", "const PAGE_CSS")],
  ["src/investigate/money/MoneyTab.tsx", cssFromTsx("src/investigate/money/MoneyTab.tsx", "<style>{")],
  ["src/investigate/live.css", readFileSync("src/investigate/live.css", "utf8")],
  ["src/investigate/overview/mindmap.css", readFileSync("src/investigate/overview/mindmap.css", "utf8")],
  ["src/investigate/social/social.css", readFileSync("src/investigate/social/social.css", "utf8")],
  ["src/investigate/network/network.css", readFileSync("src/investigate/network/network.css", "utf8")],
];

// ---- colour mapping -------------------------------------------------------

const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const grayHex = (l) => hex(l * 255, l * 255, l * 255);

function parse(c) {
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join("");
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a];
  }
  m = c.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  }
  if (/^(white|#fff)$/i.test(c)) return [255, 255, 255, 1];
  if (/^black$/i.test(c)) return [0, 0, 0, 1];
  return null;
}

function role(prop) {
  if (prop === "color" || prop === "caret-color" || prop === "text-decoration-color") return "text";
  if (/border|outline|stroke|column-rule/.test(prop)) return "line";
  if (/shadow/.test(prop)) return "shadow";
  if (prop.startsWith("--")) {
    if (/ink|text|color|fg/.test(prop)) return "text";
    if (/line|border|edge|dot|grid|rule|stroke/.test(prop)) return "line";
    if (/bg|surface|background|face|chip|fill|tint|wash|card|panel/.test(prop)) return "fill";
    return "text";
  }
  return "fill"; // background, background-color, background-image, …
}

function mapColor(c, kind) {
  const p = parse(c);
  if (!p) return c;
  const [r, g, b, a] = p;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const chroma = (max - min) / 255;
  const out = (s) => (a < 1 ? s.replace(/^#(..)(..)(..)$/, (_, x, y, z) => `rgba(${parseInt(x, 16)}, ${parseInt(y, 16)}, ${parseInt(z, 16)}, ${+a.toFixed(3)})`) : s);

  if (kind === "shadow") {
    if (l < 0.5) return c; // dark shadows stay dark
    return out(grayHex(0.1));
  }

  // Reds: the risk colour. Lighter for text, a dark tint for fills.
  const isRed = r > 120 && r > g * 1.6 && r > b * 1.6;
  if (isRed) {
    if (kind === "text") return out("#e0786f");
    if (kind === "fill" && l > 0.6) return "rgba(179, 38, 30, 0.14)";
    if (kind === "line" && l > 0.6) return "rgba(224, 120, 111, 0.35)";
    return c;
  }

  // Light tints (beige, yellow, pale blue …) become neutral dark surfaces.
  if (chroma > 0.08 && l > 0.75) {
    if (kind === "text") return out(grayHex(0.93));
    if (kind === "line") return out("#2a2a2a");
    return out("#111111");
  }
  // Other saturated colours: keep, lighten when used for text.
  if (chroma > 0.25) {
    if (kind === "text" && l < 0.55) return out(hex(r + (255 - r) * 0.45, g + (255 - g) * 0.45, b + (255 - b) * 0.45));
    return c;
  }

  // Neutrals: translucent dark overlays stay dark; white text sat on a dark fill, which turns light.
  if (kind === "fill" && a < 1 && l < 0.2) return c;
  if (kind === "text" && l > 0.95) return out("#0a0a0a");
  // Flip lightness, like the landing page: near-black surfaces, hairline lines, readable text.
  // (The board canvases are graphite instead; that is set by hand in app-dark-base.css.)
  let nl = 1 - l;
  if (kind === "fill") nl = Math.min(nl, 0.09) + Math.max(0, nl - 0.09) * 0.85;
  if (kind === "fill" && l > 0.97) nl = l >= 0.999 ? 0 : 0.04; // #fff → #000, #fafafa → near black
  if (kind === "line") nl = Math.max(0.12, Math.min(nl, 0.36));
  if (kind === "text") nl = Math.max(nl, 0.55);
  if (kind === "text" && l < 0.1) nl = 0.93; // ink
  return out(grayHex(nl));
}

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/g;
const mapValue = (value, kind) => value.replace(COLOR_RE, (m) => mapColor(m, kind));

// ---- rule rewriting ------------------------------------------------------

function scopeSelector(sel) {
  return sel
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      if (/^(html|body|:root)\b/.test(s)) return null;
      if (s.startsWith(".inv-shell")) return SCOPE + s.slice(".inv-shell".length);
      return `${SCOPE} ${s}`;
    })
    .filter(Boolean)
    .join(",\n");
}

const out = postcss.root();
for (const [file, css] of SOURCES) {
  if (!css.trim()) continue;
  const root = postcss.parse(css, { from: file });
  out.append(postcss.comment({ text: ` from ${file} ` }));
  root.walkRules((rule) => {
    // Skip the landing page, the print page and keyframes.
    if (/^\s*(\.lp|\.aq-)/.test(rule.selector) && file.endsWith("globals.css")) return;
    let parent = rule.parent;
    const media = [];
    while (parent && parent.type === "atrule") {
      if (/keyframes/.test(parent.name) || /print/.test(parent.params) || parent.name === "theme") return;
      if (parent.name === "media" || parent.name === "supports") media.unshift(parent);
      parent = parent.parent;
    }
    const decls = [];
    rule.walkDecls((d) => {
      COLOR_RE.lastIndex = 0;
      if (!COLOR_RE.test(d.value)) return;
      const value = mapValue(d.value, role(d.prop));
      if (value !== d.value) decls.push(postcss.decl({ prop: d.prop, value, important: d.important }));
    });
    if (!decls.length) return;
    const selector = scopeSelector(rule.selector);
    if (!selector) return;
    let node = postcss.rule({ selector });
    decls.forEach((d) => node.append(d));
    for (const m of media.reverse()) node = postcss.atRule({ name: m.name, params: m.params }).append(node);
    out.append(node);
  });
}

const HEADER = `/* Generated by scripts/app-dark.mjs from the app's light styles. Do not edit by hand:
   change the script or app-dark-base.css and run it again. */\n\n`;
// The hand-written dark rules are written against ":root .inv-shell"; scope them to the dark theme too.
const base = readFileSync("src/app/app/app-dark-base.css", "utf8").replaceAll(":root .inv-shell", SCOPE);
const common = readFileSync("src/app/app/app-theme-common.css", "utf8");
mkdirSync("src/app/app", { recursive: true });
writeFileSync("src/app/app/app-dark.css", HEADER + out.toString() + "\n\n" + base + "\n\n" + common);
console.log("rules:", out.nodes.filter((n) => n.type !== "comment").length);
