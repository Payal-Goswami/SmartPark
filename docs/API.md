# SmartPark API Reference

Base URL (local): `http://localhost:4000/api`

All responses are JSON. Errors follow the shape:

```json
{ "error": { "message": "...", "details": [ /* optional, validation errors */ ] } }
```

---

## `GET /health`

Health check, used by Render and for local debugging.

**Response 200**
```json
{ "status": "ok", "database": "connected", "timestamp": "2026-06-24T10:00:00.000Z" }
```

---

## `GET /parking-lots`

Lists every parking lot in the database (no ranking/filtering — used mainly
for admin/debug purposes; the map UI uses `/nearby` instead).

**Response 200**
```json
{
  "lots": [
    {
      "id": "a1b2c3d4-...",
      "code": "BHMBCCMKT01",
      "name": "City Centre Market Car Park",
      "parkingType": "multi_storey",
      "capacity": 577,
      "hourlyRate": 2.8,
      "currency": "GBP",
      "address": "City Centre Market, Birmingham, UK",
      "location": { "latitude": 52.4775, "longitude": -1.8932 }
    }
  ],
  "count": 35
}
```

---

## `GET /parking-lots/nearby`

The core discovery endpoint. Returns lots within `radius` meters of
`(lat, lng)`, ranked by suitability score for the given `sortBy` + `mode`.

**Query parameters**

| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `lat` | number | required | -90 to 90 |
| `lng` | number | required | -180 to 180 |
| `radius` | integer | 3000 | meters, 100–20000 |
| `sortBy` | string | `best` | `best` \| `cheapest` \| `closest` \| `availability` |
| `mode` | string | `standard` | `standard` \| `accessibility` |

**Example**
```
GET /parking-lots/nearby?lat=52.4789&lng=-1.8987&radius=2000&sortBy=best&mode=standard
```

**Response 200**
```json
{
  "lots": [
    {
      "id": "a1b2c3d4-...",
      "code": "SYN001",
      "name": "Centenary Square Car Park",
      "parkingType": "multi_storey",
      "capacity": 420,
      "hourlyRate": 2.5,
      "currency": "GBP",
      "address": "Centenary Square, Birmingham B1 2EA",
      "location": { "latitude": 52.4789, "longitude": -1.9066 },
      "distanceMeters": 120,
      "availabilityPct": 64.5,
      "suitabilityScore": 82,
      "lastUpdated": "2026-06-24T09:30:00.000Z"
    }
  ],
  "count": 12
}
```

`suitabilityScore` (0–100) is computed per the weighting table in the main
README. `availabilityPct` is `100 - latest occupancy_pct`; if no occupancy
reading exists yet for a lot, it defaults to a neutral 50%.

---

## `GET /parking-lots/:id`

**Response 200**
```json
{
  "id": "a1b2c3d4-...",
  "code": "BHMBCCMKT01",
  "name": "City Centre Market Car Park",
  "parkingType": "multi_storey",
  "capacity": 577,
  "hourlyRate": 2.8,
  "currency": "GBP",
  "address": "City Centre Market, Birmingham, UK",
  "isSynthetic": false,
  "location": { "latitude": 52.4775, "longitude": -1.8932 },
  "currentOccupancy": {
    "occupancyPct": 42.3,
    "availabilityPct": 57.7,
    "recordedAt": "2026-06-24T09:30:00.000Z"
  }
}
```

`currentOccupancy` is `null` if no occupancy_records exist yet for this lot.

**Response 404** if the id doesn't exist.

---

## `GET /parking-lots/:id/analytics/peak-hours`

**Response 200**
```json
{
  "lotId": "a1b2c3d4-...",
  "hasData": true,
  "byDay": [
    {
      "day": "Monday",
      "dayIndex": 0,
      "hours": [
        { "hour": 0, "avgOccupancyPct": 12.1, "isPeak": false, "sampleCount": 8 },
        { "hour": 1, "avgOccupancyPct": 9.8, "isPeak": false, "sampleCount": 8 }
      ]
    }
  ],
  "peakHours": [
    { "dayOfWeek": 5, "hour": 13, "avgOccupancyPct": 76.4 }
  ],
  "lowTrafficHours": [
    { "dayOfWeek": 1, "hour": 7, "avgOccupancyPct": 8.2 }
  ],
  "averageOccupancyPct": 34.6
}
```

If `hasData` is `false`, no `hourly_analytics` rows exist for this lot yet —
run the ML pipeline's `refresh_analytics.py`.

---

## `GET /parking-lots/:id/forecast`

**Query parameters**

| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `horizon` | integer | 1 | `1` \| `6` \| `24` (hours ahead) |

**Response 200 (model-generated forecast available)**
```json
{
  "lotId": "a1b2c3d4-...",
  "horizonHours": 1,
  "source": "model",
  "modelVersion": "xgb_v1_h1_20260624",
  "targetTimestamp": "2026-06-24T11:00:00.000Z",
  "predictedOccupancyPct": 58.2,
  "predictedAvailableSpots": 241,
  "generatedAt": "2026-06-24T10:00:00.000Z"
}
```

**Response 200 (no model forecast yet — heuristic fallback)**
```json
{
  "lotId": "a1b2c3d4-...",
  "horizonHours": 24,
  "source": "heuristic_fallback",
  "modelVersion": null,
  "targetTimestamp": "2026-06-25T10:00:00.000Z",
  "predictedOccupancyPct": 45.0,
  "predictedAvailableSpots": 317,
  "generatedAt": null,
  "note": "No trained-model forecast available for this slot yet; showing historical average instead."
}
```

---

## `POST /parking-lots/:id/forecast/time-travel`

**Body**
```json
{ "targetDateTime": "2026-06-30T14:00:00.000Z" }
```

`targetDateTime` must be an ISO 8601 datetime string.

**Response 200** — same shape as the horizon forecast response above, but
with an additional `requestedTimestamp` field echoing back exactly what was
asked for (useful since the returned `targetTimestamp` may be the closest
pre-generated forecast rather than an exact match).

```json
{
  "lotId": "a1b2c3d4-...",
  "source": "model",
  "modelVersion": "xgb_v1_h24_20260624",
  "targetTimestamp": "2026-06-30T13:45:00.000Z",
  "requestedTimestamp": "2026-06-30T14:00:00.000Z",
  "predictedOccupancyPct": 61.0,
  "predictedAvailableSpots": 225,
  "generatedAt": "2026-06-24T10:00:00.000Z"
}
```

---

## Error responses

**400 — validation error**
```json
{
  "error": {
    "message": "Request validation failed",
    "details": [
      { "field": "lat", "message": "\"lat\" is required" }
    ]
  }
}
```

**404 — not found**
```json
{ "error": { "message": "No parking lot found with id ..." } }
```

**429 — rate limited**
```json
{ "error": { "message": "Too many requests. Please slow down and try again shortly." } }
```

**500 — internal error** (stack trace included only when `NODE_ENV !== production`)
```json
{ "error": { "message": "Internal server error" } }
```
