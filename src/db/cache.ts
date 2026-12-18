import { getDb } from "@/db/index";

const CACHE_TABLE = `
CREATE TABLE IF NOT EXISTS api_cache (
  cache_key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
`;

let tableReady = false;

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function database() {
  let last: unknown;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      const db = getDb();
      db.pragma("busy_timeout = 5000");
      if (!tableReady) {
        db.exec(CACHE_TABLE);
        tableReady = true;
      }
      return db;
    } catch (error) {
      last = error;
      tableReady = false;
      const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
      if (code !== "SQLITE_BUSY" && code !== "SQLITE_LOCKED" && !String(error).includes("no such table")) {
        throw error;
      }
      sleep(25 * (attempt + 1));
    }
  }
  throw last;
}

/**
 * Only answers worth repeating are stored: success, or a 404 for an address nobody has used.
 * Caching a refusal or an outage would repeat it for the rest of the UTC day.
 */
function worthKeeping(status: number): boolean {
  return (status >= 200 && status < 300) || status === 404;
}

/** The cache key is the request URL without its API key, so no secret ends up in the database. */
export function cacheKey(url: string): string {
  return url.replace(/([?&])apikey=[^&]*/i, "$1apikey=");
}

interface StoredResponse {
  status: number;
  body: string;
}

export interface CachedHttpResult {
  status: number;
  body: string;
  network: boolean;
  blocked?: boolean;
}

function utcDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function unpack(stored: string): StoredResponse | null {
  try {
    const value = JSON.parse(stored) as { status?: unknown; body?: unknown };
    if (typeof value.status !== "number" || typeof value.body !== "string") return null;
    return { status: value.status, body: value.body };
  } catch {
    return null;
  }
}

export function readCache(key: string, now: Date = new Date()): string | null {
  const row = database()
    .prepare("SELECT body, fetched_at FROM api_cache WHERE cache_key = ?")
    .get(key) as { body: string; fetched_at: string } | undefined;
  if (!row) return null;
  const fetched = new Date(row.fetched_at);
  if (Number.isNaN(fetched.getTime())) return null;
  if (utcDay(fetched) !== utcDay(now)) return null;
  return row.body;
}

export function writeCache(key: string, body: string, now: Date = new Date()): void {
  database()
    .prepare(
      `INSERT INTO api_cache (cache_key, body, fetched_at)
       VALUES (?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET
         body = excluded.body,
         fetched_at = excluded.fetched_at`,
    )
    .run(key, body, now.toISOString());
}

export async function fetchCached(
  url: string,
  init?: RequestInit,
  options?: {
    fetchImpl?: typeof fetch;
    now?: Date;
    allowNetwork?: () => boolean;
    /** Says no to a body that is really a refusal, for services that answer those with status 200. */
    keep?: (body: string) => boolean;
  },
): Promise<CachedHttpResult> {
  const now = options?.now ?? new Date();
  const key = cacheKey(url);
  const hit = readCache(key, now);
  if (hit !== null) {
    const stored = unpack(hit);
    if (stored && worthKeeping(stored.status)) return { status: stored.status, body: stored.body, network: false };
  }

  if (options?.allowNetwork && !options.allowNetwork()) {
    return { status: 0, body: "", network: false, blocked: true };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const response = await fetchImpl(url, init);
  const body = await response.text();
  if (worthKeeping(response.status) && (options?.keep?.(body) ?? true))
    writeCache(key, JSON.stringify({ status: response.status, body } satisfies StoredResponse), now);
  return { status: response.status, body, network: true };
}
