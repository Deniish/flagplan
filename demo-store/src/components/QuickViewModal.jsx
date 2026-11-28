import { useState } from 'react'
import { X, Check, Truck } from 'lucide-react'
import ProductArtwork from './ProductArtwork'
import { formatMoney } from '../data/catalog'

export default function QuickViewModal({
  product,
  onClose,
  useEurVat,
  isEuBannerOn,
  onAddToBag,
}) {
  const [activeImgIdx, setActiveImgIdx] = useState(0)
  const [imgError, setImgError] = useState(false)

  if (!product) return null

  const images = Array.isArray(product.images) ? product.images : []
  const displaySrc = images[activeImgIdx] || product.thumbnail

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${product.name} specifications`}
    >
      <div
        className="modal-enter relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]"
        style={{ boxShadow: 'var(--shadow-drawer)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
        >
          <X strokeWidth={1.5} className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="flex flex-col items-center justify-between bg-[var(--bg-image-stage)] p-6">
            <div className="flex h-52 w-full items-center justify-center">
              {displaySrc && !imgError ? (
                <img
                  src={displaySrc}
                  alt={product.name}
                  onError={() => setImgError(true)}
                  className="max-h-48 w-full object-contain"
                />
              ) : (
                <ProductArtwork
                  productId={product.fallbackArtId || product.id}
                  className="h-48 w-full"
                />
              )}
            </div>

            {images.length > 1 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {images.slice(0, 4).map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => {
                      setActiveImgIdx(idx)
                      setImgError(false)
                    }}
                    className={`h-11 w-11 overflow-hidden rounded-lg border bg-[var(--bg-elevated)] p-1 transition-all ${
                      idx === activeImgIdx
                        ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                        : 'border-[var(--border-hairline)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={src} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-[var(--ink-tertiary)]">
              <span>{product.id}</span>
              <span>&middot;</span>
              <span>{product.finish}</span>
            </div>
          </div>

          <div className="flex flex-col justify-between p-6">
            <div>
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                {product.category}
              </span>
              <h2 className="mt-2.5 text-[20px] font-semibold tracking-tight text-[var(--ink-primary)]">
                {product.name}
              </h2>
              <div className="mt-1 text-[20px] font-semibold tabular-nums text-[var(--ink-primary)]">
                {formatMoney(product.priceUsd, { useEurVat })}
              </div>

              <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                {product.description}
              </p>

              <ul className="mt-4 space-y-1.5 border-t border-[var(--border-hairline)] pt-4 text-[12px] text-[var(--ink-secondary)]">
                {product.specs.map((spec) => (
                  <li key={spec} className="flex items-center gap-2">
                    <Check strokeWidth={1.75} className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 space-y-3 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
                <Truck strokeWidth={1.5} className="h-4 w-4 text-[var(--ink-tertiary)]" />
                <span>
                  {isEuBannerOn
                    ? 'VAT included · Complimentary EU express shipping'
                    : `Ships within ${product.deliveryDays} business days · Tax calculated at checkout`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddToBag(product)
                  onClose()
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Add to bag &mdash; {formatMoney(product.priceUsd, { useEurVat })}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
