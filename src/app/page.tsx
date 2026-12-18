import Link from "next/link";
import { Logo } from "@/board/Logo";
import { AsciiSeal } from "@/board/AsciiSeal";
import { Reveal } from "@/board/Reveal";
import { ThemeToggle } from "@/board/ThemeToggle";
import "./landing.css";
import demo from "../../data/demo/case.json";

/** Every number on this page comes from the saved demo case, so it can't drift from what the app shows. */
const nodes = demo.nodes as { id: string; address?: string; title: string }[];
const links = demo.edges as {
  from: string;
  to: string;
  kind: string;
  amount?: { value: string; usd?: number };
}[];
const eth = (link?: (typeof links)[number]) =>
  `${Math.round(Number(link?.amount?.value ?? 0)).toLocaleString("en-US")} ETH`;
const short = (value = "") => `${value.slice(0, 6)}…${value.slice(-4)}`;
const addressOf = (id = "") =>
  short(nodes.find((node) => node.id === id)?.address);

const swap = links.find((link) => link.kind === "inference");
const deposit = links.find((link) => link.to === swap?.from);
const toDepositor = links.find((link) => link.to === deposit?.from);
const source = links.find(
  (link) => link.to === toDepositor?.from && link.kind === "transfer",
);
const swapped = `$${((swap?.amount?.usd ?? 0) / 1e6).toFixed(1)}M`;
const wallets = nodes.filter((node) => node.address).length;

const PREVIEW_CARDS = [
  {
    label: "BYBIT EXPLOITER 1",
    address: addressOf(source?.from),
    meta: `sent ${eth(source)}`,
    x: "16%",
    y: "22%",
  },
  {
    label: "FBI-LISTED WALLET",
    address: short(demo.seed.address),
    meta: `sent ${eth(toDepositor)}`,
    x: "44%",
    y: "44%",
    tone: "subject" as const,
  },
  {
    label: "HACK ADDRESS",
    address: addressOf(toDepositor?.to),
    meta: `sent ${eth(deposit)}`,
    x: "78%",
    y: "22%",
    tone: "risk" as const,
  },
  {
    label: "THORCHAIN ROUTER",
    address: addressOf(deposit?.to),
    meta: "swap to Bitcoin",
    x: "78%",
    y: "62%",
  },
  {
    label: "BITCOIN ADDRESS",
    address: addressOf(swap?.to),
    meta: "on Bybit's hack list",
    x: "40%",
    y: "80%",
    tone: "risk" as const,
  },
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

const STATS = [
  { value: swapped, label: "followed into Bitcoin" },
  { value: String(wallets), label: "addresses in the demo case" },
  { value: "2 hops", label: "from an FBI-listed wallet", risk: true },
];

/** Chains and sources Aquila reads, set as plain gray wordmarks. */
const SOURCES = [
  "Ethereum",
  "Arbitrum",
  "Base",
  "Bitcoin",
  "THORChain",
  "Blockscout",
  "Etherscan",
  "X",
  "Grok",
];

function Chevron() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path
        d="M6 3.5L10.5 8L6 12.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Home() {
  return (
    <main className="lp">
      <header className="lp-nav">
        <div className="lp-nav-in">
          <Link href="/" className="lp-brand" aria-label="Aquila home">
            <Logo size={24} withWordmark={false} />
            <span>Aquila</span>
          </Link>
          <nav className="lp-links" aria-label="Sections">
            <a href="#product">Example</a>
            <a href="#method">How it works</a>
            <a href="https://github.com/whosburan/Aquila">Source</a>
          </nav>
          <div className="lp-nav-end">
            <ThemeToggle />
            <Link href="/app/case/demo" className="lp-btn lp-btn-ghost">
              Demo case
            </Link>
            <Link href="/app/investigate" className="lp-btn lp-btn-solid">
              Open app
            </Link>
          </div>
        </div>
      </header>

      <section className="lp-hero" data-seal-area aria-labelledby="lp-title">
        <div className="lp-hero-bg" aria-hidden="true">
          <div className="lp-glow" />
          <div className="lp-hero-seal">
            <AsciiSeal />
          </div>
        </div>
        <div className="lp-hero-in">
          <Link
            href="/app/case/demo"
            className="lp-pill lp-in"
            style={{ animationDelay: "0ms" }}
          >
            <span className="lp-pill-tag">
              <span className="lp-pill-dot" aria-hidden="true" />
              Live
            </span>
            <span>Bybit hack traced into Bitcoin</span>
            <Chevron />
          </Link>
          <h1
            id="lp-title"
            className="lp-in"
            style={{ animationDelay: "80ms" }}
          >
            Follow the money.
          </h1>
          <p className="lp-sub lp-in" style={{ animationDelay: "160ms" }}>
            Wallet tracing for investigators. Every line has a source.
          </p>
          <Link href="/app/investigate" className="lp-open lp-in" style={{ animationDelay: "240ms" }}>
            Open app
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <Link
            href="/app/case/demo"
            className="lp-textlink lp-in"
            style={{ animationDelay: "320ms" }}
          >
            View demo case
            <Chevron />
          </Link>
        </div>
      </section>

      <section
        className="lp-marquee"
        aria-label="Chains and sources Aquila reads"
      >
        <div className="lp-marquee-track">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1 ? true : undefined}>
              {SOURCES.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          ))}
        </div>
      </section>

      <section
        id="product"
        className="lp-section"
        aria-labelledby="product-heading"
      >
        <h2 id="product-heading" className="lp-h2">
          Trace funds across chains.
          <span> Every line has a receipt.</span>
        </h2>
        <div className="lp-window">
          <div className="lp-window-bar">
            <span className="lp-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <p className="lp-crumbs">
              <span>Traces</span>
              <span className="lp-slash">/</span>
              <span>{short(demo.seed.address)}</span>
            </p>
            <span className="lp-tag">Recorded real case</span>
          </div>
          <div className="lp-board">
            <div className="lp-board-in">
              <svg
                className="lp-wires"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M16 22 L44 44" />
                <path d="M44 44 L78 22" />
                <path d="M78 22 L78 62" />
                <path d="M78 62 L40 80" className="lp-wire-guess" />
              </svg>
              {PREVIEW_CARDS.map((card) => (
                <article
                  key={card.label}
                  className={
                    card.tone ? `lp-card lp-card-${card.tone}` : "lp-card"
                  }
                  style={{ left: card.x, top: card.y }}
                >
                  <p className="lp-card-k">{card.label}</p>
                  <p className="lp-card-addr">{card.address}</p>
                  <p className="lp-card-meta">{card.meta}</p>
                </article>
              ))}
            </div>
            <ul className="lp-legend">
              <li>
                <span className="lp-swatch lp-swatch-risk" aria-hidden="true" />
                Main trail
              </li>
              <li>
                <span
                  className="lp-swatch lp-swatch-guess"
                  aria-hidden="true"
                />
                Swap, inferred
              </li>
            </ul>
          </div>
        </div>
        <p className="lp-lead">
          Aquila followed {swapped} from an FBI-listed wallet
          <span> into Bitcoin in two hops.</span>
        </p>
        <ul className="lp-stats" aria-label="The demo case in numbers">
          {STATS.map((stat) => (
            <li key={stat.label}>
              <span className={stat.risk ? "lp-stat-v lp-risk" : "lp-stat-v"}>
                {stat.value}
              </span>
              <span className="lp-stat-k">{stat.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="method"
        className="lp-section"
        aria-labelledby="method-heading"
      >
        <h2 id="method-heading" className="lp-h2">
          How a case comes together.
          <span> Three steps, one case file.</span>
        </h2>
        <div className="lp-grid">
          {FEATURES.map((feature) => (
            <article key={feature.num} className="lp-cell">
              <p className="lp-num">{feature.num}</p>
              <h3>{feature.title}</h3>
              <p className="lp-copy">{feature.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="lp-final" aria-labelledby="final-heading">
        <div className="lp-final-bg" aria-hidden="true" />
        <h2 id="final-heading">
          Only public data.
          <span>Every red thread has a source you can click.</span>
        </h2>
        <div className="lp-final-actions">
          <Link
            href="/app/investigate"
            className="lp-btn lp-btn-solid lp-btn-lg"
          >
            Start a trace
          </Link>
          <Link href="/app/case/demo" className="lp-btn lp-btn-ghost lp-btn-lg">
            Open the demo case
          </Link>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-footer-in">
          <p className="lp-footer-brand">
            <Logo size={18} withWordmark={false} />
            Aquila · Grok Build Hackathon Vienna 2026
          </p>
          <p>Public data only. Investigative aid, not legal evidence.</p>
        </div>
      </footer>
      <Reveal selector=".lp-section > *, .lp-final" />
    </main>
  );
}
