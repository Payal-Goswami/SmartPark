-- =====================================================================
-- SmartPark — helper view & function
-- find_nearby_lots(): the single query that backs "Parking Discovery".
-- Returns each lot within radius_meters of the given point, along with
-- its distance, its most recent known occupancy_pct (if any), and a
-- simple "current availability %" derived from that.
--
-- Keeping this as a SQL function (instead of building the query in JS)
-- lets PostGIS do what it's good at — spatial filtering and distance
-- calculation — and keeps the repository layer thin.
-- =====================================================================

CREATE OR REPLACE FUNCTION find_nearby_lots(
    user_lng        DOUBLE PRECISION,
    user_lat        DOUBLE PRECISION,
    radius_meters    INTEGER DEFAULT 3000
)
RETURNS TABLE (
    id                  UUID,
    code                VARCHAR(20),
    name                VARCHAR(150),
    parking_type        VARCHAR(20),
    capacity            INTEGER,
    hourly_rate         NUMERIC(6,2),
    currency            VARCHAR(3),
    address             VARCHAR(255),
    longitude           DOUBLE PRECISION,
    latitude            DOUBLE PRECISION,
    distance_meters     DOUBLE PRECISION,
    latest_occupancy_pct NUMERIC(5,2),
    latest_recorded_at  TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        pl.id,
        pl.code,
        pl.name,
        pl.parking_type,
        pl.capacity,
        pl.hourly_rate,
        pl.currency,
        pl.address,
        ST_X(pl.location::geometry) AS longitude,
        ST_Y(pl.location::geometry) AS latitude,
        ST_Distance(pl.location, ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography) AS distance_meters,
        latest.occupancy_pct AS latest_occupancy_pct,
        latest.recorded_at AS latest_recorded_at
    FROM parking_lots pl
    LEFT JOIN LATERAL (
        SELECT o.occupancy_pct, o.recorded_at
        FROM occupancy_records o
        WHERE o.lot_id = pl.id
        ORDER BY o.recorded_at DESC
        LIMIT 1
    ) latest ON TRUE
    WHERE ST_DWithin(
        pl.location,
        ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
        radius_meters
    )
    ORDER BY distance_meters ASC;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION find_nearby_lots IS
    'Spatial lookup backing the Parking Discovery feature. Returns lots within radius_meters of (user_lng, user_lat) with distance and latest known occupancy.';
