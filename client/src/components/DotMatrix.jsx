import { useEffect, useRef, useState, useCallback } from 'react'
import { Skeleton } from './Skeleton'
import { IconArrowRight } from './Icons'

const COLS = 40
const ROWS = 30
const DOT_RADIUS = 5.0
const SPACING = 18
const PADDING = 16

const COLOR_ON = [48, 209, 88] // #30d158
const COLOR_OFF = [255, 69, 58] // #ff453a
const COLOR_ACCENT = [10, 132, 255] // #0a84ff
const COLOR_NEUTRAL_LIGHT = [186, 190, 200] // soft visible slate in light mode
const COLOR_NEUTRAL_DARK = [72, 72, 74] // #48484a

function getTargetRgb(dot, isDark) {
  if (dot.status === 'turned_on') return COLOR_ON
  if (dot.status === 'turned_off') return COLOR_OFF
  if (dot.status === 'value_changed') return [255, 159, 10] // #ff9f0a
  if (dot.current) return COLOR_ACCENT
  return isDark ? COLOR_NEUTRAL_DARK : COLOR_NEUTRAL_LIGHT
}

/**
 * Interactive Apple-style Population Matrix rendering 1,200 simulated identities.
 * - Health-style large tabular summary numbers at the top
 * - Smooth 220ms color transitions as rollout sliders move
 * - Exact viewport-fixed cursor tooltip & tactile circle focus ring
 */
export default function DotMatrix({
  dots = [],
  summary = null,
  isLoading = false,
  onSelectUser,
  theme,
  embedded = false,
}) {
  const canvasRef = useRef(null)
  const currentColorsRef = useRef([])
  const animRef = useRef(null)
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 })

  const logicalWidth = (COLS - 1) * SPACING + PADDING * 2
  const logicalHeight = (ROWS - 1) * SPACING + PADDING * 2

  const isDarkMode = useCallback(() => {
    if (theme === 'dark' || theme === 'light') return theme === 'dark'
    if (typeof document !== 'undefined' && document.documentElement.dataset.theme) {
      return document.documentElement.dataset.theme === 'dark'
    }
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    )
  }, [theme])

  const renderFrame = useCallback(
    (colors, hoverIdx, isDark) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      const dpr = window.devicePixelRatio || 1

      if (canvas.width !== logicalWidth * dpr || canvas.height !== logicalHeight * dpr) {
        canvas.width = logicalWidth * dpr
        canvas.height = logicalHeight * dpr
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, logicalWidth, logicalHeight)

      for (let i = 0; i < dots.length && i < COLS * ROWS; i++) {
        const dot = dots[i]
        const col = i % COLS
        const row = Math.floor(i / COLS)
        const x = PADDING + col * SPACING
        const y = PADDING + row * SPACING
        const isHovered = i === hoverIdx
        const rgb = colors[i] || getTargetRgb(dot, isDark)
        const fill = `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`

        if (isHovered) {
          ctx.beginPath()
          ctx.arc(x, y, 9.2, 0, Math.PI * 2)
          ctx.fillStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'
          ctx.fill()

          ctx.beginPath()
          ctx.arc(x, y, 7.4, 0, Math.PI * 2)
          ctx.fillStyle = isDark ? '#2c2c2e' : '#f2f3f6'
          ctx.fill()
          ctx.lineWidth = 1.5
          ctx.strokeStyle = '#0a84ff'
          ctx.stroke()

          ctx.beginPath()
          ctx.arc(x, y, 5.4, 0, Math.PI * 2)
          ctx.fillStyle = fill
          ctx.fill()
        } else {
          const radius = dot.status === 'unchanged' ? DOT_RADIUS - 0.4 : DOT_RADIUS + 0.3
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, Math.PI * 2)
          ctx.fillStyle = fill
          ctx.fill()
        }
      }

      ctx.restore()
    },
    [dots, logicalWidth, logicalHeight],
  )

  useEffect(() => {
    if (isLoading || dots.length === 0) return

    const isDark = isDarkMode()
    const targetColors = dots.map((d) => getTargetRgb(d, isDark))
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (
      reduceMotion ||
      currentColorsRef.current.length !== targetColors.length
    ) {
      currentColorsRef.current = targetColors
      renderFrame(targetColors, hoveredIndex, isDark)
      return
    }

    const startColors = currentColorsRef.current.map((c) => [...c])
    const startTime = performance.now()
    const duration = 220

    if (animRef.current) cancelAnimationFrame(animRef.current)

    const tick = (now) => {
      const elapsed = now - startTime
      const rawT = Math.min(1, elapsed / duration)
      // ease-out cubic
      const t = 1 - Math.pow(1 - rawT, 3)

      const frameColors = targetColors.map((target, idx) => {
        const start = startColors[idx] || target
        return [
          start[0] + (target[0] - start[0]) * t,
          start[1] + (target[1] - start[1]) * t,
          start[2] + (target[2] - start[2]) * t,
        ]
      })

      currentColorsRef.current = frameColors
      renderFrame(frameColors, hoveredIndex, isDark)

      if (rawT < 1) {
        animRef.current = requestAnimationFrame(tick)
      }
    }

    animRef.current = requestAnimationFrame(tick)
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current)
    }
  }, [dots, isLoading, hoveredIndex, renderFrame, isDarkMode])

  const handleMouseMove = (e) => {
    const canvas = canvasRef.current
    if (!canvas || isLoading || dots.length === 0) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = logicalWidth / rect.width
    const scaleY = logicalHeight / rect.height
    const cx = (e.clientX - rect.left) * scaleX
    const cy = (e.clientY - rect.top) * scaleY

    const col = Math.round((cx - PADDING) / SPACING)
    const row = Math.round((cy - PADDING) / SPACING)

    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
      const dotX = PADDING + col * SPACING
      const dotY = PADDING + row * SPACING
      if (Math.hypot(cx - dotX, cy - dotY) <= SPACING * 0.48) {
        const index = row * COLS + col
        if (index >= 0 && index < dots.length) {
          setHoveredIndex(index)
          setCursorPos({ x: e.clientX, y: e.clientY })
          return
        }
      }
    }
    setHoveredIndex(null)
  }

  const handleMouseLeave = () => setHoveredIndex(null)

  const handleClick = () => {
    if (hoveredIndex !== null && dots[hoveredIndex] && onSelectUser) {
      onSelectUser(dots[hoveredIndex].id)
    }
  }

  const hoveredDot = hoveredIndex !== null ? dots[hoveredIndex] : null

  const tooltipStyle = (() => {
    if (typeof window === 'undefined') return { left: 0, top: 0 }
    const width = 248
    const height = 148
    const offset = 14
    const left =
      cursorPos.x + width + offset > window.innerWidth
        ? cursorPos.x - width - offset
        : cursorPos.x + offset
    const top =
      cursorPos.y + height + offset > window.innerHeight
        ? cursorPos.y - height - offset
        : cursorPos.y + offset
    return { left: `${left}px`, top: `${top}px` }
  })()

  const turnedOnCount = summary?.turnedOnCount ?? dots.filter((d) => d.status === 'turned_on').length
  const turnedOffCount = summary?.turnedOffCount ?? dots.filter((d) => d.status === 'turned_off').length
  const alreadyOnCount = dots.filter((d) => d.current && d.status === 'unchanged').length
  const unchangedCount = summary?.unchangedCount ?? dots.filter((d) => d.status === 'unchanged').length

  return (
    <div className={embedded ? '' : 'mac-panel p-5'} aria-live="polite">
      {/* Apple Health-style Large Tabular Summary Strip */}
      <div className="mb-5 grid grid-cols-2 gap-4 border-b border-[var(--border-hairline)] pb-4 sm:grid-cols-4">
        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[#30d158]" />
            Turns on
          </div>
          {isLoading ? (
            <Skeleton className="mt-1.5 h-8 w-20" />
          ) : (
            <div className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--sem-on-text)]">
              {turnedOnCount}
            </div>
          )}
          <div className="text-[11px] text-[var(--text-tertiary)]">
            {isLoading ? 'Simulating…' : `Turns on for ${turnedOnCount} users`}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[#ff453a]" />
            Turns off
          </div>
          {isLoading ? (
            <Skeleton className="mt-1.5 h-8 w-20" />
          ) : (
            <div className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--sem-off-text)]">
              {turnedOffCount}
            </div>
          )}
          <div className="text-[11px] text-[var(--text-tertiary)]">
            {isLoading ? 'Simulating…' : `Turns off for ${turnedOffCount} users`}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[#0a84ff]" />
            Already on
          </div>
          {isLoading ? (
            <Skeleton className="mt-1.5 h-8 w-20" />
          ) : (
            <div className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--accent)]">
              {alreadyOnCount}
            </div>
          )}
          <div className="text-[11px] text-[var(--text-tertiary)]">Active before &amp; after</div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[#8e8e93]/40" />
            Unchanged
          </div>
          {isLoading ? (
            <Skeleton className="mt-1.5 h-8 w-20" />
          ) : (
            <div className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--text-primary)]">
              {unchangedCount}
            </div>
          )}
          <div className="text-[11px] text-[var(--text-tertiary)]">
            {summary ? `${summary.overallPercentage}% blast radius` : '1,200 simulated'}
          </div>
        </div>
      </div>

      {/* Canvas Container */}
      <div className="flex justify-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/50 p-2">
        {isLoading ? (
          <div
            className="w-full"
            style={{ maxWidth: `${logicalWidth}px`, aspectRatio: `${logicalWidth} / ${logicalHeight}` }}
          >
            <Skeleton className="h-full w-full rounded-lg opacity-75" />
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
            style={{
              width: '100%',
              maxWidth: `${logicalWidth}px`,
              aspectRatio: `${logicalWidth} / ${logicalHeight}`,
            }}
            className={hoveredDot ? 'cursor-pointer' : 'cursor-default'}
          />
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-tertiary)]">
        <span>Hover any identity to inspect traits, or click to trace.</span>
        <span>
          Percentage rules use FlagPlan&apos;s own MD5 hashing and may differ from Flagsmith&apos;s buckets.
        </span>
      </div>

      {/* Exact Cursor-Adjacent Fixed Tooltip */}
      {hoveredDot && (
        <div
          className="pointer-events-none fixed z-50 w-60 rounded-xl border border-white/10 bg-[#1c1c1e]/95 p-3 text-[12px] text-[#f5f5f7] shadow-2xl"
          style={tooltipStyle}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-semibold">{hoveredDot.name}</span>
            <span className="font-mono text-[11px] text-[#8e8e93]">{hoveredDot.id}</span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-[#8e8e93]">Plan </span>
              <span className="font-medium capitalize">{hoveredDot.plan}</span>
            </div>
            <div>
              <span className="text-[#8e8e93]">Region </span>
              <span className="font-medium uppercase">{hoveredDot.region}</span>
            </div>
          </div>

          <div className="mt-2.5 rounded-lg bg-white/8 px-2.5 py-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#8e8e93]">Change</span>
              <span
                className={`text-[11px] font-semibold ${
                  hoveredDot.status === 'turned_on'
                    ? 'text-[#30d158]'
                    : hoveredDot.status === 'turned_off'
                      ? 'text-[#ff453a]'
                      : 'text-[#a1a1a6]'
                }`}
              >
                {hoveredDot.status === 'turned_on'
                  ? 'Turns on'
                  : hoveredDot.status === 'turned_off'
                    ? 'Turns off'
                    : 'Unchanged'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#d1d1d6]">
              <span>{hoveredDot.current ? 'ON' : 'OFF'}</span>
              <IconArrowRight className="h-3 w-3 text-[#8e8e93]" />
              <span className={hoveredDot.proposed ? 'font-semibold text-[#30d158]' : ''}>
                {hoveredDot.proposed ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          <div className="mt-1.5 text-center text-[11px] text-[#8e8e93]">
            Click circle to inspect in Trace
          </div>
        </div>
      )}
    </div>
  )
}
