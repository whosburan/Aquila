import Link from "next/link";
import { Logo } from "@/board/Logo";
import { TraceForm } from "@/board/TraceForm";

const PREVIEW_CARDS = [
  {
    label: "SUBJECT",
    address: "0x7a3f…f91c",
    meta: "3.1 ETH",
    x: "16%",
    y: "24%",
    tone: "subject" as const,
  },
  {
    label: "MIXER",
    address: "0xd41c…02ab",
    meta: "42.8 ETH in 3 days",
    x: "44%",
    y: "50%",
    tone: "risk" as const,
    tag: "HIGH",
  },
  {
    label: "FRESH WALLET",
    address: "0x55f2…b913",
    meta: "24.6 ETH",
    x: "78%",
    y: "74%",
  },
  {
    label: "EXCHANGE DEPOSIT",
    address: "0x90be…7c1e",
    meta: "18.0 ETH",
    x: "78%",
    y: "22%",
  },
  {
    label: "LINKED",
    address: "0x1e07…aa30",
    meta: "2 hops",
    x: "16%",
    y: "76%",
  },
];

const FEATURES = [
  {
    num: "01",
    title: "Trace the transactions",
    copy: "Follow funds hop by hop across wallets, mixers and exchange deposits. Suspicious flows are drawn in red.",
  },
  {
    num: "02",
    title: "Link the identities",
    copy: "Public posts on X that mention a wallet or a name appear next to the money, each with its source.",
  },
  {
    num: "03",
    title: "Hand over the case file",
    copy: "One export with the map, the flagged flows and every source, ready for the financial police.",
  },
];

function Corner({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M6 0.5V11.5M0.5 6H11.5" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

function HalftoneEagle() {
  return (
    <svg
      className="aq-eagle"
      viewBox="8 8 56 66"
      width="440"
      height="520"
      role="img"
      aria-label="Halftone eagle head in profile"
    >
      <defs>
        <clipPath id="aq-eagle-clip" clipPathUnits="userSpaceOnUse">
          <path d="M14 74C11 42 12 26 22 17C27 13 33 11 40 12L48 15C55 16 60.5 22 60.5 30C60.5 33 59 36 57 37C57 33 55.5 30.5 52 30.5L46 31C43 34 40 35.5 37 36.5L35 74Z" />
        </clipPath>
        <pattern id="aq-eagle-dots" width="1.1" height="1.1" patternUnits="userSpaceOnUse">
          <circle cx="0.55" cy="0.55" r="0.22" fill="#D9DBDE" />
        </pattern>
        <pattern
          id="aq-eagle-dots-45"
          width="1.5"
          height="1.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <circle cx="0.75" cy="0.75" r="0.36" fill="#D9DBDE" />
        </pattern>
        <pattern
          id="aq-eagle-dots-hi"
          width="0.9"
          height="0.9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(15)"
        >
          <circle cx="0.45" cy="0.45" r="0.38" fill="#E8E9EB" />
        </pattern>
        <radialGradient id="aq-eagle-glow" cx="0.7" cy="0.3" r="0.6">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#000000" />
        </radialGradient>
        <mask id="aq-eagle-glow-mask" maskUnits="userSpaceOnUse" x="8" y="8" width="56" height="66">
          <rect x="8" y="8" width="56" height="66" fill="url(#aq-eagle-glow)" />
        </mask>
      </defs>
      <g clipPath="url(#aq-eagle-clip)">
        <rect x="8" y="8" width="56" height="66" fill="url(#aq-eagle-dots)" opacity="0.55" />
        <rect
          x="8"
          y="8"
          width="56"
          height="66"
          fill="url(#aq-eagle-dots-45)"
          mask="url(#aq-eagle-glow-mask)"
        />
        <ellipse cx="33" cy="17.5" rx="9" ry="4.2" fill="url(#aq-eagle-dots-hi)" />
        <ellipse cx="52" cy="21.5" rx="7" ry="3.2" fill="url(#aq-eagle-dots-hi)" />
        <rect className="aq-scan" x="8" y="12" width="56" height="1.2" fill="#E8E9EB" opacity="0.25" />
        <path
          d="M34.5 23.2C38 19.8 45.5 19.4 49.5 22.4"
          fill="none"
          stroke="#0E0F11"
          strokeOpacity="0.85"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="41.5" cy="26" r="2.4" fill="#0E0F11" />
        <circle cx="42.4" cy="25.2" r="0.7" fill="#D9DBDE" />
        <circle cx="49.2" cy="19.6" r="0.55" fill="#8A8F96" />
      </g>
    </svg>
  );
}

function Dial() {
  return (
    <svg className="aq-dial" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="none" stroke="#8A8F96" strokeWidth="1" />
      <circle
        cx="24"
        cy="24"
        r="15"
        fill="none"
        stroke="#8A8F96"
        strokeWidth="1"
        strokeDasharray="2 2.5"
      />
      <path d="M24 9 L25.5 24 L24 39 L22.5 24 Z" fill="#D9DBDE" />
    </svg>
  );
}

export default function Home() {
  return (
    <main>
      <div className="aq-hero-wrap">
        <section className="aq-hero" aria-labelledby="aq-hero-title">
          <header className="aq-header">
            <Link href="/" className="aq-lockup" aria-label="Aquila home">
              <Logo size={32} withWordmark={false} />
              <span className="aq-lockup-word">Aquila</span>
            </Link>
            <nav className="aq-nav" aria-label="Sections">
              <a href="#product">Product</a>
              <a href="#method">Method</a>
              <a href="#docs">Docs</a>
            </nav>
            <div className="aq-header-end">
              <button type="button" className="aq-signin">
                Sign in
              </button>
              <Link href="/app/case/mock" className="aq-open">
                <span className="aq-open-dot" aria-hidden="true" />
                Open app
              </Link>
            </div>
          </header>

          <div className="aq-stage-wrap">
            <p className="aq-def">
              <span className="aq-def-word">a·qui·la</span> <span className="aq-def-pos">n.</span>
              <br />
              The eagle. Sees the whole field, strikes on one detail.
            </p>
            <h1 id="aq-hero-title" className="aq-stage">
              <span className="aq-stage-a">Follow the</span>
              <span className="aq-eagle-slot">
                <HalftoneEagle />
              </span>
              <span className="aq-stage-b">
                <em>money</em>.
              </span>
            </h1>
            <svg
              className="aq-hairs"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M76 16 L62 30" />
              <path d="M18 40 L42 33" />
              <path d="M78 62 L54 52" />
            </svg>
            <p className="aq-label aq-label-eth">
              <span className="aq-label-val">
                <span className="aq-sq" aria-hidden="true" />
                42.8 ETH
              </span>
              <span className="aq-label-key">FLAGGED THIS WEEK</span>
            </p>
            <p className="aq-label aq-label-wallets">
              <span className="aq-label-val">
                <span className="aq-sq" aria-hidden="true" />
                1,204
              </span>
              <span className="aq-label-key">WALLETS WATCHED</span>
            </p>
            <p className="aq-label aq-label-hops">
              <span className="aq-label-val">
                <span className="aq-sq aq-sq-risk" aria-hidden="true" />
                3 HOPS
              </span>
              <span className="aq-label-key">TO EXCHANGE</span>
            </p>
          </div>

          <div className="aq-bottom">
            <div className="aq-pitch">
              <p>
                Aquila traces crypto wallets for investigators: where the money moves, which wallets
                it touches, and who talks about it in public.
              </p>
              <div className="aq-pitch-actions">
                <Link href="/app/case/mock" className="aq-pill">
                  Start a trace →
                </Link>
                <Link href="/app/case/mock" className="aq-sample">
                  See a sample case
                </Link>
              </div>
            </div>
            <div className="aq-fig">
              <div>
                <p className="aq-caption">Fig. 1 — Aquila chrysaetos</p>
                <p className="aq-fig-meta">PUBLIC DATA ONLY · ON-CHAIN + X</p>
              </div>
              <Dial />
            </div>
          </div>
        </section>
      </div>

      <TraceForm />

      <div className="aq-frame">
        <Corner className="aq-plus aq-plus-tl" />
        <Corner className="aq-plus aq-plus-tr" />
        <Corner className="aq-plus aq-plus-bl" />
        <Corner className="aq-plus aq-plus-br" />

        <section id="product" className="aq-product" aria-label="Preview of the Aquila app">
          <div className="aq-window">
            <div className="aq-window-bar">
              <p className="aq-crumbs">
                <span>Cases</span>
                <span className="aq-slash">/</span>
                <span>Case 0142</span>
              </p>
              <span className="aq-demo">Demo data</span>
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
                  <path d="M16 24 L44 50" stroke="#B3261E" />
                  <path d="M44 50 L78 74" stroke="#B3261E" />
                  <path d="M44 50 L78 22" stroke="#B3261E" />
                  <path d="M16 24 L16 76" stroke="#8A8F96" />
                </svg>
                {PREVIEW_CARDS.map((card) => (
                  <article
                    key={card.address}
                    className={card.tone ? `aq-pv-card aq-pv-${card.tone}` : "aq-pv-card"}
                    style={{ left: card.x, top: card.y }}
                  >
                    <p className="aq-pv-k">
                      <span>{card.label}</span>
                      {card.tag ? <span className="aq-pv-tag">{card.tag}</span> : null}
                    </p>
                    <p className="aq-pv-addr">{card.address}</p>
                    <p className="aq-pv-meta">{card.meta}</p>
                  </article>
                ))}
                <ul className="aq-pv-legend">
                  <li>
                    <span className="aq-pv-swatch aq-pv-swatch-risk" aria-hidden="true" />
                    Suspicious
                  </li>
                  <li>
                    <span className="aq-pv-swatch aq-pv-swatch-silver" aria-hidden="true" />
                    Normal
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
          <Link href="/app/case/mock" className="aq-btn">
            See a sample case
          </Link>
        </section>

        <footer id="docs" className="aq-footer">
          <p>Aquila · Grok Build Hackathon Vienna 2026</p>
          <p>Design draft with Claude, built with Grok</p>
        </footer>
      </div>
    </main>
  );
}
