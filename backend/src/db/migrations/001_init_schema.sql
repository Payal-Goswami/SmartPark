-- =====================================================================
-- SmartPark — Initial schema
-- Run against a PostgreSQL database with the PostGIS extension available
-- (Supabase Postgres ships with PostGIS pre-installed; for local Postgres
-- run `CREATE EXTENSION IF NOT EXISTS postgis;` as a superuser first).
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------
-- parking_lots
-- One row per physical parking facility. Geometry is stored as a PostGIS
-- POINT in WGS84 (SRID 4326) so we can run distance / "nearby" queries
-- directly in SQL instead of pulling everything into the app layer.
-- ---------------------------------------------------------------------
CREATE TABLE parking_lots (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code            VARCHAR(20) NOT NULL UNIQUE,        -- e.g. 'BHMBCCMKT01' (Birmingham dataset id) or 'SYN001'
    name            VARCHAR(150) NOT NULL,
    parking_type    VARCHAR(20) NOT NULL DEFAULT 'surface'
                        CHECK (parking_type IN ('surface', 'multi_storey', 'underground', 'street')),
    capacity        INTEGER NOT NULL CHECK (capacity > 0),
    hourly_rate     NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (hourly_rate >= 0),
    currency        VARCHAR(3) NOT NULL DEFAULT 'GBP',
    address         VARCHAR(255),
    is_synthetic    BOOLEAN NOT NULL DEFAULT FALSE,     -- TRUE for the 5 demo lots we invented
    location         GEOGRAPHY(POINT, 4326) NOT NULL,    -- (longitude, latitude)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_parking_lots_location ON parking_lots USING GIST (location);
CREATE INDEX idx_parking_lots_type ON parking_lots (parking_type);

-- ---------------------------------------------------------------------
-- occupancy_records
-- Raw historical occupancy observations, one row per (lot, timestamp).
-- This is the table the Birmingham dataset (and our synthetic lots)
-- get loaded into, and what the ML pipeline trains against.
-- ---------------------------------------------------------------------
CREATE TABLE occupancy_records (
    id              BIGSERIAL PRIMARY KEY,
    lot_id          UUID NOT NULL REFERENCES parking_lots(id) ON DELETE CASCADE,
    recorded_at     TIMESTAMPTZ NOT NULL,
    occupancy       INTEGER NOT NULL CHECK (occupancy >= 0),
    capacity        INTEGER NOT NULL CHECK (capacity > 0),   -- denormalized snapshot (capacity can change over time)
    occupancy_pct   NUMERIC(5,2) GENERATED ALWAYS AS (
                        ROUND((occupancy::NUMERIC / capacity::NUMERIC) * 100, 2)
                    ) STORED,
    source          VARCHAR(20) NOT NULL DEFAULT 'historical'
                        CHECK (source IN ('historical', 'synthetic')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (lot_id, recorded_at)
);

CREATE INDEX idx_occupancy_lot_time ON occupancy_records (lot_id, recorded_at DESC);
CREATE INDEX idx_occupancy_time ON occupancy_records (recorded_at);

-- ---------------------------------------------------------------------
-- hourly_analytics
-- Pre-aggregated "popularity chart" data: average / typical occupancy
-- per lot, per day-of-week, per hour-of-day. This is what powers the
-- Google-Maps-style popular-times chart without recomputing on read.
-- Refreshed by the ML pipeline (or a scheduled job) after new data lands.
-- ---------------------------------------------------------------------
CREATE TABLE hourly_analytics (
    id                  BIGSERIAL PRIMARY KEY,
    lot_id              UUID NOT NULL REFERENCES parking_lots(id) ON DELETE CASCADE,
    day_of_week         SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = Monday
    hour_of_day         SMALLINT NOT NULL CHECK (hour_of_day BETWEEN 0 AND 23),
    avg_occupancy_pct   NUMERIC(5,2) NOT NULL,
    sample_count        INTEGER NOT NULL DEFAULT 0,
    is_peak             BOOLEAN NOT NULL DEFAULT FALSE,   -- top quartile for that lot
    computed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (lot_id, day_of_week, hour_of_day)
);

CREATE INDEX idx_hourly_analytics_lot ON hourly_analytics (lot_id);

-- ---------------------------------------------------------------------
-- occupancy_forecasts
-- Output of the XGBoost model: predicted occupancy for a lot at a given
-- target timestamp, generated at a given horizon (1h / 6h / 24h) or for
-- an arbitrary "time travel" query timestamp picked by the user.
-- ---------------------------------------------------------------------
CREATE TABLE occupancy_forecasts (
    id                  BIGSERIAL PRIMARY KEY,
    lot_id              UUID NOT NULL REFERENCES parking_lots(id) ON DELETE CASCADE,
    target_timestamp    TIMESTAMPTZ NOT NULL,        -- the moment being predicted
    horizon_hours        SMALLINT,                     -- 1, 6, 24, or NULL for ad-hoc "time travel" queries
    predicted_occupancy_pct NUMERIC(5,2) NOT NULL CHECK (predicted_occupancy_pct BETWEEN 0 AND 100),
    predicted_available_spots INTEGER NOT NULL,
    model_version        VARCHAR(40) NOT NULL,         -- e.g. 'xgb_v1_2026-06-20'
    generated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (lot_id, target_timestamp, model_version)
);

CREATE INDEX idx_forecasts_lot_target ON occupancy_forecasts (lot_id, target_timestamp);

-- ---------------------------------------------------------------------
-- pipeline_runs
-- Audit log for every ML training / forecast-generation run. Lets the
-- viva panel (and future-you) answer "when was this last retrained and
-- how good was it" without digging through logs.
-- ---------------------------------------------------------------------
CREATE TABLE pipeline_runs (
    id              BIGSERIAL PRIMARY KEY,
    run_type        VARCHAR(20) NOT NULL CHECK (run_type IN ('training', 'forecast_generation', 'analytics_refresh')),
    model_version    VARCHAR(40),
    status          VARCHAR(20) NOT NULL DEFAULT 'running'
                        CHECK (status IN ('running', 'success', 'failed')),
    mae             NUMERIC(8,4),
    rmse            NUMERIC(8,4),
    r2_score        NUMERIC(6,4),
    rows_processed  INTEGER,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at     TIMESTAMPTZ,
    notes           TEXT
);

CREATE INDEX idx_pipeline_runs_type_time ON pipeline_runs (run_type, started_at DESC);

-- ---------------------------------------------------------------------
-- updated_at trigger for parking_lots
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_parking_lots_updated_at
    BEFORE UPDATE ON parking_lots
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();
