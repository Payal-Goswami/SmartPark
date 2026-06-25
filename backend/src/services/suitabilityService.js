/**
 * Suitability scoring service.
 *
 * Implements the weighting rules from the product spec:
 *
 *   Best Overall : 40% distance, 30% cost, 30% availability
 *   Cheapest     : 20% distance, 60% cost, 20% availability
 *   Closest      : 60% distance, 20% cost, 20% availability
 *   Availability : 20% distance, 20% cost, 60% availability
 *
 * Each raw factor (distance, cost, availability) is normalized to a
 * 0-1 "goodness" score within the current result set before weighting,
 * so the score is always relative to what's actually nearby rather
 * than an arbitrary fixed scale (a 10-minute walk means something
 * different in central London vs a suburb with no alternative).
 */

const WEIGHTS_BY_SORT = {
  best: { distance: 0.4, cost: 0.3, availability: 0.3 },
  cheapest: { distance: 0.2, cost: 0.6, availability: 0.2 },
  closest: { distance: 0.6, cost: 0.2, availability: 0.2 },
  availability: { distance: 0.2, cost: 0.2, availability: 0.6 },
};

// Accessibility mode keeps the same named weight sets but the caller
// re-biases distance further by shrinking the "max useful distance"
// used for normalization — closer becomes disproportionately better,
// modelling that every extra metre matters more for accessibility needs.
const ACCESSIBILITY_DISTANCE_CAP_METERS = 400; // beyond this, walking-distance "goodness" bottoms out fast
const STANDARD_DISTANCE_CAP_METERS = 2000;

function normalize(value, min, max) {
  if (max === min) return 1; // avoid divide-by-zero when every lot is identical
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/**
 * Computes a 0-100 suitability score for each lot in the list and
 * returns the list sorted descending by that score.
 *
 * @param {Array} lots - lots with distance_meters, hourly_rate, latest_occupancy_pct (nullable)
 * @param {string} sortBy - 'best' | 'cheapest' | 'closest' | 'availability'
 * @param {string} mode - 'standard' | 'accessibility'
 */
function scoreAndRankLots(lots, sortBy = 'best', mode = 'standard') {
  const weights = WEIGHTS_BY_SORT[sortBy] || WEIGHTS_BY_SORT.best;
  const distanceCap = mode === 'accessibility' ? ACCESSIBILITY_DISTANCE_CAP_METERS : STANDARD_DISTANCE_CAP_METERS;

  const costs = lots.map((l) => Number(l.hourly_rate));
  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);

  return lots
    .map((lot) => {
      const distanceMeters = Number(lot.distance_meters);
      const hourlyRate = Number(lot.hourly_rate);

      // Availability: fall back to a neutral 50% if we have no recent
      // occupancy reading yet (new lot / no data loaded for it).
      const occupancyPct = lot.latest_occupancy_pct !== null && lot.latest_occupancy_pct !== undefined
        ? Number(lot.latest_occupancy_pct)
        : 50;
      const availabilityPct = 100 - occupancyPct;

      // Distance: closer = higher score. Cap distance so anything
      // beyond the cap is treated as "equally far" rather than
      // dragging the normalization range out for one distant outlier.
      const cappedDistance = Math.min(distanceMeters, distanceCap);
      const distanceScore = 1 - normalize(cappedDistance, 0, distanceCap);

      // Cost: cheaper = higher score, normalized against the actual
      // spread of prices in this result set.
      const costScore = 1 - normalize(hourlyRate, minCost, maxCost);

      // Availability: more free spots = higher score.
      const availabilityScore = normalize(availabilityPct, 0, 100);

      const weightedScore =
        distanceScore * weights.distance +
        costScore * weights.cost +
        availabilityScore * weights.availability;

      return {
        ...lot,
        availability_pct: Math.round(availabilityPct * 100) / 100,
        suitability_score: Math.round(weightedScore * 100),
        score_breakdown: {
          distance: Math.round(distanceScore * 100),
          cost: Math.round(costScore * 100),
          availability: Math.round(availabilityScore * 100),
        },
      };
    })
    .sort((a, b) => b.suitability_score - a.suitability_score);
}

module.exports = { scoreAndRankLots, WEIGHTS_BY_SORT };
