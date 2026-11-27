import { useState, useEffect } from 'react'
import { IconCheckCircle, IconX, IconShield, IconRefresh } from './Icons'

export default function ApplyModal({
  isOpen,
  onClose,
  feature,
  env,
  proposedChange,
  applyDisabledReason = '',
  proposal,
  isCreatingProposal = false,
  proposalError = '',
  proposedState,
  rolloutPercentage = 100,
  summary,
  aiReview,
  adminPin,
  onChangeAdminPin,
  onConfirmApply,
  onRevertApplied,
  isApplying,
  isReverting = false,
  applyResult,
  revertResult,
}) {
  const [confirmed, setConfirmed] = useState(false)

  useEffect(() => {
    if (isOpen) setConfirmed(false)
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="relative w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600">
              <IconShield className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                Server-Enforced Approval Gate
              </span>
              <h3 className="font-display text-base font-bold text-slate-900">
                Human-in-the-Loop Proposal
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        {revertResult ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700">
              <IconRefresh className="h-5 w-5" />
            </div>
            <h4 className="mt-3 font-display text-base font-bold text-slate-900">
              Change Reverted in Flagsmith
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-800">{feature?.name}</span> has been
              restored to its previous state in <span className="font-semibold text-slate-800">{env?.name}</span>.
            </p>
            <div className="mt-4 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left font-mono text-[11px] text-slate-600">
              <div>Proposal ID: {proposal?.id}</div>
              <div>Reverted At: {revertResult.revertedAt}</div>
              <div>
                Restored State: {proposal?.previousState?.enabled ? 'ENABLED' : 'DISABLED'}
              </div>
            </div>
            <button
              onClick={onClose}
              className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              Done
            </button>
          </div>
        ) : applyResult ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-teal-200 bg-teal-50 text-teal-600">
              <IconCheckCircle className="h-6 w-6" />
            </div>
            <h4 className="mt-3 font-display text-base font-bold text-slate-900">
              Published to Flagsmith
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-800">{feature?.name}</span> is now live in{' '}
              <span className="font-semibold text-slate-800">{env?.name}</span>.
            </p>
            <div className="mt-4 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left font-mono text-[11px] text-slate-600">
              <div>Proposal ID: {proposal?.id}</div>
              {applyResult.result?.version && (
                <div>Version UUID: {applyResult.result.version}</div>
              )}
              <div>Published At: {applyResult.appliedAt}</div>
              <div>State: {proposedState?.enabled ? 'ENABLED' : 'DISABLED'}</div>
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={onRevertApplied}
                disabled={isReverting}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 py-2.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
              >
                <IconRefresh className={`h-3.5 w-3.5 ${isReverting ? 'animate-spin' : ''}`} />
                {isReverting ? 'Reverting...' : 'Undo / Revert'}
              </button>
              <button
                onClick={onClose}
                className="flex-1 rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-xs leading-relaxed text-slate-600">
              Approving locks and applies the server-stored proposal directly to Flagsmith.
            </p>

            {isCreatingProposal ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Creating server proposal and verifying live Flagsmith baseline...
              </div>
            ) : proposalError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {proposalError}
              </div>
            ) : (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs tabular-nums">
                {proposal && (
                  <div className="flex justify-between border-b border-slate-200/80 pb-1.5">
                    <span className="text-slate-500">Proposal ID</span>
                    <span className="font-mono text-[11px] font-semibold text-slate-700">
                      {proposal.id.slice(0, 13)}...
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Target Feature</span>
                  <span className="font-mono font-semibold text-slate-900">{feature?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Environment</span>
                  <span className="font-semibold text-slate-900">{env?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Change Type</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {proposedChange?.type || 'ENV_DEFAULT'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Proposed State</span>
                  <span
                    className={`font-semibold ${
                      proposedState?.enabled ? 'text-teal-600' : 'text-red-600'
                    }`}
                  >
                    {proposedState?.enabled ? `ENABLED (${rolloutPercentage}%)` : 'DISABLED (0%)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Simulated Blast Radius</span>
                  <span className="font-semibold text-slate-900">
                    {(proposal?.simulationSummary?.overallPercentage ?? summary?.overallPercentage ?? 0)}% (
                    {proposal?.simulationSummary?.totalAffected ?? summary?.totalAffected ?? 0} users)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Safety Risk Score</span>
                  <span className="font-semibold text-amber-700">
                    {aiReview?.riskLevel || 'LOW'} ({aiReview?.riskScore ?? 15}/100)
                  </span>
                </div>
              </div>
            )}

            {applyDisabledReason && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {applyDisabledReason}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Admin PIN (<code className="font-mono text-[11px] font-normal text-slate-500">ADMIN_PIN</code>)
              </label>
              <input
                type="password"
                value={adminPin}
                onChange={(e) => onChangeAdminPin(e.target.value)}
                placeholder="Enter server ADMIN_PIN to authorize apply"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-hidden"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs text-slate-700 transition-colors hover:bg-slate-50">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                disabled={Boolean(applyDisabledReason) || !proposal}
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                I have reviewed the simulated blast radius and approve publishing this change to{' '}
                <span className="font-semibold">{env?.name}</span>.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !confirmed ||
                  isApplying ||
                  isCreatingProposal ||
                  !proposal ||
                  !adminPin.trim() ||
                  Boolean(applyDisabledReason)
                }
                onClick={onConfirmApply}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50"
              >
                {isApplying ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Publishing...
                  </>
                ) : (
                  'Approve & Apply'
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
