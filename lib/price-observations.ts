import { AuthError, readJson } from "./auth";
import { digest, safeEqual } from "./password";
import { secureResponse } from "./security";
import { deliverPriceAlert, emailConfigured, type EmailEnv } from "./email";
import { cents, field, productUrl, store } from "./wardrobe-validation";

export type PriceEnv = EmailEnv & { TRACKER_SECRET?: string; PRICE_SOURCE_ID?: string };
export type PriceObservation = {
  item_id: string; store: "hollister" | "uniqlo"; product_url: string; color: string; size: string;
  currency: "USD"; price_cents: number; available: boolean; observed_at: number;
};
export function validateObservation(body: Record<string, unknown>, time = Math.floor(Date.now() / 1000)): PriceObservation {
  const retailer = store(body.store);
  if (body.currency !== "USD") throw new AuthError(400, "Only US-dollar observations are accepted.");
  if (typeof body.available !== "boolean") throw new AuthError(400, "Confirm availability for this exact variant.");
  if (typeof body.observed_at !== "number" || !Number.isSafeInteger(body.observed_at) || body.observed_at > time + 60 || body.observed_at < time - 86400) throw new AuthError(400, "Provide a recent observation time in Unix seconds.");
  return { item_id: field(body.item_id, "an item", 80), store: retailer, product_url: productUrl(body.product_url, retailer), color: field(body.color, "a color", 80), size: field(body.size, "a size", 40), currency: "USD", price_cents: cents(body.price_cents), available: body.available, observed_at: body.observed_at };
}

// Called only with a verified provider's exact US variant quote. Customer
// browsers cannot supply prices through the wardrobe API. D1 batches are atomic;
// the inserted observation ID gates both the alert and the current-price update.
export async function recordObservation(db: D1Database, env: PriceEnv, quote: PriceObservation, source: string) {
  quote = validateObservation(quote);
  source = field(source, "a trusted source identifier", 120);
  const observationId = crypto.randomUUID(), notificationId = crypto.randomUUID();
  const item = await db.prepare("SELECT id FROM wishlist_items WHERE id = ? AND store = ? AND product_url = ? AND color = ? AND size = ?").bind(quote.item_id, quote.store, quote.product_url, quote.color, quote.size).first();
  if (!item) throw new AuthError(404, "The observation does not match a saved US product variant.");
  const results = await db.batch([
    db.prepare(`INSERT INTO price_observations (id,item_id,price_cents,available,source,observed_at)
      SELECT ?,id,?,?,?,? FROM wishlist_items WHERE id = ? AND (last_checked_at IS NULL OR last_checked_at < ?) AND created_at <= ?
      ON CONFLICT(item_id,observed_at) DO NOTHING`).bind(observationId, quote.price_cents, quote.available ? 1 : 0, source, quote.observed_at, quote.item_id, quote.observed_at, quote.observed_at),
    db.prepare(`INSERT INTO price_notifications (id,user_id,item_id,target_revision,title,price_cents,target_cents,created_at,email_status)
      SELECT ?,i.user_id,i.id,i.target_revision,i.title,?,i.target_cents,?,
      CASE WHEN ? = 1 AND EXISTS (SELECT 1 FROM email_preferences p WHERE p.user_id = i.user_id AND p.enabled = 1 AND p.verified_at IS NOT NULL) THEN 'pending' ELSE 'disabled' END
      FROM wishlist_items i WHERE i.id = ? AND ? = 1 AND ? <= i.target_cents
      AND EXISTS (SELECT 1 FROM price_observations o WHERE o.id = ?)
      ON CONFLICT(item_id,target_revision) DO NOTHING RETURNING id`).bind(notificationId, quote.price_cents, quote.observed_at, emailConfigured(env) ? 1 : 0, quote.item_id, quote.available ? 1 : 0, quote.price_cents, observationId),
    db.prepare(`UPDATE wishlist_items SET current_cents = ?, available = ?, last_checked_at = ?
      WHERE id = ? AND (last_checked_at IS NULL OR last_checked_at < ?) AND EXISTS (SELECT 1 FROM price_observations WHERE id = ?)`).bind(quote.price_cents, quote.available ? 1 : 0, quote.observed_at, quote.item_id, quote.observed_at, observationId),
  ]);
  const accepted = results[0].meta.changes > 0, notified = results[1].results.length > 0;
  if (notified) await deliverPriceAlert(db, env, notificationId);
  return { accepted, notified, reason: accepted ? "recorded" : "stale_or_duplicate" };
}

// Reserved for a future, separately verified data connector. Merely setting
// these secrets does not install retailer adapters or activate a schedule.
export async function ingestPrice(request: Request, env: PriceEnv) {
  let response: Response;
  try {
    if (!env.DB || !env.TRACKER_SECRET || env.TRACKER_SECRET.length < 32 || !env.PRICE_SOURCE_ID) throw new AuthError(503, "The trusted price-data connection is not configured.");
    if (request.method !== "POST") throw new AuthError(405, "Use POST for trusted price observations.");
    const authorization = request.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (token.length > 512 || !safeEqual(digest(token), digest(env.TRACKER_SECRET))) throw new AuthError(401, "A trusted price-data credential is required.");
    const quote = validateObservation(await readJson(request));
    response = Response.json(await recordObservation(env.DB, env, quote, env.PRICE_SOURCE_ID));
  } catch (error) {
    response = error instanceof AuthError ? Response.json({ error: error.message }, { status: error.status }) : Response.json({ error: "The price observation could not be recorded." }, { status: 503 });
  }
  return secureResponse(response, request);
}
