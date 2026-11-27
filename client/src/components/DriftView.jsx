import { useMemo } from 'react'
import { IconDrift, IconArrowRight, IconCheckCircle } from './Icons'

export default function DriftView({ overview, onPlanSync }) {
  const environments = overview?.environments || []
  const features = overview?.features || []
  const envStates = overview?.envFeatureStates || {}

  const sourceEnv = environments[1] || environments[0] // e.g. Development
  const targetEnv = environments[0] // e.g. Production

  const driftedItems = useMemo(() => {
    if (!sourceEnv || !targetEnv || sourceEnv.api_key === targetEnv.api_key) return []
    const srcStates = envStates[sourceEnv.api_key] || []
    const tgtStates = envStates[targetEnv.api_key] || []

    const list = []
    for (const feat of features) {
      const s = srcStates.find((x) => x.feature === feat.id)
      const t = tgtStates.find((x) => x.feature === feat.id)
      const sEnabled = Boolean(s?.enabled)
      const tEnabled = Boolean(t?.enabled)
      const sVal = s?.feature_state_value ?? null
      const tVal = t?.feature_state_value ?? null

      if (sEnabled !== tEnabled || JSON.stringify(sVal) !== JSON.stringify(tVal)) {
        list.push({
          feature: feat,
          sourceEnabled: sEnabled,
          targetEnabled: tEnabled,
          sourceVal: sVal,
          targetVal: tVal,
        })
      }
    }
    return list
  }, [environments, features, envStates, sourceEnv, targetEnv])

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
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="text-[var(--text-secondary)]">
                      {sourceEnv.name}:{' '}
                      <strong
                        className={
                          item.sourceEnabled
                            ? 'text-[var(--sem-on-text)]'
                            : 'text-[var(--text-primary)]'
                        }
                      >
                        {item.sourceEnabled ? 'ON' : 'OFF'}
                      </strong>
                    </span>
                    <IconArrowRight className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                    <span className="text-[var(--text-secondary)]">
                      {targetEnv.name}:{' '}
                      <strong
                        className={
                          item.targetEnabled
                            ? 'text-[var(--sem-on-text)]'
                            : 'text-[var(--text-primary)]'
                        }
                      >
                        {item.targetEnabled ? 'ON' : 'OFF'}
                      </strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onPlanSync({
                      envApiKey: targetEnv.api_key,
                      featureId: item.feature.id,
                      targetEnabled: item.sourceEnabled,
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
