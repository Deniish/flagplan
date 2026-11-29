import { useState, useEffect, useRef } from 'react'
import { Skeleton } from './Skeleton'
import { WorkspaceColumns } from './WorkspaceLayout'
import { useWorkspaceLayout } from '../hooks/useWorkspaceLayout'
import { IconSearch, IconArrowLeft, IconUser, IconActivity, IconFlag } from './Icons'

const TRACE_PANEL_IDS = ['identities', 'profile', 'explanation', 'evaluations']
const DEFAULT_TRACE_LAYOUT = {
  zones: {
    top: [],
    left: ['identities'],
    right: ['profile', 'explanation', 'evaluations'],
  },
  splitPct: 34,
  heights: {},
}

export default function FlagTraceView({
  selectedUserId,
  selectedEnvKey,
  selectedEnvName,
  syncToken = null,
  onBackToSimulator,
}) {
  const [userId, setUserId] = useState(selectedUserId || 'usr_0001')
  const [identities, setIdentities] = useState([])
  const [isIdentitiesLoading, setIsIdentitiesLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  const [traceData, setTraceData] = useState(null)
  const [isTraceLoading, setIsTraceLoading] = useState(true)

  const [aiDiagnosis, setAiDiagnosis] = useState(null)
  const [isExplainLoading, setIsExplainLoading] = useState(true)

  const [selectedFeature, setSelectedFeature] = useState('new_checkout')

  const explainAbortRef = useRef(null)

  useEffect(() => {
    if (selectedUserId) {
      setUserId(selectedUserId)
    }
  }, [selectedUserId])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      const q = encodeURIComponent(searchQuery.trim())
      fetch(`/api/identities${q ? `?q=${q}` : ''}`)
        .then((r) => r.json())
        .then((d) => {
          if (active) {
            setIdentities(d.identities || [])
            setIsIdentitiesLoading(false)
          }
        })
        .catch((err) => {
          console.error(err)
          if (active) setIsIdentitiesLoading(false)
        })
    }, 120)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [searchQuery])

  useEffect(() => {
    if (!userId) return
    let active = true
    setIsTraceLoading(true)

    fetch('/api/trace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        featureName: selectedFeature,
        envApiKey: selectedEnvKey,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (active) {
          setTraceData(d)
          setIsTraceLoading(false)
        }
      })
      .catch((err) => {
        console.error(err)
        if (active) setIsTraceLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId, selectedEnvKey, syncToken])

  useEffect(() => {
    if (!traceData?.user || !traceData?.evaluations) return

    const targetEval =
      traceData.evaluations.find((e) => e.featureName === selectedFeature) ||
      traceData.evaluations[0]

    if (!targetEval) return

    if (explainAbortRef.current) {
      explainAbortRef.current.abort()
    }
    const controller = new AbortController()
    explainAbortRef.current = controller

    setIsExplainLoading(true)

    fetch('/api/trace/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        userId: traceData.user.id,
        featureName: targetEval.featureName,
        envApiKey: selectedEnvKey,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        setAiDiagnosis(d)
        setIsExplainLoading(false)
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.error(err)
          setIsExplainLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [traceData, selectedFeature, selectedEnvKey])

  const user = traceData?.user

  const {
    layout: traceLayout,
    movePanel,
    setSplitPct,
    setPanelHeight,
    resetLayout,
    isCustomized,
  } = useWorkspaceLayout('flagplan_trace_layout_v1', DEFAULT_TRACE_LAYOUT, TRACE_PANEL_IDS, [24, 56])

  const renderTracePanelMeta = (panelId) => {
    if (panelId === 'identities') {
      return {
        title: 'Identities',
        minHeight: 240,
        headerRight: (
          <span className="font-mono text-[11px] tabular-nums text-[var(--text-tertiary)]">
            1,200 total
          </span>
        ),
        content: (
          <div className="flex h-full min-h-0 flex-1 flex-col">
            <div className="relative shrink-0">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                id="trace-search"
                type="text"
                aria-label="Search identities"
                placeholder="Search ID, name, region, plan…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="mac-input min-h-[44px] w-full pl-9 pr-3 text-[13px]"
              />
            </div>

            <div className="mt-3 min-h-[180px] flex-1 space-y-1 overflow-y-auto pr-1">
              {isIdentitiesLoading ? (
                [1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="rounded-xl p-2.5">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="mt-1.5 h-3 w-1/2" />
                  </div>
                ))
              ) : identities.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-[var(--text-tertiary)]">
                  No identities match &ldquo;{searchQuery}&rdquo;
                </p>
              ) : (
                identities.slice(0, 40).map((idObj) => {
                  const isSelected = userId === idObj.id
                  return (
                    <button
                      key={idObj.id}
                      type="button"
                      onClick={() => setUserId(idObj.id)}
                      className={`min-h-[44px] w-full rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                        isSelected
                          ? 'bg-[var(--accent)] text-white'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>{idObj.name}</span>
                        <span
                          className={`font-mono text-[11px] ${
                            isSelected ? 'text-white/80' : 'text-[var(--text-tertiary)]'
                          }`}
                        >
                          {idObj.id}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${
                          isSelected ? 'text-white/80' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className="capitalize">{idObj.traits.plan}</span>
                        <span>&bull;</span>
                        <span className="uppercase">{idObj.traits.region}</span>
                        {idObj.traits.beta_tester === 'true' && (
                          <>
                            <span>&bull;</span>
                            <span>Beta</span>
                          </>
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        ),
      }
    }

    if (panelId === 'profile') {
      return {
        title: 'Identity profile',
        minHeight: 165,
        headerRight: !isTraceLoading && user && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
              user.traits.plan === 'paid'
                ? 'bg-[#30d158]/15 text-[var(--sem-on-text)]'
                : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {user.traits.plan} plan
          </span>
        ),
        content:
          isTraceLoading || !user ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-3.5 w-56" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-panel-subtle)] p-3 sm:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3 w-14" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-1 flex-col justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
                  <IconUser className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="truncate text-[16px] font-semibold text-[var(--text-primary)]">
                    {user.name}
                  </h4>
                  <div className="truncate font-mono text-[12px] text-[var(--text-tertiary)]">
                    {user.id} &bull; {user.email}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-panel-subtle)] p-3.5 text-[13px] sm:grid-cols-4">
                <div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">Region</span>
                  <div className="mt-0.5 font-semibold uppercase text-[var(--text-primary)]">
                    {user.traits.region}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">Beta tester</span>
                  <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {user.traits.beta_tester === 'true' ? 'Opted in' : 'Standard'}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">Subscriber</span>
                  <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {user.traits.is_subscriber === 'true' ? 'Active' : 'No'}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">Account MRR</span>
                  <div className="mt-0.5 font-semibold tabular-nums text-[var(--text-primary)]">
                    ${user.traits.mrr}/mo
                  </div>
                </div>
              </div>
            </div>
          ),
      }
    }

    if (panelId === 'explanation') {
      return {
        title: 'Rule explanation',
        minHeight: 150,
        headerRight: (
          <div className="flex items-center gap-1.5">
            {!isTraceLoading && !isExplainLoading && aiDiagnosis && (
              <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {aiDiagnosis.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
              </span>
            )}
            <span className="rounded-md bg-[var(--bg-panel-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)]">
              {selectedFeature}
            </span>
          </div>
        ),
        content:
          isTraceLoading || isExplainLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <div className="flex gap-2 pt-1">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-44" />
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-1 flex-col justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <IconActivity className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                <p className="text-[13px] leading-relaxed text-[var(--text-primary)]">
                  {aiDiagnosis?.aiExplanation ||
                    'Select any flag below to inspect the evaluation decision chain.'}
                </p>
              </div>

              {aiDiagnosis?.ruleChain && aiDiagnosis.ruleChain.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span className="text-[var(--text-tertiary)]">Chain:</span>
                  {aiDiagnosis.ruleChain.map((step, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2 py-0.5 text-[var(--text-secondary)]"
                    >
                      {step}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ),
      }
    }

    if (panelId === 'evaluations') {
      return {
        title: 'Evaluated flags',
        minHeight: 220,
        headerRight: (
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-tertiary)]">
            <IconFlag className="h-3.5 w-3.5" />
            <span>Select a row to explain</span>
          </div>
        ),
        content: (
          <div className="flex min-h-0 flex-1 overflow-auto text-[13px]">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                  <th className="pb-2.5">Flag</th>
                  <th className="pb-2.5">State</th>
                  <th className="pb-2.5">Deciding rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {isTraceLoading || !traceData?.evaluations
                  ? [1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <tr key={i}>
                        <td className="py-3 pr-4">
                          <Skeleton className="h-4 w-32" />
                        </td>
                        <td className="py-3 pr-4">
                          <Skeleton className="h-5 w-20 rounded-full" />
                        </td>
                        <td className="py-3">
                          <Skeleton className="h-4 w-40" />
                        </td>
                      </tr>
                    ))
                  : traceData.evaluations.map((ev) => {
                      const isRowActive = selectedFeature === ev.featureName
                      return (
                        <tr
                          key={ev.featureId}
                          onClick={() => setSelectedFeature(ev.featureName)}
                          className={`cursor-pointer transition-colors ${
                            isRowActive ? 'bg-[var(--bg-selected)]' : 'hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <td className="py-3 pr-4 font-mono text-[12px] font-medium text-[var(--text-primary)]">
                            {ev.featureName}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  ev.enabled
                                    ? 'bg-[#30d158]/15 text-[var(--sem-on-text)]'
                                    : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    ev.enabled ? 'bg-[#30d158]' : 'bg-[var(--text-tertiary)]'
                                  }`}
                                />
                                {ev.enabled ? 'Enabled' : 'Disabled'}
                              </span>
                              {ev.partialRollout && (
                                <span className="rounded-full bg-[#ff9f0a]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--sem-hold-text)]">
                                  PARTIAL {ev.partialRollout.percentage}%
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 text-[12px] text-[var(--text-secondary)]">
                            <div>{ev.reason}</div>
                            {ev.partialRollout && !ev.partialRollout.matched && ev.partialRollout.sampleIncludedUserId && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setUserId(ev.partialRollout.sampleIncludedUserId)
                                }}
                                className="mt-1 inline-flex items-center gap-1 rounded-md border border-[var(--accent)]/40 bg-[var(--bg-selected)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                              >
                                Inspect enabled user ({ev.partialRollout.sampleIncludedUserId})
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
              </tbody>
            </table>
          </div>
        ),
      }
    }

    return null
  }

  return (
    <div className="space-y-4" aria-live="polite">
      {/* Sub-header */}
      <div className="mac-panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              Identity evaluation trace
            </h2>
            {selectedEnvName && (
              <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                {selectedEnvName}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Search any identity to inspect every evaluated flag and its deciding rule. Drag or resize panels freely.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToSimulator}
          className="inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-xl border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:self-auto"
        >
          <IconArrowLeft className="h-4 w-4" />
          Back to Plan
        </button>
      </div>

      <WorkspaceColumns
        layout={traceLayout}
        onSetSplitPct={setSplitPct}
        onResetSplitPct={() => setSplitPct(DEFAULT_TRACE_LAYOUT.splitPct)}
        onMovePanel={movePanel}
        onResizeHeight={setPanelHeight}
        onResetHeight={(id) => setPanelHeight(id, null)}
        renderPanelMeta={renderTracePanelMeta}
        onResetAll={resetLayout}
        isCustomized={isCustomized}
        hideEmptyTopWhenIdle
      />
    </div>
  )
}
