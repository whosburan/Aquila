const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…",
};

function decodeEntity(whole: string, name: string): string {
  const code = name.match(/^#(?:x([0-9a-f]+)|(\d+))$/i);
  if (!code) return ENTITIES[name] ?? whole;
  const point = code[1] ? Number.parseInt(code[1], 16) : Number(code[2]);
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
}

/** Readable text from HTML, without scripts, styles or markup. */
export function plainText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/?(?:br|p|div|li|ul|ol|h[1-6]|tr|td|th|table|section|article|blockquote|title|header|footer|nav)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?\w+);/g, decodeEntity)
    .replace(/\s+/g, " ")
    .trim();
}

/** Every EVM address in a text, lower case, without repeats. A longer hex string, like a tx hash, is not one. */
export function addressesIn(text: string): string[] {
  const found = text.match(/(?<![0-9a-zA-Z])0x[0-9a-fA-F]{40}(?![0-9a-zA-Z])/g) ?? [];
  return [...new Set(found.map((address) => address.toLowerCase()))];
}

/**
 * True when the quote really appears in the source. Ignores case, spacing and punctuation.
 * A quote shortened with "…" needs every part, in order. Quotes under 8 letters prove nothing.
 */
export function hasQuote(source: { text: string }, quote: string): boolean {
  const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const parts = quote.split(/…|\.{3,}/).map(flat).filter(Boolean);
  if (parts.join("").length < 8) return false;
  const text = flat(source.text);
  let from = 0;
  return parts.every((part) => {
    const at = text.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
}
