function distancePhrase(score) {
  if (score >= 75) return 'short distance';
  if (score >= 45) return 'moderate distance';
  return 'long walk';
}

function costPhrase(score) {
  if (score >= 75) return 'low cost';
  if (score >= 45) return 'moderate cost';
  return 'expensive';
}

function availabilityPhrase(score) {
  if (score >= 75) return 'high availability';
  if (score >= 45) return 'moderate occupancy';
  return 'limited availability';
}

function buildScoreExplanation(breakdown) {
  if (!breakdown) return [];
  return [costPhrase(breakdown.cost), distancePhrase(breakdown.distance), availabilityPhrase(breakdown.availability)];
}

module.exports = { buildScoreExplanation, distancePhrase, costPhrase, availabilityPhrase };
