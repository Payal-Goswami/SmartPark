import { useCallback, useEffect, useState } from 'react';
import { fetchNearbyLots } from '../services/parkingLotService';

export default function useNearbyLots({ location, radius = 3000, sortBy = 'best', mode = 'standard' }) {
  const [lots, setLots] = useState([]);
  const [coverage, setCoverage] = useState({ hasData: true, discoveryAttempted: false, cityName: null });
  const [isLoading, setIsLoading] = useState(false);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!location) return;

    setIsLoading(true);
    setError(null);

    const discoveryTimer = setTimeout(() => setIsDiscovering(true), 1200);

    try {
      const result = await fetchNearbyLots({ lat: location.lat, lng: location.lng, radius, sortBy, mode });
      setLots(result.lots);
      setCoverage(result.coverage || { hasData: result.lots.length > 0, discoveryAttempted: false, cityName: null });
    } catch (err) {
      setError(err.message);
      setLots([]);
    } finally {
      clearTimeout(discoveryTimer);
      setIsDiscovering(false);
      setIsLoading(false);
    }
  }, [location, radius, sortBy, mode]);

  useEffect(() => {
    load();
  }, [load]);

  return { lots, coverage, isLoading, isDiscovering, error, refetch: load };
}
