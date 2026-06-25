"""
features/build_features.py

Turns raw occupancy time-series rows into a supervised-learning table
for XGBoost. One row in, one row out semantics are NOT preserved here —
each output row represents "given everything known up to time T at lot
L, what is the occupancy at T + horizon?" for horizon in {1h, 6h, 24h}.

IMPORTANT DATA CHARACTERISTIC (discovered by inspecting the actual
uploaded dataset, not assumed): every lot in this dataset only has
readings between roughly 07:00 and 17:00 each day, at ~30 minute
intervals (~18 readings/day). There is NO overnight data — the source
collection (Birmingham City Council / NCP, via the UCI "Parking
Birmingham" dataset) simply doesn't report outside that window. This
is a property of the data, not a bug to paper over, so the pipeline is
built around it rather than assuming 24/7 calendar-time coverage:

  - Lag/horizon features are defined in terms of ROW STEPS within each
    lot's own observed sequence (not raw calendar minutes), since two
    consecutive rows are reliably ~30 minutes apart during operating
    hours. 1h = 2 steps, 6h = 12 steps, 24h = 18 steps (one operating
    day), all calibrated from the actual observed cadence.
  - Forecasts and the "Time Travel" feature should be read as "next
    predicted reading", which is only meaningful for times that fall
    within a lot's normal operating hours. This is documented in the
    API/README rather than hidden.

Other design notes:
- Features are deliberately simple and explainable: calendar features
  (hour, day of week, weekend flag) + lag features (occupancy N
  readings ago) + rolling averages. No exotic feature engineering —
  this is an MVP, not a research paper.
- Lag/rolling features are computed PER LOT, never across lots.
- Grid points are snapped to the nearest real observation within a
  tight tolerance (not interpolated), so genuine gaps in the data
  (sensor outages, collection breaks) are left missing rather than
  fabricated.
"""

import numpy as np
import pandas as pd

RAW_SAMPLE_INTERVAL_MINUTES = 30  # nominal sampling interval during operating hours

# Lag features, expressed in ROW STEPS (see module docstring for why).
# Calibrated against the dataset's actual ~30-min, ~18-reading/day cadence.
LAG_STEPS = {
    "lag_30m": 1,
    "lag_1h": 2,
    "lag_3h": 6,
    "lag_6h": 12,
    "lag_24h": 18,  # one full operating day back, in row-steps
}

ROLLING_WINDOWS = {
    "rolling_mean_3h": 6,
    "rolling_mean_full_day": 18,
}

# Forecast horizons, also expressed in row steps for the same reason.
HORIZON_STEPS = {
    1: 2,    # 1 hour ahead
    6: 12,   # 6 hours ahead
    24: 18,  # 1 operating day ahead (NOT 48 — see module docstring)
}

MIN_VALID_ROWS_PER_LOT = 500  # below this, lag/rolling features are unreliable


def clean_raw_occupancy(df: pd.DataFrame) -> pd.DataFrame:
    """
    Cleans the raw Birmingham-style dataframe.
    Expects columns: SystemCodeNumber, Capacity, Occupancy, LastUpdated.

    Real-world data quality issues handled here (found by inspecting
    the actual dataset, not assumed):
      - A small number of rows have Occupancy > Capacity (sensor noise).
        We clip to capacity rather than drop, since the row's relative
        trend is still informative.
      - A small number of rows have negative Occupancy. We clip to 0.
      - Duplicate (lot, timestamp) pairs are dropped, keeping the first.
    """
    out = df.copy()
    out["LastUpdated"] = pd.to_datetime(out["LastUpdated"])
    out = out.drop_duplicates(subset=["SystemCodeNumber", "LastUpdated"], keep="first")

    out["Occupancy"] = out["Occupancy"].clip(lower=0)
    out["Occupancy"] = out.apply(lambda r: min(r["Occupancy"], r["Capacity"]), axis=1)

    out["occupancy_pct"] = (out["Occupancy"] / out["Capacity"]) * 100
    out = out.rename(
        columns={
            "SystemCodeNumber": "lot_code",
            "Capacity": "capacity",
            "Occupancy": "occupancy",
            "LastUpdated": "timestamp",
        }
    )
    return out[["lot_code", "timestamp", "occupancy", "capacity", "occupancy_pct"]]


def filter_lots_with_sufficient_history(df: pd.DataFrame, min_rows: int = MIN_VALID_ROWS_PER_LOT) -> pd.DataFrame:
    """
    Drops lots with too few observations to support reliable lag/rolling
    features and train/test splitting. Two lots in the real Birmingham
    dataset (NIA North, BHMBRTARC01) have under 200 rows each versus
    ~1,300 for the rest — including them would mean the model "learns"
    almost entirely from noise for those lots. Excluding sparse lots is
    a defensible, explainable data-quality decision rather than
    silently letting them drag down validation metrics.
    """
    counts = df.groupby("lot_code").size()
    valid_lots = counts[counts >= min_rows].index
    dropped = sorted(set(counts.index) - set(valid_lots))
    if dropped:
        print(f"[build_features] Dropping {len(dropped)} lot(s) with < {min_rows} rows: {dropped}")
    return df[df["lot_code"].isin(valid_lots)].copy()


def _resample_single_lot(lot_df: pd.DataFrame) -> pd.DataFrame:
    """
    Resamples one lot's series onto a regular grid at
    RAW_SAMPLE_INTERVAL_MINUTES, bounded to that lot's own observed
    min/max timestamp — NOT a full 24-hour calendar grid, since this
    dataset has no overnight readings at all. Each grid point snaps to
    its nearest real observation within a tight tolerance; grid points
    with no nearby real observation are left as NaN and dropped
    downstream rather than fabricated.
    """
    lot_df = lot_df.sort_values("timestamp")
    capacity = lot_df["capacity"].iloc[0]

    grid = pd.date_range(
        start=lot_df["timestamp"].min().floor(f"{RAW_SAMPLE_INTERVAL_MINUTES}min"),
        end=lot_df["timestamp"].max().ceil(f"{RAW_SAMPLE_INTERVAL_MINUTES}min"),
        freq=f"{RAW_SAMPLE_INTERVAL_MINUTES}min",
    )
    # Only keep grid points within the hour-of-day range this lot
    # actually reports in, so we don't manufacture overnight slots
    # that will only ever be NaN (wasted rows, not wrong values, but
    # cleaner to avoid entirely).
    observed_hours = sorted(lot_df["timestamp"].dt.hour.unique())
    min_hour, max_hour = min(observed_hours), max(observed_hours)
    grid = grid[(grid.hour >= min_hour) & (grid.hour <= max_hour)]

    grid_df = pd.DataFrame({"timestamp": grid})

    tolerance = pd.Timedelta(minutes=RAW_SAMPLE_INTERVAL_MINUTES * 0.7)
    merged = pd.merge_asof(
        grid_df,
        lot_df[["timestamp", "occupancy"]],
        on="timestamp",
        direction="nearest",
        tolerance=tolerance,
    )

    merged["capacity"] = capacity
    merged["occupancy_pct"] = (merged["occupancy"] / capacity) * 100
    return merged


def resample_all_lots(df: pd.DataFrame) -> pd.DataFrame:
    """Applies per-lot resampling and reattaches lot_code."""
    pieces = []
    for lot_code, lot_df in df.groupby("lot_code"):
        resampled = _resample_single_lot(lot_df)
        resampled["lot_code"] = lot_code
        pieces.append(resampled)
    return pd.concat(pieces, ignore_index=True)


def add_calendar_features(df: pd.DataFrame) -> pd.DataFrame:
    """Adds simple, explainable calendar features from the timestamp."""
    out = df.copy()
    out["hour_of_day"] = out["timestamp"].dt.hour
    out["day_of_week"] = out["timestamp"].dt.dayofweek  # Monday = 0
    out["is_weekend"] = out["day_of_week"].isin([5, 6]).astype(int)
    out["month"] = out["timestamp"].dt.month

    # Cyclical encodings so the model understands hour 23 is close to
    # hour 0, rather than treating hour-of-day as a linear scale.
    out["hour_sin"] = np.sin(2 * np.pi * out["hour_of_day"] / 24)
    out["hour_cos"] = np.cos(2 * np.pi * out["hour_of_day"] / 24)
    out["dow_sin"] = np.sin(2 * np.pi * out["day_of_week"] / 7)
    out["dow_cos"] = np.cos(2 * np.pi * out["day_of_week"] / 7)
    return out


def add_lag_and_rolling_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Adds lag and rolling-average features, computed independently per
    lot using row-step windows (see module docstring for why row steps
    rather than calendar time). Grouping is essential — without it, lag
    features would leak values across unrelated car parks at group
    boundaries.
    """
    out = df.sort_values(["lot_code", "timestamp"]).reset_index(drop=True).copy()

    for name, steps in LAG_STEPS.items():
        out[name] = out.groupby("lot_code")["occupancy_pct"].shift(steps)

    for name, window in ROLLING_WINDOWS.items():
        shifted = out.groupby("lot_code")["occupancy_pct"].shift(1)
        # groupby().rolling() on the shifted series, aligned back by position
        rolled = shifted.groupby(out["lot_code"]).rolling(window=window, min_periods=max(2, window // 3)).mean()
        out[name] = rolled.reset_index(level=0, drop=True).values

    return out


def build_training_table(raw_df: pd.DataFrame, horizon_hours: int) -> pd.DataFrame:
    """
    Full pipeline for one horizon: clean -> filter -> resample ->
    calendar features -> lag/rolling features -> target column ->
    drop rows with missing required features (mostly the first ~1
    operating day of each lot's history, where lag_24h can't yet be
    computed).

    Returns a dataframe ready for train/test split, with:
      - feature columns
      - 'target_occupancy_pct' (the value to predict)
      - 'lot_code', 'timestamp' kept for traceability (drop before fit)
    """
    if horizon_hours not in HORIZON_STEPS:
        raise ValueError(f"Unsupported horizon_hours={horizon_hours}. Must be one of {list(HORIZON_STEPS)}.")

    cleaned = clean_raw_occupancy(raw_df)
    filtered = filter_lots_with_sufficient_history(cleaned)
    resampled = resample_all_lots(filtered)
    featured = add_calendar_features(resampled)
    featured = add_lag_and_rolling_features(featured)

    steps_ahead = HORIZON_STEPS[horizon_hours]
    featured = featured.sort_values(["lot_code", "timestamp"]).reset_index(drop=True)
    featured["target_occupancy_pct"] = featured.groupby("lot_code")["occupancy_pct"].shift(-steps_ahead)

    feature_cols = get_feature_columns()
    required_cols = feature_cols + ["target_occupancy_pct"]
    final = featured.dropna(subset=required_cols).reset_index(drop=True)

    return final[["lot_code", "timestamp"] + feature_cols + ["target_occupancy_pct"]]


def get_feature_columns() -> list:
    """Single source of truth for which columns are model inputs, used
    identically by both training and inference so the two never drift
    out of sync."""
    return (
        ["hour_of_day", "day_of_week", "is_weekend", "month", "hour_sin", "hour_cos", "dow_sin", "dow_cos"]
        + list(LAG_STEPS.keys())
        + list(ROLLING_WINDOWS.keys())
        + ["capacity"]
    )
