# SmartPark - Predictive Parking Intelligence Platform

SmartPark helps drivers find nearby parking and make better decisions using
historical analytics and a trained machine learning forecast — instead of
guessing whether a car park will be full when they arrive.

This is **not** a live occupancy tracker. There are no IoT sensors, cameras,
or vehicle tracking. SmartPark works entirely from historical data: a public
dataset of real car park occupancy readings, plus pattern-based forecasting
on top of it. That's a deliberate scope decision — see [Design Decisions](#design-decisions--limitations)
below.

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Setup](#setup)
- [Running the project](#running-the-project)
- [API reference](#api-reference)
- [The ML pipeline, in detail](#the-ml-pipeline-in-detail)
- [Design decisions & limitations](#design-decisions--limitations)
- [Deployment](#deployment)
- [Viva preparation](#viva-preparation)

---

## Features

1. **Parking Discovery** — nearby lots on an interactive map, with distance,
   cost, capacity, type, current availability, and a computed suitability
   score.
2. **Smart Filters** — sort by Best Overall, Cheapest, Closest, or Best
   Availability; an Accessibility mode that further prioritizes short
   walking distance.
3. **Peak Hour Analytics** — a Google-Maps-style "popular times" chart per
   lot, showing typical occupancy by hour and day of week.
4. **Occupancy Forecast** — XGBoost-based predictions for 1h / 6h / 24h
   ahead.
5. **Time Travel Query** — pick any date and time and get a predicted
   occupancy for that moment.
6. **Suitability Score** — a weighted 0–100 score blending distance, cost,
   and availability, with different weightings per sort mode (see
   [`suitabilityService.js`](backend/src/services/suitabilityService.js)).

## Tech stack

| Layer       | Technology |
|-------------|------------|
| Frontend    | React, Vite, React Router, Tailwind CSS, Framer Motion, Recharts, Leaflet + OpenStreetMap |
| Backend     | Node.js, Express.js (layered: routes → controllers → services → repositories) |
| Database    | PostgreSQL + PostGIS (Supabase in production) |
| ML          | Python, pandas, scikit-learn, XGBoost |
| Deployment  | Vercel (frontend), Render (backend), Supabase (database) |

## Project structure

```
smartpark/
├── backend/                 Express API
│   ├── src/
│   │   ├── config/          env + DB pool config
│   │   ├── controllers/     thin HTTP <-> service glue
│   │   ├── services/        business logic (suitability scoring, forecasts)
│   │   ├── repositories/    raw SQL, no business logic
│   │   ├── routes/          Express routers
│   │   ├── middleware/      error handling, rate limiting, validation
│   │   ├── validators/      Joi schemas
│   │   ├── db/
│   │   │   ├── migrations/  schema SQL, applied in order by migrate.js
│   │   │   └── seeds/       synthetic demo data
│   │   └── utils/           logger, custom errors, asyncHandler
│   └── tests/                Jest unit tests (suitability scoring logic)
│
├── ml/                       Python ML pipeline
│   ├── data/
│   │   ├── raw/              place birmingham_parking.csv here
│   │   └── processed/        generated training tables (gitignored)
│   ├── src/
│   │   ├── features/         build_features.py — cleaning + feature engineering
│   │   ├── training/         train_model.py, refresh_analytics.py
│   │   └── inference/        load_birmingham_dataset.py, generate_forecasts.py
│   ├── models/                trained model files + metrics (gitignored)
│   └── run_pipeline.py        runs the full pipeline end to end
│
├── frontend/                 React app
│   └── src/
│       ├── components/        organized by feature (map, parking, filters, analytics, forecast, layout, common)
│       ├── pages/              DiscoveryPage, LotDetailPage
│       ├── hooks/               useGeolocation, useNearbyLots
│       ├── context/             FilterContext
│       └── services/            API client
│
└── docs/                       additional documentation
```

## Setup

### Prerequisites

- Node.js 18+
- Python 3.10+
- A PostgreSQL database with the **PostGIS** extension available (a free
  [Supabase](https://supabase.com) project includes this out of the box, and
  is the easiest path if you don't want to install Postgres locally)
- The [Birmingham Parking dataset](https://archive.ics.uci.edu/dataset/482/parking+birmingham)
  — the original Birmingham City Council dataset, distributed via UCI / Kaggle.
  Download it and place the CSV at `ml/data/raw/birmingham_parking.csv`
  (the loader expects columns: `SystemCodeNumber, Capacity, Occupancy, LastUpdated`).

### 1. Database

Create a Postgres database (locally or via Supabase), then run the
migrations and seeds:

```bash
cd backend
cp .env.example .env
# edit .env: set DATABASE_URL to your Postgres connection string

npm install
npm run migrate     # applies backend/src/db/migrations/*.sql in order
npm run seed        # loads the 5 synthetic demo lots + their occupancy history
```

> If you're running Postgres locally (not Supabase) and PostGIS isn't already
> enabled, connect with `psql` as a superuser and run
> `CREATE EXTENSION IF NOT EXISTS postgis;` once before migrating.

### 2. ML pipeline (loads the real dataset, trains models, generates forecasts)

```bash
cd ml
python3 -m venv venv
source venv/bin/activate        # venv\Scripts\activate on Windows
pip install -r requirements.txt

cp .env.example .env
# edit .env: set DATABASE_URL to the SAME database as the backend

# place the dataset at ml/data/raw/birmingham_parking.csv, then:
python run_pipeline.py
```

This runs, in order: dataset loading → analytics refresh → model training
(all 3 horizons) → forecast generation. Each step can also be run
individually — see the docstring at the top of each script in
`ml/src/training/` and `ml/src/inference/`.

### 3. Backend API

```bash
cd backend
npm run dev      # http://localhost:4000
```

### 4. Frontend

```bash
cd frontend
cp .env.example .env    # defaults to http://localhost:4000/api, fine for local dev
npm install
npm run dev      # http://localhost:5173
```

Open `http://localhost:5173` — you should see nearby parking lots (defaulting
to central Birmingham if you don't grant location access, since that's where
the dataset is centered).

## Running the project

Day-to-day, once everything above is set up once:

```bash
# Terminal 1
cd backend && npm run dev

# Terminal 2
cd frontend && npm run dev
```

Re-run `python ml/run_pipeline.py` whenever you want forecasts regenerated
against fresh data (or just `generate_forecasts.py` on its own if the models
are already trained and only the underlying occupancy data changed).

## API reference

Base URL: `http://localhost:4000/api`

| Method | Endpoint | Description |
|--------|----------|--------------|
| GET | `/health` | Health check (DB connectivity included) |
| GET | `/parking-lots` | List all parking lots |
| GET | `/parking-lots/nearby?lat=&lng=&radius=&sortBy=&mode=` | Discovery: nearby lots, ranked by suitability |
| GET | `/parking-lots/:id` | Lot detail + current occupancy |
| GET | `/parking-lots/:id/analytics/peak-hours` | Popular-times data |
| GET | `/parking-lots/:id/forecast?horizon=1\|6\|24` | Occupancy forecast for a horizon |
| POST | `/parking-lots/:id/forecast/time-travel` | Forecast for an arbitrary `targetDateTime` |

`sortBy`: `best` \| `cheapest` \| `closest` \| `availability`
`mode`: `standard` \| `accessibility`

Full request/response examples are in [`docs/API.md`](docs/API.md).

## The ML pipeline, in detail

See [`docs/ML_PIPELINE.md`](docs/ML_PIPELINE.md) for the full writeup,
including:

- Why lag/horizon features are defined in **row-steps**, not raw calendar
  time (the dataset only has readings during ~07:00–17:00 each day — see
  below)
- The exact feature set and why each feature was chosen
- Train/test split methodology (chronological, per-lot)
- Achieved metrics (MAE / RMSE / R²) and a naive-baseline comparison
- Feature importance results

## Design decisions & limitations

Being upfront about these is, in our experience, exactly what a viva panel
respects — and it's the honest description of what was actually built:

- **No live tracking, by design.** This is a historical-analytics +
  forecasting product, not a sensor network. The scope was deliberately kept
  to what's implementable and demonstrable by one student in a final-year
  timeframe.
- **The real Birmingham dataset only has readings between ~07:00 and 17:00,
  daily.** There's no overnight data in the source. The feature engineering
  (`ml/src/features/build_features.py`) was built around this once we
  inspected the actual data — lag and forecast horizons are defined in
  observation-steps (~30 min apart) rather than naive calendar-hour offsets,
  because a calendar-hour grid would mostly be empty overnight. Forecasts and
  "Time Travel" queries are most meaningful within a lot's normal operating
  hours.
- **2 of the 30 real lots are excluded from model training** (`NIA North`,
  `BHMBRTARC01`) — each has under 200 readings versus ~1,300+ for the rest,
  too sparse to support reliable lag/rolling features. They're still loaded
  into the database and shown on the discovery map; they just don't get
  ML-generated forecasts (the API falls back to a historical-average
  heuristic for any lot/slot without a model forecast).
- **Coordinates for the 30 real lots are approximate.** The source dataset
  (UCI "Parking Birmingham", originally Birmingham City Council under the UK
  Open Government Licence) contains only a lot code, capacity, occupancy, and
  timestamp — no geocoding. The locations used here place each lot in a
  plausible Birmingham district based on its name/code, for a believable map
  demo. They are not verified real-world coordinates for those specific NCP
  facilities.
- **Hourly rates for the real lots are estimated by parking type**, since the
  dataset has no pricing column. The 5 synthetic demo lots have explicitly
  chosen prices instead.
- **One model per forecast horizon**, rather than one model with horizon as a
  feature — simpler to train, evaluate, and explain individually; a
  reasonable trade-off for an MVP scope.

## Deployment

- **Frontend → Vercel**: connect the repo, set root directory to `frontend`,
  framework preset "Vite". Set `VITE_API_BASE_URL` to your deployed backend
  URL. `frontend/vercel.json` is already configured for SPA routing.
- **Backend → Render**: connect the repo, root directory `backend`. Render
  will pick up `backend/render.yaml` automatically (Blueprint deploy), or
  configure manually with build command `npm install` and start command
  `npm start`. Set `DATABASE_URL` and `FRONTEND_URL` in the dashboard.
- **Database → Supabase**: create a project, copy the connection string
  (use the pooled "Transaction" connection string for serverless-friendly
  pooling) into both the backend's and ML pipeline's `DATABASE_URL`.

After deploying, run migrations/seeds and the ML pipeline once against the
production `DATABASE_URL` (from your local machine, pointed at the
production database) — there's no separate "production setup" path, it's the
same scripts.

## Viva preparation

See [`docs/VIVA_QUESTIONS.md`](docs/VIVA_QUESTIONS.md) for a prepared set of
likely questions and model answers, covering architecture choices, the ML
methodology, the suitability scoring formula, and known limitations.
