import { useState, useEffect, useRef } from 'react'
import {
  IconFlag,
  IconUser,
  IconMail,
  IconBuilding,
  IconLogOut,
  IconChevronDown,
  IconX,
} from './Icons'
import FlagPlanLogo from './FlagPlanLogo'

/**
 * Clickable FlagPlan brand/user account menu showing current Flagsmith project owner
 * metadata and a Logout trigger with SVG icon.
 */
export default function UserMenu({
  project,
  owner,
  onRequestLogout,
  variant = 'sidebar',
}) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  const ownerName = owner?.name || project?.name || 'Project Owner'
  const ownerEmail = owner?.email || ''
  const ownerRole = owner?.role || 'Project Owner'
  const orgName = owner?.organisationName || ''
  const projectName = project?.name || 'Connecting…'

  return (
    <div ref={containerRef} className="relative">
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          title="View project owner & account options"
          className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition-colors duration-150 hover:bg-[var(--bg-hover)]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <FlagPlanLogo size={26} />
            <div className="min-w-0">
              <div className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                FlagPlan
              </div>
              <div className="truncate text-[11px] text-[var(--text-tertiary)]">
                {projectName}
              </div>
            </div>
          </div>
          <IconChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[var(--text-primary)]' : ''
            }`}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          title="View project owner & account options"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <FlagPlanLogo size={20} />
          <span className="max-w-[120px] truncate">{ownerName}</span>
          <IconChevronDown
            className={`h-3.5 w-3.5 text-[var(--text-tertiary)] transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {isOpen && (
        <div
          role="menu"
          aria-label="Project owner info and session actions"
          className={`mac-panel sheet-spring absolute z-[80] mt-2 w-72 overflow-hidden p-2 ${
            variant === 'sidebar' ? 'left-0' : 'right-0'
          }`}
          style={{ boxShadow: 'var(--shadow-sheet)' }}
        >
          {/* Current Flagsmith Project Owner Info */}
          <div className="rounded-xl bg-[var(--bg-panel-subtle)]/75 p-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                <IconUser className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                    {ownerName}
                  </span>
                  <span className="shrink-0 rounded-full bg-[var(--bg-selected)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                    {ownerRole}
                  </span>
                </div>
                {ownerEmail && (
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <IconMail className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                    <span className="truncate">{ownerEmail}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-2.5 space-y-1 border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--text-secondary)]">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[var(--text-tertiary)]">
                  <IconFlag className="h-3 w-3" />
                  Project
                </span>
                <span className="truncate font-mono font-medium text-[var(--text-primary)]">
                  {projectName}
                </span>
              </div>
              {orgName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[var(--text-tertiary)]">
                    <IconBuilding className="h-3 w-3" />
                    Organisation
                  </span>
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {orgName}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Logout Button */}
          <div className="mt-1.5 border-t border-[var(--border-hairline)] pt-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false)
                onRequestLogout()
              }}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium text-[var(--sem-off-text)] transition-colors hover:bg-[#ff453a]/10"
            >
              <IconLogOut className="h-4 w-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Confirmation modal before ending session and redirecting to Home / Login page.
 */
export function LogoutConfirmModal({
  isOpen,
  projectName,
  isLoggingOut,
  onCancel,
  onConfirm,
}) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
    >
      <div
        className="sheet-spring w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
      >
        <div className="flex items-start justify-between">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ff453a]/12 text-[var(--sem-off-text)]">
            <IconLogOut className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoggingOut}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close confirmation dialog"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        <h3
          id="logout-confirm-title"
          className="mt-4 text-[17px] font-semibold tracking-tight text-[var(--text-primary)]"
        >
          Are you sure you want to logout?
        </h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          This ends your active session for{' '}
          <span className="font-mono font-medium text-[var(--text-primary)]">
            {projectName || 'FlagPlan'}
          </span>{' '}
          and redirects you to the home login page.
        </p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoggingOut}
            className="min-h-[42px] flex-1 rounded-xl border border-[var(--border-strong)] bg-transparent px-4 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoggingOut}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--sem-off)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isLoggingOut ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Logging out…
              </>
            ) : (
              <>
                <IconLogOut className="h-4 w-4" />
                Logout
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
