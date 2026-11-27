import { useState, useEffect, useRef } from 'react'
import { Skeleton } from './Skeleton'
import { IconSearch, IconArrowLeft, IconUser, IconActivity, IconFlag } from './Icons'

export default function FlagTraceView({
  selectedUserId,
  selectedEnvKey,
  selectedEnvName,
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

  // Sync if user clicked a dot from the matrix
  useEffect(() => {
    if (selectedUserId) {
      setUserId(selectedUserId)
    }
  }, [selectedUserId])

  // Load / search identities list from server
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

  // Fast trace evaluation whenever userId or environment changes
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
  }, [userId, selectedEnvKey])

  // Async Gemini explanation whenever user, environment, or selected feature changes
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

  return (
    <div className="space-y-6">
      {/* Stationary Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <IconSearch className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                FlagTrace: Identity Evaluation Inspector
              </h2>
              {selectedEnvName && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                  {selectedEnvName}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Inspect why a specific user sees each flag state with rule chain tracing and plain-English diagnosis.
            </p>
          </div>
        </div>

        <button
          onClick={onBackToSimulator}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 sm:self-auto"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          Back to Simulator
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Stationary Identity Selector Box */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Select Identity
            </label>
            <span className="font-mono text-[10px] text-slate-400">1,200 users</span>
          </div>

          <div className="relative mt-2.5">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search ID, name, region, plan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-hidden"
            />
          </div>

          <div className="mt-3 max-h-[460px] space-y-1 overflow-y-auto pr-1">
            {isIdentitiesLoading ? (
              [1, 2, 3, 4, 5, 6, 7].map((i) => (
                <div key={i} className="rounded-lg p-2.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="mt-1.5 h-3 w-1/2" />
                </div>
              ))
            ) : identities.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No identities match &ldquo;{searchQuery}&rdquo;
              </p>
            ) : (
              identities.slice(0, 40).map((idObj) => {
                const isSelected = userId === idObj.id
                return (
                  <button
                    key={idObj.id}
                    onClick={() => setUserId(idObj.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between font-medium">
                      <span>{idObj.name}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          isSelected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {idObj.id}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 flex items-center gap-1.5 text-[10px] ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span className="capitalize">{idObj.traits.plan}</span>
                      <span>&bull;</span>
                      <span className="uppercase">{idObj.traits.region}</span>
                      {idObj.traits.beta_tester === 'true' && (
                        <>
                          <span>&bull;</span>
                          <span className={isSelected ? 'text-amber-300' : 'text-amber-600 font-medium'}>
                            Beta
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right: Stationary Boxes with Internal Skeleton Loaders */}
        <div className="space-y-4 lg:col-span-2">
          {/* Box 1: User Identity Profile Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            {isTraceLoading || !user ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-3.5 w-56" />
                  </div>
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:grid-cols-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="space-y-1.5">
                      <Skeleton className="h-3 w-14" />
                      <Skeleton className="h-4 w-20" />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600">
                      <IconUser className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">{user.name}</h3>
                      <div className="font-mono text-xs text-slate-500">
                        {user.id} &bull; {user.email}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                      user.traits.plan === 'paid'
                        ? 'border-teal-200 bg-teal-50 text-teal-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {user.traits.plan} Plan
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-[11px] text-slate-400">Region</span>
                    <div className="mt-0.5 font-semibold uppercase text-slate-800">
                      {user.traits.region}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Beta Tester</span>
                    <div className="mt-0.5 font-semibold text-slate-800">
                      {user.traits.beta_tester === 'true' ? 'Opted In' : 'Standard'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Subscriber</span>
                    <div className="mt-0.5 font-semibold text-slate-800">
                      {user.traits.is_subscriber === 'true' ? 'Active' : 'No'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Account Value</span>
                    <div className="mt-0.5 font-semibold tabular-nums text-slate-800">
                      ${user.traits.mrr}/mo MRR
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Box 2: Gemini Diagnosis Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <IconActivity className="h-4 w-4 text-slate-700" />
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Trace Diagnosis
                </h4>
              </div>
              <div className="flex items-center gap-2">
                {!isTraceLoading && !isExplainLoading && aiDiagnosis && (
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {aiDiagnosis.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
                  </span>
                )}
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                  {selectedFeature}
                </span>
              </div>
            </div>

            {isTraceLoading || isExplainLoading ? (
              <div className="mt-3 space-y-2.5">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <div className="pt-1 flex gap-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-5 w-44" />
                </div>
              </div>
            ) : (
              <>
                <p className="mt-3 text-xs leading-relaxed text-slate-700">
                  {aiDiagnosis?.aiExplanation ||
                    'Select any flag below to inspect the evaluation decision chain.'}
                </p>

                {aiDiagnosis?.ruleChain && aiDiagnosis.ruleChain.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span className="text-slate-400">Decision Chain:</span>
                    {aiDiagnosis.ruleChain.map((step, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700"
                      >
                        {step}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Box 3: Evaluated Flags Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconFlag className="h-4 w-4 text-slate-700" />
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Evaluated Flags
                </h4>
              </div>
              <span className="text-[11px] text-slate-400">Click any row to explain rule</span>
            </div>

            <div className="mt-3 overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="pb-2.5 font-semibold">Flag Key</th>
                    <th className="pb-2.5 font-semibold">State</th>
                    <th className="pb-2.5 font-semibold">Decision Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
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
                              isRowActive
                                ? 'bg-slate-100/90 font-medium'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2.5 pr-4 font-mono text-slate-900">
                              {ev.featureName}
                            </td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  ev.enabled
                                    ? 'border-teal-200 bg-teal-50 text-teal-700'
                                    : 'border-slate-200 bg-slate-50 text-slate-600'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    ev.enabled ? 'bg-teal-600' : 'bg-slate-400'
                                  }`}
                                />
                                {ev.enabled ? 'ENABLED' : 'DISABLED'}
                              </span>
                            </td>
                            <td className="py-2.5 text-slate-600">{ev.reason}</td>
                          </tr>
                        )
                      })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
