"use client";

import { useMemo, useState } from "react";
import type { Investigation } from "@/investigate/types";
import HitDetail from "./HitDetail";
import HitList from "./HitList";
import {
  GROUP_LABEL,
  NET_GROUPS,
  QUERY_KIND_LABEL,
  confidencePct,
  hitCountLabel,
  isNetGroup,
  type NetGroup,
} from "./groups";
import { entityHeading } from "./relate";
import "./network.css";

export default function NetworkTab({ inv }: { inv: Investigation }) {
  const [minConf, setMinConf] = useState(0);
  const [groups, setGroups] = useState<NetGroup[]>(() => [...NET_GROUPS]);
  const allow = useMemo(() => new Set<string>(groups), [groups]);

  const filtered = useMemo(
    () =>
      inv.network.filter(
        (hit) => allow.has(hit.group) && isNetGroup(hit.group) && confidencePct(hit.confidence) >= minConf,
      ),
    [inv.network, allow, minConf],
  );

  const visibleIds = useMemo(() => new Set(filtered.map((hit) => hit.id)), [filtered]);

  const counts = useMemo(() => {
    const tally = Object.fromEntries(NET_GROUPS.map((group) => [group, 0])) as Record<NetGroup, number>;
    for (const hit of inv.network) {
      if (!isNetGroup(hit.group)) continue;
      if (confidencePct(hit.confidence) >= minConf) tally[hit.group] += 1;
    }
    return tally;
  }, [inv.network, minConf]);

  const total = inv.network.length;
  const shown = filtered.length;
  const countText = shown === total ? hitCountLabel(total) : `${shown} of ${hitCountLabel(total)}`;
  const allOn = groups.length === NET_GROUPS.length;
  const filtersDirty = minConf > 0 || !allOn;
  const heading = entityHeading(inv);
  const addressLine = heading.address;

  function toggleGroup(group: NetGroup) {
    setGroups((current) => {
      const next = current.includes(group) ? current.filter((item) => item !== group) : [...current, group];
      return NET_GROUPS.filter((item) => next.includes(item));
    });
  }

  return (
    <div className="aq-net">
      <header className="aq-net-head">
        <div>
          <p className="aq-kicker">Public sources about</p>
          <div className="aq-net-id">
            <h2 className="aq-net-title">{heading.title}</h2>
            <span className="aq-kind">{QUERY_KIND_LABEL[inv.queryKind]}</span>
            <span className="aq-hit-count">{countText}</span>
          </div>
          {addressLine ? <p className="aq-addr-line">{addressLine}</p> : null}
        </div>
      </header>

      <div className="aq-filters">
        <button
          type="button"
          className={minConf > 0 ? "aq-chip is-on" : "aq-chip"}
          aria-pressed={minConf > 0}
          onClick={() => setMinConf((value) => (value > 0 ? 0 : 100))}
        >
          Confirmed sources only
        </button>
        <div className="aq-chips" role="group" aria-label="Filter by source group">
          <button type="button" className={allOn ? "aq-chip is-on" : "aq-chip"} aria-pressed={allOn} onClick={() => setGroups([...NET_GROUPS])}>
            All
          </button>
          {NET_GROUPS.filter((group) => inv.network.some((hit) => hit.group === group)).map((group) => {
            const on = groups.includes(group);
            return (
              <button
                key={group}
                type="button"
                className={on ? "aq-chip is-on" : "aq-chip"}
                aria-pressed={on}
                onClick={() => toggleGroup(group)}
              >
                {GROUP_LABEL[group]}
                <span className="aq-chip-count">{counts[group]}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="aq-reset"
          disabled={!filtersDirty}
          onClick={() => {
            setMinConf(0);
            setGroups([...NET_GROUPS]);
          }}
        >
          Reset
        </button>
      </div>

      <div className="aq-net-split">
        <HitList hits={filtered} total={total} queryKind={inv.queryKind} />
        <HitDetail inv={inv} visibleIds={visibleIds} />
      </div>

    </div>
  );
}
