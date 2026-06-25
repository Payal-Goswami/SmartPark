import { useEffect, useRef, useState } from 'react';
import { searchPlaces } from '../../services/placesService';

const DEBOUNCE_MS = 400;

export default function DestinationSearch({ onSelectDestination, onUseCurrentLocation, activeLabel, inputRef }) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const debounceRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleChange(event) {
    const value = event.target.value;
    setQuery(value);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (value.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const result = await searchPlaces(value.trim());
        setSuggestions(result.results || []);
        setIsOpen(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, DEBOUNCE_MS);
  }

  function handleSelect(place) {
    setQuery(place.displayName.split(',').slice(0, 2).join(','));
    setIsOpen(false);
    setSuggestions([]);
    onSelectDestination({ lat: place.latitude, lng: place.longitude, label: place.displayName });
  }

  function handleUseCurrentLocation() {
    setQuery('');
    setIsOpen(false);
    setSuggestions([]);
    onUseCurrentLocation();
  }

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="flex items-center gap-2 rounded-lg border border-primary-200 bg-white px-3 py-2.5 focus-within:border-accent">
        <SearchIcon />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleChange}
          onFocus={() => suggestions.length > 0 && setIsOpen(true)}
          placeholder="Search a mall, station, airport, college, address…"
          className="flex-1 text-sm text-primary-900 placeholder:text-primary-400 focus:outline-none"
        />
        {isSearching && <span className="text-xs text-primary-400">Searching…</span>}
      </div>

      {activeLabel && !isOpen && (
        <p className="mt-1 truncate px-1 text-xs text-primary-500">
          Showing parking near <span className="font-medium text-primary-700">{activeLabel}</span>
        </p>
      )}

      {isOpen && (
        <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-lg border border-primary-100 bg-white shadow-popover">
          <button
            onClick={handleUseCurrentLocation}
            className="flex w-full items-center gap-2 border-b border-primary-50 px-3 py-2.5 text-left text-sm text-accent hover:bg-primary-50"
          >
            <LocationIcon />
            Use my current location
          </button>

          {suggestions.length === 0 && !isSearching && (
            <p className="px-3 py-3 text-sm text-primary-400">No places matched that search.</p>
          )}

          {suggestions.map((place) => (
            <button
              key={place.placeId}
              onClick={() => handleSelect(place)}
              className="flex w-full flex-col items-start gap-0.5 px-3 py-2.5 text-left hover:bg-primary-50"
            >
              <span className="text-sm font-medium text-primary-900">{place.displayName.split(',')[0]}</span>
              <span className="truncate text-xs text-primary-500">{place.displayName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 text-primary-400">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
      <path d="M21 21l-4.3-4.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
      <path
        d="M12 21s7-7.58 7-12a7 7 0 1 0-14 0c0 4.42 7 12 7 12Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="12" cy="9" r="2.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
