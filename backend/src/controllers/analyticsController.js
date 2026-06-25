const analyticsService = require('../services/analyticsService');

async function getPeakHours(req, res) {
  const { id } = req.params;
  const analytics = await analyticsService.getPeakHourAnalytics(id);
  res.status(200).json(analytics);
}

module.exports = { getPeakHours };
