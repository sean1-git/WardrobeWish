import { accountHtml } from "./account-html";
import { studioHtml } from "./studio-html";

export const wardrobeHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fafbf8"><title>My wardrobe · WardrobeWish</title><link rel="icon" href="/ww-monogram.svg" type="image/svg+xml"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/wardrobe.css"><link rel="stylesheet" href="/studio.css"><script type="module" src="/studio.js"></script><script src="/account.js" defer></script><script src="/wardrobe.js" defer></script></head>
<body class="wardrobe-page"><a class="skip-link" href="#wardrobe-main">Skip to your wardrobe</a>
<header class="header"><a class="wordmark" href="/"><img class="brand-icon" src="/ww-monogram.svg" width="48" height="48" alt="">WardrobeWish</a><button class="account-link" id="open-account" type="button" aria-haspopup="dialog" aria-controls="account" aria-expanded="false">Sign in</button></header>
<main id="wardrobe-main" class="wardrobe-main" tabindex="-1">
  <div class="wardrobe-heading"><div><p class="eyebrow">MY WARDROBE</p><h1>A wardrobe that feels like you.</h1><p class="lead">Build your model. Try an outfit. Keep your favorites.</p></div><span class="currency-label">United States · USD</span></div>
  ${studioHtml}
  <details class="wishlist-workspace" id="wishlist-workspace"><summary>Wishlists &amp; price alerts</summary>
  <div id="wardrobe-message" class="notice" role="status" aria-live="polite" hidden></div>
  <section id="signin-prompt" class="empty-panel" hidden><h2>A home for your next favorite.</h2><p>Sign in to save items from Hollister and UNIQLO across your devices.</p><button id="wardrobe-signin" class="primary" type="button">Sign in or create an account</button></section>
  <p id="wardrobe-loading" role="status">Loading your wardrobe…</p>
  <div id="wardrobe-content" hidden>
    <div class="setup-notice"><strong id="tracking-label">Price monitoring needs setup</strong><p id="tracking-message">Your items and targets are saved. Automatic price checks are not active until a live pricing source is connected.</p></div>
    <div class="wardrobe-layout">
      <aside class="wardrobe-sidebar" aria-label="Your collections">
        <h2>Wardrobes</h2><div id="wardrobe-list" class="collection-list"></div>
        <form id="wardrobe-form"><label for="wardrobe-name">New wardrobe</label><div class="inline-form"><input id="wardrobe-name" name="name" placeholder="e.g. Everyday essentials" required maxlength="80"><button class="secondary" type="submit">Create</button></div></form>
        <div class="store-links"><h2>Find your next piece</h2><a href="https://www.hollisterco.com/shop/us" target="_blank" rel="noopener noreferrer">Browse Hollister</a><a href="https://www.uniqlo.com/us/en/" target="_blank" rel="noopener noreferrer">Browse UNIQLO</a><p>Copy a US product link and save it here.</p></div>
      </aside>
      <section class="wishlist-panel" aria-labelledby="wishlist-heading">
        <div class="section-heading"><h2 id="wishlist-heading">All saved pieces</h2><span id="item-count"></span></div>
        <details id="add-item-panel" open><summary>Save a piece</summary><form id="item-form" class="item-form">
          <div><label for="item-store">Store</label><select id="item-store" name="store"><option value="hollister">Hollister</option><option value="uniqlo">UNIQLO</option></select></div>
          <div><label for="item-wardrobe">Wardrobe</label><select id="item-wardrobe" name="wardrobe_id" required></select></div>
          <div class="wide"><label for="item-url">US product link</label><input id="item-url" name="product_url" type="url" placeholder="https://www.hollisterco.com/shop/us/p/…" required maxlength="1500"></div>
          <div class="wide"><label for="item-title">Item name</label><input id="item-title" name="title" placeholder="e.g. Relaxed cotton shirt" required maxlength="160"></div>
          <div><label for="item-color">Color</label><input id="item-color" name="color" placeholder="e.g. Navy" required maxlength="80"></div>
          <div><label for="item-size">Size</label><input id="item-size" name="size" placeholder="e.g. M" required maxlength="40"></div>
          <div><label for="item-target">Target price (USD)</label><input id="item-target" name="target" type="number" min="0.01" max="99999.99" step="0.01" placeholder="25.00" required></div>
          <div class="form-action"><button id="save-item" class="primary" type="submit">Add to wishlist</button></div>
          <p class="form-hint wide">The target applies to this size and color, before shipping and tax. We’ll only alert on a confirmed price at or below your target.</p>
        </form></details>
        <div id="wishlist-items" class="wishlist-items"></div>
      </section>
    </div>
    <section class="alerts-panel" aria-labelledby="alerts-heading"><div><p class="eyebrow">WHEN IT’S THE RIGHT PRICE</p><h2 id="alerts-heading">Your alerts</h2><p>Target-price alerts appear here when live tracking is connected.</p><div id="notifications"></div></div><div class="email-card"><h3>Email alerts</h3><p id="email-status">Email delivery needs setup.</p><label class="email-toggle"><input id="email-enabled" type="checkbox" disabled> Email me when a target is reached</label><button id="verify-email" class="secondary" type="button" hidden>Send verification email</button><form id="verify-email-form" hidden><label for="email-token">Verification code</label><input id="email-token" required autocomplete="one-time-code"><button class="secondary" type="submit">Verify email</button></form></div></section>
  </div>
  </details>
</main>
${accountHtml}
</body></html>`;
