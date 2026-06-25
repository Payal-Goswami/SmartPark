"""
training/refresh_analytics.py

Computes the "popular times" aggregates that power the Google-Maps-
style peak-hour chart, and writes them into hourly_analytics. This is
intentionally separate from the forecasting model: peak-hour analytics
are a simple historical average (no ML needed), and keeping it as its
own script means it can be re-run cheaply and frequently (e.g. nightly)
without re-running model inference.

For each (lot, day_of_week, hour_of_day) bucket, computes:
  - avg_occupancy_pct  : mean occupancy_pct across all matching readings
  - sample_count       : how many readings went into that average
  - is_peak            : True if this bucket is in the lot's own top
                          quartile of average occupancy (so "peak" is
                          always relative to that specific lot, not a
                          fixed global threshold)

Usage:
    python src/training/refresh_analytics.py
"""

import os
import sys

import pandas as pd
import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

load_dotenv()


def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL is not set. Copy ml/.env.example to ml/.env and configure it.")
    return psycopg2.connect(database_url)


def fetch_all_occupancy(conn) -> pd.DataFrame:
    query = """
        SELECT pl.id AS lot_id, pl.code AS lot_code,
               o.occupancy, o.capacity, o.recorded_at
        FROM occupancy_records o
        JOIN parking_lots pl ON pl.id = o.lot_id
    """
    return pd.read_sql(query, conn)


def compute_hourly_analytics(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["recorded_at"] = pd.to_datetime(df["recorded_at"])
    df["occupancy_pct"] = (df["occupancy"] / df["capacity"]) * 100
    df["day_of_week"] = df["recorded_at"].dt.dayofweek  # Monday = 0, matches DB convention
    df["hour_of_day"] = df["recorded_at"].dt.hour

    grouped = (
        df.groupby(["lot_id", "day_of_week", "hour_of_day"])["occupancy_pct"]
        .agg(avg_occupancy_pct="mean", sample_count="count")
        .reset_index()
    )

    # is_peak: top quartile of average occupancy, computed per lot so
    # "peak" always means "busy relative to this lot's own pattern".
    # Uses transform (not groupby().apply()) deliberately: apply() on
    # newer pandas versions (2.2+) drops the grouping column from the
    # sub-frame passed to the callback, which silently breaks any
    # logic that references it. transform avoids that pitfall entirely
    # and is also simpler here.
    grouped["peak_threshold"] = grouped.groupby("lot_id")["avg_occupancy_pct"].transform(lambda s: s.quantile(0.75))
    grouped["is_peak"] = grouped["avg_occupancy_pct"] >= grouped["peak_threshold"]
    grouped = grouped.drop(columns=["peak_threshold"])
    grouped["avg_occupancy_pct"] = grouped["avg_occupancy_pct"].round(2)
    return grouped


def write_hourly_analytics(conn, analytics_df: pd.DataFrame):
    cur = conn.cursor()
    records = list(
        analytics_df[["lot_id", "day_of_week", "hour_of_day", "avg_occupancy_pct", "sample_count", "is_peak"]].itertuples(
            index=False, name=None
        )
    )

    psycopg2.extras.execute_values(
        cur,
        """
        INSERT INTO hourly_analytics (lot_id, day_of_week, hour_of_day, avg_occupancy_pct, sample_count, is_peak)
        VALUES %s
        ON CONFLICT (lot_id, day_of_week, hour_of_day)
        DO UPDATE SET
            avg_occupancy_pct = EXCLUDED.avg_occupancy_pct,
            sample_count = EXCLUDED.sample_count,
            is_peak = EXCLUDED.is_peak,
            computed_at = now()
        """,
        records,
    )
    conn.commit()
    cur.close()


def main():
    conn = get_db_connection()
    try:
        print("Fetching occupancy history...")
        df = fetch_all_occupancy(conn)
        print(f"Loaded {len(df)} occupancy records across {df['lot_id'].nunique()} lots.")

        if df.empty:
            print("No occupancy data found. Run migrations + seeds (and/or load the Birmingham dataset) first.")
            return

        analytics_df = compute_hourly_analytics(df)
        print(f"Computed {len(analytics_df)} (lot, day, hour) buckets.")

        write_hourly_analytics(conn, analytics_df)
        print("hourly_analytics table refreshed successfully.")

    finally:
        conn.close()


if __name__ == "__main__":
    main()
