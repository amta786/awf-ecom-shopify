-- V1__shipping_schema.sql
-- Non-destructive PostgreSQL schema migration for Complete Indian eCommerce Shipping & Fulfillment Engine
-- Preserves existing production tables (users, products, product_media, orders, payments, warehouses, shipments).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. shipping_zones
CREATE TABLE IF NOT EXISTS shipping_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_code VARCHAR(40) NOT NULL UNIQUE,
    zone_name VARCHAR(120) NOT NULL,
    zone_type VARCHAR(40) NOT NULL DEFAULT 'NATIONAL', -- LOCAL, REGIONAL, METRO, NATIONAL, SPECIAL_NE
    description TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 2. shipping_pincodes
CREATE TABLE IF NOT EXISTS shipping_pincodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pincode VARCHAR(10) NOT NULL UNIQUE,
    city VARCHAR(120) NOT NULL,
    district VARCHAR(120) NOT NULL,
    state VARCHAR(120) NOT NULL,
    region VARCHAR(80) NOT NULL,
    zone_id UUID REFERENCES shipping_zones(id) ON DELETE SET NULL,
    serviceable BOOLEAN NOT NULL DEFAULT TRUE,
    prepaid_available BOOLEAN NOT NULL DEFAULT TRUE,
    cod_available BOOLEAN NOT NULL DEFAULT TRUE,
    reverse_pickup_available BOOLEAN NOT NULL DEFAULT TRUE,
    service_status VARCHAR(40) NOT NULL DEFAULT 'DELIVERY_AVAILABLE', -- DELIVERY_AVAILABLE, DELIVERY_UNAVAILABLE, COD_UNAVAILABLE, TEMPORARY_DISRUPTION, COURIER_UNAVAILABLE
    estimated_days_min INTEGER NOT NULL DEFAULT 2,
    estimated_days_max INTEGER NOT NULL DEFAULT 4,
    is_remote_area BOOLEAN NOT NULL DEFAULT FALSE,
    disruption_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_shipping_pincodes_pin ON shipping_pincodes(pincode);
CREATE INDEX IF NOT EXISTS idx_shipping_pincodes_zone ON shipping_pincodes(zone_id);

-- 5. shipping_methods
CREATE TABLE IF NOT EXISTS shipping_methods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    method_code VARCHAR(40) NOT NULL UNIQUE, -- STANDARD, EXPRESS, SAME_DAY, NEXT_DAY, LOCAL, SELLER_MANAGED
    method_name VARCHAR(120) NOT NULL,
    description TEXT,
    min_estimated_days INTEGER NOT NULL DEFAULT 3,
    max_estimated_days INTEGER NOT NULL DEFAULT 5,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    priority_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 6. courier_partners
CREATE TABLE IF NOT EXISTS courier_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    courier_code VARCHAR(40) NOT NULL UNIQUE, -- SHIPROCKET, DELHIVERY, BLUEDART, ECOM_EXPRESS, DTDC, MANUAL
    courier_name VARCHAR(120) NOT NULL,
    api_base_url TEXT,
    volumetric_divisor INTEGER NOT NULL DEFAULT 5000,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_live_api_configured BOOLEAN NOT NULL DEFAULT FALSE,
    priority_rank INTEGER NOT NULL DEFAULT 10,
    encrypted_api_key TEXT,
    encrypted_api_secret TEXT,
    webhook_secret_encrypted TEXT,
    supports_cod BOOLEAN NOT NULL DEFAULT TRUE,
    supports_reverse_pickup BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 3. shipping_rates
CREATE TABLE IF NOT EXISTS shipping_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rate_name VARCHAR(140) NOT NULL,
    zone_id UUID REFERENCES shipping_zones(id) ON DELETE SET NULL,
    method_id UUID REFERENCES shipping_methods(id) ON DELETE SET NULL,
    courier_partner_id UUID REFERENCES courier_partners(id) ON DELETE SET NULL,
    pincode_prefix VARCHAR(10),
    state_name VARCHAR(120),
    base_rate NUMERIC(12,2) NOT NULL DEFAULT 49.00,
    min_shipping_charge NUMERIC(12,2) NOT NULL DEFAULT 39.00,
    per_additional_kg_rate NUMERIC(12,2) NOT NULL DEFAULT 20.00,
    cod_handling_charge NUMERIC(12,2) NOT NULL DEFAULT 45.00,
    reverse_pickup_charge NUMERIC(12,2) NOT NULL DEFAULT 60.00,
    fuel_surcharge_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00,
    remote_area_surcharge NUMERIC(12,2) NOT NULL DEFAULT 100.00,
    handling_fee NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    free_shipping_threshold NUMERIC(12,2) NOT NULL DEFAULT 999.00,
    gst_percent NUMERIC(5,2) NOT NULL DEFAULT 18.00,
    gst_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
    volumetric_divisor INTEGER NOT NULL DEFAULT 5000,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    effective_to TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_shipping_rates_lookup ON shipping_rates(zone_id, method_id, is_active);

-- 4. shipping_weight_slabs
CREATE TABLE IF NOT EXISTS shipping_weight_slabs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rate_id UUID REFERENCES shipping_rates(id) ON DELETE CASCADE,
    slab_label VARCHAR(80) NOT NULL,
    min_weight_kg NUMERIC(10,3) NOT NULL,
    max_weight_kg NUMERIC(10,3) NOT NULL,
    slab_rate NUMERIC(12,2) NOT NULL,
    rounding_step_kg NUMERIC(10,3) NOT NULL DEFAULT 0.500,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_weight_slabs_rate ON shipping_weight_slabs(rate_id, min_weight_kg, max_weight_kg);

-- 7. courier_serviceability
CREATE TABLE IF NOT EXISTS courier_serviceability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    courier_partner_id UUID NOT NULL REFERENCES courier_partners(id) ON DELETE CASCADE,
    pincode VARCHAR(10) NOT NULL,
    is_serviceable BOOLEAN NOT NULL DEFAULT TRUE,
    prepaid_supported BOOLEAN NOT NULL DEFAULT TRUE,
    cod_supported BOOLEAN NOT NULL DEFAULT TRUE,
    reverse_pickup_supported BOOLEAN NOT NULL DEFAULT TRUE,
    estimated_days INTEGER NOT NULL DEFAULT 3,
    last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (courier_partner_id, pincode)
);
CREATE INDEX IF NOT EXISTS idx_courier_serv_pin ON courier_serviceability(pincode);

-- 8. warehouses (preserves existing production schema & extends cleanly)
CREATE TABLE IF NOT EXISTS warehouses (
    warehouse_id TEXT PRIMARY KEY,
    warehouse_name TEXT NOT NULL,
    pickup_pincode TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    address TEXT,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS uuid_id UUID DEFAULT gen_random_uuid();
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS contact_name TEXT;
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS contact_email TEXT;
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS shipping_config_json TEXT;
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- 9. warehouse_inventory
CREATE TABLE IF NOT EXISTS warehouse_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id TEXT NOT NULL REFERENCES warehouses(warehouse_id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    sku VARCHAR(120) NOT NULL,
    available_quantity INTEGER NOT NULL DEFAULT 0,
    reserved_quantity INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (warehouse_id, sku)
);
CREATE INDEX IF NOT EXISTS idx_warehouse_inv_product ON warehouse_inventory(product_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_inv_sku ON warehouse_inventory(sku);

-- 10. shipping_rules (Free shipping & promotional shipping discounts)
CREATE TABLE IF NOT EXISTS shipping_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_name VARCHAR(140) NOT NULL,
    rule_type VARCHAR(50) NOT NULL, -- CART_THRESHOLD, SELECTED_PRODUCTS, SELECTED_CATEGORIES, PINCODE_ZONE, PREPAID_ONLY, PROMOTIONAL, MEMBERSHIP
    discount_type VARCHAR(30) NOT NULL DEFAULT 'FREE_SHIPPING', -- FREE_SHIPPING, PERCENTAGE, FLAT
    discount_value NUMERIC(12,2) NOT NULL DEFAULT 100.00,
    min_cart_value NUMERIC(12,2) NOT NULL DEFAULT 999.00,
    applies_after_discounts BOOLEAN NOT NULL DEFAULT TRUE,
    prepaid_only BOOLEAN NOT NULL DEFAULT FALSE,
    target_products_json TEXT,
    target_categories_json TEXT,
    target_pincodes_json TEXT,
    target_zones_json TEXT,
    membership_tiers_json TEXT,
    promo_code VARCHAR(60),
    valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_to TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    priority INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

-- 11. shipping_calculations (Immutable calculation breakdown linked to orders)
CREATE TABLE IF NOT EXISTS shipping_calculations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT,
    calculation_hash VARCHAR(128),
    warehouse_id TEXT,
    pickup_pincode VARCHAR(10) NOT NULL,
    delivery_pincode VARCHAR(10) NOT NULL,
    shipping_method VARCHAR(50) NOT NULL,
    courier_code VARCHAR(40),
    payment_method VARCHAR(30) NOT NULL,
    actual_weight_kg NUMERIC(10,3) NOT NULL,
    volumetric_weight_kg NUMERIC(10,3) NOT NULL,
    chargeable_weight_kg NUMERIC(10,3) NOT NULL,
    volumetric_divisor INTEGER NOT NULL DEFAULT 5000,
    base_rate NUMERIC(12,2) NOT NULL,
    additional_weight_charge NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    cod_charge NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    fuel_surcharge NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    remote_area_surcharge NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    other_fees NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    shipping_discount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    taxable_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    final_shipping_charge NUMERIC(12,2) NOT NULL,
    pricing_source VARCHAR(50) NOT NULL DEFAULT 'CONFIGURED_FALLBACK_RULES',
    is_estimated_fallback BOOLEAN NOT NULL DEFAULT FALSE,
    breakdown_json TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shipping_calc_order ON shipping_calculations(order_id);

-- 12. shipments (preserves existing production schema & extends cleanly)
CREATE TABLE IF NOT EXISTS shipments (
    shipment_id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    tracking_number TEXT,
    courier_partner TEXT NOT NULL,
    service_type TEXT NOT NULL DEFAULT 'Standard',
    shipment_status TEXT NOT NULL DEFAULT 'CREATED',
    label_url TEXT,
    track_url TEXT,
    shipping_cost DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS uuid_id UUID DEFAULT gen_random_uuid();
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS warehouse_id TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS courier_partner_id UUID REFERENCES courier_partners(id) ON DELETE SET NULL;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS awb_number TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS pickup_pincode TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS delivery_pincode TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS actual_weight_kg NUMERIC(10,3);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS volumetric_weight_kg NUMERIC(10,3);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS chargeable_weight_kg NUMERIC(10,3);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS manifest_url TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS pickup_scheduled_at TIMESTAMPTZ;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS estimated_delivery_date DATE;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS ndr_status TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS ndr_reason TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS rto_reason TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS idx_shipments_idempotency ON shipments(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_shipments_order_id ON shipments(order_id);

-- 13. shipment_tracking_events
CREATE TABLE IF NOT EXISTS shipment_tracking_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id TEXT NOT NULL REFERENCES shipments(shipment_id) ON DELETE CASCADE,
    status VARCHAR(60) NOT NULL,
    location VARCHAR(160),
    description TEXT NOT NULL,
    courier_raw_status VARCHAR(80),
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shipment_events_shp ON shipment_tracking_events(shipment_id, event_timestamp DESC);

-- 14. shipping_rate_history (audit trail for every rate or shipping admin config change)
CREATE TABLE IF NOT EXISTS shipping_rate_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(60) NOT NULL,
    entity_id VARCHAR(120) NOT NULL,
    action VARCHAR(40) NOT NULL, -- CREATE, UPDATE, DELETE, BULK_IMPORT, CREDENTIAL_ROTATE
    actor_id VARCHAR(120),
    actor_role VARCHAR(40),
    previous_value_json TEXT,
    new_value_json TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rate_history_created ON shipping_rate_history(created_at DESC);

-- 15. reverse_pickups
CREATE TABLE IF NOT EXISTS reverse_pickups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_id TEXT NOT NULL REFERENCES shipments(shipment_id) ON DELETE CASCADE,
    order_id TEXT NOT NULL,
    pickup_pincode VARCHAR(10) NOT NULL,
    return_warehouse_id TEXT REFERENCES warehouses(warehouse_id) ON DELETE SET NULL,
    courier_code VARCHAR(40) NOT NULL,
    reverse_awb VARCHAR(100),
    reason TEXT NOT NULL,
    pickup_status VARCHAR(40) NOT NULL DEFAULT 'REQUESTED', -- REQUESTED, SCHEDULED, PICKED_UP, IN_TRANSIT, RECEIVED, CANCELLED
    pickup_charge NUMERIC(12,2) NOT NULL DEFAULT 60.00,
    scheduled_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reverse_pickup_shp ON reverse_pickups(shipment_id);
