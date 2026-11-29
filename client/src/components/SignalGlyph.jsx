import { glyph } from '../utils/signalGlyph'

export default function SignalGlyph({ name, size = 36, className = '', title }) {
  return glyph(name, { size, className, title })
}

export function SignalDivider({ keys = ['preview', 'approve', 'explain'] }) {
  return (
    <div
      aria-hidden="true"
      className="mx-auto flex max-w-6xl items-center gap-4 px-6"
    >
      <div className="h-px flex-1 bg-[var(--border-hairline)]" />
      <div className="flex items-center gap-1.5">
        {keys.map((k) => (
          <div key={k} className="opacity-85">
            {glyph(k, { size: 16 })}
          </div>
        ))}
      </div>
      <div className="h-px flex-1 bg-[var(--border-hairline)]" />
    </div>
  )
}

export function SignalLoader({ label = 'Loading…' }) {
  return (
    <div className="mac-panel inline-flex items-center gap-3 px-5 py-3.5 text-[13px] text-[var(--text-secondary)]">
      <div className="flex items-center gap-1 motion-safe:animate-pulse" aria-hidden="true">
        {glyph('new_checkout', { size: 16 })}
        {glyph('dark_mode', { size: 16 })}
        {glyph('fast_search', { size: 16 })}
      </div>
      <span>{label}</span>
    </div>
  )
}
