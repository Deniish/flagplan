import { useState, useEffect, useMemo, useRef } from 'react'
import {
  IconSearch,
  IconSliders,
  IconFlag,
  IconUser,
  IconActivity,
  IconDrift,
  IconSun,
  IconMoon,
  IconReset,
} from './Icons'

export default function CommandPalette({
  isOpen,
  onClose,
  features = [],
  onSelectScreen,
  onSelectFeature,
  onSelectUser,
  theme,
  onToggleTheme,
  onOpenToggleWars,
  onResetLayouts,
}) {
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState([])
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    const timer = setTimeout(() => {
      inputRef.current?.focus()
    }, 30)
    return () => clearTimeout(timer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    const q = encodeURIComponent(query.trim())
    const timer = setTimeout(() => {
      fetch(`/api/identities${q ? `?q=${q}` : ''}`)
        .then((r) => r.json())
        .then((d) => {
          if (active) setUsers((d.identities || []).slice(0, 6))
        })
        .catch(() => {})
    }, 100)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [isOpen, query])

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    const screens = [
      { id: 'screen:plan', group: 'Screens', label: 'Plan simulator', icon: IconSliders, action: () => onSelectScreen('plan') },
      { id: 'screen:trace', group: 'Screens', label: 'FlagTrace inspector', icon: IconSearch, action: () => onSelectScreen('trace') },
      { id: 'screen:drift', group: 'Screens', label: 'Environment drift', icon: IconDrift, action: () => onSelectScreen('drift') },
      { id: 'screen:activity', group: 'Screens', label: 'Activity timeline', icon: IconActivity, action: () => onSelectScreen('activity') },
    ].filter((s) => !q || s.label.toLowerCase().includes(q))

    const featItems = features
      .filter((f) => !q || f.name.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q))
      .slice(0, 7)
      .map((f) => ({
        id: `feat:${f.id}`,
        group: 'Features',
        label: f.name,
        subtitle: f.description || 'Feature flag',
        icon: IconFlag,
        action: () => onSelectFeature(f.id),
      }))

    const userItems = users.map((u) => ({
      id: `user:${u.id}`,
      group: 'Identities',
      label: u.name,
      subtitle: `${u.id} · ${u.traits.plan} · ${u.traits.region.toUpperCase()}`,
      icon: IconUser,
      action: () => onSelectUser(u.id),
    }))

    const actions = [
      {
        id: 'action:theme',
        group: 'Appearance',
        label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        subtitle: 'Toggle workspace color theme',
        icon: theme === 'dark' ? IconSun : IconMoon,
        action: () => onToggleTheme?.(),
      },
      {
        id: 'action:reset-layout',
        group: 'Workspace',
        label: 'Reset workspace panel layout',
        subtitle: 'Restore default sidebar, column widths, and tab positions',
        icon: IconReset,
        action: () => onResetLayouts?.(),
      },
      {
        id: 'action:toggle-wars',
        group: 'Easter egg',
        label: 'Toggle Wars pixel switch',
        subtitle: 'Switch theme toggle to the Track 02 pixel toggle',
        icon: IconFlag,
        action: () => onOpenToggleWars?.(),
      },
    ].filter(
      (a) =>
        !q ||
        a.label.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q),
    )

    return [...screens, ...actions, ...featItems, ...userItems]
  }, [
    query,
    features,
    users,
    theme,
    onSelectScreen,
    onSelectFeature,
    onSelectUser,
    onToggleTheme,
    onResetLayouts,
    onOpenToggleWars,
  ])

  const clampedIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0))
    } else if (e.key === 'Enter' && items[clampedIndex]) {
      e.preventDefault()
      items[clampedIndex].action()
      onClose()
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-20 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="sheet-spring w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3">
          <IconSearch className="h-4 w-4 text-[var(--text-tertiary)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="Jump to screen, feature flag, or identity…"
            className="w-full bg-transparent text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-tertiary)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--text-tertiary)]">
              No matching commands
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon
              const isActive = idx === clampedIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.action()
                    onClose()
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 truncate">
                      <span className="font-medium">{item.label}</span>
                      {item.subtitle && (
                        <span
                          className={`ml-2 text-[11px] ${
                            isActive ? 'text-white/80' : 'text-[var(--text-tertiary)]'
                          }`}
                        >
                          {item.subtitle}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`ml-2 shrink-0 text-[11px] ${
                      isActive ? 'text-white/80' : 'text-[var(--text-tertiary)]'
                    }`}
                  >
                    {item.group}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
