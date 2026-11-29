import { useEffect, useMemo, useRef, useState } from 'react'
import { IconArrowRight, IconSun, IconMoon } from './Icons'
import RolloutBoard from './RolloutBoard'
import StorySection from './StorySection'
import CapabilitiesBento from './CapabilitiesBento'
import { SignalDivider } from './SignalGlyph'
import FlagPlanLogo from './FlagPlanLogo'
import { glyph } from '../utils/signalGlyph'
import { HERO_DOTS, HERO_SEGMENTS, countActiveDots } from '../data/rolloutDots'

const CURRENT_YEAR = new Date().getFullYear()

const HERO_FLAG_TILES = [
  { name: 'new_checkout', defaultSegment: 'paid', defaultPct: 30 },
  { name: 'ai_recommendations', defaultSegment: 'paid', defaultPct: 50 },
  { name: 'dark_mode', defaultSegment: 'all', defaultPct: 100 },
  { name: 'eu_pricing_banner', defaultSegment: 'eu', defaultPct: 100 },
  { name: 'one_click_reorder', defaultSegment: 'paid', defaultPct: 45 },
  { name: 'referral_program', defaultSegment: 'all', defaultPct: 30 },
  { name: 'fast_search', defaultSegment: 'beta', defaultPct: 80 },
]

/**
 * FlagPlan public Landing Page (/):
 * - Sticky translucent nav matching exact layout ('Preview | Approve | Explain' + auth-aware CTA)
 * - Two-column Hero with full-bleed 3D Three.js Flip-Dot Rollout Board, left controls card,
 *   giant green tabular counter + 3-state legend, and right-hand 7-flag Toggle Wars tile strip
 * - Sticky Three-Beat Story, 6-Card Bento Grid, and Footer
 */
export default function LandingPage({
  isLoggedIn = false,
  theme,
  onToggleTheme,
  onNavigate,
}) {
  const isDark = theme === 'dark'

  const [selectedSegment, setSelectedSegment] = useState('paid')
  const [rolloutPct, setRolloutPct] = useState(30)
  const [selectedHeroFlag, setSelectedHeroFlag] = useState('new_checkout')
  const [storyBeat, setStoryBeat] = useState(0)

  const activeCount = useMemo(
    () => countActiveDots(HERO_DOTS, selectedSegment, rolloutPct),
    [selectedSegment, rolloutPct],
  )

  // Accessible screen-reader announcement throttled to update at most once per second
  const [announcedText, setAnnouncedText] = useState(
    `${activeCount} of 1,200 shoppers get it at ${rolloutPct}% rollout`,
  )
  const latestAnnounceMsgRef = useRef('')
  const announceTimerRef = useRef(null)

  useEffect(() => {
    latestAnnounceMsgRef.current = `${activeCount} of 1,200 shoppers get it at ${rolloutPct}% rollout`
    if (!announceTimerRef.current) {
      announceTimerRef.current = setTimeout(() => {
        announceTimerRef.current = null
        setAnnouncedText(latestAnnounceMsgRef.current)
      }, 1000)
    }
  }, [activeCount, rolloutPct])

  useEffect(() => {
    return () => {
      if (announceTimerRef.current) clearTimeout(announceTimerRef.current)
    }
  }, [])

  const scrollToSection = (id) => {
    const el = document.getElementById(id)
    if (!el) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }

  const jumpToBeat = (beatIndex) => {
    setStoryBeat(beatIndex)
    const beatEl = document.querySelector(`[data-beat-index="${beatIndex}"]`)
    if (beatEl) {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      beatEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
      return
    }
    scrollToSection('how-it-works')
  }

  const handleSelectHeroFlagTile = (tile) => {
    setSelectedHeroFlag(tile.name)
    setSelectedSegment(tile.defaultSegment)
    setRolloutPct(tile.defaultPct)
  }

  return (
    <div className="min-h-screen bg-[var(--landing-canvas)] text-[var(--text-primary)]">
      {/* Sticky Translucent Navigation (blur strictly on nav only) */}
      <header className="mac-chrome sticky top-0 z-40 border-b border-[var(--border-hairline)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-2.5">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate?.('/')}
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1 text-left transition-opacity hover:opacity-85"
            >
              <FlagPlanLogo size={26} />
              <span className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
                FlagPlan
              </span>
            </button>

            <nav aria-label="Primary landing navigation" className="hidden items-center gap-1 md:flex">
              {[
                { label: 'Preview', beat: 0 },
                { label: 'Approve', beat: 1 },
                { label: 'Explain', beat: 2 },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => jumpToBeat(item.beat)}
                  className="min-h-[40px] rounded-xl px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-200 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {item.label}
                </button>
              ))}
              <span className="mx-1 h-3.5 w-px bg-[var(--border-hairline)]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="min-h-[40px] rounded-xl px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-200 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Capabilities
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('signal-flags')}
                className="min-h-[40px] rounded-xl px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-200 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Signal Flags
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[13px] text-[var(--text-secondary)] transition-colors duration-200 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {isDark ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
            </button>

            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => onNavigate?.('/dashboard')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-5 text-[13px] font-semibold transition-opacity hover:opacity-90 ${
                  isDark ? 'bg-[#f5f5f7] text-[#1d1d1f]' : 'bg-[#1d1d1f] text-white'
                }`}
              >
                <span>Open dashboard</span>
                <IconArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate?.('/login')}
                  className="inline-flex min-h-[40px] items-center rounded-full px-3.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-200 hover:bg-[var(--bg-hover)]"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('/register')}
                  className={`inline-flex min-h-[40px] items-center rounded-full px-5 text-[13px] font-semibold transition-opacity hover:opacity-90 ${
                    isDark ? 'bg-[#f5f5f7] text-[#1d1d1f]' : 'bg-[#1d1d1f] text-white'
                  }`}
                >
                  Get started
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Asymmetric Hero with Full-Bleed Edge-to-Edge Rollout Board */}
        <section className="relative overflow-hidden border-b border-[var(--border-hairline)]">
          {/* Full-bleed Three.js 40x30 Flip-Dot Board (visible edge-to-edge across left & right) */}
          <div className="pointer-events-none absolute inset-0">
            <RolloutBoard
              segmentId={selectedSegment}
              rolloutPct={rolloutPct}
              pointerOrigin={{ col: 28, row: 14 }}
              isDark={isDark}
            />
            {/* Soft left readability feather without hiding edge dots cleanly */}
            <div
              className="absolute inset-0"
              style={{
                background: isDark
                  ? 'radial-gradient(ellipse 56% 74% at 24% 48%, rgba(28,28,30,0.78) 0%, rgba(28,28,30,0.42) 58%, rgba(28,28,30,0.08) 100%)'
                  : 'radial-gradient(ellipse 56% 74% at 24% 48%, rgba(245,245,247,0.82) 0%, rgba(245,245,247,0.48) 58%, rgba(245,245,247,0.06) 100%)',
              }}
            />
          </div>

          <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-end gap-10 px-6 py-14 sm:py-20 lg:min-h-[calc(100vh-66px)] lg:grid-cols-12">
            {/* Left Column: Display Type, CTAs & Rollout Controls Card */}
            <div className="lg:col-span-6">
              <h1 className="max-w-xl text-[clamp(2.75rem,5.2vw,4.5rem)] font-semibold leading-[1.03] tracking-[-0.035em] text-[var(--text-primary)]">
                See who a flag change touches. Before you ship it.
              </h1>

              <p className="mt-5 max-w-md text-[16px] leading-relaxed text-[var(--text-secondary)]">
                Preview the blast radius, get a risk review, approve with a person in the loop, then
                apply to Flagsmith.
              </p>

              {/* Pill CTAs matching exact reference hierarchy */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate?.('/register')}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-[var(--accent)] px-6 text-[14px] font-semibold text-white transition-colors duration-200 hover:bg-[var(--accent-hover)]"
                >
                  Get started
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate?.('/login')}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)]/70 px-6 text-[14px] font-medium text-[var(--text-primary)] transition-colors duration-200 hover:bg-[var(--bg-hover)]"
                >
                  Log in
                </button>

                <button
                  type="button"
                  onClick={() => jumpToBeat(0)}
                  className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[14px] font-medium text-[var(--text-secondary)] transition-colors duration-200 hover:text-[var(--text-primary)]"
                >
                  See how it works
                </button>
              </div>

              {/* Left Controls Card */}
              <div className="mac-panel mt-9 max-w-[520px] p-5 sm:p-6">
                {/* Pill Segment Chips */}
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="group"
                  aria-label="Target cohort segment"
                >
                  {HERO_SEGMENTS.map((seg) => {
                    const active = selectedSegment === seg.id
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedSegment(seg.id)}
                        className={`min-h-[40px] rounded-full px-4 text-[12px] font-medium transition-colors duration-200 ${
                          active
                            ? 'bg-[var(--accent)] text-white'
                            : 'border border-[var(--border-strong)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {seg.label}
                      </button>
                    )
                  })}
                </div>

                {/* Rollout Slider */}
                <div className="mt-5">
                  <div className="flex items-center justify-between text-[12px]">
                    <label
                      htmlFor="hero-rollout-range"
                      className="font-medium text-[var(--text-secondary)]"
                    >
                      Rollout
                    </label>
                    <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {rolloutPct}%
                    </span>
                  </div>

                  <div className="relative mt-2 flex h-5 w-full items-center">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none h-1.5 w-full overflow-hidden rounded-full bg-[#e4e5eb] dark:bg-[#f5f5f7]"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-100 ease-out"
                        style={{ width: `${rolloutPct}%` }}
                      />
                    </div>
                    <input
                      id="hero-rollout-range"
                      type="range"
                      min="0"
                      max="100"
                      value={rolloutPct}
                      onChange={(e) => setRolloutPct(Number(e.target.value))}
                      className="mac-slider mac-slider-overlay mac-slider-blue absolute inset-0 w-full"
                    />
                  </div>
                </div>

                {/* Big Green Metric & Legend */}
                <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-[38px] font-semibold leading-none tracking-tight tabular-nums text-[var(--sem-on-text)]">
                      {activeCount.toLocaleString()}
                    </span>
                    <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                      of 1,200 shoppers get it
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">Example data</span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-tertiary)]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--sem-on-text)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--sem-on)]" />
                    On
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[#6e727c]" />
                    Eligible, not yet on
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-tertiary)]">
                    <span className="h-2 w-2 rounded-full bg-[#3d3e44]" />
                    Not targeted
                  </span>
                </div>

                <div className="sr-only" aria-live="polite" aria-atomic="true">
                  {announcedText}
                </div>
              </div>
            </div>

            {/* Right Column Bottom Dock: 7 Starter Flags with Toggle Wars Stepped-Pixel Flag Icons */}
            <div className="flex justify-center lg:col-span-6 lg:justify-end">
              <div className="mac-panel w-full max-w-[590px] px-4 py-3.5">
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {HERO_FLAG_TILES.map((tile) => {
                    const active = selectedHeroFlag === tile.name
                    return (
                      <button
                        key={tile.name}
                        type="button"
                        onClick={() => handleSelectHeroFlagTile(tile)}
                        aria-pressed={active}
                        title={`Preview ${tile.name}`}
                        className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 transition-colors duration-200 ${
                          active
                            ? 'bg-[var(--bg-selected)] ring-1 ring-[var(--accent)]/45'
                            : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        {glyph(tile.name, { size: 32 })}
                        <span className="w-full truncate text-center font-mono text-[9px] text-[var(--text-secondary)]">
                          {tile.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Phase 3: Sticky Three-Beat Story */}
        <StorySection
          isDark={isDark}
          activeBeatProp={storyBeat}
          onChangeBeat={setStoryBeat}
        />

        <div id="signal-flags" className="scroll-mt-[72px] pt-2">
          <SignalDivider keys={['simulator', 'approval_pin', 'flagtrace']} />

          {/* Phase 4: Bento Grid & Toggle-Wars Flag Identity */}
          <CapabilitiesBento />
        </div>

        <SignalDivider keys={['drift', 'activity_revert', 'FlagPlan']} />
      </main>

      {/* Footer with matching Auth-aware CTAs */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-panel)]/50">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-6 py-12 sm:flex-row">
          <div className="flex items-center gap-3">
            <FlagPlanLogo size={30} />
            <div>
              <div className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                FlagPlan
              </div>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Preview it, approve it, explain it before production sees it.
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-tertiary)]">
                &copy; {CURRENT_YEAR} FlagPlan &middot; Original geometric marks &amp; Toggle-Wars flag glyphs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => jumpToBeat(0)}
              className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[14px] font-medium text-[var(--text-secondary)] transition-colors duration-200 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              See how it works
            </button>

            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => onNavigate?.('/dashboard')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors duration-200 hover:bg-[var(--accent-hover)]"
              >
                <span>Open dashboard</span>
                <IconArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate?.('/login')}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 text-[14px] font-medium text-[var(--text-primary)] transition-colors duration-200 hover:bg-[var(--bg-hover)]"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('/register')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors duration-200 hover:bg-[var(--accent-hover)]"
                >
                  <span>Get started</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  )
}
