import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { Skeleton } from './Skeleton'
import { IconArrowRight } from './Icons'

const COLS = 40
const ROWS = 30
const BASE_WIDTH = (COLS - 1) * 18 + 32
const BASE_HEIGHT = (ROWS - 1) * 18 + 32

const COLOR_ON = [48, 209, 88] // #30d158
const COLOR_OFF = [255, 69, 58] // #ff453a
const COLOR_VALUE_CHANGED = [255, 159, 10] // #ff9f0a
const COLOR_ACCENT = [10, 132, 255] // #0a84ff
const COLOR_NEUTRAL_LIGHT = [186, 190, 200]
const COLOR_NEUTRAL_DARK = [72, 72, 74]
const SKELETON_LIGHT_A = [206, 209, 218]
const SKELETON_LIGHT_B = [178, 182, 194]
const SKELETON_DARK_A = [58, 58, 60]
const SKELETON_DARK_B = [88, 88, 92]

function getTargetRgb(dot, isDark) {
  if (dot.status === 'turned_on') return COLOR_ON
  if (dot.status === 'turned_off') return COLOR_OFF
  if (dot.status === 'value_changed') return COLOR_VALUE_CHANGED
  if (dot.current) return COLOR_ACCENT
  return isDark ? COLOR_NEUTRAL_DARK : COLOR_NEUTRAL_LIGHT
}

function getGridGeometry(width, height) {
  const w = Math.max(240, width)
  const h = Math.max(180, height)
  const pad = Math.max(10, Math.min(20, Math.round(Math.min(w, h) * 0.03)))
  const stepX = (w - pad * 2) / (COLS - 1)
  const stepY = (h - pad * 2) / (ROWS - 1)
  const baseRadius = Math.max(2.2, Math.min(8.5, Math.min(stepX, stepY) * 0.3))
  return { w, h, pad, stepX, stepY, baseRadius }
}

/**
 * Interactive Population Matrix rendering 1,200 simulated identities.
 * Dynamically adapts its dot spacing and radius to container width and resized panel height.
 */
export default function DotMatrix({
  dots = [],
  summary = null,
  isLoading = false,
  onSelectUser,
  theme,
  embedded = false,
  hasCustomHeight = false,
}) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const currentColorsRef = useRef([])
  const lastTargetSigRef = useRef('')
  const animRef = useRef(null)
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 })
  const [boxSize, setBoxSize] = useState({ width: BASE_WIDTH, height: BASE_HEIGHT })

  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 40 && rect.height > 40) {
        setBoxSize({
          width: Math.floor(rect.width - 16),
          height: Math.floor(rect.height - 16),
        })
      }
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasCustomHeight])

  const targetW = Math.max(240, boxSize.width || BASE_WIDTH)
  const naturalH = Math.max(190, Math.round(targetW * (BASE_HEIGHT / BASE_WIDTH)))
  const targetH = hasCustomHeight ? Math.max(190, boxSize.height || naturalH) : naturalH
  const geom = useMemo(() => getGridGeometry(targetW, targetH), [targetW, targetH])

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

  const renderSkeletonFrame = useCallback(
    (phase, isDark) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      const dpr = window.devicePixelRatio || 1
      const { w, h, pad, stepX, stepY, baseRadius } = geom

      const pxW = Math.round(w * dpr)
      const pxH = Math.round(h * dpr)
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW
        canvas.height = pxH
      }

      const colA = isDark ? SKELETON_DARK_A : SKELETON_LIGHT_A
      const colB = isDark ? SKELETON_DARK_B : SKELETON_LIGHT_B
      const radius = baseRadius * 0.92
      const nextColors = new Array(COLS * ROWS)

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, w, h)

      for (let i = 0; i < COLS * ROWS; i++) {
        const col = i % COLS
        const row = Math.floor(i / COLS)
        const wave = 0.5 + 0.5 * Math.sin(col * 0.22 + row * 0.16 - phase)
        const r = colA[0] + (colB[0] - colA[0]) * wave
        const g = colA[1] + (colB[1] - colA[1]) * wave
        const b = colA[2] + (colB[2] - colA[2]) * wave
        nextColors[i] = [r, g, b]

        ctx.beginPath()
        ctx.arc(pad + col * stepX, pad + row * stepY, radius, 0, Math.PI * 2)
        ctx.fillStyle = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
        ctx.fill()
      }

      ctx.restore()
      currentColorsRef.current = nextColors
    },
    [geom],
  )

  const renderFrame = useCallback(
    (colors, hoverIdx, isDark) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      const dpr = window.devicePixelRatio || 1
      const { w, h, pad, stepX, stepY, baseRadius } = geom

      const pxW = Math.round(w * dpr)
      const pxH = Math.round(h * dpr)
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW
        canvas.height = pxH
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, w, h)

      for (let i = 0; i < dots.length && i < COLS * ROWS; i++) {
        const dot = dots[i]
        const col = i % COLS
        const row = Math.floor(i / COLS)
        const x = pad + col * stepX
        const y = pad + row * stepY
        const isHovered = i === hoverIdx
        const rgb = colors[i] || getTargetRgb(dot, isDark)
        const fill = `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`

        if (isHovered) {
          ctx.beginPath()
          ctx.arc(x, y, baseRadius * 1.85, 0, Math.PI * 2)
          ctx.fillStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'
          ctx.fill()

          ctx.beginPath()
          ctx.arc(x, y, baseRadius * 1.48, 0, Math.PI * 2)
          ctx.fillStyle = isDark ? '#2c2c2e' : '#f2f3f6'
          ctx.fill()
          ctx.lineWidth = 1.5
          ctx.strokeStyle = '#0a84ff'
          ctx.stroke()

          ctx.beginPath()
          ctx.arc(x, y, baseRadius * 1.08, 0, Math.PI * 2)
          ctx.fillStyle = fill
          ctx.fill()
        } else {
          const radius = dot.status === 'unchanged' ? baseRadius * 0.92 : baseRadius * 1.05
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, Math.PI * 2)
          ctx.fillStyle = fill
          ctx.fill()
        }
      }

      ctx.restore()
    },
    [dots, geom],
  )

  useEffect(() => {
    const isDark = isDarkMode()
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (isLoading) {
      lastTargetSigRef.current = ''
      if (animRef.current) cancelAnimationFrame(animRef.current)

      if (reduceMotion) {
        renderSkeletonFrame(0.8, isDark)
        return
      }

      const startTime = performance.now()
      const tickSkeleton = (now) => {
        const phase = ((now - startTime) / 1000) * 3.8
        renderSkeletonFrame(phase, isDark)
        animRef.current = requestAnimationFrame(tickSkeleton)
      }
      animRef.current = requestAnimationFrame(tickSkeleton)
      return () => {
        if (animRef.current) cancelAnimationFrame(animRef.current)
      }
    }

    if (dots.length === 0) return

    const targetColors = dots.map((d) => getTargetRgb(d, isDark))
    const targetSig = `${isDark ? 'd' : 'l'}:${dots
      .map((d) => (d.status === 'unchanged' ? (d.current ? '1' : '0') : d.status[0]))
      .join('')}`

    const colorsChanged = lastTargetSigRef.current !== targetSig
    lastTargetSigRef.current = targetSig

    if (
      reduceMotion ||
      !colorsChanged ||
      currentColorsRef.current.length !== targetColors.length
    ) {
      if (animRef.current) cancelAnimationFrame(animRef.current)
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
  }, [dots, isLoading, hoveredIndex, renderFrame, renderSkeletonFrame, isDarkMode])

  const handleMouseMove = (e) => {
    const canvas = canvasRef.current
    if (!canvas || isLoading || dots.length === 0) return

    const rect = canvas.getBoundingClientRect()
    const { w, h, pad, stepX, stepY } = geom
    const cx = (e.clientX - rect.left) * (w / rect.width)
    const cy = (e.clientY - rect.top) * (h / rect.height)

    const col = Math.round((cx - pad) / stepX)
    const row = Math.round((cy - pad) / stepY)

    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
      const dotX = pad + col * stepX
      const dotY = pad + row * stepY
      if (Math.abs(cx - dotX) <= stepX * 0.48 && Math.abs(cy - dotY) <= stepY * 0.48) {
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
    if (!isLoading && hoveredIndex !== null && dots[hoveredIndex] && onSelectUser) {
      onSelectUser(dots[hoveredIndex].id)
    }
  }

  const hoveredDot = !isLoading && hoveredIndex !== null ? dots[hoveredIndex] : null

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
  const valueChangedCount =
    summary?.valueChangedCount ?? dots.filter((d) => d.status === 'value_changed').length
  const alreadyOnCount = dots.filter((d) => d.current && d.status === 'unchanged').length
  const unchangedCount = summary?.unchangedCount ?? dots.filter((d) => d.status === 'unchanged').length

  return (
    <div
      className={embedded ? 'flex h-full min-h-0 flex-1 flex-col' : 'mac-panel p-5'}
      aria-live="polite"
    >
      {/* Tabular Summary Strip */}
      <div className="mb-4 grid shrink-0 grid-cols-2 gap-4 border-b border-[var(--border-hairline)] pb-3.5 sm:grid-cols-3 lg:grid-cols-5">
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
            <span className="h-2 w-2 rounded-full bg-[#ff9f0a]" />
            Value changed
          </div>
          {isLoading ? (
            <Skeleton className="mt-1.5 h-8 w-20" />
          ) : (
            <div className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--sem-hold-text)]">
              {valueChangedCount}
            </div>
          )}
          <div className="text-[11px] text-[var(--text-tertiary)]">
            {isLoading ? 'Simulating…' : 'Config payload updated'}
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

      {/* Responsive Dynamic Canvas Container */}
      <div
        ref={boxRef}
        className={`w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/50 ${
          hasCustomHeight
            ? 'relative min-h-[190px] flex-1'
            : 'flex min-h-[190px] items-center justify-center p-2'
        }`}
      >
        <div className={hasCustomHeight ? 'absolute inset-2 flex items-center justify-center' : 'flex items-center justify-center'}>
          <canvas
            ref={canvasRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
            aria-busy={isLoading}
            aria-label={isLoading ? 'Loading population matrix' : '1,200 simulated identities'}
            style={{ width: `${geom.w}px`, height: `${geom.h}px` }}
            className={!isLoading && hoveredDot ? 'cursor-pointer' : 'cursor-default'}
          />
        </div>
      </div>

      <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-tertiary)]">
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
                      : hoveredDot.status === 'value_changed'
                        ? 'text-[#ff9f0a]'
                        : 'text-[#a1a1a6]'
                }`}
              >
                {hoveredDot.status === 'turned_on'
                  ? 'Turns on'
                  : hoveredDot.status === 'turned_off'
                    ? 'Turns off'
                    : hoveredDot.status === 'value_changed'
                      ? 'Value changed'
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
