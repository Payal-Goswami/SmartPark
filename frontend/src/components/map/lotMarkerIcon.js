import L from 'leaflet';

/**
 * Builds a small circular DivIcon colored by availability, instead of
 * using Leaflet's default blue marker pin — keeps the map visually
 * aligned with the rest of the app's palette and gives an at-a-glance
 * availability signal without opening a popup.
 */
export function buildLotIcon(availabilityPct, isActive = false) {
  const color = availabilityColorHex(availabilityPct);
  const size = isActive ? 30 : 22;
  const borderWidth = isActive ? 3 : 2;

  return L.divIcon({
    className: 'smartpark-lot-marker',
    html: `<div style="
      width: ${size}px;
      height: ${size}px;
      background: ${color};
      border: ${borderWidth}px solid white;
      border-radius: 50%;
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.35);
    "></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function buildUserLocationIcon() {
  return L.divIcon({
    className: 'smartpark-user-marker',
    html: `<div style="
      width: 16px;
      height: 16px;
      background: #2563EB;
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.25);
    "></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function availabilityColorHex(availabilityPct) {
  if (availabilityPct == null) return '#94A3B8'; // primary-400, unknown
  if (availabilityPct >= 50) return '#16A34A'; // success
  if (availabilityPct >= 20) return '#D97706'; // warning
  return '#DC2626'; // danger
}
