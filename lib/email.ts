import { AuthError, type AuthEnv } from "./auth";

export type EmailEnv = AuthEnv & { RESEND_API_KEY?: string; ALERT_EMAIL_FROM?: string };
export function emailConfigured(env: EmailEnv) {
  return Boolean(env.RESEND_API_KEY && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(env.ALERT_EMAIL_FROM || "") && env.APP_ORIGIN);
}
export async function sendEmail(env: EmailEnv, recipient: string, subject: string, text: string, idempotencyKey: string) {
  if (!emailConfigured(env)) throw new AuthError(503, "Email alerts need a verified sender before they can be enabled.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ from: env.ALERT_EMAIL_FROM, to: [recipient], subject, text }),
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  // Provider responses can contain recipient data. Never return them to the browser.
  if (!response.ok) { await response.body?.cancel(); throw new AuthError(503, "Email could not be sent. Try again later."); }
  await response.body?.cancel();
}

// A durable claim makes alert delivery at-most-once even after the provider's
// 24-hour idempotency window. Unknown/failed deliveries need operator review;
// blindly retrying an old attempt could send a duplicate.
export async function deliverPriceAlert(db: D1Database, env: EmailEnv, id: string) {
  if (!emailConfigured(env)) return;
  const row = await db.prepare(`UPDATE price_notifications SET email_status = 'sending'
    WHERE id = ? AND email_status = 'pending' AND EXISTS
    (SELECT 1 FROM email_preferences p WHERE p.user_id = price_notifications.user_id AND p.enabled = 1 AND p.verified_at IS NOT NULL)
    RETURNING id, user_id, title, price_cents, target_cents`).bind(id).first<{ id: string; user_id: string; title: string; price_cents: number; target_cents: number }>();
  if (!row) return;
  const user = await db.prepare("SELECT email FROM users WHERE id = ?").bind(row.user_id).first<{ email: string }>();
  if (!user) return;
  try {
    const origin = new URL(env.APP_ORIGIN!).origin;
    await sendEmail(env, user.email, "Your WardrobeWish target price was reached", `${row.title} is now $${(row.price_cents / 100).toFixed(2)} USD, at or below your $${(row.target_cents / 100).toFixed(2)} target.\n\nOpen your wardrobe to check the offer: ${origin}/wardrobe\n\nPrices exclude shipping and taxes and can change. Disable email alerts in your wardrobe's notification settings.`, `price-alert-${id}`);
    await db.prepare("UPDATE price_notifications SET email_status = 'sent' WHERE id = ? AND email_status = 'sending'").bind(id).run();
  } catch {
    await db.prepare("UPDATE price_notifications SET email_status = 'delivery_unknown' WHERE id = ? AND email_status = 'sending'").bind(id).run();
  }
}
