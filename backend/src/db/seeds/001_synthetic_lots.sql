-- =====================================================================
-- SmartPark — synthetic demo lots
-- 5 invented parking facilities, placed around central Birmingham so
-- they appear on the map next to the real Birmingham Parking dataset
-- lots. Used to demonstrate variety in type/price/capacity without
-- depending entirely on the historical dataset's own facilities.
-- =====================================================================

INSERT INTO parking_lots (code, name, parking_type, capacity, hourly_rate, currency, address, is_synthetic, location)
VALUES
    (
        'SYN001',
        'Centenary Square Car Park',
        'multi_storey',
        420,
        2.50,
        'GBP',
        'Centenary Square, Birmingham B1 2EA',
        TRUE,
        ST_SetSRID(ST_MakePoint(-1.9066, 52.4789), 4326)::geography
    ),
    (
        'SYN002',
        'Jewellery Quarter Surface Lot',
        'surface',
        85,
        1.80,
        'GBP',
        'Vyse Street, Birmingham B18 6LT',
        TRUE,
        ST_SetSRID(ST_MakePoint(-1.9128, 52.4838), 4326)::geography
    ),
    (
        'SYN003',
        'Mailbox Underground Parking',
        'underground',
        610,
        3.20,
        'GBP',
        'Wharfside Street, Birmingham B1 1RQ',
        TRUE,
        ST_SetSRID(ST_MakePoint(-1.9038, 52.4774), 4326)::geography
    ),
    (
        'SYN004',
        'Digbeth Street Parking',
        'street',
        40,
        1.20,
        'GBP',
        'High Street Deritend, Birmingham B12 0LN',
        TRUE,
        ST_SetSRID(ST_MakePoint(-1.8923, 52.4757), 4326)::geography
    ),
    (
        'SYN005',
        'Brindleyplace Multi-Storey',
        'multi_storey',
        350,
        2.80,
        'GBP',
        'Brindleyplace, Birmingham B1 2JB',
        TRUE,
        ST_SetSRID(ST_MakePoint(-1.9114, 52.4778), 4326)::geography
    )
ON CONFLICT (code) DO NOTHING;
