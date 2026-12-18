import { getContractSource } from "@/adapters/etherscan";
import type { CaseNode } from "@/contracts/types";
import { LIMITS } from "@/contracts/types";
import { lookupLabel } from "@/labels/lookup";
import { isHttpsUrl } from "@/agents/text";

export async function labelNodes(
  nodes: CaseNode[],
  budget: { apiCalls: number },
): Promise<{ nodes: CaseNode[]; labeled: string[] }> {
  const labeled: string[] = [];
  const next: CaseNode[] = [];

  for (const node of nodes) {
    if (!node.address || !node.chain) {
      next.push(node);
      continue;
    }

    let updated = node;
    try {
      const label = lookupLabel({ chain: node.chain, address: node.address });
      if (label && label.name.trim() && isHttpsUrl(label.source)) {
        updated = {
          ...updated,
          title: label.name.trim(),
          label: { name: label.name.trim(), category: label.category, source: label.source },
          addedBy: "labeler",
        };
        labeled.push(label.name.trim());
      }
    } catch {
      // A missing label table is normal. The address stays unlabeled.
    }

    // Etherscan only adds a contract's name, so don't ask about wallets or addresses we can already name.
    if (updated.label || updated.kind !== "contract" || budget.apiCalls >= LIMITS.maxApiCalls) {
      next.push(updated);
      continue;
    }
    budget.apiCalls += 1;
    try {
      const source = await getContractSource({ chain: node.chain, address: node.address });
      const meta = { ...(updated.meta ?? {}), verified: source.verified };
      if (source.verified && source.name?.trim() && !updated.label) {
        updated = {
          ...updated,
          title: source.name.trim(),
          meta,
          addedBy: "labeler",
        };
      } else {
        updated = { ...updated, meta };
      }
    } catch {
      updated = { ...updated, meta: { ...(updated.meta ?? {}), verified: false } };
    }
    next.push(updated);
  }

  return { nodes: next, labeled };
}
