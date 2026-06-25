/**
 * Skeleton loaders — shown while data is in flight, shaped to match
 * the actual content (a lot card skeleton, not a generic spinner) so
 * the layout doesn't jump when real data arrives.
 */

export function LotCardSkeleton() {
  return (
    <div className="animate-pulse rounded-card border border-primary-100 bg-white p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/5 rounded bg-primary-100" />
          <div className="h-3 w-2/5 rounded bg-primary-100" />
        </div>
        <div className="h-8 w-12 rounded bg-primary-100" />
      </div>
      <div className="mt-4 flex gap-2">
        <div className="h-5 w-16 rounded-full bg-primary-100" />
        <div className="h-5 w-20 rounded-full bg-primary-100" />
        <div className="h-5 w-14 rounded-full bg-primary-100" />
      </div>
    </div>
  );
}

export function LotListSkeleton({ count = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <LotCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="animate-pulse rounded-card border border-primary-100 bg-white p-4">
      <div className="mb-4 h-4 w-1/3 rounded bg-primary-100" />
      <div className="h-48 rounded bg-primary-50" />
    </div>
  );
}
