"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

function caseIdFrom(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const body = data as { caseId?: unknown; id?: unknown };
  if (typeof body.caseId === "string" && body.caseId.length > 0) return body.caseId;
  if (typeof body.id === "string" && body.id.length > 0) return body.id;
  return null;
}

export function TraceForm() {
  const router = useRouter();
  const [address, setAddress] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = address.trim();
    if (!value || pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: value,
          chains: ["ethereum", "arbitrum", "base"],
          depth: 2,
        }),
      });
      if (!response.ok) {
        router.push("/app/case/mock");
        return;
      }
      const caseId = caseIdFrom(await response.json());
      router.push(caseId ? `/app/case/${encodeURIComponent(caseId)}` : "/app/case/mock");
    } catch {
      router.push("/app/case/mock");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="aq-trace" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor="trace-query">
        Wallet address, ENS name or person
      </label>
      <input
        id="trace-query"
        name="address"
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        placeholder="Trace a wallet or name"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        required
      />
      <button type="submit" disabled={pending}>
        Trace →
      </button>
    </form>
  );
}
