import { useEffect, useRef, useState, useCallback } from 'react'
import { Skeleton } from './Skeleton'
import { IconArrowRight } from './Icons'

const COLS = 40
const ROWS = 30
const DOT_RADIUS = 5.2
const SPACING = 18
const PADDING = 16

/**
 * Interactive Canvas Dot Matrix rendering 1,200 simulated user identities.
 * - Pixel-exact viewport-fixed tooltip hugging the cursor
 * - Tactile circle hover ring & radius highlight when moving across dots
 * - Preserves outer card shell with shimmer skeleton when loading
 */
export default function DotMatrix({ dots = [], isLoading = false, onSelectUser }) {
  const canvasRef = useRef(null)
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 })

  const logicalWidth = (COLS - 1) * SPACING + PADDING * 2
  const logicalHeight = (ROWS - 1) * SPACING + PADDING * 2

  const getDotColor = (dot) => {
    if (dot.status === 'turned_on') return '#0d9488' // Teal-600
    if (dot.status === 'turned_off') return '#dc2626' // Red-600
    if (dot.status === 'value_changed') return '#d97706' // Amber-600
    if (dot.current) return '#0284c7' // Sky-600 (already enabled)
    return '#cbd5e1' // Slate-300 (disabled)
  }

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const dpr = window.devicePixelRatio || 1

    if (canvas.width !== logicalWidth * dpr || canvas.height !== logicalHeight * dpr) {
      canvas.width = logicalWidth * dpr
      canvas.height = logicalHeight * dpr
      canvas.style.width = `${logicalWidth}px`
      canvas.style.height = `${logicalHeight}px`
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
      const isHovered = i === hoveredIndex
      const color = getDotColor(dot)

      if (isHovered) {
        // Outer tactile halo around the hovered circle
        ctx.beginPath()
        ctx.arc(x, y, 9.5, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(15, 23, 42, 0.10)'
        ctx.fill()

        // Crisp dark outline ring
        ctx.beginPath()
        ctx.arc(x, y, 7.6, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.lineWidth = 1.75
        ctx.strokeStyle = '#0f172a'
        ctx.stroke()

        // Enlarged core circle
        ctx.beginPath()
        ctx.arc(x, y, 5.6, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
      } else {
        const radius = dot.status === 'unchanged' ? DOT_RADIUS - 0.4 : DOT_RADIUS + 0.3
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
      }
    }

    ctx.restore()
  }, [dots, hoveredIndex, logicalWidth, logicalHeight])

  useEffect(() => {
    if (!isLoading) {
      draw()
    }
  }, [draw, isLoading])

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
      const dist = Math.hypot(cx - dotX, cy - dotY)

      // Hit test cleanly within the circle + slight breathing margin
      if (dist <= SPACING * 0.48) {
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

  const handleMouseLeave = () => {
    setHoveredIndex(null)
  }

  const handleClick = () => {
    if (hoveredIndex !== null && dots[hoveredIndex] && onSelectUser) {
      onSelectUser(dots[hoveredIndex].id)
    }
  }

  const hoveredDot = hoveredIndex !== null ? dots[hoveredIndex] : null

  // Smart viewport clamping so tooltip always hugs cursor cleanly without clipping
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

  const turnedOnCount = dots.filter((d) => d.status === 'turned_on').length
  const turnedOffCount = dots.filter((d) => d.status === 'turned_off').length
  const alreadyOnCount = dots.filter((d) => d.current && d.status === 'unchanged').length

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Simulated Population Matrix
          </h3>
          <p className="text-xs text-slate-500">
            1,200 deterministic identities across subscription tiers and regions — hover or click any circle
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
          <span className="flex items-center gap-1.5 font-medium text-teal-700">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            Turns ON ({isLoading ? '—' : turnedOnCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-red-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Turns OFF ({isLoading ? '—' : turnedOffCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-sky-700">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
            Already ON ({isLoading ? '—' : alreadyOnCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-slate-500">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            Unchanged
          </span>
        </div>
      </div>

      {/* Canvas Container: stationary height matching 30 rows */}
      <div className="flex justify-center overflow-x-auto rounded-lg border border-slate-100 bg-slate-50/50 py-3">
        {isLoading ? (
          <div
            className="flex flex-col items-center justify-center gap-3 px-4"
            style={{ width: `${logicalWidth}px`, height: `${logicalHeight}px` }}
          >
            <Skeleton className="h-full w-full rounded-lg opacity-70" />
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
            className={hoveredDot ? 'cursor-pointer' : 'cursor-default'}
          />
        )}
      </div>

      <p className="mt-2.5 text-[11px] text-slate-400">
        Note: Percentage rules are simulated with FlagPlan&apos;s own MD5 hashing and may not match Flagsmith&apos;s exact buckets.
      </p>

      {/* Exact Cursor-Adjacent Fixed Tooltip */}
      {hoveredDot && (
        <div
          className="pointer-events-none fixed z-50 w-60 rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs text-white shadow-xl"
          style={tooltipStyle}
        >
          <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5">
            <span className="font-semibold text-white">{hoveredDot.name}</span>
            <span className="font-mono text-[10px] text-slate-400">{hoveredDot.id}</span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-slate-400">Plan: </span>
              <span className="font-medium capitalize text-slate-100">{hoveredDot.plan}</span>
            </div>
            <div>
              <span className="text-slate-400">Region: </span>
              <span className="font-medium uppercase text-slate-100">{hoveredDot.region}</span>
            </div>
          </div>

          <div className="mt-2.5 rounded-md bg-slate-800/90 px-2.5 py-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Impact</span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  hoveredDot.status === 'turned_on'
                    ? 'text-teal-400'
                    : hoveredDot.status === 'turned_off'
                      ? 'text-red-400'
                      : 'text-slate-300'
                }`}
              >
                {hoveredDot.status.replace('_', ' ')}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-slate-300">
              <span>{hoveredDot.current ? 'ON' : 'OFF'}</span>
              <IconArrowRight className="h-3 w-3 text-slate-500" />
              <span className={hoveredDot.proposed ? 'text-teal-400 font-semibold' : 'text-slate-300'}>
                {hoveredDot.proposed ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          <div className="mt-1.5 text-center text-[10px] text-slate-400">
            Click circle to inspect in FlagTrace
          </div>
        </div>
      )}
    </div>
  )
}
