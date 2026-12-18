const BLOCKED_HOSTS = ["t.me", "bit.ly", "tinyurl.com", "linktr.ee"];
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE = /(?:\+\d{1,3}[\s.-])?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}/;

export function truncateWords(text: string, max: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return words.join(" ");
  return words.slice(0, max).join(" ");
}

export function isTxHash(ref: string): boolean {
  return /^0x[a-fA-F0-9]{64}$/.test(ref);
}

export function isHttpsUrl(ref: string): boolean {
  if (!ref.startsWith("https://")) return false;
  try {
    const url = new URL(ref);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

export function isBlockedUrl(ref: string): boolean {
  if (!isHttpsUrl(ref)) return true;
  const host = new URL(ref).hostname.toLowerCase().replace(/^www\./, "");
  return BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

export function isXUrl(ref: string): boolean {
  if (!isHttpsUrl(ref)) return false;
  const host = new URL(ref).hostname.toLowerCase().replace(/^www\./, "");
  return host === "x.com" || host === "twitter.com" || host.endsWith(".x.com");
}

export function hasPrivateMarker(text: string): boolean {
  return /named in source/i.test(text) || EMAIL.test(text) || PHONE.test(text);
}

export function redactPrivate(text: string): string {
  return text
    .replace(new RegExp(EMAIL.source, "gi"), "[redacted]")
    .replace(new RegExp(PHONE.source, "g"), "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function hashKey(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? text).trim();
  try {
    return JSON.parse(body);
  } catch {
    const objectAt = body.indexOf("{");
    const arrayAt = body.indexOf("[");
    const start =
      objectAt === -1 ? arrayAt : arrayAt === -1 ? objectAt : Math.min(objectAt, arrayAt);
    if (start < 0) throw new Error("model response had no JSON");
    const sliced = sliceJson(body, start);
    return JSON.parse(sliced);
  }
}

function sliceJson(body: string, start: number): string {
  const open = body[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i += 1) {
    const char = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return body.slice(start, i + 1);
    }
  }
  return body.slice(start);
}

export function unwrapArray(value: unknown, keys: string[]): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return null;
}
