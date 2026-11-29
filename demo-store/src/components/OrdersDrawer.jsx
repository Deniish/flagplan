import { X, RotateCcw, ReceiptText, CheckCircle2 } from 'lucide-react'
import { formatMoney, getPastOrdersForUser } from '../data/catalog'
import { ProductThumbnail } from './ProductCard'
import { Skeleton } from './Skeleton'
import FlagHighlightBox from './FlagHighlightBox'

export default function OrdersDrawer({
  isOpen,
  onClose,
  user,
  catalogProducts,
  isOneClickReorderOn,
  isFlagsLoading = false,
  useEurVat,
  onOneClickReorder,
}) {
  if (!isOpen) return null

  const orders = getPastOrdersForUser(user, catalogProducts)

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Order history"
    >
      <div
        className="drawer-enter flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
        style={{ boxShadow: 'var(--shadow-drawer)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ReceiptText strokeWidth={1.5} className="h-4 w-4 text-[var(--ink-secondary)]" />
            <div>
              <h2 className="text-[16px] font-semibold">
                {isOneClickReorderOn ? 'Order History & Quick Reorder' : 'Past Order Receipts'}
              </h2>
              <p className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                {user?.name || 'Guest'} &middot; {user?.id || 'usr_0001'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order history"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {isFlagsLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4"
                >
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-12 w-full rounded-xl" />
                  <Skeleton className="h-8 w-28 rounded-full" />
                </div>
              ))}
            </div>
          ) : (
            <>
              {!isOneClickReorderOn && (
                <FlagHighlightBox
                  flagName="one_click_reorder"
                  enabled={false}
                  block
                  tooltipSide="top-right"
                >
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[12px] text-[var(--ink-secondary)]">
                    <span className="font-mono font-semibold text-[var(--ink-primary)]">
                      one_click_reorder
                    </span>{' '}
                    is OFF &mdash; showing standard receipt view without instant Buy Again controls.
                  </div>
                </FlagHighlightBox>
              )}

              {orders.map((order) => {
                const totalUsd = order.items.reduce((acc, item) => acc + item.priceUsd, 0)
                return (
                  <div
                    key={order.orderId}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-mono text-[12px] font-semibold text-[var(--ink-primary)]">
                          Order #{order.orderId}
                        </div>
                        <div className="text-[11px] text-[var(--ink-tertiary)]">{order.date}</div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sem-on)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sem-on-ink)]">
                        <CheckCircle2 strokeWidth={1.5} className="h-3 w-3" />
                        {order.status}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-image-stage)] p-1.5">
                              <ProductThumbnail product={item} className="h-full w-full" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                {item.name}
                              </div>
                              <div className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                                {item.id}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[12px] tabular-nums text-[var(--ink-secondary)]">
                            {formatMoney(item.priceUsd, { useEurVat })}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3">
                      <div className="text-[12px] text-[var(--ink-secondary)]">
                        Total:{' '}
                        <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                          {formatMoney(totalUsd, { useEurVat })}
                        </span>
                      </div>

                      {isOneClickReorderOn && (
                        <FlagHighlightBox
                          flagName="one_click_reorder"
                          enabled={true}
                          dense
                          tooltipSide="top"
                        >
                          <button
                            type="button"
                            onClick={() => onOneClickReorder(order)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                          >
                            <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
                            Buy Again
                          </button>
                        </FlagHighlightBox>
                      )}
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
