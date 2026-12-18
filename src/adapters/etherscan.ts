import type { ContractSourceResult, ToolInput } from "@/contracts/tools";
import { CHAIN_IDS } from "@/contracts/types";
import { fetchCached } from "@/db/cache";
import { budgetLeft, noteNetwork, type AdapterDeps } from "@/adapters/deps";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function etherscanSourceUrl(chain: ToolInput["chain"], address: string, apiKey: string): string {
  const params = new URLSearchParams({
    chainid: String(CHAIN_IDS[chain]),
    module: "contract",
    action: "getsourcecode",
    address: address.toLowerCase(),
    apikey: apiKey,
  });
  return `https://api.etherscan.io/v2/api?${params.toString()}`;
}

export async function getContractSource(
  input: ToolInput,
  deps?: AdapterDeps,
): Promise<ContractSourceResult> {
  const address = input.address.toLowerCase();
  if (!ADDRESS.test(address)) return { verified: false };

  const apiKey = deps?.apiKey ?? process.env.ETHERSCAN_API_KEY ?? "";
  const url = etherscanSourceUrl(input.chain, address, apiKey);

  try {
    const result = await fetchCached(
      url,
      { headers: { accept: "application/json" } },
      {
        fetchImpl: deps?.fetchImpl,
        now: deps?.now,
        allowNetwork: () => budgetLeft(deps),
      },
    );
    if (result.blocked) return { verified: false };
    if (result.network) noteNetwork(deps);
    if (result.status !== 200) return { verified: false };
    return parseSource(result.body);
  } catch {
    noteNetwork(deps);
    return { verified: false };
  }
}

function parseSource(body: string): ContractSourceResult {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return { verified: false };
  }
  if (!json || typeof json !== "object") return { verified: false };
  const record = json as { status?: unknown; result?: unknown };
  if (record.status === "0" || record.status === 0) return { verified: false };
  if (!Array.isArray(record.result) || !record.result[0] || typeof record.result[0] !== "object") {
    return { verified: false };
  }
  const row = record.result[0] as { ContractName?: unknown; SourceCode?: unknown };
  const name = typeof row.ContractName === "string" ? row.ContractName.trim() : "";
  const source = typeof row.SourceCode === "string" ? row.SourceCode.trim() : "";
  if (!name || !source) return { verified: false };
  return { verified: true, name };
}
