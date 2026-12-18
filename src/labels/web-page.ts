import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { addressesIn, plainText } from "./source-text";

export interface WebPage {
  /** Where the link ended up after redirects. */
  url: string;
  text: string;
  addresses: string[];
}

export interface PageDeps {
  fetcher: typeof fetch;
  resolve: (host: string) => Promise<string[]>;
}

const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 8_000;

// BlockList already applies the IPv4 rules to IPv4-mapped IPv6 addresses.
const PRIVATE = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["224.0.0.0", 3],
] as const)
  PRIVATE.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const)
  PRIVATE.addSubnet(net, bits, "ipv6");

const isPrivate = (ip: string) => PRIVATE.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");

const defaults: PageDeps = {
  fetcher: fetch,
  resolve: async (host) => (await lookup(host, { all: true })).map((entry) => entry.address),
};

/** Links come from a model that reads untrusted pages, so never open this computer or its network. */
async function isPublic(url: URL, resolve: PageDeps["resolve"]): Promise<boolean> {
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  const host = url.hostname;
  if (isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".")) return false;
  if (/\.(?:local|localhost|internal|lan|home\.arpa|test)\.?$/i.test(host)) return false;
  const ips = await resolve(host);
  return ips.length > 0 && !ips.some(isPrivate);
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (let size = 0; size < MAX_BYTES; ) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return text;
}

/**
 * Open a web source and return what it says.
 * "missing": the page doesn't exist or isn't a public https page, so drop the finding.
 * "unchecked": the site refused us or needs a browser, so keep the claim but mark it downgraded.
 */
export async function confirmWebPage(
  link: string,
  deps: Partial<PageDeps> = {},
): Promise<WebPage | "missing" | "unchecked"> {
  const { fetcher, resolve } = { ...defaults, ...deps };
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return "missing";
  }
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!(await isPublic(url, resolve))) return "missing";
      const res = await fetcher(url, {
        redirect: "manual",
        signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; source check)", "Accept-Language": "en" },
      });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (next) {
        await res.body?.cancel();
        url = new URL(next, url);
        continue;
      }
      // Some sites redirect by country to a page that doesn't exist. That says nothing about the source.
      if (res.status === 404 || res.status === 410) return hop === 0 ? "missing" : "unchecked";
      if (!res.ok || !/^text\/(?:html|plain)/i.test(res.headers.get("content-type") ?? "")) return "unchecked";
      const text = plainText(await readCapped(res));
      if (text.length < 200) return "unchecked";
      return { url: url.toString(), text, addresses: addressesIn(text) };
    }
    return "unchecked";
  } catch (error) {
    return (error as NodeJS.ErrnoException)?.code === "ENOTFOUND" ? "missing" : "unchecked";
  }
}
