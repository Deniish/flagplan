import { useEffect, useState, useCallback } from 'react'
import { IconActivity, IconRefresh, IconLock } from './Icons'
import { Skeleton } from './Skeleton'
import { getLiveStatusBadgeClass } from '../utils/flagStatus'

function inferEventStatusBadge(ev) {
  if (ev.statusBadge === 'ON' || ev.statusBadge === 'OFF' || ev.statusBadge === 'PARTIAL') {
    return ev.statusBadge
  }
  const s = String(ev.summary || '').toUpperCase()
  if (s.includes('PARTIAL') || s.includes('STAGED ROLLOUT') || s.includes('SEGMENT OVERRIDE')) {
    return 'PARTIAL'
  }
  if (s.includes('DISABLED') || s.includes('DISABLE') || s.includes('OFF')) {
    return 'OFF'
  }
  if (s.includes('ENABLED') || s.includes('ENABLE') || s.includes(' ON ')) {
    return 'ON'
  }
  return null
}

export default function ActivityView({ onReverted, addToast }) {
  const [events, setEvents] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [revertingId, setRevertingId] = useState(null)
  const [pin, setPin] = useState('')

  const loadActivity = useCallback(async () => {
    try {
      setIsLoading(true)
      const res = await fetch('/api/activity')
      if (res.ok) {
        const data = await res.json()
        setEvents(data.events || [])
      }
    } catch (err) {
      console.error('Activity load error:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadActivity()
  }, [loadActivity])

  const handleRevert = async (proposalId) => {
    const submittedPin = pin.trim()
    if (!submittedPin) {
      addToast?.({
        title: 'Admin PIN required',
        description: 'Enter ADMIN_PIN above before reverting an applied change.',
        type: 'warning',
      })
      return
    }
    setPin('')
    setRevertingId(proposalId)
    try {
      const res = await fetch(`/api/proposals/${proposalId}/revert`, {
        method: 'POST',
        headers: { 'x-admin-pin': submittedPin },
      })
      const data = await res.json()
      if (!res.ok) {
        addToast?.({
          title: 'Revert failed',
          description: data.error || 'Could not revert proposal.',
          type: 'error',
        })
        return
      }
      addToast?.({
        title: 'Reverted change',
        description: `Restored ${data.proposal?.featureName} in ${data.proposal?.envName}.`,
        type: 'success',
      })
      await loadActivity()
      onReverted?.()
    } catch (err) {
      addToast?.({
        title: 'Revert error',
        description: err.message,
        type: 'error',
      })
    } finally {
      setRevertingId(null)
    }
  }

  const badgeStyle = (eventType) => {
    if (eventType === 'applied') return 'bg-[#30d158]/15 text-[var(--sem-on-text)]'
    if (eventType === 'approved') return 'bg-[#0a84ff]/15 text-[var(--accent)]'
    if (eventType === 'reverted') return 'bg-[#ff9f0a]/15 text-[var(--sem-hold-text)]'
    if (eventType === 'rejected' || eventType === 'expired') {
      return 'bg-[#ff453a]/15 text-[var(--sem-off-text)]'
    }
    return 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
  }

  return (
    <div className="space-y-4" aria-live="polite">
      <div className="mac-panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
            <IconActivity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              Activity timeline
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Proposals, approvals, Flagsmith publishes, and reverts recorded on the server.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <IconLock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoComplete="off"
              name="flagplan-activity-pin"
              placeholder="Admin PIN"
              aria-label="Admin PIN for reverts"
              className="mac-input min-h-[44px] w-40 pl-8 pr-3 text-[13px]"
            />
          </div>
          <button
            type="button"
            onClick={loadActivity}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Refresh activity"
            aria-label="Refresh activity timeline"
          >
            <IconRefresh className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="mac-panel p-5">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-[var(--text-tertiary)]">
            No proposals or Flagsmith updates recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {events.map((ev) => {
              const statusBadge = inferEventStatusBadge(ev)
              return (
                <div
                  key={ev.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${badgeStyle(ev.eventType)}`}
                      >
                        {ev.eventType}
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-[var(--text-primary)]">
                        {ev.featureName}
                      </span>
                      {statusBadge && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${getLiveStatusBadgeClass(
                            statusBadge,
                          )}`}
                        >
                          {statusBadge}
                        </span>
                      )}
                      <span className="text-[12px] text-[var(--text-tertiary)]">
                        in {ev.envName}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--text-secondary)]">{ev.summary}</p>
                    <div className="font-mono text-[11px] text-[var(--text-tertiary)]">
                      {ev.timestamp} &bull; Proposal {ev.proposalId?.slice(0, 12)}
                    </div>
                  </div>

                  {ev.eventType === 'applied' && ev.proposalStatus === 'APPLIED' && (
                    <button
                      type="button"
                      disabled={revertingId === ev.proposalId}
                      onClick={() => handleRevert(ev.proposalId)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--sem-off)]/30 bg-[var(--sem-off)]/10 px-4 text-[13px] font-semibold text-[var(--sem-off-text)] transition-colors hover:bg-[var(--sem-off)]/15 disabled:opacity-50"
                    >
                      <IconRefresh
                        className={`h-4 w-4 ${
                          revertingId === ev.proposalId ? 'animate-spin' : ''
                        }`}
                      />
                      {revertingId === ev.proposalId ? 'Reverting…' : 'Revert'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
