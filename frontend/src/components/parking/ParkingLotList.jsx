import { LotListSkeleton } from '../common/Skeleton';
import ErrorState from '../common/ErrorState';
import EmptyState from '../common/EmptyState';
import ParkingLotCard from './ParkingLotCard';

export default function ParkingLotList({ lots, isLoading, error, onRetry, activeId, onHoverLot, onSearchAnotherPlace }) {
  if (isLoading) return <LotListSkeleton count={5} />;

  if (error) {
    return <ErrorState message="We couldn't load nearby parking. Check your connection and try again." onRetry={onRetry} />;
  }

  if (lots.length === 0) {
    return (
      <EmptyState
        title="SmartPark does not currently have parking intelligence for this area"
        description="We checked OpenStreetMap for parking nearby and came up empty. Try a different address, or search a larger town or city centre."
        actionLabel="Search another place"
        onAction={onSearchAnotherPlace}
      />
    );
  }

  return (
    <div className="space-y-3">
      {lots.map((lot) => (
        <ParkingLotCard key={lot.id} lot={lot} isActive={activeId === lot.id} onHover={onHoverLot} />
      ))}
    </div>
  );
}
