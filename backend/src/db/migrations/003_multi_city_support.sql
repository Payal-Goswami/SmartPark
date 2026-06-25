CREATE TABLE cities (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name            VARCHAR(120) NOT NULL,
    country_code    VARCHAR(2) NOT NULL,
    state_region    VARCHAR(120),
    center          GEOGRAPHY(POINT, 4326) NOT NULL,
    osm_synced_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (name, country_code)
);

CREATE INDEX idx_cities_center ON cities USING GIST (center);

ALTER TABLE parking_lots
    ADD COLUMN city_id UUID REFERENCES cities(id) ON DELETE SET NULL,
    ADD COLUMN data_source VARCHAR(20) NOT NULL DEFAULT 'historical'
        CHECK (data_source IN ('historical', 'synthetic', 'osm_estimated')),
    ADD COLUMN osm_id BIGINT,
    ADD COLUMN has_forecast_model BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX idx_parking_lots_city ON parking_lots (city_id);
CREATE UNIQUE INDEX idx_parking_lots_osm_id ON parking_lots (osm_id) WHERE osm_id IS NOT NULL;

ALTER TABLE occupancy_forecasts
    ADD COLUMN confidence VARCHAR(10) NOT NULL DEFAULT 'medium'
        CHECK (confidence IN ('high', 'medium', 'low')),
    ADD COLUMN confidence_score NUMERIC(4,1);

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id       VARCHAR(120) NOT NULL UNIQUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE saved_places (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label           VARCHAR(20) NOT NULL CHECK (label IN ('home', 'office', 'college', 'other')),
    name            VARCHAR(150) NOT NULL,
    location        GEOGRAPHY(POINT, 4326) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (user_id, label)
);

CREATE TABLE saved_lots (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lot_id          UUID NOT NULL REFERENCES parking_lots(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (user_id, lot_id)
);

CREATE INDEX idx_saved_lots_user ON saved_lots (user_id);

DROP FUNCTION IF EXISTS find_nearby_lots(double precision, double precision, integer);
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
    latest_recorded_at  TIMESTAMPTZ,
    data_source         VARCHAR(20),
    has_forecast_model  BOOLEAN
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
        latest.recorded_at AS latest_recorded_at,
        pl.data_source,
        pl.has_forecast_model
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

CREATE OR REPLACE FUNCTION find_nearest_city(
    point_lng   DOUBLE PRECISION,
    point_lat   DOUBLE PRECISION,
    max_meters   INTEGER DEFAULT 50000
)
RETURNS TABLE (
    id              UUID,
    name            VARCHAR(120),
    distance_meters DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.id,
        c.name,
        ST_Distance(c.center, ST_SetSRID(ST_MakePoint(point_lng, point_lat), 4326)::geography) AS distance_meters
    FROM cities c
    WHERE ST_DWithin(
        c.center,
        ST_SetSRID(ST_MakePoint(point_lng, point_lat), 4326)::geography,
        max_meters
    )
    ORDER BY distance_meters ASC
    LIMIT 1;
END;
$$ LANGUAGE plpgsql STABLE;
