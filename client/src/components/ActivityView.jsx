import { useEffect, useState, useCallback } from 'react'
import { IconActivity, IconRefresh } from './Icons'
import { Skeleton } from './Skeleton'

export default function ActivityView({ adminPin, onChangeAdminPin, onReverted, addToast }) {
  const [events, setEvents] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [revertingId, setRevertingId] = useState(null)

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
    if (!adminPin.trim()) {
      addToast?.({
        title: 'Admin PIN required',
        description: 'Enter ADMIN_PIN above before reverting an applied change.',
        type: 'warning',
      })
      return
    }
    setRevertingId(proposalId)
    try {
      const res = await fetch(`/api/proposals/${proposalId}/revert`, {
        method: 'POST',
        headers: { 'x-admin-pin': adminPin },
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
    if (eventType === 'applied') return 'border-teal-200 bg-teal-50 text-teal-700'
    if (eventType === 'approved') return 'border-sky-200 bg-sky-50 text-sky-700'
    if (eventType === 'reverted') return 'border-amber-200 bg-amber-50 text-amber-700'
    if (eventType === 'rejected' || eventType === 'expired') {
      return 'border-red-200 bg-red-50 text-red-700'
    }
    return 'border-slate-200 bg-slate-50 text-slate-600'
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <IconActivity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Audit Activity Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Chronological record of proposals, approvals, live Flagsmith writes, and reverts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="password"
            value={adminPin}
            onChange={(e) => onChangeAdminPin(e.target.value)}
            placeholder="Admin PIN for reverts"
            className="w-40 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={loadActivity}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            title="Refresh activity"
          >
            <IconRefresh className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No proposal or apply events recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badgeStyle(ev.eventType)}`}
                    >
                      {ev.eventType}
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {ev.featureName}
                    </span>
                    <span className="text-[11px] text-slate-400">in {ev.envName}</span>
                  </div>
                  <p className="text-xs text-slate-600">{ev.summary}</p>
                  <div className="font-mono text-[10px] text-slate-400">
                    {ev.timestamp} &bull; Proposal {ev.proposalId?.slice(0, 12)}
                  </div>
                </div>

                {ev.eventType === 'applied' && ev.proposalStatus === 'APPLIED' && (
                  <button
                    type="button"
                    disabled={revertingId === ev.proposalId}
                    onClick={() => handleRevert(ev.proposalId)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <IconRefresh
                      className={`h-3.5 w-3.5 ${
                        revertingId === ev.proposalId ? 'animate-spin' : ''
                      }`}
                    />
                    {revertingId === ev.proposalId ? 'Reverting...' : 'Revert'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
