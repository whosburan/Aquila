"use client";

import type { JSX } from "react";

import { EmptyState } from "../ui";
import { StanceTag } from "./bits";
import { formatReach, type AccountRollup } from "./model";

export function TopAccounts({
  accounts,
  activeHandle,
  onToggleHandle,
}: {
  accounts: AccountRollup[];
  activeHandle: string | null;
  onToggleHandle: (handleKey: string) => void;
}): JSX.Element {
  return (
    <div className="soc-table-frame">
      <div className="soc-table-scroll">
        <table className="soc-table">
          <caption>
            Top accounts
            <span className="soc-count">{accounts.length}</span>
          </caption>
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col" className="soc-num">
                Posts
              </th>
              <th scope="col" className="soc-num">
                Reach
              </th>
              <th scope="col">Stance</th>
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <EmptyState text="No public mentions found." />
                </td>
              </tr>
            ) : (
              accounts.map((account) => {
                const on = activeHandle === account.key;
                return (
                  <tr key={account.key} className={on ? "is-on" : undefined}>
                    <td>
                      <button
                        type="button"
                        className="soc-account-btn"
                        aria-pressed={on}
                        onClick={() => onToggleHandle(account.key)}
                      >
                        {account.handle}
                      </button>
                    </td>
                    <td className="soc-num">{account.posts}</td>
                    <td className="soc-num">{formatReach(account.reach)}</td>
                    <td>
                      <StanceTag stance={account.stance} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
