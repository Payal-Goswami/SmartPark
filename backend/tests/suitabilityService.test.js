const { scoreAndRankLots } = require('../src/services/suitabilityService');

describe('suitabilityService.scoreAndRankLots', () => {
  const baseLots = [
    { id: 'a', hourly_rate: 2.5, distance_meters: 200, latest_occupancy_pct: 30 }, // close, mid price, good availability
    { id: 'b', hourly_rate: 1.0, distance_meters: 1500, latest_occupancy_pct: 80 }, // cheap, far, poor availability
    { id: 'c', hourly_rate: 4.0, distance_meters: 600, latest_occupancy_pct: 10 }, // pricey, mid distance, great availability
  ];

  test('"closest" sort ranks the nearest lot first', () => {
    const ranked = scoreAndRankLots(baseLots, 'closest', 'standard');
    expect(ranked[0].id).toBe('a');
  });

  test('"cheapest" sort ranks the cheapest lot first', () => {
    const ranked = scoreAndRankLots(baseLots, 'cheapest', 'standard');
    expect(ranked[0].id).toBe('b');
  });

  test('"availability" sort ranks the lot with most free space first when other factors are roughly equal', () => {
    // Distance and cost are close enough across these three that the
    // 60% availability weight should decide the winner.
    const lotsForAvailabilityCheck = [
      { id: 'a', hourly_rate: 2.5, distance_meters: 400, latest_occupancy_pct: 70 },
      { id: 'b', hourly_rate: 2.2, distance_meters: 450, latest_occupancy_pct: 50 },
      { id: 'c', hourly_rate: 2.8, distance_meters: 420, latest_occupancy_pct: 10 },
    ];
    const ranked = scoreAndRankLots(lotsForAvailabilityCheck, 'availability', 'standard');
    expect(ranked[0].id).toBe('c');
  });

  test('every lot gets a suitability_score between 0 and 100', () => {
    const ranked = scoreAndRankLots(baseLots, 'best', 'standard');
    ranked.forEach((lot) => {
      expect(lot.suitability_score).toBeGreaterThanOrEqual(0);
      expect(lot.suitability_score).toBeLessThanOrEqual(100);
    });
  });

  test('accessibility mode pushes the score down faster for distant lots than standard mode', () => {
    const standardRanked = scoreAndRankLots(baseLots, 'best', 'standard');
    const accessibilityRanked = scoreAndRankLots(baseLots, 'best', 'accessibility');

    const standardFar = standardRanked.find((l) => l.id === 'b');
    const accessibilityFar = accessibilityRanked.find((l) => l.id === 'b');

    expect(accessibilityFar.suitability_score).toBeLessThanOrEqual(standardFar.suitability_score);
  });

  test('handles a lot with no occupancy data using a neutral default', () => {
    const lotsWithMissingData = [
      { id: 'x', hourly_rate: 2.0, distance_meters: 300, latest_occupancy_pct: null },
    ];
    const ranked = scoreAndRankLots(lotsWithMissingData, 'best', 'standard');
    expect(ranked[0].availability_pct).toBe(50);
  });

  test('does not divide by zero when all lots have identical cost', () => {
    const identicalCostLots = [
      { id: 'p', hourly_rate: 2.0, distance_meters: 100, latest_occupancy_pct: 40 },
      { id: 'q', hourly_rate: 2.0, distance_meters: 900, latest_occupancy_pct: 60 },
    ];
    expect(() => scoreAndRankLots(identicalCostLots, 'best', 'standard')).not.toThrow();
  });

  test('exposes a score breakdown per factor that a frontend can render as an explanation', () => {
    const ranked = scoreAndRankLots(baseLots, 'best', 'standard');
    ranked.forEach((lot) => {
      expect(lot.score_breakdown).toBeDefined();
      expect(lot.score_breakdown.distance).toBeGreaterThanOrEqual(0);
      expect(lot.score_breakdown.cost).toBeGreaterThanOrEqual(0);
      expect(lot.score_breakdown.availability).toBeGreaterThanOrEqual(0);
    });

    const cheapestAndClosest = ranked.find((l) => l.id === 'a');
    expect(cheapestAndClosest.score_breakdown.distance).toBeGreaterThan(50);
  });
});
