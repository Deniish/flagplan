import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import DotMatrix from './components/DotMatrix'
import AiReviewCard from './components/AiReviewCard'
import SegmentImpactBar from './components/SegmentImpactBar'
import FlagTraceView from './components/FlagTraceView'
import ActivityView from './components/ActivityView'
import DriftView from './components/DriftView'
import CommandPalette from './components/CommandPalette'
import ThemeToggleSwitch from './components/ThemeToggleSwitch'
import ToggleWarsModal from './components/ToggleWarsModal'
import { ResizeSplitter, WorkspaceColumns } from './components/WorkspaceLayout'
import { useWorkspaceLayout } from './hooks/useWorkspaceLayout'
import ApplyModal from './components/ApplyModal'
import UserMenu, { LogoutConfirmModal } from './components/UserMenu'
import HomeLoginView from './components/HomeLoginView'
import RegisterView from './components/RegisterView'
import LandingPage from './components/LandingPage'
import { SignalLoader } from './components/SignalGlyph'
import ToastContainer from './components/Toast'
import { Skeleton } from './components/Skeleton'
import {
  IconSliders,
  IconSearch,
  IconActivity,
  IconDrift,
  IconCommand,
  IconTerminal,
  IconArrowRight,
  IconRefresh,
  IconLayers,
  IconFlag,
  IconExternalLink,
} from './components/Icons'
import {
  isFlagPlanRolloutSegmentName,
  resolveConfigurationFromLive,
  resolveLiveFlagStatus,
  getOverridesSignature,
  getLiveStatusBadgeClass,
  sanitizeRolloutInputDraft,
  resolveRolloutInputCommit,
} from './utils/flagStatus'
import { parseAppRoute, buildDashboardPath } from './utils/routes'

const getDemoSiteUrl = () => {
  if (import.meta.env.VITE_DEMO_SITE_URL) return import.meta.env.VITE_DEMO_SITE_URL
  if (typeof window !== 'undefined') {
    const port = window.location?.port
    if (port === '8787' || port === '5173') {
      return window.location?.hostname === 'localhost'
        ? 'http://localhost:5174/'
        : 'http://127.0.0.1:5174/'
    }
    return '/demo/'
  }
  return '/demo/'
}

const DEMO_SITE_URL = getDemoSiteUrl()
const DEFAULT_SIDEBAR_WIDTH = 224
const PLAN_PANEL_IDS = ['ai-chat', 'matrix', 'configuration', 'segments', 'risk']
const DEFAULT_PLAN_LAYOUT = {
  zones: {
    top: ['ai-chat'],
    left: ['matrix'],
    right: ['configuration', 'segments', 'risk'],
  },
  splitPct: 66,
  heights: {},
}

export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  )
  const [activeTab, setActiveTab] = useState(() =>
    typeof window !== 'undefined' ? parseAppRoute(window.location.pathname).tab : 'plan',
  ) // 'plan' | 'trace' | 'drift' | 'activity'
  const [overview, setOverview] = useState(null)
  const [isOverviewLoading, setIsOverviewLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState(null)

  // Auth session & Home/Login/Register routing state
  const [authState, setAuthState] = useState('checking') // 'checking' | 'authenticated' | 'logged_out'
  const [sessionInfo, setSessionInfo] = useState(null)
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  // Theme & Toggle Wars Easter Egg state
  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem('flagplan_theme')
      if (saved === 'light' || saved === 'dark') return saved
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark'
      }
    } catch {
      // ignore storage errors
    }
    return 'dark'
  })
  const [isToggleWarsSkin, setIsToggleWarsSkin] = useState(() => {
    try {
      return window.localStorage.getItem('flagplan_toggle_wars_skin') === '1'
    } catch {
      return false
    }
  })
  const [isToggleWarsModalOpen, setIsToggleWarsModalOpen] = useState(false)
  const rapidToggleTimesRef = useRef([])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem('flagplan_theme', theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  const handleSetToggleWarsSkin = useCallback((enabled) => {
    setIsToggleWarsSkin(enabled)
    try {
      window.localStorage.setItem('flagplan_toggle_wars_skin', enabled ? '1' : '0')
    } catch {
      // ignore storage errors
    }
  }, [])

  // Resizable Sidebar + Plan panels state
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try {
      const saved = Number(window.localStorage.getItem('flagplan_sidebar_width'))
      if (Number.isFinite(saved) && saved >= 184 && saved <= 360) return saved
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SIDEBAR_WIDTH
  })

  useEffect(() => {
    try {
      window.localStorage.setItem('flagplan_sidebar_width', String(Math.round(sidebarWidth)))
    } catch {
      // ignore storage errors
    }
  }, [sidebarWidth])

  const {
    layout: planLayout,
    movePanel: movePlanPanel,
    setSplitPct: setPlanSplitPct,
    setPanelHeight: setPlanPanelHeight,
    resetLayout: resetPlanLayout,
    isCustomized: isPlanCustomized,
  } = useWorkspaceLayout('flagplan_plan_layout_v1', DEFAULT_PLAN_LAYOUT, PLAN_PANEL_IDS, [36, 78])

  const [traceResetKey, setTraceResetKey] = useState(0)

  // Selection state
  const [selectedEnvKey, setSelectedEnvKey] = useState('')
  const [selectedFeatureId, setSelectedFeatureId] = useState('')

  // Proposed change state
  const [proposedEnabled, setProposedEnabled] = useState(true)
  const [activeSegmentOverride, setActiveSegmentOverride] = useState('')
  const [rolloutPercentage, setRolloutPercentage] = useState(100)
  const [rolloutInputText, setRolloutInputText] = useState('100')
  const [isEditingRolloutInput, setIsEditingRolloutInput] = useState(false)

  // Agent prompt state
  const [agentPrompt, setAgentPrompt] = useState('')
  const [agentReasoning, setAgentReasoning] = useState(null)
  const [isAgentThinking, setIsAgentThinking] = useState(false)

  // Fast simulation results vs async AI review
  const [simResults, setSimResults] = useState(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [aiReview, setAiReview] = useState(null)
  const [isAiLoading, setIsAiLoading] = useState(false)

  // Trace selected user
  const [traceUserId, setTraceUserId] = useState('usr_0001')

  // Proposal & Approval Sheet state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false)
  const [activeProposal, setActiveProposal] = useState(null)
  const [isCreatingProposal, setIsCreatingProposal] = useState(false)
  const [proposalError, setProposalError] = useState('')
  const [isApplying, setIsApplying] = useState(false)
  const [isReverting, setIsReverting] = useState(false)
  const [applyResult, setApplyResult] = useState(null)
  const [revertResult, setRevertResult] = useState(null)

  // Step 7: Command palette & Rollout ladder checklist
  const [isCmdOpen, setIsCmdOpen] = useState(false)
  const [approvedPhases, setApprovedPhases] = useState({})

  // Toast notifications & live sync refs
  const [toasts, setToasts] = useState([])
  const aiAbortRef = useRef(null)
  const hasOverviewRef = useRef(false)
  const didInitProposedRef = useRef(false)
  const selectedEnvKeyRef = useRef('')
  const selectedFeatureIdRef = useRef('')
  const lastSimTriggerRef = useRef(null)
  const rolloutEnterCommitRef = useRef(false)

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setIsCmdOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const addToast = useCallback(({ title, description = '', type = 'info' }) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev.slice(-3), { id, title, description, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3800)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const handleToggleTheme = useCallback(() => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)

    const now = Date.now()
    const recent = rapidToggleTimesRef.current.filter((ts) => now - ts <= 2400)
    recent.push(now)
    rapidToggleTimesRef.current = recent

    if (recent.length === 4 && !isToggleWarsSkin) {
      addToast({
        title: '1 more flip…',
        description: 'Rapid toggle easter egg almost unlocked.',
        type: 'info',
      })
    } else if (recent.length >= 5) {
      rapidToggleTimesRef.current = []
      handleSetToggleWarsSkin(true)
      setIsToggleWarsModalOpen(true)
      addToast({
        title: 'Toggle Wars Easter Egg unlocked',
        description: 'Track 02 pixel toggle switch enabled in toolbar.',
        type: 'success',
      })
    }
  }, [theme, isToggleWarsSkin, addToast, handleSetToggleWarsSkin])

  const handleResetAllLayouts = useCallback(() => {
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)
    resetPlanLayout()
    try {
      window.localStorage.removeItem('flagplan_trace_layout_v1')
    } catch {
      // ignore storage errors
    }
    setTraceResetKey((k) => k + 1)
    addToast({
      title: 'Workspace layout reset',
      description: 'Restored default sidebar, split widths, and panel positions.',
      type: 'info',
    })
  }, [resetPlanLayout, addToast])

  const findDefaultFeatureState = useCallback((states, featureId) => {
    if (!Array.isArray(states) || !featureId) return null
    return (
      states.find((s) => s.feature === featureId && !s.feature_segment) ||
      states.find((s) => s.feature === featureId) ||
      null
    )
  }, [])

  const applyLiveConfigToControls = useCallback(
    (snapshot, envApiKey, featureId) => {
      if (!snapshot || !envApiKey || !featureId) return null
      const states = snapshot.envFeatureStates?.[envApiKey] || []
      const liveState = findDefaultFeatureState(states, Number(featureId))
      const feat = snapshot.features?.find((f) => f.id === Number(featureId))
      const overrides = snapshot.envSegmentOverrides?.[envApiKey]?.[Number(featureId)] || []
      const cfg = resolveConfigurationFromLive({
        featureName: feat?.name || '',
        envState: liveState,
        segmentOverrides: overrides,
        segments: snapshot.segments || [],
      })
      setProposedEnabled(cfg.proposedEnabled)
      setActiveSegmentOverride(cfg.activeSegmentId)
      setRolloutPercentage(cfg.rolloutPercentage)
      return { cfg, feat, liveState, overrides }
    },
    [findDefaultFeatureState],
  )

  const fetchOverview = useCallback(
    async (forceRefresh = false, { syncProposed = false } = {}) => {
      try {
        if (forceRefresh) setIsRefreshing(true)
        else setIsOverviewLoading(true)

        const res = await fetch(`/api/flagsmith/overview${forceRefresh ? '?refresh=1' : ''}`)
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.error || 'Failed to fetch project data')
        }
        const data = await res.json()
        hasOverviewRef.current = true
        setOverview(data)

        const resolvedEnvKey =
          selectedEnvKeyRef.current || data.environments?.[0]?.api_key || ''
        const resolvedFeatureId =
          selectedFeatureIdRef.current || data.features?.[0]?.id || ''

        selectedEnvKeyRef.current = resolvedEnvKey
        selectedFeatureIdRef.current = resolvedFeatureId
        setSelectedEnvKey((prev) => prev || resolvedEnvKey)
        setSelectedFeatureId((prev) => prev || resolvedFeatureId)

        if (!didInitProposedRef.current || syncProposed) {
          didInitProposedRef.current = true
          applyLiveConfigToControls(data, resolvedEnvKey, resolvedFeatureId)
        }

        setError(null)

        if (forceRefresh) {
          addToast({
            title: 'Synced with Flagsmith',
            description: `Loaded live states for ${data.project?.name || 'project'}.`,
            type: 'success',
          })
        }
      } catch (err) {
        if (hasOverviewRef.current) {
          addToast({
            title: 'Sync failed',
            description: err.message,
            type: 'error',
          })
        } else {
          setError(err.message)
        }
      } finally {
        setIsOverviewLoading(false)
        setIsRefreshing(false)
      }
    },
    [addToast, applyLiveConfigToControls],
  )

  const currentPath = pathname.replace(/\/+$/, '') || '/'
  const currentRoute = useMemo(() => parseAppRoute(currentPath), [currentPath])
  const resolvedUserToken =
    sessionInfo?.userToken || currentRoute.userToken || 'session'

  const navigateTo = useCallback(
    (nextPath, { replace = false } = {}) => {
      const parsed = parseAppRoute(nextPath)
      const finalPath =
        parsed.view === 'dashboard'
          ? buildDashboardPath(
              parsed.tab,
              sessionInfo?.userToken || parsed.userToken || currentRoute.userToken || 'session',
            )
          : nextPath
      if (parsed.view === 'dashboard') {
        setActiveTab(parsed.tab)
      }
      if (typeof window !== 'undefined' && window.location.pathname !== finalPath) {
        if (replace) {
          window.history.replaceState({}, '', finalPath)
        } else {
          window.history.pushState({}, '', finalPath)
        }
      }
      setPathname(finalPath)
    },
    [sessionInfo?.userToken, currentRoute.userToken],
  )

  const selectDashboardTab = useCallback(
    (tab, opts = {}) => {
      navigateTo(buildDashboardPath(tab, resolvedUserToken), opts)
    },
    [navigateTo, resolvedUserToken],
  )

  useEffect(() => {
    let active = true
    const onPopState = () => {
      const nextPath = window.location.pathname
      setPathname(nextPath)
      const parsed = parseAppRoute(nextPath)
      if (parsed.view === 'dashboard') {
        setActiveTab(parsed.tab)
      }
    }
    window.addEventListener('popstate', onPopState)

    fetch('/api/auth/session')
      .then((res) => (res.ok ? res.json() : { authenticated: true }))
      .then((data) => {
        if (!active) return
        setSessionInfo({
          hasVault: Boolean(data.hasVault),
          vaultExpiresAt: data.vaultExpiresAt || null,
          projectNameHint: data.projectNameHint || '',
          userToken: data.userToken || '',
        })
          if (data.authenticated === false || (data.serverConfigured === false && !data.hasVault)) {
            setAuthState('logged_out')
            if (parseAppRoute(window.location.pathname).view === 'dashboard') {
              const targetRoute = data.serverConfigured === false && !data.hasVault ? '/register' : '/login'
              window.history.replaceState({}, '', targetRoute)
              setPathname(targetRoute)
            }
          } else {
            const curRoute = parseAppRoute(window.location.pathname)
            if (curRoute.view === 'dashboard') {
              const canonical = buildDashboardPath(
                curRoute.tab,
                data.userToken || curRoute.userToken || 'session',
              )
              setActiveTab(curRoute.tab)
              if (window.location.pathname.replace(/\/+$/, '') !== canonical) {
                window.history.replaceState({}, '', canonical)
                setPathname(canonical)
              }
            }
            setAuthState('authenticated')
          }
      })
      .catch(() => {
        if (active) setAuthState('authenticated')
      })

    return () => {
      active = false
      window.removeEventListener('popstate', onPopState)
    }
  }, [])

  useEffect(() => {
    if (authState === 'authenticated' && currentRoute.view === 'dashboard' && !hasOverviewRef.current) {
      fetchOverview(false)
    }
  }, [authState, currentRoute.view, fetchOverview])

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // still clear client session cleanly
    } finally {
      hasOverviewRef.current = false
      didInitProposedRef.current = false
      setOverview(null)
      setSimResults(null)
      setAiReview(null)
      setError(null)
      setIsApplyModalOpen(false)
      setIsCmdOpen(false)
      setIsLogoutConfirmOpen(false)
      setIsLoggingOut(false)
      setAuthState('logged_out')
      navigateTo('/')
      addToast({
        title: 'Logged out',
        description: 'Ended FlagPlan session cleanly.',
        type: 'info',
      })
    }
  }

  const handleLoginSuccess = (data) => {
    hasOverviewRef.current = false
    didInitProposedRef.current = false
    selectedEnvKeyRef.current = ''
    selectedFeatureIdRef.current = ''
    setSelectedEnvKey('')
    setSelectedFeatureId('')
    setError(null)
    const nextToken = data?.userToken || sessionInfo?.userToken || 'session'
    if (data?.userToken) {
      setSessionInfo((prev) => ({
        ...(prev || {}),
        userToken: data.userToken,
      }))
    }
    setActiveTab('plan')
    setAuthState('authenticated')
    navigateTo(buildDashboardPath('plan', nextToken))
    addToast({
      title: 'Signed in to FlagPlan',
      description: 'Workspace unlocked.',
      type: 'success',
    })
  }

  const handleRegisterSuccess = (data) => {
    hasOverviewRef.current = false
    didInitProposedRef.current = false
    selectedEnvKeyRef.current = ''
    selectedFeatureIdRef.current = ''
    setSelectedEnvKey('')
    setSelectedFeatureId('')
    setOverview(null)
    setSimResults(null)
    setAiReview(null)
    setError(null)
    const nextToken = data?.userToken || 'session'
    setActiveTab('plan')
    setSessionInfo({
      hasVault: true,
      vaultExpiresAt: data?.vaultExpiresAt || null,
      projectNameHint: data?.project?.name || '',
      userToken: data?.userToken || '',
    })
    setAuthState('authenticated')
    navigateTo(buildDashboardPath('plan', nextToken))
    addToast({
      title: data?.projectCreated ? 'Created Flagsmith project' : 'Encrypted workspace ready',
      description: data?.project?.name
        ? `Connected "${data.project.name}" via AES-256-GCM HttpOnly cookie (24h TTL).`
        : 'Encrypted session active.',
      type: 'success',
    })
  }

  const handleClearVault = async () => {
    try {
      await fetch('/api/auth/clear-vault', { method: 'POST' })
    } finally {
      hasOverviewRef.current = false
      didInitProposedRef.current = false
      selectedEnvKeyRef.current = ''
      selectedFeatureIdRef.current = ''
      setOverview(null)
      setSimResults(null)
      setAiReview(null)
      setSessionInfo({ hasVault: false, vaultExpiresAt: null, projectNameHint: '', userToken: '' })
      setAuthState('logged_out')
      navigateTo('/login')
      addToast({
        title: 'Cleared stored API keys',
        description: 'Encrypted session cookie wiped.',
        type: 'info',
      })
    }
  }

  const currentEnv = useMemo(() => {
    if (!overview?.environments) return null
    return overview.environments.find((e) => e.api_key === selectedEnvKey) || overview.environments[0]
  }, [overview, selectedEnvKey])

  const currentFeature = useMemo(() => {
    if (!overview?.features) return null
    return overview.features.find((f) => f.id === Number(selectedFeatureId)) || overview.features[0]
  }, [overview, selectedFeatureId])

  const currentEnvStates = useMemo(() => {
    if (!overview || !currentEnv) return []
    return overview.envFeatureStates?.[currentEnv.api_key] || []
  }, [overview, currentEnv])

  const currentFeatureState = useMemo(() => {
    if (!currentFeature || !currentEnvStates.length) return null
    return findDefaultFeatureState(currentEnvStates, currentFeature.id)
  }, [currentFeature, currentEnvStates, findDefaultFeatureState])

  const currentFlagLiveStatus = useMemo(() => {
    if (!currentFeature) {
      return resolveLiveFlagStatus({ envState: null, segmentOverrides: [] })
    }
    const overrides =
      (currentEnv && overview?.envSegmentOverrides?.[currentEnv.api_key]?.[currentFeature.id]) || []
    return resolveLiveFlagStatus({ envState: currentFeatureState, segmentOverrides: overrides })
  }, [overview, currentEnv, currentFeature, currentFeatureState])

  const activeFlagsCount = useMemo(() => {
    if (!overview?.features || !currentEnv) return 0
    return overview.features.filter((f) => {
      const st = findDefaultFeatureState(currentEnvStates, f.id)
      const ov = overview.envSegmentOverrides?.[currentEnv.api_key]?.[f.id] || []
      return resolveLiveFlagStatus({ envState: st, segmentOverrides: ov }).status !== 'OFF'
    }).length
  }, [overview, currentEnv, currentEnvStates, findDefaultFeatureState])

  // Canonical Change object ensuring Apply matches Preview 1:1
  const proposedChange = useMemo(() => {
    if (!currentEnv || !currentFeature) return null
    const segmentId = activeSegmentOverride ? Number(activeSegmentOverride) : null
    return {
      type: segmentId ? 'SEGMENT_OVERRIDE' : 'ENV_DEFAULT',
      featureId: currentFeature.id,
      envApiKey: currentEnv.api_key,
      enabled: proposedEnabled,
      segmentId,
      rolloutPercentage: proposedEnabled ? rolloutPercentage : 100,
    }
  }, [currentEnv, currentFeature, activeSegmentOverride, proposedEnabled, rolloutPercentage])

  const applyDisabledReason = useMemo(() => {
    if (overview?.demoMode) return 'Demo mode is read-only.'
    if (!proposedChange) return 'Select a feature and environment first.'
    if (proposedChange.type === 'SEGMENT_OVERRIDE' && proposedChange.segmentId == null) {
      return 'Select a target segment.'
    }
    if (
      proposedChange.enabled &&
      (proposedChange.rolloutPercentage < 1 || proposedChange.rolloutPercentage > 100)
    ) {
      return 'Rollout percentage must be between 1% and 100%.'
    }
    return ''
  }, [proposedChange, overview?.demoMode])

  const targetSegmentObj = useMemo(() => {
    if (!activeSegmentOverride || !overview?.segments) return null
    return overview.segments.find((s) => String(s.id) === String(activeSegmentOverride)) || null
  }, [activeSegmentOverride, overview])

  const liveSegmentOverride = useMemo(() => {
    if (!currentEnv || !currentFeature || !targetSegmentObj) return null
    const list = overview?.envSegmentOverrides?.[currentEnv.api_key]?.[currentFeature.id] || []
    return list.find((o) => Number(o.segment?.id) === Number(targetSegmentObj.id)) || null
  }, [overview, currentEnv, currentFeature, targetSegmentObj])

  const handleEnvironmentChange = (newEnvKey) => {
    selectedEnvKeyRef.current = newEnvKey
    setSelectedEnvKey(newEnvKey)
    const targetEnv = overview?.environments?.find((e) => e.api_key === newEnvKey)
    if (targetEnv && overview) {
      const states = overview.envFeatureStates?.[targetEnv.api_key] || []
      const onCount = states.filter((s) => s.enabled && !s.feature_segment).length
      const applied = currentFeature
        ? applyLiveConfigToControls(overview, targetEnv.api_key, currentFeature.id)
        : null
      const liveInfo = applied
        ? resolveLiveFlagStatus({ envState: applied.liveState, segmentOverrides: applied.overrides })
        : null

      addToast({
        title: `Switched to ${targetEnv.name}`,
        description: `${onCount} of ${overview.features?.length || 0} flags enabled. "${currentFeature?.name || 'Flag'}" is ${liveInfo?.shortLabel || 'OFF'}.`,
        type: 'info',
      })
    }
  }

  const handleFeatureChange = (newFeatureId) => {
    selectedFeatureIdRef.current = newFeatureId
    setSelectedFeatureId(newFeatureId)
    const feat = overview?.features?.find((f) => f.id === Number(newFeatureId))
    if (feat && currentEnv && overview) {
      const applied = applyLiveConfigToControls(overview, currentEnv.api_key, feat.id)
      const liveInfo = applied
        ? resolveLiveFlagStatus({ envState: applied.liveState, segmentOverrides: applied.overrides })
        : null
      addToast({
        title: `Selected ${feat.name}`,
        description: `Currently ${liveInfo?.shortLabel || 'OFF'} in ${currentEnv.name}.`,
        type: 'info',
      })
    }
  }

  // Fast simulation (debounced on slider drag) + debounced async AI review
  useEffect(() => {
    if (!currentFeature || !currentEnv || !overview) return

    let active = true
    const simController = new AbortController()
    const simPayload = {
      envApiKey: currentEnv.api_key,
      featureId: currentFeature.id,
      proposedEnabled,
      segmentId: activeSegmentOverride ? Number(activeSegmentOverride) : null,
      rolloutPercentage: proposedEnabled ? rolloutPercentage : 100,
    }

    const prevTrigger = lastSimTriggerRef.current
    const isRolloutOnlyChange = Boolean(
      prevTrigger &&
        prevTrigger.envApiKey === simPayload.envApiKey &&
        prevTrigger.featureId === simPayload.featureId &&
        prevTrigger.proposedEnabled === simPayload.proposedEnabled &&
        prevTrigger.segmentId === simPayload.segmentId &&
        prevTrigger.overview === overview &&
        prevTrigger.rolloutPercentage !== simPayload.rolloutPercentage,
    )
    lastSimTriggerRef.current = { ...simPayload, overview }

    const runFastSim = async () => {
      setIsSimulating(true)
      try {
        const res = await fetch('/api/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: simController.signal,
          body: JSON.stringify(simPayload),
        })

        if (res.ok && active) {
          const data = await res.json()
          if (!active) return
          setSimResults(data)
          setIsSimulating(false)

          if (aiAbortRef.current) aiAbortRef.current.abort()
          const controller = new AbortController()
          aiAbortRef.current = controller
          setIsAiLoading(true)

          setTimeout(async () => {
            if (!active || controller.signal.aborted) return
            try {
              const aiRes = await fetch('/api/ai-review', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify(simPayload),
              })

              if (aiRes.ok && active) {
                const aiData = await aiRes.json()
                setAiReview(aiData.aiReview)
              }
            } catch (err) {
              if (err.name !== 'AbortError') {
                console.error('AI review error:', err)
              }
            } finally {
              if (active && !controller.signal.aborted) {
                setIsAiLoading(false)
              }
            }
          }, 260)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Simulation error:', err)
        }
      } finally {
        if (active) setIsSimulating(false)
      }
    }

    const simTimer = setTimeout(() => {
      if (active) runFastSim()
    }, isRolloutOnlyChange ? 150 : 0)

    return () => {
      active = false
      clearTimeout(simTimer)
      simController.abort()
      if (aiAbortRef.current) aiAbortRef.current.abort()
    }
  }, [
    currentFeature,
    currentEnv,
    proposedEnabled,
    activeSegmentOverride,
    rolloutPercentage,
    overview,
  ])

  const handleOpenApplyModal = async () => {
    if (!proposedChange || applyDisabledReason) return
    setApplyResult(null)
    setRevertResult(null)
    setProposalError('')
    setActiveProposal(null)
    setIsApplyModalOpen(true)
    setIsCreatingProposal(true)

    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          envApiKey: currentEnv.api_key,
          featureId: currentFeature.id,
          change: proposedChange,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setProposalError(data.error || 'Could not create proposal')
      } else {
        setActiveProposal(data.proposal)
      }
    } catch (err) {
      setProposalError(err.message)
    } finally {
      setIsCreatingProposal(false)
    }
  }

  const handleConfirmApply = async (submittedPin) => {
    const cleanPin = typeof submittedPin === 'string' ? submittedPin.trim() : ''
    if (!activeProposal || !cleanPin) return
    setIsApplying(true)
    try {
      const res = await fetch(`/api/proposals/${activeProposal.id}/approve`, {
        method: 'POST',
        headers: { 'x-admin-pin': cleanPin },
      })

      const data = await res.json()
      if (res.ok) {
        setApplyResult(data)
        setActiveProposal(data.proposal)
        addToast({
          title: `Published ${currentFeature.name}`,
          description: `Flag updated to ${data.proposal?.change?.enabled ? 'enabled' : 'disabled'} in ${currentEnv.name}.`,
          type: 'success',
        })
        await fetchOverview(true, { syncProposed: true })
      } else {
        addToast({
          title: 'Approval rejected',
          description: data.error || 'Failed to apply proposal',
          type: 'error',
        })
      }
    } catch (err) {
      addToast({
        title: 'Network error applying proposal',
        description: err.message,
        type: 'error',
      })
    } finally {
      setIsApplying(false)
    }
  }

  const handleRevertApplied = async (submittedPin) => {
    const cleanPin = typeof submittedPin === 'string' ? submittedPin.trim() : ''
    if (!activeProposal || !cleanPin) return
    setIsReverting(true)
    try {
      const res = await fetch(`/api/proposals/${activeProposal.id}/revert`, {
        method: 'POST',
        headers: { 'x-admin-pin': cleanPin },
      })
      const data = await res.json()
      if (res.ok) {
        setRevertResult(data)
        setActiveProposal(data.proposal)
        addToast({
          title: `Reverted ${currentFeature.name}`,
          description: `Restored previous state in ${currentEnv.name}.`,
          type: 'success',
        })
        await fetchOverview(true, { syncProposed: true })
      } else {
        addToast({
          title: 'Revert failed',
          description: data.error || 'Could not revert proposal',
          type: 'error',
        })
      }
    } catch (err) {
      addToast({
        title: 'Network error reverting',
        description: err.message,
        type: 'error',
      })
    } finally {
      setIsReverting(false)
    }
  }

  const handleExecuteAgentPrompt = async (promptText) => {
    const textToRun = promptText || agentPrompt
    if (!textToRun.trim()) return

    setIsAgentThinking(true)
    try {
      const res = await fetch('/api/agent/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: textToRun }),
      })

      const parsed = await res.json()
      if (res.ok) {
        setAgentReasoning(parsed)

        if (parsed.targetFeature && overview?.features) {
          const matchFeat = overview.features.find(
            (f) => f.name.toLowerCase() === parsed.targetFeature.toLowerCase(),
          )
          if (matchFeat) {
            selectedFeatureIdRef.current = matchFeat.id
            setSelectedFeatureId(matchFeat.id)
          }
        }

        if (parsed.proposedEnabled !== undefined) {
          setProposedEnabled(parsed.proposedEnabled)
        }

        if (parsed.targetSegment && overview?.segments) {
          const matchSeg = overview.segments.find(
            (s) => s.name.toLowerCase() === parsed.targetSegment.toLowerCase(),
          )
          setActiveSegmentOverride(matchSeg ? String(matchSeg.id) : '')
        } else {
          setActiveSegmentOverride('')
        }

        if (parsed.rolloutPercentage !== undefined) {
          setRolloutPercentage(parsed.rolloutPercentage)
        }

        addToast({
          title: 'Rollout plan configured',
          description: `Targeted "${parsed.targetFeature}" (${parsed.rolloutPercentage}% exposure).`,
          type: 'success',
        })
      } else {
        addToast({
          title: 'Agent rejected prompt',
          description: parsed.error || 'Could not process rollout prompt.',
          type: 'error',
        })
      }
    } catch (err) {
      console.error('Agent prompt error:', err)
      addToast({
        title: 'Agent error',
        description: 'Could not reach agent endpoint.',
        type: 'error',
      })
    } finally {
      setIsAgentThinking(false)
    }
  }

  const handleSelectUserFromCanvas = (userId) => {
    setTraceUserId(userId)
    selectDashboardTab('trace')
    addToast({
      title: `Inspecting ${userId}`,
      description: 'Opened identity evaluation trace.',
      type: 'info',
    })
  }

  const driftedCount = useMemo(() => {
    const envs = overview?.environments || []
    if (envs.length < 2) return 0
    const srcEnv = envs[1]
    const tgtEnv = envs[0]
    const src = overview.envFeatureStates?.[srcEnv.api_key] || []
    const tgt = overview.envFeatureStates?.[tgtEnv.api_key] || []
    const srcOverridesMap = overview.envSegmentOverrides?.[srcEnv.api_key] || {}
    const tgtOverridesMap = overview.envSegmentOverrides?.[tgtEnv.api_key] || {}
    let count = 0
    for (const f of overview?.features || []) {
      const a = findDefaultFeatureState(src, f.id)
      const b = findDefaultFeatureState(tgt, f.id)
      const aOv = srcOverridesMap[f.id] || []
      const bOv = tgtOverridesMap[f.id] || []
      const aStatus = resolveLiveFlagStatus({ envState: a, segmentOverrides: aOv })
      const bStatus = resolveLiveFlagStatus({ envState: b, segmentOverrides: bOv })
      if (
        aStatus.status !== bStatus.status ||
        getOverridesSignature(aOv) !== getOverridesSignature(bOv) ||
        JSON.stringify(a?.feature_state_value ?? null) !== JSON.stringify(b?.feature_state_value ?? null)
      ) {
        count++
      }
    }
    return count
  }, [overview, findDefaultFeatureState])

  const handlePlanSync = ({ envApiKey, featureId, targetEnabled }) => {
    selectedEnvKeyRef.current = envApiKey
    selectedFeatureIdRef.current = featureId
    setSelectedEnvKey(envApiKey)
    setSelectedFeatureId(featureId)
    setProposedEnabled(targetEnabled)
    setActiveSegmentOverride('')
    setRolloutPercentage(100)
    selectDashboardTab('plan')
    addToast({
      title: 'Sync plan staged',
      description: 'Preview blast radius before opening the approval sheet.',
      type: 'info',
    })
  }

  const handleCopyMarkdown = async () => {
    const lines = [
      `## FlagPlan Rollout Summary: \`${currentFeature?.name || 'flag'}\``,
      '',
      `- **Environment:** ${currentEnv?.name || 'Production'}`,
      `- **Change Type:** \`${proposedChange?.type || 'ENV_DEFAULT'}\``,
      `- **Before:** ${currentFeatureState?.enabled ? 'ENABLED' : 'DISABLED'}`,
      `- **Proposed:** ${proposedEnabled ? `ENABLED (${rolloutPercentage}%)` : 'DISABLED'}`,
      `- **Simulated Blast Radius:** ${simResults?.summary?.overallPercentage ?? 0}% (${simResults?.summary?.totalAffected ?? 0} of ${simResults?.summary?.totalUsers ?? 1200} identities)`,
      `  - Turns ON: +${simResults?.summary?.turnedOnCount ?? 0}`,
      `  - Turns OFF: -${simResults?.summary?.turnedOffCount ?? 0}`,
      `- **Safety Verdict (${aiReview?.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}):** ${aiReview?.riskLevel || 'LOW'} (${aiReview?.riskScore ?? 15}/100) — ${aiReview?.verdictTitle || ''}`,
      '',
      '> Note: Percentage rules are simulated with FlagPlan MD5 hashing and may differ from Flagsmith buckets.',
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      addToast({
        title: 'Copied Markdown summary',
        description: 'Ready to paste into your pull request description.',
        type: 'success',
      })
    } catch {
      addToast({
        title: 'Clipboard unavailable',
        description: 'Could not access browser clipboard.',
        type: 'error',
      })
    }
  }

  const handleTogglePhaseApproval = (phaseNum) => {
    setApprovedPhases((prev) => ({ ...prev, [phaseNum]: !prev[phaseNum] }))
  }

  const handlePreviewPhase = (pct) => {
    setProposedEnabled(true)
    setRolloutPercentage(pct)
    addToast({
      title: `Previewing ${pct}% rollout`,
      description: 'Ready to review and approve in Flagsmith.',
      type: 'info',
    })
  }

  const diffSummarySlot = (
    <div className="grid grid-cols-2 gap-2.5">
      <div className="min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] p-3">
        <div className="text-[11px] font-medium text-[var(--text-tertiary)]">Before (live)</div>
        <div className="mt-1 text-[14px] font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
          {targetSegmentObj && liveSegmentOverride
            ? liveSegmentOverride.enabled
              ? 'Enabled'
              : 'Disabled'
            : currentFlagLiveStatus.status === 'PARTIAL'
              ? currentFlagLiveStatus.shortLabel
              : currentFeatureState?.enabled
                ? 'Enabled'
                : 'Disabled'}
        </div>
        <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)] [overflow-wrap:anywhere]">
          {targetSegmentObj && liveSegmentOverride
            ? `${targetSegmentObj.name} override`
            : currentFlagLiveStatus.status === 'PARTIAL'
              ? currentFlagLiveStatus.detail
              : `${currentEnv?.name} default`}
        </div>
      </div>
      <div className="min-w-0 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-selected)] p-3">
        <div className="text-[11px] font-medium text-[var(--accent)]">After (proposed)</div>
        <div
          className={`mt-1 text-[14px] font-semibold [overflow-wrap:anywhere] ${
            proposedEnabled ? 'text-[var(--sem-on-text)]' : 'text-[var(--sem-off-text)]'
          }`}
        >
          {proposedEnabled ? `Enabled (${rolloutPercentage}%)` : 'Disabled'}
        </div>
        <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)] [overflow-wrap:anywhere]">
          {targetSegmentObj
            ? `Segment: ${targetSegmentObj.name}`
            : simResults?.summary
              ? `Turns on ${simResults.summary.turnedOnCount}, off ${simResults.summary.turnedOffCount}`
              : 'Simulated diff'}
        </div>
      </div>
    </div>
  )

  const pageTitle =
    activeTab === 'plan'
      ? 'Plan'
      : activeTab === 'trace'
        ? 'Trace'
        : activeTab === 'drift'
          ? 'Drift'
          : 'Activity'

  const riskLevel = aiReview?.riskLevel || 'LOW'
  const riskScore = aiReview?.riskScore ?? 20
  const riskHeaderClass =
    riskLevel === 'HIGH' || riskLevel === 'CRITICAL'
      ? 'text-[var(--sem-off-text)]'
      : riskLevel === 'MEDIUM'
        ? 'text-[var(--sem-hold-text)]'
        : 'text-[var(--sem-on-text)]'

  const renderPlanPanelMeta = (panelId, opts = {}) => {
    if (panelId === 'ai-chat') {
      return {
        title: 'AI rollout planner',
        minHeight: 145,
        headerRight: agentReasoning && (
          <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
            {agentReasoning.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
          </span>
        ),
        content: (
          <div className="flex h-full min-h-0 flex-1 flex-col justify-between gap-3">
            <div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleExecuteAgentPrompt()
                }}
                className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
              >
                <div className="relative min-w-0 flex-1">
                  <IconTerminal className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    type="text"
                    maxLength={500}
                    value={agentPrompt}
                    onChange={(e) => setAgentPrompt(e.target.value)}
                    placeholder="Ask FlagPlan to plan a rollout (e.g. Roll out new_checkout to 30% of paying customers)…"
                    aria-label="Natural language rollout prompt"
                    className="mac-input min-h-[44px] w-full pl-10 pr-3.5 text-[14px]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAgentThinking || !agentPrompt.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
                >
                  {isAgentThinking ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Planning…
                    </>
                  ) : (
                    <>
                      <span>Draft plan</span>
                      <IconArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px]">
                <span className="mr-1 text-[var(--text-tertiary)]">Presets:</span>
                {[
                  'Roll out new_checkout to 30% of paying customers',
                  'Enable ai_recommendations for beta testers',
                  'Canary test: 15% rollout of fast_search',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setAgentPrompt(sample)
                      handleExecuteAgentPrompt(sample)
                    }}
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2.5 py-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            {agentReasoning && (
              <div className="rounded-xl bg-[var(--bg-panel-subtle)] p-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">Agent proposal</span>
                  <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    {agentReasoning.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
                  </span>
                </div>
                <p className="mt-1 text-[var(--text-secondary)]">{agentReasoning.agentThought}</p>
              </div>
            )}
          </div>
        ),
      }
    }

    if (panelId === 'matrix') {
      return {
        title: 'Simulated population matrix',
        subtitle: '1,200 simulated identities',
        minHeight: 340,
        content: (
          <DotMatrix
            embedded
            hasCustomHeight={Boolean(opts.hasCustomHeight)}
            theme={theme}
            dots={simResults?.dots || []}
            summary={simResults?.summary}
            isLoading={isOverviewLoading || isSimulating}
            onSelectUser={handleSelectUserFromCanvas}
          />
        ),
      }
    }

    if (panelId === 'configuration') {
      return {
        title: 'Configuration',
        subtitle: `${currentFeature?.name || '—'} in ${currentEnv?.name || '—'}`,
        minHeight: 230,
        headerRight: (
          <span
            title={currentFlagLiveStatus.detail}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getLiveStatusBadgeClass(
              currentFlagLiveStatus.status,
            )}`}
          >
            Live: {currentFlagLiveStatus.shortLabel}
          </span>
        ),
        content: isOverviewLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-8 w-full rounded-xl" />
          </div>
        ) : (
          <div className="flex h-full min-h-0 flex-1 flex-col justify-between gap-4 text-[13px]">
            {/* macOS Switch Row */}
            <div className="flex min-h-[44px] items-center justify-between">
              <div>
                <div className="font-medium text-[var(--text-primary)]">Proposed state</div>
                <div className="text-[11px] text-[var(--text-tertiary)]">
                  {isSimulating
                    ? 'Updating simulation…'
                    : proposedEnabled
                      ? 'Enable feature'
                      : 'Disable feature'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={proposedEnabled}
                aria-busy={isSimulating}
                aria-label="Toggle proposed flag state"
                disabled={isOverviewLoading || isSimulating}
                onClick={() => setProposedEnabled((v) => !v)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-55 ${
                  proposedEnabled ? 'bg-[#30d158]' : 'bg-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    proposedEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Segment Override Picker */}
            <div>
              <label
                htmlFor="segment-override-select"
                className="block text-[12px] font-medium text-[var(--text-secondary)]"
              >
                Target segment
              </label>
              <select
                id="segment-override-select"
                value={activeSegmentOverride}
                onChange={(e) => setActiveSegmentOverride(e.target.value)}
                className="mac-input mt-1.5 min-h-[44px] w-full px-3 text-[13px]"
              >
                <option value="">All users (Environment default)</option>
                {overview?.segments
                  ?.filter((seg) => !isFlagPlanRolloutSegmentName(seg.name))
                  .map((seg) => (
                    <option key={seg.id} value={seg.id}>
                      {seg.name}
                    </option>
                  ))}
              </select>
            </div>

            {/* Staged Rollout Slider */}
            {(() => {
              const displayPct = proposedEnabled ? rolloutPercentage : 0
              const thumbRatio = proposedEnabled ? (rolloutPercentage - 1) / 99 : 0
              const restLeftExpr = proposedEnabled
                ? `calc(${(thumbRatio * 100).toFixed(3)}% + ${(10 - thumbRatio * 20).toFixed(2)}px)`
                : '0%'
              const pctToneClass = !proposedEnabled
                ? 'text-[var(--text-tertiary)]'
                : rolloutPercentage <= 30
                  ? 'text-[var(--sem-on-text)]'
                  : rolloutPercentage <= 60
                    ? 'text-[var(--sem-hold-text)]'
                    : rolloutPercentage <= 80
                      ? 'text-[var(--sem-off-text)]'
                      : 'text-[var(--sem-critical-text)]'

              const commitRolloutInput = () => {
                const { nextPct, nextText } = resolveRolloutInputCommit(
                  rolloutInputText,
                  rolloutPercentage,
                )
                setRolloutPercentage(nextPct)
                setRolloutInputText(nextText)
                setIsEditingRolloutInput(false)
              }

              return (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="rollout-slider"
                      className="text-[12px] font-medium text-[var(--text-secondary)]"
                    >
                      Rollout exposure
                    </label>
                    <div
                      className={`inline-flex items-center bg-transparent ${
                        !proposedEnabled ? 'cursor-not-allowed opacity-60' : ''
                      }`}
                    >
                      <input
                        id="rollout-percentage-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={3}
                        aria-label="Rollout exposure percentage"
                        disabled={!proposedEnabled}
                        value={
                          proposedEnabled && isEditingRolloutInput
                            ? rolloutInputText
                            : String(displayPct)
                        }
                        onFocus={(e) => {
                          rolloutEnterCommitRef.current = false
                          setRolloutInputText(String(displayPct))
                          setIsEditingRolloutInput(true)
                          e.target.select()
                        }}
                        onChange={(e) => {
                          setRolloutInputText(sanitizeRolloutInputDraft(e.target.value))
                        }}
                        onBlur={() => {
                          if (rolloutEnterCommitRef.current) {
                            rolloutEnterCommitRef.current = false
                            return
                          }
                          setRolloutInputText(String(rolloutPercentage))
                          setIsEditingRolloutInput(false)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            rolloutEnterCommitRef.current = true
                            commitRolloutInput()
                            e.currentTarget.blur()
                          } else if (e.key === 'Escape') {
                            rolloutEnterCommitRef.current = false
                            setRolloutInputText(String(rolloutPercentage))
                            setIsEditingRolloutInput(false)
                            e.currentTarget.blur()
                          }
                        }}
                        className={`w-9 border-0 bg-transparent p-0 text-right font-mono text-[13px] font-semibold tabular-nums outline-none focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed ${pctToneClass}`}
                      />
                      <span
                        className={`ml-0.5 select-none font-mono text-[13px] font-semibold ${pctToneClass}`}
                      >
                        %
                      </span>
                    </div>
                  </div>
                  <div className="relative mt-2.5 flex h-5 w-full items-center">
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none relative h-1 w-full overflow-hidden rounded-full ${
                        proposedEnabled ? 'opacity-100' : 'opacity-40'
                      }`}
                      style={{
                        background:
                          'linear-gradient(90deg, #30d158 0%, #34c759 27%, #ffd60a 40%, #ff9f0a 58%, #ff453a 68%, #d92525 79%, #a11722 89%, #780e17 100%)',
                      }}
                    >
                      <div
                        className="absolute inset-y-0 right-0"
                        style={{
                          left: restLeftExpr,
                          background: 'var(--slider-track-rest)',
                        }}
                      />
                    </div>
                    <input
                      id="rollout-slider"
                      type="range"
                      min="1"
                      max="100"
                      value={proposedEnabled ? rolloutPercentage : 1}
                      disabled={!proposedEnabled}
                      onChange={(e) => {
                        const nextPct = Number(e.target.value)
                        setRolloutPercentage(nextPct)
                        setRolloutInputText(String(nextPct))
                        setIsEditingRolloutInput(false)
                      }}
                      className="mac-slider mac-slider-overlay absolute inset-0 w-full disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-[var(--text-tertiary)]">
                    <span>1%</span>
                    <span>50%</span>
                    <span>100%</span>
                  </div>
                </div>
              )
            })()}
          </div>
        ),
      }
    }

    if (panelId === 'segments') {
      return {
        title: 'Segment breakdown',
        minHeight: 165,
        headerRight: <span className="text-[12px] text-[var(--text-tertiary)]">Share affected</span>,
        content: (
          <SegmentImpactBar
            embedded
            segmentImpact={simResults?.segmentImpact}
            isLoading={isOverviewLoading || isSimulating}
          />
        ),
      }
    }

    if (panelId === 'risk') {
      return {
        title: 'Risk review',
        subtitle: 'Pre-flight safety verdict',
        minHeight: 240,
        headerRight:
          isOverviewLoading || isAiLoading || !aiReview ? (
            <Skeleton className="h-5 w-24 rounded-full" />
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {aiReview.aiSource === 'gemini' ? 'Gemini' : 'Rule-based fallback'}
              </span>
              <span className={`text-[12px] font-semibold tabular-nums ${riskHeaderClass}`}>
                {riskLevel} ({riskScore})
              </span>
            </div>
          ),
        content: (
          <AiReviewCard
            embedded
            aiReview={aiReview}
            isLoading={isOverviewLoading || isAiLoading}
            applyDisabledReason={applyDisabledReason}
            onOpenApplyModal={handleOpenApplyModal}
            onCopyMarkdown={handleCopyMarkdown}
            onPreviewPhase={handlePreviewPhase}
            rolloutPercentage={rolloutPercentage}
            approvedPhases={approvedPhases}
            onTogglePhaseApproval={handleTogglePhaseApproval}
            isApplying={isApplying}
          />
        ),
      }
    }

    return null
  }

  if (authState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <SignalLoader label="Checking session…" />
      </div>
    )
  }

  if (currentRoute.view === 'landing' || currentRoute.view === 'unknown') {
    return (
      <>
        <LandingPage
          isLoggedIn={authState === 'authenticated'}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onNavigate={navigateTo}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (currentRoute.view === 'register') {
    return (
      <>
        <RegisterView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onGoToHome={() => navigateTo('/')}
          onGoToLogin={() => navigateTo('/login')}
          onRegisterSuccess={handleRegisterSuccess}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (authState === 'logged_out' || currentRoute.view === 'login') {
    return (
      <>
        <HomeLoginView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          isAlreadySignedIn={authState === 'authenticated'}
          sessionInfo={sessionInfo}
          onGoToHome={() => navigateTo('/')}
          onGoToWorkspace={() => selectDashboardTab('plan')}
          onGoToRegister={() => navigateTo('/register')}
          onClearVault={handleClearVault}
          onLoginSuccess={handleLoginSuccess}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <div className="mac-panel p-6">
          <h2 className="text-[19px] font-semibold text-[var(--sem-off-text)]">
            Flagsmith connection failed
          </h2>
          <p className="mt-2 text-[13px] text-[var(--text-secondary)]">{error}</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fetchOverview(true)}
              className="min-h-[44px] rounded-xl bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Retry connection
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/register')}
              className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Connect Flagsmith / Register
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Translucent macOS Left Sidebar (Resizable) */}
      <aside
        style={{ width: `${sidebarWidth}px` }}
        className="mac-chrome sticky top-0 z-40 hidden h-screen shrink-0 flex-col justify-between border-r border-[var(--border-hairline)] p-4 lg:flex"
      >
        <div className="space-y-6">
          <UserMenu
            project={overview?.project}
            owner={overview?.owner}
            onRequestLogout={() => setIsLogoutConfirmOpen(true)}
            variant="sidebar"
          />

          <nav className="space-y-1" aria-label="Main navigation">
            {[
              { id: 'plan', label: 'Plan', icon: IconSliders },
              { id: 'trace', label: 'Trace', icon: IconSearch },
              { id: 'drift', label: 'Drift', icon: IconDrift, badge: driftedCount },
              { id: 'activity', label: 'Activity', icon: IconActivity },
            ].map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectDashboardTab(item.id)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 text-[14px] font-medium transition-colors duration-200 ${
                    isActive
                      ? 'bg-[var(--bg-selected)] font-semibold text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span className="rounded-full bg-[var(--bg-panel-subtle)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="space-y-2.5">
          <a
            href={DEMO_SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Open Demo Site in a new tab (http://127.0.0.1:5174/)"
            className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
          >
            <span>Demo Site</span>
            <IconExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          </a>

          <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3 text-[12px]">
            <button
              type="button"
              onClick={() => setIsCmdOpen(true)}
              title="Search commands (Ctrl+K or Cmd+K)"
              className="flex min-h-[38px] w-full items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-1.5">
                <IconCommand className="h-3.5 w-3.5" />
                Search
              </span>
              <kbd className="font-mono text-[10px] text-[var(--text-tertiary)]">Ctrl+K / ⌘K</kbd>
            </button>
            <div className="flex items-center justify-between px-2 text-[var(--text-secondary)]">
              <span>Status</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sem-on-text)]">
                <span className="h-2 w-2 rounded-full bg-[#30d158]" />
                {overview?.demoMode ? 'Demo' : 'Live'}
              </span>
            </div>
            <div className="flex items-center justify-between px-2 text-[var(--text-tertiary)] tabular-nums">
              <span>Active flags</span>
              <span>
                {activeFlagsCount}/{overview?.features?.length || 0}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Resizable Sidebar Drag Divider */}
      <ResizeSplitter
        ariaLabel="Resize navigation sidebar"
        onDragDelta={(dx) =>
          setSidebarWidth((w) => Math.min(360, Math.max(184, Math.round(w + dx))))
        }
        onReset={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
        className="-ml-1.5 hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-3"
      />

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Translucent Top Toolbar */}
        <header className="mac-chrome sticky top-0 z-40 border-b border-[var(--border-hairline)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
            <div className="flex items-center gap-4">
              <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
                {pageTitle}
              </h1>

              {/* Mobile Segmented Control */}
              <div className="flex items-center gap-2 lg:hidden">
                <nav className="flex rounded-lg bg-[var(--bg-panel-subtle)] p-0.5 text-[12px] font-medium">
                  {[
                    { id: 'plan', label: 'Plan' },
                    { id: 'trace', label: 'Trace' },
                    { id: 'drift', label: 'Drift' },
                    { id: 'activity', label: 'Activity' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => selectDashboardTab(tab.id)}
                      className={`rounded-md px-3 py-1.5 transition-all ${
                        activeTab === tab.id
                          ? 'bg-[var(--bg-panel)] font-semibold text-[var(--text-primary)] shadow-2xs'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </nav>
                <a
                  href={DEMO_SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open Demo Site in a new tab"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <span>Demo Site</span>
                  <IconExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                </a>
              </div>
            </div>

            {/* Toolbar Pickers & Theme Toggle */}
            <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
              {isOverviewLoading ? (
                <div className="flex items-center gap-2">
                  <Skeleton className="h-10 w-44 rounded-xl" />
                  <Skeleton className="h-10 w-36 rounded-xl" />
                </div>
              ) : (
                <>
                  {activeTab === 'plan' && (
                    <div className="relative flex items-center">
                      <IconFlag className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                      <select
                        value={selectedFeatureId}
                        onChange={(e) => handleFeatureChange(e.target.value)}
                        aria-label="Select feature flag"
                        className="mac-input min-h-[40px] pl-8 pr-3 font-mono text-[12px] font-medium"
                      >
                        {overview?.features?.map((f) => {
                          const st = findDefaultFeatureState(currentEnvStates, f.id)
                          const ov =
                            (currentEnv && overview?.envSegmentOverrides?.[currentEnv.api_key]?.[f.id]) ||
                            []
                          const liveSt = resolveLiveFlagStatus({
                            envState: st,
                            segmentOverrides: ov,
                          })
                          return (
                            <option key={f.id} value={f.id}>
                              {f.name} ({liveSt.shortLabel})
                            </option>
                          )
                        })}
                      </select>
                    </div>
                  )}

                  <div className="relative flex items-center">
                    <IconLayers className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                    <select
                      value={selectedEnvKey}
                      onChange={(e) => handleEnvironmentChange(e.target.value)}
                      aria-label="Select environment"
                      className="mac-input min-h-[40px] pl-8 pr-3 text-[13px] font-medium"
                    >
                      {overview?.environments?.map((env) => (
                        <option key={env.id} value={env.api_key}>
                          {env.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsCmdOpen(true)}
                    title="Command palette (Ctrl+K / Cmd+K)"
                    aria-label="Open command palette"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <IconSearch className="h-3.5 w-3.5" />
                    <kbd className="font-mono text-[11px]">Ctrl+K / ⌘K</kbd>
                  </button>

                  <button
                    type="button"
                    onClick={() => fetchOverview(true)}
                    disabled={isRefreshing}
                    title="Sync latest state from Flagsmith"
                    aria-label="Sync with Flagsmith"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <IconRefresh className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>
                </>
              )}

              <ThemeToggleSwitch
                theme={theme}
                onToggle={handleToggleTheme}
                isToggleWarsSkin={isToggleWarsSkin}
                onOpenEasterEgg={() => setIsToggleWarsModalOpen(true)}
              />

              <div className="lg:hidden">
                <UserMenu
                  project={overview?.project}
                  owner={overview?.owner}
                  onRequestLogout={() => setIsLogoutConfirmOpen(true)}
                  variant="compact"
                />
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-6">
          {activeTab === 'trace' ? (
            <FlagTraceView
              key={traceResetKey}
              selectedUserId={traceUserId}
              selectedEnvKey={selectedEnvKey}
              selectedEnvName={currentEnv?.name}
              syncToken={overview}
              onBackToSimulator={() => selectDashboardTab('plan')}
            />
          ) : activeTab === 'drift' ? (
            <DriftView overview={overview} onPlanSync={handlePlanSync} />
          ) : activeTab === 'activity' ? (
            <ActivityView
              onReverted={() => fetchOverview(true, { syncProposed: true })}
              addToast={addToast}
            />
          ) : (
            <WorkspaceColumns
              layout={planLayout}
              onSetSplitPct={setPlanSplitPct}
              onResetSplitPct={() => setPlanSplitPct(DEFAULT_PLAN_LAYOUT.splitPct)}
              onMovePanel={movePlanPanel}
              onResizeHeight={setPlanPanelHeight}
              onResetHeight={(id) => setPlanPanelHeight(id, null)}
              renderPanelMeta={renderPlanPanelMeta}
              onResetAll={handleResetAllLayouts}
              isCustomized={
                isPlanCustomized || Math.abs(sidebarWidth - DEFAULT_SIDEBAR_WIDTH) > 2
              }
            />
          )}
        </main>
      </div>

      {/* Apple-style Approval Sheet */}
      {isApplyModalOpen && (
        <ApplyModal
          isOpen={isApplyModalOpen}
          onClose={() => setIsApplyModalOpen(false)}
          feature={currentFeature}
          env={currentEnv}
          targetSegment={targetSegmentObj}
          proposedChange={proposedChange}
          applyDisabledReason={applyDisabledReason}
          proposal={activeProposal}
          isCreatingProposal={isCreatingProposal}
          proposalError={proposalError}
          proposedState={{ enabled: proposedEnabled }}
          rolloutPercentage={rolloutPercentage}
          summary={simResults?.summary}
          aiReview={aiReview}
          onConfirmApply={handleConfirmApply}
          onRevertApplied={handleRevertApplied}
          isApplying={isApplying}
          isReverting={isReverting}
          applyResult={applyResult}
          revertResult={revertResult}
          diffSummarySlot={diffSummarySlot}
        />
      )}

      <CommandPalette
        isOpen={isCmdOpen}
        onClose={() => setIsCmdOpen(false)}
        features={overview?.features || []}
        onSelectScreen={(tab) => selectDashboardTab(tab)}
        onSelectFeature={(id) => {
          handleFeatureChange(id)
          selectDashboardTab('plan')
        }}
        onSelectUser={handleSelectUserFromCanvas}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenToggleWars={() => {
          handleSetToggleWarsSkin(true)
          setIsToggleWarsModalOpen(true)
        }}
        onResetLayouts={handleResetAllLayouts}
      />

      <ToggleWarsModal
        isOpen={isToggleWarsModalOpen}
        onClose={() => setIsToggleWarsModalOpen(false)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        isToggleWarsSkin={isToggleWarsSkin}
        onSetToggleWarsSkin={handleSetToggleWarsSkin}
      />

      <LogoutConfirmModal
        isOpen={isLogoutConfirmOpen}
        projectName={overview?.project?.name}
        isLoggingOut={isLoggingOut}
        onCancel={() => !isLoggingOut && setIsLogoutConfirmOpen(false)}
        onConfirm={handleConfirmLogout}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
