"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type FormEvent, type MouseEvent, type ReactNode } from "react";

const SHELL_CSS = `
.inv-shell {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  height: 100vh;
  overflow: hidden;
  background: #ffffff;
  color: #0a0a0a;
  font-family: var(--font-sans), "Geist", system-ui, sans-serif;
}
.inv-side {
  display: flex;
  flex-direction: column;
  height: 100vh;
  min-height: 0;
  padding: 12px;
  overflow: auto;
  background: #fafafa;
  border-right: 1px solid #eaeaea;
}
.inv-lockup {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 10px;
  color: #0a0a0a;
  text-decoration: none;
}
.inv-word {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1;
}
.inv-nav {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}
.inv-nav a,
.inv-nav button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #666666;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.inv-nav a:hover,
.inv-nav button:hover {
  color: #0a0a0a;
  background: #f2f2f2;
}
.inv-nav a[aria-current="page"] {
  color: #0a0a0a;
  background: #ffffff;
  border-color: #eaeaea;
}
.inv-nav a[aria-current="page"]:hover {
  color: #0a0a0a;
  background: #ffffff;
  border-color: #eaeaea;
}
.inv-settings {
  margin-top: auto;
}
.inv-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100vh;
  background: #ffffff;
}
.inv-top {
  display: grid;
  grid-template-columns: minmax(0, auto) minmax(180px, 1fr) auto;
  align-items: center;
  column-gap: 16px;
  flex: none;
  height: 52px;
  padding: 0 20px;
  overflow-x: auto;
  overflow-y: hidden;
  background: #ffffff;
  border-bottom: 1px solid #eaeaea;
}
.inv-crumb ol {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
  line-height: 1;
  white-space: nowrap;
}
.inv-crumb a {
  color: #666666;
  text-decoration: none;
}
.inv-crumb a:hover {
  color: #0a0a0a;
}
.inv-sep {
  color: #d4d4d4;
}
.inv-crumb [aria-current="page"] {
  color: #0a0a0a;
  font-weight: 500;
}
.inv-search {
  position: relative;
  width: 100%;
  max-width: 480px;
  justify-self: center;
}
.inv-search input {
  display: block;
  width: 100%;
  height: 36px;
  padding: 0 52px 0 12px;
  border: 1px solid #d4d4d4;
  border-radius: 6px;
  background: #ffffff;
  color: #0a0a0a;
  font-family: var(--font-mono), "Geist Mono", ui-monospace, monospace;
  font-size: 13px;
  line-height: 1;
}
.inv-search input::placeholder {
  color: #666666;
}
.inv-search input:hover {
  border-color: #5b6068;
}
.inv-search input:focus-visible {
  border-color: #5b6068;
  box-shadow: 0 0 0 3px rgba(91, 96, 104, 0.18);
}
.inv-search kbd {
  position: absolute;
  top: 50%;
  right: 8px;
  padding: 1px 5px;
  border: 1px solid #eaeaea;
  border-radius: 4px;
  color: #666666;
  background: #ffffff;
  font-family: var(--font-mono), "Geist Mono", ui-monospace, monospace;
  font-size: 11px;
  line-height: 1.4;
  pointer-events: none;
  transform: translateY(-50%);
}
.inv-top-end {
  display: flex;
  align-items: center;
  gap: 12px;
}
.inv-demo {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid #eaeaea;
  border-radius: 999px;
  color: #666666;
  font-family: var(--font-mono), "Geist Mono", ui-monospace, monospace;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 1.4;
  text-transform: uppercase;
  white-space: nowrap;
}
.inv-export {
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 6px;
  background: #0a0a0a;
  color: #ffffff;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}
.inv-export:hover {
  background: #262626;
}
.inv-scroll {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: 24px;
}
@media (prefers-reduced-motion: no-preference) {
  .inv-nav a,
  .inv-nav button,
  .inv-crumb a,
  .inv-search input,
  .inv-export {
    transition: color 150ms ease, background-color 150ms ease, border-color 150ms ease;
  }
}
@media (max-width: 899px) {
  .inv-shell {
    grid-template-columns: 56px minmax(0, 1fr);
  }
  .inv-side {
    align-items: center;
    padding: 12px;
  }
  .inv-lockup,
  .inv-nav a,
  .inv-nav button {
    justify-content: center;
    width: 32px;
    padding: 0;
  }
  .inv-nav {
    align-items: center;
    width: 100%;
  }
  .inv-word,
  .inv-label {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .inv-lockup,
  .inv-nav a,
  .inv-nav button {
    position: relative;
  }
  .inv-top {
    column-gap: 8px;
    padding: 0 12px;
  }
}
`;

function caseHref(query?: string): string {
  const value = query?.trim();
  if (!value) return "/app/investigate";
  return `/app/investigate?q=${encodeURIComponent(value)}`;
}

function EagleMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 58C11 42 12 26 22 17C27 13 33 11 40 12L48 15C55 16 60.5 22 60.5 30C60.5 33 59 36 57 37C57 33 55.5 30.5 52 30.5L46 31C43 34 40 35.5 37 36.5L35 58" />
      <path d="M34 21L46 22.5" />
      <path d="M20 49L27 42L23 34" />
      <circle cx="27" cy="42" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="23" cy="34" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="41.5" cy="26" r="2.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function NavIcon({ name }: { name: "investigations" | "wallets" | "mentions" | "exports" | "settings" }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (name === "investigations") {
    return (
      <svg {...common}>
        <rect x="1.75" y="1.75" width="5" height="5" rx="1" />
        <rect x="9.25" y="1.75" width="5" height="5" rx="1" />
        <rect x="1.75" y="9.25" width="5" height="5" rx="1" />
        <rect x="9.25" y="9.25" width="5" height="5" rx="1" />
      </svg>
    );
  }
  if (name === "wallets") {
    return (
      <svg {...common}>
        <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" />
        <path d="M1.75 6.75h12.5" />
      </svg>
    );
  }
  if (name === "mentions") {
    return (
      <svg {...common}>
        <path d="M2.25 3.25h11.5v7.5H6.2L3.75 13.25V10.75H2.25z" />
      </svg>
    );
  }
  if (name === "exports") {
    return (
      <svg {...common}>
        <path d="M8 2.25v7" />
        <path d="M5.25 6.75 8 9.5l2.75-2.75" />
        <path d="M2.75 12.75h10.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M2 4.5h12M2 8h12M2 11.5h12" />
      <circle cx="6" cy="4.5" r="1.5" fill="#fafafa" />
      <circle cx="10.5" cy="8" r="1.5" fill="#fafafa" />
      <circle cx="7" cy="11.5" r="1.5" fill="#fafafa" />
    </svg>
  );
}

function onHashClick(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  const href = event.currentTarget.getAttribute("href");
  if (!href?.startsWith("#")) return;
  event.preventDefault();
  const id = href.slice(1);
  if (window.location.hash !== `#${id}`) {
    window.location.hash = id;
  }
}

export function InvestigateShell({ query, children }: { query?: string; children: ReactNode }) {
  const router = useRouter();
  const href = caseHref(query);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        document.getElementById("inv-q")?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get("q");
    const value = typeof raw === "string" ? raw.trim() : "";
    const href = value ? `/app/investigate?q=${encodeURIComponent(value)}` : "/app/investigate";
    router.push(href);
    const started = performance.now();
    const syncTab = () => {
      const current = window.location.pathname + window.location.search;
      if (current === href || performance.now() - started > 1500) {
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        return;
      }
      requestAnimationFrame(syncTab);
    };
    requestAnimationFrame(syncTab);
  }

  return (
    <div className="inv-shell">
      <style>{SHELL_CSS}</style>
      <nav className="inv-side" aria-label="App">
        <Link href="/" className="inv-lockup" aria-label="Aquila home">
          <EagleMark />
          <span className="inv-word">Aquila</span>
        </Link>
        <ul className="inv-nav">
          <li>
            <Link href={href} aria-current="page">
              <NavIcon name="investigations" />
              <span className="inv-label">Investigations</span>
            </Link>
          </li>
          <li>
            <a href="#money" onClick={onHashClick}>
              <NavIcon name="wallets" />
              <span className="inv-label">Wallets</span>
            </a>
          </li>
          <li>
            <a href="#social" onClick={onHashClick}>
              <NavIcon name="mentions" />
              <span className="inv-label">Mentions</span>
            </a>
          </li>
          <li>
            <button type="button">
              <NavIcon name="exports" />
              <span className="inv-label">Exports</span>
            </button>
          </li>
          <li className="inv-settings">
            <button type="button">
              <NavIcon name="settings" />
              <span className="inv-label">Settings</span>
            </button>
          </li>
        </ul>
      </nav>
      <div className="inv-col">
        <header className="inv-top">
          <nav className="inv-crumb" aria-label="Breadcrumb">
            <ol>
              <li>
                <Link href={href}>Investigations</Link>
              </li>
              <li className="inv-sep" aria-hidden="true">
                /
              </li>
              <li aria-current="page">Case 0142</li>
            </ol>
          </nav>
          <form className="inv-search" action="/app/investigate" method="get" role="search" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="inv-q">
              Search wallet, name or company
            </label>
            <input
              id="inv-q"
              name="q"
              type="text"
              placeholder="Wallet, name or company"
              defaultValue={query ?? ""}
              key={query ?? ""}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-keyshortcuts="Meta+K"
            />
            <kbd aria-hidden="true">⌘K</kbd>
          </form>
          <div className="inv-top-end">
            <span className="inv-demo">Demo data</span>
            <button type="button" className="inv-export">
              Export case file
            </button>
          </div>
        </header>
        <main className="inv-scroll">{children}</main>
      </div>
    </div>
  );
}
