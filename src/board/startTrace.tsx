"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Chain } from "@/contracts/types";

/** Kept in memory for this tab only. Reloading the page forgets it. */
let credentials: { user: string; password: string } | null = null;

const CHAINS: Chain[] = ["ethereum", "arbitrum"];

type Started = { id: string } | { needsLogin: true } | { error: string };

async function startTrace(address: string): Promise<Started> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (credentials) headers.Authorization = `Basic ${btoa(`${credentials.user}:${credentials.password}`)}`;
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers,
      // Without this the browser opens its own password prompt on top of ours.
      credentials: "omit",
      body: JSON.stringify({ address, chains: CHAINS, depth: 2 }),
    });
    if (response.status === 401) return { needsLogin: true };
    const body = (await response.json().catch(() => ({}))) as { caseId?: unknown; error?: unknown };
    if (response.ok && typeof body.caseId === "string") return { id: body.caseId };
    return { error: typeof body.error === "string" ? body.error : `The trace could not start (${response.status}).` };
  } catch {
    return { error: "The server can't be reached. Check your connection and try again." };
  }
}

export function TraceBox({
  variant,
  defaultValue = "",
  inputId,
}: {
  variant: "hero" | "bar" | "page";
  defaultValue?: string;
  inputId?: string;
}) {
  const router = useRouter();
  const fallbackId = useId();
  const id = inputId ?? fallbackId;
  const dialog = useRef<HTMLDialogElement>(null);
  const [address, setAddress] = useState(defaultValue);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (!message || variant !== "bar") return;
    const timer = window.setTimeout(() => setMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [message, variant]);

  async function run() {
    const value = address.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
      setMessage("Enter a full wallet address: 0x and 40 characters.");
      return;
    }
    setPending(true);
    setMessage(null);
    const started = await startTrace(value);
    setPending(false);
    if ("id" in started) {
      dialog.current?.close();
      router.push(`/app/case/${encodeURIComponent(started.id)}`);
    } else if ("needsLogin" in started) {
      setRefused(credentials !== null);
      credentials = null;
      if (!dialog.current?.open) dialog.current?.showModal();
    } else {
      dialog.current?.close();
      setMessage(started.error);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) void run();
  }

  function onLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    credentials = { user: String(form.get("user") ?? "").trim(), password: String(form.get("password") ?? "") };
    void run();
  }

  return (
    <div className={`tb tb-${variant}`}>
      <form className={variant === "hero" ? "aq-trace" : "tb-form"} onSubmit={onSubmit} role="search">
        <label className="sr-only" htmlFor={id}>
          Wallet address to trace
        </label>
        <input
          id={id}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder={variant === "bar" ? "Trace another wallet, 0x…" : "Paste a wallet address, 0x…"}
          aria-describedby={message ? `${id}-message` : undefined}
          aria-invalid={message ? true : undefined}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="submit" disabled={pending}>
          {pending ? "Starting…" : "Trace"}
        </button>
      </form>
      {message ? (
        <p id={`${id}-message`} className="tb-message" role="alert">
          {message}
        </p>
      ) : null}
      <dialog ref={dialog} className="tb-dialog" aria-labelledby={`${id}-login`}>
        <form onSubmit={onLogin}>
          <h2 id={`${id}-login`}>Sign in to start a trace</h2>
          <p>New traces use paid data, so they need a login. The demo case is open to everyone.</p>
          {refused ? (
            <p className="tb-refused" role="alert">
              That login was not accepted. Check it and try again.
            </p>
          ) : null}
          <label htmlFor={`${id}-user`}>User</label>
          <input id={`${id}-user`} name="user" autoComplete="username" autoCapitalize="off" required />
          <label htmlFor={`${id}-password`}>Password</label>
          <input id={`${id}-password`} name="password" type="password" autoComplete="current-password" required />
          <div className="tb-actions">
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="tb-primary" disabled={pending}>
              {pending ? "Starting…" : "Sign in and trace"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
