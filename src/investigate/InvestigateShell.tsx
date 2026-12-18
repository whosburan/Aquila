"use client";

import Link from "next/link";
import { useEffect, type MouseEvent, type ReactNode } from "react";
import { TraceBox } from "@/board/startTrace";
import { ThemeToggle } from "@/board/ThemeToggle";
import { SavedTraces } from "@/investigate/TraceHistory";
import { shortAddr } from "@/investigate/ui";
import "@/investigate/live.css";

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
.inv-second {
  display: inline-flex; align-items: center; height: 36px; padding: 0 14px; border: 1px solid #d4d4d4; border-radius: 6px;
  background: #fff; color: #0a0a0a; font: inherit; font-size: 14px; font-weight: 500; text-decoration: none; white-space: nowrap; cursor: pointer;
}
.inv-second:hover { border-color: #5b6068; }
.inv-export {
  display: inline-flex; align-items: center; text-decoration: none;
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
    grid-template-columns: minmax(0, 1fr) auto;
    height: auto;
    min-height: 52px;
    padding: 8px 12px;
    gap: 8px;
  }
  .inv-search { grid-column: 1 / -1; grid-row: 2; max-width: none; }
  .inv-demo { display: none; }
  .inv-crumb ol li:not([aria-current]) { display: none; }
  .inv-scroll { padding: 16px 12px; }
}
`;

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

function NavIcon({ name }: { name: "new" | "investigations" | "wallets" | "mentions" | "sources" | "notes" }) {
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
  if (name === "new") {
    return (
      <svg {...common}>
        <path d="M8 3v10M3 8h10" />
      </svg>
    );
  }
  if (name === "sources") {
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="6.25" />
        <path d="M1.75 8h12.5M8 1.75c2 1.8 2.75 3.9 2.75 6.25S10 12.45 8 14.25C6 12.45 5.25 10.35 5.25 8S6 3.55 8 1.75z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M3.25 1.75h6.5l3 3v9.5h-9.5zM5.75 7.25h4.5M5.75 10.25h4.5" />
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

const SECTIONS = [
  { hash: "overview", label: "Overview", icon: "investigations" },
  { hash: "money", label: "Money flow", icon: "wallets" },
  { hash: "social", label: "Social", icon: "mentions" },
  { hash: "network", label: "Web sources", icon: "sources" },
  { hash: "notes", label: "Case notes", icon: "notes" },
] as const;

/** The frame around every app page. Without a case id it is the page for starting one. */
export function InvestigateShell({
  id,
  address,
  onReplay,
  share,
  children,
}: {
  id?: string;
  address?: string;
  onReplay?: () => void;
  /** 0 to 1 while agents work. Keeps a progress line in sight on every tab. */
  share?: number;
  children: ReactNode;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("inv-q")?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const path = id ? encodeURIComponent(id) : "";
  const tag = id === "mock" ? "Fictional sample" : id === "demo" ? "Recorded real case" : null;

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
            <Link href="/app/investigate" aria-current={id ? undefined : "page"}>
              <NavIcon name="new" />
              <span className="inv-label">New trace</span>
            </Link>
          </li>
          {id ? (
            SECTIONS.map((section) => (
              <li key={section.hash}>
                <a href={`#${section.hash}`} onClick={onHashClick}>
                  <NavIcon name={section.icon} />
                  <span className="inv-label">{section.label}</span>
                </a>
              </li>
            ))
          ) : (
            <li>
              <Link href="/app/case/demo">
                <NavIcon name="investigations" />
                <span className="inv-label">Demo case</span>
              </Link>
            </li>
          )}
        </ul>
        <SavedTraces current={id} />
      </nav>
      <div className="inv-col">
        <header className="inv-top">
          <nav className="inv-crumb" aria-label="Breadcrumb">
            <ol>
              <li>
                <Link href="/app/investigate">Traces</Link>
              </li>
              <li className="inv-sep" aria-hidden="true">
                /
              </li>
              <li aria-current="page">{address ? shortAddr(address) : "New"}</li>
            </ol>
          </nav>
          <div className="inv-search">{id ? <TraceBox variant="bar" inputId="inv-q" /> : null}</div>
          <div className="inv-top-end">
            {tag ? <span className="inv-demo">{tag}</span> : null}
            {onReplay ? (
              <button type="button" className="inv-second" onClick={onReplay}>
                Replay
              </button>
            ) : null}
            {id ? (
              <>
                <Link className="inv-second" href={`/app/case/${path}/print`}>
                  Print
                </Link>
                <a className="inv-export" href={`/api/cases/${path}/export?format=md`}>
                  Export case file
                </a>
              </>
            ) : null}
            <ThemeToggle />
          </div>
        </header>
        {share === undefined ? null : (
          <div className="inv-topline" aria-hidden="true">
            <span style={{ width: `${Math.max(2, share * 100)}%` }} />
          </div>
        )}
        <main className="inv-scroll">{children}</main>
      </div>
    </div>
  );
}
