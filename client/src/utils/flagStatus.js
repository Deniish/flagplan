/**
 * Shared 3-state live flag status resolver ('ON' | 'OFF' | 'PARTIAL')
 * across FlagPlan Plan view, Environment Drift, and toolbar badges.
 */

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
    detail: defaultEnabled ? 'All users' : 'All users',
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
