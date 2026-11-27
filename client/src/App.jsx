import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import DotMatrix from './components/DotMatrix'
import AiReviewCard from './components/AiReviewCard'
import SegmentImpactBar from './components/SegmentImpactBar'
import FlagTraceView from './components/FlagTraceView'
import ActivityView from './components/ActivityView'
import ApplyModal from './components/ApplyModal'
import ToastContainer from './components/Toast'
import { Skeleton } from './components/Skeleton'
import {
  IconSliders,
  IconSearch,
  IconActivity,
  IconTerminal,
  IconArrowRight,
  IconRefresh,
  IconLayers,
} from './components/Icons'

export default function App() {
  const [activeTab, setActiveTab] = useState('simulator') // 'simulator' | 'trace' | 'activity'
  const [overview, setOverview] = useState(null)
  const [isOverviewLoading, setIsOverviewLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState(null)

  // Selection state
  const [selectedEnvKey, setSelectedEnvKey] = useState('')
  const [selectedFeatureId, setSelectedFeatureId] = useState('')

  // Proposed change state
  const [proposedEnabled, setProposedEnabled] = useState(true)
  const [activeSegmentOverride, setActiveSegmentOverride] = useState('')
  const [rolloutPercentage, setRolloutPercentage] = useState(100)

  // Agent prompt state (Track 02: Turn a feature request into a flagged rollout)
  const [agentPrompt, setAgentPrompt] = useState('')
  const [agentReasoning, setAgentReasoning] = useState(null)
  const [isAgentThinking, setIsAgentThinking] = useState(false)

  // Fast simulation results vs async AI review
  const [simResults, setSimResults] = useState(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [aiReview, setAiReview] = useState(null)
  const [isAiLoading, setIsAiLoading] = useState(false)

  // FlagTrace selected user
  const [traceUserId, setTraceUserId] = useState('usr_0001')

  // Proposal & Apply Modal state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false)
  const [activeProposal, setActiveProposal] = useState(null)
  const [isCreatingProposal, setIsCreatingProposal] = useState(false)
  const [proposalError, setProposalError] = useState('')
  const [adminPin, setAdminPin] = useState('')
  const [isApplying, setIsApplying] = useState(false)
  const [isReverting, setIsReverting] = useState(false)
  const [applyResult, setApplyResult] = useState(null)
  const [revertResult, setRevertResult] = useState(null)

  // Toast notifications
  const [toasts, setToasts] = useState([])
  const aiAbortRef = useRef(null)

  const addToast = useCallback(({ title, description = '', type = 'info' }) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev.slice(-3), { id, title, description, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3800)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // Fetch Flagsmith Project Overview
  const fetchOverview = useCallback(
    async (forceRefresh = false) => {
      try {
        if (forceRefresh) setIsRefreshing(true)
        else setIsOverviewLoading(true)

        const res = await fetch(`/api/flagsmith/overview${forceRefresh ? '?refresh=1' : ''}`)
        if (!res.ok) {
          const errData = await res.json()
          throw new Error(errData.error || 'Failed to fetch project data')
        }
        const data = await res.json()
        setOverview(data)

        setSelectedEnvKey((prev) => prev || data.environments?.[0]?.api_key || '')
        setSelectedFeatureId((prev) => prev || data.features?.[0]?.id || '')
        setError(null)

        if (forceRefresh) {
          addToast({
            title: 'Synced with Flagsmith',
            description: `Loaded latest flag states for ${data.project?.name || 'project'}.`,
            type: 'success',
          })
        }
      } catch (err) {
        setError(err.message)
      } finally {
        setIsOverviewLoading(false)
        setIsRefreshing(false)
      }
    },
    [addToast],
  )

  useEffect(() => {
    fetchOverview(false)
  }, [fetchOverview])

  // Active environment & feature derived helpers
  const currentEnv = useMemo(() => {
    if (!overview?.environments) return null
    return overview.environments.find((e) => e.api_key === selectedEnvKey) || overview.environments[0]
  }, [overview, selectedEnvKey])

  const currentFeature = useMemo(() => {
    if (!overview?.features) return null
    return overview.features.find((f) => f.id === Number(selectedFeatureId)) || overview.features[0]
  }, [overview, selectedFeatureId])

  const currentEnvStates = useMemo(() => {
    if (!overview || !currentEnv) return []
    return overview.envFeatureStates?.[currentEnv.api_key] || []
  }, [overview, currentEnv])

  const currentFeatureState = useMemo(() => {
    if (!currentFeature || !currentEnvStates.length) return null
    return currentEnvStates.find((s) => s.feature === currentFeature.id) || null
  }, [currentFeature, currentEnvStates])

  const activeFlagsCount = useMemo(() => {
    return currentEnvStates.filter((s) => s.enabled && !s.feature_segment).length
  }, [currentEnvStates])

  // Canonical Change object ensuring Apply matches Preview 1:1
  const proposedChange = useMemo(() => {
    if (!currentEnv || !currentFeature) return null
    const segmentId = activeSegmentOverride ? Number(activeSegmentOverride) : null
    return {
      type: segmentId ? 'SEGMENT_OVERRIDE' : 'ENV_DEFAULT',
      featureId: currentFeature.id,
      envApiKey: currentEnv.api_key,
      enabled: proposedEnabled,
      segmentId,
      rolloutPercentage: proposedEnabled ? rolloutPercentage : 100,
    }
  }, [currentEnv, currentFeature, activeSegmentOverride, proposedEnabled, rolloutPercentage])

  const applyDisabledReason = useMemo(() => {
    if (!proposedChange) return 'Select a feature and environment first.'
    if (proposedChange.type !== 'ENV_DEFAULT' || proposedChange.segmentId != null) {
      return 'Segment overrides are preview-only for now.'
    }
    if (proposedChange.rolloutPercentage !== 100) {
      return 'Partial rollouts are preview-only for now.'
    }
    return ''
  }, [proposedChange])

  // Switch Environment with clear toast notification
  const handleEnvironmentChange = (newEnvKey) => {
    setSelectedEnvKey(newEnvKey)
    const targetEnv = overview?.environments?.find((e) => e.api_key === newEnvKey)
    if (targetEnv && overview) {
      const states = overview.envFeatureStates?.[targetEnv.api_key] || []
      const onCount = states.filter((s) => s.enabled && !s.feature_segment).length
      const featState = currentFeature
        ? states.find((s) => s.feature === currentFeature.id)
        : null

      addToast({
        title: `Switched to ${targetEnv.name}`,
        description: `${onCount} of ${overview.features?.length || 0} flags live ON. "${currentFeature?.name || 'Selected flag'}" is currently ${featState?.enabled ? 'ON' : 'OFF'}.`,
        type: 'info',
      })
    }
  }

  // Switch Target Feature Flag with instant feedback toast
  const handleFeatureChange = (newFeatureId) => {
    setSelectedFeatureId(newFeatureId)
    const feat = overview?.features?.find((f) => f.id === Number(newFeatureId))
    if (feat && currentEnv) {
      const state = currentEnvStates.find((s) => s.feature === feat.id)
      const isOn = Boolean(state?.enabled)
      addToast({
        title: `Selected ${feat.name}`,
        description: `Currently LIVE ${isOn ? 'ON' : 'OFF'} in ${currentEnv.name}.`,
        type: 'info',
      })
    }
  }

  // Fast simulation + Debounced async Gemini AI review
  useEffect(() => {
    if (!currentFeature || !overview) return

    let active = true
    const currentStatePayload = {
      enabled: currentFeatureState ? currentFeatureState.enabled : false,
      value: currentFeatureState ? currentFeatureState.feature_state_value : null,
    }

    const proposedOverrides = []
    if (activeSegmentOverride) {
      const segObj = overview.segments.find((s) => s.id === Number(activeSegmentOverride))
      if (segObj) {
        proposedOverrides.push({
          segment: segObj,
          enabled: proposedEnabled,
          value: null,
          priority: 0,
        })
      }
    }

    const proposedEnvPayload = {
      enabled: activeSegmentOverride ? currentStatePayload.enabled : proposedEnabled,
      value: null,
    }

    // 1. Fast local simulation (< 10ms)
    const runFastSim = async () => {
      if (!simResults) setIsSimulating(true)
      try {
        const res = await fetch('/api/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            envApiKey: currentEnv?.api_key,
            featureId: currentFeature.id,
            proposedEnvState: proposedEnvPayload,
            proposedOverrides,
            rolloutPercentage: proposedEnabled ? rolloutPercentage : 0,
          }),
        })

        if (res.ok && active) {
          const data = await res.json()
          setSimResults(data)
          setIsSimulating(false)

          // 2. Trigger debounced async AI safety assessment
          if (aiAbortRef.current) aiAbortRef.current.abort()
          const controller = new AbortController()
          aiAbortRef.current = controller
          setIsAiLoading(true)

          setTimeout(async () => {
            if (!active || controller.signal.aborted) return
            try {
              const aiRes = await fetch('/api/ai-review', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                  featureName: currentFeature.name,
                  envName: currentEnv?.name || 'Production',
                  summary: data.summary,
                  segmentImpact: data.segmentImpact,
                  proposedChange: {
                    from: currentStatePayload,
                    to: proposedEnvPayload,
                    rolloutPercentage,
                    overridesCount: proposedOverrides.length,
                  },
                }),
              })

              if (aiRes.ok && active) {
                const aiData = await aiRes.json()
                setAiReview(aiData.aiReview)
              }
            } catch (err) {
              if (err.name !== 'AbortError') {
                console.error('AI review error:', err)
              }
            } finally {
              if (active && !controller.signal.aborted) {
                setIsAiLoading(false)
              }
            }
          }, 260)
        }
      } catch (err) {
        console.error('Simulation error:', err)
        if (active) setIsSimulating(false)
      }
    }

    runFastSim()

    return () => {
      active = false
      if (aiAbortRef.current) aiAbortRef.current.abort()
    }
  }, [
    currentFeature,
    currentFeatureState,
    currentEnv,
    proposedEnabled,
    activeSegmentOverride,
    rolloutPercentage,
    overview,
  ])

  // Step 3: Create server-side proposal before opening approval dialog
  const handleOpenApplyModal = async () => {
    if (!proposedChange || applyDisabledReason) return
    setApplyResult(null)
    setRevertResult(null)
    setProposalError('')
    setActiveProposal(null)
    setIsApplyModalOpen(true)
    setIsCreatingProposal(true)

    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          envApiKey: currentEnv.api_key,
          featureId: currentFeature.id,
          change: proposedChange,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setProposalError(data.error || 'Could not create proposal')
      } else {
        setActiveProposal(data.proposal)
      }
    } catch (err) {
      setProposalError(err.message)
    } finally {
      setIsCreatingProposal(false)
    }
  }

  // Step 3: Approve stored proposal (server enforces PIN, expiry, and conflict check)
  const handleConfirmApply = async () => {
    if (!activeProposal || !adminPin.trim()) return
    setIsApplying(true)
    try {
      const res = await fetch(`/api/proposals/${activeProposal.id}/approve`, {
        method: 'POST',
        headers: { 'x-admin-pin': adminPin },
      })

      const data = await res.json()
      if (res.ok) {
        setApplyResult(data)
        setActiveProposal(data.proposal)
        addToast({
          title: `Published ${currentFeature.name}`,
          description: `Flag updated to ${data.proposal?.change?.enabled ? 'ENABLED' : 'DISABLED'} in ${currentEnv.name}.`,
          type: 'success',
        })
        await fetchOverview(true)
      } else {
        addToast({
          title: 'Approval rejected',
          description: data.error || 'Failed to apply proposal',
          type: 'error',
        })
      }
    } catch (err) {
      addToast({
        title: 'Network error applying proposal',
        description: err.message,
        type: 'error',
      })
    } finally {
      setIsApplying(false)
    }
  }

  // Step 3: Revert an applied proposal
  const handleRevertApplied = async () => {
    if (!activeProposal || !adminPin.trim()) return
    setIsReverting(true)
    try {
      const res = await fetch(`/api/proposals/${activeProposal.id}/revert`, {
        method: 'POST',
        headers: { 'x-admin-pin': adminPin },
      })
      const data = await res.json()
      if (res.ok) {
        setRevertResult(data)
        setActiveProposal(data.proposal)
        addToast({
          title: `Reverted ${currentFeature.name}`,
          description: `Restored previous state in ${currentEnv.name}.`,
          type: 'success',
        })
        await fetchOverview(true)
      } else {
        addToast({
          title: 'Revert failed',
          description: data.error || 'Could not revert proposal',
          type: 'error',
        })
      }
    } catch (err) {
      addToast({
        title: 'Network error reverting',
        description: err.message,
        type: 'error',
      })
    } finally {
      setIsReverting(false)
    }
  }

  // Handle natural-language agent prompt (Track 02)
  const handleExecuteAgentPrompt = async (promptText) => {
    const textToRun = promptText || agentPrompt
    if (!textToRun.trim()) return

    setIsAgentThinking(true)
    try {
      const res = await fetch('/api/agent/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: textToRun }),
      })

      if (res.ok) {
        const parsed = await res.json()
        setAgentReasoning(parsed)

        if (parsed.targetFeature && overview?.features) {
          const matchFeat = overview.features.find(
            (f) => f.name.toLowerCase() === parsed.targetFeature.toLowerCase(),
          )
          if (matchFeat) setSelectedFeatureId(matchFeat.id)
        }

        if (parsed.proposedEnabled !== undefined) {
          setProposedEnabled(parsed.proposedEnabled)
        }

        if (parsed.targetSegment && overview?.segments) {
          const matchSeg = overview.segments.find(
            (s) => s.name.toLowerCase() === parsed.targetSegment.toLowerCase(),
          )
          setActiveSegmentOverride(matchSeg ? String(matchSeg.id) : '')
        } else {
          setActiveSegmentOverride('')
        }

        if (parsed.rolloutPercentage !== undefined) {
          setRolloutPercentage(parsed.rolloutPercentage)
        }

        addToast({
          title: 'Rollout plan configured',
          description: `Agent targeted "${parsed.targetFeature}" (${parsed.rolloutPercentage}% exposure).`,
          type: 'success',
        })
      }
    } catch (err) {
      console.error('Agent prompt error:', err)
      addToast({
        title: 'Agent error',
        description: 'Could not parse rollout prompt.',
        type: 'error',
      })
    } finally {
      setIsAgentThinking(false)
    }
  }

  const handleSelectUserFromCanvas = (userId) => {
    setTraceUserId(userId)
    setActiveTab('trace')
    addToast({
      title: `Inspecting ${userId}`,
      description: 'Opened identity evaluation trace.',
      type: 'info',
    })
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <div className="rounded-xl border border-red-200 bg-white p-6 text-slate-900 shadow-xs">
          <h2 className="font-display text-lg font-bold text-red-700">
            Flagsmith Connection Failed
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{error}</p>
          <button
            onClick={() => fetchOverview(true)}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Retry Connection
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 font-mono text-xs font-bold text-white">
              FP
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-bold tracking-tight text-slate-900">
                  FlagPlan
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
                  Live Sync
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Pre-flight simulator &amp; safe rollout engine for Flagsmith
              </p>
            </div>
          </div>

          {/* Center Tabs: Simulator vs FlagTrace vs Activity */}
          <nav className="flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-medium">
            <button
              onClick={() => setActiveTab('simulator')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 transition-all ${
                activeTab === 'simulator'
                  ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <IconSliders className="h-3.5 w-3.5" />
              Simulator
            </button>
            <button
              onClick={() => setActiveTab('trace')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 transition-all ${
                activeTab === 'trace'
                  ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <IconSearch className="h-3.5 w-3.5" />
              FlagTrace
            </button>
            <button
              onClick={() => setActiveTab('activity')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 transition-all ${
                activeTab === 'activity'
                  ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <IconActivity className="h-3.5 w-3.5" />
              Activity
            </button>
          </nav>

          {/* Environment Switcher & Refresh */}
          <div className="flex items-center gap-2.5 text-xs">
            {isOverviewLoading ? (
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-8 w-32" />
              </div>
            ) : (
              <>
                <div className="hidden md:block text-right">
                  <div className="font-semibold text-slate-800">{overview?.project?.name}</div>
                  <div className="text-[10px] tabular-nums text-slate-500">
                    {activeFlagsCount}/{overview?.features?.length || 0} flags ON &bull;{' '}
                    {overview?.segments?.length || 0} segments
                  </div>
                </div>

                <div className="relative flex items-center">
                  <IconLayers className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500" />
                  <select
                    value={selectedEnvKey}
                    onChange={(e) => handleEnvironmentChange(e.target.value)}
                    aria-label="Select environment"
                    className="rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-hidden"
                  >
                    {overview?.environments?.map((env) => (
                      <option key={env.id} value={env.api_key}>
                        {env.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => fetchOverview(true)}
                  disabled={isRefreshing}
                  title="Sync latest state from Flagsmith"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                >
                  <IconRefresh className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-6 py-6">
        {activeTab === 'trace' ? (
          <FlagTraceView
            selectedUserId={traceUserId}
            selectedEnvKey={selectedEnvKey}
            selectedEnvName={currentEnv?.name}
            onBackToSimulator={() => setActiveTab('simulator')}
          />
        ) : activeTab === 'activity' ? (
          <ActivityView
            adminPin={adminPin}
            onChangeAdminPin={setAdminPin}
            onReverted={() => fetchOverview(true)}
            addToast={addToast}
          />
        ) : (
          <div className="space-y-6">
            {/* Release Engineering Agent Command Card */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                    <IconTerminal className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      Release Engineering Agent
                    </h2>
                    <p className="text-xs text-slate-500">
                      Describe a feature request or rollout goal in plain English to configure the simulation.
                    </p>
                  </div>
                </div>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  Prompt to Rollout Plan
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleExecuteAgentPrompt()
                }}
                className="mt-4 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  value={agentPrompt}
                  onChange={(e) => setAgentPrompt(e.target.value)}
                  placeholder="e.g. 'Roll out new_checkout to 30% of paying customers' or 'Enable dark_mode for beta testers'"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-hidden"
                />
                <button
                  type="submit"
                  disabled={isAgentThinking || !agentPrompt.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  {isAgentThinking ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Planning...
                    </>
                  ) : (
                    <>
                      <span>Generate Plan</span>
                      <IconArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-medium text-slate-400">Examples:</span>
                {[
                  'Roll out new_checkout to 30% of paying customers',
                  'Enable ai_recommendations for beta testers',
                  'Canary test: 15% rollout of fast_search',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setAgentPrompt(sample)
                      handleExecuteAgentPrompt(sample)
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              {agentReasoning && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="font-semibold text-slate-900">Agent Plan Synthesized</div>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    {agentReasoning.agentThought}
                  </p>
                  {agentReasoning.experimentHypothesis && (
                    <div className="mt-1.5 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">Hypothesis: </span>
                      {agentReasoning.experimentHypothesis}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Control Deck / Proposed Change Builder */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Configuration Diff
                  </span>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Proposed Flag Change
                  </h2>
                </div>

                {isOverviewLoading ? (
                  <Skeleton className="h-6 w-40 rounded-full" />
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      Live in {currentEnv?.name}:
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        currentFeatureState?.enabled
                          ? 'border-teal-200 bg-teal-50 text-teal-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          currentFeatureState?.enabled ? 'bg-teal-600' : 'bg-slate-400'
                        }`}
                      />
                      {currentFeatureState?.enabled ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </div>
                )}
              </div>

              {isOverviewLoading ? (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-9 w-full rounded-lg" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Feature Selector */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Target Feature Flag
                    </label>
                    <select
                      value={selectedFeatureId}
                      onChange={(e) => handleFeatureChange(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-hidden"
                    >
                      {overview?.features?.map((f) => {
                        const st = currentEnvStates.find((s) => s.feature === f.id)
                        return (
                          <option key={f.id} value={f.id}>
                            {f.name} [{st?.enabled ? 'ON' : 'OFF'}]
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  {/* Proposed State Toggle */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Proposed Flag State
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setProposedEnabled(true)}
                        className={`flex-1 rounded-lg border py-2 text-xs font-semibold transition-all ${
                          proposedEnabled
                            ? 'border-teal-600 bg-teal-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Turn ON
                      </button>
                      <button
                        type="button"
                        onClick={() => setProposedEnabled(false)}
                        className={`flex-1 rounded-lg border py-2 text-xs font-semibold transition-all ${
                          !proposedEnabled
                            ? 'border-red-600 bg-red-600 text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Turn OFF
                      </button>
                    </div>
                  </div>

                  {/* Segment Override Targeting */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Target Segment Rule
                    </label>
                    <select
                      value={activeSegmentOverride}
                      onChange={(e) => setActiveSegmentOverride(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-hidden"
                    >
                      <option value="">All Users (Environment Default)</option>
                      {overview?.segments?.map((seg) => (
                        <option key={seg.id} value={seg.id}>
                          {seg.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Interactive Staged Rollout Slider */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">
                        Staged Rollout Exposure
                      </label>
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {proposedEnabled ? `${rolloutPercentage}%` : '0%'}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2.5">
                      <input
                        type="range"
                        min="1"
                        max="100"
                        value={proposedEnabled ? rolloutPercentage : 0}
                        disabled={!proposedEnabled}
                        onChange={(e) => setRolloutPercentage(Number(e.target.value))}
                        className="clean-slider w-full disabled:opacity-40"
                        aria-label="Staged rollout percentage"
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums">
                      <span>1% Canary</span>
                      <span>50%</span>
                      <span>100% Full</span>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* KPI Metrics & Segment Breakdown */}
            <SegmentImpactBar
              summary={simResults?.summary}
              segmentImpact={simResults?.segmentImpact}
              isLoading={isOverviewLoading || isSimulating}
            />

            {/* Hero Dot Matrix Canvas */}
            <DotMatrix
              dots={simResults?.dots || []}
              isLoading={isOverviewLoading || isSimulating}
              onSelectUser={handleSelectUserFromCanvas}
            />

            {/* AI Review & Approval Action Card */}
            <AiReviewCard
              aiReview={aiReview}
              isLoading={isOverviewLoading || isAiLoading}
              applyDisabledReason={applyDisabledReason}
              onOpenApplyModal={handleOpenApplyModal}
              isApplying={isApplying}
            />
          </div>
        )}
      </main>

      {/* Human-in-the-loop Apply Modal */}
      <ApplyModal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        feature={currentFeature}
        env={currentEnv}
        proposedChange={proposedChange}
        applyDisabledReason={applyDisabledReason}
        proposal={activeProposal}
        isCreatingProposal={isCreatingProposal}
        proposalError={proposalError}
        proposedState={{ enabled: proposedEnabled }}
        rolloutPercentage={rolloutPercentage}
        summary={simResults?.summary}
        aiReview={aiReview}
        adminPin={adminPin}
        onChangeAdminPin={setAdminPin}
        onConfirmApply={handleConfirmApply}
        onRevertApplied={handleRevertApplied}
        isApplying={isApplying}
        isReverting={isReverting}
        applyResult={applyResult}
        revertResult={revertResult}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
