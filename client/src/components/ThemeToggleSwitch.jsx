import { IconSun, IconMoon } from './Icons'

/**
 * Crisp stepped-pixel SVG toggle inspired by Toggle Wars, drawn strictly with
 * flat pixel <rect> fills (no gradients, no neon blur) so it fits cleanly inside the UI.
 */
export function PixelToggleWarsSvg({ isDark, size = 'sm' }) {
  const trackMain = isDark ? '#6b4cff' : '#5b42d6'
  const trackHighlight = isDark ? '#8b74ff' : '#7b63ef'
  const trackShadow = isDark ? '#4a2fc9' : '#432cb5'
  const borderCol = isDark ? '#181033' : '#2a224a'
  const thumbX = isDark ? 29 : 5

  const dimensions = size === 'lg' ? 'h-12 w-[88px]' : 'h-7 w-[52px]'

  return (
    <svg
      viewBox="0 0 56 30"
      shapeRendering="crispEdges"
      className={`${dimensions} shrink-0 select-none`}
      aria-hidden="true"
    >
      {/* Stepped pixel outer outline */}
      <rect x="4" y="1" width="48" height="28" fill={borderCol} />
      <rect x="2" y="3" width="52" height="24" fill={borderCol} />
      <rect x="1" y="5" width="54" height="20" fill={borderCol} />

      {/* Main pill fill */}
      <rect x="5" y="3" width="46" height="24" fill={trackMain} />
      <rect x="3" y="5" width="50" height="20" fill={trackMain} />

      {/* Top bevel highlight & bottom pixel depth */}
      <rect x="6" y="3" width="44" height="3" fill={trackHighlight} />
      <rect x="5" y="5" width="46" height="2" fill={trackHighlight} />
      <rect x="6" y="24" width="44" height="3" fill={trackShadow} />
      <rect x="4" y="23" width="48" height="2" fill={trackShadow} />

      {/* Crisp 4-point pixel glints on inactive track half */}
      {isDark ? (
        <>
          <rect x="12" y="9" width="2" height="2" fill="#e9e4ff" />
          <rect x="10" y="11" width="6" height="2" fill="#e9e4ff" />
          <rect x="12" y="13" width="2" height="2" fill="#e9e4ff" />
          <rect x="18" y="17" width="2" height="2" fill="#c7bcff" />
        </>
      ) : (
        <>
          <rect x="41" y="9" width="2" height="2" fill="#e9e4ff" />
          <rect x="39" y="11" width="6" height="2" fill="#e9e4ff" />
          <rect x="41" y="13" width="2" height="2" fill="#e9e4ff" />
          <rect x="35" y="17" width="2" height="2" fill="#c7bcff" />
        </>
      )}

      {/* Stepped pixel circular knob */}
      <g>
        <rect x={thumbX + 3} y="4" width="16" height="22" fill={borderCol} />
        <rect x={thumbX + 1} y="6" width="20" height="18" fill={borderCol} />
        <rect x={thumbX + 4} y="5" width="14" height="20" fill="#f5f5f7" />
        <rect x={thumbX + 2} y="7" width="18" height="16" fill="#f5f5f7" />
        <rect x={thumbX + 4} y="22" width="14" height="3" fill="#d4d2e6" />
        <rect x={thumbX + 6} y="7" width="8" height="2" fill="#ffffff" />
      </g>
    </svg>
  )
}

/**
 * Apple-styled Dark/Light theme toggle switch that transforms into the
 * Toggle Wars pixel toggle switch once unlocked via rapid toggling (5x) or Cmd+K.
 */
export default function ThemeToggleSwitch({
  theme,
  onToggle,
  isToggleWarsSkin = false,
  onOpenEasterEgg,
}) {
  const isDark = theme === 'dark'

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={
          isToggleWarsSkin
            ? 'Toggle Wars switch active (Shift+Click for info)'
            : `Switch to ${isDark ? 'light' : 'dark'} mode`
        }
        onClick={(e) => {
          if (e.shiftKey && onOpenEasterEgg) {
            onOpenEasterEgg()
            return
          }
          onToggle()
        }}
        className="group relative inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl px-1 transition-colors hover:bg-[var(--bg-hover)]"
      >
        {isToggleWarsSkin ? (
          <PixelToggleWarsSvg isDark={isDark} size="sm" />
        ) : (
          <span
            className={`relative inline-flex h-8 w-[60px] items-center rounded-full border p-1 transition-colors duration-200 ${
              isDark
                ? 'border-[var(--border-strong)] bg-[var(--bg-panel-subtle)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-panel-subtle)]'
            }`}
          >
            {/* Inactive side icon */}
            <span className="flex w-full items-center justify-between px-1.5 text-[var(--text-tertiary)]">
              <IconSun className={`h-3.5 w-3.5 transition-opacity ${isDark ? 'opacity-65' : 'opacity-0'}`} />
              <IconMoon className={`h-3.5 w-3.5 transition-opacity ${isDark ? 'opacity-0' : 'opacity-65'}`} />
            </span>

            {/* Sliding Apple Knob containing active glyph */}
            <span
              className={`absolute left-1 top-[3px] flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-sm transition-transform duration-200 ease-out ${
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

      {isToggleWarsSkin && onOpenEasterEgg && (
        <button
          type="button"
          onClick={onOpenEasterEgg}
          title="View Toggle Wars Easter Egg"
          className="hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:inline-flex"
        >
          TW
        </button>
      )}
    </div>
  )
}
