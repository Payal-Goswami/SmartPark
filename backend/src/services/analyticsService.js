const analyticsRepository = require('../repositories/analyticsRepository');
const parkingLotRepository = require('../repositories/parkingLotRepository');
const { NotFoundError } = require('../utils/errors');

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Shapes hourly_analytics rows into the format the frontend's
 * Google-Maps-style popularity chart expects: one series per day,
 * 24 hourly buckets each, plus a derived peak/low-traffic summary.
 */
async function getPeakHourAnalytics(lotId) {
  const lot = await parkingLotRepository.findById(lotId);
  if (!lot) {
    throw new NotFoundError(`No parking lot found with id ${lotId}`);
  }

  const rows = await analyticsRepository.getHourlyAnalytics(lotId);

  if (rows.length === 0) {
    return {
      lotId,
      hasData: false,
      isAssumed: false,
      lastUpdated: null,
      byDay: [],
      peakHours: [],
      lowTrafficHours: [],
      averageOccupancyPct: null,
    };
  }

  const isAssumed = rows.every((r) => r.sample_count === 0);
  const lastUpdated = rows.reduce((latest, r) => {
    const computedAt = new Date(r.computed_at).getTime();
    return computedAt > latest ? computedAt : latest;
  }, 0);

  // Build a day -> hourly array structure for the chart
  const byDay = DAY_NAMES.map((dayName, dayIndex) => {
    const hours = Array.from({ length: 24 }, (_, hour) => {
      const match = rows.find((r) => r.day_of_week === dayIndex && r.hour_of_day === hour);
      return {
        hour,
        avgOccupancyPct: match ? Number(match.avg_occupancy_pct) : 0,
        isPeak: match ? match.is_peak : false,
        sampleCount: match ? match.sample_count : 0,
      };
    });
    return { day: dayName, dayIndex, hours };
  });

  const peakHours = rows
    .filter((r) => r.is_peak)
    .map((r) => ({ dayOfWeek: r.day_of_week, hour: r.hour_of_day, avgOccupancyPct: Number(r.avg_occupancy_pct) }))
    .sort((a, b) => b.avgOccupancyPct - a.avgOccupancyPct);

  const sortedByOccupancy = [...rows].sort((a, b) => Number(a.avg_occupancy_pct) - Number(b.avg_occupancy_pct));
  const lowTrafficHours = sortedByOccupancy
    .slice(0, 5)
    .map((r) => ({ dayOfWeek: r.day_of_week, hour: r.hour_of_day, avgOccupancyPct: Number(r.avg_occupancy_pct) }));

  const averageOccupancyPct =
    rows.reduce((sum, r) => sum + Number(r.avg_occupancy_pct), 0) / rows.length;

  return {
    lotId,
    hasData: true,
    isAssumed,
    lastUpdated: lastUpdated ? new Date(lastUpdated).toISOString() : null,
    byDay,
    peakHours: peakHours.slice(0, 5),
    lowTrafficHours,
    averageOccupancyPct: Math.round(averageOccupancyPct * 100) / 100,
  };
}

module.exports = { getPeakHourAnalytics };
