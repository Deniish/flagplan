import { useState } from 'react'
import { Gift, Copy, Check } from 'lucide-react'

export default function ReferralBanner({ user, useEurVat, onApplyReferralInBag }) {
  const [copied, setCopied] = useState(false)
  const rewardLabel = useEurVat ? '€25' : '$25'
  const code = `ATELIER-${String(user?.id || 'USR_0001').toUpperCase().replace(/[^A-Z0-9]/g, '')}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-label="Creator referral program"
      className="atelier-card overflow-hidden p-6 sm:p-8"
    >
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-tint)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)]">
            <Gift strokeWidth={1.5} className="h-3.5 w-3.5" />
            <span>referral_program &middot; Active</span>
          </div>
          <h2 className="mt-3 text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Invite a Creator &mdash; Give {rewardLabel}, Get {rewardLabel}
          </h2>
          <p className="mt-1.5 text-[14px] text-[var(--ink-secondary)]">
            Share your personal studio code with colleagues building their desk setup. Both accounts receive an instant {rewardLabel} hardware credit on qualifying orders.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2">
            <span className="font-mono text-[13px] font-semibold text-[var(--ink-primary)]">
              {code}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              {copied ? (
                <>
                  <Check strokeWidth={1.75} className="h-3.5 w-3.5 text-[var(--sem-on-ink)]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy strokeWidth={1.5} className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onApplyReferralInBag(code)}
            className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-[var(--accent)] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Preview {rewardLabel} credit in bag
          </button>
        </div>
      </div>
    </section>
  )
}
