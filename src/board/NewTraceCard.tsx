"use client";

/** Puts the cursor in the address field above. */
export function NewTraceCard({ inputId }: { inputId: string }) {
  return (
    <button
      type="button"
      className="tb-card tb-card-new"
      onClick={() => {
        const input = document.getElementById(inputId);
        if (!(input instanceof HTMLInputElement)) return;
        input.focus();
        input.select();
      }}
    >
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
        <path d="M14 5v18M5 14h18" />
      </svg>
      <strong>New trace</strong>
      <span>Start with any wallet address</span>
    </button>
  );
}
