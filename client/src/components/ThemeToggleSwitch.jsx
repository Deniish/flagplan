import { IconSun, IconMoon } from './Icons'

function buildPillRows(radius, xLeftCenter = 15.5, xRightCenter = 43.5) {
  const rows = []
  for (let y = 1; y <= 30; y++) {
    const dy = Math.abs(y - 15.5)
    const sq = radius * radius - dy * dy
    if (sq < 0) continue
    const maxDx = Math.floor(Math.sqrt(sq))
    const x1 = Math.round(xLeftCenter - maxDx)
    const x2 = Math.round(xRightCenter + maxDx)
    rows.push({ y, x: x1, w: Math.max(1, x2 - x1 + 1) })
  }
  return rows
}

function buildKnobRows(radius, offsetY = 15.5) {
  const rows = []
  for (let y = 4; y <= 27; y++) {
    const dy = Math.abs(y - offsetY)
    const sq = radius * radius - dy * dy
    if (sq < 0) continue
    const maxDx = Math.floor(Math.sqrt(sq))
    rows.push({ y, relX: -maxDx, w: maxDx * 2 + 1, dySigned: y - offsetY })
  }
  return rows
}

const PILL_OUTER = buildPillRows(14.9)
const PILL_BEVEL = buildPillRows(13.8)
const PILL_GROOVE = buildPillRows(11.3)
const PILL_CORE = buildPillRows(10.3)

const KNOB_BORDER = buildKnobRows(10.4)
const KNOB_FILL = buildKnobRows(9.3)

/**
 * Exact stepped-pixel Toggle Wars SVG toggle switch (Violet ON for dark, Amber OFF for light)
 * drawn strictly with flat pixel <rect> scanlines (no gradients, no shadows).
 */
export function PixelToggleWarsSvg({ isDark, size = 'sm' }) {
  const borderCol = isDark ? '#0d061f' : '#140900'
  const knobCx = isDark ? 43 : 16
  const dimensions = size === 'lg' ? 'h-12 w-[90px]' : 'h-7 w-[54px]'

  const getBevelColor = (y) => {
    if (isDark) {
      if (y <= 5) return '#a47bff'
      if (y <= 25) return '#7c42ff'
      return '#4e1ec4'
    }
    if (y <= 5) return '#ffac00'
    if (y <= 25) return '#eb7c00'
    return '#b54c00'
  }

  const getGrooveColor = (y) => {
    if (isDark) {
      return y <= 14 ? '#5a26db' : '#7b46ff'
    }
    return y <= 14 ? '#6b2c00' : '#a84d00'
  }

  const getCoreColor = (y) => {
    if (isDark) {
      if (y <= 11) return '#6c35ff'
      if (y <= 21) return '#844fff'
      return '#622be6'
    }
    if (y <= 12) return '#8a3a00'
    if (y <= 21) return '#a34800'
    return '#943f00'
  }

  return (
    <svg
      viewBox="0 0 60 32"
      shapeRendering="crispEdges"
      className={`${dimensions} shrink-0 select-none`}
      aria-hidden="true"
    >
      {/* Stepped pixel stadium outline */}
      {PILL_OUTER.map((r) => (
        <rect key={`o-${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={borderCol} />
      ))}

      {/* Raised bevel rim */}
      {PILL_BEVEL.map((r) => (
        <rect key={`b-${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={getBevelColor(r.y)} />
      ))}

      {/* Inner recessed cavity lip */}
      {PILL_GROOVE.map((r) => (
        <rect key={`g-${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={getGrooveColor(r.y)} />
      ))}

      {/* Recessed inner well */}
      {PILL_CORE.map((r) => (
        <rect key={`c-${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill={getCoreColor(r.y)} />
      ))}

      {/* Pixel glints matching Toggle Wars hero switch on dark/ON side */}
      {isDark && (
        <>
          <rect x="11" y="7" width="1" height="1" fill="#f3efff" />
          <rect x="10" y="8" width="3" height="1" fill="#f3efff" />
          <rect x="11" y="9" width="1" height="1" fill="#f3efff" />
          <rect x="16" y="13" width="1" height="1" fill="#dcd0ff" />
          <rect x="15" y="14" width="3" height="1" fill="#dcd0ff" />
          <rect x="16" y="15" width="1" height="1" fill="#dcd0ff" />
          <rect x="54" y="23" width="1" height="1" fill="#f3efff" />
          <rect x="53" y="24" width="3" height="1" fill="#f3efff" />
          <rect x="54" y="25" width="1" height="1" fill="#f3efff" />
        </>
      )}

      {/* Stepped pixel circular white knob with crisp subtle crescent shading */}
      {KNOB_BORDER.map((r) => (
        <rect
          key={`kb-${r.y}`}
          x={knobCx + r.relX}
          y={r.y}
          width={r.w}
          height="1"
          fill={borderCol}
        />
      ))}
      {KNOB_FILL.map((r) => {
        const shadeWidth = r.dySigned >= 2 ? Math.min(r.w, Math.round((r.dySigned + 1) * 0.85)) : 0
        const shadeX = knobCx + r.relX + r.w - shadeWidth
        return (
          <g key={`kf-${r.y}`}>
            <rect x={knobCx + r.relX} y={r.y} width={r.w} height="1" fill="#f7f5ff" />
            {r.dySigned <= -5 && (
              <rect
                x={knobCx + r.relX + 1}
                y={r.y}
                width={Math.max(1, r.w - 3)}
                height="1"
                fill="#ffffff"
              />
            )}
            {shadeWidth > 0 && (
              <rect x={shadeX} y={r.y} width={shadeWidth} height="1" fill="#dcd3f2" />
            )}
          </g>
        )
      })}
    </svg>
  )
}

/**
 * Clean flat Dark/Light theme toggle switch (zero hover box, zero box shadows)
 * that transforms into the Toggle Wars pixel toggle switch once unlocked via rapid toggling (5x) or Ctrl+K / Cmd+K.
 */
export default function ThemeToggleSwitch({
  theme,
  onToggle,
  isToggleWarsSkin = false,
  onOpenEasterEgg,
}) {
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={
        isToggleWarsSkin
          ? 'Toggle Wars switch active (Shift+Click for options)'
          : `Switch to ${isDark ? 'light' : 'dark'} mode`
      }
      onClick={(e) => {
        if (e.shiftKey && onOpenEasterEgg) {
          onOpenEasterEgg()
          return
        }
        onToggle()
      }}
      className="inline-flex cursor-pointer items-center justify-center rounded-full bg-transparent p-0 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
    >
      {isToggleWarsSkin ? (
        <PixelToggleWarsSvg isDark={isDark} size="sm" />
      ) : (
        <span
          className="relative inline-flex h-8 w-[60px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel-subtle)] p-1 transition-colors duration-200"
        >
          {/* Inactive side glyph */}
          <span className="flex w-full items-center justify-between px-1.5 text-[var(--text-tertiary)]">
            <IconSun className={`h-3.5 w-3.5 transition-opacity ${isDark ? 'opacity-65' : 'opacity-0'}`} />
            <IconMoon className={`h-3.5 w-3.5 transition-opacity ${isDark ? 'opacity-0' : 'opacity-65'}`} />
          </span>

          {/* Flat Sliding Knob (zero box shadow) */}
          <span
            className={`absolute left-1 top-[3px] flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] transition-transform duration-200 ease-out ${
              isDark ? 'translate-x-[26px]' : 'translate-x-0'
            }`}
          >
            {isDark ? (
              <IconMoon className="h-3.5 w-3.5 text-[var(--accent)]" />
            ) : (
              <IconSun className="h-3.5 w-3.5 text-[var(--sem-hold)]" />
            )}
          </span>
        </span>
      )}
    </button>
  )
}
