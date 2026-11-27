import { Skeleton } from './Skeleton'

export default function SegmentImpactBar({ summary, segmentImpact = [], isLoading = false }) {
  const {
    totalUsers = 1200,
    totalAffected = 0,
    overallPercentage = 0,
    turnedOnCount = 0,
    turnedOffCount = 0,
    unchangedCount = 0,
  } = summary || {}

  return (
    <div className="space-y-4">
      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Total Blast Radius</div>
          {isLoading || !summary ? (
            <div className="mt-2 space-y-2.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-display text-2xl font-bold text-slate-900">
                  {overallPercentage}%
                </span>
                <span className="text-xs text-slate-500">({totalAffected} users)</span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-slate-900 transition-all duration-300"
                  style={{ width: `${overallPercentage}%` }}
                />
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-teal-700">Turning ON</div>
          {isLoading || !summary ? (
            <div className="mt-2 space-y-2.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-display text-2xl font-bold text-teal-600">
                  +{turnedOnCount}
                </span>
                <span className="text-xs text-slate-500">
                  ({totalUsers ? Math.round((turnedOnCount / totalUsers) * 100) : 0}%)
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-teal-600 transition-all duration-300"
                  style={{ width: `${totalUsers ? (turnedOnCount / totalUsers) * 100 : 0}%` }}
                />
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-red-700">Turning OFF</div>
          {isLoading || !summary ? (
            <div className="mt-2 space-y-2.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-display text-2xl font-bold text-red-600">
                  -{turnedOffCount}
                </span>
                <span className="text-xs text-slate-500">
                  ({totalUsers ? Math.round((turnedOffCount / totalUsers) * 100) : 0}%)
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-red-600 transition-all duration-300"
                  style={{ width: `${totalUsers ? (turnedOffCount / totalUsers) * 100 : 0}%` }}
                />
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Unchanged</div>
          {isLoading || !summary ? (
            <div className="mt-2 space-y-2.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-display text-2xl font-bold text-slate-700">
                  {unchangedCount}
                </span>
                <span className="text-xs text-slate-400">
                  ({totalUsers ? Math.round((unchangedCount / totalUsers) * 100) : 0}%)
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-slate-400 transition-all duration-300"
                  style={{ width: `${totalUsers ? (unchangedCount / totalUsers) * 100 : 0}%` }}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Segment Breakdown */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Segment Cohort Penetration
          </h4>
          <span className="text-[11px] text-slate-400">Share of cohort affected</span>
        </div>

        <div className="mt-3.5 space-y-3.5">
          {isLoading || segmentImpact.length === 0 ? (
            [1, 2, 3, 4].map((row) => (
              <div key={row} className="space-y-1.5">
                <div className="flex justify-between">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3.5 w-10" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))
          ) : (
            segmentImpact.map((seg) => (
              <div key={seg.id} className="text-xs">
                <div className="flex items-center justify-between tabular-nums">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium text-slate-800">{seg.name}</span>
                    <span className="text-[11px] text-slate-400">
                      ({seg.affected} of {seg.totalUsers} users)
                    </span>
                  </div>
                  <span
                    className={`font-mono font-semibold ${
                      seg.percentage > 50 ? 'text-red-600' : 'text-slate-700'
                    }`}
                  >
                    {seg.percentage}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-all duration-300 ${
                      seg.percentage > 70
                        ? 'bg-red-600'
                        : seg.percentage > 30
                          ? 'bg-teal-600'
                          : 'bg-slate-700'
                    }`}
                    style={{ width: `${seg.percentage}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
