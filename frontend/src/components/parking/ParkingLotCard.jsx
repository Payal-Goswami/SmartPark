import { Link } from 'react-router-dom';
import Badge from '../common/Badge';
import {
  formatDistance,
  formatCurrency,
  formatParkingType,
  availabilityColor,
  availabilityLabel,
  formatRelativeTime,
} from '../../utils/formatters';

function buildGoogleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

export default function ParkingLotCard({ lot, isActive, onHover }) {
  function handleNavigateClick(event) {
    event.preventDefault();
    event.stopPropagation();
    window.open(buildGoogleMapsUrl(lot.location.latitude, lot.location.longitude), '_blank', 'noopener,noreferrer');
  }

  const isAssumedData = lot.dataSource === 'osm_estimated';

  return (
    <Link
      to={`/lots/${lot.id}`}
      onMouseEnter={() => onHover?.(lot.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`block rounded-card border bg-white p-4 transition-all duration-150 ${
        isActive ? 'border-accent shadow-card-hover' : 'border-primary-100 hover:border-primary-200 hover:shadow-card'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-primary-900">{lot.name}</h3>
          <p className="mt-0.5 truncate text-xs text-primary-500">{lot.address}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className="text-lg font-bold leading-none text-primary-900">{lot.suitabilityScore}</span>
          <span className="text-[10px] uppercase tracking-wide text-primary-400">match</span>
        </div>
      </div>

      {lot.scoreExplanation?.length > 0 && (
        <p className="mt-1 text-xs text-primary-400">{lot.scoreExplanation.join(' · ')}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Badge variant="neutral">{formatParkingType(lot.parkingType)}</Badge>
        <Badge variant="neutral">{formatDistance(lot.distanceMeters)}</Badge>
        <Badge variant="neutral">{formatCurrency(lot.hourlyRate, lot.currency)}</Badge>
        {isAssumedData && <Badge variant="warning">Estimated data</Badge>}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-primary-50 pt-3">
        <span className={`text-xs font-medium ${availabilityColor(lot.availabilityPct)}`}>
          {availabilityLabel(lot.availabilityPct)} · {lot.availabilityPct != null ? `${Math.round(lot.availabilityPct)}% free` : ''}
        </span>
        <span className="text-xs text-primary-400">{formatRelativeTime(lot.lastUpdated)}</span>
      </div>

      <button
        onClick={handleNavigateClick}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary-50 py-2 text-xs font-semibold text-primary-700 hover:bg-primary-100"
      >
        <NavigateIcon />
        Navigate
      </button>
    </Link>
  );
}

function NavigateIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 11l18-8-8 18-2-8-8-2Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
