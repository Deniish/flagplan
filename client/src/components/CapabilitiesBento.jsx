import { useState } from 'react'
import { glyph, getSignalSpec } from '../utils/signalGlyph'

const CAPABILITIES = [
  {
    id: 'simulator',
    title: 'Simulator',
    line: 'Preview cohort blast radius across 1,200 seeded identities before publishing.',
    span: 'md:col-span-4',
    detail: '40x30 population matrix · segment shares',
  },
  {
    id: 'ai_risk_review',
    title: 'AI risk review',
    line: 'Score blast radius 0–100 with operational hazards and a 3-phase rollout ladder.',
    span: 'md:col-span-2',
    detail: 'Pre-flight safety check',
  },
  {
    id: 'approval_pin',
    title: 'Approval with PIN',
    line: 'Gate live writes behind 10-minute proposals, 1-second hold confirmation, and Admin PIN.',
    span: 'md:col-span-3',
    detail: 'Single-use proposal lock',
  },
  {
    id: 'flagtrace',
    title: 'FlagTrace',
    line: 'Inspect any user ID to see the exact environment default, segment match, or bucket win.',
    span: 'md:col-span-3',
    detail: 'Per-user evaluation path',
  },
  {
    id: 'drift',
    title: 'Drift',
    line: 'Compare flag states side-by-side across environments and stage an immediate sync.',
    span: 'md:col-span-2',
    detail: 'Cross-environment parity',
  },
  {
    id: 'activity_revert',
    title: 'Activity and revert',
    line: 'Review every proposal and publish event, then roll back applied changes in one click.',
    span: 'md:col-span-4',
    detail: 'Audit log · PIN-protected rollback',
  },
]

const STARTER_FLAG_NAMES = [
  'new_checkout',
  'ai_recommendations',
  'dark_mode',
  'eu_pricing_banner',
  'one_click_reorder',
  'referral_program',
  'fast_search',
]

/**
 * Phase 4 Bento Grid showcasing FlagPlan's 6 real capabilities and deterministic
 * signal-flag glyphs for the 7 starter flags.
 */
export default function CapabilitiesBento() {
  const [selectedFlag, setSelectedFlag] = useState(STARTER_FLAG_NAMES[0])
  const selectedSpec = getSignalSpec(selectedFlag)

  return (
    <section id="capabilities" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-20 sm:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
          <span>Complete release toolset</span>
        </div>
        <h2 className="mt-4 text-[32px] font-semibold leading-tight tracking-[-0.025em] text-[var(--text-primary)] sm:text-[40px]">
          Everything required before flipping a flag.
        </h2>
        <p className="mt-3 text-[16px] leading-relaxed text-[var(--text-secondary)]">
          Deterministic hashing, AI hazard scoring, drift comparison, and reversible audit trails
          inside one focused workspace.
        </p>
      </div>

      {/* 6-Card Bento Grid */}
      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-6">
        {CAPABILITIES.map((cap) => (
          <article
            key={cap.id}
            className={`mac-panel flex flex-col justify-between p-6 transition-colors duration-200 hover:border-[var(--border-strong)] ${cap.span}`}
          >
            <div className="flex items-start justify-between gap-4">
              {glyph(cap.id, { size: 40 })}
              <span className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/70 px-2.5 py-1 font-mono text-[11px] text-[var(--text-tertiary)]">
                {cap.detail}
              </span>
            </div>

            <div className="mt-6">
              <h3 className="text-[19px] font-semibold tracking-tight text-[var(--text-primary)]">
                {cap.title}
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                {cap.line}
              </p>
            </div>
          </article>
        ))}
      </div>

      {/* Deterministic Signal-Flag Tile Row (7 starter flags) */}
      <div className="mac-panel mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h3 className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
              Toggle-Wars flag identity
            </h3>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Each flag name hashes into a crisp pixel waving banner for icons, dividers, and loading states.
            </p>
          </div>
          <span className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
            {selectedFlag} &middot; {selectedSpec.pattern}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {STARTER_FLAG_NAMES.map((flagName) => {
            const active = selectedFlag === flagName
            const spec = getSignalSpec(flagName)
            return (
              <button
                key={flagName}
                type="button"
                onClick={() => setSelectedFlag(flagName)}
                aria-pressed={active}
                className={`flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center transition-colors duration-200 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-selected)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/50 hover:bg-[var(--bg-hover)]'
                }`}
              >
                {glyph(flagName, { size: 36 })}
                <span className="w-full truncate font-mono text-[11px] font-medium text-[var(--text-primary)]">
                  {flagName}
                </span>
                <span className="text-[10px] capitalize text-[var(--text-tertiary)]">
                  {spec.pattern}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
