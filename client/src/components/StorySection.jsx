import { useEffect, useMemo, useRef, useState } from 'react'
import { IconCheck, IconShield, IconRefresh, IconUser } from './Icons'
import RolloutBoard from './RolloutBoard'
import { HERO_DOTS, HERO_SEGMENTS, countActiveDots } from '../data/rolloutDots'

const BEATS = [
  {
    id: 'preview',
    step: '01',
    title: 'Preview',
    summary:
      'Simulate who flips before anything touches production. Filter by cohort and dial rollout exposure across 1,200 user identities.',
  },
  {
    id: 'approve',
    step: '02',
    title: 'Approve',
    summary:
      'No accidental single-click ships. Guarded production writes require a deliberate 1-second hold confirmation and Admin PIN.',
  },
  {
    id: 'explain',
    step: '03',
    title: 'Explain',
    summary:
      'Trace every single evaluation step — environment default, segment match, and hash bucket — so support and engineers know why a user saw ON or OFF.',
  },
]

const EXAMPLE_TRACES = [
  {
    id: 'usr_0014',
    label: 'usr_0014 · Paid · EU',
    traits: { plan: 'paid', region: 'eu', beta_tester: 'false' },
    envDefault: 'OFF',
    segmentMatch: 'paying_customers (plan == "paid") -> Override ON',
    segmentMatched: true,
    rolloutBucket: 'Bucket 18 / 100 (<= 25% rollout)',
    bucketIncluded: true,
    finalResult: 'ON',
  },
  {
    id: 'usr_0107',
    label: 'usr_0107 · Free · US',
    traits: { plan: 'free', region: 'us', beta_tester: 'false' },
    envDefault: 'OFF',
    segmentMatch: 'None matched (checked paying_customers, beta_testers)',
    segmentMatched: false,
    rolloutBucket: 'Bucket 64 / 100 (> 25% rollout)',
    bucketIncluded: false,
    finalResult: 'OFF',
  },
]

const HOLD_MS = 1000
const RING_RADIUS = 10
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/**
 * Interactive Phase 3 Sticky Three-Beat Story: Preview, Approve, Explain.
 */
export default function StorySection({ isDark = false, activeBeatProp = null, onChangeBeat = null }) {
  const [internalBeat, setInternalBeat] = useState(0)
  const activeBeat = activeBeatProp !== null ? activeBeatProp : internalBeat
  const setActiveBeat = onChangeBeat || setInternalBeat
  const [traceProgress, setTraceProgress] = useState(0)
  const [beatCenters, setBeatCenters] = useState([68, 260, 452])
  const beatsContainerRef = useRef(null)
  const beatRefs = useRef([])
  const rafScrollRef = useRef(null)
  const manualJumpUntilRef = useRef(0)

  // Beat 1 (Preview) state
  const [previewSeg, setPreviewSeg] = useState('paid')
  const [previewPct, setPreviewPct] = useState(50)
  const previewCount = useMemo(
    () => countActiveDots(HERO_DOTS, previewSeg, previewPct),
    [previewSeg, previewPct],
  )

  // Beat 2 (Approve) press-and-hold 1s progress ring state
  const [holdProgress, setHoldProgress] = useState(0)
  const [isHolding, setIsHolding] = useState(false)
  const [isApproved, setIsApproved] = useState(false)
  const holdRafRef = useRef(null)
  const holdStartRef = useRef(0)

  // Beat 3 (Explain) example identity toggle
  const [exampleIdx, setExampleIdx] = useState(0)
  const activeTrace = EXAMPLE_TRACES[exampleIdx]

  // Measure beat card centers relative to beatsContainerRef for exact vertical trace spine alignment
  useEffect(() => {
    const measureCenters = () => {
      const container = beatsContainerRef.current
      if (!container) return
      const containerTop = container.getBoundingClientRect().top
      const next = BEATS.map((_, idx) => {
        const el = beatRefs.current[idx]
        if (!el) return idx * 192 + 68
        const rect = el.getBoundingClientRect()
        return rect.top - containerTop + rect.height / 2
      })
      setBeatCenters((prev) =>
        prev[0] === next[0] && prev[1] === next[1] && prev[2] === next[2] ? prev : next,
      )
    }

    measureCenters()
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureCenters) : null
    if (observer && beatsContainerRef.current) {
      observer.observe(beatsContainerRef.current)
      for (const el of beatRefs.current) {
        if (el) observer.observe(el)
      }
    }
    window.addEventListener('resize', measureCenters, { passive: true })
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measureCenters)
    }
  }, [])

  // Update vertical blue trace fill and active story beat dynamically on scroll
  useEffect(() => {
    const computeScrollTrace = () => {
      rafScrollRef.current = null
      const el0 = beatRefs.current[0]
      const el2 = beatRefs.current[BEATS.length - 1]
      if (!el0 || !el2) return

      const r0 = el0.getBoundingClientRect()
      const r2 = el2.getBoundingClientRect()
      const y0 = r0.top + r0.height / 2
      const y2 = r2.top + r2.height / 2
      const span = Math.max(1, y2 - y0)
      const anchorY = window.innerHeight * 0.46
      const clamped = Math.max(0, Math.min(1, (anchorY - y0) / span))
      setTraceProgress(clamped)

      if (performance.now() < manualJumpUntilRef.current) return

      const sectionEl = beatsContainerRef.current
      if (!sectionEl) return
      const secRect = sectionEl.getBoundingClientRect()
      if (secRect.bottom > 80 && secRect.top < window.innerHeight * 0.85) {
        if (clamped < 0.34) setActiveBeat(0)
        else if (clamped < 0.8) setActiveBeat(1)
        else setActiveBeat(2)
      }
    }

    const onScroll = () => {
      if (rafScrollRef.current === null) {
        rafScrollRef.current = requestAnimationFrame(computeScrollTrace)
      }
    }

    computeScrollTrace()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafScrollRef.current !== null) cancelAnimationFrame(rafScrollRef.current)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [setActiveBeat])

  useEffect(() => {
    return () => {
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current)
    }
  }, [])

  const stopHold = () => {
    setIsHolding(false)
    setHoldProgress(0)
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current)
      holdRafRef.current = null
    }
  }

  const startHold = () => {
    if (isApproved || isHolding) return
    setIsHolding(true)
    holdStartRef.current = performance.now()

    const tick = (now) => {
      const pct = Math.min(100, ((now - holdStartRef.current) / HOLD_MS) * 100)
      setHoldProgress(pct)
      if (pct >= 100) {
        stopHold()
        setIsApproved(true)
        return
      }
      holdRafRef.current = requestAnimationFrame(tick)
    }
    holdRafRef.current = requestAnimationFrame(tick)
  }

  const selectBeat = (idx) => {
    manualJumpUntilRef.current = performance.now() + 650
    setActiveBeat(idx)
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    beatRefs.current[idx]?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'center',
    })
  }

  const ringOffset = RING_CIRCUMFERENCE * (1 - holdProgress / 100)
  const spineTop = beatCenters[0]
  const spineHeight = Math.max(1, beatCenters[beatCenters.length - 1] - beatCenters[0])
  const completionThresholds = [0.34, 0.8, 0.96]

  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-2xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
          <span>Three-step safety workflow</span>
        </div>
        <h2 className="mt-4 text-[32px] font-semibold leading-tight tracking-[-0.025em] text-[var(--text-primary)] sm:text-[40px]">
          Preview it. Approve it. Explain it.
        </h2>
        <p className="mt-3 text-[16px] leading-relaxed text-[var(--text-secondary)]">
          Every flag change flows through simulation, deliberate human approval, and deterministic
          identity tracing.
        </p>
      </div>

      <div className="mt-14 grid items-start gap-8 lg:grid-cols-12 lg:gap-8">
        {/* Left Story Beats + Vertical Checkmark Trace Spine (between beat boxes and demo stage) */}
        <div ref={beatsContainerRef} className="relative flex items-stretch gap-4 sm:gap-6 lg:col-span-6">
          {/* Beat Boxes */}
          <div className="flex-1 space-y-6 lg:space-y-8">
            {BEATS.map((beat, idx) => {
              const isActive = activeBeat === idx
              const isCompleted =
                traceProgress >= completionThresholds[idx] || idx < activeBeat
              return (
                <div
                  key={beat.id}
                  ref={(el) => {
                    beatRefs.current[idx] = el
                  }}
                  data-beat-index={idx}
                >
                  <button
                    type="button"
                    onClick={() => selectBeat(idx)}
                    aria-current={isActive ? 'step' : undefined}
                    className={`mac-panel w-full p-6 text-left transition-all duration-200 ${
                      isActive
                        ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                        : isCompleted
                          ? 'border-[var(--accent)]/35 opacity-95 hover:opacity-100'
                          : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-semibold uppercase tracking-wider ${
                          isActive || isCompleted ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)]'
                        }`}
                      >
                        Beat {beat.step}
                      </span>
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                          <IconCheck className="h-3 w-3 stroke-[2.5]" />
                          <span>Completed</span>
                        </span>
                      ) : isActive ? (
                        <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                      ) : null}
                    </div>
                    <h3 className="mt-2 text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
                      {beat.title}
                    </h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                      {beat.summary}
                    </p>
                  </button>
                </div>
              )
            })}
          </div>

          {/* Vertical Dynamic Scroll Trace Line & Stoppers */}
          <div
            className="relative w-9 shrink-0 select-none sm:w-11"
            aria-label="Scroll progress checklist"
          >
            {/* Unfilled neutral vertical spine */}
            <div
              className="absolute left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-[var(--border-strong)]/50"
              style={{ top: `${spineTop}px`, height: `${spineHeight}px` }}
            >
              {/* Dynamically scroll-filled blue bar */}
              <div
                className="w-full rounded-full bg-[var(--accent)]"
                style={{ height: `${(traceProgress * 100).toFixed(2)}%` }}
              />
            </div>

            {/* Stopper / Breakpoint Nodes aligned to each Beat */}
            {BEATS.map((beat, idx) => {
              const isActive = activeBeat === idx
              const isCompleted =
                traceProgress >= completionThresholds[idx] || idx < activeBeat
              const nodeY = beatCenters[idx]

              return (
                <div
                  key={beat.id}
                  className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
                  style={{ top: `${nodeY}px` }}
                >
                  {/* Horizontal connector stem linking card to trace stopper */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute right-full top-1/2 -mr-0.5 h-[2px] w-3 -translate-y-1/2 rounded-full transition-colors duration-200 sm:w-4 ${
                      isCompleted || isActive ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]/60'
                    }`}
                  />

                  {/* Break / stopper halo ring interrupting the line cleanly around each milestone */}
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--landing-canvas)]">
                    <button
                      type="button"
                      onClick={() => selectBeat(idx)}
                      aria-label={`${beat.title} step ${isCompleted ? 'completed' : isActive ? 'active' : 'upcoming'}`}
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition-all duration-200 ${
                        isCompleted
                          ? 'bg-[var(--accent)] text-white shadow-xs'
                          : isActive
                            ? 'border-2 border-[var(--accent)] bg-[var(--bg-panel)] text-[var(--accent)] shadow-xs'
                            : 'border-2 border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--text-tertiary)] hover:border-[var(--accent)]/60'
                      }`}
                    >
                      {isCompleted ? (
                        <IconCheck className="h-3.5 w-3.5 stroke-[2.75]" />
                      ) : isActive ? (
                        <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Sticky Interactive Stage */}
        <div className="lg:sticky lg:top-24 lg:col-span-6">
          <div className="mac-panel overflow-hidden p-6">
            {activeBeat === 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <div className="text-[12px] font-medium text-[var(--accent)]">
                      01 &middot; Live Preview Demo
                    </div>
                    <h4 className="text-[17px] font-semibold text-[var(--text-primary)]">
                      Rollout Board Simulation
                    </h4>
                  </div>
                  <span className="rounded-lg bg-[var(--bg-panel-subtle)] px-2.5 py-1 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {previewCount.toLocaleString()} of 1,200 affected
                  </span>
                </div>

                <div className="mt-4 h-[250px] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/40">
                  <RolloutBoard
                    segmentId={previewSeg}
                    rolloutPct={previewPct}
                    pointerOrigin={{ col: 20, row: 15 }}
                    isDark={isDark}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {HERO_SEGMENTS.slice(0, 3).map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => setPreviewSeg(seg.id)}
                        className={`min-h-[40px] rounded-xl px-3 text-[12px] font-medium transition-colors duration-200 ${
                          previewSeg === seg.id
                            ? 'bg-[var(--accent)] text-white'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {seg.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {[15, 50, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setPreviewPct(pct)}
                        className={`min-h-[40px] rounded-xl px-3 font-mono text-[12px] font-semibold transition-colors duration-200 ${
                          previewPct === pct
                            ? 'bg-[#30d158]/20 text-[var(--sem-on-text)] ring-1 ring-[#30d158]/40'
                            : 'border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeBeat === 1 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <div className="text-[12px] font-medium text-[var(--accent)]">
                      02 &middot; Approval Gate Demo
                    </div>
                    <h4 className="text-[17px] font-semibold text-[var(--text-primary)]">
                      Hold-to-Confirm Guardrail
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ff9f0a]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--sem-hold-text)]">
                    <IconShield className="h-3.5 w-3.5" />
                    PIN-gated publish
                  </span>
                </div>

                <div className="mt-5 space-y-3 rounded-xl bg-[var(--bg-panel-subtle)] p-4 text-[13px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Target flag</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      new_checkout
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Environment</span>
                    <span className="font-medium text-[var(--text-primary)]">Production</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Change</span>
                    <span className="font-mono font-semibold text-[var(--sem-on-text)]">
                      OFF &rarr; ON (25% canary)
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {isApproved ? (
                    <>
                      <div className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#30d158]/35 bg-[#30d158]/15 px-5 text-[14px] font-semibold text-[var(--sem-on-text)]">
                        <IconCheck className="h-4 w-4" />
                        <span>Approved &amp; queued for publish</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsApproved(false)}
                        className="inline-flex min-h-[52px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <IconRefresh className="h-3.5 w-3.5" />
                        <span>Reset demo</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onPointerDown={startHold}
                      onPointerUp={stopHold}
                      onPointerLeave={stopHold}
                      onPointerCancel={stopHold}
                      onKeyDown={(e) => {
                        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                          e.preventDefault()
                          startHold()
                        }
                      }}
                      onKeyUp={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') {
                          e.preventDefault()
                          stopHold()
                        }
                      }}
                      aria-label="Press and hold for 1 second to approve sample change"
                      className="inline-flex min-h-[52px] w-full select-none items-center justify-center gap-3 rounded-xl bg-[var(--accent)] px-6 text-[14px] font-semibold text-white transition-colors duration-200 hover:bg-[var(--accent-hover)]"
                    >
                      {/* 1-second SVG progress ring */}
                      <svg
                        width="26"
                        height="26"
                        viewBox="0 0 26 26"
                        aria-hidden="true"
                        className="-rotate-90"
                      >
                        <circle
                          cx="13"
                          cy="13"
                          r={RING_RADIUS}
                          fill="none"
                          stroke="rgba(255,255,255,0.28)"
                          strokeWidth="2.5"
                        />
                        <circle
                          cx="13"
                          cy="13"
                          r={RING_RADIUS}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeDasharray={RING_CIRCUMFERENCE}
                          strokeDashoffset={ringOffset}
                        />
                      </svg>
                      <span>
                        {isHolding
                          ? `Keep holding… ${Math.round(holdProgress)}%`
                          : 'Hold 1s to approve'}
                      </span>
                    </button>
                  )}
                </div>
                <p className="mt-2.5 text-center text-[11px] text-[var(--text-tertiary)]">
                  Press and hold with pointer, touch, or Space / Enter key for 1 second.
                </p>
              </div>
            )}

            {activeBeat === 2 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <div className="text-[12px] font-medium text-[var(--accent)]">
                      03 &middot; FlagTrace Evaluation
                    </div>
                    <h4 className="text-[17px] font-semibold text-[var(--text-primary)]">
                      Why a user sees ON or OFF
                    </h4>
                  </div>
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                    Example
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {EXAMPLE_TRACES.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setExampleIdx(idx)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 font-mono text-[12px] font-medium transition-colors duration-200 ${
                        exampleIdx === idx
                          ? 'bg-[var(--accent)] text-white'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <IconUser className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/65 p-3.5">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                      1. Environment default
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[13px]">
                      <span className="text-[var(--text-secondary)]">Production baseline</span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {activeTrace.envDefault}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/65 p-3.5">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                      2. Segment match
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-mono text-[12px] text-[var(--text-primary)]">
                        {activeTrace.segmentMatch}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          activeTrace.segmentMatched
                            ? 'bg-[#30d158]/15 text-[var(--sem-on-text)]'
                            : 'bg-[var(--bg-panel)] text-[var(--text-tertiary)]'
                        }`}
                      >
                        {activeTrace.segmentMatched ? 'Matched' : 'Skipped'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/65 p-3.5">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                      3. Rollout bucket
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-mono text-[12px] text-[var(--text-primary)]">
                        {activeTrace.rolloutBucket}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          activeTrace.bucketIncluded
                            ? 'bg-[#30d158]/15 text-[var(--sem-on-text)]'
                            : 'bg-[var(--bg-panel)] text-[var(--text-tertiary)]'
                        }`}
                      >
                        {activeTrace.bucketIncluded ? 'Included' : 'Outside'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-4 py-3 text-[13px]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Evaluated value (Example)
                  </span>
                  <span
                    className={`rounded-full px-3 py-0.5 font-mono text-[12px] font-semibold ${
                      activeTrace.finalResult === 'ON'
                        ? 'bg-[#30d158]/20 text-[var(--sem-on-text)]'
                        : 'bg-[var(--bg-panel)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {activeTrace.finalResult}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
