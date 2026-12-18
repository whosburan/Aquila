"use client";

import { useEffect, useState } from "react";
import type { CaseView } from "@/board/caseState";
import { clockText, progressOf, type Progress, type Stage } from "./progress";

/** Recalculated twice a second while agents work, so the bar and clock keep moving between their reports. */
export function useProgress(view: CaseView, recorded: boolean): Progress {
  const running = view.status === "live" || view.status === "loading";
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running || recorded) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [running, recorded]);
  // A recording runs on the time of the original trace.
  return progressOf(view, recorded ? 0 : now);
}

function StageMark({ state }: { state: Stage["state"] }) {
  return (
    <svg className={`pg-mark is-${state}`} width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7.5" />
      {state === "done" ? <path d="M5.6 9.3 8 11.6l4.4-5" /> : null}
    </svg>
  );
}

export function ProgressCard({
  view,
  progress,
  recorded,
  onSkip,
}: {
  view: CaseView;
  progress: Progress;
  recorded: boolean;
  onSkip?: () => void;
}) {
  if (view.status === "error")
    return (
      <p className="inv-live is-error" role="alert">
        {view.error ?? "This case stopped with an error."}
      </p>
    );
  if (view.status === "done")
    return progress.elapsedMs > 0 ? (
      <p className="pg-finished">
        <StageMark state="done" />
        {progress.followUp ? "Follow-up finished" : "Finished"} in {clockText(progress.elapsedMs)}
      </p>
    ) : null;

  const percent = Math.round(progress.share * 100);
  const active = progress.stages.filter((stage) => stage.state === "active").map((stage) => stage.label.toLowerCase());
  return (
    <section className="pg" aria-label="Progress">
      <div className="pg-head">
        <p>
          <strong>{recorded ? "Replaying a real trace" : progress.followUp ? "Agents are working on your instruction" : "Agents are working on this case"}</strong>
          <span>{recorded ? "Recorded earlier, sped up" : progress.followUp
                ? "Usually takes about a minute. The case stays open while it runs."
                : "Usually takes 1 to 1½ minutes. You can look around while it runs."}</span>
        </p>
        <time className="pg-clock" aria-label={`${clockText(progress.elapsedMs)} so far`}>
          {clockText(progress.elapsedMs)}
        </time>
        {onSkip ? (
          <button type="button" onClick={onSkip}>
            Skip to the result
          </button>
        ) : null}
      </div>
      <div
        className="pg-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={active.length > 0 ? `About ${percent}%, now: ${active.join(" and ")}` : `About ${percent}%`}
      >
        <span style={{ width: `${Math.max(2, progress.share * 100)}%` }} />
      </div>
      <ol className="pg-stages">
        {progress.stages.map((stage) => (
          <li key={stage.id} className={`is-${stage.state}`}>
            <StageMark state={stage.state} />
            {stage.label}
            <span className="sr-only">{stage.state === "done" ? ", done" : stage.state === "active" ? ", in progress" : ", waiting"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
