"use client";

import { createContext, useContext, type ReactNode } from "react";

export type Decision = "confirm" | "reject";

type ReviewApi = { review: (edgeId: string, decision: Decision) => void; busy: string | null; message: string | null };

const ReviewContext = createContext<ReviewApi | null>(null);

export function ReviewProvider({ value, children }: { value: ReviewApi; children: ReactNode }) {
  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>;
}

const STATUS = { proposed: "Not reviewed yet", confirmed: "Confirmed by you", rejected: "Rejected", downgraded: "Marked as weak" };

/** The investigator has the last word on every link. Rejecting one takes it off the board and out of the report. */
export function ReviewButtons({ id, status = "proposed" }: { id: string; status?: keyof typeof STATUS }) {
  const api = useContext(ReviewContext);
  if (!api) return null;
  return (
    <div className="rv">
      <p className="rv-status">{STATUS[status]}</p>
      <div className="rv-row">
        <button type="button" disabled={api.busy === id || status === "confirmed"} onClick={() => api.review(id, "confirm")}>
          Confirm
        </button>
        <button type="button" disabled={api.busy === id} onClick={() => api.review(id, "reject")}>
          Reject
        </button>
      </div>
      {api.message ? (
        <p className="rv-message" role="status">
          {api.message}
        </p>
      ) : null}
    </div>
  );
}
