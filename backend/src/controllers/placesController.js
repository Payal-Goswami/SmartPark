const geocodeService = require('../services/geocodeService');
const { BadRequestError } = require('../utils/errors');

async function searchPlaces(req, res) {
  const { q, countryCode, limit } = req.query;

  let results;
  try {
    results = await geocodeService.searchPlace(q, { limit, countryCode });
  } catch (err) {
    throw new BadRequestError(`Could not search for "${q}" right now. Try again in a moment.`);
  }

  res.status(200).json({ query: q, results, count: results.length });
}

module.exports = { searchPlaces };
