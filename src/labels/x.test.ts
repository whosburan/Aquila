import assert from "node:assert/strict";
import test from "node:test";
import { findXAccount, X_ACCOUNTS, X_SEARCH_HANDLES } from "./x-accounts";
import { hasQuote } from "./source-text";
import { confirmXPost, xPostId } from "./x-post";

const reply = (status: number, body: unknown = {}) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

const embed = (handle: string) => ({
  author_url: `https://x.com/${handle}`,
  html: `<blockquote><p lang="en">Funds moved &amp; split<br><br>“fast”</p>&mdash; Name (@${handle}) <a href="https://x.com/${handle}/status/12345">August 14, 2023</a></blockquote>\n`,
});

test("the account list is unique, sourced, and fits xAI's limit", () => {
  assert.equal(new Set(X_ACCOUNTS.map((a) => a.handle.toLowerCase())).size, X_ACCOUNTS.length);
  assert.equal(X_SEARCH_HANDLES.length, 20);
  for (const a of X_ACCOUNTS) {
    assert.match(a.handle, /^[A-Za-z0-9_]{1,15}$/);
    assert.match(a.proof, /^https:\/\//);
  }
  assert.equal(findXAccount("@ZachXBT")?.sourceType, "researcher");
  assert.equal(findXAccount("zachxbt_"), null);
});

test("only real X post links have an id", () => {
  assert.equal(xPostId("https://x.com/FBI/status/12345?s=20"), "12345");
  assert.equal(xPostId("https://twitter.com/i/web/status/12345"), "12345");
  for (const bad of [
    "https://x.com.evil.example/FBI/status/12345",
    "https://x.com@evil.example/FBI/status/12345",
    "http://x.com/FBI/status/12345",
    "https://x.com/FBI",
    "not a link",
  ])
    assert.equal(xPostId(bad), null, bad);
});

test("the real author decides the source type, not the handle in the link", async () => {
  const post = await confirmXPost("https://x.com/FBI/status/12345", reply(200, embed("someone_else")));
  assert.ok(typeof post === "object");
  assert.equal(post.url, "https://x.com/someone_else/status/12345");
  assert.equal(post.sourceType, "forum");
  assert.equal(post.date, "2023-08-14");
  assert.equal(post.text, "Funds moved & split “fast”");
  assert.equal(hasQuote(post, 'split "fast"'), true);
  assert.equal(hasQuote(post, "funds were frozen"), false);
  assert.equal(hasQuote(post, " "), false);

  const trusted = await confirmXPost("https://x.com/i/status/12345", reply(200, embed("zachxbt")));
  assert.equal(typeof trusted === "object" && trusted.sourceType, "researcher");
});

test("a missing post differs from a failed check", async () => {
  const link = "https://x.com/FBI/status/12345";
  assert.equal(await confirmXPost(link, reply(404)), "missing");
  assert.equal(await confirmXPost(link, reply(500)), "unchecked");
  assert.equal(await confirmXPost(link, reply(200, {})), "unchecked");
  const down = (async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  assert.equal(await confirmXPost(link, down), "unchecked");
  assert.equal(await confirmXPost("https://example.org/post", down), "missing");
});
