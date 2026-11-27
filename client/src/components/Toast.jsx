import { IconCheckCircle, IconInfo, IconAlert, IconX } from './Icons'

export default function ToastContainer({ toasts = [], onDismiss }) {
  if (toasts.length === 0) return null

  return (
    <div
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success'
        const isWarning = toast.type === 'warning'
        const isError = toast.type === 'error'

        const iconColor = isSuccess
          ? 'text-[var(--sem-on-text)]'
          : isError
            ? 'text-[var(--sem-off-text)]'
            : isWarning
              ? 'text-[var(--sem-hold-text)]'
              : 'text-[var(--accent)]'

        return (
          <div
            key={toast.id}
            className="mac-panel pointer-events-auto flex items-start gap-3 px-4 py-3 transition-all duration-200 ease-out"
            style={{ boxShadow: 'var(--shadow-sheet)' }}
          >
            <div className={`mt-0.5 shrink-0 ${iconColor}`}>
              {isSuccess ? (
                <IconCheckCircle className="h-4 w-4" />
              ) : isError || isWarning ? (
                <IconAlert className="h-4 w-4" />
              ) : (
                <IconInfo className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-secondary)]">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label="Dismiss notification"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
