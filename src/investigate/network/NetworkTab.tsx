"use client";

import { useMemo, useState } from "react";
import type { Investigation } from "@/investigate/types";
import HitDetail from "./HitDetail";
import HitList from "./HitList";
import NetworkMap from "./NetworkMap";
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
          <p className="aq-kicker">Entity</p>
          <div className="aq-net-id">
            <h2 className="aq-net-title">{heading.title}</h2>
            <span className="aq-kind">{QUERY_KIND_LABEL[inv.queryKind]}</span>
            <span className="aq-hit-count">{countText}</span>
          </div>
          {addressLine ? <p className="aq-addr-line">{addressLine}</p> : null}
        </div>
        <span className="aq-tip">
          <button type="button" className="aq-search" disabled aria-describedby="net-search-tip">
            Search the web
          </button>
          <span id="net-search-tip" role="tooltip" className="aq-tip-bubble">
            Live search is off in demo
          </span>
        </span>
      </header>

      <div className="aq-filters">
        <label className="aq-slider" htmlFor="net-min-confidence">
          <span className="aq-kicker">Minimum confidence</span>
          <input
            id="net-min-confidence"
            className="aq-range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={minConf}
            onChange={(event) => setMinConf(Number(event.target.value))}
            aria-valuetext={`${minConf} percent`}
          />
          <span className="aq-slider-value">{minConf}%</span>
        </label>
        <div className="aq-chips" role="group" aria-label="Filter by source group">
          <button type="button" className={allOn ? "aq-chip is-on" : "aq-chip"} aria-pressed={allOn} onClick={() => setGroups([...NET_GROUPS])}>
            All
          </button>
          {NET_GROUPS.map((group) => {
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
        <section className="aq-net-map" aria-label="Public network map">
          <p className="sr-only">
            Mind map of public web hits. The queried entity is in the center, source groups around it, and each hit points to related wallets.
          </p>
          <NetworkMap inv={inv} hits={filtered} groups={groups} />
        </section>
        <HitDetail inv={inv} visibleIds={visibleIds} />
      </div>

      <HitList hits={filtered} total={total} queryKind={inv.queryKind} />
    </div>
  );
}
