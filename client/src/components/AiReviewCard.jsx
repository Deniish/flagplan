import { Skeleton } from './Skeleton'
import { IconAlert, IconShield, IconCheck, IconCopy, IconLadder } from './Icons'

function parsePhasePercent(targetText, idx, total) {
  const match = String(targetText || '').match(/(\d+)\s*%/)
  if (match) return Math.min(100, Math.max(1, parseInt(match[1], 10)))
  if (idx === total - 1) return 100
  return idx === 0 ? 5 : 25
}

export default function AiReviewCard({
  aiReview,
  isLoading = false,
  applyDisabledReason = '',
  onOpenApplyModal,
  onCopyMarkdown,
  onPreviewPhase,
  rolloutPercentage = 100,
  approvedPhases = {},
  onTogglePhaseApproval,
  isApplying,
  embedded = false,
}) {
  const {
    riskLevel = 'LOW',
    riskScore = 20,
    verdictTitle = 'Low blast radius',
    executiveVerdict = 'Change is within safe operating parameters.',
    hazards = [],
    recommendedPhases = [],
    safeModeReason = 'Review the simulated blast radius before updating Flagsmith.',
    aiSource = 'fallback',
  } = aiReview || {}

  const isHighRisk = riskLevel === 'HIGH' || riskLevel === 'CRITICAL'
  const isMedRisk = riskLevel === 'MEDIUM'

  const riskTextColor = isHighRisk
    ? 'text-[var(--sem-off-text)]'
    : isMedRisk
      ? 'text-[var(--sem-hold-text)]'
      : 'text-[var(--sem-on-text)]'

  const scoreBarColor = isHighRisk
    ? 'bg-[var(--sem-off)]'
    : isMedRisk
      ? 'bg-[var(--sem-hold)]'
      : 'bg-[var(--sem-on)]'

  return (
    <div
      className={
        embedded ? 'flex h-full min-h-0 flex-1 flex-col justify-between gap-4' : 'mac-panel p-4'
      }
    >
      {!embedded && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              Risk review
            </h3>
            <p className="text-[11px] text-[var(--text-tertiary)]">Pre-flight safety verdict</p>
          </div>

          <div className="flex items-center gap-1.5">
            {isLoading || !aiReview ? (
              <Skeleton className="h-5 w-24 rounded-full" />
            ) : (
              <>
                <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
                </span>
                <span className={`text-[12px] font-semibold tabular-nums ${riskTextColor}`}>
                  {riskLevel} ({riskScore})
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {isLoading || !aiReview ? (
        <div className={`${embedded ? '' : 'mt-3.5 '}space-y-3.5`}>
          <Skeleton className="h-1.5 w-full rounded-full" />
          <div className="space-y-1.5 rounded-xl bg-[var(--bg-panel-subtle)] p-3">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
          <Skeleton className="h-3 w-3/4" />
        </div>
      ) : (
        <div className={`${embedded ? '' : 'mt-3.5 '}space-y-3.5`}>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-panel-subtle)]">
            <div
              className={`h-full rounded-full transition-all duration-300 ease-out ${scoreBarColor}`}
              style={{ width: `${Math.min(100, Math.max(5, riskScore))}%` }}
            />
          </div>

          <div className="rounded-xl bg-[var(--bg-panel-subtle)] p-3">
            <h4 className="text-[13px] font-semibold text-[var(--text-primary)]">
              {verdictTitle}
            </h4>
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
              {executiveVerdict}
            </p>
          </div>

          {hazards.length > 0 && (
            <div>
              <div className="text-[11px] font-medium text-[var(--text-tertiary)]">
                Identified hazards
              </div>
              <ul className="mt-1.5 space-y-1.5">
                {hazards.map((hazard, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-[12px] text-[var(--text-secondary)]"
                  >
                    <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sem-hold)]" />
                    <span>{hazard}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Step 7(f): Interactive Rollout Ladder */}
          {recommendedPhases.length > 0 && (
            <div className="border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-tertiary)]">
                  <IconLadder className="h-3.5 w-3.5" />
                  <span>Rollout ladder</span>
                </div>
                <span className="text-[10px] text-[var(--text-tertiary)]">
                  Approve each phase
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                {recommendedPhases.map((phase, idx) => {
                  const pct = parsePhasePercent(phase.target, idx, recommendedPhases.length)
                  const isChecked = Boolean(approvedPhases[phase.phase])
                  const isPreviewing = rolloutPercentage === pct
                  return (
                    <div
                      key={phase.phase || idx}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                        isPreviewing
                          ? 'border-[var(--accent)] bg-[var(--bg-selected)]'
                          : 'border-[var(--border-hairline)]'
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onTogglePhaseApproval?.(phase.phase)}
                          className="rounded border-[var(--border-strong)]"
                        />
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-[var(--text-primary)]">
                            {phase.phase}. {phase.target}
                          </span>
                          <span className="ml-1.5 text-[11px] text-[var(--text-tertiary)]">
                            ({phase.duration})
                          </span>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => onPreviewPhase?.(pct)}
                        className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                      >
                        {pct}%
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Safe Mode Guardrail & Primary Actions */}
      <div className="mt-auto space-y-2.5 border-t border-[var(--border-hairline)] pt-3.5">
        <div className="flex items-start gap-2 text-[12px] text-[var(--text-secondary)]">
          <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sem-hold)]" />
          <span>
            {applyDisabledReason
              ? applyDisabledReason
              : isLoading
                ? 'Evaluating guardrails…'
                : safeModeReason}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCopyMarkdown}
            disabled={isLoading}
            title="Copy Markdown summary for a PR description"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-45"
          >
            <IconCopy className="h-4 w-4" />
            <span>Copy PR</span>
          </button>

          <button
            type="button"
            onClick={onOpenApplyModal}
            disabled={isApplying || isLoading || Boolean(applyDisabledReason)}
            title={applyDisabledReason || 'Open approval sheet'}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-[14px] font-semibold text-white transition-colors duration-200 hover:bg-[var(--accent-hover)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <IconCheck className="h-4 w-4" />
            Review &amp; approve…
          </button>
        </div>
      </div>
    </div>
  )
}
