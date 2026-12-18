import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { classifyEthLabel, dropKnownVenues, isExploitTag, mergeLabels, phishingName } from "./classify";
import { parseCsv, toCsv } from "./csv";

const A = "0x684d4b58Dc32af786BF6D572A792fF7A883428B9";

test("csv survives quotes, commas and newlines", () => {
  const rows = [["a,b", 'say "hi"'], ["line\nbreak", ""]];
  assert.deepEqual(parseCsv(toCsv(["x", "y"], rows)), [
    { x: "a,b", y: 'say "hi"' },
    { x: "line\nbreak", y: "" },
  ]);
});

test("the name tag decides the category, not the dataset label", () => {
  assert.deepEqual(classifyEthLabel("bilaxy", `Binance Dep: ${A}`), {
    name: "Binance deposit address",
    category: "exchange",
  });
  assert.equal(classifyEthLabel("bybit-exploit", "Bybit Exploiter 38")?.category, "exploiter");
  assert.equal(classifyEthLabel("ofac-sanctioned", "Ronin Bridge Exploiter")?.category, "exploiter");
  assert.equal(classifyEthLabel("ofac-sanctions-lists", "Tornado.Cash: 1,000 USDT")?.category, "mixer");
  assert.equal(classifyEthLabel("arbitrum", "Arbitrum: Old Bridge")?.category, "bridge");
});

test("untagged rows, tokens and individuals are skipped", () => {
  assert.equal(classifyEthLabel("deribit", ""), null);
  assert.equal(classifyEthLabel("multichain", "Multichain: anyLTC Token"), null);
  assert.equal(classifyEthLabel("sybil-delegate", "someone.eth"), null);
});

test("white hats are never called exploiters, and scam sites are not shown", () => {
  assert.equal(isExploitTag("RigoBlock Whitehat"), false);
  assert.equal(isExploitTag("Multichain Exploiter 4 (Whitehat)"), false);
  assert.equal(isExploitTag("Meta Dao (META)"), false);
  assert.equal(isExploitTag("Nomad Bridge Exploiter 1"), true);
  assert.equal(phishingName("Fake_Phishing12"), "Reported phishing (Fake_Phishing12)");
  assert.equal(phishingName("$ scam.example ($ scam.example)"), "Reported phishing address");
});

test("sanctions outrank other labels, and bad rows are dropped", () => {
  const row = { address: A, chain: "ethereum" as const, source: "ofac" };
  const merged = mergeLabels([
    { ...row, name: "Exchange", category: "exchange" },
    { ...row, name: "OFAC", category: "sanctioned" },
    { ...row, address: "0x12", name: "short", category: "other" },
    { ...row, chain: "base", name: "no url", category: "other", source: "someone said so" },
  ]);
  assert.deepEqual(merged.map((r) => [r.address, r.name]), [[A.toLowerCase(), "OFAC"]]);
});

test("a listed address that is a known venue keeps the venue's name", () => {
  const listed = [A, "0x28C6c06298d514Db089934071355E5743bf21d60"].map((address) => ({
    address, chain: "ethereum" as const, name: "listed", category: "exploiter" as const, source: "bybit",
  }));
  const known = [{ ...listed[1], address: listed[1].address.toLowerCase(), name: "Binance 14", category: "exchange" as const }];
  assert.deepEqual(dropKnownVenues(listed, known).map((r) => r.address), [A]);
});

test("a fresh clone can look up labels without an import", async () => {
  const home = process.cwd();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aquila-labels-"));
  fs.cpSync("data/labels", path.join(dir, "data/labels"), { recursive: true });
  process.chdir(dir);
  try {
    const { lookupLabel } = await import("./lookup");
    const seed = lookupLabel({ chain: "ethereum", address: A });
    assert.equal(seed?.category, "exploiter");
    assert.equal(seed?.source, "https://www.ic3.gov/PSA/2025/PSA250226");
    const hop = lookupLabel({ chain: "ethereum", address: "0x8b62111bd342c352daf453ccd0676833c0a31ca1" });
    assert.equal(hop?.source, "https://hackscan.hackbounty.io/public/hack-address.json");
    const router = lookupLabel({ chain: "ethereum", address: "0xD37BbE5744D730a1d98d8DC97c42F0Ca46aD7146" });
    assert.equal(router?.category, "bridge");
    assert.equal(lookupLabel({ chain: "base", address: "0x1234567890123456789012345678901234567890" }), null);
  } finally {
    process.chdir(home);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
