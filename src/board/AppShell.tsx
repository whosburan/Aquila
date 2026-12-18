import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/board/Logo";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent,#5B6068)]";

const HOVER =
  "transition-colors duration-150 motion-reduce:transition-none";

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

function IconCases() {
  return (
    <Glyph>
      <path d="M4 2.25h5.15L12.75 5.85V13.75H4V2.25z" />
      <path d="M9.1 2.4V5.85h3.45" />
    </Glyph>
  );
}

function IconWallets() {
  return (
    <Glyph>
      <rect x="1.75" y="3.75" width="12.5" height="8.5" rx="1.25" />
      <path d="M1.75 7h12.5" />
      <path d="M10.5 10.1h1.6" />
    </Glyph>
  );
}

function IconMentions() {
  return (
    <Glyph>
      <path d="M2.25 3.25h11.5v7.1H6.15L3.6 13.15V10.35H2.25V3.25z" />
    </Glyph>
  );
}

function IconExports() {
  return (
    <Glyph>
      <path d="M8 2.25v6" />
      <path d="M5.4 5.7 8 8.3l2.6-2.6" />
      <path d="M3 9.6V13h10V9.6" />
    </Glyph>
  );
}

function IconSettings() {
  return (
    <Glyph>
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1.9v1.7M8 12.4v1.7M1.9 8h1.7M12.4 8h1.7M3.9 3.9l1.2 1.2M10.9 10.9l1.2 1.2M12.1 3.9 10.9 5.1M5.1 10.9 3.9 12.1" />
    </Glyph>
  );
}

function NavItem({
  href,
  id,
  label,
  current,
  icon,
}: {
  href: string;
  id?: string;
  label: string;
  current?: boolean;
  icon: ReactNode;
}) {
  return (
    <a
      href={href}
      id={id}
      aria-current={current ? "page" : undefined}
      className={[
        "relative flex h-8 items-center gap-2 rounded-[var(--r-control,6px)] px-2.5 text-[13px] font-medium",
        HOVER,
        FOCUS,
        "max-[899px]:justify-center max-[899px]:px-0",
        current
          ? "border border-[color:var(--line,#EAEAEA)] bg-white text-[var(--ink,#0A0A0A)]"
          : "border border-transparent text-[var(--muted,#666666)] hover:bg-[#F2F2F2] hover:text-[var(--ink,#0A0A0A)]",
      ].join(" ")}
    >
      {icon}
      <span className="max-[899px]:sr-only">{label}</span>
    </a>
  );
}

export default function AppShell({
  caseId,
  demo,
  children,
}: {
  caseId: string;
  demo: boolean;
  children: ReactNode;
}) {
  const idPath = encodeURIComponent(caseId);

  return (
    <div
      className="grid h-screen grid-cols-[var(--sidebar,220px)_minmax(0,1fr)] overflow-hidden bg-[var(--bg,#fff)] text-[var(--ink,#0A0A0A)] max-[899px]:grid-cols-[56px_minmax(0,1fr)]"
      style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }}
    >
      <nav
        aria-label="App"
        className="flex h-full min-h-0 flex-col border-r border-[color:var(--line,#EAEAEA)] bg-[var(--surface,#FAFAFA)] p-3"
      >
        <Link
          href="/"
          aria-label="Aquila home"
          className={`mb-4 inline-flex items-center rounded-[var(--r-control,6px)] px-2.5 text-[var(--ink,#0A0A0A)] max-[899px]:justify-center max-[899px]:px-0 [&_.aq-logo-word]:text-[16px]! ${FOCUS}`}
        >
          <span className="max-[899px]:hidden">
            <Logo size={28} withWordmark />
          </span>
          <span className="hidden max-[899px]:block">
            <Logo size={28} withWordmark={false} />
          </span>
        </Link>
        <div className="flex flex-col gap-1">
          <NavItem href="#overview" label="Cases" current icon={<IconCases />} />
          <NavItem href="#transactions" label="Wallets" icon={<IconWallets />} />
          <NavItem href="#mentions" label="Mentions" icon={<IconMentions />} />
          <NavItem href="#notes" label="Exports" icon={<IconExports />} />
        </div>
        <div className="mt-auto pt-3">
          <NavItem href="#settings" id="settings" label="Settings" icon={<IconSettings />} />
        </div>
      </nav>

      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex h-[var(--topbar,52px)] shrink-0 items-center gap-4 overflow-x-auto border-b border-[color:var(--line,#EAEAEA)] px-5">
          <nav aria-label="Breadcrumb" className="min-w-0 shrink overflow-hidden text-[13px]">
            <ol className="flex min-w-0 items-center">
              <li className="shrink-0">
                <Link
                  href="/app"
                  className={`rounded-[var(--r-control,6px)] text-[var(--muted,#666666)] hover:text-[var(--ink,#0A0A0A)] ${HOVER} ${FOCUS}`}
                >
                  Cases
                </Link>
              </li>
              <li aria-hidden="true" className="shrink-0 px-1.5 text-[var(--line-strong,#D4D4D4)]">
                /
              </li>
              <li className="min-w-0 truncate font-medium text-[var(--ink,#0A0A0A)]" aria-current="page">
                Case {caseId}
              </li>
            </ol>
          </nav>

          <div className="flex min-w-[180px] flex-1 justify-center">
            <div className="relative w-full max-w-[320px]">
              <label htmlFor="aq-search" className="sr-only">
                Search wallets, names, posts
              </label>
              <input
                id="aq-search"
                type="search"
                placeholder="Search wallet or name"
                autoComplete="off"
                spellCheck={false}
                className={`h-8 w-full rounded-[var(--r-control,6px)] border border-[color:var(--line-strong,#D4D4D4)] bg-white pr-12 pl-3 font-[family-name:var(--font-geist-mono)] text-[13px] text-[var(--ink,#0A0A0A)] placeholder:text-[var(--muted,#666666)] focus:border-[var(--accent,#5B6068)] focus:shadow-[0_0_0_3px_rgba(91,96,104,0.18)] ${FOCUS}`}
              />
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-[4px] border border-[color:var(--line,#EAEAEA)] px-[5px] py-px font-[family-name:var(--font-geist-mono)] text-[11px] text-[var(--muted,#666666)]"
              >
                ⌘K
              </kbd>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {demo ? (
              <span className="rounded-full border border-[color:var(--line,#EAEAEA)] px-2 py-0.5 font-[family-name:var(--font-geist-mono)] text-[11px] font-medium tracking-[0.06em] text-[var(--muted,#666666)] uppercase">
                Demo data
              </span>
            ) : null}
            <a
              href={`/api/cases/${idPath}/export?format=md`}
              className={`inline-flex h-9 items-center rounded-[var(--r-control,6px)] bg-[var(--ink,#0A0A0A)] px-3.5 text-[14px] font-medium whitespace-nowrap text-white hover:bg-[#262626] ${HOVER} ${FOCUS}`}
            >
              Export case file
            </a>
            <Link
              href={`/app/case/${idPath}/print`}
              className={`inline-flex h-9 items-center rounded-[var(--r-control,6px)] border border-[color:var(--line-strong,#D4D4D4)] bg-white px-3.5 text-[14px] font-medium whitespace-nowrap text-[var(--ink,#0A0A0A)] hover:border-[var(--accent,#5B6068)] hover:bg-[var(--surface,#FAFAFA)] ${HOVER} ${FOCUS}`}
            >
              Print
            </Link>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
