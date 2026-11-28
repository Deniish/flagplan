import { useState, useEffect } from 'react'
import {
  SlidersHorizontal,
  RefreshCw,
  User,
  Search,
  X,
  WifiOff,
  ChevronUp,
  Layers,
  Pause,
  Play,
} from 'lucide-react'
import { searchStoreIdentities } from '../services/flagService'
import { Skeleton } from './Skeleton'

export default function FlagPlanDockAndDrawer({
  environments,
  selectedEnvKey,
  onSelectEnvKey,
  activeUser,
  activeUserId,
  onSelectUserId,
  personaPresets,
  evaluations,
  recentFlips,
  isRefreshing,
  isOffline,
  isAutoSyncOn,
  onToggleAutoSync,
  pollCountdownSec,
  onManualRefresh,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [userQuery, setUserQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [isSearchingUsers, setIsSearchingUsers] = useState(false)

  useEffect(() => {
    if (!drawerOpen) return
    let active = true
    const timer = setTimeout(async () => {
      setIsSearchingUsers(true)
      const res = await searchStoreIdentities(userQuery)
      if (active) {
        setSearchResults(res.identities || [])
        setIsSearchingUsers(false)
      }
    }, 140)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [drawerOpen, userQuery])

  const enabledCount = evaluations.filter((e) => e.enabled).length

  return (
    <>
      {/* Recent Flag Flip Toast Strip above the floating control pill */}
      {recentFlips.length > 0 && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 flex-wrap justify-center gap-2 px-4">
          {recentFlips.map((flip) => (
            <div
              key={flip.name}
              className="modal-enter flex items-center gap-2 rounded-full border border-[var(--accent)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-[12px] font-medium shadow-lg"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  flip.to ? 'bg-[var(--sem-on)]' : 'bg-[var(--sem-off)]'
                }`}
              />
              <span className="font-mono font-semibold text-[var(--ink-primary)]">
                {flip.name}
              </span>
              <span className="text-[var(--ink-secondary)]">
                {flip.from ? 'ON' : 'OFF'} &rarr; <strong>{flip.to ? 'ON' : 'OFF'}</strong>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Compact Bottom Floating FlagPlan Live Control Pill */}
      <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-24px)] max-w-4xl -translate-x-1/2">
        <div
          className={`atelier-chrome flex flex-wrap items-center justify-between gap-2.5 rounded-full border border-[var(--border-strong)] px-3.5 py-2 shadow-lg ${
            recentFlips.length > 0 ? 'flag-flip-pulse' : ''
          }`}
        >
          {/* Left: Connection status + Environment Segmented Pill */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 pl-1 text-[11px] font-semibold">
              {isOffline ? (
                <>
                  <WifiOff strokeWidth={1.75} className="h-3.5 w-3.5 text-[var(--sem-warn)]" />
                  <span className="text-[var(--sem-warn-ink)]">Offline Mock</span>
                </>
              ) : (
                <>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isRefreshing ? 'bg-[var(--accent)]' : 'bg-[var(--sem-on)]'
                    }`}
                  />
                  <span className="text-[var(--ink-primary)]">
                    {isRefreshing ? 'Syncing…' : 'FlagPlan Live'}
                  </span>
                </>
              )}
            </div>

            <div
              role="group"
              aria-label="Flagsmith environment switcher"
              className="flex rounded-full bg-[var(--bg-subtle)] p-0.5 text-[11px] font-medium"
            >
              {environments.map((env) => {
                const isSelected = env.api_key === selectedEnvKey
                return (
                  <button
                    key={env.api_key}
                    type="button"
                    disabled={isRefreshing && isSelected}
                    onClick={() => onSelectEnvKey(env.api_key)}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--ink-primary)] shadow-2xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {env.name}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Center: Active User Trait Chip */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            title="Change persona or inspect flags"
            className="hidden items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
          >
            <User strokeWidth={1.5} className="h-3 w-3 text-[var(--accent)]" />
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              {activeUserId}
            </span>
            {isRefreshing ? (
              <Skeleton className="h-3 w-16" />
            ) : (
              activeUser?.traits && (
                <span className="text-[var(--ink-tertiary)]">
                  &middot; {activeUser.traits.plan} &middot; {activeUser.traits.region.toUpperCase()}
                </span>
              )
            )}
          </button>

          {/* Right: Auto-sync toggle + Manual Refresh + Expand Inspector */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleAutoSync}
              title={
                isAutoSyncOn
                  ? 'Pause automatic background flag polling'
                  : 'Enable automatic background polling from FlagPlan'
              }
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                isAutoSyncOn
                  ? 'border-[var(--accent)]/40 bg-[var(--accent-tint)] text-[var(--accent)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {isAutoSyncOn ? (
                <>
                  <Pause strokeWidth={1.6} className="h-3 w-3" />
                  <span className="font-mono tabular-nums">Auto {pollCountdownSec}s</span>
                </>
              ) : (
                <>
                  <Play strokeWidth={1.6} className="h-3 w-3" />
                  <span>Manual</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onManualRefresh}
              disabled={isRefreshing}
              title="Refresh flags from FlagPlan (refresh=1)"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] disabled:opacity-50"
            >
              <RefreshCw
                strokeWidth={1.5}
                className={`h-3 w-3 ${isRefreshing ? 'animate-spin text-[var(--accent)]' : ''}`}
              />
              <span className="hidden md:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <SlidersHorizontal strokeWidth={1.5} className="h-3 w-3" />
              <span className="tabular-nums">
                Flags ({enabledCount}/{evaluations.length})
              </span>
              <ChevronUp strokeWidth={1.75} className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Live Flag Inspector & Persona Switcher Side Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="FlagPlan live inspector drawer"
        >
          <div
            className="drawer-enter flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
            style={{ boxShadow: 'var(--shadow-drawer)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
              <div>
                <h2 className="text-[16px] font-semibold">FlagPlan Live Inspector</h2>
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Real-time Flagsmith environment states &amp; segment rule evaluation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close FlagPlan inspector"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                <X strokeWidth={1.5} className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {isOffline && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--sem-warn)]/40 bg-[var(--sem-warn)]/10 p-3.5 text-[12px] text-[var(--ink-primary)]">
                  <WifiOff strokeWidth={1.5} className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sem-warn-ink)]" />
                  <div>
                    <div className="font-semibold">FlagPlan server offline fallback</div>
                    <p className="mt-0.5 text-[var(--ink-secondary)]">
                      Could not reach FlagPlan API; rendering local fallback flag states. Start FlagPlan server on port 8787 and click Refresh.
                    </p>
                  </div>
                </div>
              )}

              {/* Environment Selector & Sync */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                    <Layers strokeWidth={1.5} className="h-3.5 w-3.5" />
                    Environment
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={onToggleAutoSync}
                      className="text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      Auto-sync: <strong>{isAutoSyncOn ? `ON (${pollCountdownSec}s)` : 'OFF'}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={onManualRefresh}
                      disabled={isRefreshing}
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent)] hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                      {isRefreshing ? 'Refreshing…' : 'Refresh Flags'}
                    </button>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  {environments.map((env) => {
                    const isSelected = env.api_key === selectedEnvKey
                    return (
                      <button
                        key={env.api_key}
                        type="button"
                        onClick={() => onSelectEnvKey(env.api_key)}
                        className={`rounded-xl border px-3 py-2.5 text-left text-[13px] transition-colors ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-tint)] font-semibold text-[var(--accent)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <div>{env.name}</div>
                        <div className="truncate font-mono text-[10px] opacity-70">
                          {env.api_key.slice(0, 14)}…
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Segment Persona Presets */}
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                  Segment Personas (Quick Switch)
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {personaPresets.map((preset) => {
                    const isSelected = preset.user?.id === activeUserId
                    return (
                      <button
                        key={preset.segmentKey}
                        type="button"
                        onClick={() => preset.user && onSelectUserId(preset.user.id)}
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[12px] font-semibold text-[var(--ink-primary)]">
                          <span>{preset.label}</span>
                          <span className="font-mono text-[10px] text-[var(--ink-tertiary)]">
                            {preset.user?.id}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                          {preset.traitSummary}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Active User Traits + Identity Search */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                {isRefreshing ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <div className="flex gap-1.5">
                      <Skeleton className="h-5 w-16" />
                      <Skeleton className="h-5 w-16" />
                      <Skeleton className="h-5 w-20" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[14px] font-semibold">
                          {activeUser?.name || activeUserId}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                          {activeUserId} &middot; {activeUser?.email || ''}
                        </div>
                      </div>
                      <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                        ${activeUser?.traits?.mrr ?? 0}/mo
                      </span>
                    </div>

                    {activeUser?.traits && (
                      <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          plan:{activeUser.traits.plan}
                        </span>
                        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          region:{activeUser.traits.region}
                        </span>
                        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          beta:{activeUser.traits.beta_tester}
                        </span>
                        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          sub:{activeUser.traits.is_subscriber}
                        </span>
                        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5">
                          device:{activeUser.traits.device}
                        </span>
                      </div>
                    )}
                  </>
                )}

                <div className="relative">
                  <Search
                    strokeWidth={1.5}
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-tertiary)]"
                  />
                  <input
                    type="text"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Search 1,200 identities (ID, name, eu, paid)…"
                    className="atelier-input min-h-[36px] w-full pl-8 pr-3 text-[12px]"
                  />
                </div>

                <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                  {isSearchingUsers ? (
                    <div className="space-y-1.5 py-1">
                      {[1, 2, 3].map((row) => (
                        <Skeleton key={row} className="h-7 w-full rounded-lg" />
                      ))}
                    </div>
                  ) : (
                    searchResults.slice(0, 15).map((u) => {
                      const active = u.id === activeUserId
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => onSelectUserId(u.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                            active
                              ? 'bg-[var(--accent)] text-white'
                              : 'hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="truncate font-medium">{u.name}</span>
                          <span
                            className={`font-mono text-[10px] ${
                              active ? 'text-white/85' : 'text-[var(--ink-tertiary)]'
                            }`}
                          >
                            {u.id} &middot; {u.traits.plan}/{u.traits.region}
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>

              {/* Evaluated Flags Table */}
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                  Evaluated Flags ({evaluations.length})
                </div>

                {isRefreshing ? (
                  <div className="mt-2 space-y-2">
                    {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <div
                        key={i}
                        className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                      >
                        <div className="flex justify-between">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-4 w-24 rounded-full" />
                        </div>
                        <Skeleton className="h-3 w-48" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 space-y-2">
                    {evaluations.map((ev) => {
                      const isOverride = ev.ruleType === 'SEGMENT_OVERRIDE' || Boolean(ev.matchedSegment)
                      return (
                        <div
                          key={ev.featureName}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[12px] font-semibold text-[var(--ink-primary)]">
                              {ev.featureName}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  isOverride
                                    ? 'bg-[var(--sem-warn)]/15 text-[var(--sem-warn-ink)]'
                                    : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                                }`}
                              >
                                {isOverride
                                  ? `Override: ${ev.matchedSegment?.name || 'segment'}`
                                  : 'Env default'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                  ev.enabled
                                    ? 'bg-[var(--sem-on)]/15 text-[var(--sem-on-ink)]'
                                    : 'bg-[var(--sem-off)]/12 text-[var(--sem-off-ink)]'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    ev.enabled ? 'bg-[var(--sem-on)]' : 'bg-[var(--sem-off)]'
                                  }`}
                                />
                                {ev.enabled ? 'ON' : 'OFF'}
                              </span>
                            </div>
                          </div>
                          <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">{ev.reason}</div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
