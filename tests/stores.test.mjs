import assert from "node:assert/strict";
import test from "node:test";
import { STORES, getStore, normalizeCatalogUrl } from "../lib/stores.ts";

test("the directory has 40 retailers with HTTPS storefronts and a personal option", () => {
  assert.equal(STORES.length, 41);
  assert.equal(new Set(STORES.map((store) => store.id)).size, STORES.length);
  assert.deepEqual(getStore("personal"), { id: "personal", name: "My own clothes", url: "", domains: [] });
  for (const store of STORES.filter((entry) => entry.id !== "personal")) {
    assert.equal(new URL(store.url).protocol, "https:");
    assert.ok(store.domains.includes(new URL(store.url).hostname));
    assert.equal(normalizeCatalogUrl(store.url, store.id), store.url);
  }
  assert.equal(getStore("missing"), undefined);
  assert.equal(getStore({ id: "nike" }), undefined);
});

test("links are optional, but the store must always be known", () => {
  for (const value of ["", "  ", null, undefined]) {
    assert.equal(normalizeCatalogUrl(value, "personal"), "");
    assert.equal(normalizeCatalogUrl(value, "uniqlo"), "");
    assert.throws(() => normalizeCatalogUrl(value, "missing"), /Choose a store/);
  }
  for (const value of [42, false, {}, [], ["https://www.nike.com/"]]) {
    assert.throws(() => normalizeCatalogUrl(value, "nike"), /valid clothing link/);
  }
  assert.throws(() => normalizeCatalogUrl("https://www.nike.com/", "personal"), /Choose a store/);
});

test("canonical links retain product variants while removing tracking", () => {
  assert.equal(
    normalizeCatalogUrl("  https://WWW.UNIQLO.COM/us/en/products/E123456-000/00?colorDisplayCode=09&sizeDisplayCode=004&utm_source=email&UTM_campaign=sale&gclid=abc#details  ", "uniqlo"),
    "https://www.uniqlo.com/us/en/products/E123456-000/00?colorDisplayCode=09&sizeDisplayCode=004",
  );
  assert.equal(
    normalizeCatalogUrl("https://www.nike.com/t/example?sku=ABC&size=10&variant=2&color=white&ref=style&fbclid=tracking&srsltid=tracking", "nike"),
    "https://www.nike.com/t/example?sku=ABC&size=10&variant=2&color=white&ref=style",
  );
  assert.equal(normalizeCatalogUrl("https://www2.hm.com/en_us/productpage.123.html", "hm"), "https://www2.hm.com/en_us/productpage.123.html");
  assert.equal(normalizeCatalogUrl("https://shop.lululemon.com/p/example?color=0001", "lululemon"), "https://shop.lululemon.com/p/example?color=0001");
});

test("saved links reject unsafe schemes, credentials, ports, and ambiguous URL syntax", () => {
  for (const url of [
    "javascript:alert(1)", "data:text/html,example", "http://www.nike.com/",
    "//www.nike.com/", "/www.nike.com/", "https:///www.nike.com/",
    "https://user:password@www.nike.com/", "https://user@www.nike.com/",
    "https://www.nike.com:443/", "https://www.nike.com:8443/",
    "https://www.nike.com\\@evil.example/", "https://www.nike.com/\npath",
    "https://www.nike.com/\tpath", "https://www.nike.com/\u0000path",
    `https://www.nike.com/${"x".repeat(1800)}`,
  ]) assert.throws(() => normalizeCatalogUrl(url, "nike"), Error, url);
});

test("saved links only accept the selected store's exact public hosts", () => {
  for (const url of [
    "https://localhost/", "https://store.local/", "https://intranet/",
    "https://127.0.0.1/", "https://10.0.0.1/", "https://169.254.169.254/",
    "https://2130706433/", "https://0x7f000001/", "https://[::1]/",
    "https://www.nike.com.evil.example/", "https://evilnike.com/",
    "https://unknown.nike.com/", "https://www.adidas.com/us",
  ]) assert.throws(() => normalizeCatalogUrl(url, "nike"), Error, url);
  assert.throws(() => normalizeCatalogUrl("https://oldnavy.gap.com/", "gap"));
  assert.throws(() => normalizeCatalogUrl("https://bananarepublic.gap.com/", "old-navy"));
  assert.equal(normalizeCatalogUrl("https://oldnavy.gap.com/browse/product.do?pid=123&vid=1", "old-navy"), "https://oldnavy.gap.com/browse/product.do?pid=123&vid=1");
});
