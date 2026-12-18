"use client";

import type { Investigation, Wallet } from "@/investigate/types";
import { shortAddr } from "@/investigate/ui";

export function findWallet(wallets: Wallet[], ref: string): Wallet | undefined {
  const key = ref.trim().toLowerCase();
  if (!key) return undefined;
  return wallets.find((wallet) => wallet.id.toLowerCase() === key || wallet.address.toLowerCase() === key);
}

/** Stable wallet ids for map chips. Unknown refs stay as given. */
export function linkedWalletIds(wallets: Wallet[], refs: string[]): string[] {
  const ids: string[] = [];
  for (const ref of refs) {
    const id = findWallet(wallets, ref)?.id ?? ref.trim();
    if (!id || ids.includes(id)) continue;
    ids.push(id);
  }
  return ids;
}

/** Center label for the queried entity. A private person stays “named in source”. */
export function entityHeading(inv: Investigation): { title: string; address: string | null } {
  const wallet = findWallet(inv.wallets ?? [], inv.subjectWalletId);
  if (inv.queryKind === "wallet") {
    const address = (wallet?.address || inv.query).trim();
    const shown = address ? shortAddr(address) : "Wallet";
    const label = wallet?.label.trim() ?? "";
    const title = label && label.toLowerCase() !== "named in source" ? label : shown;
    return { title, address: title === shown ? null : shown };
  }
  const name = inv.subjectName.trim();
  if (name.toLowerCase() === "named in source" || !name) {
    if (inv.queryKind === "name") return { title: "named in source", address: null };
    return { title: inv.query.trim() || "Company", address: null };
  }
  return { title: name, address: null };
}
