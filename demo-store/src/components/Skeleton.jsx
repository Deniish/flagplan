export function Skeleton({ className = '' }) {
  return <div className={`skeleton-shimmer rounded-lg ${className}`} aria-hidden="true" />
}

export function ProductCardSkeleton() {
  return (
    <div className="atelier-card flex flex-col justify-between p-5" aria-hidden="true">
      <div>
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-3.5 w-14" />
        </div>
        <Skeleton className="mt-4 h-44 w-full rounded-2xl" />
        <div className="mt-4 flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-4 w-14" />
        </div>
        <Skeleton className="mt-2 h-3.5 w-4/5" />
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>
    </div>
  )
}
