"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Chain } from "@/contracts/types";

/** Kept in memory for this tab only. Reloading the page forgets it. */
let credentials: { user: string; password: string } | null = null;

const CHAINS: Chain[] = ["ethereum", "arbitrum"];

type Posted = { caseId: string } | { needsLogin: true } | { error: string };

/** Work that spends paid credit sits behind a password. Sends it once the person has signed in. */
export async function postWithLogin(path: string, payload: unknown): Promise<Posted> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (credentials) headers.Authorization = `Basic ${btoa(`${credentials.user}:${credentials.password}`)}`;
  try {
    const response = await fetch(path, {
      method: "POST",
      headers,
      // Without this the browser opens its own password prompt on top of ours.
      credentials: "omit",
      body: JSON.stringify(payload),
    });
    if (response.status === 401) return { needsLogin: true };
    const body = (await response.json().catch(() => ({}))) as { caseId?: unknown; error?: unknown };
    if (response.ok && typeof body.caseId === "string") return { caseId: body.caseId };
    return { error: typeof body.error === "string" ? body.error : `That could not start (${response.status}).` };
  } catch {
    return { error: "The server can't be reached. Check your connection and try again." };
  }
}

/** Our own sign-in box. `retry` runs again what was refused, now with the login. */
export function useLogin(title: string, button: string, pending: boolean, retry: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [refused, setRefused] = useState(false);

  function onLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    credentials = { user: String(form.get("user") ?? "").trim(), password: String(form.get("password") ?? "") };
    retry();
  }

  return {
    ask() {
      setRefused(credentials !== null);
      credentials = null;
      if (!dialog.current?.open) dialog.current?.showModal();
    },
    close: () => dialog.current?.close(),
    box: (
      <dialog ref={dialog} className="tb-dialog" aria-labelledby={`${id}-login`}>
        <form onSubmit={onLogin}>
          <h2 id={`${id}-login`}>{title}</h2>
          <p>The agents use paid data, so new work needs a login. Watching the demo case is open to everyone.</p>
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
              {pending ? "Starting…" : button}
            </button>
          </div>
        </form>
      </dialog>
    ),
  };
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
  const [address, setAddress] = useState(defaultValue);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const login = useLogin("Sign in to start a trace", "Sign in and trace", pending, () => void run());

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
    const started = await postWithLogin("/api/cases", { address: value, chains: CHAINS, depth: 2 });
    setPending(false);
    if ("caseId" in started) {
      login.close();
      router.push(`/app/case/${encodeURIComponent(started.caseId)}`);
    } else if ("needsLogin" in started) {
      login.ask();
    } else {
      login.close();
      setMessage(started.error);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) void run();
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
      {login.box}
    </div>
  );
}
