-- V2__seed_shipping_data.sql
-- Idempotent seed data for Indian shipping zones, PIN codes, shipping methods, couriers, rates, weight slabs, rules, and warehouses.

INSERT INTO shipping_zones (zone_code, zone_name, zone_type, description)
VALUES
    ('LOCAL', 'Intra-City Local Zone', 'LOCAL', 'Same-city hyperlocal and darkstore delivery'),
    ('REGIONAL', 'Regional Hub Zone', 'REGIONAL', 'Within same state or adjacent metro corridor'),
    ('METRO', 'Metro Air Corridor', 'METRO', 'Tier-1 Metro Hubs (Delhi, Mumbai, Bangalore, Hyderabad, Chennai, Kolkata)'),
    ('NATIONAL', 'Rest of India National', 'NATIONAL', 'Standard nationwide surface & air network'),
    ('SPECIAL_NE', 'North East, J&K & Islands', 'SPECIAL_NE', 'Remote / Hill / North-Eastern corridors')
ON CONFLICT (zone_code) DO NOTHING;

INSERT INTO shipping_methods (method_code, method_name, description, min_estimated_days, max_estimated_days, priority_order)
VALUES
    ('STANDARD', 'Standard Shipping', 'Reliable surface & mixed logistics nationwide', 3, 5, 1),
    ('EXPRESS', 'Express Shipping', 'Priority air parcel service for faster metro & tier-1 delivery', 1, 3, 2),
    ('NEXT_DAY', 'Next-Day Delivery', 'Guaranteed next-business-day dispatch across metro corridors', 1, 1, 3),
    ('SAME_DAY', 'Same-Day Delivery', 'Hyperlocal rapid courier dispatch within city limits', 0, 1, 4),
    ('LOCAL', 'Local Delivery', 'Direct regional warehouse fleet delivery', 1, 2, 5),
    ('SELLER_MANAGED', 'Seller-Managed Shipping', 'Merchant-arranged logistics with manual AWB dispatch', 3, 6, 6)
ON CONFLICT (method_code) DO NOTHING;

INSERT INTO courier_partners (courier_code, courier_name, api_base_url, volumetric_divisor, is_enabled, is_live_api_configured, priority_rank, supports_cod, supports_reverse_pickup)
VALUES
    ('SHIPROCKET', 'Shiprocket Aggregator', 'https://apiv2.shiprocket.in/v1/external', 5000, TRUE, FALSE, 1, TRUE, TRUE),
    ('DELHIVERY', 'Delhivery Express & Surface', 'https://track.delhivery.com/api', 5000, TRUE, FALSE, 2, TRUE, TRUE),
    ('BLUEDART', 'Blue Dart Air Express', 'https://apigateway.bluedart.com/in/transportation', 5000, TRUE, FALSE, 3, TRUE, TRUE),
    ('ECOM_EXPRESS', 'Ecom Express Logistics', 'https://api.ecomexpress.in/apiv2', 5000, TRUE, FALSE, 4, TRUE, TRUE),
    ('MANUAL', 'Merchant Manual Dispatch', NULL, 5000, TRUE, FALSE, 99, TRUE, FALSE)
ON CONFLICT (courier_code) DO NOTHING;

INSERT INTO warehouses (warehouse_id, warehouse_name, pickup_pincode, city, state, address, is_default, contact_name, contact_phone, contact_email, shipping_config_json, active)
VALUES
    ('wh_hyderabad_01', 'Hyderabad Central Fulfillment', '500001', 'Hyderabad', 'Telangana', 'Abids Logistics Plaza, Hyderabad 500001', TRUE, 'Ramesh Kulkarni', '+91 98490 11223', 'hyd-hub@amtashop.in', '{"cutoffHour":18,"supportsSameDay":true}', TRUE),
    ('wh_mumbai_01', 'Mumbai West BKC Hub', '400001', 'Mumbai', 'Maharashtra', 'Fort & BKC Dispatch Terminal, Mumbai 400001', FALSE, 'Priya Deshmukh', '+91 98201 44556', 'bom-hub@amtashop.in', '{"cutoffHour":19,"supportsSameDay":true}', TRUE),
    ('wh_delhi_01', 'Delhi NCR North Hub', '110001', 'New Delhi', 'Delhi', 'Connaught Place Hub, New Delhi 110001', FALSE, 'Arjun Sharma', '+91 98110 77889', 'del-hub@amtashop.in', '{"cutoffHour":18,"supportsSameDay":true}', TRUE),
    ('wh_bangalore_01', 'Bangalore Tech Hub', '560001', 'Bengaluru', 'Karnataka', 'MG Road E-Fulfillment Center, Bengaluru 560001', FALSE, 'Karthik Rao', '+91 98450 99001', 'blr-hub@amtashop.in', '{"cutoffHour":18,"supportsSameDay":true}', TRUE)
ON CONFLICT (warehouse_id) DO NOTHING;

INSERT INTO shipping_pincodes (pincode, city, district, state, region, zone_id, serviceable, prepaid_available, cod_available, reverse_pickup_available, service_status, estimated_days_min, estimated_days_max, is_remote_area)
SELECT v.pincode, v.city, v.district, v.state, v.region, z.id, v.serviceable, v.prepaid, v.cod, v.rev, v.status, v.dmin, v.dmax, v.remote
FROM (VALUES
    ('500001', 'Hyderabad', 'Hyderabad', 'Telangana', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 1, 3, FALSE),
    ('110001', 'New Delhi', 'New Delhi', 'Delhi', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 2, 4, FALSE),
    ('400001', 'Mumbai', 'Mumbai City', 'Maharashtra', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 1, 3, FALSE),
    ('560001', 'Bengaluru', 'Bengaluru Urban', 'Karnataka', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 1, 3, FALSE),
    ('600001', 'Chennai', 'Chennai', 'Tamil Nadu', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 2, 4, FALSE),
    ('700001', 'Kolkata', 'Kolkata', 'West Bengal', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 2, 4, FALSE),
    ('411001', 'Pune', 'Pune', 'Maharashtra', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 2, 3, FALSE),
    ('380001', 'Ahmedabad', 'Ahmedabad', 'Gujarat', 'Metro', 'METRO', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 2, 4, FALSE),
    ('302001', 'Jaipur', 'Jaipur', 'Rajasthan', 'Metro', 'NATIONAL', TRUE, TRUE, TRUE, TRUE, 'DELIVERY_AVAILABLE', 3, 5, FALSE),
    ('790001', 'Shillong', 'East Khasi Hills', 'Meghalaya', 'Special / NE', 'SPECIAL_NE', TRUE, TRUE, FALSE, TRUE, 'COD_UNAVAILABLE', 4, 7, TRUE),
    ('999999', 'Restricted Sector', 'Restricted District', 'Special Zone', 'Special / NE', 'SPECIAL_NE', FALSE, FALSE, FALSE, FALSE, 'TEMPORARY_DISRUPTION', 0, 0, TRUE)
) AS v(pincode, city, district, state, region, zone_code, serviceable, prepaid, cod, rev, status, dmin, dmax, remote)
JOIN shipping_zones z ON z.zone_code = v.zone_code
ON CONFLICT (pincode) DO NOTHING;

INSERT INTO shipping_rates (rate_name, zone_id, method_id, courier_partner_id, base_rate, min_shipping_charge, per_additional_kg_rate, cod_handling_charge, reverse_pickup_charge, fuel_surcharge_percent, remote_area_surcharge, handling_fee, free_shipping_threshold, gst_percent, gst_inclusive, volumetric_divisor, is_active)
SELECT 'National Standard Surface', z.id, m.id, c.id, 49.00, 39.00, 20.00, 45.00, 60.00, 5.00, 0.00, 0.00, 999.00, 18.00, FALSE, 5000, TRUE
FROM shipping_zones z, shipping_methods m, courier_partners c
WHERE z.zone_code = 'NATIONAL' AND m.method_code = 'STANDARD' AND c.courier_code = 'SHIPROCKET'
  AND NOT EXISTS (SELECT 1 FROM shipping_rates WHERE rate_name = 'National Standard Surface');

INSERT INTO shipping_rates (rate_name, zone_id, method_id, courier_partner_id, base_rate, min_shipping_charge, per_additional_kg_rate, cod_handling_charge, reverse_pickup_charge, fuel_surcharge_percent, remote_area_surcharge, handling_fee, free_shipping_threshold, gst_percent, gst_inclusive, volumetric_divisor, is_active)
SELECT 'Metro Standard Surface', z.id, m.id, c.id, 49.00, 39.00, 20.00, 45.00, 60.00, 5.00, 0.00, 0.00, 999.00, 18.00, FALSE, 5000, TRUE
FROM shipping_zones z, shipping_methods m, courier_partners c
WHERE z.zone_code = 'METRO' AND m.method_code = 'STANDARD' AND c.courier_code = 'SHIPROCKET'
  AND NOT EXISTS (SELECT 1 FROM shipping_rates WHERE rate_name = 'Metro Standard Surface');

INSERT INTO shipping_rates (rate_name, zone_id, method_id, courier_partner_id, base_rate, min_shipping_charge, per_additional_kg_rate, cod_handling_charge, reverse_pickup_charge, fuel_surcharge_percent, remote_area_surcharge, handling_fee, free_shipping_threshold, gst_percent, gst_inclusive, volumetric_divisor, is_active)
SELECT 'Metro Air Express', z.id, m.id, c.id, 99.00, 79.00, 35.00, 45.00, 75.00, 5.00, 0.00, 0.00, 2499.00, 18.00, FALSE, 5000, TRUE
FROM shipping_zones z, shipping_methods m, courier_partners c
WHERE z.zone_code = 'METRO' AND m.method_code = 'EXPRESS' AND c.courier_code = 'BLUEDART'
  AND NOT EXISTS (SELECT 1 FROM shipping_rates WHERE rate_name = 'Metro Air Express');

INSERT INTO shipping_rates (rate_name, zone_id, method_id, courier_partner_id, base_rate, min_shipping_charge, per_additional_kg_rate, cod_handling_charge, reverse_pickup_charge, fuel_surcharge_percent, remote_area_surcharge, handling_fee, free_shipping_threshold, gst_percent, gst_inclusive, volumetric_divisor, is_active)
SELECT 'Special North East Surface', z.id, m.id, c.id, 79.00, 69.00, 35.00, 65.00, 95.00, 7.50, 100.00, 15.00, 1999.00, 18.00, FALSE, 5000, TRUE
FROM shipping_zones z, shipping_methods m, courier_partners c
WHERE z.zone_code = 'SPECIAL_NE' AND m.method_code = 'STANDARD' AND c.courier_code = 'DELHIVERY'
  AND NOT EXISTS (SELECT 1 FROM shipping_rates WHERE rate_name = 'Special North East Surface');

INSERT INTO shipping_weight_slabs (rate_id, slab_label, min_weight_kg, max_weight_kg, slab_rate, rounding_step_kg, is_active)
SELECT r.id, v.lbl, v.minw, v.maxw, v.srate, 0.500, TRUE
FROM shipping_rates r
CROSS JOIN (VALUES
    ('Up to 0.5 kg', 0.000, 0.500, 49.00),
    ('0.5 - 2.0 kg', 0.501, 2.000, 79.00),
    ('2.0 - 5.0 kg', 2.001, 5.000, 119.00),
    ('5.0 - 10.0 kg', 5.001, 10.000, 199.00)
) AS v(lbl, minw, maxw, srate)
WHERE r.rate_name = 'National Standard Surface'
  AND NOT EXISTS (SELECT 1 FROM shipping_weight_slabs WHERE rate_id = r.id);

INSERT INTO shipping_rules (rule_name, rule_type, discount_type, discount_value, min_cart_value, applies_after_discounts, prepaid_only, is_active, priority)
SELECT 'Free Standard Shipping above Rs. 999', 'CART_THRESHOLD', 'FREE_SHIPPING', 100.00, 999.00, TRUE, FALSE, TRUE, 1
WHERE NOT EXISTS (SELECT 1 FROM shipping_rules WHERE rule_name = 'Free Standard Shipping above Rs. 999');

INSERT INTO shipping_rules (rule_name, rule_type, discount_type, discount_value, min_cart_value, applies_after_discounts, prepaid_only, promo_code, is_active, priority)
SELECT 'Prepaid Free Delivery Promo FREESHIP', 'PREPAID_ONLY', 'FREE_SHIPPING', 100.00, 499.00, TRUE, TRUE, 'FREESHIP', TRUE, 2
WHERE NOT EXISTS (SELECT 1 FROM shipping_rules WHERE rule_name = 'Prepaid Free Delivery Promo FREESHIP');
