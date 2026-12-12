import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// These tests create local fixture accounts and never send messages or fetch retailers.
const origin = new URL(process.env.TEST_ORIGIN || "http://127.0.0.1:8787");
if (origin.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
  throw new Error("Run wardrobe fixture tests only against a loopback HTTP origin and a local database.");
}
const base = origin.origin;
const fixture = `${Date.now()}-${randomUUID().slice(0, 8)}`;
const password = "violet clouds with green shoes";

function client() {
  return {
    cookie: "", csrf: "",
    async request(path, method = "GET", body, extra = {}) {
      assert.ok(path.startsWith("/api/"), "Fixture requests must stay on the local API.");
      const writes = method !== "GET";
      const response = await fetch(base + path, {
        method,
        headers: {
          Cookie: this.cookie,
          ...(writes ? { Origin: base, "Content-Type": "application/json", "X-CSRF-Token": this.csrf } : {}),
          ...extra,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      // Drain every body so negative tests do not exhaust HTTP connections.
      return new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers });
    },
    async signup(label) {
      const bootstrap = await this.request("/api/auth/session");
      const session = await expectJson(bootstrap, 200);
      this.cookie = bootstrap.headers.get("set-cookie")?.split(";")[0] || "";
      this.csrf = session.csrf;
      assert.ok(this.cookie);
      assert.ok(this.csrf);
      const response = await this.request("/api/auth/signup", "POST", {
        email: `wardrobe-${label}-${fixture}@example.test`, password,
      });
      const account = await expectJson(response, 201);
      this.cookie = response.headers.get("set-cookie")?.split(";")[0] || "";
      this.csrf = account.csrf;
      assert.ok(this.cookie);
      assert.ok(this.csrf);
      return account.user;
    },
  };
}

async function expectJson(response, status) {
  const text = await response.text();
  assert.equal(response.status, status, text);
  assert.match(response.headers.get("content-type") || "", /application\/json/);
  return JSON.parse(text);
}

test("wardrobe API persists private wishlists without inventing live prices", async (t) => {
  const anonymous = client(), alice = client(), bob = client();
  let aliceWardrobe, bobWardrobe, aliceItem, bobItem;
  const uniqlo = "https://www.uniqlo.com/us/en/products/E469742-000/00?colorDisplayCode=02&sizeDisplayCode=003";
  const item = () => ({
    wardrobe_id: aliceWardrobe,
    store: "uniqlo",
    product_url: uniqlo,
    title: "HEATTECH T-Shirt",
    color: "02 Light Gray",
    size: "S",
    target_cents: 1490,
  });
  const state = async (user) => expectJson(await user.request("/api/wardrobe/state"), 200);

  await t.test("anonymous visitors cannot read or mutate a wardrobe", async () => {
    await expectJson(await anonymous.request("/api/wardrobe/state"), 401);
    await expectJson(await anonymous.request("/api/wardrobe/wardrobes", "POST", { name: "Private" }), 401);
  });

  await alice.signup("alice");
  await bob.signup("bob");

  await t.test("new accounts have empty private state and truthful service status", async () => {
    for (const user of [alice, bob]) {
      const response = await user.request("/api/wardrobe/state");
      assert.equal(response.headers.get("cache-control"), "no-store");
      const data = await expectJson(response, 200);
      assert.deepEqual(data.wardrobes, []);
      assert.deepEqual(data.items, []);
      assert.deepEqual(data.notifications, []);
      assert.equal(data.tracking.configured, false, "These tests require the local preview with no live price provider.");
      assert.equal(typeof data.tracking.message, "string");
      assert.ok(data.tracking.message.length > 0);
      assert.equal(data.email.configured, false, "These tests must not use a configured email sender.");
      assert.equal(data.email.verified, false);
      assert.equal(data.email.enabled, false);
    }
  });

  await t.test("writes reject missing CSRF, foreign origin and non-JSON bodies", async () => {
    const payload = { name: "Should not exist" };
    await expectJson(await alice.request("/api/wardrobe/wardrobes", "POST", payload, { "X-CSRF-Token": "" }), 403);
    await expectJson(await alice.request("/api/wardrobe/wardrobes", "POST", payload, { Origin: "https://attacker.test" }), 403);
    await expectJson(await alice.request("/api/wardrobe/wardrobes", "POST", payload, { "Content-Type": "text/plain" }), 415);
    assert.deepEqual((await state(alice)).wardrobes, []);
  });

  await t.test("each account can create a wardrobe visible only to its owner", async () => {
    aliceWardrobe = (await expectJson(await alice.request("/api/wardrobe/wardrobes", "POST", { name: " Winter layers " }), 201)).id;
    bobWardrobe = (await expectJson(await bob.request("/api/wardrobe/wardrobes", "POST", { name: "Bob's outfits" }), 201)).id;
    assert.ok(aliceWardrobe);
    assert.ok(bobWardrobe);
    assert.notEqual(aliceWardrobe, bobWardrobe);
    const own = await state(alice), other = await state(bob);
    assert.deepEqual(own.wardrobes.map(x => x.id), [aliceWardrobe]);
    assert.equal(own.wardrobes[0].name, "Winter layers");
    assert.deepEqual(other.wardrobes.map(x => x.id), [bobWardrobe]);
    await expectJson(await alice.request("/api/wardrobe/wardrobes", "POST", { name: "  " }), 400);
  });

  await t.test("product import rejects unsupported hosts, regions and unsafe URL forms", async () => {
    for (const product_url of [
      "http://www.uniqlo.com/us/en/products/E469742-000/00",
      "https://www.uniqlo.com.attacker.test/us/en/products/E469742-000/00",
      "https://attacker.test@www.uniqlo.com/us/en/products/E469742-000/00",
      "https://www.uniqlo.com/uk/en/products/E469742-000/00",
      "https://www.uniqlo.com:8443/us/en/products/E469742-000/00",
      "https://127.0.0.1/private",
      "https://www.uniqlo.com/us/en/cart",
    ]) {
      await expectJson(await alice.request("/api/wardrobe/items", "POST", { ...item(), product_url }), 400);
    }
    await expectJson(await alice.request("/api/wardrobe/items", "POST", { ...item(), store: "hollister" }), 400);
    assert.deepEqual((await state(alice)).items, []);
  });

  await t.test("targets must be positive bounded integer cents", async () => {
    for (const target_cents of [0, -100, 12.5, "1490", 100000001]) {
      await expectJson(await alice.request("/api/wardrobe/items", "POST", { ...item(), target_cents }), 400);
    }
    assert.deepEqual((await state(alice)).items, []);
  });

  await t.test("both supported stores save a specific variant without claiming a live quote", async () => {
    aliceItem = (await expectJson(await alice.request("/api/wardrobe/items", "POST", item()), 201)).id;
    bobItem = (await expectJson(await bob.request("/api/wardrobe/items", "POST", {
      wardrobe_id: bobWardrobe,
      store: "hollister",
      product_url: "https://www.hollisterco.com/shop/us/p/henley-hoodie-63233327",
      title: "Henley Hoodie",
      color: "Green",
      size: "M",
      target_cents: 2500,
    }), 201)).id;
    assert.ok(aliceItem);
    assert.ok(bobItem);
    const a = await state(alice), b = await state(bob);
    assert.deepEqual(a.items.map(x => x.id), [aliceItem]);
    assert.deepEqual(b.items.map(x => x.id), [bobItem]);
    assert.equal(a.items[0].store, "uniqlo");
    assert.equal(a.items[0].color, "02 Light Gray");
    assert.equal(a.items[0].size, "S");
    assert.equal(a.items[0].target_cents, 1490);
    assert.equal(b.items[0].store, "hollister");
    for (const saved of [...a.items, ...b.items]) {
      assert.equal(saved.current_cents, null);
      assert.equal(saved.last_checked_at, null);
      assert.equal(saved.tracking_status, "pending_source");
    }
    assert.deepEqual(a.notifications, []);
    assert.deepEqual(b.notifications, []);
  });

  await t.test("duplicate saving does not create another copy", async () => {
    await expectJson(await alice.request("/api/wardrobe/items", "POST", item()), 409);
    assert.deepEqual((await state(alice)).items.map(x => x.id), [aliceItem]);
  });

  await t.test("guessing another owner's IDs cannot modify, delete or move their records", async () => {
    await expectJson(await bob.request("/api/wardrobe/items/update", "POST", { id: aliceItem, target_cents: 1 }), 404);
    await expectJson(await bob.request("/api/wardrobe/items/delete", "POST", { id: aliceItem }), 404);
    await expectJson(await bob.request("/api/wardrobe/wardrobes/update", "POST", { id: aliceWardrobe, name: "Stolen" }), 404);
    await expectJson(await alice.request("/api/wardrobe/items/update", "POST", { id: aliceItem, target_cents: 1000, wardrobe_id: bobWardrobe }), 404);
    await expectJson(await bob.request("/api/wardrobe/items", "POST", item()), 404);
    const own = await state(alice);
    assert.equal(own.wardrobes[0].name, "Winter layers");
    assert.equal(own.items[0].target_cents, 1490);
    assert.equal(own.items[0].wardrobe_id, aliceWardrobe);
  });

  await t.test("the owner can change wardrobe name and target without a synthetic alert", async () => {
    await expectJson(await alice.request("/api/wardrobe/wardrobes/update", "POST", { id: aliceWardrobe, name: "Cold weather" }), 200);
    await expectJson(await alice.request("/api/wardrobe/items/update", "POST", { id: aliceItem, target_cents: 999 }), 200);
    const own = await state(alice);
    assert.equal(own.wardrobes[0].name, "Cold weather");
    assert.equal(own.items[0].target_cents, 999);
    assert.equal(own.items[0].current_cents, null);
    assert.equal(own.items[0].last_checked_at, null);
    assert.equal(own.items[0].tracking_status, "pending_source");
    assert.deepEqual(own.notifications, []);
  });

  await t.test("a nonempty wardrobe cannot be deleted and unknown notifications stay private", async () => {
    await expectJson(await alice.request("/api/wardrobe/wardrobes/delete", "POST", { id: aliceWardrobe }), 409);
    await expectJson(await bob.request("/api/wardrobe/wardrobes/delete", "POST", { id: aliceWardrobe }), 404);
    await expectJson(await bob.request("/api/wardrobe/notifications/read", "POST", { id: randomUUID() }), 404);
    assert.deepEqual((await state(alice)).items.map(x => x.id), [aliceItem]);
  });

  await t.test("email cannot be enabled before a sender is configured", async () => {
    await expectJson(await alice.request("/api/wardrobe/email/settings", "POST", { enabled: true }), 503);
    assert.equal((await state(alice)).email.enabled, false);
  });

  await t.test("owners can remove their saved items then delete empty wardrobes", async () => {
    await expectJson(await alice.request("/api/wardrobe/items/delete", "POST", { id: aliceItem }), 200);
    assert.deepEqual((await state(alice)).items, []);
    assert.deepEqual((await state(bob)).items.map(x => x.id), [bobItem]);
    await expectJson(await alice.request("/api/wardrobe/wardrobes/delete", "POST", { id: aliceWardrobe }), 200);
    await expectJson(await bob.request("/api/wardrobe/items/delete", "POST", { id: bobItem }), 200);
    await expectJson(await bob.request("/api/wardrobe/wardrobes/delete", "POST", { id: bobWardrobe }), 200);
    for (const user of [alice, bob]) {
      const empty = await state(user);
      assert.deepEqual(empty.wardrobes, []);
      assert.deepEqual(empty.items, []);
      assert.deepEqual(empty.notifications, []);
    }
  });
});
