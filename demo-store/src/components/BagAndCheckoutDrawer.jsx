import { useState } from 'react'
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  CreditCard,
  Sparkles,
  Tag,
} from 'lucide-react'
import { ProductThumbnail } from './ProductCard'
import { Skeleton } from './Skeleton'
import FlagHighlightBox from './FlagHighlightBox'
import {
  formatMoney,
  formatCurrencyValue,
  getCurrencyAmount,
  getRecommendedProducts,
} from '../data/catalog'

export default function BagAndCheckoutDrawer({
  isOpen,
  onClose,
  cart,
  catalogProducts,
  onUpdateQty,
  onRemoveItem,
  onAddToBag,
  onClearBag,
  user,
  useEurVat,
  isEuBannerOn,
  isNewCheckoutOn,
  isAiRecommendationsOn,
  isReferralOn,
  isFlagsLoading = false,
  referralCode,
  applyReferralCredit,
  onToggleReferralCredit,
}) {
  const [stage, setStage] = useState('bag') // 'bag' | 'checkout' | 'confirmed'
  const [classicStep, setClassicStep] = useState(1) // 1 = Shipping, 2 = Payment, 3 = Confirm
  const [shippingName, setShippingName] = useState('')
  const [shippingCity, setShippingCity] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('card_ending_4242')
  const [promoCode, setPromoCode] = useState('')
  const [confirmedOrderId, setConfirmedOrderId] = useState('')

  if (!isOpen) return null

  const defaultName = shippingName || user?.name || 'Alex Morgan'
  const defaultCity =
    shippingCity ||
    (user?.traits?.region === 'eu'
      ? 'Berlin, Germany'
      : user?.traits?.region === 'apac'
        ? 'Tokyo, Japan'
        : 'San Francisco, CA')

  const subtotalUsd = cart.reduce((sum, item) => sum + item.priceUsd * item.qty, 0)
  const subtotalDisplay = cart.reduce(
    (sum, item) => sum + getCurrencyAmount(item.priceUsd, { useEurVat }) * item.qty,
    0,
  )
  const creditAmount = isReferralOn && applyReferralCredit && cart.length > 0 ? 25 : 0
  const estimatedTax = isEuBannerOn
    ? 0
    : Math.round(Math.max(0, subtotalDisplay - creditAmount) * 0.08 * 100) / 100
  const totalDisplay = Math.max(0, subtotalDisplay - creditAmount + estimatedTax)

  const upsells = isAiRecommendationsOn
    ? getRecommendedProducts(user, catalogProducts, cart).slice(0, 2)
    : []

  const handleCompleteOrder = () => {
    const num = Math.floor(10000 + Math.random() * 89999)
    setConfirmedOrderId(`AT-${num}`)
    setStage('confirmed')
    onClearBag()
  }

  const handleCloseReset = () => {
    if (stage === 'confirmed') {
      setStage('bag')
      setClassicStep(1)
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={handleCloseReset}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
    >
      <div
        className="drawer-enter flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
        style={{ boxShadow: 'var(--shadow-drawer)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag strokeWidth={1.5} className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-[16px] font-semibold">
                {stage === 'confirmed'
                  ? 'Order Confirmed'
                  : stage === 'checkout'
                    ? isNewCheckoutOn
                      ? 'Express Checkout'
                      : `Checkout (${classicStep}/3)`
                    : 'Your Bag'}
              </h2>
              <p className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                {stage === 'checkout'
                  ? `new_checkout: ${isNewCheckoutOn ? 'ON (1-Page Express)' : 'OFF (Classic 3-Step)'}`
                  : `${cart.reduce((a, b) => a + b.qty, 0)} item(s)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseReset}
            aria-label="Close bag drawer"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {stage === 'confirmed' ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--sem-on)]/15 text-[var(--sem-on-ink)]">
                <CheckCircle2 strokeWidth={1.5} className="h-8 w-8" />
              </div>
              <h3 className="mt-4 text-[22px] font-semibold tracking-tight">
                Thank you, {defaultName}
              </h3>
              <p className="mt-1.5 max-w-xs text-[13px] text-[var(--ink-secondary)]">
                Your simulated order was placed via{' '}
                <span className="font-mono font-semibold text-[var(--ink-primary)]">
                  {isNewCheckoutOn ? 'Express Checkout' : 'Classic Checkout'}
                </span>
                .
              </p>
              <div className="mt-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-3.5 font-mono text-[12px]">
                Confirmation: <strong>#{confirmedOrderId}</strong>
              </div>
              <button
                type="button"
                onClick={handleCloseReset}
                className="mt-8 min-h-[42px] rounded-full bg-[var(--accent)] px-6 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Continue shopping
              </button>
            </div>
          ) : stage === 'bag' ? (
            <div className="space-y-6">
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-10 text-center">
                  <p className="text-[14px] font-medium text-[var(--ink-primary)]">
                    Your bag is empty.
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                    Add products from the storefront or use Orders for quick reorder.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-image-stage)] p-2">
                          <ProductThumbnail product={item} className="h-full w-full" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-[var(--ink-primary)]">
                            {item.name}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                            {item.id} &middot; {formatMoney(item.priceUsd, { useEurVat })} each
                          </div>
                          <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.name}`}
                              onClick={() => onUpdateQty(item.id, item.qty - 1)}
                              className="rounded-full p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[18px] text-center font-mono text-[12px] tabular-nums">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.name}`}
                              onClick={() => onUpdateQty(item.id, item.qty + 1)}
                              className="rounded-full p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <span className="font-mono text-[13px] font-semibold tabular-nums">
                          {formatMoney(item.priceUsd * item.qty, { useEurVat })}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="text-[var(--ink-tertiary)] transition-colors hover:text-[var(--sem-off-ink)]"
                        >
                          <Trash2 strokeWidth={1.5} className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* referral_program ON -> Credit preview toggle */}
              {isReferralOn && cart.length > 0 && (
                <FlagHighlightBox
                  flagName="referral_program"
                  enabled={true}
                  dense
                  block
                  tooltipSide="top-right"
                >
                  <div className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--accent-tint)] px-4 py-3 text-[13px]">
                    <div>
                      <div className="font-semibold text-[var(--ink-primary)]">
                        Creator referral credit ({useEurVat ? '€25' : '$25'})
                      </div>
                      <div className="font-mono text-[11px] text-[var(--ink-secondary)]">
                        Code {referralCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleReferralCredit}
                      className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                        applyReferralCredit
                          ? 'bg-[var(--sem-on)] text-white'
                          : 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                      }`}
                    >
                      {applyReferralCredit ? 'Applied' : 'Apply'}
                    </button>
                  </div>
                </FlagHighlightBox>
              )}

              {/* ai_recommendations ON -> Companion Upsells */}
              {isFlagsLoading ? (
                <div className="space-y-2 border-t border-[var(--border-hairline)] pt-5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-16 w-full rounded-2xl" />
                  <Skeleton className="h-16 w-full rounded-2xl" />
                </div>
              ) : (
                isAiRecommendationsOn &&
                upsells.length > 0 && (
                  <FlagHighlightBox
                    flagName="ai_recommendations"
                    enabled={true}
                    dense
                    block
                    tooltipSide="top-right"
                  >
                    <div className="w-full border-t border-[var(--border-hairline)] pt-4">
                      <div className="mb-3 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink-secondary)]">
                        <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span>Recommended additions for your setup</span>
                      </div>
                      <div className="space-y-2.5">
                        {upsells.map(({ product, reason }) => (
                          <div
                            key={product.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-image-stage)] p-1.5">
                                <ProductThumbnail product={product} className="h-full w-full" />
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-semibold text-[var(--ink-primary)]">
                                  {product.name}
                                </div>
                                <div className="truncate text-[11px] text-[var(--ink-tertiary)]">
                                  {reason}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAddToBag(product)}
                              className="shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1 text-[12px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--bg-hover)]"
                            >
                              + {formatMoney(product.priceUsd, { useEurVat })}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </FlagHighlightBox>
                )
              )}
            </div>
          ) : isNewCheckoutOn ? (
            /* new_checkout: ON -> Single-Page Express Checkout */
            <FlagHighlightBox
              flagName="new_checkout"
              enabled={true}
              dense
              block
              tooltipSide="top-right"
            >
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-tint)] px-3.5 py-2.5 text-[12px] text-[var(--ink-primary)]">
                  Single-Page Express Checkout enabled via{' '}
                  <code className="font-mono font-semibold">new_checkout</code>. All details unified in one pass.
                </div>

                <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                    Shipping destination
                  </div>
                  <input
                    type="text"
                    value={defaultName}
                    onChange={(e) => setShippingName(e.target.value)}
                    placeholder="Recipient full name"
                    className="atelier-input min-h-[40px] w-full px-3 text-[13px]"
                  />
                  <input
                    type="text"
                    value={defaultCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    placeholder="City & Country"
                    className="atelier-input min-h-[40px] w-full px-3 text-[13px]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                      <CreditCard strokeWidth={1.5} className="h-3.5 w-3.5" />
                      Payment
                    </div>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="atelier-input min-h-[38px] w-full px-2.5 text-[12px]"
                    >
                      <option value="card_ending_4242">Visa ending in 4242</option>
                      <option value="express_pay">Instant Studio Pay</option>
                      <option value="wire_invoice">Corporate Invoice</option>
                    </select>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                      <Tag strokeWidth={1.5} className="h-3.5 w-3.5" />
                      Promo Code
                    </div>
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder={isReferralOn ? referralCode : 'Optional code'}
                      className="atelier-input min-h-[38px] w-full px-2.5 font-mono text-[12px]"
                    />
                  </div>
                </div>
              </div>
            </FlagHighlightBox>
          ) : (
            /* new_checkout: OFF -> Classic 3-Step Multi-Stage Checkout */
            <FlagHighlightBox
              flagName="new_checkout"
              enabled={false}
              dense
              block
              tooltipSide="top-right"
            >
              <div className="space-y-5">
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-medium">
                {[
                  { n: 1, label: '1. Shipping' },
                  { n: 2, label: '2. Payment' },
                  { n: 3, label: '3. Confirm' },
                ].map((s) => (
                  <div
                    key={s.n}
                    className={`rounded-xl border px-2 py-2 ${
                      classicStep === s.n
                        ? 'border-[var(--accent)] bg-[var(--accent-tint)] font-semibold text-[var(--accent)]'
                        : classicStep > s.n
                          ? 'border-[var(--sem-on)]/40 bg-[var(--sem-on)]/10 text-[var(--sem-on-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-tertiary)]'
                    }`}
                  >
                    {s.label}
                  </div>
                ))}
              </div>

              {classicStep === 1 && (
                <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[13px] font-semibold">Step 1: Enter Shipping Details</div>
                  <input
                    type="text"
                    value={defaultName}
                    onChange={(e) => setShippingName(e.target.value)}
                    placeholder="Full name"
                    className="atelier-input min-h-[42px] w-full px-3 text-[13px]"
                  />
                  <input
                    type="text"
                    value={defaultCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    placeholder="City & Country"
                    className="atelier-input min-h-[42px] w-full px-3 text-[13px]"
                  />
                </div>
              )}

              {classicStep === 2 && (
                <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[13px] font-semibold">Step 2: Select Payment Method</div>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="atelier-input min-h-[42px] w-full px-3 text-[13px]"
                  >
                    <option value="card_ending_4242">Visa ending in 4242</option>
                    <option value="wire_invoice">Corporate Invoice</option>
                  </select>
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Optional promo code"
                    className="atelier-input min-h-[42px] w-full px-3 font-mono text-[12px]"
                  />
                </div>
              )}

              {classicStep === 3 && (
                <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-[13px]">
                  <div className="font-semibold">Step 3: Final Verification</div>
                  <div className="text-[var(--ink-secondary)]">
                    Ship to: <strong className="text-[var(--ink-primary)]">{defaultName}</strong> ({defaultCity})
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    Payment: <span className="font-mono text-[var(--ink-primary)]">{paymentMethod}</span>
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    Items: <strong className="text-[var(--ink-primary)]">{cart.length} product(s)</strong>
                  </div>
                </div>
              )}
            </div>
            </FlagHighlightBox>
          )}
        </div>

        {/* Footer Totals & CTA */}
        {stage !== 'confirmed' && cart.length > 0 && (
          <div className="space-y-3 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-6 text-[13px]">
            <div className="space-y-1.5">
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Subtotal {subtotalUsd > 0 && isEuBannerOn ? '(VAT Incl.)' : ''}</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyValue(subtotalDisplay, { useEurVat })}
                </span>
              </div>
              {creditAmount > 0 && (
                <div className="flex justify-between text-[var(--sem-on-ink)]">
                  <span>Referral credit</span>
                  <span className="font-mono tabular-nums">
                    &minus;{formatCurrencyValue(creditAmount, { useEurVat })}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>{isEuBannerOn ? 'Shipping & Tax (EU Express)' : 'Estimated Tax (8%)'}</span>
                <span className="font-mono tabular-nums">
                  {isEuBannerOn ? 'Free / Included' : formatCurrencyValue(estimatedTax, { useEurVat })}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 text-[15px] font-semibold text-[var(--ink-primary)]">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyValue(totalDisplay, { useEurVat })}
                </span>
              </div>
            </div>

            {stage === 'bag' ? (
              <FlagHighlightBox
                flagName="new_checkout"
                enabled={isNewCheckoutOn}
                dense
                block
                tooltipSide="top"
              >
                <button
                  type="button"
                  onClick={() => {
                    setStage('checkout')
                    setClassicStep(1)
                  }}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  <span>
                    {isNewCheckoutOn ? 'Express Checkout' : 'Proceed to Checkout'}
                  </span>
                  <ArrowRight strokeWidth={1.75} className="h-4 w-4" />
                </button>
              </FlagHighlightBox>
            ) : isNewCheckoutOn ? (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStage('bag')}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[var(--border-strong)] px-4 text-[13px] font-medium"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleCompleteOrder}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Place Express Order &mdash; {formatCurrencyValue(totalDisplay, { useEurVat })}
                </button>
              </div>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (classicStep === 1) setStage('bag')
                    else setClassicStep((s) => s - 1)
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-[var(--border-strong)] px-4 text-[13px] font-medium"
                >
                  <ArrowLeft strokeWidth={1.5} className="h-3.5 w-3.5" />
                  Back
                </button>
                {classicStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setClassicStep((s) => s + 1)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    Continue
                    <ArrowRight strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCompleteOrder}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    Confirm &amp; Place Order
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
