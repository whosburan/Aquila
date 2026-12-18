import assert from "node:assert/strict";
import test from "node:test";
import { addressesIn, hasQuote, plainText } from "./source-text";
import { confirmWebPage, type PageDeps } from "./web-page";

const A = "0x684d4b58Dc32af786BF6D572A792fF7A883428B9";
const filler = "More text about the incident. ".repeat(12);
const html = { "content-type": "text/html; charset=utf-8" };

/** Serves fixed pages and records what was opened. Unknown links fail the test. */
function site(pages: Record<string, () => Response>, ips = ["93.184.216.34"]) {
  const opened: string[] = [];
  const deps: PageDeps = {
    resolve: async () => ips,
    fetcher: (async (input: URL) => {
      opened.push(String(input));
      const page = pages[String(input)];
      assert.ok(page, `unexpected request to ${input}`);
      return page();
    }) as unknown as typeof fetch,
  };
  return { deps, opened };
}

test("a real page gives back its text and addresses", async () => {
  const body = `<title>Notice</title><script>var x="hidden claim"</script><p>The <a href="/x">FBI</a>&#8217;s list names ${A}.</p><p>${filler}</p>`;
  const { deps } = site({ "https://news.example/a": () => new Response(body, { headers: html }) });
  const page = await confirmWebPage("https://news.example/a", deps);
  assert.ok(typeof page === "object");
  assert.deepEqual(page.addresses, [A.toLowerCase()]);
  assert.equal(hasQuote(page, "The FBI's list names"), true);
  assert.equal(hasQuote(page, "hidden claim"), false);
});

test("private and odd links are never opened", async () => {
  for (const link of [
    "http://news.example/a", "https://localhost/a", "https://127.0.0.1/a", "https://[::1]/a", "https://2130706433/a",
    "https://router.local/a", "https://news.example:8443/a", "https://user:pass@news.example/a", "file:///etc/hosts", "nope",
  ]) {
    const { deps, opened } = site({});
    assert.equal(await confirmWebPage(link, deps), "missing", link);
    assert.deepEqual(opened, [], link);
  }
  for (const ip of ["10.0.0.5", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1"]) {
    const { deps, opened } = site({}, ["93.184.216.34", ip]);
    assert.equal(await confirmWebPage("https://news.example/a", deps), "missing", ip);
    assert.deepEqual(opened, [], ip);
  }
});

test("redirects are followed, but not into the local network", async () => {
  const to = (location: string) => () => new Response(null, { status: 302, headers: { location } });
  const ok = site({
    "https://news.example/old": to("/new"),
    "https://news.example/new": () => new Response(`<p>${filler}</p>`, { headers: html }),
  });
  const page = await confirmWebPage("https://news.example/old", ok.deps);
  assert.equal(typeof page === "object" && page.url, "https://news.example/new");

  const bad = site({ "https://news.example/old": to("https://127.0.0.1/admin") });
  assert.equal(await confirmWebPage("https://news.example/old", bad.deps), "missing");
  assert.equal(bad.opened.length, 1);

  const gone = site({ "https://news.example/old": to("/de/old"), "https://news.example/de/old": () => new Response("", { status: 404 }) });
  assert.equal(await confirmWebPage("https://news.example/old", gone.deps), "unchecked");

  const loop = site({ "https://news.example/old": to("/old") });
  assert.equal(await confirmWebPage("https://news.example/old", loop.deps), "unchecked");
});

test("a missing page differs from one we could not read", async () => {
  const open = (res: () => Response) => confirmWebPage("https://news.example/a", site({ "https://news.example/a": res }).deps);
  assert.equal(await open(() => new Response("", { status: 404 })), "missing");
  assert.equal(await open(() => new Response("", { status: 403 })), "unchecked");
  assert.equal(await open(() => new Response("Enable JavaScript", { headers: html })), "unchecked");
  assert.equal(await open(() => new Response("%PDF", { headers: { "content-type": "application/pdf" } })), "unchecked");
});

test("quotes must really be there, in order", () => {
  const source = { text: "Funds were moved quickly through fresh wallets, then bridged to Bitcoin." };
  assert.equal(hasQuote(source, "funds were moved … then bridged"), true);
  assert.equal(hasQuote(source, "then bridged … funds were moved"), false);
  assert.equal(hasQuote(source, "funds were frozen quickly"), false);
  assert.equal(hasQuote(source, "to"), false);
});

test("text helpers", () => {
  assert.equal(plainText("<p>A &amp; B</p><style>p{}</style><p>C&#x27;s</p>"), "A & B C's");
  assert.deepEqual(addressesIn(`${A} ${A.toLowerCase()} 0x${"a".repeat(64)}`), [A.toLowerCase()]);
});
