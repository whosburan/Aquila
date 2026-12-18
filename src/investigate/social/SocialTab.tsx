"use client";

import { useCallback, useEffect, useId, useMemo, useState, type JSX } from "react";

import type { Investigation, Post, Wallet } from "../types";
import { EmptyState, MonoAddr, SourceLink, shortAddr } from "../ui";
import { useSelection } from "../selection";
import { PlatformBadge } from "./bits";
import { MentionMap } from "./MentionMap";
import "./social.css";
import {
  displayHandle,
  filterPosts,
  formatPostDate,
  matchWallet,
  mentionedWallets,
  postSource,
  rollupAccounts,
  splitPostText,
  walletIdsInText,
} from "./model";

function AddressChip({
  wallet,
  pressed,
  onSelect,
}: {
  wallet: Wallet;
  pressed: boolean;
  onSelect: (walletId: string) => void;
}) {
  return (
    <span className={pressed ? "soc-addr is-on" : "soc-addr"}>
      <button
        type="button"
        className="soc-addr-hit"
        aria-pressed={pressed}
        aria-label={`Select wallet ${shortAddr(wallet.address)}`}
        onClick={() => onSelect(wallet.id)}
      />
      <span className="soc-addr-body">
        <MonoAddr address={wallet.address} chars={4} />
      </span>
    </span>
  );
}

function PostText({
  post,
  wallets,
  selectedWalletId,
  onSelectWallet,
}: {
  post: Post;
  wallets: readonly Wallet[];
  selectedWalletId: string | null;
  onSelectWallet: (walletId: string) => void;
}) {
  const parts = splitPostText(post.text);
  return (
    <p className="soc-post-text">
      {parts.map((part, index) => {
        if (part === "") return null;
        if (!part.startsWith("0x")) return <span key={index}>{part}</span>;
        const wallet = matchWallet(part, wallets);
        if (wallet) {
          return (
            <AddressChip
              key={`${wallet.id}-${index}`}
              wallet={wallet}
              pressed={selectedWalletId === wallet.id}
              onSelect={onSelectWallet}
            />
          );
        }
        if (/^0x[a-fA-F0-9]{40}$/.test(part)) {
          return (
            <span key={index} className="soc-inline-addr">
              <MonoAddr address={part} chars={4} />
            </span>
          );
        }
        return (
          <span key={index} className="soc-inline-addr">
            {part}
          </span>
        );
      })}
    </p>
  );
}

function PostCard({
  post,
  wallets,
  selected,
  selectedWalletId,
  onSelectPost,
  onSelectWallet,
}: {
  post: Post;
  wallets: readonly Wallet[];
  selected: boolean;
  selectedWalletId: string | null;
  onSelectPost: (postId: string) => void;
  onSelectWallet: (walletId: string) => void;
}) {
  const date = formatPostDate(post.date);
  const named = walletIdsInText(post.text, wallets);
  const extras = mentionedWallets(post, wallets).filter((wallet) => !named.has(wallet.id));
  return (
    <article id={`soc-post-${post.id}`} className={selected ? "soc-post is-selected" : "soc-post"}>
      <div className="soc-post-top">
        <PlatformBadge platform={post.platform} />
        <button
          type="button"
          className="soc-handle"
          aria-pressed={selected}
          onClick={() => onSelectPost(post.id)}
        >
          {displayHandle(post.handle)}
        </button>
        {date.dateTime ? (
          <time className="soc-post-date" dateTime={date.dateTime}>
            {date.label}
          </time>
        ) : (
          <span className="soc-post-date">{date.label}</span>
        )}
      </div>
      <PostText post={post} wallets={wallets} selectedWalletId={selectedWalletId} onSelectWallet={onSelectWallet} />
      {extras.length > 0 ? (
        <p className="soc-extra">
          <span className="soc-extra-label">Mentions</span>
          {extras.map((wallet) => (
            <AddressChip
              key={wallet.id}
              wallet={wallet}
              pressed={selectedWalletId === wallet.id}
              onSelect={onSelectWallet}
            />
          ))}
        </p>
      ) : null}
      <div className="soc-post-foot">
        <span className="soc-reach">
          {post.status === "downgraded" ? "Marked as weak: not an account we know" : "Post opened on X, quote found"}
        </span>
        {post.url ? (
          <span className="soc-source">
            <SourceLink source={postSource(post)} />
          </span>
        ) : null}
      </div>
    </article>
  );
}

function SocialWorkbench({ inv }: { inv: Investigation }): JSX.Element {
  const { sel, setSel } = useSelection();
  const searchId = useId();
  const feedTitleId = useId();
  const mapTitleId = useId();
  const [query, setQuery] = useState("");
  const [handle, setHandle] = useState<string | null>(null);

  const accounts = useMemo(() => rollupAccounts(inv.posts), [inv.posts]);
  const filtered = useMemo(
    () => filterPosts(inv.posts, { platform: "all", stance: "all", query, handle }),
    [inv.posts, query, handle],
  );
  const narrowed = query.trim() !== "" || handle !== null;
  const selectedWalletId = sel && (sel.kind === "wallet" || sel.kind === "subject") ? sel.id : null;
  const selectedPostId = sel?.kind === "post" ? sel.id : null;
  const activeLabel = handle
    ? (accounts.find((account) => account.key === handle)?.handle ?? displayHandle(handle))
    : null;

  const selectWallet = useCallback(
    (walletId: string) => {
      setSel({ kind: walletId === inv.subjectWalletId ? "subject" : "wallet", id: walletId });
    },
    [inv.subjectWalletId, setSel],
  );
  const selectPost = useCallback(
    (postId: string) => {
      setSel({ kind: "post", id: postId });
    },
    [setSel],
  );
  const toggleHandle = useCallback((handleKey: string) => {
    setHandle((current) => (current === handleKey ? null : handleKey));
  }, []);
  const clearFilters = useCallback(() => {
    setQuery("");
    setHandle(null);
  }, []);

  useEffect(() => {
    if (!selectedPostId) return;
    document.getElementById(`soc-post-${selectedPostId}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedPostId]);

  return (
    <div className="soc">
      <div className="soc-grid">
        <section className="soc-feed" aria-labelledby={feedTitleId}>
          <div className="soc-head">
            <h2 id={feedTitleId}>Public mentions</h2>
            <span className="soc-count">{filtered.length}</span>
          </div>
          <div className="soc-filters">
            {activeLabel && handle ? (
              <button type="button" className="soc-chip" aria-pressed="true" onClick={() => toggleHandle(handle)}>
                {activeLabel} · Clear
              </button>
            ) : null}
            <div className="soc-search">
              <label className="sr-only" htmlFor={searchId}>
                Search posts
              </label>
              <input
                id={searchId}
                type="text"
                role="searchbox"
                value={query}
                placeholder="Search posts"
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
              />
              {query ? (
                <button type="button" className="soc-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {activeLabel
              ? `${filtered.length} public mentions from ${activeLabel}`
              : `${filtered.length} public mentions`}
          </p>
          {filtered.length === 0 ? (
            <div className="soc-empty">
              <EmptyState text="No public mentions found." />
              {narrowed ? (
                <div className="soc-empty-actions">
                  <button type="button" className="soc-clear" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <ul className="soc-list">
              {filtered.map((post) => (
                <li key={post.id}>
                  <PostCard
                    post={post}
                    wallets={inv.wallets}
                    selected={selectedPostId === post.id}
                    selectedWalletId={selectedWalletId}
                    onSelectPost={selectPost}
                    onSelectWallet={selectWallet}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="soc-side">
          <section className="soc-frame" aria-labelledby={mapTitleId}>
            <div className="soc-frame-head">
              <h2 id={mapTitleId}>Mention map</h2>
              <span className="soc-count">{accounts.length}</span>
            </div>
            <MentionMap
              inv={inv}
              activeHandle={handle}
              selectedWalletId={selectedWalletId}
              onToggleHandle={toggleHandle}
              onSelectWallet={selectWallet}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

export default function SocialTab({ inv }: { inv: Investigation }): JSX.Element {
  return <SocialWorkbench key={inv.id} inv={inv} />;
}
