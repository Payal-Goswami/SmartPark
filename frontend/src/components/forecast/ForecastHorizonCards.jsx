import { availabilityColor, formatRelativeTime } from '../../utils/formatters';
import ConfidenceBadge from './ConfidenceBadge';

const HORIZONS = [
  { value: 1, label: '1 hour' },
  { value: 6, label: '6 hours' },
  { value: 24, label: '24 hours' },
];

const CONFIDENCE_DOT_COLOR = {
  high: 'bg-success',
  medium: 'bg-warning',
  low: 'bg-danger',
};

export default function ForecastHorizonCards({ forecasts, selectedHorizon, onSelect, isLoading }) {
  const selectedForecast = forecasts[selectedHorizon];

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {HORIZONS.map(({ value, label }) => {
          const forecast = forecasts[value];
          const isSelected = selectedHorizon === value;
          const availabilityPct = forecast ? 100 - forecast.predictedOccupancyPct : null;

          return (
            <button
              key={value}
              onClick={() => onSelect(value)}
              className={`rounded-card border p-3 text-left transition-all ${
                isSelected ? 'border-accent bg-accent-50' : 'border-primary-100 bg-white hover:border-primary-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-primary-500">{label}</p>
                {forecast?.confidence && (
                  <span className={`h-1.5 w-1.5 rounded-full ${CONFIDENCE_DOT_COLOR[forecast.confidence] || 'bg-primary-300'}`} />
                )}
              </div>
              {isLoading || !forecast ? (
                <div className="mt-2 h-6 w-12 animate-pulse rounded bg-primary-100" />
              ) : (
                <p className={`mt-1 text-lg font-bold ${availabilityColor(availabilityPct)}`}>
                  {Math.round(availabilityPct)}%
                </p>
              )}
              <p className="text-[11px] text-primary-400">predicted free</p>
            </button>
          );
        })}
      </div>

      {selectedForecast && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-50 px-3 py-2">
          <ConfidenceBadge confidence={selectedForecast.confidence} confidenceScore={selectedForecast.confidenceScore} />
          <span className="text-xs text-primary-400">
            {selectedForecast.generatedAt
              ? `Forecast generated ${formatRelativeTime(selectedForecast.generatedAt)}`
              : 'Based on historical patterns, no live model run yet'}
          </span>
        </div>
      )}

      {selectedForecast?.note && (
        <p className="mt-2 text-xs text-primary-400">{selectedForecast.note}</p>
      )}
    </div>
  );
}
