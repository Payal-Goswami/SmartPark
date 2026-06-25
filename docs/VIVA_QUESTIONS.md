# Viva Preparation — SmartPark

Likely questions, organized by topic, with model answers grounded in what
was actually built and tested. Read these as a starting point, not a script
— a panel can tell when an answer doesn't sound like it's coming from
someone who built the thing.

---

## Project scope & motivation

**Q: Why didn't you use live sensors or cameras for real-time occupancy?**

That was a deliberate scope decision, not a technical limitation I ran into.
Live tracking (IoT sensors, cameras, computer vision) is a hardware
deployment problem as much as a software one — it needs physical
infrastructure at every car park, which isn't realistic for a final-year
project to actually deploy and demonstrate. Historical-data analytics and
forecasting is something I can build, train, and demonstrate completely
end-to-end with public data, and it's still a genuinely useful product:
most drivers don't need millisecond-accurate occupancy, they need a
reasonable prediction of what a car park will look like when they arrive.

**Q: Is this actually useful without live data?**

Yes, for the same reason Google Maps' "popular times" feature is useful
without live data for most searches — historical patterns at a given
location, day, and hour are usually a strong predictor of what you'll find
when you get there. The forecast results back this up: the model beats a
"just use the last known value" baseline by 3x at the 1-hour horizon and
2.4x at 6 hours (see `docs/ML_PIPELINE.md`), which means it's capturing
real temporal structure, not just repeating stale numbers.

---

## Architecture

**Q: Walk me through your backend's layered architecture.**

Five layers, each with one job:
- **Routes** — just wires URLs to controllers + validation middleware.
- **Controllers** — translate HTTP req/res into service calls and back.
  No business logic.
- **Services** — the actual business rules: suitability scoring, forecast
  fallback logic, analytics shaping. Services never touch `req`/`res`
  directly, which means they're testable without spinning up Express — my
  suitability-scoring unit tests call the service function directly.
- **Repositories** — own all the SQL. No business rules here either; if a
  repository function needs an `if`, it's usually a sign that logic belongs
  one layer up.
- **Validators (Joi)** — schema-validate every request before it reaches a
  controller, so a controller never has to defensively check whether
  `req.query.lat` is actually a number.

**Q: Why PostGIS instead of computing distances in JavaScript?**

Distance/"nearby" queries are exactly what a spatial database is built for.
`find_nearby_lots()` is a single PostGIS function using `ST_DWithin` (filter
to a radius) and `ST_Distance` (compute the actual distance) on a
`GEOGRAPHY` column — both index-accelerated via a GiST index. Doing this in
JavaScript would mean pulling every lot into the app layer and computing
haversine distance for each one in a loop; fine at 30 lots, but the point of
using the right tool is that it stays correct and fast as the dataset grows,
and it's also just less code to get wrong.

**Q: Why does the Node.js backend never call the ML model directly?**

Decoupling. The ML pipeline runs in Python with its own dependencies
(XGBoost, scikit-learn); the API runs in Node. If the API imported Python or
shelled out to a model at request time, every API request would pay the
cost of model inference, and a Python dependency issue could take down the
whole API. Instead, the pipeline writes predictions into
`occupancy_forecasts`, and the API only ever reads from that table. This
also means forecasts can be regenerated on a schedule (cron job, scheduled
task) completely independently of API uptime.

---

## Suitability scoring

**Q: Explain how the suitability score is computed.**

Three factors — distance, cost, availability — each normalized to a 0–1
"goodness" score relative to the current result set, then combined with
weights that depend on the chosen sort mode:

| Mode | Distance | Cost | Availability |
|---|---|---|---|
| Best Overall | 40% | 30% | 30% |
| Cheapest | 20% | 60% | 20% |
| Closest | 60% | 20% | 20% |
| Best Availability | 20% | 20% | 60% |

Distance and cost are normalized against the spread actually present in the
current search results (not a fixed scale), so the score always reflects
"good relative to what's actually nearby" rather than an arbitrary global
cutoff. Availability falls back to a neutral 50% if no occupancy reading
exists yet for a lot, rather than penalizing brand-new lots with no data.

**Q: What does Accessibility mode change?**

It shrinks the distance normalization range from 2000m down to 400m, so
every extra metre of walking distance has a much bigger effect on the
score. The same four weighting profiles still apply — Accessibility mode
isn't a separate fifth profile, it's a modifier that makes distance matter
more aggressively within whichever sort mode is active.

**Q: How did you verify the scoring logic is correct?**

Unit tests in `backend/tests/suitabilityService.test.js` — one test per
sort mode confirming it actually picks the expected winner from a small
fixture set, plus edge cases (a lot with no occupancy data, all lots having
identical cost). Worth being honest about: my first version of the
"availability" sort test failed when I actually ran it, because my test
fixture had lot `c` winning on availability but losing badly enough on
distance and cost that the other 40% of weight overturned it — that wasn't
a bug in the scoring code, it was a flawed assumption in my test data. I
fixed the fixture to isolate availability as the deciding factor, which is
the kind of thing that's easy to get wrong if you write tests without
actually running them.

---

## Machine learning

**Q: Why XGBoost over a neural network (LSTM/GRU)?**

Three reasons. First, the data doesn't need it — occupancy is heavily
periodic (daily, weekly patterns) with a handful of clearly important
features (lag values, hour, day of week), which is exactly the kind of
tabular, feature-engineered problem gradient boosting excels at; an LSTM's
main advantage is learning temporal structure automatically from raw
sequences, which is less necessary when you've already hand-built the lag
features. Second, with ~17,000–19,000 training rows after filtering,
there's enough data for gradient boosting but not necessarily enough to
make a deep sequence model clearly better. Third — and this matters for an
MVP — XGBoost is far easier to explain, debug, and defend in a viva.
Feature importance is a single property read-off; "why did the LSTM predict
that" is a much harder question to answer convincingly.

**Q: Why train a separate model per horizon instead of one model with
horizon as an input feature?**

Each horizon is predicting a meaningfully different thing. Next-hour
occupancy correlates very strongly with the immediate past (`lag_30m`
explains 63% of the model's predictions at 1h); next-day occupancy is
closer to "what does this lot typically look like at this hour" (day-of-
week and `lag_1h` dominate at 24h, for a different reason — see
`docs/ML_PIPELINE.md`). Three small, separately-evaluated models are easier
to validate and reason about individually. The trade-off is some code
duplication in training, which felt like the right side to land on for an
MVP that needs to be explainable.

**Q: What did you discover when you actually loaded the real dataset, and
how did it change your approach?**

The biggest one: every lot only has readings between roughly 07:00 and
17:00 each day — there's no overnight data in the source dataset at all. My
first version of the feature engineering assumed 24/7 calendar coverage and
silently produced an empty training table, because a 48-row "24 hours ago"
lag almost never had a real reading at the other end during a 10-hour
operating window. Once I traced that back to the actual hour-of-day
distribution in the raw data, I rebuilt the lag/horizon definitions around
row-steps within each lot's own observed sequence instead of calendar time.
That's also why the README documents this explicitly — it's a property of
the source data, not something to quietly paper over.

**Q: How did you evaluate the model, and why that method?**

Chronological train/test split, done per lot — the most recent 20% of each
lot's own timeline becomes the test set. A random split would let the model
train on a Tuesday and get tested on the previous Monday, which leaks future
information into training and makes the reported accuracy meaningless for a
real forecasting use case. Splitting per-lot (rather than one global date
cutoff across all lots) makes sure every lot is represented in both halves.

**Q: Are you worried the R² of 0.96 at 1 hour is too good — could that be
data leakage?**

It's high, but for a defensible reason: at a 1-hour horizon, the most
recent reading (`lag_30m`) is, by definition, extremely predictive of the
next one — occupancy doesn't usually jump dramatically in 30–60 minutes.
That's reflected directly in the feature importance breakdown
(`lag_30m` = 63% of the model's predictions). The naive "just use the last
reading" baseline already gets a MAE of 11.47 percentage points; the model
improves on that to 3.85, which is the real signal that it's learning
something — it's not that the task is trivially easy, it's that the
dominant feature is genuinely very informative and the model correctly
leans on it.

---

## Data quality & honesty

**Q: Why exclude two of the thirty lots from training?**

`NIA North` and `BHMBRTARC01` have 162 and 88 raw readings respectively,
versus roughly 1,300+ for every other lot — likely lots that joined the
data collection late or had a sensor/reporting issue. With that little
history, lag and rolling features computed for those lots would mostly
reflect noise rather than a real pattern, and including them would make the
aggregate evaluation metrics across "all lots" less meaningful without
adding real predictive value. They're still loaded into the database and
shown on the discovery map (so the app doesn't silently drop real lots from
the user-facing product) — they just fall back to the historical-average
heuristic for forecasts instead of a trained-model prediction, and that
fallback is labelled in the API response (`source: "heuristic_fallback"`),
never presented as if it were a model output.

**Q: The map shows real Birmingham car parks at specific coordinates — are
those accurate?**

No, and the README says so directly. The source dataset has no
latitude/longitude at all, only a code, capacity, occupancy, and timestamp.
The coordinates used here place each real lot in a plausible Birmingham
district based on its name/code (e.g. lots named after Broad Street,
Brindleyplace, the Bullring), spread out for a believable map demo — they
aren't verified real-world coordinates for those specific NCP facilities.
Being upfront about that distinction (real occupancy data, approximate
locations) seemed more defensible than implying false precision.

---

## Frontend

**Q: Why Leaflet + OpenStreetMap instead of Google Maps?**

No API key/billing setup needed, which matters for a project other people
need to actually clone and run — Google Maps requires a billing-enabled API
key even for free-tier usage. Leaflet with OpenStreetMap tiles gives the
same core interactive-map experience (pan, zoom, markers, popups) with zero
setup friction.

**Q: How does the frontend handle a user who denies location access?**

`useGeolocation` falls back to a fixed central-Birmingham coordinate after
either an explicit denial or an 8-second timeout, and the Discovery page
shows a visible banner explaining that fallback is active. This felt
important: a blank or broken map when permission is denied would make the
app look unfinished, and silently using a fallback without telling the user
would be confusing when the results don't match their actual location.

---

## What you'd do differently / next steps

Worth having a couple of honest, considered answers ready — panels often
ask this specifically to see if you understand the trade-offs you made:

- Hyperparameter tuning was deliberately skipped (reasonable defaults
  instead) — a grid/Bayesian search over `max_depth`, `learning_rate`, and
  `n_estimators` would likely squeeze out a meaningful improvement,
  especially at the 6h horizon where R² is lowest.
- The "is_peak" definition (top quartile per lot) is simple and explainable
  but coarse — a proper time-series decomposition (trend/seasonality/
  residual) would give a more principled definition of "unusually busy."
- Real geocoding for the 30 historical lots, if pursued further, would
  remove the one disclosed approximation in the project.
