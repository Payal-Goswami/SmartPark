import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { buildLotIcon, buildUserLocationIcon } from './lotMarkerIcon';
import { formatDistance, formatCurrency, availabilityLabel } from '../../utils/formatters';

function MapRecenter({ center }) {
  const map = useMap();
  const lastCenteredRef = useRef(null);

  useEffect(() => {
    if (!center) return;
    const key = `${center.lat},${center.lng}`;
    if (lastCenteredRef.current !== key) {
      map.setView([center.lat, center.lng], 14);
      lastCenteredRef.current = key;
    }
  }, [center, map]);

  return null;
}

export default function DiscoveryMap({ userLocation, isDestination, lots, activeId, onMarkerHover }) {
  if (!userLocation) {
    return (
      <div className="flex h-full items-center justify-center bg-primary-50 text-sm text-primary-400">
        Waiting for a location…
      </div>
    );
  }

  return (
    <MapContainer
      center={[userLocation.lat, userLocation.lng]}
      zoom={14}
      className="h-full w-full"
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapRecenter center={userLocation} />

      <Marker position={[userLocation.lat, userLocation.lng]} icon={buildUserLocationIcon()}>
        <Popup>{isDestination ? 'Searched destination' : 'You are here'}</Popup>
      </Marker>

      {lots.map((lot) => (
        <Marker
          key={lot.id}
          position={[lot.location.latitude, lot.location.longitude]}
          icon={buildLotIcon(lot.availabilityPct, activeId === lot.id)}
          eventHandlers={{
            mouseover: () => onMarkerHover?.(lot.id),
            mouseout: () => onMarkerHover?.(null),
          }}
        >
          <Popup>
            <div className="p-1">
              <p className="text-sm font-semibold text-primary-900">{lot.name}</p>
              <p className="mt-0.5 text-xs text-primary-500">
                {formatDistance(lot.distanceMeters)} · {formatCurrency(lot.hourlyRate, lot.currency)}
              </p>
              <p className="mt-1 text-xs font-medium text-primary-700">{availabilityLabel(lot.availabilityPct)}</p>
              <Link to={`/lots/${lot.id}`} className="mt-2 inline-block text-xs font-semibold text-accent hover:underline">
                View details →
              </Link>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
