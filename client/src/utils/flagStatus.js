/**
 * Shared 3-state live flag status resolver ('ON' | 'OFF' | 'PARTIAL')
 * across FlagPlan Plan view, Configuration sync, Environment Drift, and toolbar badges.
 */

export function isFlagPlanRolloutSegmentName(name) {
  const s = String(name || '')
  return s.startsWith('flagplan_') && s.endsWith('_pct')
}

function safeSlug(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function extractSegmentPercentage(segment) {
  const rules = Array.isArray(segment?.rules) ? segment.rules : []
  const queue = [...rules]
  while (queue.length > 0) {
    const group = queue.shift()
    if (!group || typeof group !== 'object') continue
    for (const cond of group.conditions || []) {
      if (cond?.operator === 'PERCENTAGE_SPLIT') {
        const num = Number.parseFloat(cond.value)
        if (!Number.isNaN(num)) return Math.max(0, Math.min(100, Math.round(num)))
      }
    }
    if (Array.isArray(group.rules)) {
      queue.push(...group.rules)
    }
  }
  return null
}

/**
 * Derives Configuration panel controls (Proposed state switch, Target segment, Rollout exposure)
 * from a flag's live Flagsmith environment default + segment overrides.
 */
export function resolveConfigurationFromLive({
  featureName = '',
  envState,
  segmentOverrides = [],
  segments = [],
}) {
  const defaultEnabled = Boolean(envState?.enabled)
  const overrides = Array.isArray(segmentOverrides) ? segmentOverrides : []
  const differing = overrides.filter((o) => Boolean(o?.enabled) !== defaultEnabled)

  if (differing.length > 0) {
    const active = differing.find((o) => isFlagPlanRolloutSegmentName(o?.segment?.name)) || differing[0]
    const segName = active?.segment?.name || ''
    const pct = extractSegmentPercentage(active?.segment)

    if (isFlagPlanRolloutSegmentName(segName) && pct != null) {
      const featSlug = safeSlug(featureName)
      const userSegments = (Array.isArray(segments) ? segments : []).filter(
        (s) => !isFlagPlanRolloutSegmentName(s?.name),
      )
      const matchedTarget = userSegments.find(
        (s) => `flagplan_${featSlug}_${safeSlug(s.name)}_pct` === segName,
      )
      return {
        proposedEnabled: Boolean(active.enabled),
        activeSegmentId: matchedTarget ? String(matchedTarget.id) : '',
        rolloutPercentage: Math.max(1, Math.min(100, pct)),
      }
    }

    return {
      proposedEnabled: Boolean(active.enabled),
      activeSegmentId: active?.segment?.id != null ? String(active.segment.id) : '',
      rolloutPercentage: pct != null ? Math.max(1, Math.min(100, pct)) : 100,
    }
  }

  return {
    proposedEnabled: defaultEnabled,
    activeSegmentId: '',
    rolloutPercentage: 100,
  }
}

export function resolveLiveFlagStatus({ envState, segmentOverrides = [] }) {
  const defaultEnabled = Boolean(envState?.enabled)
  const overrides = Array.isArray(segmentOverrides) ? segmentOverrides : []
  const differing = overrides.filter((o) => Boolean(o?.enabled) !== defaultEnabled)

  if (differing.length > 0) {
    const activeEntries = overrides.filter((o) => Boolean(o?.enabled))
    const pctValues = activeEntries
      .map((o) => extractSegmentPercentage(o.segment))
      .filter((v) => v != null)

    const summaryDetail =
      pctValues.length > 0 && activeEntries.length === 1
        ? `${pctValues[0]}% · ${activeEntries[0].segment?.name || 'segment'}`
        : differing.length === 1
          ? `${differing[0].segment?.name || 'segment'}: ${differing[0].enabled ? 'ON' : 'OFF'}`
          : `${differing.length} segment overrides`

    return {
      status: 'PARTIAL',
      label: 'PARTIAL',
      shortLabel: pctValues.length > 0 && activeEntries.length === 1 ? `PARTIAL (${pctValues[0]}%)` : 'PARTIAL',
      detail: summaryDetail,
      defaultEnabled,
      percentage: pctValues.length > 0 ? pctValues[0] : null,
    }
  }

  return {
    status: defaultEnabled ? 'ON' : 'OFF',
    label: defaultEnabled ? 'ON' : 'OFF',
    shortLabel: defaultEnabled ? 'ON' : 'OFF',
    detail: 'All users',
    defaultEnabled,
    percentage: defaultEnabled ? 100 : 0,
  }
}

export function getOverridesSignature(segmentOverrides = []) {
  if (!Array.isArray(segmentOverrides) || segmentOverrides.length === 0) return ''
  return segmentOverrides
    .map((o) => {
      const segId = o?.segment?.id ?? ''
      const pct = extractSegmentPercentage(o?.segment) ?? ''
      const val = JSON.stringify(o?.value ?? null)
      return `${segId}:${Boolean(o?.enabled)}:${pct}:${val}`
    })
    .sort()
    .join('|')
}

export function getLiveStatusBadgeClass(status) {
  if (status === 'ON') {
    return 'bg-[#30d158]/15 text-[var(--sem-on-text)]'
  }
  if (status === 'PARTIAL') {
    return 'bg-[#ff9f0a]/15 text-[var(--sem-hold-text)]'
  }
  return 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
}

/**
 * Strips non-digit characters and leading zeros while editing rollout percentage,
 * preventing standalone "0" from being entered while still allowing 10, 20, ..., 100.
 */
export function sanitizeRolloutInputDraft(rawValue) {
  return String(rawValue ?? '')
    .replace(/[^0-9]/g, '')
    .replace(/^0+/, '')
}

/**
 * Resolves the committed rollout percentage on Enter; falls back to previousPct when blank.
 */
export function resolveRolloutInputCommit(draftText, previousPct = 100) {
  const digits = sanitizeRolloutInputDraft(draftText)
  if (!digits) {
    const safePrev = Math.min(100, Math.max(1, Math.round(Number(previousPct) || 1)))
    return { nextPct: safePrev, nextText: String(safePrev) }
  }
  const clamped = Math.min(100, Math.max(1, Math.round(Number(digits))))
  return { nextPct: clamped, nextText: String(clamped) }
}
