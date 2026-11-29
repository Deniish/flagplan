import { useMemo } from 'react'
import { IconDrift, IconArrowRight, IconCheckCircle } from './Icons'
import {
  resolveLiveFlagStatus,
  getOverridesSignature,
  getLiveStatusBadgeClass,
} from '../utils/flagStatus'

export default function DriftView({ overview, onPlanSync }) {
  const environments = useMemo(() => overview?.environments || [], [overview?.environments])
  const features = useMemo(() => overview?.features || [], [overview?.features])
  const envStates = useMemo(() => overview?.envFeatureStates || {}, [overview?.envFeatureStates])
  const envSegmentOverrides = useMemo(
    () => overview?.envSegmentOverrides || {},
    [overview?.envSegmentOverrides],
  )

  const sourceEnv = environments[1] || environments[0] // e.g. Development
  const targetEnv = environments[0] // e.g. Production

  const driftedItems = useMemo(() => {
    if (!sourceEnv || !targetEnv || sourceEnv.api_key === targetEnv.api_key) return []
    const srcStates = envStates[sourceEnv.api_key] || []
    const tgtStates = envStates[targetEnv.api_key] || []
    const srcOvMap = envSegmentOverrides[sourceEnv.api_key] || {}
    const tgtOvMap = envSegmentOverrides[targetEnv.api_key] || {}

    const list = []
    for (const feat of features) {
      const s = srcStates.find((x) => x.feature === feat.id && !x.feature_segment)
      const t = tgtStates.find((x) => x.feature === feat.id && !x.feature_segment)
      const sOv = srcOvMap[feat.id] || []
      const tOv = tgtOvMap[feat.id] || []
      const sourceInfo = resolveLiveFlagStatus({ envState: s, segmentOverrides: sOv })
      const targetInfo = resolveLiveFlagStatus({ envState: t, segmentOverrides: tOv })
      const sVal = s?.feature_state_value ?? null
      const tVal = t?.feature_state_value ?? null

      if (
        sourceInfo.status !== targetInfo.status ||
        getOverridesSignature(sOv) !== getOverridesSignature(tOv) ||
        JSON.stringify(sVal) !== JSON.stringify(tVal)
      ) {
        list.push({
          feature: feat,
          sourceEnabled: sourceInfo.defaultEnabled,
          targetEnabled: targetInfo.defaultEnabled,
          sourceStatus: sourceInfo,
          targetStatus: targetInfo,
          sourceVal: sVal,
          targetVal: tVal,
        })
      }
    }
    return list
  }, [features, envStates, envSegmentOverrides, sourceEnv, targetEnv])

  return (
    <div className="space-y-4" aria-live="polite">
      <div className="mac-panel flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-panel-subtle)] text-[var(--accent)]">
            <IconDrift className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              Environment drift
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Compare live flag states between{' '}
              <span className="font-medium text-[var(--text-primary)]">{sourceEnv?.name || 'Source'}</span>{' '}
              and{' '}
              <span className="font-medium text-[var(--text-primary)]">{targetEnv?.name || 'Target'}</span>.
            </p>
          </div>
        </div>

        <span className="rounded-full bg-[var(--bg-panel-subtle)] px-3 py-1 text-[12px] font-medium tabular-nums text-[var(--text-secondary)]">
          {driftedItems.length} {driftedItems.length === 1 ? 'flag differs' : 'flags differ'}
        </span>
      </div>

      <div className="mac-panel p-5">
        {environments.length < 2 ? (
          <div className="py-10 text-center text-[13px] text-[var(--text-tertiary)]">
            At least two environments are required to detect drift.
          </div>
        ) : driftedItems.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#30d158]/15 text-[var(--sem-on-text)]">
              <IconCheckCircle className="h-5 w-5" />
            </div>
            <p className="mt-3 text-[14px] font-semibold text-[var(--text-primary)]">
              Environments are in sync
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              All {features.length} flags share identical enabled states across {sourceEnv.name} and{' '}
              {targetEnv.name}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {driftedItems.map((item) => (
              <div
                key={item.feature.id}
                className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="font-mono text-[13px] font-semibold text-[var(--text-primary)]">
                    {item.feature.name}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <span>{sourceEnv.name}:</span>
                      <span
                        title={item.sourceStatus.detail}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getLiveStatusBadgeClass(
                          item.sourceStatus.status,
                        )}`}
                      >
                        {item.sourceStatus.shortLabel}
                      </span>
                    </span>
                    <IconArrowRight className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                    <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <span>{targetEnv.name}:</span>
                      <span
                        title={item.targetStatus.detail}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getLiveStatusBadgeClass(
                          item.targetStatus.status,
                        )}`}
                      >
                        {item.targetStatus.shortLabel}
                      </span>
                    </span>
                  </div>
                  {(item.sourceStatus.status === 'PARTIAL' || item.targetStatus.status === 'PARTIAL') && (
                    <div className="mt-1 font-mono text-[11px] text-[var(--text-tertiary)]">
                      {item.targetStatus.status === 'PARTIAL'
                        ? `${targetEnv.name}: ${item.targetStatus.detail}`
                        : `${sourceEnv.name}: ${item.sourceStatus.detail}`}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onPlanSync({
                      envApiKey: targetEnv.api_key,
                      featureId: item.feature.id,
                      targetEnabled: item.sourceStatus.status === 'ON' || item.sourceEnabled,
                    })
                  }
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <span>Plan a sync</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
