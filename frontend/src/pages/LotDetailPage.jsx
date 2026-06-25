import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  fetchLotDetail,
  fetchPeakHourAnalytics,
  fetchForecast,
} from '../services/parkingLotService';
import { saveLot, unsaveLot, fetchSavedLots } from '../services/favoritesService';
import Badge from '../components/common/Badge';
import ErrorState from '../components/common/ErrorState';
import { ChartSkeleton } from '../components/common/Skeleton';
import PeakHourChart from '../components/analytics/PeakHourChart';
import ForecastHorizonCards from '../components/forecast/ForecastHorizonCards';
import TimeTravelQuery from '../components/forecast/TimeTravelQuery';
import NavigateButton from '../components/parking/NavigateButton';
import {
  formatCurrency,
  formatParkingType,
  availabilityColor,
  availabilityLabel,
  formatRelativeTime,
} from '../utils/formatters';

export default function LotDetailPage() {
  const { id } = useParams();

  const [lot, setLot] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [forecasts, setForecasts] = useState({});
  const [selectedHorizon, setSelectedHorizon] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSavingFavorite, setIsSavingFavorite] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const [lotData, analyticsData, forecast1h, forecast6h, forecast24h, savedLots] = await Promise.all([
          fetchLotDetail(id),
          fetchPeakHourAnalytics(id),
          fetchForecast(id, 1),
          fetchForecast(id, 6),
          fetchForecast(id, 24),
          fetchSavedLots().catch(() => []),
        ]);

        if (!isMounted) return;
        setLot(lotData);
        setAnalytics(analyticsData);
        setForecasts({ 1: forecast1h, 6: forecast6h, 24: forecast24h });
        setIsSaved(savedLots.some((saved) => saved.id === id));
      } catch (err) {
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    load();
    return () => {
      isMounted = false;
    };
  }, [id]);

  async function handleToggleFavorite() {
    setIsSavingFavorite(true);
    try {
      if (isSaved) {
        await unsaveLot(id);
        setIsSaved(false);
      } else {
        await saveLot(id);
        setIsSaved(true);
      }
    } catch {
      // favoriting is a non-critical nice-to-have; failing silently here beats blocking the page with an error banner
    } finally {
      setIsSavingFavorite(false);
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <ErrorState message={error} />
      </div>
    );
  }

  if (isLoading || !lot) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="h-8 w-2/3 animate-pulse rounded bg-primary-100" />
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
    );
  }

  const availabilityPct = lot.currentOccupancy ? 100 - lot.currentOccupancy.occupancyPct : null;
  const isAssumedLot = lot.dataSource === 'osm_estimated';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-3xl px-4 py-6 sm:px-6"
    >
      <Link to="/" className="text-xs font-medium text-primary-400 hover:text-primary-700">
        ← Back to discovery
      </Link>

      <div className="mt-3 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-primary-900">{lot.name}</h1>
          <p className="mt-1 text-sm text-primary-500">{lot.address}</p>
        </div>
        {availabilityPct != null && (
          <div className="shrink-0 text-right">
            <p className={`text-2xl font-bold ${availabilityColor(availabilityPct)}`}>{Math.round(availabilityPct)}%</p>
            <p className="text-xs text-primary-400">available now</p>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge variant="neutral">{formatParkingType(lot.parkingType)}</Badge>
        <Badge variant="neutral">{formatCurrency(lot.hourlyRate, lot.currency)}</Badge>
        <Badge variant="neutral">{lot.capacity} spaces</Badge>
        {lot.isSynthetic && <Badge variant="accent">Demo lot</Badge>}
        {isAssumedLot && <Badge variant="warning">Newly discovered · estimated data</Badge>}
      </div>

      {isAssumedLot && (
        <p className="mt-2 text-xs text-primary-500">
          This lot doesn't have a usage history yet. Capacity, pricing, and occupancy patterns shown here are
          estimates based on similar parking facilities, not real measurements.
        </p>
      )}

      {availabilityPct != null && (
        <p className={`mt-3 text-sm font-medium ${availabilityColor(availabilityPct)}`}>
          {availabilityLabel(availabilityPct)} · updated {formatRelativeTime(lot.currentOccupancy.recordedAt)}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <NavigateButton latitude={lot.location.latitude} longitude={lot.location.longitude} className="flex-1" />
        <button
          onClick={handleToggleFavorite}
          disabled={isSavingFavorite}
          className={`flex items-center justify-center rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
            isSaved ? 'border-accent bg-accent-50 text-accent-700' : 'border-primary-200 text-primary-600 hover:bg-primary-50'
          }`}
        >
          {isSaved ? '★ Saved' : '☆ Save'}
        </button>
      </div>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold text-primary-900">Occupancy forecast</h2>
        <ForecastHorizonCards
          forecasts={forecasts}
          selectedHorizon={selectedHorizon}
          onSelect={setSelectedHorizon}
          isLoading={isLoading}
        />
      </section>

      <section className="mt-6">
        <TimeTravelQuery lotId={id} />
      </section>

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-primary-900">Popular times</h2>
          {analytics?.lastUpdated && (
            <span className="text-xs text-primary-400">
              {analytics.isAssumed ? 'Estimated' : 'Updated'} {formatRelativeTime(analytics.lastUpdated)}
            </span>
          )}
        </div>
        <PeakHourChart analytics={analytics} />
      </section>
    </motion.div>
  );
}
