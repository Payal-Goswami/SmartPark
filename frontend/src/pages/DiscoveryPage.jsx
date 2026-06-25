import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import useGeolocation from '../hooks/useGeolocation';
import useNearbyLots from '../hooks/useNearbyLots';
import { useFilters } from '../context/FilterContext';
import FilterBar from '../components/filters/FilterBar';
import DestinationSearch from '../components/filters/DestinationSearch';
import ParkingLotList from '../components/parking/ParkingLotList';
import DiscoveryMap from '../components/map/DiscoveryMap';
import MobileBottomSheet from '../components/layout/MobileBottomSheet';

export default function DiscoveryPage() {
  const { location: gpsLocation, usingFallback } = useGeolocation();
  const { sortBy, mode, radius } = useFilters();
  const [destination, setDestination] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const searchInputRef = useRef(null);

  const activeLocation = destination || gpsLocation;
  const { lots, coverage, isLoading, isDiscovering, error, refetch } = useNearbyLots({
    location: activeLocation,
    radius,
    sortBy,
    mode,
  });

  function handleSelectDestination(place) {
    setDestination({ lat: place.lat, lng: place.lng, label: place.label });
  }

  function handleUseCurrentLocation() {
    setDestination(null);
  }

  const resultsSummary = !activeLocation
    ? ' '
    : isLoading
    ? 'Searching…'
    : `${lots.length} parking lot${lots.length === 1 ? '' : 's'} nearby`;

  const listContent = !activeLocation ? (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-primary-200 bg-white px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-primary-900">Search a destination to get started</h3>
      <p className="mt-1.5 text-sm text-primary-500">
        Try a mall, railway station, airport, college, or any address — or allow location access above.
      </p>
    </div>
  ) : (
    <ParkingLotList
      lots={lots}
      isLoading={isLoading}
      error={error}
      onRetry={refetch}
      activeId={activeId}
      onHoverLot={setActiveId}
      onSearchAnotherPlace={() => searchInputRef.current?.focus()}
    />
  );

  return (
    <div className="relative flex h-[calc(100vh-64px)] flex-col overflow-hidden">
      <div className="z-20 border-b border-primary-100 bg-white px-4 py-3 sm:px-6">
        <DestinationSearch
          inputRef={searchInputRef}
          onSelectDestination={handleSelectDestination}
          onUseCurrentLocation={handleUseCurrentLocation}
          activeLabel={destination ? destination.label : null}
        />
      </div>

      <div className="z-20">
        <FilterBar />
      </div>

      {!destination && usingFallback && (
        <div className="z-20 border-b border-primary-100 bg-amber-50 px-4 py-2 text-center text-xs text-warning sm:px-6">
          Couldn't access your location — search a destination above, or enable location access to see what's near you.
        </div>
      )}

      {isDiscovering && (
        <div className="z-20 border-b border-primary-100 bg-accent-50 px-4 py-2 text-center text-xs text-accent-700 sm:px-6">
          Checking OpenStreetMap for parking near this area for the first time — this can take a few seconds.
        </div>
      )}

      <div className="relative flex flex-1 overflow-hidden">
        <motion.aside
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25 }}
          className="hidden w-full max-w-md overflow-y-auto border-r border-primary-100 bg-surface p-4 sm:p-6 lg:block"
        >
          <p className="mb-3 text-xs font-medium text-primary-400">{resultsSummary}</p>
          {listContent}
        </motion.aside>

        <div className="flex-1">
          <DiscoveryMap
            userLocation={activeLocation}
            isDestination={Boolean(destination)}
            lots={lots}
            activeId={activeId}
            onMarkerHover={setActiveId}
          />
        </div>
      </div>

      <MobileBottomSheet
        isMapFullscreen={isMapFullscreen}
        onToggleMapFullscreen={() => setIsMapFullscreen((v) => !v)}
        headerContent={<p className="truncate text-xs font-medium text-primary-400">{resultsSummary}</p>}
      >
        {listContent}
      </MobileBottomSheet>
    </div>
  );
}
