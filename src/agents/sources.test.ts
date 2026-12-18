import assert from "node:assert/strict";
import test from "node:test";
import { decideSource } from "@/agents/sources";

const quote = "The notice lists the address in the public report.";

test("a missing source is dropped and an unread source is downgraded", () => {
  assert.deepEqual(decideSource("missing", quote), { status: "drop", reason: "source missing" });
  assert.deepEqual(decideSource("unchecked", quote), { status: "downgrade" });
});

test("a page keeps the claim only when the quote is really there", () => {
  const page = { url: "https://news.example/a", text: `Intro. ${quote} End.`, addresses: [] };
  assert.equal(decideSource(page, quote).status, "ok");
  assert.deepEqual(decideSource({ ...page, text: "No such sentence." }, quote), {
    status: "drop",
    reason: "quote not in source",
  });
});

test("an X post uses the real author link", () => {
  const decided = decideSource(
    {
      id: "12345",
      url: "https://x.com/zachxbt/status/12345",
      handle: "zachxbt",
      text: quote,
      date: "2024-06-01",
      sourceType: "researcher",
    },
    quote,
  );
  assert.deepEqual(decided, {
    status: "ok",
    url: "https://x.com/zachxbt/status/12345",
    sourceType: "researcher",
    date: "2024-06-01",
  });
});
