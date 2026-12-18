import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { getDb } from "@/db/index";
import { fetchCached, readCache, writeCache } from "@/db/cache";

test("cache keeps a URL until the next UTC day", () => {
  const key = `https://example.test/cache/${crypto.randomUUID()}`;
  writeCache(key, "body", new Date("2026-12-17T23:00:00.000Z"));
  assert.equal(readCache(key, new Date("2026-12-17T23:30:00.000Z")), "body");
  assert.equal(readCache(key, new Date("2026-12-18T00:00:00.000Z")), null);
});

test("fetchCached keys the full URL and skips the network on a same-day hit", async () => {
  const url = `https://example.test/fetch/${crypto.randomUUID()}?q=1`;
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    return new Response("hello", { status: 201 });
  };
  const firstDay = new Date("2026-12-18T12:00:00.000Z");
  const first = await fetchCached(url, undefined, { fetchImpl, now: firstDay });
  const second = await fetchCached(url, undefined, { fetchImpl, now: firstDay });
  const nextDay = await fetchCached(url, undefined, {
    fetchImpl,
    now: new Date("2026-12-19T00:00:00.000Z"),
  });

  assert.equal(first.network, true);
  assert.equal(first.status, 201);
  assert.equal(first.body, "hello");
  assert.equal(second.network, false);
  assert.equal(second.body, "hello");
  assert.equal(nextDay.network, true);
  assert.equal(calls, 2);

  const row = getDb()
    .prepare("SELECT cache_key, body FROM api_cache WHERE cache_key = ?")
    .get(url) as { cache_key: string; body: string };
  assert.equal(row.cache_key, url);
  assert.equal(JSON.parse(row.body).body, "hello");
  assert.equal(JSON.parse(row.body).status, 201);
});
