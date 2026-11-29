import { useState, useRef } from 'react'
import {
  IconKey,
  IconLock,
  IconShield,
  IconPencil,
  IconCheck,
  IconExternalLink,
  IconArrowLeft,
  IconArrowRight,
  IconHome,
  IconSun,
  IconMoon,
  IconEye,
  IconEyeOff,
  IconAlert,
  IconUserPlus,
} from './Icons'
import FlagPlanLogo from './FlagPlanLogo'

/**
 * Editable-on-demand input wrapper: locked placeholder styling by default with an inline pencil SVG button.
 */
function LockedEditableInput({
  id,
  label,
  value,
  onChange,
  isEditing,
  onToggleEdit,
  placeholder,
  type = 'text',
  helperText,
  inputMode,
}) {
  const inputRef = useRef(null)

  const handleToggle = () => {
    const next = !isEditing
    onToggleEdit(next)
    if (next) {
      setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select?.()
      }, 0)
    }
  }

  return (
    <div>
      <label htmlFor={id} className="block text-[12px] font-medium text-[var(--text-primary)]">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          ref={inputRef}
          id={id}
          type={type}
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          readOnly={!isEditing}
          placeholder={placeholder}
          aria-readonly={!isEditing}
          className={`mac-input min-h-[42px] w-full pl-3.5 pr-10 font-mono text-[13px] ${
            !isEditing ? 'mac-input-locked' : ''
          }`}
        />
        <button
          type="button"
          onClick={handleToggle}
          title={isEditing ? `Lock ${label}` : `Edit ${label}`}
          aria-label={isEditing ? `Done editing ${label}` : `Edit ${label}`}
          className={`absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg transition-colors ${
            isEditing
              ? 'bg-[var(--bg-selected)] text-[var(--accent)]'
              : 'text-[var(--text-tertiary)]/75 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          {isEditing ? <IconCheck className="h-3.5 w-3.5" /> : <IconPencil className="h-3.5 w-3.5" />}
        </button>
      </div>
      {helperText && (
        <p className="mt-1 text-[11px] leading-snug text-[var(--text-tertiary)]">{helperText}</p>
      )}
    </div>
  )
}

/**
 * FlagPlan Register / Create Account view.
 * Stores BYOK configuration inside an AES-256-GCM Encrypted HttpOnly Cookie via Server Proxy.
 */
export default function RegisterView({
  theme,
  onToggleTheme,
  onGoToHome,
  onGoToLogin,
  onRegisterSuccess,
}) {
  const [flagsmithToken, setFlagsmithToken] = useState('')
  const [showToken, setShowToken] = useState(false)

  const [flagsmithApiUrl, setFlagsmithApiUrl] = useState('https://api.flagsmith.com/api/v1')
  const [isEditingApiUrl, setIsEditingApiUrl] = useState(false)

  const [projectName, setProjectName] = useState('')
  const [seedStarter, setSeedStarter] = useState(true)

  const [geminiKey, setGeminiKey] = useState('')
  const [showGeminiKey, setShowGeminiKey] = useState(false)

  const [adminPin, setAdminPin] = useState('')
  const [confirmAdminPin, setConfirmAdminPin] = useState('')
  const [showPins, setShowPins] = useState(false)

  const [demoMode, setDemoMode] = useState('false')
  const [isEditingDemoMode, setIsEditingDemoMode] = useState(false)

  const [host, setHost] = useState('127.0.0.1')
  const [isEditingHost, setIsEditingHost] = useState(false)

  const [port, setPort] = useState('8787')
  const [isEditingPort, setIsEditingPort] = useState(false)

  const [errorMsg, setErrorMsg] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isDark = theme === 'dark'
  const pinsEntered = Boolean(adminPin || confirmAdminPin)
  const pinsMismatch = Boolean(confirmAdminPin && adminPin !== confirmAdminPin)
  const pinsMatch = Boolean(adminPin && confirmAdminPin && adminPin === confirmAdminPin)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!flagsmithToken.trim()) {
      setErrorMsg('Flagsmith Management API Token is required.')
      return
    }
    if (!projectName.trim()) {
      setErrorMsg('Flagsmith Project Name is required.')
      return
    }
    if (adminPin.length < 4) {
      setErrorMsg('Admin PIN must be at least 4 characters.')
      return
    }
    if (adminPin !== confirmAdminPin) {
      setErrorMsg('Admin PIN and Confirm ADMIN_PIN must match.')
      return
    }

    setErrorMsg('')
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flagsmithToken: flagsmithToken.trim(),
          flagsmithApiUrl: flagsmithApiUrl.trim(),
          projectName: projectName.trim(),
          geminiKey: geminiKey.trim(),
          adminPin,
          confirmAdminPin,
          demoMode: demoMode === 'true',
          host: host.trim() || '127.0.0.1',
          port: Number(port) || 8787,
          seedStarter,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not register account.')
        return
      }

      setFlagsmithToken('')
      setGeminiKey('')
      setAdminPin('')
      setConfirmAdminPin('')
      onRegisterSuccess?.(data)
    } catch (err) {
      setErrorMsg(err.message || 'Could not connect to FlagPlan server.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header */}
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
              onClick={onGoToLogin}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Login</span>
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

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">
        <div className="space-y-6">
          {/* Security & Retention Disclosure Banner */}
          <section className="mac-panel border-[var(--border-strong)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ff9f0a]/15 text-[var(--sem-hold-text)]">
                  <IconAlert className="h-4 w-4" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Demo-Site Storage &amp; API Key Security Notice
                    </h2>
                    <span className="rounded-full bg-[var(--bg-selected)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                      AES-256-GCM HttpOnly Cookie · Server Proxy · Strict CSP
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    This demo site does <strong>not</strong> hold your pre-stored API keys and{' '}
                    <strong>never writes secrets to a database or disk</strong>. When you register,
                    your credentials are encrypted with <strong>AES-256-GCM</strong> inside an{' '}
                    <code className="font-mono text-[12px]">HttpOnly</code> cookie, decrypted strictly
                    in server RAM per proxied request, and automatically expire after{' '}
                    <strong>24 hours</strong> (or immediately if the server restarts, you clear
                    stored keys, or your session resets).
                  </p>
                  <p className="text-[12px] text-[var(--sem-hold-text)]">
                    Recommendation: Safe for temporary sandbox/demo testing; avoid long-lived master
                    production tokens on shared devices. Make sure to delete/revoke temporary API
                    keys after usage, or re-register with the same keys after a session reset.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Registration Form Card */}
          <section className="mac-panel p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]">
                  <IconUserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
                    Create FlagPlan Workspace Account
                  </h1>
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Connect or auto-create a Flagsmith project &amp; lock actions with your Admin PIN
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                <IconShield className="h-3.5 w-3.5 text-[var(--sem-on-text)]" />
                Zero plaintext key storage
              </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {/* Flagsmith Management Token */}
              <div>
                <label
                  htmlFor="reg-flagsmith-token"
                  className="block text-[12px] font-medium text-[var(--text-primary)]"
                >
                  FLAGSMITH_MANAGEMENT_TOKEN <span className="text-[var(--sem-off-text)]">*</span>
                </label>
                <div className="relative mt-1.5">
                  <IconKey className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    id="reg-flagsmith-token"
                    type={showToken ? 'text' : 'password'}
                    value={flagsmithToken}
                    onChange={(e) => setFlagsmithToken(e.target.value)}
                    autoComplete="off"
                    name="flagplan-reg-flagsmith-token"
                    placeholder="your_flagsmith_management_api_key_here"
                    className="mac-input min-h-[44px] w-full pl-10 pr-10 font-mono text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    aria-label={showToken ? 'Hide Flagsmith token' : 'Show Flagsmith token'}
                    className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    {showToken ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
                  </button>
                </div>
                <a
                  href="https://app.flagsmith.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  <span>
                    Create API key at app.flagsmith.com &rarr; Organisation Settings &rarr; API Access
                  </span>
                  <IconExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* Flagsmith API URL (locked default with pencil toggle) + Project Name */}
              <div className="grid gap-5 md:grid-cols-2">
                <LockedEditableInput
                  id="reg-flagsmith-api-url"
                  label="FLAGSMITH_API_URL"
                  value={flagsmithApiUrl}
                  onChange={setFlagsmithApiUrl}
                  isEditing={isEditingApiUrl}
                  onToggleEdit={setIsEditingApiUrl}
                  placeholder="https://api.flagsmith.com/api/v1"
                  helperText="Default Flagsmith Cloud endpoint. Click the pencil icon only for self-hosted Flagsmith URLs."
                />

                <div>
                  <label
                    htmlFor="reg-project-name"
                    className="block text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    FLAGSMITH_PROJECT_NAME <span className="text-[var(--sem-off-text)]">*</span>
                  </label>
                  <input
                    id="reg-project-name"
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="your_flagsmith_project_name"
                    className="mac-input mt-1.5 min-h-[42px] w-full px-3.5 font-mono text-[13px]"
                  />
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-tertiary)]">
                    Connects to an existing Flagsmith project, or automatically creates it in your
                    Flagsmith organisation if it doesn&apos;t exist yet.
                  </p>
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={seedStarter}
                      onChange={(e) => setSeedStarter(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                    />
                    <span>Auto-seed 7 starter flags &amp; 4 segments when creating a new project</span>
                  </label>
                </div>
              </div>

              {/* Gemini API Key (optional) */}
              <div>
                <label
                  htmlFor="reg-gemini-key"
                  className="block text-[12px] font-medium text-[var(--text-primary)]"
                >
                  GEMINI_API_KEY{' '}
                  <span className="font-normal text-[var(--text-tertiary)]">(Optional)</span>
                </label>
                <div className="relative mt-1.5">
                  <IconKey className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    id="reg-gemini-key"
                    type={showGeminiKey ? 'text' : 'password'}
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    autoComplete="off"
                    name="flagplan-reg-gemini-key"
                    placeholder="your_gemini_api_key_here"
                    className="mac-input min-h-[44px] w-full pl-10 pr-10 font-mono text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    aria-label={showGeminiKey ? 'Hide Gemini key' : 'Show Gemini key'}
                    className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    {showGeminiKey ? (
                      <IconEyeOff className="h-4 w-4" />
                    ) : (
                      <IconEye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  <span>Create API key at aistudio.google.com/apikey (uses rule-based fallback if blank)</span>
                  <IconExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* ADMIN_PIN + Confirm ADMIN_PIN */}
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-admin-pin"
                    className="block text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    ADMIN_PIN <span className="text-[var(--sem-off-text)]">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <IconLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                    <input
                      id="reg-admin-pin"
                      type={showPins ? 'text' : 'password'}
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      autoComplete="new-password"
                      name="flagplan-reg-pin"
                      placeholder="Set strong PIN (min 4 chars)"
                      className="mac-input min-h-[42px] w-full pl-10 pr-10 text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPins((v) => !v)}
                      aria-label={showPins ? 'Hide Admin PINs' : 'Show Admin PINs'}
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {showPins ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-admin-pin"
                    className="block text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    Confirm ADMIN_PIN <span className="text-[var(--sem-off-text)]">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <IconLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                    <input
                      id="reg-confirm-admin-pin"
                      type={showPins ? 'text' : 'password'}
                      value={confirmAdminPin}
                      onChange={(e) => setConfirmAdminPin(e.target.value)}
                      autoComplete="new-password"
                      name="flagplan-reg-confirm-pin"
                      placeholder="Re-enter ADMIN_PIN"
                      className={`mac-input min-h-[42px] w-full pl-10 pr-3.5 text-[13px] ${
                        pinsMismatch ? 'border-[var(--sem-off)]' : ''
                      }`}
                    />
                  </div>
                  {pinsEntered && (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        pinsMismatch
                          ? 'text-[var(--sem-off-text)]'
                          : pinsMatch
                            ? 'text-[var(--sem-on-text)]'
                            : 'text-[var(--text-tertiary)]'
                      }`}
                    >
                      {pinsMismatch
                        ? 'Admin PIN and Confirm ADMIN_PIN do not match.'
                        : pinsMatch
                          ? 'Admin PIN matches.'
                          : 'Re-enter the same Admin PIN to confirm.'}
                    </p>
                  )}
                </div>
              </div>

              {/* DEMO_MODE (locked placeholder + dropdown menu when pencil clicked), HOST, PORT */}
              <div className="grid gap-5 md:grid-cols-3">
                <div>
                  <label
                    htmlFor="reg-demo-mode"
                    className="block text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    DEMO_MODE
                  </label>
                  <div className="relative mt-1.5">
                    {isEditingDemoMode ? (
                      <select
                        id="reg-demo-mode"
                        value={demoMode}
                        onChange={(e) => setDemoMode(e.target.value)}
                        className="mac-input min-h-[42px] w-full pl-3.5 pr-10 font-mono text-[13px] font-semibold"
                      >
                        <option value="false">FALSE</option>
                        <option value="true">TRUE</option>
                      </select>
                    ) : (
                      <input
                        id="reg-demo-mode"
                        type="text"
                        readOnly
                        value={demoMode.toUpperCase()}
                        aria-readonly="true"
                        className="mac-input mac-input-locked min-h-[42px] w-full pl-3.5 pr-10 font-mono text-[13px]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setIsEditingDemoMode((v) => !v)}
                      title={isEditingDemoMode ? 'Lock DEMO_MODE' : 'Edit DEMO_MODE'}
                      aria-label={isEditingDemoMode ? 'Done editing DEMO_MODE' : 'Edit DEMO_MODE'}
                      className={`absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg transition-colors ${
                        isEditingDemoMode
                          ? 'bg-[var(--bg-selected)] text-[var(--accent)]'
                          : 'text-[var(--text-tertiary)]/75 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isEditingDemoMode ? (
                        <IconCheck className="h-3.5 w-3.5" />
                      ) : (
                        <IconPencil className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-tertiary)]">
                    Read-only lock: set <span className="font-mono">TRUE</span> to block all live
                    Flagsmith writes (<span className="font-mono">403</span>) while keeping previews active.
                  </p>
                </div>

                <LockedEditableInput
                  id="reg-host"
                  label="HOST"
                  value={host}
                  onChange={setHost}
                  isEditing={isEditingHost}
                  onToggleEdit={setIsEditingHost}
                  placeholder="127.0.0.1"
                  helperText="Default bind address metadata (live traffic routes via Server Proxy)."
                />

                <LockedEditableInput
                  id="reg-port"
                  label="PORT"
                  value={port}
                  onChange={setPort}
                  isEditing={isEditingPort}
                  onToggleEdit={setIsEditingPort}
                  placeholder="8787"
                  inputMode="numeric"
                  helperText="Default server port metadata (click pencil if overriding)."
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--sem-off)]/30 bg-[var(--sem-off)]/10 px-4 py-3 text-[13px] text-[var(--sem-off-text)]"
                >
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-5">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onGoToHome}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <IconHome className="h-3.5 w-3.5" />
                    <span>Home</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGoToLogin}
                    className="text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Already registered? Back to Login
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || pinsMismatch}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Validating &amp; Encrypting…
                    </>
                  ) : (
                    <>
                      <span>Encrypt &amp; Connect Workspace</span>
                      <IconArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  )
}
