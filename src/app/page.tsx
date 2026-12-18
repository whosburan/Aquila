import Link from "next/link";
import { Logo } from "@/board/Logo";
import { AsciiSeal } from "@/board/AsciiSeal";
import { Reveal } from "@/board/Reveal";
import { TraceBox } from "@/board/startTrace";
import "./landing.css";
import demo from "../../data/demo/case.json";

/** Every number on this page comes from the saved demo case, so it can't drift from what the app shows. */
const nodes = demo.nodes as { id: string; address?: string; title: string }[];
const links = demo.edges as { from: string; to: string; kind: string; amount?: { value: string; usd?: number } }[];
const eth = (link?: (typeof links)[number]) => `${Math.round(Number(link?.amount?.value ?? 0)).toLocaleString("en-US")} ETH`;
const short = (value = "") => `${value.slice(0, 6)}…${value.slice(-4)}`;
const addressOf = (id = "") => short(nodes.find((node) => node.id === id)?.address);

const swap = links.find((link) => link.kind === "inference");
const deposit = links.find((link) => link.to === swap?.from);
const toDepositor = links.find((link) => link.to === deposit?.from);
const source = links.find((link) => link.to === toDepositor?.from && link.kind === "transfer");
const swapped = `$${((swap?.amount?.usd ?? 0) / 1e6).toFixed(1)}M`;
const wallets = nodes.filter((node) => node.address).length;

const PREVIEW_CARDS = [
  { label: "BYBIT EXPLOITER 1", address: addressOf(source?.from), meta: `sent ${eth(source)}`, x: "16%", y: "22%" },
  { label: "FBI-LISTED WALLET", address: short(demo.seed.address), meta: `sent ${eth(toDepositor)}`, x: "44%", y: "44%", tone: "subject" as const },
  { label: "HACK ADDRESS", address: addressOf(toDepositor?.to), meta: `sent ${eth(deposit)}`, x: "78%", y: "22%", tone: "risk" as const },
  { label: "THORCHAIN ROUTER", address: addressOf(deposit?.to), meta: "swap to Bitcoin", x: "78%", y: "62%" },
  { label: "BITCOIN ADDRESS", address: addressOf(swap?.to), meta: "on Bybit's hack list", x: "40%", y: "80%", tone: "risk" as const },
];

const FEATURES = [
  {
    num: "01",
    title: "Trace the transactions",
    copy: "Follow the largest transfers two steps on Ethereum and Arbitrum, and into Bitcoin when a THORChain swap names the address. The main trail is drawn in red.",
  },
  {
    num: "02",
    title: "Check who says what",
    copy: "Grok searches the web and X. Aquila then opens every source itself, and drops a quote that isn't there. Claims and guesses never look like facts.",
  },
  {
    num: "03",
    title: "Hand over the case file",
    copy: "Confirm or reject each link, then export one report with every transaction and source. It is an investigative aid, not legal evidence.",
  },
];

function Plus({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M6 0.5V11.5M0.5 6H11.5" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

const STATS = [
  { value: swapped, label: "followed into Bitcoin" },
  { value: String(wallets), label: "addresses in the demo case" },
  { value: "2 hops", label: "from an FBI-listed wallet", risk: true },
];

export default function Home() {
  return (
    <main className="lp">
      <header className="lp-nav">
        <div className="lp-nav-in">
          <Link href="/" className="lp-brand" aria-label="Aquila home">
            <Logo size={26} withWordmark={false} />
            <span>Aquila</span>
          </Link>
          <nav className="lp-links" aria-label="Sections">
            <a href="#product">Example</a>
            <a href="#method">How it works</a>
            <a href="https://github.com/whosburan/Aquila">Source</a>
          </nav>
          <div className="lp-nav-end">
            <Link href="/app/case/demo" className="lp-btn lp-btn-ghost">
              Demo case
            </Link>
            <Link href="/app/investigate" className="lp-btn lp-btn-dark">
              Open app
            </Link>
          </div>
        </div>
      </header>

      <div className="lp-frame">
        <section className="lp-hero" data-seal-area aria-labelledby="lp-title">
          <div className="lp-hero-bg" aria-hidden="true">
            <div className="lp-seal-grid" />
            <AsciiSeal />
          </div>
          <Plus className="lp-plus lp-plus-tl" />
          <Plus className="lp-plus lp-plus-tr" />
          <Link href="/app/case/demo" className="lp-pill lp-in" style={{ animationDelay: "0ms" }}>
            <span className="lp-pill-dot" aria-hidden="true" />
            Live: the Bybit hack, traced into Bitcoin
            <span aria-hidden="true">→</span>
          </Link>
          <h1 id="lp-title" className="lp-in" style={{ animationDelay: "80ms" }}>
            Follow the money.
          </h1>
          <p className="lp-sub lp-in" style={{ animationDelay: "160ms" }}>
            Aquila traces crypto wallets for investigators: where the money moves, which wallets it
            touches, and who talks about it in public. Every line has a source.
          </p>
          <div className="lp-cta lp-in" style={{ animationDelay: "240ms" }}>
            <TraceBox variant="page" inputId="trace-query" />
          </div>
        </section>

        <section className="lp-statrow" aria-label="The demo case in numbers">
          <ul className="lp-stats">
            {STATS.map((stat, i) => (
              <li key={stat.label} className="lp-in" style={{ animationDelay: `${700 + i * 120}ms` }}>
                <span className={stat.risk ? "lp-stat-v lp-risk" : "lp-stat-v"}>{stat.value}</span>
                <span className="lp-stat-k">{stat.label}</span>
              </li>
            ))}
          </ul>
        </section>
        <section id="product" className="aq-product" aria-label="Preview of the Aquila app">
          <div className="aq-window">
            <div className="aq-window-bar">
              <p className="aq-crumbs">
                <span>Traces</span>
                <span className="aq-slash">/</span>
                <span>{short(demo.seed.address)}</span>
              </p>
              <span className="aq-demo">Recorded real case</span>
            </div>
            <div className="aq-window-body">
              <div className="aq-mini-side" aria-hidden="true">
                <Logo size={28} withWordmark={false} />
                <svg className="aq-ticks" width="22" height="74" viewBox="0 0 22 74" aria-hidden="true">
                  <path
                    d="M1 8H21M1 26H16M1 44H19M1 62H13"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.45"
                  />
                </svg>
              </div>
              <div className="aq-mini-board">
                <svg
                  className="aq-wires"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d="M16 22 L44 44" stroke="#B3261E" />
                  <path d="M44 44 L78 22" stroke="#B3261E" />
                  <path d="M78 22 L78 62" stroke="#B3261E" />
                  <path d="M78 62 L40 80" stroke="#B3261E" strokeDasharray="1 2" />
                </svg>
                {PREVIEW_CARDS.map((card) => (
                  <article
                    key={card.label}
                    className={card.tone ? `aq-pv-card aq-pv-${card.tone}` : "aq-pv-card"}
                    style={{ left: card.x, top: card.y }}
                  >
                    <p className="aq-pv-k">
                      <span>{card.label}</span>
                    </p>
                    <p className="aq-pv-addr">{card.address}</p>
                    <p className="aq-pv-meta">{card.meta}</p>
                  </article>
                ))}
                <ul className="aq-pv-legend">
                  <li>
                    <span className="aq-pv-swatch aq-pv-swatch-risk" aria-hidden="true" />
                    Main trail
                  </li>
                  <li>
                    <span className="aq-pv-swatch aq-pv-swatch-silver" aria-hidden="true" />
                    Other transfers
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="method" className="aq-method" aria-labelledby="method-heading">
          <h2 id="method-heading">How a case comes together</h2>
          <div className="aq-grid">
            {FEATURES.map((feature) => (
              <article key={feature.num} className="aq-cell">
                <p className="aq-num">{feature.num}</p>
                <h3>{feature.title}</h3>
                <p className="aq-copy">{feature.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="aq-trust" aria-labelledby="aq-trust-line">
          <p id="aq-trust-line">Only public data. Every red thread has a source you can click.</p>
          <Link href="/app/case/demo" className="aq-btn">
            Open the demo case
          </Link>
        </section>

        <footer id="docs" className="aq-footer">
          <p>Aquila · Grok Build Hackathon Vienna 2026</p>
          <p>Public data only. Investigative aid, not legal evidence.</p>
        </footer>
      </div>
      <Reveal selector=".lp-frame > section, .aq-cell" />
    </main>
  );
}
