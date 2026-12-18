"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { postWithLogin, useLogin } from "@/board/startTrace";
import { useSelection } from "./selection";
import type { Wallet } from "./types";
import { shortAddr } from "./ui";

const MAX = 400;

/** Where the reader tells the agents what to do next, once a round is finished. */
export function Instruct({
  caseId,
  busy,
  wallets,
  onContinue,
}: {
  caseId: string;
  busy: boolean;
  wallets: Wallet[];
  onContinue: (caseId: string) => void;
}) {
  const { sel } = useSelection();
  const id = useId();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const login = useLogin("Sign in to instruct the agents", "Sign in and send", sending, () => void send(text));

  async function send(wanted: string) {
    const instruction = wanted.trim();
    if (instruction.length < 3 || sending || busy) return;
    setSending(true);
    setError(null);
    // Kept in the box until it is accepted, so a refused login loses nothing.
    setText(instruction);
    const posted = await postWithLogin(`/api/cases/${encodeURIComponent(caseId)}/continue`, { instruction });
    setSending(false);
    if ("needsLogin" in posted) return login.ask();
    login.close();
    if ("error" in posted) return setError(posted.error);
    setText("");
    onContinue(posted.caseId);
  }

  const picked = sel?.kind === "wallet" ? wallets.find((wallet) => wallet.id === sel.id && wallet.address.startsWith("0x")) : undefined;
  const ideas = [
    picked ? `Follow the money from ${shortAddr(picked.address)}` : "Follow the money one step further",
    "Search for more sources",
    "Explain this case in simple words",
  ];

  return (
    <div className="fd-ask">
      {busy ? null : (
        <div className="fd-ideas">
          {ideas.map((idea) => (
            <button key={idea} type="button" disabled={sending} onClick={() => void send(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <label className="sr-only" htmlFor={id}>
          Tell the agents what to do next
        </label>
        <textarea
          id={id}
          rows={2}
          maxLength={MAX}
          value={text}
          disabled={busy || sending}
          placeholder={busy ? "You can add instructions when the agents are done" : "Tell the agents what to do next"}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send(text);
          }}
        />
        <button type="submit" disabled={busy || sending || text.trim().length < 3}>
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
      {error ? (
        <p id={`${id}-error`} className="fd-ask-error" role="alert">
          {error}
        </p>
      ) : null}
      {login.box}
    </div>
  );
}
