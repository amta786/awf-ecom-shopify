-- Reference/structural data only. No prices, no serviceability, no courier credentials.
INSERT INTO shipping_zones (code, name, zone_type, description) VALUES
 ('LOCAL',     'Local (same city)',            'LOCAL',    'Pickup and delivery in the same city/district'),
 ('REGIONAL',  'Regional (same state)',        'REGIONAL', 'Pickup and delivery within the same state'),
 ('METRO',     'Metro to Metro',               'METRO',    'Between metro cities'),
 ('NATIONAL',  'National (rest of India)',     'NATIONAL', 'Inter-state, non-metro'),
 ('NORTHEAST', 'North-East India',             'SPECIAL',  'Assam, Meghalaya, Manipur, Mizoram, Nagaland, Tripura, Arunachal, Sikkim'),
 ('JK_LADAKH', 'J&K and Ladakh',               'SPECIAL',  'Jammu & Kashmir and Ladakh')
ON CONFLICT (code) DO NOTHING;

INSERT INTO shipping_methods (code, name, description, min_days, max_days, sort_order) VALUES
 ('STANDARD',  'Standard Shipping',   'Surface/standard courier service', 3, 7, 10),
 ('EXPRESS',   'Express Shipping',    'Air/priority courier service',     1, 3, 20),
 ('SAME_DAY',  'Same-Day Delivery',   'Delivered on the day of dispatch', 0, 0, 30),
 ('NEXT_DAY',  'Next-Day Delivery',   'Delivered the next business day',  1, 1, 40),
 ('LOCAL',     'Local Delivery',      'Local courier / hyperlocal fleet', 0, 2, 50),
 ('SELLER',    'Seller-Managed Shipping', 'Seller ships using their own arrangement', 2, 10, 60)
ON CONFLICT (code) DO NOTHING;

INSERT INTO courier_partners (code, name, enabled, api_enabled, priority, volumetric_divisor) VALUES
 ('SHIPROCKET',  'Shiprocket',  FALSE, FALSE, 10, 5000),
 ('DELHIVERY',   'Delhivery',   FALSE, FALSE, 20, 5000),
 ('BLUEDART',    'Blue Dart',   FALSE, FALSE, 30, 5000),
 ('ECOMEXPRESS', 'Ecom Express',FALSE, FALSE, 40, 5000)
ON CONFLICT (code) DO NOTHING;
