import { useState } from 'react';
import Button from '../common/Button';
import { fetchTimeTravelForecast } from '../../services/parkingLotService';
import { availabilityColor, availabilityLabel } from '../../utils/formatters';

function defaultDateTimeValue() {
  // Defaults to "right now, rounded to next half hour" so the picker
  // starts somewhere useful rather than empty.
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TimeTravelQuery({ lotId }) {
  const [dateTime, setDateTime] = useState(defaultDateTimeValue());
  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleQuery() {
    setIsLoading(true);
    setError(null);
    try {
      const forecast = await fetchTimeTravelForecast(lotId, new Date(dateTime).toISOString());
      setResult(forecast);
    } catch (err) {
      setError(err.message);
      setResult(null);
    } finally {
      setIsLoading(false);
    }
  }

  const availabilityPct = result ? 100 - result.predictedOccupancyPct : null;

  return (
    <div className="rounded-card border border-primary-100 bg-white p-4">
      <h3 className="text-sm font-semibold text-primary-900">Time travel query</h3>
      <p className="mt-0.5 text-xs text-primary-500">Pick a date and time to see predicted occupancy.</p>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="datetime-local"
          value={dateTime}
          onChange={(e) => setDateTime(e.target.value)}
          className="flex-1 rounded-lg border border-primary-200 px-3 py-2 text-sm text-primary-900 focus-visible:outline-2 focus-visible:outline-accent"
        />
        <Button onClick={handleQuery} disabled={isLoading}>
          {isLoading ? 'Predicting…' : 'Predict'}
        </Button>
      </div>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      {result && !error && (
        <div className="mt-4 rounded-lg bg-primary-50 p-3">
          <div className="flex items-baseline justify-between">
            <span className={`text-2xl font-bold ${availabilityColor(availabilityPct)}`}>
              {Math.round(availabilityPct)}%
            </span>
            <span className="text-xs text-primary-400">available spots</span>
          </div>
          <p className={`mt-1 text-xs font-medium ${availabilityColor(availabilityPct)}`}>
            {availabilityLabel(availabilityPct)} · {result.predictedAvailableSpots} spots predicted free
          </p>
          {result.source === 'heuristic_fallback' && (
            <p className="mt-2 text-[11px] text-primary-400">
              Based on historical averages for this day and time — the trained model hasn't generated a forecast
              for this exact slot yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
