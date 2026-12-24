# PIN-code Shipping & Delivery Module

Status: **Phases 1-3 of 8 implemented** (foundation, calculation engine, PIN serviceability + import).
See "Roadmap" at the bottom for what is still to come.

## Design principles
* **Rate calculation is independent of courier integration.** `shipping.engine` is pure Java (no Spring/DB);
  it prices a shipment from a `RateCard` loaded from the database. Couriers only supply serviceability / live
  rates through adapters (Phase 4), so providers can be swapped without touching checkout.
* **Nothing is hardcoded**: courier prices, volumetric divisors, slabs, COD fees, surcharges, GST, thresholds all
  live in PostgreSQL (`shipping_rates`, `shipping_weight_slabs`, `courier_partners`, `shipping_rules`).
* **No fabricated serviceability.** An unknown PIN is "not deliverable", not "probably fine".
* **Backend is authoritative.** Prices/serviceability must be recomputed server-side at order creation (Phase 6).

## Calculation
```
volumetric_kg = sum( L x W x H (cm) / divisor x qty )          # divisor from courier / rate card
chargeable_kg = ceil_to_step( max(actual, volumetric, min_chargeable), rounding_step )
freight       = slab.charge + ceil((chargeable - slab.from)/step) * step_charge
subtotal      = freight + fuel% * freight + COD + remote + handling      (floored at min shipping charge)
COD           = max(cod_fixed, cod_percent * order_value)                  (COD orders only)
discount      = free-shipping waiver (COD fee kept unless rule says waive_cod_charge)
GST           = EXCLUSIVE: added on (subtotal - discount) | INCLUSIVE: extracted for display | NONE
```
Free-shipping thresholds are compared against the cart subtotal **after discounts** unless a rule is set to
`BEFORE_DISCOUNT`. Product/category rules require every cart item to qualify.

> GST on courier/logistics charges is configured per rate card (`gst_percent`, `gst_mode`). Confirm the correct
> rate and treatment for your business with a chartered accountant; it is deliberately not hardcoded.

## Database
Flyway migrations in `src/main/resources/db/migration`:
* `V1__shipping_schema.sql` - 15 required tables + `shipping_audit_log` (admin change audit).
* `V2__shipping_seed_reference.sql` - zones, shipping methods, disabled courier rows. **No prices, no
  serviceability, no credentials.**
* Existing tables (`users, products, orders, payments`) are not modified. They use TEXT ids, so the new tables
  reference them by plain TEXT columns (validated in the service layer) instead of FKs; this keeps fresh installs
  working because Flyway runs before Hibernate creates the legacy tables.
* `spring.flyway.baseline-on-migrate=true` + `baseline-version=0` lets Flyway adopt the existing production DB.
  Take a Neon branch/backup before the first deploy.
* Sample data for testing: `src/main/resources/db/sample/sample_shipping_data.csv` (import via the admin API).
  It is not part of migrations, so it never reaches production unless you import it.

## Endpoints implemented so far
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/shipping/check-pincode` | service key | body `{ "pincode": "110001" }`; rate limited |
| GET  | `/api/shipping/serviceability/{pincode}` | service key | same result; rate limited |
| POST | `/api/admin/shipping/pincodes/import` | **admin key** | multipart CSV `file`; `dryRun`, `strict` params; audited |

Swagger UI: `/swagger-ui.html`, spec: `/api-docs` (both require the API key).

Responses carry one of: `DELIVERY_AVAILABLE`, `DELIVERY_UNAVAILABLE`, `COD_UNAVAILABLE_PREPAID_AVAILABLE`,
`TEMPORARY_DISRUPTION`, `COURIER_SERVICE_UNAVAILABLE`.

## Security
* `SPRING_BACKEND_API_KEY` -> `ROLE_SERVICE` (storefront server). `SPRING_ADMIN_API_KEY` -> `ROLE_SERVICE` +
  `ROLE_ADMIN` (required for `/api/admin/**`). Never expose either key to browsers.
* The storefront should forward the end customer's address in `X-Client-IP` (used for rate limiting) and the
  admin user in `X-Actor` (recorded in the audit log).
* PIN rate limit: `SHIPPING_RATELIMIT_PER_MINUTE` per client (in-memory per instance).
* Courier credentials: stored encrypted (`SHIPPING_CREDENTIALS_KEY`, AES-256-GCM) - wired up in Phase 4.

## Caching
`pincodeServiceability` cache: Caffeine (10 min expiry) by default, Redis with `CACHE_TYPE=redis` + `REDIS_URL`.
PIN imports clear the cache.

## Tests
`mvn test` runs `ShippingEngineTest` (21 pure unit tests: volumetric weight, slabs, COD, surcharges, GST modes,
free-shipping rules, zone resolution, input validation). Phase 4+ adds Testcontainers integration tests.

## Roadmap
4. Courier adapters (Shiprocket, Delhivery, Blue Dart, Ecom Express): serviceability/rates/AWB/pickup/tracking/
   cancel/NDR/RTO/reverse pickup, Resilience4j, idempotent shipment creation, webhook signature verification.
5. Warehouses + multi-warehouse cart splitting and consolidation.
6. `/api/shipping/calculate`, `/methods`, `/estimate`; checkout UI; backend revalidation in `/api/payments/create`;
   persist calculation breakdown on the order.
7. Admin dashboard (rates, zones, slabs, warehouses, couriers, rules, shipments, audit log, Excel import).
8. Docker Compose (Postgres + Redis), deployment docs, remaining integration tests.
