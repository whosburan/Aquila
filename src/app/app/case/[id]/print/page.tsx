import PrintButton from "@/board/PrintButton";
import { REPORT_FOOTER, buildReport, loadCase } from "@/board/report";
import type { ReportLink, ReportParty } from "@/board/report";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: `Aquila – Case ${id}` };
}

function Party({ party }: { party: ReportParty }) {
  if (party.title === "named in source") return <>named in source</>;
  return (
    <>
      <span>{party.title}</span>
      {party.address ? <code>{party.address}</code> : null}
    </>
  );
}

function EvidenceLinks({ links }: { links: ReportLink[] }) {
  if (links.length === 0) return <>—</>;
  return (
    <ul>
      {links.map((link) => (
        <li key={link.href}>
          <a href={link.href}>{link.label}</a>
        </li>
      ))}
    </ul>
  );
}

export default async function PrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const found = await loadCase(id);
  if (!found) notFound();
  const report = buildReport(found);

  return (
    <main className="aq-report">
      <style>{`
        body:has(.aq-report) {
          background: #ffffff;
          color: var(--ink, #0a0a0a);
        }
        .aq-report {
          box-sizing: border-box;
          min-height: 100vh;
          margin: 0 auto;
          max-width: 960px;
          padding: 32px 24px 64px;
          background: #ffffff;
          color: var(--text-2, #4d4d4d);
          color-scheme: light;
          font-family: var(--font-geist-sans), Geist, system-ui, sans-serif;
          font-size: 15px;
          font-weight: 400;
          line-height: 1.6;
        }
        .aq-print-bar {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 20px;
        }
        .aq-print-btn {
          height: 36px;
          padding: 0 14px;
          border: 0;
          border-radius: var(--r-control, 6px);
          background: var(--ink, #0a0a0a);
          color: #ffffff;
          cursor: pointer;
          font-family: inherit;
          font-size: 14px;
          font-weight: 500;
          transition: background var(--ease, 150ms ease);
        }
        .aq-print-btn:hover { background: #262626; }
        .aq-print-btn:focus-visible {
          outline: 2px solid var(--accent, #5b6068);
          outline-offset: 2px;
        }
        .aq-report h1 {
          margin: 0 0 20px;
          color: var(--ink, #0a0a0a);
          font-size: 24px;
          font-weight: 600;
          letter-spacing: -0.03em;
          line-height: 1.2;
        }
        .aq-report h2 {
          margin: 28px 0 10px;
          color: var(--ink, #0a0a0a);
          font-size: 15px;
          font-weight: 600;
          letter-spacing: -0.01em;
          line-height: 1.3;
        }
        .aq-report p { margin: 0; }
        .aq-report dl {
          display: grid;
          gap: 8px;
          margin: 0;
        }
        .aq-report dl div {
          display: grid;
          grid-template-columns: 88px 1fr;
          gap: 12px;
          align-items: baseline;
        }
        .aq-report dt {
          margin: 0;
          color: var(--muted, #666666);
          font-family: var(--font-geist-mono), "Geist Mono", ui-monospace, monospace;
          font-size: 11px;
          font-weight: 500;
          letter-spacing: 0.06em;
          line-height: 1.4;
          text-transform: uppercase;
        }
        .aq-report dd {
          margin: 0;
          color: var(--ink, #0a0a0a);
        }
        .aq-report code,
        .aq-report a,
        .aq-report time {
          font-family: var(--font-geist-mono), "Geist Mono", ui-monospace, monospace;
          font-size: 12px;
          font-weight: 400;
          font-variant-numeric: tabular-nums;
        }
        .aq-report code {
          color: var(--ink, #0a0a0a);
          overflow-wrap: anywhere;
        }
        .aq-report a {
          color: var(--accent, #5b6068);
          overflow-wrap: anywhere;
          text-decoration: none;
        }
        .aq-report a:hover { text-decoration: underline; }
        .aq-report a:focus-visible {
          outline: 2px solid var(--accent, #5b6068);
          outline-offset: 2px;
        }
        .aq-table-wrap {
          overflow: hidden;
          border: 1px solid var(--line, #eaeaea);
          border-radius: var(--r-card, 8px);
        }
        .aq-report table {
          width: 100%;
          border-collapse: collapse;
          color: var(--ink, #0a0a0a);
          font-size: 13px;
          line-height: 1.4;
        }
        .aq-report caption {
          position: absolute;
          width: 1px;
          height: 1px;
          margin: -1px;
          padding: 0;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }
        .aq-report th,
        .aq-report td {
          padding: 10px 12px;
          border-top: 1px solid var(--line, #eaeaea);
          text-align: left;
          vertical-align: top;
        }
        .aq-report thead th {
          height: 36px;
          padding-top: 0;
          padding-bottom: 0;
          border-top: 0;
          background: var(--surface, #fafafa);
          color: var(--muted, #666666);
          font-family: var(--font-geist-mono), "Geist Mono", ui-monospace, monospace;
          font-size: 11px;
          font-weight: 500;
          letter-spacing: 0.06em;
          line-height: 36px;
          text-transform: uppercase;
        }
        .aq-report td code { display: block; margin-top: 4px; }
        .aq-report td.num,
        .aq-report th.num { text-align: right; }
        .aq-report ul,
        .aq-report ol { margin: 0; padding-left: 18px; }
        .aq-report td ul { padding-left: 0; list-style: none; }
        .aq-report td li + li { margin-top: 4px; }
        .aq-report li + li { margin-top: 8px; }
        .aq-report time {
          display: block;
          margin-bottom: 2px;
          color: var(--ink, #0a0a0a);
        }
        .aq-report footer {
          margin-top: 36px;
          padding-top: 16px;
          border-top: 1px solid var(--line, #eaeaea);
          color: var(--muted, #666666);
          font-size: 13px;
        }
        @media (prefers-reduced-motion: reduce) {
          .aq-print-btn { transition: none; }
        }
        @media print {
          .aq-print-bar { display: none; }
          .aq-report { max-width: none; padding: 0; }
          .aq-report a { text-decoration: underline; }
          @page { margin: 16mm; }
        }
      `}</style>
      <div className="aq-print-bar">
        <PrintButton />
      </div>
      <article>
        <h1>Aquila case {report.id}</h1>
        <dl>
          <div>
            <dt>Address</dt>
            <dd>
              <code>{report.seed.address}</code>
            </dd>
          </div>
          <div>
            <dt>Chains</dt>
            <dd>{report.seed.chains.join(", ")}</dd>
          </div>
          <div>
            <dt>Depth</dt>
            <dd>{report.seed.depth}</dd>
          </div>
        </dl>

        <h2>Summary</h2>
        <p>{report.summary}</p>

        <h2 id="findings">Findings</h2>
        <div className="aq-table-wrap">
          <table aria-labelledby="findings">
            <caption>Findings</caption>
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col">From</th>
                <th scope="col">To</th>
                <th scope="col" className="num">
                  Amount
                </th>
                <th scope="col">Status</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {report.findings.length === 0 ? (
                <tr>
                  <td colSpan={6}>No findings.</td>
                </tr>
              ) : (
                report.findings.map((row, index) => (
                  <tr key={`${row.kind}-${row.status}-${index}`}>
                    <td>{row.kind}</td>
                    <td>
                      <Party party={row.from} />
                    </td>
                    <td>
                      <Party party={row.to} />
                    </td>
                    <td className="num">
                      <code>{row.amount}</code>
                    </td>
                    <td>{row.status}</td>
                    <td>
                      <EvidenceLinks links={row.evidence} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <h2>Sources</h2>
        {report.sources.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {report.sources.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        )}

        <h2>Timeline</h2>
        {report.timeline.length === 0 ? (
          <p>No timeline yet.</p>
        ) : (
          <ol>
            {report.timeline.map((entry, index) => (
              <li key={`${entry.time}-${index}`}>
                <time dateTime={entry.time}>{entry.time}</time>
                {entry.event} <EvidenceLinks links={entry.evidence} />
              </li>
            ))}
          </ol>
        )}

        <h2>Open questions</h2>
        {report.openQuestions.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {report.openQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        )}

        <footer>
          <p>{REPORT_FOOTER}</p>
        </footer>
      </article>
    </main>
  );
}
