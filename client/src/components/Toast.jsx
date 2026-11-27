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

        const borderColor = isSuccess
          ? 'border-teal-200'
          : isError
            ? 'border-red-200'
            : isWarning
              ? 'border-amber-200'
              : 'border-slate-200'

        const iconColor = isSuccess
          ? 'text-teal-600'
          : isError
            ? 'text-red-600'
            : isWarning
              ? 'text-amber-600'
              : 'text-slate-700'

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-lg border ${borderColor} bg-white px-4 py-3 shadow-lg transition-all duration-200`}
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
              <p className="text-xs font-semibold text-slate-900">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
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
