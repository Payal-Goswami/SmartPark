# SmartPark Backend

Express API for the SmartPark platform. Layered architecture:
`routes → controllers → services → repositories`, with `middleware/`
(error handling, rate limiting) and `validators/` (Joi schemas) cutting
across all of it.

## Setup

```bash
cp .env.example .env
# edit .env — set DATABASE_URL to your Postgres connection string

npm install
npm run migrate    # applies src/db/migrations/*.sql in order, tracked in a schema_migrations table
npm run seed         # applies src/db/seeds/*.sql — the 5 synthetic demo lots + 90 days of generated occupancy
npm run dev           # http://localhost:4000, with nodemon auto-restart
```

If you're running Postgres locally rather than Supabase, and PostGIS
isn't already available, connect once as a superuser and run:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

before running migrations — the first migration also attempts this,
but it requires sufficient privileges.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start with nodemon (auto-restart on change) |
| `npm start` | Start without nodemon (used in production) |
| `npm run migrate` | Apply pending SQL migrations |
| `npm run seed` | Apply seed SQL (idempotent — safe to re-run) |
| `npm test` | Run Jest unit tests |

## Folder structure

```
src/
├── config/         env loading (config/index.js) + the pg Pool (config/database.js)
├── controllers/     thin req/res <-> service glue, no business logic
├── services/         business logic — suitability scoring, forecast fallback, analytics shaping
├── repositories/     all raw SQL lives here, nothing else
├── routes/            Express routers, wire validation middleware to controllers
├── middleware/        errorHandler, rateLimiter, validate (generic Joi middleware factory)
├── validators/         Joi schemas, one file per route group
├── db/
│   ├── migrations/     001_init_schema.sql, 002_nearby_lots_function.sql
│   ├── seeds/            synthetic demo lots + generator script for their occupancy history
│   ├── migrate.js       migration runner (tracks applied files in schema_migrations)
│   └── seed.js           seed runner
└── utils/                logger (winston), custom AppError classes, asyncHandler wrapper
```

## Why this structure

- **Repositories never contain business rules.** If you find yourself
  writing an `if` inside a repository function, that logic almost
  always belongs in the service layer instead. This keeps SQL easy to
  locate and keeps services testable without a real database — see
  `tests/suitabilityService.test.js`, which calls the suitability
  scoring logic directly with plain JS objects, no DB or Express
  involved.
- **The Node API never imports Python or calls the ML model directly.**
  It only ever reads from `occupancy_forecasts` and `hourly_analytics`,
  tables the ML pipeline writes to independently. This means the API
  and the ML pipeline can be deployed, scaled, and retrained on
  completely separate schedules.
- **`find_nearby_lots()` is a PostGIS SQL function, not application
  code.** Spatial filtering (`ST_DWithin`) and distance calculation
  (`ST_Distance`) are exactly what PostGIS is built for, and both are
  index-accelerated through a GiST index on the `location` column —
  doing this client-side in JavaScript would mean pulling every lot
  into memory on every request just to compute distances.

## Testing

```bash
npm test
```

Currently covers the suitability scoring service (`suitabilityService.js`)
— the most logic-dense, highest-value piece to unit test, since it's
pure functions with no I/O. Run it without a database connection.

## Environment variables

See `.env.example`. The important ones:

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Same database used by the ML pipeline |
| `DATABASE_SSL` | `false` (no SSL), `require` (verified SSL — use this for Supabase/managed Postgres in production), or `require_insecure` (skips certificate verification, dev-only, refuses to start if `NODE_ENV=production`) |
| `DATABASE_SSL_CA_PATH` | Optional path to a CA certificate file, if your provider issues one. Used only when `DATABASE_SSL=require` |
| `FRONTEND_URL` | Used for CORS — set to your deployed frontend URL in production |

See [`../docs/API.md`](../docs/API.md) for full endpoint documentation.
