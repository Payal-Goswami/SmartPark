const forecastService = require('../services/forecastService');

async function getForecast(req, res) {
  const { id } = req.params;
  const { horizon } = req.query;
  const forecast = await forecastService.getForecastByHorizon(id, horizon);
  res.status(200).json(forecast);
}

async function getTimeTravelForecast(req, res) {
  const { id } = req.params;
  const { targetDateTime } = req.body;
  const forecast = await forecastService.getTimeTravelForecast(id, targetDateTime);
  res.status(200).json(forecast);
}

module.exports = { getForecast, getTimeTravelForecast };
