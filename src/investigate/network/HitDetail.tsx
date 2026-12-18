"use client";

import type { Investigation, NetworkHit, Wallet } from "@/investigate/types";
import { ReviewButtons } from "@/investigate/review";
import { useSelection } from "@/investigate/selection";
import { EmptyState, MonoAddr, RiskTag, SourceLink, shortAddr } from "@/investigate/ui";
import {
  ENTITY_KIND_LABEL,
  GROUP_LABEL,
  QUERY_KIND_LABEL,
  entityCaption,
  formatDate,
  redactPerson,
} from "./groups";
import { entityHeading, findWallet, linkedWalletIds } from "./relate";

function SubjectDetail({ inv }: { inv: Investigation }) {
  const heading = entityHeading(inv);
  return (
    <>
      <p className="aq-kicker">Subject</p>
      <h3 className="aq-detail-title">{heading.title}</h3>
      {heading.address ? <p className="aq-addr-line">{heading.address}</p> : null}
      <div className="aq-detail-tags">
        <span className="aq-kind">{QUERY_KIND_LABEL[inv.queryKind]}</span>
        <RiskTag risk={inv.risk} />
      </div>
      {inv.summary.trim() ? <p className="aq-snippet">{inv.summary}</p> : null}
      <p className="aq-hidden-note">Select a source to read what it says.</p>
    </>
  );
}

function WalletDetail({ inv, walletId }: { inv: Investigation; walletId: string }) {
  const { sel, setSel } = useSelection();
  const wallet = findWallet(inv.wallets ?? [], walletId);
  const address = wallet?.address ?? walletId;
  const related = (inv.network ?? []).filter((hit) => linkedWalletIds(inv.wallets ?? [], hit.relatesTo).includes(wallet?.id ?? walletId));

  return (
    <>
      <p className="aq-kicker">Selected wallet</p>
      <div className="aq-detail-tags">
        <MonoAddr address={address} />
        {wallet ? <RiskTag risk={wallet.risk} /> : null}
      </div>
      {wallet ? <p className="aq-snippet">{wallet.label}</p> : <p className="aq-snippet">Wallet {shortAddr(address)}</p>}
      {wallet?.note.trim() ? (
        <div className="aq-detail-block">
          <p className="aq-note">{wallet.note}</p>
        </div>
      ) : null}
      <div className="aq-detail-block">
        <p className="aq-kicker">Public sources</p>
        {related.length === 0 ? (
          <p className="aq-hidden-note">No public source names this wallet.</p>
        ) : (
          <ul className="aq-relates">
            {related.map((hit) => {
              const on = sel?.kind === "hit" && sel.id === hit.id;
              return (
                <li key={hit.id}>
                  <button
                    type="button"
                    className={on ? "aq-relate is-on" : "aq-relate"}
                    aria-pressed={on}
                    onClick={() => setSel({ kind: "hit", id: hit.id })}
                  >
                    <span className="aq-relate-label">{redactPerson(hit, hit.title)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function HitBody({
  inv,
  hit,
  hidden,
}: {
  inv: Investigation;
  hit: NetworkHit;
  hidden: boolean;
}) {
  const { sel, setSel } = useSelection();
  const wallets = inv.wallets ?? [];
  const title = redactPerson(hit, hit.title);
  const snippet = redactPerson(hit, hit.snippet);
  const date = formatDate(hit.source.date);
  const links = linkedWalletIds(wallets, hit.relatesTo);
  const sanctions = hit.group === "sanctions";

  return (
    <>
      <p className="aq-kicker">Selected source</p>
      <h3 className="aq-detail-title">{title}</h3>
      <div className="aq-detail-tags">
        {sanctions ? <span className="aq-sanctions">Address list</span> : <span className="aq-kind">{GROUP_LABEL[hit.group]}</span>}
        <span className="aq-kind">{ENTITY_KIND_LABEL[hit.entityKind]}</span>
      </div>
      <p className="aq-snippet">{snippet}</p>
      {hidden ? <p className="aq-hidden-note">Hidden by the current filter.</p> : null}
      <div className="aq-detail-block">
        <dl className="aq-dl">
          <dt>Source</dt>
          <dd>
            <SourceLink source={hit.source} />
          </dd>
          <dt>Date</dt>
          <dd>{date ?? "Not dated"}</dd>
          <dt>Source check</dt>
          <dd>{hit.group === "sanctions" ? "Address is on the list" : hit.confidence >= 1 ? "Page opened, quote found" : "Page could not be opened"}</dd>
          <dt>Publisher</dt>
          <dd>{entityCaption(hit)}</dd>
        </dl>
      </div>
      <div className="aq-detail-block">
        <p className="aq-kicker">Relates to</p>
        {links.length === 0 ? (
          <p className="aq-hidden-note">No wallet linked.</p>
        ) : (
          <ul className="aq-relates">
            {links.map((id) => (
              <RelateWallet key={id} wallets={wallets} id={id} selected={sel?.kind === "wallet" && sel.id === id} onSelect={() => setSel({ kind: "wallet", id })} />
            ))}
          </ul>
        )}
      </div>
      {hit.status ? <ReviewButtons id={hit.id} status={hit.status} /> : null}
    </>
  );
}

function RelateWallet({
  wallets,
  id,
  selected,
  onSelect,
}: {
  wallets: Wallet[];
  id: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const wallet = findWallet(wallets, id);
  const address = wallet?.address ?? id;
  return (
    <li>
      <button type="button" className={selected ? "aq-relate is-on" : "aq-relate"} aria-pressed={selected} onClick={onSelect}>
        <span className="aq-relate-addr">{shortAddr(address)}</span>
        {wallet ? <span className="aq-relate-label">{wallet.label}</span> : null}
        {wallet ? <RiskTag risk={wallet.risk} /> : null}
      </button>
    </li>
  );
}

export default function HitDetail({
  inv,
  visibleIds,
}: {
  inv: Investigation;
  visibleIds: ReadonlySet<string>;
}) {
  const { sel } = useSelection();
  const hit = sel?.kind === "hit" ? (inv.network ?? []).find((item) => item.id === sel.id) : undefined;

  let body = <EmptyState text="Select a source to read what it says." />;
  if (hit) {
    body = <HitBody inv={inv} hit={hit} hidden={!visibleIds.has(hit.id)} />;
  } else if (sel?.kind === "wallet") {
    body = <WalletDetail inv={inv} walletId={sel.id} />;
  } else if (sel?.kind === "subject") {
    body = <SubjectDetail inv={inv} />;
  }

  return (
    <aside className="aq-net-detail" aria-label="Selected hit" aria-live="polite">
      {body}
    </aside>
  );
}
