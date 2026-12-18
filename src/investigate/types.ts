export type Risk = "high" | "medium" | "low" | "subject" | "unknown";

export type Chain = "ethereum" | "arbitrum" | "base";

export interface Source {
  label: string;
  url: string;
  kind:
    | "tx"
    | "news"
    | "registry"
    | "x"
    | "forum"
    | "github"
    | "domain"
    | "label-list";
  date?: string;
}

export interface Wallet {
  id: string;
  address: string;
  chain: Chain;
  label: string;
  risk: Risk;
  balance: string;
  received: string;
  sent: string;
  hops: number;
  firstSeen: string;
  note: string;
  tags: string[];
  sources: Source[];
}

export interface Flow {
  id: string;
  from: string;
  to: string;
  amount: string;
  token: string;
  usd: number;
  time: string;
  hash: string;
  kind: "transfer" | "bridge" | "likely-same-owner";
  suspicious: boolean;
  confidence?: number;
}

export interface Post {
  id: string;
  platform: "x" | "telegram" | "reddit" | "forum";
  handle: string;
  date: string;
  text: string;
  url: string;
  mentions: string[];
  stance: "flagging" | "promoting" | "neutral";
  reach: number;
}

export interface NetworkHit {
  id: string;
  entity: string;
  entityKind:
    | "company"
    | "person-named-in-source"
    | "domain"
    | "handle"
    | "wallet";
  title: string;
  snippet: string;
  source: Source;
  relatesTo: string[];
  confidence: number;
  group: "news" | "registry" | "code" | "domains" | "forums" | "sanctions";
}

export interface Investigation {
  id: string;
  query: string;
  queryKind: "wallet" | "name" | "company";
  subjectWalletId: string;
  subjectName: string;
  risk: Risk;
  summary: string;
  stats: {
    totalIn: string;
    totalOut: string;
    wallets: number;
    hops: number;
    posts: number;
    hits: number;
  };
  wallets: Wallet[];
  flows: Flow[];
  posts: Post[];
  network: NetworkHit[];
}
