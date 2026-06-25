import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchSavedPlaces,
  saveSavedPlace,
  deleteSavedPlace,
  fetchSavedLots,
  unsaveLot,
} from '../services/favoritesService';
import useGeolocation from '../hooks/useGeolocation';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import EmptyState from '../components/common/EmptyState';
import { formatCurrency, formatParkingType } from '../utils/formatters';

const PLACE_LABELS = [
  { value: 'home', title: 'Home' },
  { value: 'office', title: 'Office' },
  { value: 'college', title: 'College' },
];

export default function FavoritesPage() {
  const { location } = useGeolocation();
  const [places, setPlaces] = useState([]);
  const [lots, setLots] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingLabel, setEditingLabel] = useState(null);
  const [nameDraft, setNameDraft] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setIsLoading(true);
    try {
      const [placesData, lotsData] = await Promise.all([fetchSavedPlaces(), fetchSavedLots()]);
      setPlaces(placesData);
      setLots(lotsData);
    } finally {
      setIsLoading(false);
    }
  }

  function placeFor(label) {
    return places.find((p) => p.label === label);
  }

  async function handleSavePlace(label) {
    if (!location) return;
    await saveSavedPlace({ label, name: nameDraft || label, lat: location.lat, lng: location.lng });
    setEditingLabel(null);
    setNameDraft('');
    load();
  }

  async function handleRemovePlace(label) {
    await deleteSavedPlace(label);
    load();
  }

  async function handleRemoveLot(lotId) {
    await unsaveLot(lotId);
    setLots((current) => current.filter((l) => l.id !== lotId));
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-3 px-4 py-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-card bg-primary-100" />
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold text-primary-900">Favorites</h1>

      <section className="mt-6">
        <h2 className="mb-3 text-sm font-semibold text-primary-900">Quick places</h2>
        <div className="grid grid-cols-3 gap-2">
          {PLACE_LABELS.map(({ value, title }) => {
            const saved = placeFor(value);
            const isEditing = editingLabel === value;

            return (
              <div key={value} className="rounded-card border border-primary-100 bg-white p-3">
                <p className="text-xs font-medium text-primary-500">{title}</p>
                {saved ? (
                  <>
                    <p className="mt-1 truncate text-sm font-medium text-primary-900">{saved.name}</p>
                    <button
                      onClick={() => handleRemovePlace(value)}
                      className="mt-2 text-xs text-danger hover:underline"
                    >
                      Remove
                    </button>
                  </>
                ) : isEditing ? (
                  <div className="mt-2 space-y-1.5">
                    <input
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      placeholder={title}
                      className="w-full rounded border border-primary-200 px-2 py-1 text-xs"
                    />
                    <button
                      onClick={() => handleSavePlace(value)}
                      disabled={!location}
                      className="w-full rounded bg-accent py-1 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Save here
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setEditingLabel(value);
                      setNameDraft('');
                    }}
                    className="mt-2 text-xs font-medium text-accent hover:underline"
                  >
                    + Set {title.toLowerCase()}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {!location && <p className="mt-2 text-xs text-primary-400">Enable location access to save a place at your current position.</p>}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-primary-900">Saved parking lots</h2>
        {lots.length === 0 ? (
          <EmptyState
            title="No saved lots yet"
            description="Open any parking lot and tap Save to keep it here for quick access."
          />
        ) : (
          <div className="space-y-3">
            {lots.map((lot) => (
              <div key={lot.id} className="flex items-center justify-between gap-3 rounded-card border border-primary-100 bg-white p-4">
                <Link to={`/lots/${lot.id}`} className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-primary-900">{lot.name}</h3>
                  <p className="mt-0.5 truncate text-xs text-primary-500">{lot.address}</p>
                  <div className="mt-2 flex gap-1.5">
                    <Badge variant="neutral">{formatParkingType(lot.parkingType)}</Badge>
                    <Badge variant="neutral">{formatCurrency(lot.hourlyRate, lot.currency)}</Badge>
                  </div>
                </Link>
                <Button variant="ghost" size="sm" onClick={() => handleRemoveLot(lot.id)}>
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
