import { accountHtml } from "./account-html";
// Authored sprite framing only; never interpolate request data into this markup.
const models = [
  { source: "model-pair-01.webp", cropX: 0, frame: "42 1" },
  { source: "model-pair-01.webp", cropX: -561, frame: "-46.5 -3" },
  { source: "model-pair-02.webp", cropX: 0, frame: "53 2" },
  { source: "model-pair-02.webp", cropX: -561, frame: "-53 -3" },
  { source: "model-pair-03.webp", cropX: 0, frame: "44 40" },
  { source: "model-pair-03.webp", cropX: -561, frame: "-42.5 33" },
];

const modelFigures = models.map(({ source, cropX, frame }) =>
  `<figure class="model-figure" aria-hidden="true"><svg viewBox="${frame} 561 1402" preserveAspectRatio="xMidYMax meet"><svg width="561" height="1402" overflow="hidden"><image href="/${source}" x="${cropX}" width="1122" height="1402" /></svg></svg></figure>`
).join("\n        ");

export const landingHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#dce3d5"><meta name="description" content="Wear it your way. Discover individual looks in the WardrobeWish style showcase."><title>WardrobeWish — Your style, all in one place.</title><link rel="icon" href="/ww-monogram.svg" type="image/svg+xml" sizes="any"><link rel="preload" href="/fonts/questrial-latin-400.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/styles.css"><script src="/photo.js" defer></script><script src="/account.js" defer></script></head>
<body>
<a class="skip-link" href="#showcase">Skip to the showcase</a>
<header class="header"><h1 class="brand-heading"><a class="wordmark" href="/" aria-label="WardrobeWish home"><img class="brand-icon" src="/ww-monogram.svg" width="48" height="48" alt="" aria-hidden="true">WardrobeWish</a></h1><a class="wardrobe-entry" href="/wardrobe">My wardrobe</a><button class="account-link" id="open-account" type="button" aria-haspopup="dialog" aria-controls="account" aria-expanded="false">Sign in</button></header>
<main class="main" id="showcase" tabindex="-1">
  <section class="editorial" aria-label="WardrobeWish style inspiration">
    <div class="photo-frame" id="model-display">
      <div class="model-stage" role="img" aria-label="Six models wearing charcoal tailoring, a sand trench, burgundy knitwear, olive utility wear, indigo denim, and a camel knit polo." aria-live="off">
        ${modelFigures}
      </div>
    </div>
    <div class="editorial-bottom"><h2>Wear it your way.</h2></div>
  </section>
</main>
${accountHtml}
</body></html>`;
