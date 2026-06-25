import { useEffect, useState } from 'react';

export default function useGeolocation() {
  const [location, setLocation] = useState(null);
  const [status, setStatus] = useState('locating'); // 'locating' | 'granted' | 'denied' | 'unsupported'
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setStatus('unsupported');
      return;
    }

    const timeoutId = setTimeout(() => {
      setStatus((current) => (current === 'locating' ? 'denied' : current));
    }, 8000);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        clearTimeout(timeoutId);
        setLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
        setStatus('granted');
      },
      (geoError) => {
        clearTimeout(timeoutId);
        setError(geoError.message);
        setStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );

    return () => clearTimeout(timeoutId);
  }, []);

  return { location, status, error, usingFallback: status === 'denied' || status === 'unsupported' };
}
