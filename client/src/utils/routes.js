export const DASHBOARD_TABS = ['plan', 'trace', 'drift', 'activity']

/**
 * Sanitizes an opaque workspace route token so only safe path characters appear in URLs.
 */
export function sanitizeUserToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return 'session'
  const cleaned = rawToken.trim().replace(/[^a-zA-Z0-9_-]/g, '')
  return cleaned || 'session'
}

/**
 * Parses browser pathname into FlagPlan route metadata and active dashboard tab.
 */
export function parseAppRoute(pathname = '/') {
  const normalized = String(pathname || '/').replace(/\/+$/, '') || '/'

  if (normalized === '/') {
    return { view: 'landing', userToken: null, tab: 'plan' }
  }
  if (normalized === '/register') {
    return { view: 'register', userToken: null, tab: 'plan' }
  }
  if (normalized === '/login' || normalized === '/home') {
    return { view: 'login', userToken: null, tab: 'plan' }
  }

  const userDashboardMatch = normalized.match(
    /^\/user=([^/]+)\/dashboard(?:\/([^/]+))?$/i,
  )
  if (userDashboardMatch) {
    let decodedToken = userDashboardMatch[1]
    try {
      decodedToken = decodeURIComponent(userDashboardMatch[1])
    } catch {
      // keep raw matched token segment if malformed encoding
    }
    const candidateTab = String(userDashboardMatch[2] || 'plan').toLowerCase()
    const tab = DASHBOARD_TABS.includes(candidateTab) ? candidateTab : 'plan'
    return {
      view: 'dashboard',
      userToken: sanitizeUserToken(decodedToken),
      tab,
    }
  }

  const plainDashboardMatch = normalized.match(/^\/dashboard(?:\/([^/]+))?$/i)
  if (plainDashboardMatch) {
    const candidateTab = String(plainDashboardMatch[1] || 'plan').toLowerCase()
    const tab = DASHBOARD_TABS.includes(candidateTab) ? candidateTab : 'plan'
    return {
      view: 'dashboard',
      userToken: null,
      tab,
    }
  }

  return { view: 'unknown', userToken: null, tab: 'plan' }
}

/**
 * Builds canonical `/user={token}/dashboard/{tab}` URLs for dashboard tabs.
 */
export function buildDashboardPath(tab = 'plan', userToken = 'session') {
  const safeTab = DASHBOARD_TABS.includes(tab) ? tab : 'plan'
  const safeToken = sanitizeUserToken(userToken)
  return `/user=${safeToken}/dashboard/${safeTab}`
}
