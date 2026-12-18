"use client";

import type { NetworkHit } from "@/investigate/types";
import { useSelection } from "@/investigate/selection";
import { EmptyState, Panel, SourceLink } from "@/investigate/ui";
import {
  GROUP_LABEL,
  NET_GROUPS,
  confidencePct,
  emptyNetworkCopy,
  formatDate,
  hostFromUrl,
  redactPerson,
  type NetGroup,
} from "./groups";

export default function HitList({
  hits,
  total,
  queryKind,
}: {
  hits: NetworkHit[];
  total: number;
  queryKind: "wallet" | "name" | "company";
}) {
  const { sel, setSel } = useSelection();

  if (total === 0) {
    return (
      <section className="aq-hit-list" aria-label="Hits by source">
        <EmptyState text={emptyNetworkCopy(queryKind)} />
      </section>
    );
  }

  if (hits.length === 0) {
    return (
      <section className="aq-hit-list" aria-label="Hits by source">
        <EmptyState text="No hits match these filters." />
      </section>
    );
  }

  const groups = NET_GROUPS.filter((group) => hits.some((hit) => hit.group === group));

  return (
    <section className="aq-hit-list" aria-label="Hits by source">
      {groups.map((group) => (
        <GroupList
          key={group}
          group={group}
          hits={hits.filter((hit) => hit.group === group)}
          selectedId={sel?.kind === "hit" ? sel.id : null}
          onSelect={(id) => setSel({ kind: "hit", id })}
        />
      ))}
    </section>
  );
}

function GroupList({
  group,
  hits,
  selectedId,
  onSelect,
}: {
  group: NetGroup;
  hits: NetworkHit[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <Panel title={GROUP_LABEL[group]} count={hits.length}>
      <ul className="aq-hits">
        {hits.map((hit) => {
          const selected = hit.id === selectedId;
          const title = redactPerson(hit, hit.title);
          const snippet = redactPerson(hit, hit.snippet);
          const date = formatDate(hit.source.date);
          const sanctions = group === "sanctions";
          return (
            <li key={hit.id} className={selected ? "aq-hit-row is-on" : "aq-hit-row"}>
              <div className="aq-hit-row-body">
                <button
                  type="button"
                  className="aq-hit-open"
                  aria-pressed={selected}
                  onClick={() => onSelect(hit.id)}
                >
                  <span className="aq-hit-open-title">{title}</span>
                  <span className="aq-hit-meta">
                    <span className="aq-mono">{hostFromUrl(hit.source.url)}</span>
                    {date ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{date}</span>
                      </>
                    ) : null}
                    <span aria-hidden="true">·</span>
                    <span className="aq-mono">{confidencePct(hit.confidence)}%</span>
                    {sanctions ? <span className="aq-sanctions">Sanctions</span> : null}
                  </span>
                  <span className="aq-hit-snippet">{snippet}</span>
                </button>
                <div className="aq-hit-source">
                  <SourceLink source={hit.source} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
