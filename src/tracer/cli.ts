import type { Chain } from "@/contracts/types";
import { trace } from "@/tracer/trace";

const CHAINS = new Set<Chain>(["ethereum", "arbitrum", "base"]);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function parseTraceArgs(argv: string[]): { address: string; chain: Chain; depth: number } | null {
  const address = argv[0];
  const chain = argv[1];
  if (!address || !chain || !ADDRESS.test(address) || !CHAINS.has(chain as Chain)) return null;
  const depth = argv[2] === undefined ? 2 : Number(argv[2]);
  if (!Number.isInteger(depth) || depth < 0 || depth > 2) return null;
  return { address, chain: chain as Chain, depth };
}

async function main(): Promise<void> {
  const parsed = parseTraceArgs(process.argv.slice(2));
  if (!parsed) {
    console.error("usage: tsx src/tracer/cli.ts <address> <chain>");
    process.exit(1);
  }
  const result = await trace({
    address: parsed.address,
    chains: [parsed.chain],
    depth: parsed.depth,
  });
  console.log(JSON.stringify(result, null, 2));
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("cli.ts") || entry.endsWith("cli.js")) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
