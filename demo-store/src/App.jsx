import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react'
import { APP_CONFIG } from './config/env'
import {
  FALLBACK_CATALOG,
  buildCategories,
  formatMoney,
  getRecommendedProducts,
} from './data/catalog'
import {
  fetchCatalogProducts,
  searchRemoteProducts,
} from './services/productService'
import {
  checkFlagPlanSession,
  getFlagPlanLoginUrl,
  getFlagPlanRegisterUrl,
  fetchOverviewSnapshot,
  searchStoreIdentities,
  evaluateStoreFlags,
  indexFlagsByName,
  buildSegmentPersonaPresets,
} from './services/flagService'
import StoreHeader from './components/StoreHeader'
import ProductCard, { ProductThumbnail } from './components/ProductCard'
import QuickViewModal from './components/QuickViewModal'
import ReferralBanner from './components/ReferralBanner'
import BagAndCheckoutDrawer from './components/BagAndCheckoutDrawer'
import OrdersDrawer from './components/OrdersDrawer'
import FlagPlanDockAndDrawer from './components/FlagPlanDockAndDrawer'
import FlagHighlightBox from './components/FlagHighlightBox'
import SessionEndedScreen from './components/SessionEndedScreen'
import { Skeleton, ProductCardSkeleton } from './components/Skeleton'

export default function App() {
  // Catalog state from external product API
  const [products, setProducts] = useState(FALLBACK_CATALOG)
  const [isCatalogLoading, setIsCatalogLoading] = useState(true)
  const [catalogOffline, setCatalogOffline] = useState(false)

  // FlagPlan connection & snapshot state
  const [environments, setEnvironments] = useState([
    { id: 1, name: 'Production', api_key: APP_CONFIG.flagsmithDefaultEnvKey || '' },
  ])
  const [selectedEnvKey, setSelectedEnvKey] = useState(
    APP_CONFIG.flagsmithDefaultEnvKey || '',
  )
  const [activeUserId, setActiveUserId] = useState(APP_CONFIG.defaultUserId)
  const [identityPool, setIdentityPool] = useState([])

  const [traceResult, setTraceResult] = useState({
    user: null,
    envName: 'Production',
    evaluations: [],
    offline: false,
  })
  const [isFlagsLoading, setIsFlagsLoading] = useState(true)
  const [isAutoSyncOn, setIsAutoSyncOn] = useState(APP_CONFIG.autoPollEnabled)
  const [pollCountdownSec, setPollCountdownSec] = useState(
    Math.max(5, Math.round(APP_CONFIG.pollIntervalMs / 1000)),
  )
  const [recentFlips, setRecentFlips] = useState([])

  // Storefront UI & search state
  const [userThemePref, setUserThemePref] = useState('light')
  const [currencyOverride, setCurrencyOverride] = useState(null)
  const [activeCategory, setActiveCategory] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [committedClassicQuery, setCommittedClassicQuery] = useState('')
  const [remoteSearchHits, setRemoteSearchHits] = useState([])
  const [isSearchingRemote, setIsSearchingRemote] = useState(false)

  const [cart, setCart] = useState([])
  const [justAddedId, setJustAddedId] = useState('')
  const [quickViewProduct, setQuickViewProduct] = useState(null)
  const [isBagOpen, setIsBagOpen] = useState(false)
  const [isOrdersOpen, setIsOrdersOpen] = useState(false)
  const [isInspectorOpen, setIsInspectorOpen] = useState(false)
  const [applyReferralCredit, setApplyReferralCredit] = useState(false)
  const [toastNotice, setToastNotice] = useState(null)

  const [sessionStatus, setSessionStatus] = useState('checking') // 'checking' | 'active' | 'ended'
  const [endedProjectHint, setEndedProjectHint] = useState('')
  const [endedNeedsSetup, setEndedNeedsSetup] = useState(false)
  const [sessionCheckNote, setSessionCheckNote] = useState('')
  const [isCheckingSession, setIsCheckingSession] = useState(false)

  const prevEvalContextRef = useRef({ key: '', map: {} })
  const flipTimerRef = useRef(null)
  const toastTimerRef = useRef(null)
  const sessionStatusRef = useRef('checking')
  const sessionProbeInFlightRef = useRef(false)
  const lastFocusSyncAtRef = useRef(0)

  const showToast = useCallback((title, detail = '', actionLabel = '', onAction = null) => {
    setToastNotice({ title, detail, actionLabel, onAction })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToastNotice(null), 4000)
  }, [])

  const closeStoreForEndedSession = useCallback((projectHint = '', needsSetup = false) => {
    sessionStatusRef.current = 'ended'
    setSessionStatus('ended')
    setEndedNeedsSetup(Boolean(needsSetup))
    if (projectHint) setEndedProjectHint(projectHint)
    setIsBagOpen(false)
    setIsOrdersOpen(false)
    setIsInspectorOpen(false)
    setQuickViewProduct(null)
    setRecentFlips([])
    setIsFlagsLoading(false)
    setIsCatalogLoading(false)
    setTraceResult({
      user: null,
      envName: '',
      evaluations: [],
      offline: false,
    })
  }, [])

  const syncSnapshotAndFlags = useCallback(
    async ({ envKeyOverride, userIdOverride, detectFlips = true, silent = false } = {}) => {
      if (!silent) setIsFlagsLoading(true)
      try {
        const overview = await fetchOverviewSnapshot()
        if (overview.sessionEnded) {
          closeStoreForEndedSession(overview.projectNameHint || '')
          return
        }
        const envs = overview.environments || []
        if (envs.length > 0) {
          setEnvironments(envs)
        }

        const resolvedEnvKey =
          envKeyOverride ||
          (envs.some((e) => e.api_key === selectedEnvKey) ? selectedEnvKey : envs[0]?.api_key) ||
          ''

        if (resolvedEnvKey && resolvedEnvKey !== selectedEnvKey) {
          setSelectedEnvKey(resolvedEnvKey)
        }

        const targetUserId = userIdOverride || activeUserId
        const trace = await evaluateStoreFlags({
          userId: targetUserId,
          envApiKey: resolvedEnvKey,
        })
        if (trace.sessionEnded) {
          closeStoreForEndedSession('')
          return
        }

        const contextKey = `${resolvedEnvKey}::${targetUserId}`
        const nextMap = indexFlagsByName(trace.evaluations || [])
        const prevCtx = prevEvalContextRef.current

        if (detectFlips && prevCtx.key === contextKey && Object.keys(prevCtx.map).length > 0) {
          const flips = []
          for (const [name, ev] of Object.entries(nextMap)) {
            if (prevCtx.map[name] && prevCtx.map[name].enabled !== ev.enabled) {
              flips.push({
                name,
                from: prevCtx.map[name].enabled,
                to: ev.enabled,
              })
            }
          }
          if (flips.length > 0) {
            setRecentFlips(flips)
            if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
            flipTimerRef.current = setTimeout(() => setRecentFlips([]), 4500)
          }
        }

        prevEvalContextRef.current = { key: contextKey, map: nextMap }
        setTraceResult({
          user: trace.user || null,
          envName: trace.envName || overview.environments?.[0]?.name || 'Production',
          evaluations: trace.evaluations || [],
          offline: Boolean(overview.offline || trace.offline),
        })
      } finally {
        if (!silent) setIsFlagsLoading(false)
      }
    },
    [selectedEnvKey, activeUserId, closeStoreForEndedSession],
  )

  const hydrateStorefront = useCallback(
    async ({ notifyRestored = false } = {}) => {
      sessionStatusRef.current = 'active'
      setSessionStatus('active')
      setSessionCheckNote('')
      setIsCatalogLoading(true)
      const [catalogRes, idRes] = await Promise.all([
        fetchCatalogProducts(),
        searchStoreIdentities(''),
      ])
      if (idRes.sessionEnded) {
        closeStoreForEndedSession('')
        return
      }
      setProducts(catalogRes.products)
      setCatalogOffline(Boolean(catalogRes.offline))
      setIsCatalogLoading(false)
      setIdentityPool(idRes.identities || [])
      await syncSnapshotAndFlags({ detectFlips: false, silent: false })
      if (notifyRestored) {
        showToast(
          'Session restored',
          'FlagPlan authentication verified. Demo Site reopened with live flags.',
        )
      }
    },
    [closeStoreForEndedSession, showToast, syncSnapshotAndFlags],
  )

  const verifySessionHeartbeat = useCallback(
    async ({ manualRetry = false } = {}) => {
      if (sessionProbeInFlightRef.current) return
      sessionProbeInFlightRef.current = true
      if (manualRetry) setIsCheckingSession(true)
      try {
        const sess = await checkFlagPlanSession()
        if (sess.sessionEnded || !sess.authenticated) {
          if (sessionStatusRef.current !== 'ended') {
            closeStoreForEndedSession(sess.projectNameHint || '', Boolean(sess.needsSetup))
          } else {
            setEndedNeedsSetup(Boolean(sess.needsSetup))
            if (manualRetry) {
              setSessionCheckNote(
                sess.needsSetup
                  ? 'Still not connected — finish registering keys in FlagPlan first, then try again.'
                  : 'Still logged out — complete sign-in in FlagPlan first, then try again.',
              )
            }
          }
          return
        }

        if (sessionStatusRef.current === 'ended') {
          await hydrateStorefront({ notifyRestored: true })
        }
      } finally {
        sessionProbeInFlightRef.current = false
        if (manualRetry) setIsCheckingSession(false)
      }
    },
    [closeStoreForEndedSession, hydrateStorefront],
  )

  // Initial load: verify active FlagPlan session before exposing storefront
  useEffect(() => {
    let active = true
    ;(async () => {
      const sess = await checkFlagPlanSession()
      if (!active) return
      if (sess.sessionEnded || !sess.authenticated) {
        closeStoreForEndedSession(sess.projectNameHint || '', Boolean(sess.needsSetup))
        return
      }
      await hydrateStorefront({ notifyRestored: false })
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep Demo Site tightly synced to FlagPlan login/logout state and live flags across tabs
  useEffect(() => {
    const onFocusOrVisible = async () => {
      if (typeof document !== 'undefined' && document.hidden) return
      await verifySessionHeartbeat()
      if (sessionStatusRef.current === 'active') {
        const now = Date.now()
        if (now - lastFocusSyncAtRef.current >= 2000) {
          lastFocusSyncAtRef.current = now
          await syncSnapshotAndFlags({ detectFlips: true, silent: true })
        }
      }
    }
    window.addEventListener('focus', onFocusOrVisible)
    document.addEventListener('visibilitychange', onFocusOrVisible)
    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      verifySessionHeartbeat()
    }, 3500)

    return () => {
      window.removeEventListener('focus', onFocusOrVisible)
      document.removeEventListener('visibilitychange', onFocusOrVisible)
      clearInterval(intervalId)
    }
  }, [verifySessionHeartbeat, syncSnapshotAndFlags])

  // Optional background auto-sync loop (disabled by default via .env, toggleable in dock)
  const pollTotalSec = Math.max(5, Math.round(APP_CONFIG.pollIntervalMs / 1000))
  useEffect(() => {
    if (!isAutoSyncOn || sessionStatus !== 'active') return
    const intervalId = setInterval(() => {
      if (document.hidden) return
      setPollCountdownSec((prev) => {
        if (prev <= 1) {
          syncSnapshotAndFlags({ detectFlips: true, silent: true })
          return pollTotalSec
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(intervalId)
  }, [isAutoSyncOn, sessionStatus, pollTotalSec, syncSnapshotAndFlags])

  const handleSelectEnvKey = (nextKey) => {
    setSelectedEnvKey(nextKey)
    setRecentFlips([])
    setPollCountdownSec(pollTotalSec)
    syncSnapshotAndFlags({ envKeyOverride: nextKey, detectFlips: false, silent: false })
  }

  const handleSelectUserId = (nextUserId) => {
    setActiveUserId(nextUserId)
    setCurrencyOverride(null)
    setRecentFlips([])
    setPollCountdownSec(pollTotalSec)
    syncSnapshotAndFlags({ userIdOverride: nextUserId, detectFlips: false, silent: false })
  }

  const handleManualRefresh = () => {
    setPollCountdownSec(pollTotalSec)
    syncSnapshotAndFlags({ detectFlips: true, silent: false })
  }

  const handleToggleAutoSync = () => {
    setIsAutoSyncOn((prev) => {
      const next = !prev
      setPollCountdownSec(pollTotalSec)
      showToast(
        next ? `Auto-sync enabled (${pollTotalSec}s)` : 'Manual flag sync active',
        next
          ? 'Checking FlagPlan silently in the background.'
          : 'Flags refresh only when you switch or click Refresh.',
      )
      return next
    })
  }

  // Flag states indexed by name
  const flagsByName = useMemo(
    () => indexFlagsByName(traceResult.evaluations),
    [traceResult.evaluations],
  )

  const flagState = (name) => Boolean(flagsByName[name]?.enabled)

  const isNewCheckoutOn = flagState('new_checkout')
  const isAiRecommendationsOn = flagState('ai_recommendations')
  const isDarkModeFlagOn = flagState('dark_mode')
  const isEuBannerOn = flagState('eu_pricing_banner')
  const isOneClickReorderOn = flagState('one_click_reorder')
  const isReferralOn = flagState('referral_program')
  const isFastSearchOn = flagState('fast_search')

  // Apply dark_mode gating to document theme attribute cleanly
  const resolvedTheme = isDarkModeFlagOn ? userThemePref : 'light'
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
  }, [resolvedTheme])

  // Currency preference respects eu_pricing_banner + active user's region
  const useEurVat = useMemo(() => {
    if (!isEuBannerOn) return false
    if (currencyOverride !== null) return currencyOverride
    return traceResult.user?.traits?.region === 'eu'
  }, [isEuBannerOn, currencyOverride, traceResult.user])

  // Remote search integration when fast_search is ON
  useEffect(() => {
    const q = searchQuery.trim()
    if (!isFastSearchOn || !q) return

    let active = true
    const timer = setTimeout(async () => {
      setIsSearchingRemote(true)
      const remote = await searchRemoteProducts(q)
      if (active) {
        setRemoteSearchHits(remote)
        setIsSearchingRemote(false)
      }
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [searchQuery, isFastSearchOn])

  const handleSearchChange = (val) => {
    setSearchQuery(val)
    if (!val.trim()) {
      setRemoteSearchHits([])
      setIsSearchingRemote(false)
    }
    if (isFastSearchOn || val === '') {
      setCommittedClassicQuery(val)
    }
  }

  const handleClassicSearchSubmit = async (submittedTerm) => {
    const q = String(submittedTerm || '').trim()
    setCommittedClassicQuery(q)
    if (q) {
      setIsSearchingRemote(true)
      const remote = await searchRemoteProducts(q)
      setRemoteSearchHits(remote)
      setIsSearchingRemote(false)
    } else {
      setRemoteSearchHits([])
    }
  }

  // Merged deduplicated catalog pool including live remote search hits
  const mergedPool = useMemo(() => {
    if (remoteSearchHits.length === 0) return products
    const seen = new Set(products.map((p) => p.id))
    return [...products, ...remoteSearchHits.filter((r) => !seen.has(r.id))]
  }, [products, remoteSearchHits])

  const categories = useMemo(() => buildCategories(products), [products])

  const effectiveSearchTerm = isFastSearchOn ? searchQuery : committedClassicQuery

  const filterByTerm = (item, qLower) => {
    if (!qLower) return true
    return (
      item.name.toLowerCase().includes(qLower) ||
      (item.brand || '').toLowerCase().includes(qLower) ||
      item.tagline.toLowerCase().includes(qLower) ||
      item.category.toLowerCase().includes(qLower) ||
      item.id.toLowerCase().includes(qLower)
    )
  }

  const fuzzySearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return products
    return mergedPool.filter((p) => filterByTerm(p, q))
  }, [searchQuery, products, mergedPool])

  const visibleCatalog = useMemo(() => {
    const q = effectiveSearchTerm.trim().toLowerCase()
    const sourcePool = q ? mergedPool : products
    return sourcePool.filter((p) => {
      const catMatch = activeCategory === 'All' || p.category === activeCategory
      return catMatch && filterByTerm(p, q)
    })
  }, [activeCategory, effectiveSearchTerm, products, mergedPool])

  const recommendations = useMemo(
    () => (isAiRecommendationsOn ? getRecommendedProducts(traceResult.user, products, cart) : []),
    [isAiRecommendationsOn, traceResult.user, products, cart],
  )

  const personaPresets = useMemo(
    () => buildSegmentPersonaPresets(identityPool),
    [identityPool],
  )

  const handleAddToBag = (product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === product.id)
      if (existing) {
        return prev.map((i) => (i.id === product.id ? { ...i, qty: i.qty + 1 } : i))
      }
      return [...prev, { ...product, qty: 1 }]
    })
    setJustAddedId(product.id)
    setTimeout(() => setJustAddedId((cur) => (cur === product.id ? '' : cur)), 1100)
  }

  const handleUpdateQty = (id, qty) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.id !== id))
    } else {
      setCart((prev) => prev.map((i) => (i.id === id ? { ...i, qty } : i)))
    }
  }

  const handleRemoveItem = (id) => {
    setCart((prev) => prev.filter((i) => i.id !== id))
  }

  const handleOneClickReorder = (order) => {
    setCart((prev) => {
      const next = [...prev]
      for (const item of order.items) {
        const idx = next.findIndex((x) => x.id === item.id)
        if (idx >= 0) next[idx] = { ...next[idx], qty: next[idx].qty + 1 }
        else next.push({ ...item, qty: 1 })
      }
      return next
    })
    setIsOrdersOpen(false)
    showToast(
      `Reordered #${order.orderId}`,
      `Added ${order.items.length} item(s) straight to your bag.`,
      'Open Bag',
      () => setIsBagOpen(true),
    )
  }

  const handleApplyReferralInBag = () => {
    setApplyReferralCredit(true)
    setIsBagOpen(true)
  }

  const heroPrimary = products[0] || FALLBACK_CATALOG[0]
  const heroSecondary =
    products.find((p) => p.category !== heroPrimary.category) || products[1] || FALLBACK_CATALOG[1]
  const totalCartItems = cart.reduce((acc, item) => acc + item.qty, 0)
  const userReferralCode = `ATELIER-${String(activeUserId || 'USR_0001').toUpperCase().replace(/[^A-Z0-9]/g, '')}`

  const isSectionSkeleton = isCatalogLoading || isFlagsLoading

  if (sessionStatus === 'checking') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-[var(--ink-primary)]">
        <div className="atelier-card flex items-center gap-3 px-6 py-4 text-[14px] text-[var(--ink-secondary)]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
          <span>Verifying active FlagPlan session…</span>
        </div>
      </div>
    )
  }

  if (sessionStatus === 'ended') {
    return (
      <SessionEndedScreen
        loginUrl={getFlagPlanLoginUrl()}
        registerUrl={getFlagPlanRegisterUrl()}
        needsSetup={endedNeedsSetup}
        isChecking={isCheckingSession}
        statusNote={sessionCheckNote}
        projectNameHint={endedProjectHint}
        onRetryRestore={() => verifySessionHeartbeat({ manualRetry: true })}
      />
    )
  }

  return (
    <div id="top" className="min-h-screen bg-[var(--bg-canvas)] pb-14 text-[var(--ink-primary)]">
      <StoreHeader
        appName={APP_CONFIG.appName}
        onResetFilters={() => {
          setActiveCategory('All')
          setSearchQuery('')
          setCommittedClassicQuery('')
          setRemoteSearchHits([])
        }}
        searchQuery={searchQuery}
        onChangeSearch={handleSearchChange}
        onSubmitSearch={handleClassicSearchSubmit}
        searchResults={fuzzySearchMatches}
        isSearchingRemote={isSearchingRemote}
        searchLatencyMs={remoteSearchHits.length > 0 ? 12 : 6}
        isFastSearchOn={isFastSearchOn}
        isEuBannerOn={isEuBannerOn}
        isOneClickReorderOn={isOneClickReorderOn}
        isNewCheckoutOn={isNewCheckoutOn}
        isFlagsLoading={isFlagsLoading}
        useEurVat={useEurVat}
        onToggleCurrency={() => setCurrencyOverride((prev) => !(prev ?? useEurVat))}
        isDarkModeFlagOn={isDarkModeFlagOn}
        theme={resolvedTheme}
        onToggleTheme={() => setUserThemePref((t) => (t === 'dark' ? 'light' : 'dark'))}
        cartCount={totalCartItems}
        onOpenBag={() => setIsBagOpen(true)}
        onOpenOrders={() => setIsOrdersOpen(true)}
        onQuickViewProduct={setQuickViewProduct}
        environments={environments}
        selectedEnvKey={selectedEnvKey}
        onSelectEnvKey={handleSelectEnvKey}
        activeUser={traceResult.user}
        activeUserId={activeUserId}
        evaluations={traceResult.evaluations}
        recentFlips={recentFlips}
        isOffline={traceResult.offline}
        isAutoSyncOn={isAutoSyncOn}
        onToggleAutoSync={handleToggleAutoSync}
        pollCountdownSec={pollCountdownSec}
        onManualRefresh={handleManualRefresh}
        onOpenInspector={() => setIsInspectorOpen(true)}
      />

      <main className="mx-auto max-w-7xl space-y-12 px-6 pt-8 sm:pt-10">
        {!isFlagsLoading && !isEuBannerOn && (
          <FlagHighlightBox
            flagName="eu_pricing_banner"
            enabled={false}
            dense
            block
            tooltipSide="bottom"
          >
            <div className="flex w-full items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] px-4 py-2 text-[12px] text-[var(--ink-secondary)]">
              <div className="flex items-center gap-2 font-medium">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                <span>
                  Standard USD Pricing &bull; Tax calculated at checkout (
                  <code className="font-mono text-[11px] text-[var(--ink-primary)]">
                    eu_pricing_banner
                  </code>{' '}
                  is OFF)
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--accent)]">USD $</span>
            </div>
          </FlagHighlightBox>
        )}

        {/* Flagship Asymmetric Bento Hero */}
        <section aria-label="Featured studio hardware" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="atelier-card flex flex-col justify-between p-8 sm:p-10 lg:col-span-7">
            {isSectionSkeleton ? (
              <div className="space-y-6">
                <Skeleton className="h-6 w-32 rounded-full" />
                <Skeleton className="h-12 w-11/12" />
                <Skeleton className="h-5 w-4/5" />
                <div className="flex gap-4 pt-2">
                  <Skeleton className="h-11 w-56 rounded-full" />
                  <Skeleton className="h-11 w-36 rounded-full" />
                </div>
                <Skeleton className="mt-4 h-56 w-full rounded-2xl" />
              </div>
            ) : (
              <>
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>{heroPrimary.brand}</span>
                    <span>&middot;</span>
                    <span className="font-mono">{heroPrimary.id}</span>
                  </div>

                  <h1 className="mt-5 text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--ink-primary)] sm:text-[44px]">
                    {heroPrimary.name}
                  </h1>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                    {heroPrimary.description}
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleAddToBag(heroPrimary)}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[var(--accent)] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                    >
                      <span>
                        Add to bag &mdash; {formatMoney(heroPrimary.priceUsd, { useEurVat })}
                      </span>
                      <ArrowRight strokeWidth={1.75} className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickViewProduct(heroPrimary)}
                      className="text-[14px] font-medium text-[var(--accent)] hover:underline"
                    >
                      Explore specifications
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setQuickViewProduct(heroPrimary)}
                  className="group mt-10 flex h-56 w-full items-center justify-center overflow-hidden rounded-2xl bg-[var(--bg-image-stage)] p-6"
                >
                  <ProductThumbnail product={heroPrimary} className="h-44 w-full" />
                </button>
              </>
            )}
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            {/* Secondary Spotlight Card */}
            <div className="atelier-card flex flex-1 flex-col justify-between p-7">
              {isSectionSkeleton ? (
                <div className="space-y-4">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-5 w-16" />
                  </div>
                  <Skeleton className="h-40 w-full rounded-2xl" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                        {heroSecondary.id}
                      </span>
                      <h2 className="mt-1 truncate text-[20px] font-semibold tracking-tight">
                        {heroSecondary.name}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-[13px] text-[var(--ink-secondary)]">
                        {heroSecondary.tagline}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[15px] font-semibold tabular-nums">
                      {formatMoney(heroSecondary.priceUsd, { useEurVat })}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setQuickViewProduct(heroSecondary)}
                    aria-label={`Inspect ${heroSecondary.name}`}
                    className="group my-5 flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl bg-[var(--bg-image-stage)] p-4"
                  >
                    <ProductThumbnail product={heroSecondary} className="h-36 w-full" />
                  </button>

                  <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
                    <FlagHighlightBox
                      flagName="eu_pricing_banner"
                      enabled={isEuBannerOn}
                      dense
                      tooltipSide="top"
                    >
                      <span className="px-1 text-[12px] text-[var(--ink-tertiary)]">
                        {isEuBannerOn ? 'VAT Incl. · Free EU Express' : heroSecondary.finish}
                      </span>
                    </FlagHighlightBox>
                    <button
                      type="button"
                      onClick={() => setQuickViewProduct(heroSecondary)}
                      className="text-[13px] font-semibold text-[var(--accent)] hover:underline"
                    >
                      Inspect item &rarr;
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Compact Live Identity Context Summary Tile */}
            <div className="atelier-card p-6">
              {isFlagsLoading ? (
                <div className="space-y-2.5">
                  <div className="flex justify-between">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3.5 w-20" />
                  </div>
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                  <Skeleton className="h-3.5 w-52" />
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold uppercase tracking-wide text-[var(--ink-tertiary)]">
                      Active Storefront Session
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--accent)]">
                      {traceResult.envName}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between gap-2">
                    <span className="text-[16px] font-semibold">
                      {traceResult.user?.name || activeUserId}
                    </span>
                    <span className="font-mono text-[12px] text-[var(--ink-secondary)]">
                      {activeUserId}
                    </span>
                  </div>
                  {traceResult.user?.traits && (
                    <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                      Tier: <strong className="capitalize">{traceResult.user.traits.plan}</strong> &middot; Region:{' '}
                      <strong className="uppercase">{traceResult.user.traits.region}</strong> &middot;{' '}
                      {traceResult.user.traits.beta_tester === 'true'
                        ? 'Beta Tester'
                        : 'Standard Release'}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        {/* ai_recommendations (Green box when ON, Blue box when OFF) */}
        {isFlagsLoading ? (
          <section aria-label="Curated recommendations" className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)]">
                  <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5" />
                  <span>ai_recommendations &middot; Evaluating…</span>
                </div>
                <h2 className="mt-1 text-[26px] font-semibold tracking-[-0.02em]">
                  Curated For Your Setup
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          </section>
        ) : isAiRecommendationsOn && recommendations.length > 0 ? (
          <FlagHighlightBox
            flagName="ai_recommendations"
            enabled={true}
            block
            tooltipSide="top-right"
          >
            <section aria-label="Curated recommendations" className="space-y-5 p-2">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--sem-on-ink)]">
                    <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5" />
                    <span>ai_recommendations &middot; Active</span>
                  </div>
                  <h2 className="mt-1 text-[26px] font-semibold tracking-[-0.02em]">
                    Curated For Your Setup
                  </h2>
                </div>
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  Ranked dynamically from{' '}
                  <span className="font-mono text-[var(--ink-primary)]">{activeUserId}</span> traits
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {recommendations.map(({ product, reason }) => (
                  <ProductCard
                    key={`rec-${product.id}`}
                    product={product}
                    useEurVat={useEurVat}
                    isEuBannerOn={isEuBannerOn}
                    badgeText="Recommended"
                    reasonText={reason}
                    justAdded={justAddedId === product.id}
                    onAddToBag={handleAddToBag}
                    onInspect={setQuickViewProduct}
                  />
                ))}
              </div>
            </section>
          </FlagHighlightBox>
        ) : (
          <FlagHighlightBox
            flagName="ai_recommendations"
            enabled={false}
            dense
            block
            tooltipSide="top-right"
          >
            <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-5 py-3.5 text-[13px]">
              <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
                <Sparkles strokeWidth={1.5} className="h-4 w-4 text-[var(--accent)]" />
                <span>
                  Personalized recommendations (
                  <code className="font-mono text-[12px] text-[var(--ink-primary)]">
                    ai_recommendations
                  </code>
                  ) are currently OFF for <span className="font-mono">{activeUserId}</span>.
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[var(--accent)]">OFF</span>
            </div>
          </FlagHighlightBox>
        )}

        {/* Main Catalog Section */}
        <section aria-label="Studio hardware catalog" className="space-y-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Studio Lineup</h2>
                {!isCatalogLoading && (
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
                    {visibleCatalog.length} item{visibleCatalog.length === 1 ? '' : 's'}
                    {catalogOffline ? ' · local' : ' · API'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[14px] text-[var(--ink-secondary)]">
                Live product catalog and photography loaded via{' '}
                <code className="font-mono text-[12px]">{APP_CONFIG.productsApiUrl}</code>.
              </p>
            </div>

            {/* Responsive Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => {
                const active = activeCategory === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              })}
            </div>
          </div>

          {isSectionSkeleton ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : visibleCatalog.length === 0 ? (
            <div className="atelier-card p-12 text-center">
              <p className="text-[15px] font-medium">No products match your filter.</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('All')
                  setSearchQuery('')
                  setCommittedClassicQuery('')
                  setRemoteSearchHits([])
                }}
                className="mt-3 text-[13px] font-semibold text-[var(--accent)] hover:underline"
              >
                Reset catalog filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleCatalog.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  useEurVat={useEurVat}
                  isEuBannerOn={isEuBannerOn}
                  justAdded={justAddedId === product.id}
                  onAddToBag={handleAddToBag}
                  onInspect={setQuickViewProduct}
                />
              ))}
            </div>
          )}
        </section>

        {/* referral_program (Green box when ON, Blue box when OFF) */}
        {!isFlagsLoading &&
          (isReferralOn ? (
            <FlagHighlightBox
              flagName="referral_program"
              enabled={true}
              dense
              block
              tooltipSide="top-right"
            >
              <ReferralBanner
                user={traceResult.user}
                useEurVat={useEurVat}
                onApplyReferralInBag={handleApplyReferralInBag}
              />
            </FlagHighlightBox>
          ) : (
            <FlagHighlightBox
              flagName="referral_program"
              enabled={false}
              dense
              block
              tooltipSide="top-right"
            >
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-5 py-3.5 text-[13px]">
                <span className="text-[var(--ink-secondary)]">
                  Creator Referral Rewards (
                  <code className="font-mono text-[12px] text-[var(--ink-primary)]">
                    referral_program
                  </code>
                  ) are currently OFF for <span className="font-mono">{activeUserId}</span>.
                </span>
                <span className="font-mono text-[11px] font-semibold text-[var(--accent)]">OFF</span>
              </div>
            </FlagHighlightBox>
          ))}

        {/* Storefront Footer */}
        <footer className="flex flex-col justify-between gap-4 border-t border-[var(--border-hairline)] pt-8 text-[12px] text-[var(--ink-tertiary)] sm:flex-row sm:items-center">
          <div>
            &copy; 2026 {APP_CONFIG.appName}. Live feature flags powered by FlagPlan &amp; Flagsmith.
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span>ENV: {traceResult.envName}</span>
            <span>USER: {activeUserId}</span>
            <span>THEME: {resolvedTheme.toUpperCase()}</span>
          </div>
        </footer>
      </main>

      {/* Modals & Slide-Over Drawers */}
      <QuickViewModal
        key={quickViewProduct?.id || 'closed'}
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        useEurVat={useEurVat}
        isEuBannerOn={isEuBannerOn}
        onAddToBag={handleAddToBag}
      />

      <BagAndCheckoutDrawer
        isOpen={isBagOpen}
        onClose={() => setIsBagOpen(false)}
        cart={cart}
        catalogProducts={products}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onAddToBag={handleAddToBag}
        onClearBag={() => setCart([])}
        user={traceResult.user}
        useEurVat={useEurVat}
        isEuBannerOn={isEuBannerOn}
        isNewCheckoutOn={isNewCheckoutOn}
        isAiRecommendationsOn={isAiRecommendationsOn}
        isReferralOn={isReferralOn}
        isFlagsLoading={isFlagsLoading}
        referralCode={userReferralCode}
        applyReferralCredit={applyReferralCredit}
        onToggleReferralCredit={() => setApplyReferralCredit((v) => !v)}
      />

      <OrdersDrawer
        isOpen={isOrdersOpen}
        onClose={() => setIsOrdersOpen(false)}
        user={traceResult.user}
        catalogProducts={products}
        isOneClickReorderOn={isOneClickReorderOn}
        isFlagsLoading={isFlagsLoading}
        useEurVat={useEurVat}
        onOneClickReorder={handleOneClickReorder}
      />

      {/* Action Confirmation Toast */}
      {toastNotice && (
        <div className="modal-enter fixed right-5 top-24 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3 shadow-lg">
          <CheckCircle2 strokeWidth={1.75} className="h-4 w-4 shrink-0 text-[var(--sem-on-ink)]" />
          <div className="min-w-0 flex-1 text-[12px]">
            <div className="font-semibold text-[var(--ink-primary)]">{toastNotice.title}</div>
            {toastNotice.detail && (
              <div className="text-[var(--ink-secondary)]">{toastNotice.detail}</div>
            )}
          </div>
          {toastNotice.actionLabel && toastNotice.onAction && (
            <button
              type="button"
              onClick={() => {
                toastNotice.onAction()
                setToastNotice(null)
              }}
              className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-white"
            >
              {toastNotice.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Live Flag Toast Strip & FlagPlan Inspector Slide-Over Drawer */}
      <FlagPlanDockAndDrawer
        isOpen={isInspectorOpen}
        onClose={() => setIsInspectorOpen(false)}
        onSessionEnded={closeStoreForEndedSession}
        environments={environments}
        selectedEnvKey={selectedEnvKey}
        onSelectEnvKey={handleSelectEnvKey}
        activeUser={traceResult.user}
        activeUserId={activeUserId}
        onSelectUserId={handleSelectUserId}
        personaPresets={personaPresets}
        evaluations={traceResult.evaluations}
        recentFlips={recentFlips}
        isRefreshing={isFlagsLoading}
        isOffline={traceResult.offline}
        isAutoSyncOn={isAutoSyncOn}
        onToggleAutoSync={handleToggleAutoSync}
        pollCountdownSec={pollCountdownSec}
        onManualRefresh={handleManualRefresh}
      />
    </div>
  )
}
