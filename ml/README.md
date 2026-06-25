# SmartPark ML Pipeline

Python pipeline that loads the real Birmingham Parking dataset, trains
XGBoost occupancy-forecasting models, and writes forecasts + analytics
back into the same Postgres database the backend reads from. There's
no live connection between this and the Node API at runtime — this
pipeline writes, the API only reads.

## Setup

```bash
python3 -m venv venv
source venv/bin/activate        # venv\Scripts\activate on Windows

pip install -r requirements.txt

cp .env.example .env
# edit .env — DATABASE_URL must point at the SAME database the backend uses
```

### Get the dataset

This project is built around the **UCI "Parking Birmingham" dataset**
(originally published by Birmingham City Council under the UK Open
Government Licence). Download it — it's available via
[UCI](https://archive.ics.uci.edu/dataset/482/parking+birmingham) or
mirrored on Kaggle — and place the CSV at:

```
ml/data/raw/birmingham_parking.csv
```

Expected columns: `SystemCodeNumber, Capacity, Occupancy, LastUpdated`.
If your copy has different column names, adjust the rename map in
`src/features/build_features.py::clean_raw_occupancy()`.

## Running everything

```bash
python run_pipeline.py
```

This runs four steps in order:

1. `src/inference/load_birmingham_dataset.py` — loads all 30 real lots
   + their full occupancy history into `parking_lots` /
   `occupancy_records`
2. `src/training/refresh_analytics.py` — computes the peak-hour
   "popular times" aggregates into `hourly_analytics`
3. `src/training/train_model.py --all` — trains the three XGBoost
   models (1h / 6h / 24h) and saves them to `models/`
4. `src/inference/generate_forecasts.py` — runs inference for every
   lot and writes predictions into `occupancy_forecasts`

Already loaded the dataset and just want to retrain or regenerate
forecasts? `python run_pipeline.py --skip-load`, or run any of the four
scripts individually (each has a usage docstring at the top).

## Re-running after fresh data

Re-run step 4 (`generate_forecasts.py`) any time you want fresh
forecasts without retraining. Re-run step 3 (`train_model.py`) if
there's meaningfully more historical data to learn from. Step 2
(`refresh_analytics.py`) is cheap enough to re-run on a schedule (e.g.
nightly) if you're continuously ingesting new occupancy data.

## Folder structure

```
ml/
├── data/
│   ├── raw/                place birmingham_parking.csv here
│   └── processed/           generated training tables, one CSV per horizon (gitignored)
├── src/
│   ├── features/
│   │   └── build_features.py     cleaning, resampling, feature engineering — see below
│   ├── training/
│   │   ├── train_model.py          trains + evaluates the 3 XGBoost models
│   │   └── refresh_analytics.py    computes hourly_analytics aggregates
│   └── inference/
│       ├── load_birmingham_dataset.py   one-time loader for the real dataset
│       └── generate_forecasts.py         generates + writes forecasts for all lots
├── models/                   trained model files (.joblib) + metrics (.json) — gitignored
└── run_pipeline.py            convenience runner for all 4 steps
```

## Important data characteristics (read this before changing the feature engineering)

The real dataset has two properties that aren't obvious until you
actually load and profile it — both are explained in detail in
[`../docs/ML_PIPELINE.md`](../docs/ML_PIPELINE.md), but in short:

1. **Every lot only has readings between ~07:00 and ~17:00 daily** — no
   overnight data exists in the source. Lag and forecast-horizon
   features are defined in **row-steps** (`lag_24h` = 18 rows back, not
   48), calibrated against the dataset's actual ~30-minute, ~18-reading
   per day cadence — not raw calendar-hour offsets, which would mostly
   point at data that was never collected.
2. **Two lots (`NIA North`, `BHMBRTARC01`) have far too little history**
   (under 200 rows vs. ~1,300+ for the rest) and are excluded from
   training via `filter_lots_with_sufficient_history()`. They're still
   loaded into the database and appear on the discovery map.

If you swap in a different dataset, re-check both of these assumptions
before trusting the pipeline's output — `build_features.py`'s module
docstring documents exactly what to look for.

## Coordinates & pricing disclosure

The source dataset has no latitude/longitude or pricing columns —
only a lot code, capacity, occupancy, and timestamp.
`load_birmingham_dataset.py::LOT_LOCATIONS` places each of the 30 real
lots at a plausible Birmingham location based on its code/name, and
hourly rates are estimated by parking type. Both are clearly
documented as approximations in the script's module docstring — not
verified geocoding or real pricing.

## Model files

`train_model.py` saves, per horizon, a `.joblib` bundle containing the
fitted model, the exact feature column order used at train time, and a
version string (e.g. `xgb_v1_h1_20260624`), plus a `.json` metrics file
with MAE/RMSE/R², the naive-baseline comparison, and feature
importances. `generate_forecasts.py` loads these bundles and is
guaranteed to use the same feature columns in the same order, since
both train-time and inference-time feature construction share
`get_feature_columns()` as a single source of truth.

## Results

See [`../docs/ML_PIPELINE.md`](../docs/ML_PIPELINE.md) for the full
methodology writeup, achieved metrics per horizon, and feature
importance breakdown.
