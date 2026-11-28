import { useEffect, useRef, useState } from 'react'
import {
  Search,
  ShoppingBag,
  Sun,
  Moon,
  Lock,
  ReceiptText,
  X,
  Zap,
} from 'lucide-react'
import { formatMoney } from '../data/catalog'
import { ProductThumbnail } from './ProductCard'
import { Skeleton } from './Skeleton'

export default function StoreHeader({
  appName,
  categories,
  activeCategory,
  onSelectCategory,
  searchQuery,
  onChangeSearch,
  onSubmitSearch,
  searchResults,
  isSearchingRemote = false,
  searchLatencyMs = 7,
  isFastSearchOn,
  isEuBannerOn,
  isFlagsLoading = false,
  useEurVat,
  onToggleCurrency,
  isDarkModeFlagOn,
  theme,
  onToggleTheme,
  cartCount,
  onOpenBag,
  onOpenOrders,
  onQuickViewProduct,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [submittedNotice, setSubmittedNotice] = useState('')
  const searchInputRef = useRef(null)
  const searchBoxRef = useRef(null)

  // Keyboard shortcuts (`Ctrl+K` / `Cmd+K` / `/`) focus instant search only when fast_search is ON
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!isFastSearchOn) return
      const tag = document.activeElement?.tagName
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        setDropdownOpen(true)
      } else if (e.key === '/' && !isTyping) {
        e.preventDefault()
        searchInputRef.current?.focus()
        setDropdownOpen(true)
      } else if (e.key === 'Escape') {
        setDropdownOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFastSearchOn])

  useEffect(() => {
    const onClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const handleFormSubmit = (e) => {
    e.preventDefault()
    if (onSubmitSearch) {
      onSubmitSearch(searchQuery)
    }
    if (!isFastSearchOn) {
      setSubmittedNotice(
        searchQuery.trim() ? `Showing results for "${searchQuery.trim()}"` : '',
      )
    }
  }

  return (
    <div className="sticky top-0 z-30">
      {/* eu_pricing_banner ON (or smooth shimmer skeleton while flag updates) */}
      {isFlagsLoading && isEuBannerOn ? (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--ink-primary)]/90 px-4 py-2">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <Skeleton className="h-4 w-72 opacity-40" />
            <Skeleton className="h-5 w-32 rounded-full opacity-40" />
          </div>
        </div>
      ) : (
        isEuBannerOn && (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--ink-primary)] px-4 py-2 text-[12px] text-[var(--bg-canvas)]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-medium">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--sem-on)]" />
                <span>Tax-Inclusive Pricing (VAT Included) &bull; Free EU Express Delivery</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="opacity-70">Currency:</span>
                <button
                  type="button"
                  onClick={onToggleCurrency}
                  className="rounded-full border border-current/25 px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-opacity hover:opacity-80"
                >
                  {useEurVat ? 'EUR € (VAT Incl.)' : 'USD $ (Switch to EUR €)'}
                </button>
              </div>
            </div>
          </div>
        )
      )}

      {/* Frosted Navigation Chrome */}
      <header className="atelier-chrome border-b border-[var(--border-hairline)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          {/* Brand + Nav Links */}
          <div className="flex items-center gap-5">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault()
                onSelectCategory('All')
                onChangeSearch('')
                onSubmitSearch?.('')
                setSubmittedNotice('')
              }}
              className="flex items-center gap-2.5 text-[16px] font-semibold tracking-tight text-[var(--ink-primary)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--ink-primary)] text-[11px] font-bold tracking-tighter text-[var(--bg-elevated)]">
                AS
              </span>
              <span>{appName}</span>
            </a>

            <nav className="hidden items-center gap-1 lg:flex" aria-label="Product categories">
              {categories.slice(0, 6).map((cat) => {
                const active = activeCategory === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              })}
            </nav>
          </div>

          {/* Search + Utility Controls */}
          <div className="flex flex-1 items-center justify-end gap-2.5 lg:flex-initial">
            <div ref={searchBoxRef} className="relative w-full max-w-xs sm:w-64 md:w-80">
              <form onSubmit={handleFormSubmit} className="relative flex items-center">
                <Search
                  strokeWidth={1.5}
                  className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ink-tertiary)]"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onFocus={() => {
                    if (isFastSearchOn) setDropdownOpen(true)
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value
                    onChangeSearch(nextVal)
                    if (!nextVal) setSubmittedNotice('')
                    if (isFastSearchOn) setDropdownOpen(true)
                  }}
                  placeholder={
                    isFastSearchOn
                      ? 'Instant search (laptop, watch, samsung…) '
                      : 'Search products (press Enter)…'
                  }
                  aria-label="Search products"
                  className={`atelier-input min-h-[38px] w-full pl-9 text-[13px] ${
                    isFastSearchOn ? 'pr-24' : 'pr-16'
                  }`}
                />

                {isFastSearchOn ? (
                  <div className="absolute right-2 flex items-center gap-1">
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          onChangeSearch('')
                          onSubmitSearch?.('')
                          setDropdownOpen(false)
                        }}
                        aria-label="Clear search"
                        className="rounded p-0.5 text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="inline-flex items-center gap-0.5 rounded bg-[var(--sem-on)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--sem-on-ink)]">
                      <Zap className="h-2.5 w-2.5" />
                      {searchLatencyMs}ms
                    </span>
                    <kbd className="hidden rounded border border-[var(--border-hairline)] px-1 py-0.5 font-mono text-[10px] text-[var(--ink-tertiary)] sm:inline-block">
                      /
                    </kbd>
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="absolute right-1.5 rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    Go
                  </button>
                )}
              </form>

              {/* fast_search ON -> Live instant autocomplete dropdown with real thumbnails */}
              {isFastSearchOn && dropdownOpen && searchQuery.trim().length > 0 && (
                <div
                  className="atelier-card modal-enter absolute right-0 top-11 z-40 w-full min-w-[300px] overflow-hidden p-2"
                  style={{ boxShadow: 'var(--shadow-drawer)' }}
                >
                  <div className="flex items-center justify-between px-2.5 py-1 text-[11px] text-[var(--ink-tertiary)]">
                    <span>
                      {isSearchingRemote ? 'Searching API…' : `Live matches (${searchResults.length})`}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--sem-on-ink)]">
                      {searchLatencyMs} ms
                    </span>
                  </div>
                  {isSearchingRemote && searchResults.length === 0 ? (
                    <div className="space-y-2 p-2">
                      {[1, 2, 3].map((row) => (
                        <div key={row} className="flex items-center gap-3">
                          <Skeleton className="h-9 w-9 rounded-lg" />
                          <div className="flex-1 space-y-1">
                            <Skeleton className="h-3.5 w-3/4" />
                            <Skeleton className="h-3 w-1/3" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="px-3 py-5 text-center text-[13px] text-[var(--ink-secondary)]">
                      No products matching &ldquo;{searchQuery}&rdquo;
                    </div>
                  ) : (
                    <div className="mt-1 max-h-80 space-y-1 overflow-y-auto">
                      {searchResults.slice(0, 8).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onQuickViewProduct(item)
                            setDropdownOpen(false)
                          }}
                          className="flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-image-stage)] p-1">
                              <ProductThumbnail product={item} className="h-full w-full" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                {item.name}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[var(--ink-tertiary)]">
                                {item.brand} &middot; {item.category}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-[var(--ink-primary)]">
                            {formatMoney(item.priceUsd, { useEurVat })}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!isFastSearchOn && submittedNotice && (
                <div className="mt-1 px-1 text-[11px] text-[var(--ink-tertiary)]">
                  {submittedNotice}
                </div>
              )}
            </div>

            {/* Order History / Reorder trigger */}
            <button
              type="button"
              onClick={onOpenOrders}
              title="Order history"
              aria-label="Open order history"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
            >
              <ReceiptText strokeWidth={1.5} className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Orders</span>
            </button>

            {/* dark_mode Flag-Gated Theme Switcher */}
            {isFlagsLoading ? (
              <Skeleton className="h-9 w-9 rounded-full" />
            ) : isDarkModeFlagOn ? (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                {theme === 'dark' ? (
                  <Sun strokeWidth={1.5} className="h-4 w-4 text-[var(--sem-warn)]" />
                ) : (
                  <Moon strokeWidth={1.5} className="h-4 w-4 text-[var(--accent)]" />
                )}
              </button>
            ) : (
              <span
                title="Dark mode locked OFF by dark_mode feature flag"
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium text-[var(--ink-tertiary)]"
              >
                <Lock strokeWidth={1.5} className="h-3 w-3" />
                <span className="hidden xl:inline">Light</span>
              </span>
            )}

            {/* Shopping Bag */}
            <button
              type="button"
              onClick={onOpenBag}
              aria-label="Open shopping bag"
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--accent)] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              <ShoppingBag strokeWidth={1.5} className="h-4 w-4" />
              <span className="tabular-nums font-semibold">{cartCount}</span>
            </button>
          </div>
        </div>
      </header>
    </div>
  )
}
