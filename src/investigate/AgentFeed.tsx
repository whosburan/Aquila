"use client";

import { Fragment, useEffect, useRef } from "react";
import { explorerTx, type CaseView } from "@/board/caseState";
import type { AgentEvent, AgentName } from "@/contracts/types";
import { Instruct } from "./Instruct";
import { clockText, type Progress } from "./progress";
import { useSelection } from "./selection";
import type { Wallet } from "./types";

const AGENTS: Record<AgentName, { name: string; mark: string; job: string }> = {
  orchestrator: { name: "Aquila", mark: "A", job: "runs the case" },
  tracer: { name: "Tracer", mark: "T", job: "reading transfers" },
  "bridge-hunter": { name: "Bridge hunter", mark: "B", job: "following the money across chains" },
  labeler: { name: "Labeler", mark: "L", job: "looking up names" },
  osint: { name: "Research", mark: "R", job: "searching and checking sources" },
  analyst: { name: "Analyst", mark: "N", job: "writing the notes" },
  "fact-checker": { name: "Fact-checker", mark: "F", job: "checking receipts" },
};

const SHORT = /((?:0x|bc1)[0-9a-z]{1,6}…[0-9a-z]{4})/gi;

/** A shortened address in a message opens that wallet on the map. */
function Message({ text, wallets, onWallet }: { text: string; wallets: Wallet[]; onWallet: (id: string) => void }) {
  return text.split(SHORT).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
    const [head, tail] = part.toLowerCase().split("…");
    const wallet = wallets.find(({ address }) => address.toLowerCase().startsWith(head) && address.toLowerCase().endsWith(tail));
    if (!wallet) return <code key={index}>{part}</code>;
    return (
      <button key={index} type="button" className="fd-addr" title={wallet.label} onClick={() => onWallet(wallet.id)}>
        {part}
      </button>
    );
  });
}

/** The transactions and pages an answer rests on. */
function Receipts({ refs, view }: { refs: string[]; view: CaseView }) {
  return (
    <p className="fd-refs">
      {refs.map((ref) => {
        const tx = ref.startsWith("0x");
        const edge = tx ? view.edges.find((item) => item.evidence.some((evidence) => evidence.ref === ref)) : undefined;
        const chain = view.nodes.find((node) => node.id === edge?.from)?.chain;
        return (
          <a key={ref} href={tx ? explorerTx(chain, ref) : ref} target="_blank" rel="noopener noreferrer">
            {tx ? `${ref.slice(0, 6)}…${ref.slice(-4)}` : new URL(ref).hostname.replace(/^www\./, "")}
          </a>
        );
      })}
    </p>
  );
}

/** What every agent is doing, as it happens. Reads like a chat, newest at the bottom. */
export function AgentFeed({
  view,
  progress,
  wallets,
  onContinue,
}: {
  view: CaseView;
  progress: Progress;
  wallets: Wallet[];
  onContinue: (caseId: string) => void;
}) {
  const { setSel } = useSelection();
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const ran = useRef(false);
  const live = view.status === "live" || view.status === "loading";
  const { log } = view;

  useEffect(() => {
    // Stay at the newest message, unless the reader has scrolled up.
    // The last messages arrive together with the end of a round, so they count too.
    if (live) ran.current = true;
    if (ran.current && follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [live, log.length, progress.working.length]);

  // Times count from the start of each round.
  const groups: { events: AgentEvent[]; own: boolean; start: number }[] = [];
  let start = log.length > 0 ? Date.parse(log[0].at) : 0;
  for (const event of log) {
    if (!event.detail) continue;
    const own = event.action === "instruction";
    if (own) start = Date.parse(event.at);
    const group = groups.at(-1);
    if (group && !own && !group.own && group.events[0].agent === event.agent) group.events.push(event);
    else groups.push({ events: [event], own, start });
  }

  return (
    <aside className="fd" aria-label="Agent activity">
      <header className="fd-head">
        <h2>Agents</h2>
        <span className={live ? "fd-state is-live" : "fd-state"}>
          {live ? `${progress.working.length || 1} working` : view.status === "error" ? "Stopped" : "Finished"}
        </span>
      </header>
      <div
        ref={box}
        className="fd-list"
        role="log"
        aria-live="polite"
        tabIndex={0}
        onScroll={(event) => {
          const el = event.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {groups.map(({ events, own, start: from }, index) =>
          own ? (
            <article key={`${events[0].at}-${index}`} className="fd-own">
              <p className="fd-who">You</p>
              <p className="fd-text">{events[0].detail}</p>
            </article>
          ) : (
            <article key={`${events[0].at}-${index}`} className="fd-group" data-agent={events[0].agent}>
              <span className="fd-mark" aria-hidden="true">
                {AGENTS[events[0].agent].mark}
              </span>
              <div>
                <p className="fd-who">
                  {AGENTS[events[0].agent].name}
                  <time dateTime={events[0].at}>{clockText(Date.parse(events[0].at) - from)}</time>
                </p>
                {events.map((event, line) => (
                  <Fragment key={`${event.at}-${line}`}>
                    <p className={event.action === "error" ? "fd-text is-error" : event.action === "answer" ? "fd-text is-answer" : "fd-text"}>
                      <Message text={event.detail!} wallets={wallets} onWallet={(id) => setSel({ kind: "wallet", id })} />
                    </p>
                    {event.refs?.length ? <Receipts refs={event.refs} view={view} /> : null}
                  </Fragment>
                ))}
              </div>
            </article>
          ),
        )}
        {live
          ? (progress.working.length > 0 ? progress.working.map((event) => event.agent) : (["orchestrator"] as AgentName[])).map((agent) => (
              <p key={agent} className="fd-typing" data-agent={agent}>
                <span className="fd-mark" aria-hidden="true">
                  {AGENTS[agent].mark}
                </span>
                <span>
                  {AGENTS[agent].name} is {agent === "orchestrator" ? "getting started" : AGENTS[agent].job}
                  <i aria-hidden="true">
                    <b />
                    <b />
                    <b />
                  </i>
                </span>
              </p>
            ))
          : null}
      </div>
      <Instruct caseId={view.id} busy={live} wallets={wallets} onContinue={onContinue} />
    </aside>
  );
}
