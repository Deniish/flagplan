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
  RefreshCw,
  User,
  SlidersHorizontal,
  ChevronDown,
  WifiOff,
  Pause,
  Play,
} from 'lucide-react'
import { formatMoney } from '../data/catalog'
import { ProductThumbnail } from './ProductCard'
import { Skeleton } from './Skeleton'
import FlagHighlightBox from './FlagHighlightBox'

export default function StoreHeader({
  appName,
  onResetFilters,
  searchQuery,
  onChangeSearch,
  onSubmitSearch,
  searchResults,
  isSearchingRemote = false,
  searchLatencyMs = 7,
  isFastSearchOn,
  isEuBannerOn,
  isOneClickReorderOn,
  isNewCheckoutOn,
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
  // FlagPlan Live controls integrated directly into the single top navbar
  environments = [],
  selectedEnvKey,
  onSelectEnvKey,
  activeUser,
  activeUserId,
  evaluations = [],
  recentFlips = [],
  isOffline = false,
  isAutoSyncOn = false,
  onToggleAutoSync,
  pollCountdownSec = 10,
  onManualRefresh,
  onOpenInspector,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [submittedNotice, setSubmittedNotice] = useState('')
  const searchInputRef = useRef(null)
  const searchBoxRef = useRef(null)

  const enabledCount = evaluations.filter((e) => e.enabled).length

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
      {/* eu_pricing_banner ON -> slim EU VAT ribbon */}
      {isFlagsLoading && isEuBannerOn ? (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--ink-primary)]/90 px-4 py-1.5">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between">
            <Skeleton className="h-3.5 w-72 opacity-40" />
            <Skeleton className="h-4 w-32 rounded-full opacity-40" />
          </div>
        </div>
      ) : (
        isEuBannerOn && (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--ink-primary)] px-4 py-1.5 text-[12px] text-[var(--bg-canvas)]">
            <div className="mx-auto max-w-[1440px]">
              <FlagHighlightBox
                flagName="eu_pricing_banner"
                enabled={true}
                dense
                block
                tooltipSide="bottom"
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-2 px-1.5">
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
              </FlagHighlightBox>
            </div>
          </div>
        )
      )}

      {/* Single-Line Frosted Top Navigation Chrome */}
      <header className="atelier-chrome border-b border-[var(--border-hairline)]">
        <div className="mx-auto flex w-full max-w-[1480px] flex-nowrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5 lg:gap-3">
          {/* Left-most: Storefront Brand Logo */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault()
              onResetFilters?.()
              setSubmittedNotice('')
            }}
            className="flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--ink-primary)] whitespace-nowrap"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--ink-primary)] text-[11px] font-bold tracking-tighter text-[var(--bg-elevated)]">
              AS
            </span>
            <span className="hidden sm:inline">{appName}</span>
          </a>

          {/* Left/Center: Integrated FlagPlan Live Dock Bar */}
          <div
            className={`hidden md:flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)]/70 px-2 py-1 ${
              recentFlips.length > 0 ? 'flag-flip-pulse' : ''
            }`}
          >
            {/* Status Dot + Label */}
            <div className="flex items-center gap-1.5 pl-1 pr-0.5 text-[11px] font-semibold whitespace-nowrap">
              {isOffline ? (
                <>
                  <WifiOff strokeWidth={1.75} className="h-3.5 w-3.5 text-[var(--sem-warn)]" />
                  <span className="hidden 2xl:inline text-[var(--sem-warn-ink)]">Offline Mock</span>
                </>
              ) : (
                <>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isFlagsLoading ? 'bg-[var(--accent)]' : 'bg-[var(--sem-on)]'
                    }`}
                  />
                  <span className="hidden 2xl:inline text-[var(--ink-primary)]">
                    {isFlagsLoading ? 'Syncing…' : 'FlagPlan Live'}
                  </span>
                </>
              )}
            </div>

            {/* Environment Switcher */}
            <div
              role="group"
              aria-label="Flagsmith environment switcher"
              className="flex rounded-full bg-[var(--bg-subtle)] p-0.5 text-[11px] font-medium whitespace-nowrap"
            >
              {environments.map((env) => {
                const isSelected = env.api_key === selectedEnvKey
                return (
                  <button
                    key={env.api_key}
                    type="button"
                    disabled={isFlagsLoading && isSelected}
                    onClick={() => onSelectEnvKey(env.api_key)}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--ink-primary)] shadow-2xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {env.name}
                  </button>
                )
              })}
            </div>

            {/* Persona Chip */}
            <button
              type="button"
              onClick={onOpenInspector}
              title="Change persona or inspect flags"
              className="hidden items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] whitespace-nowrap transition-colors hover:border-[var(--border-strong)] lg:inline-flex"
            >
              <User strokeWidth={1.5} className="h-3 w-3 text-[var(--accent)]" />
              <span className="font-mono font-semibold text-[var(--ink-primary)]">
                {activeUserId}
              </span>
              {activeUser?.traits && (
                <span className="hidden 2xl:inline text-[var(--ink-tertiary)]">
                  &middot; {activeUser.traits.plan} &middot; {activeUser.traits.region.toUpperCase()}
                </span>
              )}
            </button>

            {/* Manual / Auto Sync Toggle */}
            <button
              type="button"
              onClick={onToggleAutoSync}
              title={
                isAutoSyncOn
                  ? 'Pause automatic background flag polling'
                  : 'Enable automatic background polling from FlagPlan'
              }
              className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                isAutoSyncOn
                  ? 'border-[var(--accent)]/40 bg-[var(--accent-tint)] text-[var(--accent)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {isAutoSyncOn ? (
                <>
                  <Pause strokeWidth={1.6} className="h-3 w-3" />
                  <span className="hidden xl:inline font-mono tabular-nums">
                    Auto {pollCountdownSec}s
                  </span>
                </>
              ) : (
                <>
                  <Play strokeWidth={1.6} className="h-3 w-3" />
                  <span className="hidden xl:inline">Manual</span>
                </>
              )}
            </button>

            {/* Refresh Flags */}
            <button
              type="button"
              onClick={onManualRefresh}
              disabled={isFlagsLoading}
              title="Refresh flags from FlagPlan"
              aria-label="Refresh flags"
              className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] whitespace-nowrap transition-colors hover:text-[var(--ink-primary)] disabled:opacity-50"
            >
              <RefreshCw
                strokeWidth={1.5}
                className={`h-3 w-3 ${isFlagsLoading ? 'animate-spin text-[var(--accent)]' : ''}`}
              />
              <span className="hidden 2xl:inline">Refresh</span>
            </button>

            {/* Flags Inspector Drawer Trigger */}
            <button
              type="button"
              onClick={onOpenInspector}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[var(--accent-hover)]"
            >
              <SlidersHorizontal strokeWidth={1.5} className="h-3 w-3" />
              <span className="tabular-nums">
                Flags ({enabledCount}/{evaluations.length})
              </span>
              <ChevronDown strokeWidth={1.75} className="h-3 w-3" />
            </button>
          </div>

          {/* Mobile Compact Flags Drawer Trigger (< md) */}
          <button
            type="button"
            onClick={onOpenInspector}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap md:hidden"
          >
            <SlidersHorizontal strokeWidth={1.5} className="h-3 w-3" />
            <span className="tabular-nums">
              {enabledCount}/{evaluations.length}
            </span>
          </button>

          {/* Center-Right: Search Bar (fast_search flag highlighted rectangle) */}
          <div
            ref={searchBoxRef}
            className="relative ml-auto min-w-[150px] flex-1 max-w-[290px]"
          >
            <FlagHighlightBox
              flagName="fast_search"
              enabled={isFastSearchOn}
              dense
              block
              tooltipSide="bottom"
            >
              <form onSubmit={handleFormSubmit} className="relative flex w-full items-center">
                <Search
                  strokeWidth={1.5}
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-tertiary)]"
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
                      ? 'Instant search (laptop, watch…) '
                      : 'Search products (press Enter)…'
                  }
                  aria-label="Search products"
                  className={`atelier-input min-h-[34px] w-full pl-8 text-[12.5px] ${
                    isFastSearchOn ? 'pr-20' : 'pr-12'
                  }`}
                />

                {isFastSearchOn ? (
                  <div className="absolute right-1.5 flex items-center gap-1">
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
                        <X className="h-3 w-3" />
                      </button>
                    )}
                    <span className="inline-flex items-center gap-0.5 rounded bg-[var(--sem-on)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--sem-on-ink)]">
                      <Zap className="h-2.5 w-2.5" />
                      {searchLatencyMs}ms
                    </span>
                    <kbd className="hidden rounded border border-[var(--border-hairline)] px-1 py-0.5 font-mono text-[10px] text-[var(--ink-tertiary)] xl:inline-block">
                      /
                    </kbd>
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="absolute right-1.5 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    Go
                  </button>
                )}
              </form>
            </FlagHighlightBox>

            {/* fast_search ON -> Live instant autocomplete dropdown with real thumbnails */}
            {isFastSearchOn && dropdownOpen && searchQuery.trim().length > 0 && (
              <div
                className="atelier-card modal-enter absolute right-0 top-12 z-50 w-full min-w-[300px] overflow-hidden p-2"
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
              <div className="absolute left-0 top-full mt-1 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--ink-tertiary)] shadow-sm">
                {submittedNotice}
              </div>
            )}
          </div>

          {/* Right: Flag-Highlighted Utility Actions (Orders, Dark mode, Cart) */}
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            {/* Orders (one_click_reorder) */}
            <FlagHighlightBox
              flagName="one_click_reorder"
              enabled={isOneClickReorderOn}
              dense
              tooltipSide="bottom"
            >
              <button
                type="button"
                onClick={onOpenOrders}
                title="Order history (one_click_reorder)"
                aria-label="Open order history"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
              >
                <ReceiptText strokeWidth={1.5} className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Orders</span>
              </button>
            </FlagHighlightBox>

            {/* Dark Mode Theme Toggle (dark_mode) */}
            {isFlagsLoading ? (
              <Skeleton className="h-9 w-9 rounded-lg" />
            ) : (
              <FlagHighlightBox
                flagName="dark_mode"
                enabled={isDarkModeFlagOn}
                dense
                tooltipSide="bottom"
              >
                {isDarkModeFlagOn ? (
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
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
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 text-[11px] font-medium text-[var(--ink-tertiary)]"
                  >
                    <Lock strokeWidth={1.5} className="h-3 w-3" />
                    <span className="hidden xl:inline">Light</span>
                  </span>
                )}
              </FlagHighlightBox>
            )}

            {/* Bag & Checkout (new_checkout) */}
            <FlagHighlightBox
              flagName="new_checkout"
              enabled={isNewCheckoutOn}
              dense
              tooltipSide="bottom"
            >
              <button
                type="button"
                onClick={onOpenBag}
                aria-label="Open shopping bag"
                title="Shopping bag & checkout (new_checkout)"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[12.5px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                <ShoppingBag strokeWidth={1.5} className="h-3.5 w-3.5" />
                <span className="tabular-nums font-semibold">{cartCount}</span>
              </button>
            </FlagHighlightBox>
          </div>
        </div>
      </header>
    </div>
  )
}
