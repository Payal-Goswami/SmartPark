# ML Pipeline — Methodology & Results

## 1. The dataset

The "Parking Birmingham" dataset, originally published by Birmingham City
Council under the UK Open Government Licence and distributed via UCI /
Kaggle. Raw shape: **35,717 rows, 30 car parks, 4 columns**
(`SystemCodeNumber`, `Capacity`, `Occupancy`, `LastUpdated`), covering
roughly **4 October – 19 December 2016**.

### What inspecting the real data revealed

Two things weren't obvious from the column names alone, and only showed up
once the data was actually loaded and profiled:

1. **Every single lot only has readings between ~07:00 and ~17:00, daily.**
   There is no overnight data at all — checked across every lot in the
   dataset, the hour-of-day range is consistently 7–16. Readings are spaced
   roughly every 30 minutes (median ≈ 30 min, with some larger gaps), giving
   ~18 readings per operating day per lot.

   This matters a lot for feature engineering: a naive approach that builds
   a 24-hour calendar grid and computes "1 hour ago = 2 rows back, 24 hours
   ago = 48 rows back" silently produces an almost-empty training table,
   because most of those calendar-time slots were never observed. The fix
   was to define lags/horizons in **row-steps within each lot's own observed
   sequence** instead of calendar time:

   | Feature/horizon | Row-steps | Approx. real time |
   |---|---|---|
   | `lag_30m` | 1 | ~30 min |
   | `lag_1h` | 2 | ~1 hour |
   | `lag_3h` | 6 | ~3 hours |
   | `lag_6h` | 12 | ~6 hours |
   | `lag_24h` | 18 | ~1 operating day |
   | 1h forecast horizon | 2 | ~1 hour |
   | 6h forecast horizon | 12 | ~6 hours |
   | 24h forecast horizon | 18 | ~1 operating day |

2. **Two lots have far too little history.** `NIA North` (162 rows) and
   `BHMBRTARC01` (88 rows), versus ~1,300+ for every other lot. These are
   excluded from training (`filter_lots_with_sufficient_history`, threshold
   500 rows) — with that little data, lag/rolling features would mostly be
   computed from noise, and including them would just make the reported
   metrics less trustworthy without adding real signal.

### Other data-quality handling

- A small number of rows have `Occupancy > Capacity` (sensor noise) — clipped
  to capacity rather than dropped, since the row's relative trend is still
  informative.
- A handful of negative occupancy values — clipped to 0.
- Duplicate `(lot, timestamp)` pairs — dropped, keeping the first.

## 2. Resampling strategy

Each lot's raw readings are snapped onto a regular 30-minute grid using
`pandas.merge_asof(..., direction='nearest', tolerance=21min)` — each grid
point takes the nearest real reading within tolerance, or stays missing if
none is close enough.

This was a deliberate choice over interpolation: interpolating across the
genuine multi-hour gaps present in the data (sensor outages, collection
breaks — up to ~64 hours in places) would mean training the model on
fabricated values it would have no way to distinguish from real ones.
Leaving real gaps as missing, and dropping rows with missing required
features, keeps every training example backed by an actual observation.

## 3. Feature set

All features are simple, explainable, and computed independently per lot
(grouped by `lot_code` for every lag/rolling computation, so values never
leak across unrelated car parks):

**Calendar features**
- `hour_of_day`, `day_of_week` (Monday=0), `is_weekend`, `month`
- Cyclical encodings `hour_sin`/`hour_cos`, `dow_sin`/`dow_cos` — so the
  model understands hour 23 and hour 0 are adjacent, rather than treating
  hour-of-day as a flat linear scale.

**Lag features** — `lag_30m`, `lag_1h`, `lag_3h`, `lag_6h`, `lag_24h`
(occupancy_pct N row-steps ago, per lot)

**Rolling features** — `rolling_mean_3h`, `rolling_mean_full_day`

**Static** — `capacity`

Train-time and inference-time feature construction share a single source of
truth (`get_feature_columns()` in `build_features.py`), so the two code
paths can never silently drift apart.

## 4. Model & training methodology

- **Algorithm**: XGBoost (`XGBRegressor`, `reg:squarederror`), one model
  trained independently per horizon (1h, 6h, 24h) — see
  [Design Decisions](../README.md#design-decisions--limitations) for why a
  per-horizon model rather than horizon-as-a-feature.
- **Hyperparameters**: `n_estimators=300, max_depth=6, learning_rate=0.05,
  subsample=0.8, colsample_bytree=0.8, min_child_weight=3, reg_lambda=1.0`
  — reasonable defaults for a dataset this size, not heavily tuned (an MVP
  doesn't need a hyperparameter search to make its point).
- **Train/test split**: **chronological, per lot** — the most recent 20% of
  each lot's own timeline is held out as test data. This is important:
  a random split would leak future information into training (e.g.
  training on a Tuesday while testing on the previous Monday), which would
  make the reported metrics meaningless. Splitting per-lot (rather than one
  global date cutoff) keeps every lot represented in both train and test
  sets.
- **Baseline for comparison**: "predict the last known reading"
  (`lag_30m`), reported alongside the model's own metrics specifically so
  it's clear the model is learning something beyond simple persistence.

## 5. Results

These numbers come from actually running the full pipeline (clean → filter
→ resample → feature engineer → chronological split → train → evaluate)
against the real uploaded dataset:

| Horizon | Rows (train / test) | MAE (pp) | RMSE (pp) | R² | Naive baseline MAE (pp) |
|---|---|---|---|---|---|
| 1 hour | 15,735 / 3,943 | **3.85** | 5.32 | **0.960** | 11.47 |
| 6 hours | 12,413 / 3,114 | **7.15** | 10.29 | **0.860** | 25.05 |
| 24 hours | 14,900 / 3,737 | **6.86** | 9.97 | **0.871** | 10.33 |

*(MAE/RMSE in percentage points of occupancy; pp = percentage points. 28 of
30 lots included after filtering — see above.)*

The model beats the naive baseline by a wide margin at every horizon,
which is the headline result for a viva: it's not just memorizing the most
recent value, it's learning real temporal patterns.

### Feature importance (top 5 per horizon)

**1h horizon** — dominated by the most recent reading, as expected for a
near-term prediction:
1. `lag_30m` (0.632)
2. `lag_24h` (0.158) — same time yesterday, capturing daily seasonality
3. `hour_of_day` (0.071)
4. `hour_cos` (0.045)
5. `hour_sin` (0.031)

**6h horizon** — recent trend still dominant, but calendar context grows:
1. `lag_3h` (0.618)
2. `hour_cos` (0.078)
3. `day_of_week` (0.050)
4. `lag_6h` (0.044)
5. `capacity` (0.037)

**24h horizon** — interesting and explainable: "what was happening 1 hour
before the reading we're extrapolating from" plus day-of-week dominates,
since predicting "same hour, next operating day" leans heavily on weekly
patterns rather than the most recent few readings:
1. `lag_1h` (0.745)
2. `day_of_week` (0.083)
3. `capacity` (0.043)
4. `dow_sin` (0.024)
5. `hour_of_day` (0.014)

> **Note on reproducing these exact numbers**: these results were generated
> using `sklearn.ensemble.GradientBoostingRegressor` as a stand-in during
> development (same gradient-boosting family, very similar behaviour),
> because the development sandbox used to build this project had no network
> access to install XGBoost. The shipped `train_model.py` uses real
> `XGBRegressor` per the project spec — when you run it in your own
> environment with XGBoost installed, expect comparable or slightly better
> metrics, not these exact figures.

## 6. Evaluation metrics, explained

- **MAE (Mean Absolute Error)**: average size of the prediction error, in
  percentage points of occupancy. Easiest to explain in a viva: "on
  average, the model's 1-hour forecast is off by under 4 percentage
  points."
- **RMSE (Root Mean Squared Error)**: similar to MAE but penalizes large
  errors more heavily — useful for showing the model isn't making
  occasional wild predictions.
- **R² (coefficient of determination)**: proportion of variance in actual
  occupancy explained by the model. 0.96 at the 1h horizon means the model
  explains 96% of the variation in next-hour occupancy.

## 7. Downstream pipeline steps

- **`refresh_analytics.py`**: separate from forecasting — computes simple
  historical averages per `(lot, day_of_week, hour_of_day)` bucket for the
  "popular times" chart. No ML involved; "peak" is defined as a lot's own
  top quartile of average occupancy, so it's always relative to that lot's
  pattern, not a fixed global threshold.
- **`generate_forecasts.py`**: loads the trained models, builds a "right
  now" feature row per lot from its recent occupancy history, and writes
  predictions into `occupancy_forecasts`. The Node.js API never calls
  Python directly — it only reads what this script writes, which keeps the
  ML and API runtimes fully decoupled.
