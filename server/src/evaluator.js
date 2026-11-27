import crypto from 'node:crypto'

/**
 * Flagsmith-compatible deterministic percentage hashing.
 * Uses MD5 of the identifier (and optional segment/feature seed) mapped to 1..100.
 */
export function getHashedPercentage(identifier, seed = '') {
  const hash = crypto.createHash('md5').update(`${identifier}:${seed}`).digest('hex')
  const intVal = parseInt(hash.slice(0, 8), 16)
  return (intVal % 100) + 1 // 1..100
}

/**
 * Evaluates a single condition against a user's traits.
 */
export function evaluateCondition(condition, identity, segmentId = '') {
  const { property, operator, value } = condition

  if (operator === 'PERCENTAGE_SPLIT') {
    const threshold = parseFloat(value)
    if (isNaN(threshold)) return false
    const userPercent = getHashedPercentage(identity.id, `seg_${segmentId}`)
    return userPercent <= threshold
  }

  const trait = identity.traits ? identity.traits[property] : undefined

  switch (operator) {
    case 'EQUAL':
    case '=':
      return String(trait) === String(value)
    case 'NOT_EQUAL':
    case '!=':
      return String(trait) !== String(value)
    case 'CONTAINS':
      return String(trait || '').includes(String(value))
    case 'NOT_CONTAINS':
      return !String(trait || '').includes(String(value))
    case 'GREATER_THAN':
    case '>':
      return Number(trait) > Number(value)
    case 'GREATER_THAN_INCLUSIVE':
    case '>=':
      return Number(trait) >= Number(value)
    case 'LESS_THAN':
    case '<':
      return Number(trait) < Number(value)
    case 'LESS_THAN_INCLUSIVE':
    case '<=':
      return Number(trait) <= Number(value)
    case 'IS_SET':
      return trait !== undefined && trait !== null && trait !== ''
    case 'IS_NOT_SET':
      return trait === undefined || trait === null || trait === ''
    default:
      return false
  }
}

/**
 * Evaluates a rule group (which can have conditions and nested rules).
 */
export function evaluateRuleGroup(ruleGroup, identity, segmentId = '') {
  const { type = 'ALL', conditions = [], rules = [] } = ruleGroup

  const conditionResults = conditions.map((c) => evaluateCondition(c, identity, segmentId))
  const nestedRuleResults = rules.map((r) => evaluateRuleGroup(r, identity, segmentId))
  const allResults = [...conditionResults, ...nestedRuleResults]

  if (allResults.length === 0) return true

  if (type === 'ALL') {
    return allResults.every(Boolean)
  } else if (type === 'ANY') {
    return allResults.some(Boolean)
  } else if (type === 'NONE') {
    return !allResults.some(Boolean)
  }
  return false
}

/**
 * Evaluates whether an identity belongs to a segment.
 */
export function identityInSegment(segment, identity) {
  if (!segment.rules || segment.rules.length === 0) return false
  // Flagsmith root rules evaluate as ALL by default
  return segment.rules.every((group) => evaluateRuleGroup(group, identity, segment.id))
}

/**
 * Evaluates a feature for an identity given the environment state and segment overrides.
 *
 * @param {Object} feature - Feature definition
 * @param {Object} envState - Environment default state { enabled: boolean, value: any }
 * @param {Array} segmentOverrides - Array of { segment: Object, enabled: boolean, value: any, priority: number }
 * @param {Object} identity - The user identity with traits
 * @returns {Object} { enabled: boolean, value: any, reason: string, matchedSegment: Object|null }
 */
export function evaluateFeature(feature, envState, segmentOverrides = [], identity) {
  // Sort segment overrides by priority (lowest number = highest precedence in Flagsmith)
  const sortedOverrides = [...segmentOverrides].sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))

  for (const override of sortedOverrides) {
    if (override.segment && identityInSegment(override.segment, identity)) {
      return {
        enabled: override.enabled,
        value: override.value ?? null,
        reason: `Segment override: "${override.segment.name}" (priority ${override.segment.priority ?? 0})`,
        matchedSegment: override.segment,
        ruleType: 'SEGMENT_OVERRIDE',
      }
    }
  }

  return {
    enabled: envState ? envState.enabled : Boolean(feature.default_enabled),
    value: envState ? envState.value : null,
    reason: 'Environment default',
    matchedSegment: null,
    ruleType: 'ENVIRONMENT_DEFAULT',
  }
}
