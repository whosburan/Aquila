import { osintIds, type PreparedFinding } from "@/agents/osint";
import { isXUrl } from "@/agents/text";
import type { CaseNode, SourceType } from "@/contracts/types";
import { LABEL_SOURCES } from "@/labels/classify";

/**
 * Public reporting on incidents our label lists already identify. Grok finds the rest.
 * Nothing here is trusted as written: each page is opened during the run, and a quote that is
 * no longer there drops the source.
 */
interface KnownSource {
  url: string;
  claim: string;
  quote: string;
  date: string;
  sourceType: SourceType;
  /** Which wallet the source is about. */
  about: "listed-by-fbi" | "incident" | "bitcoin";
}

const BYBIT_2025: KnownSource[] = [
  {
    url: LABEL_SOURCES.ic3,
    claim: "FBI lists this address in its notice on the $1.5 billion Bybit hack",
    quote: "North Korea Responsible for $1.5 Billion Bybit Hack",
    date: "2025-02-26",
    sourceType: "official",
    about: "listed-by-fbi",
  },
  {
    url: "https://x.com/Bybit_Official/status/1892965292931702929",
    claim: "Bybit reports unauthorized activity in one of its ETH cold wallets",
    quote: "Bybit detected unauthorized activity involving one of our ETH cold wallets",
    date: "2025-02-21",
    sourceType: "official",
    about: "incident",
  },
  {
    url: "https://x.com/arkham/status/1893033424224411885",
    claim: "Arkham says ZachXBT tied the Bybit attack to the Lazarus Group",
    quote: "submitted definitive proof that this attack on Bybit was performed by the LAZARUS GROUP",
    date: "2025-02-21",
    sourceType: "researcher",
    about: "incident",
  },
  {
    url: "https://x.com/SlowMist_Team/status/1892963250385592345",
    claim: "SlowMist publishes the first hacker addresses",
    quote: "has been exploited, we are following up, please stay tuned",
    date: "2025-02-21",
    sourceType: "researcher",
    about: "incident",
  },
  {
    url: "https://www.elliptic.co/blog/bybit-hack-largest-in-history",
    claim: "Elliptic puts the theft at about $1.46 billion",
    quote: "approximately $1.46 billion in cryptoassets were stolen from Bybit",
    date: "2025-02-21",
    sourceType: "researcher",
    about: "incident",
  },
  {
    url: "https://www.trmlabs.com/resources/blog/the-bybit-hack-following-north-koreas-largest-exploit",
    claim: "TRM Labs says most of the stolen Ethereum was converted directly into Bitcoin",
    quote: "the majority has now been converted directly into Bitcoin",
    date: "2025-02-26",
    sourceType: "researcher",
    about: "bitcoin",
  },
];

function target(about: KnownSource["about"], nodes: CaseNode[]): CaseNode | undefined {
  if (about === "listed-by-fbi") return nodes.find((node) => node.label?.source === LABEL_SOURCES.ic3);
  if (about === "bitcoin")
    return nodes.find((node) => node.meta?.network === "bitcoin" && node.label?.source === LABEL_SOURCES.bybit);
  return nodes.find((node) => /^Bybit Exploiter/i.test(node.label?.name ?? "")) ?? target("listed-by-fbi", nodes);
}

export function knownFindings(nodes: CaseNode[]): PreparedFinding[] {
  return BYBIT_2025.flatMap((source) => {
    const node = target(source.about, nodes);
    if (!node) return [];
    return [
      {
        about: node.id,
        title: source.claim,
        claim: source.claim,
        url: source.url,
        quote: source.quote,
        date: source.date,
        sourceType: source.sourceType,
        kind: isXUrl(source.url) ? ("post" as const) : ("article" as const),
        ...osintIds(source.url),
      },
    ];
  });
}
