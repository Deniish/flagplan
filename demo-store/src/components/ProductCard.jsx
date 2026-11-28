import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import ProductArtwork from './ProductArtwork'
import { formatMoney } from '../data/catalog'

export function ProductThumbnail({ product, className = 'h-full w-full' }) {
  const [imgFailed, setImgFailed] = useState(false)

  if (product?.thumbnail && !imgFailed) {
    return (
      <img
        src={product.thumbnail}
        alt={product.name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain transition-transform duration-300 group-hover:scale-[1.03]`}
      />
    )
  }

  return (
    <ProductArtwork
      productId={product?.fallbackArtId || product?.id}
      className={className}
    />
  )
}

export default function ProductCard({
  product,
  useEurVat,
  isEuBannerOn,
  badgeText = '',
  reasonText = '',
  justAdded = false,
  onAddToBag,
  onInspect,
}) {
  return (
    <article className="atelier-card group flex flex-col justify-between p-5 hover:border-[var(--border-strong)]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
              {product.category}
            </span>
            {badgeText && (
              <span className="rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                {badgeText}
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-[var(--ink-tertiary)]">{product.id}</span>
        </div>

        {/* Clickable Product Visual Stage */}
        <button
          type="button"
          onClick={() => onInspect(product)}
          className="mt-4 flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl bg-[var(--bg-image-stage)] p-4 text-[var(--ink-primary)] transition-colors"
          aria-label={`Inspect ${product.name}`}
        >
          <ProductThumbnail product={product} className="h-36 w-full" />
        </button>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-semibold leading-snug tracking-tight text-[var(--ink-primary)]">
              <button
                type="button"
                onClick={() => onInspect(product)}
                className="line-clamp-1 text-left hover:underline"
              >
                {product.name}
              </button>
            </h3>
            <span className="shrink-0 text-[15px] font-semibold tabular-nums text-[var(--ink-primary)]">
              {formatMoney(product.priceUsd, { useEurVat })}
            </span>
          </div>

          <p className="mt-1 line-clamp-2 text-[13px] text-[var(--ink-secondary)]">
            {product.tagline}
          </p>

          {reasonText && (
            <p className="mt-2 text-[11px] font-medium text-[var(--accent)]">{reasonText}</p>
          )}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
        <div className="min-w-0 truncate text-[11px] text-[var(--ink-tertiary)]">
          {isEuBannerOn ? (
            <span className="font-medium text-[var(--sem-on-ink)]">
              VAT Incl. &bull; Free EU Express
            </span>
          ) : (
            <span>{product.finish}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onAddToBag(product)}
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors ${
            justAdded
              ? 'bg-[var(--sem-on)] text-white'
              : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
          }`}
        >
          {justAdded ? (
            <>
              <Check strokeWidth={1.75} className="h-3.5 w-3.5" />
              Added
            </>
          ) : (
            <>
              <Plus strokeWidth={1.75} className="h-3.5 w-3.5" />
              Add to bag
            </>
          )}
        </button>
      </div>
    </article>
  )
}
