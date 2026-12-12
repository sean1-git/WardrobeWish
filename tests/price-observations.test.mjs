import { test, after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

// Bundle the production handler for Node, then execute its real SQL against
// in-memory SQLite. The adapter only supplies D1's query/batch interface.
const bundled = await build({ entryPoints: [fileURLToPath(new URL("../lib/price-observations.ts", import.meta.url))], bundle: true, platform: "node", format: "esm", write: false, logLevel: "silent" });
const { recordObservation, validateObservation, ingestPrice } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`);
const databases = [];
after(() => { for (const db of databases) db.close(); });
function fixture() {
  const sql = new DatabaseSync(":memory:"); databases.push(sql);
  sql.exec("PRAGMA foreign_keys = ON");
  const journal = JSON.parse(readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"));
  for (const migration of journal.entries) sql.exec(readFileSync(new URL(`../drizzle/${migration.tag}.sql`, import.meta.url), "utf8"));
  const time = Math.floor(Date.now() / 1000);
  sql.prepare("INSERT INTO users(id,email,created_at) VALUES (?,?,?)").run("user-a", "owner@example.test", time - 100);
  sql.prepare("INSERT INTO wardrobes(id,user_id,name,created_at) VALUES (?,?,?,?)").run("wardrobe-a", "user-a", "Basics", time - 100);
  sql.prepare("INSERT INTO wishlist_items(id,user_id,wardrobe_id,store,product_url,title,color,size,target_cents,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run("item-a", "user-a", "wardrobe-a", "uniqlo", "https://www.uniqlo.com/us/en/products/E123456-000/00", "Test shirt", "Black", "M", 1990, time - 100);
  const prepare = (query, args = []) => ({
    query, args,
    bind(...values) { return prepare(query, values); },
    async first() { return sql.prepare(query).get(...args) ?? null; },
    async run() { return { meta: { changes: Number(sql.prepare(query).run(...args).changes) } }; },
  });
  const db = { prepare, async batch(statements) {
    sql.exec("BEGIN");
    try {
      const results = statements.map(({ query, args }) => {
        const statement = sql.prepare(query);
        if (statement.columns().length) {
          const results = statement.all(...args);
          return { results, meta: { changes: Number(sql.prepare("SELECT changes() AS n").get().n) } };
        }
        return { results: [], meta: { changes: Number(statement.run(...args).changes) } };
      });
      sql.exec("COMMIT"); return results;
    } catch (error) { sql.exec("ROLLBACK"); throw error; }
  } };
  const quote = { item_id: "item-a", store: "uniqlo", product_url: "https://www.uniqlo.com/us/en/products/E123456-000/00", color: "Black", size: "M", price_cents: 2490, currency: "USD", available: true, observed_at: time };
  return { sql, db, quote, time };
}
test("only fresh USD exact-variant observations are accepted", async () => {
  const { db, quote, time, sql } = fixture();
  for (const patch of [{ currency: "EUR" }, { price_cents: 19.9 }, { price_cents: 0 }, { observed_at: time - 86401 }, { observed_at: time + 61 }, { available: "yes" }, { product_url: "https://www.uniqlo.com/uk/en/products/E123456-000/00" }]) {
    assert.throws(() => validateObservation({ ...quote, ...patch }, time));
  }
  await assert.rejects(recordObservation(db, {}, { ...quote, size: "S" }, "fixture"), /does not match/);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_observations").get().n, 0);
});
test("target threshold, stale observations and replay do not duplicate alerts", async () => {
  const { db, quote, sql } = fixture();
  assert.deepEqual(await recordObservation(db, {}, quote, "fixture"), { accepted: true, notified: false, reason: "recorded" });
  const target = { ...quote, price_cents: 1990, observed_at: quote.observed_at + 1 };
  assert.equal((await recordObservation(db, {}, target, "fixture")).notified, true);
  assert.equal((await recordObservation(db, {}, target, "fixture")).accepted, false);
  assert.equal((await recordObservation(db, {}, { ...quote, price_cents: 100 }, "fixture")).accepted, false);
  assert.equal((await recordObservation(db, {}, { ...target, price_cents: 1500, observed_at: target.observed_at + 1 }, "fixture")).notified, false);
  const item = sql.prepare("SELECT current_cents FROM wishlist_items WHERE id = 'item-a'").get();
  assert.equal(item.current_cents, 1500);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_notifications").get().n, 1);
  assert.equal(sql.prepare("SELECT email_status FROM price_notifications").get().email_status, "disabled");
});
test("out-of-stock quotes do not alert; target revisions rearm once", async () => {
  const { db, quote, sql } = fixture();
  await recordObservation(db, {}, { ...quote, price_cents: 1000, available: false }, "fixture");
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_notifications").get().n, 0);
  await recordObservation(db, {}, { ...quote, price_cents: 1000, observed_at: quote.observed_at + 1 }, "fixture");
  sql.prepare("UPDATE wishlist_items SET target_revision = target_revision + 1, target_cents = 1200 WHERE id = 'item-a'").run();
  await recordObservation(db, {}, { ...quote, price_cents: 1100, observed_at: quote.observed_at + 2 }, "fixture");
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_notifications").get().n, 2);
});
test("concurrent duplicate quotes leave one observation and notification", async () => {
  const { db, quote, sql } = fixture();
  await Promise.all(Array.from({ length: 4 }, () => recordObservation(db, {}, { ...quote, price_cents: 1000 }, "fixture")));
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_observations").get().n, 1);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_notifications").get().n, 1);
});
test("notification failure rolls back the entire price update", async () => {
  const { db, quote, sql } = fixture();
  sql.exec("CREATE TRIGGER fail_notification BEFORE INSERT ON price_notifications BEGIN SELECT RAISE(ABORT,'fixture failure'); END");
  await assert.rejects(recordObservation(db, {}, { ...quote, price_cents: 1000 }, "fixture"), /fixture failure/);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM price_observations").get().n, 0);
  assert.equal(sql.prepare("SELECT current_cents FROM wishlist_items").get().current_cents, null);
});
test("trusted ingestion is disabled without configuration and rejects wrong credentials", async () => {
  const { db, quote } = fixture();
  const request = () => new Request("https://wardrobe.example/api/internal/prices", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" }, body: JSON.stringify(quote) });
  assert.equal((await ingestPrice(request(), { DB: db })).status, 503);
  assert.equal((await ingestPrice(request(), { DB: db, TRACKER_SECRET: "a".repeat(43), PRICE_SOURCE_ID: "fixture" })).status, 401);
});
test("email requires recipient verification and opt-in, and sends once with an idempotency key", async () => {
  const { db, quote, sql, time } = fixture();
  const env = { RESEND_API_KEY: "fixture-key", ALERT_EMAIL_FROM: "alerts@example.test", APP_ORIGIN: "https://wardrobe.example" };
  const originalFetch = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return new Response('{}', { status: 200 }); };
  try {
    // Configuring the service alone never authorizes delivery.
    await recordObservation(db, env, { ...quote, price_cents: 1000 }, "fixture");
    assert.equal(calls.length, 0);
    sql.prepare("INSERT INTO email_preferences(user_id,enabled,verified_at) VALUES (?,?,?)").run("user-a", 1, time);
    sql.prepare("UPDATE wishlist_items SET target_revision = target_revision + 1").run();
    const next = { ...quote, price_cents: 1000, observed_at: time + 1 };
    await recordObservation(db, env, next, "fixture");
    await recordObservation(db, env, next, "fixture");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    assert.match(calls[0].options.headers["Idempotency-Key"], /^price-alert-/);
    const payload = JSON.parse(calls[0].options.body);
    assert.deepEqual(payload.to, ["owner@example.test"]);
    assert.match(payload.text, /\$10\.00 USD/);
    assert.equal(sql.prepare("SELECT email_status FROM price_notifications WHERE target_revision = 2").get().email_status, "sent");
  } finally { globalThis.fetch = originalFetch; }
});
test("uncertain email delivery is durable and is not blindly resent", async () => {
  const { db, quote, sql, time } = fixture();
  sql.prepare("INSERT INTO email_preferences(user_id,enabled,verified_at) VALUES (?,?,?)").run("user-a", 1, time);
  const env = { RESEND_API_KEY: "fixture-key", ALERT_EMAIL_FROM: "alerts@example.test", APP_ORIGIN: "https://wardrobe.example" };
  const originalFetch = globalThis.fetch; let attempts = 0;
  globalThis.fetch = async () => { attempts++; throw new Error("simulated network timeout"); };
  try {
    await recordObservation(db, env, { ...quote, price_cents: 1000 }, "fixture");
    await recordObservation(db, env, { ...quote, price_cents: 900, observed_at: time + 1 }, "fixture");
    assert.equal(attempts, 1);
    assert.equal(sql.prepare("SELECT email_status FROM price_notifications").get().email_status, "delivery_unknown");
    assert.equal(sql.prepare("SELECT current_cents FROM wishlist_items").get().current_cents, 900);
  } finally { globalThis.fetch = originalFetch; }
});
