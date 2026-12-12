# WardrobeWish

Try outfits on a 3D model, save your favorite looks, and set a USD target price for clothes you want to buy.

## Try it locally

Use Node.js 22.19 or newer. From a fresh clone, run these commands in order.

```sh
npm ci
npm run build
npm run db:local
npm start -- --port 8787
```

Open [My wardrobe](http://127.0.0.1:8787/wardrobe). You can try on clothes as a guest. Create a local account to save outfits and wishlists.

## Set a price alert

1. Open **Wishlists & price alerts** and create a wardrobe.
2. Paste a US product link from Hollister or UNIQLO. Enter the item name, color, and size.
3. Enter your target price in USD and select **Add to wishlist**.

An in-stock item triggers an in-app alert when its size and color match and the price reaches your target or drops below it. For a **\$35** target, **\$34.99** qualifies before shipping and tax.

**The local demo saves your wishlist.** Automatic price checks require a retailer feed and a schedule. Email alerts also require a verified sender and recipient.

## Development

The app uses TypeScript, Three.js, Cloudflare Workers, and D1.

- Run `npm test` for unit tests and `npm run typecheck` for type checks.
- See [`.env.example`](.env.example) for optional settings. Keep credentials in an ignored `.dev.vars` file or your host's secret store.

## Contributor

[Sean Lee (@sean1-git)](https://github.com/sean1-git)
