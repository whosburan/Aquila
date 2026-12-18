"use client";

import Link from "next/link";
import { useSavedTraces } from "./savedTraces";
import { shortAddr } from "./ui";

function when(at: number): string {
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return today
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Finished traces in the sidebar, to come back to. */
export function SavedTraces({ current }: { current?: string }) {
  const traces = useSavedTraces();
  if (traces.length === 0) return null;
  return (
    <section className="st" aria-labelledby="saved-traces">
      <h2 id="saved-traces">Your traces</h2>
      <ul>
        {traces.map((trace) => (
          <li key={trace.id}>
            <Link href={`/app/case/${encodeURIComponent(trace.id)}`} aria-current={trace.id === current ? "page" : undefined}>
              <code>{shortAddr(trace.address)}</code>
              <span>
                <em>{trace.name || "Unlabeled wallet"}</em>
                <time dateTime={new Date(trace.at).toISOString()}>{when(trace.at)}</time>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
