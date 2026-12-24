# QuickSync

Admin dashboard → QuickSync. API under `/api/quicksync` (admin role required). Needs PostgreSQL.

## Status

None of these has been tested against a real seller account.

| Platform | Push price and stock | Create products | Import into AMTA |
| --- | --- | --- | --- |
| Shopify | yes | yes (draft) | yes |
| WooCommerce | yes | yes (draft) | yes (simple products) |
| Amazon | existing listings, seller-fulfilled stock | no, use Seller Central | yes |
| Flipkart | existing listings | no, use Seller Hub | yes (active listings) |

Order sync is not implemented on any platform.

## Setup
1. Get API access for each platform (Amazon needs an approved SP-API app; Flipkart a Seller API app).
2. Set that platform's variables from `.env.example` on the server and redeploy.
3. Set the price rates. Use a test store or a few test SKUs first, and always **Preview**.

## Rules
- AMTA is the master for price and stock. Products are matched by SKU.
- Stock is overwritten only if the channel still has the quantity QuickSync last saw; otherwise a conflict is raised.
  Only Shopify can enforce this atomically; on the others a sale in the second between read and write can be lost.
- Amazon and Flipkart apply changes later, so wait 30 minutes before checking the same SKU again.
- Import adds active items whose SKU is unknown to AMTA. It never overwrites.
- Flipkart MRP is never changed; a selling price above MRP is rejected.

## Limits
- Channel sales do not reduce AMTA stock until you resolve the conflict ("Use channel stock"). AMTA sales reach
  channels only when you run a push. With several channels, items can be oversold.
- Sync is manual. Keep the browser tab open until it finishes (batches of 5 products).
