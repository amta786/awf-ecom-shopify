# AWF SpringPost (`amta786/awf-springpost`) — Deployment & Runbook

## Local Container Stack (PostgreSQL + Redis + Spring Boot)

```bash
cp .env.example .env
# Populate SPRING_BACKEND_API_KEY, SHIPPING_ENCRYPTION_KEY, and SHIPPING_WEBHOOK_SECRET
docker compose up --build -d
```

- **API Base**: `http://localhost:8080`
- **Swagger UI**: `http://localhost:8080/swagger-ui.html`
- **OpenAPI Spec**: `http://localhost:8080/v3/api-docs`
- **Health Check**: `GET http://localhost:8080/api/v1/health`

## Flyway Database Migrations

Migrations execute automatically on boot:
- `V1__shipping_schema.sql` — 15 shipping, courier, PIN code, warehouse, inventory, rate history, and reverse pickup tables.
- `V2__seed_shipping_data.sql` — Default Indian metro/national/NE zones, 5 courier adapters, 4 warehouses (`500001`, `400001`, `110001`, `560001`), sample PIN codes, rate cards, and free-shipping rules.

## Courier Credentials & Security

- Courier API keys/secrets saved via `PUT /api/admin/shipping/couriers/{code}` are encrypted with **AES-256-GCM** using `SHIPPING_ENCRYPTION_KEY` before saving to PostgreSQL and are never returned in API responses.
- Webhook callbacks (`POST /api/webhooks/shipping/{courier}`) verify the `X-Webhook-Signature` HMAC-SHA256 digest before applying status updates.
- PIN code serviceability endpoints enforce a per-IP sliding-window rate limit (90 req/min).

## Connecting from `amta786/amtashop`

Set these environment variables in the storefront (`amtashop`) runtime:
```env
SPRING_BACKEND_URL=https://your-awf-springpost-host
SPRING_BACKEND_API_KEY=<matching-api-key>
```
