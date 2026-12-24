# QuickSync

Admin dashboard → QuickSync. API under `/api/quicksync` (admin role required). Needs PostgreSQL.

## Status

| Platform | State |
| --- | --- |
| Shopify | Product create, price and stock push; import of new products. Not yet tested against a real store. |
| WooCommerce, Amazon, Flipkart | Not implemented. |
| Orders (all platforms) | Not implemented. |

## Setup
1. Create an app for your store with the scopes listed in `.env.example`.
2. Set the `SHOPIFY_*` variables (locally in `.env`, or in Vercel project settings) and redeploy.
3. Test on a Shopify development store first. Use **Preview** before any real sync.

## Rules
- AMTA is the master for price and stock. Products are matched by SKU.
- New Shopify products are created as drafts.
- Stock is overwritten only if Shopify still has the quantity QuickSync last saw; otherwise a conflict is raised.
- Import adds active Shopify variants whose SKU is unknown to AMTA, one product per variant. It never overwrites.
- Prices are copied as numbers, with no currency conversion.

## Limits
- Shopify sales do not reduce AMTA stock until you resolve the conflict ("Use Shopify"). AMTA sales reach
  Shopify only when you run a push. Until order sync and automation exist, items can be oversold.
- Sync is manual. Keep the browser tab open until it finishes (batches of 5 products).
