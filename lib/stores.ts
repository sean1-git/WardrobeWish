export type CatalogStore = {
  id: string;
  name: string;
  url: string;
  domains: string[];
};

// A browse-and-save directory, not a live stock or pricing integration.
// Storefront URLs were checked against the retailers' own sites in December 2026.
// Hosts are explicit: related brands and arbitrary subdomains are not interchangeable.
export const STORES: CatalogStore[] = [
  { id: "personal", name: "My own clothes", url: "", domains: [] },
  { id: "abercrombie", name: "Abercrombie & Fitch", url: "https://www.abercrombie.com/shop/us", domains: ["abercrombie.com", "www.abercrombie.com"] },
  { id: "adidas", name: "adidas", url: "https://www.adidas.com/us", domains: ["adidas.com", "www.adidas.com"] },
  { id: "aerie", name: "Aerie", url: "https://www.ae.com/us/en/c/aerie/cat4840006", domains: ["ae.com", "www.ae.com"] },
  { id: "alo", name: "Alo", url: "https://www.aloyoga.com/", domains: ["aloyoga.com", "www.aloyoga.com"] },
  { id: "american-eagle", name: "American Eagle", url: "https://www.ae.com/us/en", domains: ["ae.com", "www.ae.com"] },
  { id: "anthropologie", name: "Anthropologie", url: "https://www.anthropologie.com/", domains: ["anthropologie.com", "www.anthropologie.com"] },
  { id: "aritzia", name: "Aritzia", url: "https://www.aritzia.com/us/en", domains: ["aritzia.com", "www.aritzia.com"] },
  { id: "asos", name: "ASOS", url: "https://www.asos.com/us/", domains: ["asos.com", "www.asos.com"] },
  { id: "banana-republic", name: "Banana Republic", url: "https://bananarepublic.gap.com/", domains: ["bananarepublic.gap.com"] },
  { id: "bloomingdales", name: "Bloomingdale’s", url: "https://www.bloomingdales.com/", domains: ["bloomingdales.com", "www.bloomingdales.com"] },
  { id: "carhartt", name: "Carhartt", url: "https://www.carhartt.com/", domains: ["carhartt.com", "www.carhartt.com"] },
  { id: "cos", name: "COS", url: "https://www.cos.com/en-us", domains: ["cos.com", "www.cos.com"] },
  { id: "everlane", name: "Everlane", url: "https://www.everlane.com/", domains: ["everlane.com", "www.everlane.com"] },
  { id: "free-people", name: "Free People", url: "https://www.freepeople.com/", domains: ["freepeople.com", "www.freepeople.com"] },
  { id: "gap", name: "Gap", url: "https://www.gap.com/", domains: ["gap.com", "www.gap.com"] },
  { id: "gymshark", name: "Gymshark", url: "https://www.gymshark.com/", domains: ["gymshark.com", "www.gymshark.com"] },
  { id: "hm", name: "H&M", url: "https://www2.hm.com/en_us/index.html", domains: ["hm.com", "www.hm.com", "www2.hm.com"] },
  { id: "hollister", name: "Hollister", url: "https://www.hollisterco.com/shop/us", domains: ["hollisterco.com", "www.hollisterco.com"] },
  { id: "jcrew", name: "J.Crew", url: "https://www.jcrew.com/", domains: ["jcrew.com", "www.jcrew.com"] },
  { id: "levis", name: "Levi’s", url: "https://www.levi.com/US/en_US/", domains: ["levi.com", "www.levi.com"] },
  { id: "lululemon", name: "lululemon", url: "https://shop.lululemon.com/", domains: ["lululemon.com", "www.lululemon.com", "shop.lululemon.com"] },
  { id: "macys", name: "Macy’s", url: "https://www.macys.com/", domains: ["macys.com", "www.macys.com"] },
  { id: "madewell", name: "Madewell", url: "https://www.madewell.com/", domains: ["madewell.com", "www.madewell.com"] },
  { id: "mango", name: "Mango", url: "https://shop.mango.com/us/en", domains: ["mango.com", "www.mango.com", "shop.mango.com"] },
  { id: "new-balance", name: "New Balance", url: "https://www.newbalance.com/", domains: ["newbalance.com", "www.newbalance.com"] },
  { id: "nike", name: "Nike", url: "https://www.nike.com/", domains: ["nike.com", "www.nike.com"] },
  { id: "nordstrom", name: "Nordstrom", url: "https://www.nordstrom.com/", domains: ["nordstrom.com", "www.nordstrom.com"] },
  { id: "old-navy", name: "Old Navy", url: "https://oldnavy.gap.com/", domains: ["oldnavy.gap.com"] },
  { id: "pacsun", name: "Pacsun", url: "https://www.pacsun.com/", domains: ["pacsun.com", "www.pacsun.com"] },
  { id: "patagonia", name: "Patagonia", url: "https://www.patagonia.com/home/", domains: ["patagonia.com", "www.patagonia.com"] },
  { id: "puma", name: "PUMA", url: "https://us.puma.com/us/en", domains: ["puma.com", "www.puma.com", "us.puma.com"] },
  { id: "ralph-lauren", name: "Ralph Lauren", url: "https://www.ralphlauren.com/", domains: ["ralphlauren.com", "www.ralphlauren.com"] },
  { id: "reformation", name: "Reformation", url: "https://www.thereformation.com/", domains: ["thereformation.com", "www.thereformation.com"] },
  { id: "ssense", name: "SSENSE", url: "https://www.ssense.com/en-us", domains: ["ssense.com", "www.ssense.com"] },
  { id: "the-north-face", name: "The North Face", url: "https://www.thenorthface.com/en-us", domains: ["thenorthface.com", "www.thenorthface.com"] },
  { id: "target", name: "Target", url: "https://www.target.com/", domains: ["target.com", "www.target.com"] },
  { id: "uniqlo", name: "UNIQLO", url: "https://www.uniqlo.com/us/en/", domains: ["uniqlo.com", "www.uniqlo.com"] },
  { id: "urban-outfitters", name: "Urban Outfitters", url: "https://www.urbanoutfitters.com/", domains: ["urbanoutfitters.com", "www.urbanoutfitters.com"] },
  { id: "vans", name: "Vans", url: "https://www.vans.com/en-us", domains: ["vans.com", "www.vans.com"] },
  { id: "zara", name: "Zara", url: "https://www.zara.com/us/", domains: ["zara.com", "www.zara.com"] },
];

export function getStore(id: unknown): CatalogStore | undefined {
  return typeof id === "string" ? STORES.find((store) => store.id === id) : undefined;
}

const TRACKING_PARAMS = new Set([
  "fbclid", "gclid", "dclid", "msclkid", "ttclid", "twclid",
  "mc_cid", "mc_eid", "irclickid", "irgwc", "clickid", "affid",
  "affiliate_id", "referrer", "tracking_id", "srsltid",
]);

/** Validate a saved catalog link without fetching it or implying live inventory. */
export function normalizeCatalogUrl(value: unknown, storeId: unknown): string {
  const store = getStore(storeId);
  if (!store) throw new Error("Choose a store from the list.");
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error("Enter a valid clothing link.");
  if (value.length > 1800 || /[\u0000-\u001f\u007f\\]/u.test(value)) {
    throw new Error("Enter a valid clothing link under 1,800 characters.");
  }

  const input = value.trim();
  if (!input) return "";
  if (store.id === "personal") throw new Error("Choose a store to save a clothing link.");

  // Check raw authority too: URL removes an explicit default :443 port.
  const authority = /^https:\/\/([^/?#]+)/i.exec(input)?.[1];
  if (!authority || /[:@\s]/u.test(authority)) {
    throw new Error("Use an HTTPS store link without a login or port.");
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Enter a valid clothing link.");
  }

  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("Use an HTTPS store link without a login or port.");
  }
  // Only known public storefront hosts are accepted, excluding IPs, localhost,
  // private names, lookalike suffixes, and unlisted subdomains without DNS access.
  if (!store.domains.includes(url.hostname)) {
    throw new Error(`Use a link from ${store.name}'s website.`);
  }

  for (const key of Array.from(url.searchParams.keys())) {
    const lowerKey = key.toLowerCase();
    if (lowerKey.startsWith("utm_") || TRACKING_PARAMS.has(lowerKey)) {
      url.searchParams.delete(key);
    }
  }
  url.hash = "";
  return url.href;
}
