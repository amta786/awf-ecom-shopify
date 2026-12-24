# AWF SpringPost (`https://github.com/amta786/awf-springpost`)

Centralized Spring Boot shipping, PIN code serviceability, courier adapter, and e-commerce backend microservice (**Java 21**, **Spring Boot 3.5.16**, **PostgreSQL**, **Flyway**, **Redis**, **Resilience4j**, **OpenAPI/Swagger**).

## Shipping Architecture Modules

- **Flyway Migrations (`V1__shipping_schema.sql`, `V2__seed_shipping_data.sql`)**: 15 PostgreSQL tables (`shipping_zones`, `shipping_pincodes`, `shipping_methods`, `courier_partners`, `courier_serviceability`, `shipping_rates`, `shipping_weight_slabs`, `warehouses`, `warehouse_inventory`, `shipping_rules`, `shipping_calculations`, `shipments`, `shipment_tracking_events`, `shipping_rate_history`, `reverse_pickups`).
- **Modular Courier Adapters**: `ShiprocketCourierAdapter`, `DelhiveryCourierAdapter`, `BlueDartCourierAdapter`, `EcomExpressCourierAdapter`, and `ManualCourierAdapter` with Resilience4j circuit breaker / retry / timeout and automatic configured-rule fallback.
- **Centralized Calculation & Warehouse Engine**:
  - Volumetric weight: `(L × W × H) / volumetricDivisor` vs actual weight (`max(actual, volumetric)`) with configurable weight-slab rounding.
  - Multi-warehouse stock-aware routing & shipment consolidation.
  - Free-shipping rules evaluated *after* order discounts across threshold, product, category, PIN/zone, prepaid-only, promo, and membership rules + GST calculation.

## Key REST Endpoints (`/api/shipping`, `/api/shipments`, `/api/admin/shipping`, `/api/webhooks/shipping`)

- `POST /api/shipping/check-pincode` & `GET /api/shipping/serviceability/{pincode}` (rate-limited)
- `POST /api/shipping/calculate` & `GET /api/shipping/estimate`
- `GET /api/shipping/methods` & `GET /api/shipping/warehouses`
- `POST /api/shipments/create`, `GET /api/shipments/{shipmentId}`, `GET /api/shipments/{shipmentId}/tracking`, `POST /api/shipments/{shipmentId}/schedule-pickup`, `POST /api/shipments/{shipmentId}/cancel`, `POST /api/shipments/{shipmentId}/ndr`, `POST /api/shipments/{shipmentId}/reverse-pickup`
- `GET/POST/PUT /api/admin/shipping/*` (rates, bulk rate update, zones, CSV/JSON PIN code import, weight slabs, free-shipping rules, warehouses, encrypted courier settings, analytics, audit logs)
- `POST /api/webhooks/shipping/{courier}` (HMAC-SHA256 verified courier tracking callback)
- Swagger UI: `/swagger-ui.html` (`OpenAPI` JSON at `/v3/api-docs`)

See `DEPLOYMENT.md` for Docker Compose (`postgres` + `redis` + `awf-springpost`) and environment variables.
