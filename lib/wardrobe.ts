import { AuthError, readJson, requireMember } from "./auth";
import { secureResponse } from "./security";
import { digest, randomToken } from "./password";
import { emailConfigured, sendEmail, type EmailEnv } from "./email";
import { cents, field, productUrl, store } from "./wardrobe-validation";

const now = () => Math.floor(Date.now() / 1000);
const json = (data: unknown, status = 200) => Response.json(data, { status });
const missing = () => new AuthError(404, "That item or wardrobe is no longer available.");
type Preferences = { enabled: number; verified_at: number | null; requested_at: number | null };
async function ownedWardrobe(db: D1Database, id: unknown, userId: string) {
  const key = field(id, "a wardrobe", 80);
  if (!await db.prepare("SELECT id FROM wardrobes WHERE id = ? AND user_id = ?").bind(key, userId).first()) throw missing();
  return key;
}
async function handle(request: Request, env: EmailEnv) {
  if (request.method !== "GET" && request.method !== "POST") throw new AuthError(405, "This action is not available.");
  const { db, user } = await requireMember(request, env);
  const path = new URL(request.url).pathname;
  if (request.method === "GET" && path === "/api/wardrobe/state") {
    const results = await db.batch([
      db.prepare("SELECT id, name, created_at FROM wardrobes WHERE user_id = ? ORDER BY created_at, id").bind(user.id),
      db.prepare("SELECT id, wardrobe_id, store, product_url, title, color, size, target_cents, current_cents, available, last_checked_at, created_at FROM wishlist_items WHERE user_id = ? ORDER BY created_at DESC, id").bind(user.id),
      db.prepare("SELECT id, item_id, title, price_cents, target_cents, created_at, read_at, email_status FROM price_notifications WHERE user_id = ? ORDER BY created_at DESC, id LIMIT 100").bind(user.id),
      db.prepare("SELECT enabled, verified_at FROM email_preferences WHERE user_id = ?").bind(user.id),
    ]);
    const preferences = results[3].results[0] as unknown as Preferences | undefined;
    return json({
      wardrobes: results[0].results,
      items: results[1].results.map(item => ({ ...(item as Record<string, unknown>), tracking_status: "pending_source" })),
      notifications: results[2].results,
      email: { configured: emailConfigured(env), verified: Boolean(preferences?.verified_at), enabled: Boolean(preferences?.enabled) },
      tracking: { configured: false, message: "Live price checks are awaiting a supported retailer data connection. Saved items are not being monitored yet." },
    });
  }
  if (request.method !== "POST") throw new AuthError(404, "This action is not available.");
  const body = await readJson(request);
  if (path === "/api/wardrobe/wardrobes") {
    const name = field(body.name, "a wardrobe name", 80), id = crypto.randomUUID();
    const result = await db.prepare("INSERT INTO wardrobes (id,user_id,name,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM wardrobes WHERE user_id = ?) < 20").bind(id, user.id, name, now(), user.id).run();
    if (!result.meta.changes) throw new AuthError(409, "You can save up to 20 wardrobes.");
    return json({ id }, 201);
  }
  if (path === "/api/wardrobe/wardrobes/update") {
    const id = await ownedWardrobe(db, body.id, user.id);
    await db.prepare("UPDATE wardrobes SET name = ? WHERE id = ? AND user_id = ?").bind(field(body.name, "a wardrobe name", 80), id, user.id).run();
    return json({ ok: true });
  }
  if (path === "/api/wardrobe/wardrobes/delete") {
    const id = await ownedWardrobe(db, body.id, user.id);
    const result = await db.prepare("DELETE FROM wardrobes WHERE id = ? AND user_id = ? AND NOT EXISTS (SELECT 1 FROM wishlist_items WHERE wardrobe_id = ?)").bind(id, user.id, id).run();
    if (!result.meta.changes) throw new AuthError(409, "Move or remove this wardrobe's items before deleting it.");
    return json({ ok: true });
  }
  if (path === "/api/wardrobe/items") {
    const wardrobe = await ownedWardrobe(db, body.wardrobe_id, user.id), retailer = store(body.store);
    const url = productUrl(body.product_url, retailer), title = field(body.title, "a product name", 160), color = field(body.color, "a color", 80), size = field(body.size, "a size", 40), target = cents(body.target_cents), id = crypto.randomUUID();
    const result = await db.prepare(`INSERT INTO wishlist_items (id,user_id,wardrobe_id,store,product_url,title,color,size,target_cents,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM wishlist_items WHERE user_id = ?) < 200
      AND EXISTS (SELECT 1 FROM wardrobes WHERE id = ? AND user_id = ?) ON CONFLICT DO NOTHING`).bind(id, user.id, wardrobe, retailer, url, title, color, size, target, now(), user.id, wardrobe, user.id).run();
    if (!result.meta.changes) throw new AuthError(409, "This variant is already saved, or you've reached the 200-item limit.");
    return json({ id }, 201);
  }
  if (path === "/api/wardrobe/items/update") {
    const id = field(body.id, "an item", 80), target = cents(body.target_cents);
    const item = await db.prepare("SELECT wardrobe_id FROM wishlist_items WHERE id = ? AND user_id = ?").bind(id, user.id).first<{ wardrobe_id: string }>();
    if (!item) throw missing();
    const wardrobe = body.wardrobe_id === undefined ? item.wardrobe_id : await ownedWardrobe(db, body.wardrobe_id, user.id);
    const result = await db.prepare(`UPDATE wishlist_items SET wardrobe_id = ?, target_revision = target_revision + CASE WHEN target_cents <> ? THEN 1 ELSE 0 END, target_cents = ?
      WHERE id = ? AND user_id = ? AND EXISTS (SELECT 1 FROM wardrobes WHERE id = ? AND user_id = ?)`).bind(wardrobe, target, target, id, user.id, wardrobe, user.id).run();
    if (!result.meta.changes) throw missing();
    return json({ ok: true });
  }
  if (path === "/api/wardrobe/items/delete" || path === "/api/wardrobe/notifications/read") {
    const id = field(body.id, "an item", 80);
    const result = path.endsWith("/delete")
      ? await db.prepare("DELETE FROM wishlist_items WHERE id = ? AND user_id = ?").bind(id, user.id).run()
      : await db.prepare("UPDATE price_notifications SET read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?").bind(now(), id, user.id).run();
    if (!result.meta.changes) throw missing();
    return json({ ok: true });
  }
  if (path === "/api/wardrobe/email/settings") {
    if (typeof body.enabled !== "boolean") throw new AuthError(400, "Choose whether to receive email alerts.");
    if (body.enabled && !emailConfigured(env)) throw new AuthError(503, "Email alerts need a verified sender before they can be enabled.");
    const preferences = await db.prepare("SELECT verified_at FROM email_preferences WHERE user_id = ?").bind(user.id).first<Preferences>();
    if (body.enabled && !preferences?.verified_at) throw new AuthError(409, "Verify your email address before enabling alerts.");
    await db.prepare("INSERT INTO email_preferences (user_id,enabled) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET enabled = excluded.enabled").bind(user.id, body.enabled ? 1 : 0).run();
    return json({ ok: true });
  }
  if (path === "/api/wardrobe/email/request-verification") {
    if (!emailConfigured(env)) throw new AuthError(503, "Email alerts need a verified sender before they can be enabled.");
    const token = randomToken(), time = now();
    const result = await db.prepare(`INSERT INTO email_preferences (user_id,verification_hash,verification_expires_at,requested_at) VALUES (?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET verification_hash = excluded.verification_hash, verification_expires_at = excluded.verification_expires_at, requested_at = excluded.requested_at
      WHERE email_preferences.requested_at IS NULL OR email_preferences.requested_at <= ?`).bind(user.id, digest(token), time + 1800, time, time - 60).run();
    if (!result.meta.changes) throw new AuthError(429, "Please wait a minute before requesting another verification email.", 60);
    const link = new URL("/wardrobe", env.APP_ORIGIN); link.hash = `verify=${token}`;
    await sendEmail(env, user.email, "Verify your WardrobeWish email", `Verify this email address to enable price alerts:\n${link.toString()}\n\nThis link expires in 30 minutes. It only works when signed in to the account that requested it. If you didn't request this, ignore this email.`, `verify-${digest(token)}`);
    return json({ ok: true });
  }
  if (path === "/api/wardrobe/email/verify") {
    if (typeof body.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.token)) throw new AuthError(400, "This verification link is invalid or expired.");
    const result = await db.prepare("UPDATE email_preferences SET verified_at = ?, verification_hash = NULL, verification_expires_at = NULL WHERE user_id = ? AND verification_hash = ? AND verification_expires_at > ?").bind(now(), user.id, digest(body.token), now()).run();
    if (!result.meta.changes) throw new AuthError(400, "This verification link is invalid or expired.");
    return json({ ok: true });
  }
  throw new AuthError(404, "This action is not available.");
}
export async function wardrobe(request: Request, env: EmailEnv) {
  let response: Response;
  try { response = await handle(request, env); }
  catch (error) {
    response = error instanceof AuthError
      ? Response.json({ error: error.message }, { status: error.status, headers: error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined })
      : json({ error: "Your wardrobe is temporarily unavailable. Please try again later." }, 503);
  }
  return secureResponse(response, request);
}
