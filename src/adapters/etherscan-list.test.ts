import assert from "node:assert/strict";
import test from "node:test";
import { etherscanRow, parseList } from "./etherscan";

const row = {
  timeStamp: "1740153155",
  hash: `0x${"AB".repeat(32)}`,
  from: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  to: "0x1111111111111111111111111111111111111111",
  value: "32000000000000000000",
  input: "0x",
  isError: "0",
};

test("a refusal is not an empty wallet", () => {
  assert.equal(parseList('{"status":"0","message":"NOTOK","result":"Max rate limit reached"}'), null);
  assert.equal(parseList("<html>"), null);
  assert.deepEqual(parseList('{"status":"0","message":"No transactions found","result":[]}'), []);
  assert.equal(parseList('{"status":"1","message":"OK","result":[{}]}')?.length, 1);
});

test("an ether payment keeps its amount, time and parties", () => {
  const [parsed] = etherscanRow(row, "transaction");
  assert.equal(parsed.raw, "32000000000000000000");
  assert.equal(parsed.time, "2025-02-21T15:52:35.000Z");
  assert.equal(parsed.from, row.from.toLowerCase());
  assert.equal(parsed.toIsContract, false);
  assert.equal(etherscanRow({ ...row, input: "0xa9059cbb00" }, "transaction")[0].toIsContract, true);
});

test("failed, empty and fake-token transfers are left out", () => {
  assert.deepEqual(etherscanRow({ ...row, isError: "1" }, "transaction"), []);
  assert.deepEqual(etherscanRow({ ...row, value: "0" }, "transaction"), []);
  assert.deepEqual(etherscanRow({ ...row, hash: "0x12" }, "transaction"), []);
  // Calls itself USDC, but is not the real contract.
  assert.deepEqual(etherscanRow({ ...row, tokenSymbol: "USDC", contractAddress: row.to }, "token"), []);
  const [real] = etherscanRow({ ...row, contractAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" }, "token");
  assert.deepEqual([real.token, real.decimals, real.dollar], ["USDC", 6, true]);
});
