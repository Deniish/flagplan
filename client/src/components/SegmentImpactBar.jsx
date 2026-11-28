import { Skeleton } from './Skeleton'

export default function SegmentImpactBar({
  segmentImpact = [],
  isLoading = false,
  embedded = false,
}) {
  const skeletonRows = segmentImpact.length > 0 ? segmentImpact.length : 4

  const body = (
    <div
      className={
        embedded
          ? 'flex h-full min-h-0 flex-1 flex-col justify-between gap-3.5'
          : 'mt-3.5 space-y-3.5'
      }
      aria-busy={isLoading}
    >
        {isLoading || segmentImpact.length === 0 ? (
          Array.from({ length: skeletonRows }, (_, idx) => (
            <div key={idx} className="text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Skeleton className="h-[18px] w-28 rounded-md" />
                  <Skeleton className="h-[14px] w-10 rounded-md" />
                </div>
                <Skeleton className="h-[18px] w-9 rounded-md" />
              </div>
              <Skeleton className="mt-1.5 h-1.5 w-full rounded-full" />
            </div>
          ))
        ) : (
          segmentImpact.map((seg) => {
            const barColor =
              seg.percentage > 70
                ? 'bg-[var(--sem-off)]'
                : seg.percentage > 30
                  ? 'bg-[var(--sem-hold)]'
                  : 'bg-[var(--accent)]'

            return (
              <div key={seg.id} className="text-[13px]">
                <div className="flex items-center justify-between tabular-nums">
                  <div className="min-w-0 truncate pr-2">
                    <span className="font-mono text-[12px] font-medium text-[var(--text-primary)]">
                      {seg.name}
                    </span>
                    <span className="ml-1.5 text-[11px] text-[var(--text-tertiary)]">
                      {seg.affected}/{seg.totalUsers}
                    </span>
                  </div>
                  <span className="font-mono text-[12px] font-semibold text-[var(--text-secondary)]">
                    {seg.percentage}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel-subtle)]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ease-out ${barColor}`}
                    style={{ width: `${seg.percentage}%` }}
                  />
                </div>
              </div>
            )
          })
        )}
      </div>
  )

  if (embedded) return body

  return (
    <div className="mac-panel p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
          Segment breakdown
        </h3>
        <span className="text-[12px] text-[var(--text-tertiary)]">Share affected</span>
      </div>
      {body}
    </div>
  )
}
