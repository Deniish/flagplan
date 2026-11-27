import crypto from 'node:crypto'

/**
 * Deterministic percentage hashing for FlagPlan simulator.
 * Maps identifier + seed into 1..100 (MD5-based; note Flagsmith's own bucketing may differ).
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
  const property = condition.property ?? condition.property_
  const { operator, value } = condition

  if (operator === 'PERCENTAGE_SPLIT') {
    const threshold = parseFloat(value)
    if (isNaN(threshold) || !identity?.id) return false
    const userPercent = getHashedPercentage(identity.id, `seg_${segmentId}`)
    return userPercent <= threshold
  }

  if (!property) return false

  const trait = identity?.traits ? identity.traits[property] : undefined

  if (operator === 'IS_SET') {
    return trait !== undefined && trait !== null && trait !== ''
  }
  if (operator === 'IS_NOT_SET') {
    return trait === undefined || trait === null || trait === ''
  }

  if (trait === undefined || trait === null) {
    return false
  }

  switch (operator) {
    case 'EQUAL':
    case '=':
      return String(trait) === String(value)
    case 'NOT_EQUAL':
    case '!=':
      return String(trait) !== String(value)
    case 'CONTAINS':
      return String(trait).includes(String(value))
    case 'NOT_CONTAINS':
      return !String(trait).includes(String(value))
    case 'GREATER_THAN':
    case '>':
      return !isNaN(Number(trait)) && !isNaN(Number(value)) && Number(trait) > Number(value)
    case 'GREATER_THAN_INCLUSIVE':
    case '>=':
      return !isNaN(Number(trait)) && !isNaN(Number(value)) && Number(trait) >= Number(value)
    case 'LESS_THAN':
    case '<':
      return !isNaN(Number(trait)) && !isNaN(Number(value)) && Number(trait) < Number(value)
    case 'LESS_THAN_INCLUSIVE':
    case '<=':
      return !isNaN(Number(trait)) && !isNaN(Number(value)) && Number(trait) <= Number(value)
    case 'IN': {
      const list = String(value)
        .split(',')
        .map((v) => v.trim())
      return list.includes(String(trait))
    }
    case 'REGEX':
      try {
        return new RegExp(String(value)).test(String(trait))
      } catch {
        return false
      }
    default:
      return false
  }
}

function reduceRuleType(type, results) {
  if (type === 'ALL') {
    return results.length === 0 || results.every(Boolean)
  }
  if (type === 'ANY') {
    return results.length > 0 && results.some(Boolean)
  }
  if (type === 'NONE') {
    return results.length === 0 || results.every((r) => !r)
  }
  return false
}

/**
 * Evaluates a rule group (which can have conditions and nested rules).
 */
export function evaluateRuleGroup(ruleGroup, identity, segmentId = '') {
  const { type = 'ALL', conditions = [], rules = [] } = ruleGroup

  const matchesConditions =
    conditions.length === 0
      ? true
      : reduceRuleType(
          type,
          conditions.map((c) => evaluateCondition(c, identity, segmentId)),
        )

  const matchesSubRules =
    rules.length === 0
      ? true
      : reduceRuleType(
          type,
          rules.map((r) => evaluateRuleGroup(r, identity, segmentId)),
        )

  return matchesConditions && matchesSubRules
}

/**
 * Evaluates whether an identity belongs to a segment.
 */
export function identityInSegment(segment, identity) {
  if (!segment.rules || segment.rules.length === 0) return false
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
  const getPriority = (o) => o.priority ?? o.segment?.priority ?? 0
  const sortedOverrides = [...segmentOverrides].sort((a, b) => getPriority(a) - getPriority(b))

  for (const override of sortedOverrides) {
    if (override.segment && identityInSegment(override.segment, identity)) {
      const priority = getPriority(override)
      return {
        enabled: override.enabled,
        value: override.value ?? null,
        reason: `Segment override: "${override.segment.name}" (priority ${priority})`,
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
