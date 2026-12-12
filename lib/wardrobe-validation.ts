import { AuthError } from "./auth";

export type Store = "hollister" | "uniqlo";
export const storeNames = { hollister: "Hollister", uniqlo: "UNIQLO" } as const;
export function field(value: unknown, label: string, maximum: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maximum || /[\u0000-\u001f\u007f]/.test(value)) throw new AuthError(400, `Enter ${label} (up to ${maximum} characters).`);
  return value.trim();
}
export function cents(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > 100_000_000) throw new AuthError(400, "Enter a USD price from $0.01 to $1,000,000.00 with at most two decimal places.");
  return value;
}
export function store(value: unknown): Store {
  if (value !== "hollister" && value !== "uniqlo") throw new AuthError(400, "Choose Hollister or UNIQLO.");
  return value;
}
export function productUrl(value: unknown, retailer: Store) {
  let url: URL;
  try { url = new URL(field(value, "a product URL", 1800)); } catch { throw new AuthError(400, "Enter a valid US product URL for the selected store."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash || /%2f|%5c/i.test(url.pathname)) throw new AuthError(400, "Use an HTTPS US product link without a fragment, credentials or custom port.");
  const allowed = retailer === "uniqlo" ? ["uniqlo.com", "www.uniqlo.com"] : ["hollisterco.com", "www.hollisterco.com"];
  const path = retailer === "uniqlo" ? /^\/us\/en\/products\/E\d+-\d{3}\/\d{2}\/?$/ : /^\/shop\/us\/p\/[a-zA-Z0-9][a-zA-Z0-9_-]*\/?$/;
  if (!allowed.includes(url.hostname) || !path.test(url.pathname)) throw new AuthError(400, `Use a ${storeNames[retailer]} US product page for this item.`);
  url.hostname = allowed[1];
  url.pathname = url.pathname.replace(/\/$/, "");
  const clean = new URLSearchParams();
  const keys = retailer === "uniqlo" ? ["colorDisplayCode", "sizeDisplayCode"] : ["seq"];
  for (const key of keys) {
    const value = url.searchParams.get(key);
    if (value !== null) {
      if (!/^\d{1,12}$/.test(value)) throw new AuthError(400, "The product variant in this URL is invalid.");
      clean.set(key, value);
    }
  }
  url.search = clean.toString();
  return url.toString();
}
