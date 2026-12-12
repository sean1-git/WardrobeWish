import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Local fixtures only: never run these writes against a hosted account or database.
const origin = new URL(process.env.TEST_ORIGIN || "http://127.0.0.1:8787");
if (origin.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
  throw new Error("Run studio fixtures only against a loopback HTTP origin and a local database.");
}
const base = origin.origin;
const fixture = `${Date.now()}-${randomUUID().slice(0, 8)}`;
const defaultModel = { skinTone: "#c58f6c", hairColor: "#2b211c", hairStyle: "short", bodyShape: "regular", height: 178 };
const defaultOutfit = {
  top: { style: "tshirt", color: "#f5f3ed" },
  bottom: { style: "trousers", color: "#252525" },
  outerwear: null,
  shoes: { style: "sneakers", color: "#f5f3ed" },
};
const defaultProfile = () => ({ model: structuredClone(defaultModel), outfit: structuredClone(defaultOutfit) });
const garment = () => ({ name: "White tee", category: "top", style: "tshirt", color: "#f5f3ed", store_id: "personal", product_url: "" });

async function expectJson(response, status) {
  const text = await response.text();
  assert.equal(response.status, status, text);
  assert.match(response.headers.get("content-type") || "", /application\/json/);
  return JSON.parse(text);
}

function client() {
  return {
    cookie: "", csrf: "",
    async request(path, method = "GET", body, extra = {}) {
      assert.ok(path.startsWith("/api/"));
      const response = await fetch(base + path, {
        method,
        headers: {
          Cookie: this.cookie,
          ...(method !== "GET" ? { Origin: base, "Content-Type": "application/json", "X-CSRF-Token": this.csrf } : {}),
          ...extra,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers });
    },
    async signup(label) {
      const bootstrap = await this.request("/api/auth/session");
      const initial = await expectJson(bootstrap, 200);
      this.cookie = bootstrap.headers.get("set-cookie")?.split(";")[0] || "";
      this.csrf = initial.csrf;
      const response = await this.request("/api/auth/signup", "POST", {
        email: `studio-${label}-${fixture}@example.test`, password: "violet clouds with green shoes",
      });
      const account = await expectJson(response, 201);
      this.cookie = response.headers.get("set-cookie")?.split(";")[0] || "";
      this.csrf = account.csrf;
      assert.ok(this.cookie && this.csrf);
      return account.user;
    },
  };
}

test("model studio keeps profiles, catalogs and outfit snapshots private", async (t) => {
  const anonymous = client(), alice = client(), bob = client();
  const state = async user => expectJson(await user.request("/api/studio/state"), 200);
  let aliceItem, bobItem, alicePreset;

  await t.test("anonymous visitors cannot read or save studio data", async () => {
    await expectJson(await anonymous.request("/api/studio/state"), 401);
    await expectJson(await anonymous.request("/api/studio/profile", "POST", defaultProfile()), 401);
    await expectJson(await anonymous.request("/api/studio/catalog", "POST", garment()), 401);
  });

  await alice.signup("alice");
  await bob.signup("bob");

  await t.test("new accounts begin without persisted data", async () => {
    for (const member of [alice, bob]) {
      const response = await member.request("/api/studio/state");
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await expectJson(response, 200), { profile: null, catalog: [], presets: [] });
    }
  });

  await t.test("writes reject missing CSRF, foreign origins and non-JSON bodies", async () => {
    const payload = defaultProfile();
    await expectJson(await alice.request("/api/studio/profile", "POST", payload, { "X-CSRF-Token": "" }), 403);
    await expectJson(await alice.request("/api/studio/profile", "POST", payload, { Origin: "https://attacker.test" }), 403);
    await expectJson(await alice.request("/api/studio/profile", "POST", payload, { "Content-Type": "text/plain" }), 415);
    assert.equal((await state(alice)).profile, null);
  });

  await t.test("white tee and black pants survive a profile roundtrip", async () => {
    await expectJson(await alice.request("/api/studio/profile", "POST", defaultProfile()), 200);
    assert.deepEqual((await state(alice)).profile, defaultProfile());
    assert.equal((await state(bob)).profile, null);
  });

  await t.test("model changes replace the saved profile and preserve exact clothing choices", async () => {
    const custom = defaultProfile();
    custom.model = { skinTone: "#E5B997", hairColor: "#6B4131", hairStyle: "curly", bodyShape: "curvy", height: 165 };
    custom.outfit.top = { style: "hoodie", color: "#AB7148" };
    custom.outfit.outerwear = { style: "coat", color: "#315245" };
    await expectJson(await alice.request("/api/studio/profile", "POST", custom), 200);
    custom.model.skinTone = "#e5b997";
    custom.model.hairColor = "#6b4131";
    custom.outfit.top.color = "#ab7148";
    assert.deepEqual((await state(alice)).profile, custom);
    await expectJson(await alice.request("/api/studio/profile", "POST", defaultProfile()), 200);
  });

  await t.test("invalid types, colors, geometry choices and extra model fields fail closed", async () => {
    const badModels = [
      { ...defaultModel, height: 139 },
      { ...defaultModel, height: 211 },
      { ...defaultModel, height: 175.5 },
      { ...defaultModel, height: "178" },
      { ...defaultModel, hairStyle: "javascript:alert(1)" },
      { ...defaultModel, bodyShape: "unknown" },
      { ...defaultModel, skinTone: "url(https://attacker.test)" },
      { ...defaultModel, hairColor: "#fff" },
      { ...defaultModel, arbitrary: true },
      null,
    ];
    for (const model of badModels) await expectJson(await alice.request("/api/studio/profile", "POST", { model, outfit: defaultOutfit }), 400);
    for (const outfit of [
      { ...defaultOutfit, top: null },
      { ...defaultOutfit, bottom: null },
      { ...defaultOutfit, shoes: null },
      { ...defaultOutfit, top: { style: "boots", color: "#ffffff" } },
      { ...defaultOutfit, outerwear: { style: "jacket", color: "red" } },
      { ...defaultOutfit, extra: true },
    ]) await expectJson(await alice.request("/api/studio/profile", "POST", { model: defaultModel, outfit }), 400);
    await expectJson(await bob.request("/api/studio/profile", "POST", { ...defaultProfile(), user_id: "another-user" }), 400);
    assert.deepEqual((await state(alice)).profile, defaultProfile());
    assert.equal((await state(bob)).profile, null);
  });

  await t.test("oversized bodies are rejected without losing saved state", async () => {
    await expectJson(await alice.request("/api/studio/presets", "POST", { name: "x".repeat(5000), ...defaultProfile() }), 413);
    assert.deepEqual((await state(alice)).profile, defaultProfile());
  });

  await t.test("catalog accepts personal garments and retailer links", async () => {
    aliceItem = (await expectJson(await alice.request("/api/studio/catalog", "POST", garment()), 201)).id;
    bobItem = (await expectJson(await bob.request("/api/studio/catalog", "POST", {
      ...garment(), name: "Cotton tee", store_id: "uniqlo", product_url: "https://www.uniqlo.com/us/en/products/E469742-000/00?colorDisplayCode=02&utm_source=test",
    }), 201)).id;
    const own = await state(alice), other = await state(bob);
    assert.deepEqual(own.catalog.map(item => item.id), [aliceItem]);
    assert.deepEqual(other.catalog.map(item => item.id), [bobItem]);
    assert.equal(own.catalog[0].name, "White tee");
    assert.equal(own.catalog[0].product_url, "");
    assert.equal(own.catalog[0].sizing, null);
    assert.equal(new URL(other.catalog[0].product_url).hostname, "www.uniqlo.com");
    assert.equal(new URL(other.catalog[0].product_url).searchParams.has("utm_source"), false);
  });

  await t.test("catalog URLs, category/style pairings, names and stores are validated", async () => {
    const invalid = [
      { store_id: "not-a-store" }, { category: "unknown" }, { category: "top", style: "boots" },
      { color: "#000;display:none" }, { name: "  " }, { name: "x".repeat(121) }, { name: "bad\u0000name" },
      { store_id: "uniqlo", product_url: "javascript:alert(1)" },
      { store_id: "uniqlo", product_url: "https://attacker.test/p/tee" },
      { store_id: "uniqlo", product_url: "https://www.uniqlo.com.attacker.test/p/tee" },
      { store_id: "uniqlo", product_url: "https://name:secret@www.uniqlo.com/p/tee" },
      { store_id: "personal", product_url: "https://127.0.0.1/private" },
    ];
    for (const change of invalid) await expectJson(await alice.request("/api/studio/catalog", "POST", { ...garment(), ...change }), 400);
    assert.deepEqual((await state(alice)).catalog.map(item => item.id), [aliceItem]);
  });

  await t.test("users cannot read or mutate another owner's catalog", async () => {
    assert.deepEqual((await expectJson(await bob.request("/api/studio/state?user_id=another-user"), 200)).catalog.map(item => item.id), [bobItem]);
    await expectJson(await bob.request("/api/studio/catalog/update", "POST", { id: aliceItem, ...garment(), name: "Stolen" }), 404);
    await expectJson(await bob.request("/api/studio/catalog/delete", "POST", { id: aliceItem }), 404);
    const literalName = "'; DROP TABLE users; --";
    await expectJson(await alice.request("/api/studio/catalog/update", "POST", { id: aliceItem, ...garment(), name: literalName }), 200);
    assert.equal((await state(alice)).catalog[0].name, literalName);
    await expectJson(await alice.request("/api/studio/catalog/update", "POST", { id: aliceItem, ...garment() }), 200);
  });

  await t.test("outfit presets retain independent model and garment snapshots", async () => {
    alicePreset = (await expectJson(await alice.request("/api/studio/presets", "POST", { name: "Everyday", ...defaultProfile() }), 201)).id;
    const saved = (await state(alice)).presets[0];
    assert.equal(saved.id, alicePreset);
    assert.equal(saved.name, "Everyday");
    assert.deepEqual(saved.model, defaultModel);
    assert.deepEqual(saved.outfit, defaultOutfit);
    assert.ok(saved.created_at > 0 && saved.updated_at > 0);
    await expectJson(await alice.request("/api/studio/catalog/delete", "POST", { id: aliceItem }), 200);
    const after = await state(alice);
    assert.deepEqual(after.catalog, []);
    assert.deepEqual(after.presets[0].outfit, defaultOutfit);
    assert.deepEqual((await state(bob)).presets, []);
  });

  await t.test("presets reject invalid names and cross-owner update or deletion", async () => {
    await expectJson(await alice.request("/api/studio/presets", "POST", { name: "", ...defaultProfile() }), 400);
    await expectJson(await alice.request("/api/studio/presets", "POST", { name: "x".repeat(81), ...defaultProfile() }), 400);
    await expectJson(await bob.request("/api/studio/presets/update", "POST", { id: alicePreset, name: "Stolen", ...defaultProfile() }), 404);
    await expectJson(await bob.request("/api/studio/presets/delete", "POST", { id: alicePreset }), 404);
    assert.equal((await state(alice)).presets[0].name, "Everyday");
  });

  await t.test("owners can overwrite and delete their own presets", async () => {
    const changed = defaultProfile();
    changed.model.hairStyle = "long";
    changed.outfit.bottom = { style: "jeans", color: "#354b70" };
    await expectJson(await alice.request("/api/studio/presets/update", "POST", { id: alicePreset, name: "Denim day", ...changed }), 200);
    const updated = (await state(alice)).presets[0];
    assert.equal(updated.name, "Denim day");
    assert.deepEqual(updated.model, changed.model);
    assert.deepEqual(updated.outfit, changed.outfit);
    await expectJson(await alice.request("/api/studio/presets/delete", "POST", { id: alicePreset }), 200);
    assert.deepEqual((await state(alice)).presets, []);
    await expectJson(await bob.request("/api/studio/catalog/delete", "POST", { id: bobItem }), 200);
    assert.deepEqual((await state(bob)).catalog, []);
  });

  await t.test("hand-entered measurements and sizes persist without invented dimensions", async () => {
    // Synthetic local fixture values; no manufacturer measurements are implied.
    const measured = defaultProfile();
    measured.model.measurements = { chestCm: 98.5, waistCm: 82, hipsCm: 100.2, inseamCm: 80, shoulderCm: 44.5 };
    const sizing = { size: "L", chestCm: 112.5, lengthCm: 72.4, shoulderCm: 47.1, sleeveCm: 22.5 };
    measured.outfit.top.sizing = sizing;
    await expectJson(await alice.request("/api/studio/profile", "POST", measured), 200);
    assert.deepEqual((await state(alice)).profile, measured);
    const pieceId = (await expectJson(await alice.request("/api/studio/catalog", "POST", { ...garment(), sizing }), 201)).id;
    const presetId = (await expectJson(await alice.request("/api/studio/presets", "POST", { name: "Measured fixture", ...measured }), 201)).id;
    const saved = await state(alice);
    assert.deepEqual(saved.catalog.find(piece => piece.id === pieceId).sizing, sizing);
    assert.deepEqual(saved.presets.find(preset => preset.id === presetId).model, measured.model);
    assert.deepEqual(saved.presets.find(preset => preset.id === presetId).outfit, measured.outfit);
    assert.deepEqual((await state(bob)).catalog, []);
    await expectJson(await alice.request("/api/studio/catalog/update", "POST", { id: pieceId, ...garment(), sizing: null }), 200);
    assert.equal((await state(alice)).catalog.find(piece => piece.id === pieceId).sizing, null);
    await expectJson(await alice.request("/api/studio/catalog/delete", "POST", { id: pieceId }), 200);
    assert.deepEqual((await state(alice)).presets.find(preset => preset.id === presetId).outfit.top.sizing, sizing);
    await expectJson(await alice.request("/api/studio/presets/delete", "POST", { id: presetId }), 200);
    await expectJson(await alice.request("/api/studio/profile", "POST", defaultProfile()), 200);
    assert.deepEqual((await state(alice)).profile, defaultProfile());
  });

  await t.test("invalid measurements and claimed size verification are rejected", async () => {
    await expectJson(await alice.request("/api/studio/profile", "POST", { model: { ...defaultModel, measurements: { chestCm: 98.55 } }, outfit: defaultOutfit }), 400);
    await expectJson(await alice.request("/api/studio/catalog", "POST", { ...garment(), sizing: { size: "L", verified: true } }), 400);
    await expectJson(await alice.request("/api/studio/catalog", "POST", { ...garment(), sizing: { chestCm: 110 } }), 400);
    assert.deepEqual((await state(alice)).profile, defaultProfile());
    assert.deepEqual((await state(alice)).catalog, []);
  });
});
