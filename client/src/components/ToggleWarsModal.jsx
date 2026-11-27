import { IconX, IconFlag } from './Icons'
import { PixelToggleWarsSvg } from './ThemeToggleSwitch'

export default function ToggleWarsModal({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  isToggleWarsSkin,
  onSetToggleWarsSkin,
}) {
  if (!isOpen) return null

  const isDark = theme === 'dark'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Toggle Wars Easter Egg"
    >
      <div
        className="sheet-spring w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)]"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent)] text-white">
              <IconFlag className="h-3.5 w-3.5" />
            </span>
            <span className="text-[14px] font-semibold">Toggle Wars Edition</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Toggle Wars easter egg"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Interactive Toggle Wars Lockup echoing the Toggle Wars banner */}
          <div className="flex flex-col items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-4 py-6 text-center">
            <div className="flex items-center justify-center gap-1.5 text-[42px] font-black leading-none tracking-tight text-[var(--text-primary)] select-none">
              <span>T</span>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Flip theme with Toggle Wars switch"
                title="Click to toggle Light / Dark mode"
                className="inline-flex cursor-pointer items-center rounded-lg px-0.5 transition-transform active:scale-95"
              >
                <PixelToggleWarsSvg isDark={isDark} size="lg" />
              </button>
              <span>GGLE</span>
            </div>
            <div className="mt-1 text-[42px] font-black leading-none tracking-tight text-[var(--text-primary)] select-none">
              WARS
            </div>
            <p className="mt-3 text-[12px] text-[var(--text-secondary)]">
              Track 02 — AI Agents &amp; Feature Flags &middot; Click the switch above to flip themes.
            </p>
          </div>

          {/* Skin toggle option */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] px-4 py-3">
            <div>
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                Toolbar toggle style
              </div>
              <div className="text-[11px] text-[var(--text-tertiary)]">
                {isToggleWarsSkin
                  ? 'Toggle Wars pixel switch active'
                  : 'Standard Apple switch active'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetToggleWarsSkin(!isToggleWarsSkin)}
              className="min-h-[38px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel-subtle)] px-3 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              {isToggleWarsSkin ? 'Use Apple style' : 'Use pixel switch'}
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl bg-[var(--accent)] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
