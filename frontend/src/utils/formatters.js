/**
 * Small, pure formatting helpers — kept here instead of scattered
 * inline so the same number/distance/time always renders identically
 * everywhere it appears.
 */

export function formatDistance(meters) {
  if (meters == null) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatCurrency(amount, currency = 'GBP') {
  if (amount == null) return '—';
  const symbols = { GBP: '£', USD: '$', EUR: '€', INR: '₹' };
  const symbol = symbols[currency] || '';
  return `${symbol}${Number(amount).toFixed(2)}/hr`;
}

export function formatPercentage(value) {
  if (value == null) return '—';
  return `${Math.round(value)}%`;
}

export function formatParkingType(type) {
  const labels = {
    multi_storey: 'Multi-storey',
    underground: 'Underground',
    surface: 'Surface lot',
    street: 'Street parking',
  };
  return labels[type] || type;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'No recent data';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffMins = Math.round(diffMs / 60000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.round(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

export function availabilityColor(availabilityPct) {
  if (availabilityPct == null) return 'text-primary-400';
  if (availabilityPct >= 50) return 'text-success';
  if (availabilityPct >= 20) return 'text-warning';
  return 'text-danger';
}

export function availabilityLabel(availabilityPct) {
  if (availabilityPct == null) return 'Unknown';
  if (availabilityPct >= 50) return 'Good availability';
  if (availabilityPct >= 20) return 'Limited spaces';
  return 'Nearly full';
}

export const DAY_NAMES_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
