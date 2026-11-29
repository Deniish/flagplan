import { ShieldOff, LogIn, UserPlus, RefreshCw } from 'lucide-react'

/**
 * Full-screen lockout displayed when the user logs out of FlagPlan
 * or when BYOK setup has not yet been completed on the host.
 */
export default function SessionEndedScreen({
  loginUrl,
  registerUrl = '/register',
  needsSetup = false,
  isChecking = false,
  statusNote = '',
  projectNameHint = '',
  onRetryRestore,
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 py-12 text-[var(--ink-primary)]">
      <div className="atelier-card w-full max-w-md p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--sem-off)]/30 bg-[var(--sem-off)]/12 text-[var(--sem-off-ink)]">
          <ShieldOff strokeWidth={1.75} className="h-7 w-7" />
        </div>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--sem-off)]/35 bg-[var(--sem-off)]/10 px-3 py-1 font-mono text-[11px] font-semibold text-[var(--sem-off-ink)]">
          <span className="h-2 w-2 rounded-full bg-[var(--sem-off)]" />
          {needsSetup ? 'ERROR: SESSION_REQUIRED' : 'ERROR: SESSION_ENDED'}
        </div>

        <h1 className="mt-4 text-[26px] font-semibold tracking-tight text-[var(--ink-primary)]">
          {needsSetup ? 'Demo Site Locked — Connect FlagPlan' : 'Demo Site Closed — Session Ended'}
        </h1>

        <p className="mt-2.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
          {needsSetup
            ? 'No Flagsmith credentials are configured on this server yet. Connect your keys on FlagPlan /register or log in to unlock Atelier Studio and live feature flags.'
            : `Your FlagPlan session was logged out${projectNameHint ? ` (${projectNameHint})` : ''}. Storefront preview access and live feature flag evaluations are paused until you sign back in to FlagPlan.`}
        </p>

        {statusNote && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[12px] text-[var(--ink-secondary)]"
          >
            {statusNote}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {needsSetup ? (
            <>
              <a
                href={registerUrl}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                <UserPlus strokeWidth={1.75} className="h-4 w-4" />
                <span>Connect Keys / Register in FlagPlan</span>
              </a>
              <a
                href={loginUrl}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <LogIn strokeWidth={1.75} className="h-4 w-4" />
                <span>Log in to FlagPlan</span>
              </a>
            </>
          ) : (
            <a
              href={loginUrl}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <LogIn strokeWidth={1.75} className="h-4 w-4" />
              <span>Log in to FlagPlan</span>
            </a>
          )}

          <button
            type="button"
            onClick={onRetryRestore}
            disabled={isChecking}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-55"
          >
            <RefreshCw strokeWidth={1.6} className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Checking session…' : 'Restore Session'}</span>
          </button>
        </div>

        <p className="mt-5 text-[11px] text-[var(--ink-tertiary)]">
          Auto-detects session: sign in or register on FlagPlan and return to this tab to restore automatically.
        </p>
      </div>
    </div>
  )
}
