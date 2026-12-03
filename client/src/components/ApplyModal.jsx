import { useState, useEffect, useRef, useCallback } from 'react'
import { IconCheckCircle, IconX, IconShield, IconRefresh, IconLock } from './Icons'

const HOLD_DURATION_MS = 1000

export default function ApplyModal({
  isOpen,
  onClose,
  feature,
  env,
  targetSegment = null,
  proposedChange,
  applyDisabledReason = '',
  proposal,
  isCreatingProposal = false,
  proposalError = '',
  proposedState,
  rolloutPercentage = 100,
  summary,
  aiReview,
  onConfirmApply,
  onRevertApplied,
  isApplying,
  isReverting = false,
  applyResult,
  revertResult,
  diffSummarySlot = null,
}) {
  const [holdProgress, setHoldProgress] = useState(0)
  const [isHolding, setIsHolding] = useState(false)
  const [pin, setPin] = useState('')
  const [revertPin, setRevertPin] = useState('')
  const holdRafRef = useRef(null)
  const holdStartRef = useRef(0)
  const triggeredRef = useRef(false)

  const stopHold = useCallback(() => {
    setIsHolding(false)
    setHoldProgress(0)
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current)
      holdRafRef.current = null
    }
  }, [])

  const handleClose = useCallback(() => {
    stopHold()
    triggeredRef.current = false
    setPin('')
    setRevertPin('')
    onClose()
  }, [stopHold, onClose])

  useEffect(() => {
    return () => {
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current)
    }
  }, [])

  const canConfirm =
    !isApplying &&
    !isCreatingProposal &&
    Boolean(proposal) &&
    Boolean(pin.trim()) &&
    !applyDisabledReason

  const startHold = () => {
    if (!canConfirm || isHolding) return
    triggeredRef.current = false
    setIsHolding(true)
    holdStartRef.current = performance.now()

    const tick = (now) => {
      const elapsed = now - holdStartRef.current
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100)
      setHoldProgress(pct)
      if (pct >= 100) {
        stopHold()
        if (!triggeredRef.current) {
          triggeredRef.current = true
          const submittedPin = pin.trim()
          setPin('')
          if (submittedPin) {
            onConfirmApply(submittedPin)
          }
        }
        return
      }
      holdRafRef.current = requestAnimationFrame(tick)
    }

    holdRafRef.current = requestAnimationFrame(tick)
  }

  const handleKeyDown = (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault()
      startHold()
    }
  }

  const handleKeyUp = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      stopHold()
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-sheet-title"
    >
      <div
        className="sheet-spring w-full max-w-lg rounded-t-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6 sm:rounded-2xl"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-panel-subtle)] text-[var(--sem-hold)]">
              <IconShield className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-[var(--text-tertiary)]">
                Server-enforced approval
              </div>
              <h3
                id="approval-sheet-title"
                className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]"
              >
                Approve proposal
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close approval sheet"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        {revertResult ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]">
              <IconRefresh className="h-5 w-5" />
            </div>
            <h4 className="mt-3 text-[17px] font-semibold text-[var(--text-primary)]">
              Reverted in Flagsmith
            </h4>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              <span className="font-mono font-medium text-[var(--text-primary)]">{feature?.name}</span>{' '}
              was restored in {env?.name}.
            </p>
            <div className="mt-4 space-y-1 rounded-xl bg-[var(--bg-panel-subtle)] p-3 text-left font-mono text-[12px] text-[var(--text-secondary)]">
              <div>Proposal: {proposal?.id}</div>
              <div>Reverted: {revertResult.revertedAt}</div>
              <div>
                Restored:{' '}
                {proposal?.previousState?.kind &&
                proposal.previousState.kind !== 'ENV_DEFAULT' &&
                !proposal.previousState.existed
                  ? 'Removed Flagsmith override (env default)'
                  : proposal?.previousState?.enabled
                    ? 'Enabled'
                    : 'Disabled'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[var(--accent)] text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Done
            </button>
          </div>
        ) : applyResult ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#30d158]/15 text-[var(--sem-on-text)]">
              <IconCheckCircle className="h-6 w-6" />
            </div>
            <h4 className="mt-3 text-[17px] font-semibold text-[var(--text-primary)]">
              Published to Flagsmith
            </h4>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              <span className="font-mono font-medium text-[var(--text-primary)]">{feature?.name}</span>{' '}
              is now live in {env?.name}.
            </p>
            <div className="mt-4 space-y-1 rounded-xl bg-[var(--bg-panel-subtle)] p-3 text-left font-mono text-[12px] text-[var(--text-secondary)]">
              <div>Proposal: {proposal?.id}</div>
              {applyResult.result?.version && <div>Version: {applyResult.result.version}</div>}
              {applyResult.result?.rolloutSegmentName && (
                <div>Rollout segment: {applyResult.result.rolloutSegmentName}</div>
              )}
              <div>Published: {applyResult.appliedAt}</div>
              <div>
                State: {proposedState?.enabled ? `Enabled (${rolloutPercentage}%)` : 'Disabled'}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const submittedRevertPin = revertPin.trim()
                if (!submittedRevertPin || isReverting) return
                setRevertPin('')
                onRevertApplied(submittedRevertPin)
              }}
              className="mt-5 space-y-2.5 text-left"
            >
              <div>
                <label
                  htmlFor="revert-admin-pin-input"
                  className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  <IconLock className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                  Re-enter Admin PIN to revert immediately
                </label>
                <input
                  id="revert-admin-pin-input"
                  type="password"
                  value={revertPin}
                  onChange={(e) => setRevertPin(e.target.value)}
                  autoComplete="off"
                  name="flagplan-revert-pin"
                  placeholder="Enter ADMIN_PIN to unlock revert"
                  className="mac-input mt-1 min-h-[42px] w-full px-3.5 text-[13px]"
                />
              </div>
              <div className="flex gap-2.5">
                <button
                  type="submit"
                  disabled={isReverting || !revertPin.trim()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--sem-off)]/30 bg-[var(--sem-off)]/10 text-[13px] font-semibold text-[var(--sem-off-text)] transition-colors hover:bg-[var(--sem-off)]/15 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <IconRefresh className={`h-4 w-4 ${isReverting ? 'animate-spin' : ''}`} />
                  {isReverting ? 'Reverting…' : 'Revert change'}
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[44px] flex-1 rounded-xl bg-[var(--accent)] text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  Done
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {diffSummarySlot}

            {isCreatingProposal ? (
              <div className="rounded-xl bg-[var(--bg-panel-subtle)] p-4 text-center text-[13px] text-[var(--text-secondary)]">
                Creating proposal and verifying live Flagsmith state…
              </div>
            ) : proposalError ? (
              <div className="rounded-xl border border-[var(--sem-off)]/30 bg-[var(--sem-off)]/10 p-3 text-[13px] text-[var(--sem-off-text)]">
                {proposalError}
              </div>
            ) : (
              <div className="space-y-2 rounded-xl bg-[var(--bg-panel-subtle)] p-3.5 text-[13px] tabular-nums">
                {proposal && (
                  <div className="flex justify-between border-b border-[var(--border-hairline)] pb-1.5">
                    <span className="text-[var(--text-secondary)]">Proposal</span>
                    <span className="font-mono text-[12px] text-[var(--text-primary)]">
                      {proposal.id.slice(0, 14)}…
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="shrink-0 text-[var(--text-secondary)]">Flag</span>
                  <span className="min-w-0 text-right font-mono font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {feature?.name}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="shrink-0 text-[var(--text-secondary)]">Environment</span>
                  <span className="min-w-0 text-right font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {env?.name}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="shrink-0 text-[var(--text-secondary)]">Change type</span>
                  <span className="min-w-0 text-right font-mono text-[12px] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {proposedState?.enabled && rolloutPercentage < 100
                      ? `PARTIAL_ROLLOUT (${rolloutPercentage}%)`
                      : proposedChange?.type || 'ENV_DEFAULT'}
                  </span>
                </div>
                {targetSegment && (
                  <div className="flex justify-between gap-3">
                    <span className="shrink-0 text-[var(--text-secondary)]">Target segment</span>
                    <span className="min-w-0 text-right font-mono text-[12px] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      {targetSegment.name}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Proposed state</span>
                  <span
                    className={`font-semibold ${
                      proposedState?.enabled
                        ? 'text-[var(--sem-on-text)]'
                        : 'text-[var(--sem-off-text)]'
                    }`}
                  >
                    {proposedState?.enabled ? `Enabled (${rolloutPercentage}%)` : 'Disabled'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Blast radius</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {(proposal?.simulationSummary?.overallPercentage ?? summary?.overallPercentage ?? 0)}% (
                    {proposal?.simulationSummary?.totalAffected ?? summary?.totalAffected ?? 0} users)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Risk verdict</span>
                  <span className="font-medium text-[var(--sem-hold-text)]">
                    {aiReview?.riskLevel || 'LOW'} ({aiReview?.riskScore ?? 15}/100)
                  </span>
                </div>
              </div>
            )}

            {applyDisabledReason && (
              <div className="rounded-xl bg-[var(--sem-hold)]/12 px-3.5 py-2.5 text-[12px] text-[var(--sem-hold-text)]">
                {applyDisabledReason}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-pin-input"
                className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-primary)]"
              >
                <IconLock className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                Admin PIN
              </label>
              <input
                id="admin-pin-input"
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoComplete="off"
                name="flagplan-approve-pin"
                placeholder="Enter ADMIN_PIN to unlock confirmation"
                className="mac-input mt-1.5 min-h-[44px] w-full px-3.5 text-[14px]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-transparent px-4 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>

              {/* Press and hold for 1 second button */}
              <button
                type="button"
                disabled={!canConfirm}
                onPointerDown={startHold}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onPointerCancel={stopHold}
                onKeyDown={handleKeyDown}
                onKeyUp={handleKeyUp}
                aria-label="Press and hold for 1 second to approve and apply"
                className="relative min-h-[44px] flex-1 select-none overflow-hidden rounded-xl bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span
                  className="pointer-events-none absolute inset-y-0 left-0 bg-black/25 transition-none"
                  style={{ width: `${holdProgress}%` }}
                />
                <span className="relative z-10 flex items-center justify-center gap-2">
                  {isApplying ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Applying…
                    </>
                  ) : isHolding ? (
                    `Keep holding… ${Math.round(holdProgress)}%`
                  ) : (
                    'Hold 1s to approve & apply'
                  )}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
