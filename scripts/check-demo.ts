/** npm run demo:check. Reads the saved demo case only. No network, no paid APIs. */
import fs from "node:fs";
import type { Case } from "@/contracts/types";
import { checkCase, checkEvents } from "@/labels/check-case";

const CASE = "data/demo/case.json";
const EVENTS = "data/demo/events.jsonl";

const missing = [CASE, EVENTS].filter((file) => !fs.existsSync(file));
if (missing.length) {
  console.error(`missing ${missing.join(" and ")}. Run npm run demo:prefetch first.`);
  process.exit(1);
}

let demo: Case;
try {
  demo = JSON.parse(fs.readFileSync(CASE, "utf8")) as Case;
} catch {
  console.error(`${CASE} is not valid JSON`);
  process.exit(1);
}
const problems = checkCase(demo);
if (Array.isArray(demo?.nodes) && Array.isArray(demo?.edges))
  problems.push(...checkEvents(fs.readFileSync(EVENTS, "utf8"), demo));
if (problems.length) {
  console.error(`demo case has ${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`ok: ${demo.nodes.length} nodes, ${demo.edges.length} edges, every edge has a receipt`);
