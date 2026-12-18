import { NET_GROUPS, type NetGroup } from "./groups";

export const NODE = {
  entity: { w: 200, h: 68 },
  hub: { w: 112, h: 52 },
  hit: { w: 156, h: 84 },
  walletH: 30,
} as const;

const HUB_R = 198;
const HIT_ALONG = 96;
const HIT_ROW = NODE.hit.h + 18;
const HIT_SIDE = NODE.hit.w / 2 + 14;
const WALLET_GAP = 58;

export interface MapBox {
  id: string;
  kind: "entity" | "hub" | "hit" | "wallet";
  x: number;
  y: number;
  w: number;
  h: number;
  group?: NetGroup;
  hitId?: string;
  walletId?: string;
}

export interface MapLink {
  id: string;
  source: string;
  target: string;
  arrow: boolean;
}

export interface LayoutHit {
  id: string;
  group: NetGroup;
  confidence: number;
  wallets: string[];
}

export interface LayoutInput {
  activeGroups: NetGroup[];
  hits: LayoutHit[];
  walletWidth: (id: string) => number;
}

function overlap(a: MapBox, b: MapBox, gap: number): boolean {
  return (
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap &&
    Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap
  );
}

function pushApart(nodes: MapBox[]) {
  const gap = 12;
  for (let pass = 0; pass < 24; pass += 1) {
    let moved = false;
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        if (!a || !b || !overlap(a, b, gap)) continue;
        if (a.kind === "entity" && b.kind === "entity") continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = (a.w + b.w) / 2 + gap - Math.abs(dx);
        const overlapY = (a.h + b.h) / 2 + gap - Math.abs(dy);
        const ax = a.kind === "entity" ? 0 : 1;
        const bx = b.kind === "entity" ? 0 : 1;
        const share = ax + bx || 1;
        if (overlapX < overlapY) {
          const sign = dx === 0 ? 1 : Math.sign(dx);
          const push = overlapX / share;
          a.x -= sign * push * ax;
          b.x += sign * push * bx;
        } else {
          const sign = dy === 0 ? 1 : Math.sign(dy);
          const push = overlapY / share;
          a.y -= sign * push * ax;
          b.y += sign * push * bx;
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
}

/**
 * Cluster: entity at the center, group hubs on a ring, hits beside each hub,
 * wallet chips further out on that spoke.
 */
export function layoutNetwork(input: LayoutInput): { nodes: MapBox[]; edges: MapLink[] } {
  const active = new Set(input.activeGroups);
  const nodes: MapBox[] = [
    {
      id: "entity",
      kind: "entity",
      x: 0,
      y: 0,
      w: NODE.entity.w,
      h: NODE.entity.h,
    },
  ];
  const edges: MapLink[] = [];

  const hitsByGroup = new Map<NetGroup, LayoutHit[]>();
  for (const group of NET_GROUPS) hitsByGroup.set(group, []);
  for (const hit of input.hits) {
    if (!active.has(hit.group)) continue;
    hitsByGroup.get(hit.group)?.push(hit);
  }
  for (const list of hitsByGroup.values()) {
    list.sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id));
  }

  const owner = new Map<string, { group: NetGroup; confidence: number }>();
  for (const hit of input.hits) {
    if (!active.has(hit.group)) continue;
    for (const walletId of hit.wallets) {
      const prev = owner.get(walletId);
      if (!prev || hit.confidence > prev.confidence) {
        owner.set(walletId, { group: hit.group, confidence: hit.confidence });
      }
    }
  }

  NET_GROUPS.forEach((group, index) => {
    if (!active.has(group)) return;
    const deg = -90 + index * 60;
    const rad = (deg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const px = -uy;
    const py = ux;
    const hubX = ux * HUB_R;
    const hubY = uy * HUB_R;
    const hubId = `hub:${group}`;
    nodes.push({
      id: hubId,
      kind: "hub",
      group,
      x: hubX,
      y: hubY,
      w: NODE.hub.w,
      h: NODE.hub.h,
    });
    edges.push({ id: `e:entity:${group}`, source: "entity", target: hubId, arrow: false });

    const hits = hitsByGroup.get(group) ?? [];
    hits.forEach((hit, hitIndex) => {
      const row = Math.floor(hitIndex / 2);
      const col = hitIndex % 2;
      const rowCount = Math.min(2, hits.length - row * 2);
      const along = HIT_ALONG + row * HIT_ROW;
      const side = rowCount === 1 ? 0 : (col === 0 ? -1 : 1) * HIT_SIDE;
      nodes.push({
        id: `hit:${hit.id}`,
        kind: "hit",
        group,
        hitId: hit.id,
        x: hubX + ux * along + px * side,
        y: hubY + uy * along + py * side,
        w: NODE.hit.w,
        h: NODE.hit.h,
      });
      edges.push({
        id: `e:hub:${hit.id}`,
        source: hubId,
        target: `hit:${hit.id}`,
        arrow: false,
      });
    });

    const walletIds = [...owner.entries()]
      .filter(([, meta]) => meta.group === group)
      .map(([id]) => id)
      .sort((a, b) => a.localeCompare(b));
    if (walletIds.length === 0) return;

    const rows = Math.ceil(hits.length / 2);
    const lastAlong = hits.length === 0 ? 0 : HIT_ALONG + (rows - 1) * HIT_ROW;
    const baseR = HUB_R + lastAlong + NODE.hit.h / 2 + WALLET_GAP;
    const slot = Math.max(...walletIds.map((id) => input.walletWidth(id))) + 12;
    const halfSpread = ((walletIds.length - 1) / 2) * slot;
    const neededR = halfSpread <= 0 ? 0 : halfSpread / Math.tan((22 * Math.PI) / 180);
    const radius = Math.max(baseR, neededR);

    walletIds.forEach((walletId, walletIndex) => {
      const side = (walletIndex - (walletIds.length - 1) / 2) * slot;
      nodes.push({
        id: `wallet:${walletId}`,
        kind: "wallet",
        group,
        walletId,
        x: ux * radius + px * side,
        y: uy * radius + py * side,
        w: input.walletWidth(walletId),
        h: NODE.walletH,
      });
    });
  });

  for (const hit of input.hits) {
    if (!active.has(hit.group)) continue;
    for (const walletId of hit.wallets) {
      if (!nodes.some((node) => node.id === `wallet:${walletId}`)) continue;
      edges.push({
        id: `e:hit:${hit.id}:${walletId}`,
        source: `hit:${hit.id}`,
        target: `wallet:${walletId}`,
        arrow: true,
      });
    }
  }

  pushApart(nodes);

  let minX = Infinity;
  let minY = Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x - node.w / 2);
    minY = Math.min(minY, node.y - node.h / 2);
  }
  const pad = 36;
  for (const node of nodes) {
    node.x += pad - minX;
    node.y += pad - minY;
  }

  return { nodes, edges };
}
