import type { CaseView } from "@/board/caseState";
import type { AgentEvent, AgentName } from "@/contracts/types";

export interface Stage {
  id: string;
  label: string;
  state: "waiting" | "active" | "done";
}

export interface Progress {
  /** 0 to 1. Never goes back within a case. */
  share: number;
  stages: Stage[];
  elapsedMs: number;
  /** True when this is a later round, started by an instruction. */
  followUp: boolean;
  /** Agents still at work, each with the last thing they said. */
  working: AgentEvent[];
}

/**
 * The five parts of a case and how long each usually takes, as a share of the whole. `ends` are the
 * events that finish a part. Between them the bar creeps on with time, because a search gives no
 * measure of how far along it is.
 */
const STAGES: { id: string; label: string; agents: AgentName[]; ends: string[]; weight: number; usualMs: number }[] = [
  { id: "trace", label: "Follow the money", agents: ["tracer"], ends: ["trace", "skip"], weight: 0.42, usualMs: 25_000 },
  { id: "names", label: "Name the addresses", agents: ["labeler"], ends: ["label", "skip"], weight: 0.05, usualMs: 2_000 },
  { id: "sources", label: "Search and check sources", agents: ["osint"], ends: ["done", "skip"], weight: 0.28, usualMs: 25_000 },
  { id: "notes", label: "Write the notes", agents: ["analyst"], ends: ["notes", "skip"], weight: 0.2, usualMs: 18_000 },
  { id: "check", label: "Check every link", agents: ["fact-checker"], ends: ["verdict"], weight: 0.05, usualMs: 2_000 },
];

/** Written when someone confirms or hides something. Not the work of an agent. */
const BY_HAND = new Set(["confirm", "reject", "hide", "pin"]);

const at = (event: AgentEvent) => Date.parse(event.at);

export function progressOf(view: Pick<CaseView, "log" | "status">, now: number): Progress {
  const work = view.log.filter((event) => !(event.agent === "orchestrator" && BY_HAND.has(event.action)));
  const asked = work.findLastIndex((event) => event.action === "instruction");
  const log = asked > 0 ? work.slice(asked) : work;
  const finished = view.status === "done" || view.status === "error";
  const start = log.length > 0 ? at(log[0]) : now;
  const last = log.length > 0 ? at(log[log.length - 1]) : now;
  // The server's clock may run ahead of this computer's.
  const clock = finished ? last : Math.max(now, last);

  let share = 0;
  let before = true;
  const stages = STAGES.map((stage): Stage => {
    const own = log.filter((event) => stage.agents.includes(event.agent));
    const done = finished || own.some((event) => stage.ends.includes(event.action));
    // Notes start with a draft, but the part is under way only once the sources are in.
    const begun = own.find((event) => event.action !== "draft");
    const active = !done && (begun !== undefined || (before && log.length > 0));
    if (done) share += stage.weight;
    else if (active) {
      const measured = Math.max(0, ...own.map(({ progress }) => (progress && progress.total > 0 ? progress.done / progress.total : 0)));
      const waited = 1 - Math.exp(-(clock - (begun ? at(begun) : last)) / stage.usualMs);
      share += stage.weight * 0.92 * Math.max(measured * 0.85, waited);
    }
    if (!done) before = false;
    return { id: stage.id, label: stage.label, state: done ? "done" : active ? "active" : "waiting" };
  });

  const latest = new Map<AgentName, AgentEvent>();
  for (const event of log) latest.set(event.agent, event);
  return {
    share: finished ? 1 : Math.min(0.98, share),
    stages,
    elapsedMs: Math.max(0, clock - start),
    followUp: asked > 0,
    working: finished ? [] : [...latest.values()].filter((event) => event.busy),
  };
}

export function clockText(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
