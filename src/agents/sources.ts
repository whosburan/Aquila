import { isXUrl } from "@/agents/text";
import type { SourceType } from "@/contracts/types";
import { addressesIn, hasQuote } from "@/labels/source-text";
import { confirmWebPage, type WebPage } from "@/labels/web-page";
import { confirmXPost, type XPost } from "@/labels/x-post";

export type SourceCheck =
  | { status: "ok"; url: string; sourceType?: SourceType; date?: string; addresses?: string[] }
  | { status: "downgrade" }
  | { status: "drop"; reason: string };

type Checker = (url: string, quote?: string) => Promise<SourceCheck>;

let override: Checker | null = null;

export function _setSourceCheckForTests(fn: Checker | null): void {
  override = fn;
}

/** "missing" drops the finding. "unchecked" keeps it downgraded. A quote that is not in the page is dropped. */
export function decideSource(
  result: XPost | WebPage | "missing" | "unchecked",
  quote?: string,
): SourceCheck {
  if (result === "missing") return { status: "drop", reason: "source missing" };
  if (result === "unchecked") return { status: "downgrade" };
  if (quote && !hasQuote(result, quote)) return { status: "drop", reason: "quote not in source" };
  const addresses = addressesIn(result.text);
  if ("handle" in result) {
    return {
      status: "ok",
      url: result.url,
      ...(addresses.length ? { addresses } : {}),
      sourceType: result.sourceType,
      ...(result.date ? { date: result.date } : {}),
    };
  }
  return { status: "ok", url: result.url, ...(addresses.length ? { addresses } : {}) };
}

export async function checkSource(url: string, quote?: string): Promise<SourceCheck> {
  if (override) return override(url, quote);
  const result = isXUrl(url) ? await confirmXPost(url) : await confirmWebPage(url);
  return decideSource(result, quote);
}
