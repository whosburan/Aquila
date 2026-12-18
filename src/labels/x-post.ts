import type { SourceType } from "@/contracts/types";
import { findXAccount } from "./x-accounts";

export interface XPost {
  id: string;
  /** Link with the real author's handle, whatever handle the original link claimed. */
  url: string;
  handle: string;
  text: string;
  date?: string;
  sourceType: SourceType;
}

const HOSTS = new Set(["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);

export function xPostId(link: string): string | null {
  try {
    const url = new URL(link);
    if (url.protocol !== "https:" || !HOSTS.has(url.hostname)) return null;
    return url.pathname.match(/^\/(?:i\/(?:web\/)?|[A-Za-z0-9_]{1,15}\/)status\/(\d{5,20})(?:\/|$)/)?.[1] ?? null;
  } catch {
    return null;
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", mdash: "—", nbsp: " " };

function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole)
    .replace(/\s+/g, " ")
    .trim();
}

function isoDate(text: string): string | undefined {
  const time = Date.parse(`${text} UTC`);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString().slice(0, 10);
}

/**
 * Look a post up through X's public embed service. It needs no key.
 * "missing": X has no such public post, so drop the finding.
 * "unchecked": we could not ask, so keep the claim but mark it downgraded.
 */
export async function confirmXPost(
  link: string,
  fetcher: typeof fetch = fetch,
): Promise<XPost | "missing" | "unchecked"> {
  const id = xPostId(link);
  if (!id) return "missing";
  try {
    const target = encodeURIComponent(`https://x.com/i/status/${id}`);
    const res = await fetcher(`https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${target}`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (res.status === 404 || res.status === 403) return "missing";
    if (!res.ok) return "unchecked";
    const body = (await res.json()) as { author_url?: unknown; html?: unknown };
    const handle = String(body.author_url ?? "").match(/^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})$/)?.[1];
    if (!handle || typeof body.html !== "string") return "unchecked";
    const date = isoDate(plainText(body.html.match(/<a [^>]*>([^<]*)<\/a>\s*<\/blockquote>/)?.[1] ?? ""));
    return {
      id,
      url: `https://x.com/${handle}/status/${id}`,
      handle,
      text: plainText(body.html.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? ""),
      ...(date ? { date } : {}),
      sourceType: findXAccount(handle)?.sourceType ?? "forum",
    };
  } catch {
    return "unchecked";
  }
}

/** True when the quote really appears in the post. Ignores case, spacing and curly quotes. */
export function hasQuote(post: XPost, quote: string): boolean {
  const flat = (s: string) =>
    s.toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…|\.{3}$/g, "").replace(/\s+/g, " ").trim();
  return flat(quote) !== "" && flat(post.text).includes(flat(quote));
}
