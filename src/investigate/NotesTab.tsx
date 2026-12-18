"use client";

import type { CaseView } from "@/board/caseState";
import type { Evidence } from "@/contracts/types";
import { formatDate, hostFromUrl } from "./network/groups";

const AGENT: Record<string, string> = {
  orchestrator: "Case",
  tracer: "Tracer",
  "bridge-hunter": "Bridge hunter",
  labeler: "Labeler",
  osint: "Research",
  analyst: "Analyst",
  "fact-checker": "Fact-checker",
};

const short = (value: string) => (value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value);

function Receipt({ item }: { item: Evidence }) {
  const href = item.type === "tx" ? `https://blockscan.com/tx/${item.ref}` : item.ref;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={item.quote ? `“${item.quote}”` : undefined}>
      {item.type === "tx" ? short(item.ref) : hostFromUrl(item.ref)}
    </a>
  );
}

export default function NotesTab({ view }: { view: CaseView }) {
  const { notes, log } = view;
  return (
    <div className="nt">
      <div className="nt-main">
        {notes ? (
          <>
            {notes.timeline.length > 0 ? (
              <section>
                <h2>What happened</h2>
                <ol className="nt-timeline">
                  {[...notes.timeline]
                    .sort((a, b) => a.time.localeCompare(b.time))
                    .map((entry, index) => (
                      <li key={`${entry.time}-${index}`}>
                        <time dateTime={entry.time}>{formatDate(entry.time) ?? "Undated"}</time>
                        <div>
                          <p>{entry.event}</p>
                          <p className="nt-receipts">
                            {entry.evidence.slice(0, 3).map((item) => (
                              <Receipt key={item.ref} item={item} />
                            ))}
                          </p>
                        </div>
                      </li>
                    ))}
                </ol>
              </section>
            ) : null}
            {notes.patterns.length > 0 ? (
              <section>
                <h2>Patterns</h2>
                <ul className="nt-list">
                  {notes.patterns.map((pattern) => (
                    <li key={pattern.name}>
                      <p>{pattern.name}</p>
                      <p className="nt-receipts">
                        {pattern.evidence.slice(0, 3).map((item) => (
                          <Receipt key={item.ref} item={item} />
                        ))}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {notes.openQuestions.length > 0 ? (
              <section>
                <h2>Still open</h2>
                <ul className="nt-list">
                  {notes.openQuestions.map((question) => (
                    <li key={question}>
                      <p>{question}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : (
          <p className="nt-empty">
            {view.status === "done" || view.status === "error"
              ? "This case has no notes, because nothing was found to write about."
              : "The notes are written once the trace and the research are finished."}
          </p>
        )}
      </div>
      <section className="nt-log" aria-label="Agent activity">
        <h2>Agent activity</h2>
        <ol>
          {log.map((entry, index) => (
            <li key={`${entry.at}-${index}`} className={entry.action === "error" ? "is-error" : undefined}>
              <time dateTime={entry.at}>{entry.at.slice(11, 19)}</time>
              <span>{AGENT[entry.agent] ?? entry.agent}</span>
              <p>{entry.detail ?? entry.action}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
