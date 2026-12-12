import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { hashPassword } from "../lib/password.ts";

const bundle = await build({ entryPoints: ["lib/auth.ts"], bundle: true, write: false, platform: "node", format: "esm" });
const { auth, requireMember } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const owner = "owner@example.test", password = randomUUID();
const hash = await hashPassword(password);
const headers = { "oai-authenticated-user-id": "site-owner", "oai-authenticated-user-email": owner };
const origin = "https://wardrobe.example.test";

function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8"));
  for (const migration of journal.entries) sql.exec(readFileSync("drizzle/" + migration.tag + ".sql", "utf8"));
  const prepare = (query, values = []) => ({
    bind(...args) { return prepare(query, args); },
    async first() { return sql.prepare(query).get(...values) || null; },
    async run() { return sql.prepare(query).run(...values); },
  });
  const env = { DB: { prepare, batch: async statements => Promise.all(statements.map(s => s.run())) },
    APP_ORIGIN: origin, ADMIN_OWNER_EMAIL: owner, ADMIN_PASSWORD_HASH: hash };
  let cookie = "", csrf = "";
  async function call(path, body, identity = headers) {
    const response = await auth(new Request(origin + "/api/auth/" + path, {
      method: body ? "POST" : "GET", headers: { ...identity, Origin: origin, Cookie: cookie,
        "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: body && JSON.stringify(body),
    }), env);
    const data = await response.json();
    if (data.csrf) csrf = data.csrf;
    if (response.headers.has("Set-Cookie")) cookie = response.headers.get("Set-Cookie").split(";")[0];
    return { status: response.status, data };
  }
  return { call, env, sql, session: () => cookie };
}
test("admin needs verified site owner plus password, including on subsequent requests", async t => {
  const { call, env, sql, session } = fixture(t);
  await call("session", undefined, {});
  assert.equal(sql.prepare("SELECT count(*) n FROM users").get().n, 0);
  await call("session");
  await call("session");
  assert.equal(sql.prepare("SELECT count(*) n FROM users WHERE role='admin' AND username='admin'").get().n, 1);
  const login = { email: "admin", password, remember: true };
  assert.equal((await call("login", login, {})).status, 401);
  assert.equal((await call("login", login, { ...headers, "oai-authenticated-user-email": "other@example.test" })).status, 401);
  assert.equal((await call("login", { ...login, password: "incorrect" })).status, 401);
  assert.equal((await call("login", { ...login, email: owner })).status, 401);
  const result = await call("login", login);
  assert.equal(result.status, 200);
  assert.equal(result.data.user.role, "admin");
  assert.equal((await call("session")).data.user.username, "admin");
  assert.deepEqual((await call("overview")).data, { accounts: 1, wardrobes: 0, items: 0 });
  assert.equal((await call("overview", undefined, {})).status, 403);
  await assert.rejects(requireMember(new Request(origin + "/api/wardrobe/state", { headers: { Cookie: session() } }), env), { status: 401 });
  const verifier = env.ADMIN_PASSWORD_HASH;
  env.ADMIN_PASSWORD_HASH = "";
  assert.equal((await call("me")).status, 401);
  env.ADMIN_PASSWORD_HASH = verifier;
  assert.equal((await call("logout", {})).status, 200);
  assert.equal((await call("overview")).status, 403);
});
test("regular signup cannot select the admin role or take over the owner's email", async t => {
  const { call } = fixture(t);
  await call("session", undefined, {});
  assert.equal((await call("signup", { email: owner, password }, {})).status, 400);
  const account = await call("signup", { email: "member@example.test", username: "admin", role: "admin", password });
  assert.equal(account.status, 201);
  assert.equal(account.data.user.role, "member");
  assert.equal(account.data.user.username, null);
  assert.equal((await call("overview")).status, 403);
});
test("configuration never promotes an existing email account", async t => {
  const { call, sql } = fixture(t);
  sql.prepare("INSERT INTO users (id,email,created_at) VALUES ('old',?,1)").run(owner);
  await call("session");
  assert.equal(sql.prepare("SELECT role FROM users WHERE id='old'").get().role, "member");
  assert.equal((await call("login", { email: "admin", password })).status, 401);
});
