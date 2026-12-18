/**
 * npm run demo:prefetch             run the demo seed once, live, and save it for offline replay
 * npm run demo:prefetch -- --force  save it even if the checks fail
 * This calls Blockscout, Etherscan and the paid xAI API.
 */
import fs from "node:fs";
import type { SsePayload } from "@/contracts/events";
import { caseSchema } from "@/contracts/schemas";
import type { Case, CaseSeed } from "@/contracts/types";
import { checkCase, checkEvents } from "@/labels/check-case";

interface CaseStore {
  createCase(seed: CaseSeed): Case | Promise<Case>;
  getCase(id: string): Case | null | Promise<Case | null>;
  listEvents(id: string): SsePayload[] | Promise<SsePayload[]>;
}

async function main() {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  const { address, chains, depth } = JSON.parse(fs.readFileSync("data/demo/seed.json", "utf8"));
  const seed = caseSchema.shape.seed.parse({ address, chains, depth });

  const store = (await import("@/db/cases")) as unknown as CaseStore;
  const { runCase } = await import("@/agents/orchestrator");
  if (typeof store.listEvents !== "function")
    throw new Error("src/db/cases.ts does not export listEvents yet (agents lane)");

  const { id } = await store.createCase(seed);
  console.log(`running ${address} on ${chains.join(", ")} as case ${id}`);
  const started = Date.now();
  await runCase(seed, id);
  const result = await store.getCase(id);
  if (!result) throw new Error(`case ${id} was not stored`);

  // The app serves this copy under the fixed id "demo".
  const demo: Case = { ...result, id: "demo" };
  const jsonl =
    (await store.listEvents(id))
      .map((p) => (p.event === "case.done" ? { ...p, data: { ...p.data, caseId: "demo" } } : p))
      .map((p) => JSON.stringify(p))
      .join("\n") + "\n";
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`${demo.nodes.length} nodes, ${demo.edges.length} edges, ${demo.apiCalls ?? "?"} API calls, ${seconds}s`);

  const problems = [...checkCase(demo), ...checkEvents(jsonl, demo)];
  if (problems.length) console.error(`problems:\n- ${problems.join("\n- ")}`);
  if (problems.length && !process.argv.includes("--force")) {
    console.error("not saved, so the last good demo case is untouched. Use --force to save it anyway.");
    process.exit(1);
  }
  fs.writeFileSync("data/demo/case.json", JSON.stringify(demo, null, 2) + "\n");
  fs.writeFileSync("data/demo/events.jsonl", jsonl);
  console.log("saved data/demo/case.json and data/demo/events.jsonl");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
