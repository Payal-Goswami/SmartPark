"""
inference/generate_forecasts.py

Loads the trained per-horizon models and generates fresh forecasts for
every parking lot currently in the database, writing them into
occupancy_forecasts. This is the script that bridges the Python ML
side and the Node.js API: the API never imports Python or calls the
model directly, it only ever reads what this script writes.

Run this:
  - once after initial training, to populate forecasts for the API to serve
  - on a schedule (cron / Render scheduled job) to keep forecasts fresh
  - manually whenever you want forecasts regenerated with the latest model

Usage:
    python src/inference/generate_forecasts.py
"""

import os
import sys
from datetime import datetime, timedelta, timezone

import joblib
import pandas as pd
import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from src.features.build_features import (  # noqa: E402
    LAG_STEPS,
    ROLLING_WINDOWS,
    add_calendar_features,
    get_feature_columns,
)

load_dotenv()

MODELS_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "models")
HORIZONS = [1, 6, 24]


def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL is not set. Copy ml/.env.example to ml/.env and configure it.")
    return psycopg2.connect(database_url)


def load_model(horizon_hours: int):
    path = os.path.join(MODELS_DIR, f"model_h{horizon_hours}.joblib")
    if not os.path.exists(path):
        raise FileNotFoundError(
            f"No trained model found at {path}. Run `python src/training/train_model.py --all` first."
        )
    return joblib.load(path)


def fetch_lots_with_recent_history(conn):
    """
    Pulls each lot's most recent occupancy readings (enough to compute
    every lag/rolling feature) so we can build a feature row for "right
    now" without re-running the full training pipeline.
    """
    max_lag_steps = max(list(LAG_STEPS.values()) + list(ROLLING_WINDOWS.values()))
    lookback_rows = max_lag_steps + 5  # small buffer

    query = """
        SELECT pl.id AS lot_id, pl.code AS lot_code, pl.capacity,
               o.occupancy, o.occupancy_pct, o.recorded_at
        FROM parking_lots pl
        JOIN occupancy_records o ON o.lot_id = pl.id
        ORDER BY pl.id, o.recorded_at DESC
    """
    df = pd.read_sql(query, conn)
    if df.empty:
        return {}

    df = df.sort_values(["lot_id", "recorded_at"], ascending=[True, False])
    df = df.groupby("lot_id").head(lookback_rows)
    return {lot_id: group.sort_values("recorded_at") for lot_id, group in df.groupby("lot_id")}


def build_feature_row_for_latest(lot_history: pd.DataFrame, lot_code: str) -> pd.DataFrame:
    """
    Builds a single-row feature frame representing "right now" for one
    lot, using its most recent occupancy history. Mirrors the feature
    definitions in build_features.py exactly (same LAG_STEPS /
    ROLLING_WINDOWS / calendar logic) so train-time and inference-time
    features can never silently drift apart.
    """
    series = lot_history["occupancy_pct"].reset_index(drop=True)
    capacity = lot_history["capacity"].iloc[-1]
    now = datetime.now(timezone.utc)

    row = {"capacity": capacity}
    for name, steps in LAG_STEPS.items():
        row[name] = series.iloc[-steps] if len(series) >= steps else series.iloc[0]

    for name, window in ROLLING_WINDOWS.items():
        window_slice = series.iloc[-window:] if len(series) >= window else series
        row[name] = window_slice.mean()

    frame = pd.DataFrame([row])
    frame["timestamp"] = now
    frame = add_calendar_features(frame)
    return frame


def generate_for_horizon(conn, horizon_hours: int, lot_histories: dict):
    bundle = load_model(horizon_hours)
    model = bundle["model"]
    feature_cols = bundle["feature_columns"]
    model_version = bundle["model_version"]

    cur = conn.cursor()
    written = 0

    lots_query = "SELECT id, code, capacity FROM parking_lots"
    lots_df = pd.read_sql(lots_query, conn)

    for _, lot in lots_df.iterrows():
        lot_id = lot["id"]
        history = lot_histories.get(lot_id)

        if history is None or len(history) < 3:
            # Not enough history yet (e.g. a brand-new lot with no
            # occupancy_records) — skip rather than guess.
            continue

        feature_row = build_feature_row_for_latest(history, lot["code"])
        missing = [c for c in feature_cols if c not in feature_row.columns]
        if missing:
            continue

        X = feature_row[feature_cols]
        predicted_pct = float(model.predict(X)[0])
        predicted_pct = max(0.0, min(100.0, predicted_pct))
        predicted_available = round(lot["capacity"] * (1 - predicted_pct / 100))

        target_timestamp = datetime.now(timezone.utc) + timedelta(hours=horizon_hours)

        cur.execute(
            """
            INSERT INTO occupancy_forecasts
                (lot_id, target_timestamp, horizon_hours, predicted_occupancy_pct, predicted_available_spots, model_version)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (lot_id, target_timestamp, model_version)
            DO UPDATE SET
                predicted_occupancy_pct = EXCLUDED.predicted_occupancy_pct,
                predicted_available_spots = EXCLUDED.predicted_available_spots,
                generated_at = now()
            """,
            (lot_id, target_timestamp, horizon_hours, round(predicted_pct, 2), predicted_available, model_version),
        )
        written += 1

    conn.commit()
    cur.close()
    return written


def log_pipeline_run(conn, run_type: str, status: str, notes: str = None, rows_processed: int = None):
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO pipeline_runs (run_type, status, notes, rows_processed, started_at, finished_at)
        VALUES (%s, %s, %s, %s, now(), now())
        """,
        (run_type, status, notes, rows_processed),
    )
    conn.commit()
    cur.close()


def main():
    conn = get_db_connection()
    total_written = 0

    try:
        print("Fetching recent occupancy history for all lots...")
        lot_histories = fetch_lots_with_recent_history(conn)
        print(f"Found history for {len(lot_histories)} lot(s).")

        for horizon in HORIZONS:
            print(f"\nGenerating {horizon}h forecasts...")
            written = generate_for_horizon(conn, horizon, lot_histories)
            print(f"  Wrote {written} forecast(s) for {horizon}h horizon.")
            total_written += written

        log_pipeline_run(conn, "forecast_generation", "success", rows_processed=total_written)
        print(f"\nDone. {total_written} forecasts written across all horizons.")

    except Exception as e:
        log_pipeline_run(conn, "forecast_generation", "failed", notes=str(e))
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()
