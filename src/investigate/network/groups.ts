import type { NetworkHit } from "@/investigate/types";

export const NET_GROUPS = [
  "sanctions",
  "registry",
  "news",
  "code",
  "domains",
  "forums",
] as const;

export type NetGroup = (typeof NET_GROUPS)[number];

export const GROUP_LABEL: Record<NetGroup, string> = {
  news: "News",
  registry: "Official",
  code: "Research",
  domains: "Web",
  forums: "Forums",
  sanctions: "Address lists",
};

export const QUERY_KIND_LABEL = {
  wallet: "Wallet",
  name: "Name",
  company: "Company",
} as const;

export const ENTITY_KIND_LABEL: Record<NetworkHit["entityKind"], string> = {
  company: "Company",
  "person-named-in-source": "Named in source",
  domain: "Website",
  handle: "Handle",
  wallet: "Wallet",
};

export function isNetGroup(value: string): value is NetGroup {
  return (NET_GROUPS as readonly string[]).includes(value);
}

/** Confidence is 0–1 in the contract. Values above 1 are already a percent. */
export function confidencePct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const pct = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export function hitCountLabel(count: number): string {
  return `${count} ${count === 1 ? "source" : "sources"}`;
}

export function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || url;
  }
}

export function formatDate(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!day) return trimmed;
  const date = new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3])));
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A private person is never named. The source still stands. */
export function redactPerson(hit: Pick<NetworkHit, "entity" | "entityKind">, text: string): string {
  if (hit.entityKind !== "person-named-in-source") return text;
  const name = hit.entity.trim();
  if (!name || name.toLowerCase() === "named in source") return text;
  return text.replace(new RegExp(escapeRegExp(name), "gi"), "named in source");
}

export function entityCaption(hit: Pick<NetworkHit, "entity" | "entityKind">): string {
  if (hit.entityKind === "person-named-in-source") return "named in source";
  return hit.entity;
}

export function emptyNetworkCopy(kind: "wallet" | "name" | "company"): string {
  if (kind === "company") return "No web sources found for this company.";
  if (kind === "wallet") return "No web sources found for this wallet.";
  return "No web sources found for this name.";
}
