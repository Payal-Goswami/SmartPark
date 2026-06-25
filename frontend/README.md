# SmartPark Frontend

React + Vite app for the SmartPark discovery UI: a map-based parking
finder with filters, peak-hour charts, and occupancy forecasts.

## Setup

```bash
cp .env.example .env
# defaults to http://localhost:4000/api — fine for local dev against the backend

npm install
npm run dev      # http://localhost:5173
```

The backend must be running (and migrated/seeded, ideally with the ML
pipeline already run at least once) for the app to show real data —
see the root [`README.md`](../README.md) for the full setup order.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview the production build locally |

## Folder structure

```
src/
├── components/
│   ├── common/        Button, Badge, Skeleton, ErrorState, EmptyState — shared primitives
│   ├── layout/          Header
│   ├── map/              DiscoveryMap (react-leaflet) + custom marker icons
│   ├── parking/         ParkingLotCard, ParkingLotList
│   ├── filters/          FilterBar (sort options + accessibility toggle)
│   ├── analytics/       PeakHourChart (Recharts)
│   └── forecast/         ForecastHorizonCards, TimeTravelQuery
├── pages/
│   ├── DiscoveryPage.jsx     map + list, the home route
│   ├── LotDetailPage.jsx      single-lot view: forecast, time travel, peak hours
│   └── NotFoundPage.jsx
├── hooks/
│   ├── useGeolocation.js      browser geolocation with a Birmingham fallback
│   └── useNearbyLots.js       fetches + manages nearby-lots state
├── context/
│   └── FilterContext.jsx       shares sortBy/mode/radius across the discovery page
├── services/
│   ├── apiClient.js              axios instance, normalizes error shape
│   └── parkingLotService.js      one function per API endpoint
└── utils/
    └── formatters.js               distance/currency/percentage/time formatting helpers
```

## Design system

Colors, typography, and spacing follow a deliberately restrained,
product-like aesthetic (inspired by Google Maps, Airbnb, Linear,
Stripe) rather than a generic AI-generated look — no glassmorphism, no
oversized gradients, no purple-on-purple dashboards.

| Token | Value |
|---|---|
| Primary | `#0F172A` |
| Accent | `#2563EB` |
| Background | `#F8FAFC` |
| Font | Inter |

See `tailwind.config.js` for the full token set (includes shade scales
for primary/accent and semantic colors for success/warning/danger).

## Notes on the map

`DiscoveryMap.jsx` uses `react-leaflet` with OpenStreetMap tiles (no
API key required). Markers are custom `L.divIcon` circles colored by
availability (green/amber/red) rather than Leaflet's default blue pin,
so availability is visible at a glance without opening a popup. The
map only renders on `lg+` screens in the discovery layout — on mobile,
the list view is the primary interface (a full map + list split
doesn't work well below ~1024px).

## Environment variables

| Variable | Notes |
|---|---|
| `VITE_API_BASE_URL` | Base URL of the backend API, including `/api` |

In production (Vercel), set this to your deployed Render backend URL,
e.g. `https://smartpark-api.onrender.com/api`.
