import type { Investigation, Post, Source, Wallet } from "../types";

export const NODE_SIZE = {
  wallet: { w: 180, h: 72 },
  account: { w: 176, h: 78 },
} as const;

export const TOP_ACCOUNT_LIMIT = 8;

export type Side = "top" | "right" | "bottom" | "left";

export type AccountRollup = {
  key: string;
  handle: string;
  platform: Post["platform"];
  posts: number;
  reach: number;
  stance: Post["stance"];
};

export type Filters = {
  platform: Post["platform"] | "all";
  stance: Post["stance"] | "all";
  query: string;
  handle: string | null;
};

export type LayoutWallet = {
  id: string;
  walletId: string;
  label: string;
  address: string;
  risk: Wallet["risk"];
  subject: boolean;
  x: number;
  y: number;
  cx: number;
  cy: number;
};

export type LayoutAccount = {
  id: string;
  handleKey: string;
  handle: string;
  platform: Post["platform"];
  reach: number;
  stance: Post["stance"];
  x: number;
  y: number;
  cx: number;
  cy: number;
};

export type LayoutEdge = {
  id: string;
  source: string;
  target: string;
  handleKey: string;
  walletId: string;
  reach: number;
  flagging: boolean;
  width: number;
  sourceSide: Side;
  targetSide: Side;
};

export type MentionLayout = {
  wallets: LayoutWallet[];
  accounts: LayoutAccount[];
  edges: LayoutEdge[];
};

const STANCE_ORDER: Post["stance"][] = ["flagging", "promoting", "neutral"];

export function handleKey(handle: string): string {
  const key = handle.trim().replace(/^@+/, "").toLowerCase();
  return key || "unknown";
}

export function displayHandle(handle: string): string {
  const raw = handle.trim();
  if (!raw) return "unknown account";
  if (raw.startsWith("@") || raw.startsWith("u/") || raw.includes("/")) return raw;
  return `@${raw}`;
}

export function stanceLabel(stance: Post["stance"]): string {
  if (stance === "flagging") return "Known source";
  if (stance === "promoting") return "Promoting";
  return "Weak source";
}

export function formatReach(reach: number): string {
  return new Intl.NumberFormat("en-US").format(reach);
}

export function formatPostDate(date: string): { label: string; dateTime?: string } {
  if (!/^\d{4}-\d{2}-\d{2}/.test(date)) return { label: date };
  const parsed = Date.parse(date);
  if (Number.isNaN(parsed)) return { label: date };
  const hasTime = /T\d{2}:\d{2}/.test(date);
  const label = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    ...(hasTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  }).format(new Date(parsed));
  return { label, dateTime: date };
}

export function postSource(post: Post): Source {
  return {
    label: "View post",
    url: post.url,
    kind: post.platform === "x" ? "x" : "forum",
    date: post.date,
  };
}

export function splitPostText(text: string): string[] {
  return text.split(/(0x[a-fA-F0-9]{40}|0x[a-fA-F0-9]{3,8}(?:…|\.{3})[a-fA-F0-9]{3,8})/g);
}

export function addressesIn(text: string): string[] {
  return text.match(/0x[a-fA-F0-9]{40}|0x[a-fA-F0-9]{3,8}(?:…|\.{3})[a-fA-F0-9]{3,8}/g) ?? [];
}

export function matchWallet(token: string, wallets: readonly Wallet[]): Wallet | undefined {
  const raw = token.trim();
  const lower = raw.toLowerCase();
  const byId = wallets.find((wallet) => wallet.id === raw);
  if (byId) return byId;
  const byAddress = wallets.find((wallet) => wallet.address.toLowerCase() === lower);
  if (byAddress) return byAddress;
  const short = raw.match(/^0x([a-fA-F0-9]{3,8})(?:…|\.{3})([a-fA-F0-9]{3,8})$/);
  if (!short) return undefined;
  const start = short[1].toLowerCase();
  const end = short[2].toLowerCase();
  const hits = wallets.filter((wallet) => {
    const address = wallet.address.toLowerCase();
    return address.startsWith(`0x${start}`) && address.endsWith(end);
  });
  return hits.length === 1 ? hits[0] : undefined;
}

export function mentionedWallets(post: Post, wallets: readonly Wallet[]): Wallet[] {
  const seen = new Set<string>();
  const found: Wallet[] = [];
  const add = (wallet: Wallet | undefined) => {
    if (!wallet || seen.has(wallet.id)) return;
    seen.add(wallet.id);
    found.push(wallet);
  };
  for (const mention of post.mentions) add(matchWallet(mention, wallets));
  for (const token of addressesIn(post.text)) add(matchWallet(token, wallets));
  return found;
}

export function walletIdsInText(text: string, wallets: readonly Wallet[]): Set<string> {
  const ids = new Set<string>();
  for (const token of addressesIn(text)) {
    const wallet = matchWallet(token, wallets);
    if (wallet) ids.add(wallet.id);
  }
  return ids;
}

export function dominantStance(posts: readonly Post[]): Post["stance"] {
  const counts: Record<Post["stance"], number> = { flagging: 0, promoting: 0, neutral: 0 };
  for (const post of posts) counts[post.stance] += 1;
  return STANCE_ORDER.reduce((best, stance) => (counts[stance] > counts[best] ? stance : best));
}

export function rollupAccounts(posts: readonly Post[]): AccountRollup[] {
  const groups = new Map<string, Post[]>();
  const labels = new Map<string, string>();
  for (const post of posts) {
    const key = handleKey(post.handle);
    const group = groups.get(key);
    if (group) group.push(post);
    else groups.set(key, [post]);
    if (!labels.has(key)) labels.set(key, displayHandle(post.handle));
  }
  const rows: AccountRollup[] = [];
  for (const [key, group] of groups) {
    let platform = group[0].platform;
    let bestReach = -1;
    let reach = 0;
    for (const post of group) {
      reach += post.reach;
      if (post.reach > bestReach) {
        bestReach = post.reach;
        platform = post.platform;
      }
    }
    rows.push({
      key,
      handle: labels.get(key) ?? key,
      platform,
      posts: group.length,
      reach,
      stance: dominantStance(group),
    });
  }
  rows.sort((a, b) => b.reach - a.reach || b.posts - a.posts || a.handle.localeCompare(b.handle, "en"));
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function timeValue(date: string): number {
  const written = date.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/);
  if (written) {
    const month = MONTHS.indexOf(written[2].toLowerCase());
    if (month >= 0) return Date.UTC(Number(written[3]), month, Number(written[1]));
  }
  const parsed = Date.parse(date);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function filterPosts(posts: readonly Post[], filters: Filters): Post[] {
  const query = filters.query.trim().toLowerCase();
  const indexed = posts.map((post, index) => ({ post, index }));
  const kept = indexed.filter(({ post }) => {
    if (filters.platform !== "all" && post.platform !== filters.platform) return false;
    if (filters.stance !== "all" && post.stance !== filters.stance) return false;
    if (filters.handle && handleKey(post.handle) !== filters.handle) return false;
    if (!query) return true;
    const haystack = `${post.handle}\n${post.text}\n${post.mentions.join(" ")}`.toLowerCase();
    return haystack.includes(query);
  });
  kept.sort((a, b) => timeValue(b.post.date) - timeValue(a.post.date) || a.index - b.index);
  return kept.map((item) => item.post);
}

function ringRadius(count: number, span: number, gap: number, min: number): number {
  if (count <= 1) return min;
  const needed = (span + gap) / (2 * Math.sin(Math.PI / count));
  return Math.max(min, needed);
}

function place(index: number, count: number, radius: number, w: number, h: number) {
  const step = count > 0 ? (2 * Math.PI) / count : 0;
  const angle = -Math.PI / 2 + index * step;
  const cx = radius * Math.cos(angle);
  const cy = radius * Math.sin(angle);
  return { cx, cy, x: cx - w / 2, y: cy - h / 2 };
}

function sideOf(dx: number, dy: number): Side {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return "right";
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "bottom" : "top";
}

function domId(prefix: string, value: string): string {
  const safe = value.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return `${prefix}${safe || "unknown"}`;
}

function strokeWidth(reach: number, min: number, max: number): number {
  if (max <= min) return 1.5;
  return 1.5 + ((reach - min) / (max - min)) * 2;
}

export function layoutMentionMap(inv: Investigation): MentionLayout {
  const accounts = rollupAccounts(inv.posts);
  const wanted = new Set<string>();
  const subject = inv.wallets.find((wallet) => wallet.id === inv.subjectWalletId);
  if (subject) wanted.add(subject.id);
  for (const post of inv.posts) {
    for (const wallet of mentionedWallets(post, inv.wallets)) wanted.add(wallet.id);
  }
  const wallets = inv.wallets.filter((wallet) => wanted.has(wallet.id));
  wallets.sort((a, b) => {
    if (a.id === inv.subjectWalletId) return -1;
    if (b.id === inv.subjectWalletId) return 1;
    return a.label.localeCompare(b.label, "en");
  });

  const inner =
    wallets.length <= 1 ? 0 : ringRadius(wallets.length, NODE_SIZE.wallet.w, 36, 132);
  const outerMin = inner + NODE_SIZE.wallet.h / 2 + NODE_SIZE.account.h / 2 + 78;
  const outer =
    accounts.length === 0 ? outerMin : ringRadius(accounts.length, NODE_SIZE.account.w, 28, outerMin);

  const layoutWallets: LayoutWallet[] = wallets.map((wallet, index) => {
    const point = place(index, wallets.length, inner, NODE_SIZE.wallet.w, NODE_SIZE.wallet.h);
    return {
      id: domId("wallet-", wallet.id),
      walletId: wallet.id,
      label: wallet.label,
      address: wallet.address,
      risk: wallet.risk,
      subject: wallet.id === inv.subjectWalletId,
      ...point,
    };
  });

  const layoutAccounts: LayoutAccount[] = accounts.map((account, index) => {
    const point = place(index, accounts.length, outer, NODE_SIZE.account.w, NODE_SIZE.account.h);
    return {
      id: domId("account-", account.key),
      handleKey: account.key,
      handle: account.handle,
      platform: account.platform,
      reach: account.reach,
      stance: account.stance,
      ...point,
    };
  });

  const walletById = new Map(layoutWallets.map((wallet) => [wallet.walletId, wallet]));
  const accountByKey = new Map(layoutAccounts.map((account) => [account.handleKey, account]));
  const pairs = new Map<string, { reach: number; flagging: boolean; handleKey: string; walletId: string }>();
  for (const post of inv.posts) {
    const key = handleKey(post.handle);
    if (!accountByKey.has(key)) continue;
    for (const wallet of mentionedWallets(post, inv.wallets)) {
      if (!walletById.has(wallet.id)) continue;
      const id = `${key}__${wallet.id}`;
      const current = pairs.get(id);
      if (current) {
        current.reach += post.reach;
        current.flagging = current.flagging || post.stance === "flagging";
      } else {
        pairs.set(id, {
          reach: post.reach,
          flagging: post.stance === "flagging",
          handleKey: key,
          walletId: wallet.id,
        });
      }
    }
  }

  const pairList = [...pairs.values()];
  const minReach = pairList.reduce((min, pair) => Math.min(min, pair.reach), pairList[0]?.reach ?? 0);
  const maxReach = pairList.reduce((max, pair) => Math.max(max, pair.reach), 0);
  const edges: LayoutEdge[] = pairList.map((pair) => {
    const account = accountByKey.get(pair.handleKey)!;
    const wallet = walletById.get(pair.walletId)!;
    const dx = wallet.cx - account.cx;
    const dy = wallet.cy - account.cy;
    return {
      id: `${account.id}__${wallet.id}`,
      source: account.id,
      target: wallet.id,
      handleKey: pair.handleKey,
      walletId: pair.walletId,
      reach: pair.reach,
      flagging: pair.flagging,
      width: strokeWidth(pair.reach, minReach, maxReach),
      sourceSide: sideOf(dx, dy),
      targetSide: sideOf(-dx, -dy),
    };
  });

  return { wallets: layoutWallets, accounts: layoutAccounts, edges };
}
