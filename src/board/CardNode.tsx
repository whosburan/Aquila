import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { CaseNode } from "@/contracts/types";
import { CHAIN_LABEL, shortAddress } from "./present";

export type CardFlowNode = Node<Record<string, unknown> & { node: CaseNode }, "card">;

const KIND_LABEL: Record<CaseNode["kind"], string> = {
  wallet: "Wallet",
  contract: "Contract",
  entity: "Entity",
  tx: "Transaction",
  article: "Article",
  post: "Post",
  note: "Notes",
};

function detail(node: CaseNode): string {
  if (node.address) return shortAddress(node.address);
  const outlet = node.meta?.outlet;
  if (typeof outlet === "string") return outlet;
  const handle = node.meta?.handle;
  if (typeof handle === "string") return handle;
  if (node.label) return node.label.category;
  return node.addedBy;
}

export function CardNode({ data, selected }: NodeProps<CardFlowNode>) {
  const { node } = data;
  const chain = node.chain ? CHAIN_LABEL[node.chain] : null;
  const verified = node.meta?.verified;
  const txCount = node.meta?.txCount;

  return (
    <article className="aquila-card aquila-card-in" data-selected={selected ? "true" : "false"}>
      <Handle type="target" position={Position.Left} />
      <header className="aquila-card-kicker">
        <span>{KIND_LABEL[node.kind]}</span>
        {chain ? <span>{chain}</span> : null}
        {node.pinned ? <span>pinned</span> : null}
      </header>
      <h2>{node.title}</h2>
      <p>{detail(node)}</p>
      <footer>
        {node.label ? <span className="aquila-badge">{node.label.category}</span> : <span>{node.addedBy}</span>}
        {typeof txCount === "number" ? <span>{txCount} tx</span> : null}
        {typeof verified === "boolean" ? <span>{verified ? "verified" : "unverified"}</span> : null}
      </footer>
      <Handle type="source" position={Position.Right} />
    </article>
  );
}
