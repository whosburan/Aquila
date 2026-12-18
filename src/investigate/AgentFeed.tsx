"use client";

import { Fragment, useEffect, useRef } from "react";
import type { CaseView } from "@/board/caseState";
import type { AgentEvent, AgentName } from "@/contracts/types";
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

/** What every agent is doing, as it happens. Reads like a chat, newest at the bottom. */
export function AgentFeed({ view, progress, wallets }: { view: CaseView; progress: Progress; wallets: Wallet[] }) {
  const { setSel } = useSelection();
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const live = view.status === "live" || view.status === "loading";
  const { log } = view;
  const start = log.length > 0 ? Date.parse(log[0].at) : 0;

  useEffect(() => {
    // Stay at the newest message, unless the reader has scrolled up.
    if (live && follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [live, log.length, progress.working.length]);

  const groups: AgentEvent[][] = [];
  for (const event of log) {
    if (!event.detail) continue;
    const group = groups.at(-1);
    if (group && group[0].agent === event.agent) group.push(event);
    else groups.push([event]);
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
        {groups.map((group, index) => (
          <article key={`${group[0].at}-${index}`} className="fd-group" data-agent={group[0].agent}>
            <span className="fd-mark" aria-hidden="true">
              {AGENTS[group[0].agent].mark}
            </span>
            <div>
              <p className="fd-who">
                {AGENTS[group[0].agent].name}
                <time dateTime={group[0].at}>{clockText(Date.parse(group[0].at) - start)}</time>
              </p>
              {group.map((event, line) => (
                <p key={`${event.at}-${line}`} className={event.action === "error" ? "fd-text is-error" : "fd-text"}>
                  <Message text={event.detail!} wallets={wallets} onWallet={(id) => setSel({ kind: "wallet", id })} />
                </p>
              ))}
            </div>
          </article>
        ))}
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
    </aside>
  );
}
