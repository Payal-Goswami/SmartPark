"""
training/train_model.py

Trains one XGBoost regression model per forecast horizon (1h, 6h, 24h)
on the cleaned, feature-engineered Birmingham Parking dataset.

Why a separate model per horizon rather than one model with "horizon"
as a feature: each horizon is predicting a meaningfully different
target distribution (next-hour occupancy correlates very strongly with
the present; next-day occupancy is closer to "what does this lot
normally look like at this time"). Three small, horizon-specific models
are easier to evaluate and explain individually than one model trying
to learn horizon-dependent behaviour implicitly — a reasonable
trade-off for an MVP.

Train/test split: chronological, NOT random. A random split would leak
future information into the training set (e.g. training on Tuesday
data while testing on the previous Monday), which would make the
reported metrics meaningless. The last 20% of each lot's timeline is
held out as the test set.

Usage:
    python src/training/train_model.py --horizon 1
    python src/training/train_model.py --horizon 6
    python src/training/train_model.py --horizon 24
    python src/training/train_model.py --all   # trains all three horizons
"""

import argparse
import json
import os
import sys
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from xgboost import XGBRegressor

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from src.features.build_features import build_training_table, get_feature_columns  # noqa: E402

RAW_DATA_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "data", "raw", "birmingham_parking.csv")
PROCESSED_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data", "processed")
MODELS_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "models")

TEST_SET_FRACTION = 0.2

XGB_PARAMS = {
    "n_estimators": 300,
    "max_depth": 6,
    "learning_rate": 0.05,
    "subsample": 0.8,
    "colsample_bytree": 0.8,
    "min_child_weight": 3,
    "reg_lambda": 1.0,
    "objective": "reg:squarederror",
    "random_state": 42,
    "n_jobs": -1,
}


def chronological_train_test_split(table: pd.DataFrame, test_fraction: float = TEST_SET_FRACTION):
    """
    Splits PER LOT by time — the most recent `test_fraction` of each
    lot's rows become the test set. Splitting per-lot (rather than a
    single global timestamp cutoff) keeps every lot represented in
    both train and test sets, which matters because lots have
    different date ranges and we don't want the split to accidentally
    exclude a lot from training or testing entirely.
    """
    train_parts, test_parts = [], []
    for _, group in table.groupby("lot_code"):
        group = group.sort_values("timestamp")
        cutoff = int(len(group) * (1 - test_fraction))
        train_parts.append(group.iloc[:cutoff])
        test_parts.append(group.iloc[cutoff:])
    return pd.concat(train_parts, ignore_index=True), pd.concat(test_parts, ignore_index=True)


def train_for_horizon(horizon_hours: int) -> dict:
    print(f"\n{'=' * 60}\nTraining model for {horizon_hours}h horizon\n{'=' * 60}")

    raw = pd.read_csv(RAW_DATA_PATH)
    table = build_training_table(raw, horizon_hours=horizon_hours)
    print(f"Training table: {table.shape[0]} rows, {table['lot_code'].nunique()} lots")

    os.makedirs(PROCESSED_DIR, exist_ok=True)
    processed_path = os.path.join(PROCESSED_DIR, f"training_table_{horizon_hours}h.csv")
    table.to_csv(processed_path, index=False)
    print(f"Saved processed training table -> {processed_path}")

    train_df, test_df = chronological_train_test_split(table)
    feature_cols = get_feature_columns()

    X_train, y_train = train_df[feature_cols], train_df["target_occupancy_pct"]
    X_test, y_test = test_df[feature_cols], test_df["target_occupancy_pct"]

    print(f"Train rows: {len(X_train)} | Test rows: {len(X_test)}")

    model = XGBRegressor(**XGB_PARAMS)
    model.fit(X_train, y_train)

    predictions = model.predict(X_test)
    predictions = np.clip(predictions, 0, 100)  # occupancy_pct can't go outside [0, 100]

    mae = mean_absolute_error(y_test, predictions)
    rmse = np.sqrt(mean_squared_error(y_test, predictions))
    r2 = r2_score(y_test, predictions)

    print(f"\nResults for {horizon_hours}h horizon:")
    print(f"  MAE  : {mae:.3f} percentage points")
    print(f"  RMSE : {rmse:.3f} percentage points")
    print(f"  R^2  : {r2:.4f}")

    # Naive baseline for comparison: "predict the last known value" —
    # a sanity check that the model is actually learning something
    # beyond persistence. Reported alongside the model's own metrics
    # so a viva panel can see the model is adding real value.
    naive_predictions = test_df["lag_30m"].values
    naive_mae = mean_absolute_error(y_test, naive_predictions)
    print(f"  (naive 'last value' baseline MAE for comparison: {naive_mae:.3f})")

    model_version = f"xgb_v1_h{horizon_hours}_{datetime.now(timezone.utc).strftime('%Y%m%d')}"
    os.makedirs(MODELS_DIR, exist_ok=True)
    model_path = os.path.join(MODELS_DIR, f"model_h{horizon_hours}.joblib")
    joblib.dump({"model": model, "feature_columns": feature_cols, "model_version": model_version}, model_path)
    print(f"Saved model -> {model_path}")

    feature_importance = dict(zip(feature_cols, model.feature_importances_.tolist()))
    feature_importance = dict(sorted(feature_importance.items(), key=lambda kv: kv[1], reverse=True))

    metrics = {
        "horizon_hours": horizon_hours,
        "model_version": model_version,
        "mae": round(float(mae), 4),
        "rmse": round(float(rmse), 4),
        "r2_score": round(float(r2), 4),
        "naive_baseline_mae": round(float(naive_mae), 4),
        "train_rows": len(X_train),
        "test_rows": len(X_test),
        "lots_included": sorted(table["lot_code"].unique().tolist()),
        "feature_importance": feature_importance,
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    metrics_path = os.path.join(MODELS_DIR, f"metrics_h{horizon_hours}.json")
    with open(metrics_path, "w") as f:
        json.dump(metrics, f, indent=2)
    print(f"Saved metrics -> {metrics_path}")

    return metrics


def main():
    parser = argparse.ArgumentParser(description="Train SmartPark occupancy forecasting models.")
    parser.add_argument("--horizon", type=int, choices=[1, 6, 24], help="Train a single horizon.")
    parser.add_argument("--all", action="store_true", help="Train all three horizons (1h, 6h, 24h).")
    args = parser.parse_args()

    if not args.all and args.horizon is None:
        parser.error("Specify --horizon {1,6,24} or --all")

    horizons = [1, 6, 24] if args.all else [args.horizon]
    all_metrics = [train_for_horizon(h) for h in horizons]

    print(f"\n{'=' * 60}\nTraining complete for horizons: {horizons}\n{'=' * 60}")
    for m in all_metrics:
        print(f"  {m['horizon_hours']}h -> MAE={m['mae']}, RMSE={m['rmse']}, R2={m['r2_score']}")


if __name__ == "__main__":
    main()
