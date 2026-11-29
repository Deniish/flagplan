import { APP_CONFIG } from '../config/env'

const ALL_KNOWN_FLAGS = [
  'new_checkout',
  'ai_recommendations',
  'dark_mode',
  'eu_pricing_banner',
  'one_click_reorder',
  'referral_program',
  'fast_search',
]

const FALLBACK_ENVIRONMENTS = [
  { id: 1, name: 'Production', api_key: 'demo_prod_fallback' },
  { id: 2, name: 'Development', api_key: 'demo_dev_fallback' },
]

const FALLBACK_IDENTITIES = [
  {
    id: 'usr_0001',
    name: 'Emma Smith',
    email: 'emma.smith@example.com',
    traits: {
      plan: 'paid',
      region: 'eu',
      beta_tester: 'true',
      is_subscriber: 'true',
      device: 'desktop',
      signup_days: 340,
      mrr: 99,
    },
  },
  {
    id: 'usr_0004',
    name: 'Noah Brown',
    email: 'noah.brown@example.com',
    traits: {
      plan: 'paid',
      region: 'us',
      beta_tester: 'false',
      is_subscriber: 'true',
      device: 'desktop',
      signup_days: 220,
      mrr: 49,
    },
  },
  {
    id: 'usr_0009',
    name: 'Mia Rodriguez',
    email: 'mia.rodriguez@example.com',
    traits: {
      plan: 'free',
      region: 'eu',
      beta_tester: 'true',
      is_subscriber: 'false',
      device: 'mobile',
      signup_days: 65,
      mrr: 0,
    },
  },
  {
    id: 'usr_0015',
    name: 'Lucas Wilson',
    email: 'lucas.wilson@example.com',
    traits: {
      plan: 'free',
      region: 'apac',
      beta_tester: 'false',
      is_subscriber: 'true',
      device: 'desktop',
      signup_days: 120,
      mrr: 0,
    },
  },
]

function buildFallbackTrace(userId, envApiKey) {
  const user =
    FALLBACK_IDENTITIES.find((u) => u.id === userId) || FALLBACK_IDENTITIES[0]
  const isDev = envApiKey === 'demo_dev_fallback'

  const makeEval = (featureId, featureName, enabled, reason, matchedSegment = null) => ({
    featureId,
    featureName,
    description: `${featureName} (local offline preview)`,
    enabled,
    value: null,
    reason,
    matchedSegment,
    ruleType: matchedSegment ? 'SEGMENT_OVERRIDE' : 'ENVIRONMENT_DEFAULT',
  })

  return {
    user,
    envName: isDev ? 'Development' : 'Production',
    evaluations: [
      makeEval(1, 'new_checkout', isDev || user.traits.plan === 'paid', isDev ? 'Environment default' : user.traits.plan === 'paid' ? 'Offline fallback: paying customer preview' : 'Environment default'),
      makeEval(2, 'ai_recommendations', isDev || user.traits.beta_tester === 'true', user.traits.beta_tester === 'true' ? 'Offline fallback: beta_testers' : 'Environment default'),
      makeEval(3, 'dark_mode', isDev || user.traits.plan === 'paid', 'Offline fallback state'),
      makeEval(4, 'eu_pricing_banner', user.traits.region === 'eu', user.traits.region === 'eu' ? 'Offline fallback: eu_users' : 'Environment default'),
      makeEval(5, 'one_click_reorder', user.traits.plan === 'paid', 'Offline fallback state'),
      makeEval(6, 'referral_program', user.traits.is_subscriber === 'true', 'Offline fallback state'),
      makeEval(7, 'fast_search', isDev || user.traits.beta_tester === 'true', 'Offline fallback state'),
    ],
  }
}

function apiUrl(routePath) {
  const prefix = APP_CONFIG.apiPrefix.replace(/\/$/, '')
  const cleanPath = routePath.startsWith('/') ? routePath : `/${routePath}`
  return `${prefix}${cleanPath}`
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
  })
  const raw = await res.text()
  let parsed = null
  if (raw) {
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = null
    }
  }
  if (!res.ok) {
    const err = new Error(parsed?.error || `HTTP ${res.status} on ${url}`)
    err.status = res.status
    err.code = parsed?.code || (res.status === 401 ? 'SESSION_ENDED' : 'HTTP_ERROR')
    throw err
  }
  return parsed || {}
}

function resolveFlagPlanUrl(routePath) {
  const clean = routePath.startsWith('/') ? routePath : `/${routePath}`
  if (APP_CONFIG.flagplanApiUrl) {
    return `${APP_CONFIG.flagplanApiUrl.replace(/\/$/, '')}${clean}`
  }
  if (typeof window !== 'undefined' && window.location?.port === '5174' && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:8787${clean}`
  }
  return clean
}

export function getFlagPlanLoginUrl() {
  return resolveFlagPlanUrl('/login')
}

export function getFlagPlanRegisterUrl() {
  return resolveFlagPlanUrl('/register')
}

/**
 * Checks whether the active FlagPlan browser/workspace session is still valid.
 */
export async function checkFlagPlanSession() {
  try {
    const data = await fetchJson(apiUrl('/auth/session'))
    const unconfigured = data.serverConfigured === false && !data.hasVault
    const isEnded = data.authenticated === false || Boolean(data.sessionEnded) || unconfigured
    return {
      authenticated: !isEnded,
      sessionEnded: isEnded,
      needsSetup: unconfigured,
      hasVault: Boolean(data.hasVault),
      projectNameHint: data.projectNameHint || '',
      serverOffline: false,
    }
  } catch (err) {
    if (err.status === 401 || err.code === 'SESSION_ENDED') {
      return {
        authenticated: false,
        sessionEnded: true,
        needsSetup: false,
        hasVault: false,
        projectNameHint: '',
        serverOffline: false,
      }
    }
    // Fail open ONLY for unrelated non-auth outages if server offline, unless explicitly ended
    return {
      authenticated: true,
      sessionEnded: false,
      needsSetup: false,
      hasVault: false,
      projectNameHint: '',
      serverOffline: true,
    }
  }
}

/**
 * Fetches FlagPlan live project snapshot (passing refresh=1 to bust 60s cache).
 */
export async function fetchOverviewSnapshot() {
  if (APP_CONFIG.flagDataSource === 'flagsmith_edge' && APP_CONFIG.flagsmithDefaultEnvKey) {
    return {
      source: 'flagsmith_edge',
      environments: [
        {
          id: 1,
          name: 'Configured Environment',
          api_key: APP_CONFIG.flagsmithDefaultEnvKey,
        },
      ],
      features: ALL_KNOWN_FLAGS.map((name, idx) => ({ id: idx + 1, name, description: name })),
      segments: [],
      offline: false,
      sessionEnded: false,
    }
  }

  try {
    const data = await fetchJson(apiUrl('/flagsmith/overview?refresh=1'))
    return {
      source: 'flagplan',
      ...data,
      offline: false,
      sessionEnded: false,
    }
  } catch (err) {
    if (err.status === 401 || err.code === 'SESSION_ENDED') {
      return {
        source: 'session_ended',
        sessionEnded: true,
        offline: false,
        error: err.message,
      }
    }
    return {
      source: 'offline_fallback',
      project: { name: 'Atelier Offline Preview' },
      environments: FALLBACK_ENVIRONMENTS,
      features: ALL_KNOWN_FLAGS.map((name, idx) => ({ id: idx + 1, name, description: name })),
      segments: [
        { id: 1, name: 'paying_customers' },
        { id: 2, name: 'eu_users' },
        { id: 3, name: 'beta_testers' },
        { id: 4, name: 'subscribers_10pct' },
      ],
      offline: true,
      sessionEnded: false,
      error: err.message,
    }
  }
}

/**
 * Fetches searchable synthetic FlagPlan identities (`usr_0001`..`usr_1200`).
 */
export async function searchStoreIdentities(query = '') {
  try {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''
    const data = await fetchJson(apiUrl(`/identities${qs}`))
    return {
      total: data.total || 0,
      identities: data.identities || [],
      offline: false,
      sessionEnded: false,
    }
  } catch (err) {
    if (err.status === 401 || err.code === 'SESSION_ENDED') {
      return {
        total: 0,
        identities: [],
        offline: false,
        sessionEnded: true,
        error: err.message,
      }
    }
    const q = query.trim().toLowerCase()
    const filtered = !q
      ? FALLBACK_IDENTITIES
      : FALLBACK_IDENTITIES.filter(
          (u) =>
            u.id.toLowerCase().includes(q) ||
            u.name.toLowerCase().includes(q) ||
            u.traits.region.toLowerCase().includes(q) ||
            u.traits.plan.toLowerCase().includes(q),
        )
    return {
      total: filtered.length,
      identities: filtered,
      offline: true,
      sessionEnded: false,
    }
  }
}

/**
 * Evaluates all flags for `(userId, envApiKey)` via FlagPlan POST /api/trace
 * or direct Flagsmith Edge API when `VITE_FLAG_DATA_SOURCE=flagsmith_edge`.
 */
export async function evaluateStoreFlags({ userId, envApiKey }) {
  if (APP_CONFIG.flagDataSource === 'flagsmith_edge') {
    const key = envApiKey || APP_CONFIG.flagsmithDefaultEnvKey
    if (key) {
      try {
        const edgeUrl = `${APP_CONFIG.flagsmithEdgeUrl.replace(/\/$/, '')}/identities/?identifier=${encodeURIComponent(userId)}`
        const data = await fetchJson(edgeUrl, {
          headers: { 'X-Environment-Key': key },
        })
        const evaluations = (data.flags || []).map((flagItem, idx) => ({
          featureId: flagItem.feature?.id || idx + 1,
          featureName: flagItem.feature?.name || '',
          description: flagItem.feature?.description || '',
          enabled: Boolean(flagItem.enabled),
          value: flagItem.feature_state_value ?? null,
          reason: 'Flagsmith Edge identity evaluation',
          matchedSegment: null,
          ruleType: 'EDGE_SDK',
        }))
        const userTraits = Object.fromEntries(
          (data.traits || []).map((t) => [t.trait_key, t.trait_value]),
        )
        return {
          user: {
            id: userId,
            name: userId,
            email: `${userId}@example.com`,
            traits: {
              plan: userTraits.plan || 'free',
              region: userTraits.region || 'us',
              beta_tester: String(userTraits.beta_tester || 'false'),
              is_subscriber: String(userTraits.is_subscriber || 'false'),
              device: userTraits.device || 'desktop',
              signup_days: userTraits.signup_days || 100,
              mrr: userTraits.mrr || 0,
            },
          },
          envName: 'Edge Environment',
          evaluations,
          offline: false,
        }
      } catch {
        // Fall through cleanly if Edge call fails
      }
    }
  }

  try {
    const body = { userId }
    if (envApiKey) body.envApiKey = envApiKey
    const data = await fetchJson(apiUrl('/trace'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { ...data, offline: false, sessionEnded: false }
  } catch (err) {
    if (err.status === 401 || err.code === 'SESSION_ENDED') {
      return {
        user: null,
        envName: '',
        evaluations: [],
        offline: false,
        sessionEnded: true,
        error: err.message,
      }
    }
    return {
      ...buildFallbackTrace(userId, envApiKey),
      offline: true,
      sessionEnded: false,
      error: err.message,
    }
  }
}

export function indexFlagsByName(evaluations = []) {
  const map = {}
  for (const item of evaluations) {
    if (item?.featureName) {
      map[item.featureName] = item
    }
  }
  return map
}

/**
 * Picks representative real users from a loaded pool matching seeded FlagPlan segments.
 */
export function buildSegmentPersonaPresets(identities = []) {
  const pool = identities.length > 0 ? identities : FALLBACK_IDENTITIES
  const findFirst = (predicate) => pool.find(predicate) || pool[0]

  const specs = [
    {
      segmentKey: 'paying_customers',
      label: 'Paying Customer',
      traitSummary: 'plan = paid',
      user: findFirst((u) => u.traits?.plan === 'paid'),
    },
    {
      segmentKey: 'eu_users',
      label: 'EU Region',
      traitSummary: 'region = eu',
      user: findFirst((u) => u.traits?.region === 'eu'),
    },
    {
      segmentKey: 'beta_testers',
      label: 'Beta Tester',
      traitSummary: 'beta_tester = true',
      user: findFirst((u) => u.traits?.beta_tester === 'true'),
    },
    {
      segmentKey: 'subscribers_10pct',
      label: 'Subscriber',
      traitSummary: 'is_subscriber = true',
      user: findFirst((u) => u.traits?.is_subscriber === 'true' && u.traits?.plan === 'free') ||
        findFirst((u) => u.traits?.is_subscriber === 'true'),
    },
  ]

  return specs
}
