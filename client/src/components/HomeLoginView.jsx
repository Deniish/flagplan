import { useState } from 'react'
import {
  IconUser,
  IconLock,
  IconArrowRight,
  IconArrowLeft,
  IconHome,
  IconShield,
  IconSun,
  IconMoon,
  IconEye,
  IconEyeOff,
  IconUserPlus,
  IconTrash,
} from './Icons'
import FlagPlanLogo from './FlagPlanLogo'

/**
 * FlagPlan Home & Login landing view.
 * Displayed after logout; validates Flagsmith username + ADMIN_PIN via /api/auth/login
 * and links to /register for BYOK encrypted setup.
 */
export default function HomeLoginView({
  theme,
  onToggleTheme,
  isAlreadySignedIn = false,
  sessionInfo = null,
  onGoToHome,
  onGoToWorkspace,
  onGoToRegister,
  onClearVault,
  onLoginSuccess,
}) {
  const [username, setUsername] = useState('')
  const [adminPin, setAdminPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isClearing, setIsClearing] = useState(false)

  const isDark = theme === 'dark'

  const handleSubmit = async (e) => {
    e.preventDefault()
    const cleanUser = username.trim()
    const cleanPin = adminPin.trim()

    if (!cleanUser || !cleanPin) {
      setErrorMsg('Enter both your Flagsmith username and Admin PIN.')
      return
    }

    setErrorMsg('')
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUser,
          adminPin: cleanPin,
        }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setErrorMsg(data.error || 'Invalid Flagsmith username or Admin PIN.')
        return
      }

      setAdminPin('')
      onLoginSuccess?.(data)
    } catch (err) {
      setErrorMsg(err.message || 'Could not connect to FlagPlan server.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClear = async () => {
    if (!onClearVault) return
    setIsClearing(true)
    try {
      await onClearVault()
    } finally {
      setIsClearing(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Translucent Chrome Header */}
      <header className="mac-chrome sticky top-0 z-20 border-b border-[var(--border-hairline)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
          <button
            type="button"
            onClick={onGoToHome}
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1.5 text-left transition-opacity hover:opacity-85"
          >
            <FlagPlanLogo size={28} />
            <div>
              <div className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                FlagPlan
              </div>
              <div className="text-[11px] text-[var(--text-tertiary)]">
                Back to landing page
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToHome}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <IconHome className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>

            <button
              type="button"
              onClick={onGoToRegister}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <IconUserPlus className="h-3.5 w-3.5" />
              <span>Register</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {isDark ? <IconSun className="h-3.5 w-3.5" /> : <IconMoon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Home + Login Content (Home section structured cleanly for future customization) */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12">
          {/* Home Overview Placeholder */}
          <section className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)]">
              <IconShield className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>FlagPlan Home</span>
            </div>

            <h1 className="text-[36px] font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[42px]">
              Preview every Flagsmith change before production sees it.
            </h1>

            <p className="max-w-lg text-[15px] leading-relaxed text-[var(--text-secondary)]">
              Simulate rollouts across 1,200 user identities, review AI blast-radius hazards,
              inspect individual flag traces, and gate production publishes with Admin PIN approval.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {isAlreadySignedIn && (
                <button
                  type="button"
                  onClick={onGoToWorkspace}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <span>Return to workspace</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onGoToRegister}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <IconUserPlus className="h-4 w-4 text-[var(--accent)]" />
                <span>Create Account / Bring Your Own Keys</span>
              </button>

              <button
                type="button"
                onClick={onGoToHome}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <IconArrowLeft className="h-4 w-4" />
                <span>Back to Home</span>
              </button>
            </div>
          </section>

          {/* Login Form Card */}
          <section className="lg:col-span-6">
            <div className="mac-panel mx-auto w-full max-w-md p-6 sm:p-7">
              <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]">
                  <IconLock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
                    Login to FlagPlan
                  </h2>
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Verify your Flagsmith workspace &amp; Admin PIN
                  </p>
                </div>
              </div>

              {sessionInfo?.hasVault && (
                <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/75 px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--text-primary)]">
                      Encrypted 24h vault active
                    </span>
                    {sessionInfo.projectNameHint && (
                      <span className="ml-1.5 font-mono text-[var(--text-secondary)]">
                        ({sessionInfo.projectNameHint})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={isClearing}
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--sem-off-text)] hover:underline disabled:opacity-50"
                  >
                    <IconTrash className="h-3 w-3" />
                    <span>{isClearing ? 'Clearing…' : 'Clear keys'}</span>
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-[13px] font-medium text-[var(--text-primary)]"
                  >
                    Flagsmith username
                  </label>
                  <div className="relative mt-1.5">
                    <IconUser className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      placeholder="Enter project name or owner email"
                      className="mac-input min-h-[44px] w-full pl-10 pr-3.5 text-[14px]"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">
                    Accepts your Flagsmith project name or owner email.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-admin-pin"
                    className="block text-[13px] font-medium text-[var(--text-primary)]"
                  >
                    Admin PIN
                  </label>
                  <div className="relative mt-1.5">
                    <IconLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                    <input
                      id="login-admin-pin"
                      type={showPin ? 'text' : 'password'}
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      autoComplete="current-password"
                      name="flagplan-login-pin"
                      placeholder="Enter Admin PIN"
                      className="mac-input min-h-[44px] w-full pl-10 pr-10 text-[14px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? 'Hide Admin PIN' : 'Show Admin PIN'}
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {showPin ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--sem-off)]/30 bg-[var(--sem-off)]/10 px-3.5 py-2.5 text-[13px] text-[var(--sem-off-text)]"
                  >
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Signing in…
                    </>
                  ) : (
                    <>
                      <span>Continue to FlagPlan</span>
                      <IconArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-center text-[12px] text-[var(--text-secondary)]">
                New here or want to connect your own Flagsmith project?{' '}
                <button
                  type="button"
                  onClick={onGoToRegister}
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  Create Account / Register
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
