import { Skeleton } from './Skeleton'
import { IconCpu, IconAlert, IconShield, IconCheck } from './Icons'

export default function AiReviewCard({
  aiReview,
  isLoading = false,
  applyDisabledReason = '',
  onOpenApplyModal,
  isApplying,
}) {
  const {
    riskLevel = 'LOW',
    riskScore = 20,
    verdictTitle = 'Low Blast Radius',
    executiveVerdict = 'Change is within safe operating parameters.',
    hazards = [],
    recommendedPhases = [],
    safeModeReason = 'Safe Mode: Review the simulated blast radius before updating Flagsmith.',
  } = aiReview || {}

  const isHighRisk = riskLevel === 'HIGH' || riskLevel === 'CRITICAL'
  const isMedRisk = riskLevel === 'MEDIUM'

  const badgeColor = isHighRisk
    ? 'bg-red-50 text-red-700 border-red-200'
    : isMedRisk
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-teal-50 text-teal-700 border-teal-200'

  const scoreBarColor = isHighRisk
    ? 'bg-red-600'
    : isMedRisk
      ? 'bg-amber-500'
      : 'bg-teal-600'

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
      {/* Stationary Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <IconCpu className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Release Safety Assessment
            </h3>
            <p className="text-xs text-slate-500">
              Automated pre-flight risk evaluation powered by Gemini
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isLoading || !aiReview ? (
            <Skeleton className="h-6 w-32 rounded-full" />
          ) : (
            <>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {aiReview.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold tabular-nums ${badgeColor}`}
              >
                {riskLevel} RISK ({riskScore}/100)
              </span>
            </>
          )}
        </div>
      </div>

      {/* Dynamic Body with Skeleton State */}
      {isLoading || !aiReview ? (
        <div className="mt-4 space-y-5">
          <div>
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-3.5 w-8" />
            </div>
            <Skeleton className="mt-2 h-2 w-full rounded-full" />
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4 space-y-2">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-4/5" />
          </div>

          <div className="space-y-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
        </div>
      ) : (
        <>
          {/* Risk Score Progress Bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Blast-Radius Hazard Index</span>
              <span className="font-mono font-medium tabular-nums text-slate-700">{riskScore}%</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all duration-500 ${scoreBarColor}`}
                style={{ width: `${Math.min(100, Math.max(5, riskScore))}%` }}
              />
            </div>
          </div>

          {/* Executive Verdict */}
          <div className="mt-4 rounded-lg border border-slate-200/80 bg-slate-50 p-4">
            <h4 className="text-sm font-semibold text-slate-900">{verdictTitle}</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{executiveVerdict}</p>
          </div>

          {/* Operational Hazards */}
          {hazards.length > 0 && (
            <div className="mt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Identified Blast Hazards
              </h4>
              <ul className="mt-2 space-y-1.5">
                {hazards.map((hazard, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                    <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{hazard}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Recommended Phased Rollout Schedule */}
          {recommendedPhases.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recommended Phased Rollout Strategy
              </h4>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {recommendedPhases.map((phase, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-900">
                      <span>Phase {phase.phase}</span>
                      <span className="font-normal text-slate-400">{phase.duration}</span>
                    </div>
                    <div className="mt-1 font-medium text-slate-800">{phase.target}</div>
                    <div className="mt-1 text-[11px] text-slate-500">{phase.metric}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Safe Mode Guardrail & Action Button (Always anchored) */}
      <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-lg border border-amber-200 bg-amber-50/60 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3 text-xs text-amber-950">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-200 bg-white text-amber-600">
            <IconShield className="h-4 w-4" />
          </div>
          <div>
            <span className="font-semibold">Safe Mode Gate Active</span>
            <p className="mt-0.5 text-[11px] text-amber-800">
              {applyDisabledReason
                ? applyDisabledReason
                : isLoading
                  ? 'Evaluating release guardrails...'
                  : safeModeReason}
            </p>
          </div>
        </div>

        <button
          onClick={onOpenApplyModal}
          disabled={isApplying || isLoading || Boolean(applyDisabledReason)}
          title={applyDisabledReason || 'Open approval dialog'}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconCheck className="h-4 w-4" />
          Approve &amp; Apply to Flagsmith
        </button>
      </div>
    </div>
  )
}
