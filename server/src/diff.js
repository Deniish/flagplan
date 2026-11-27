import { evaluateFeature, getHashedPercentage, identityInSegment } from './evaluator.js'

/**
 * Computes the blast-radius simulation diff between current state and proposed state.
 */
export function computeSimulationDiff({
  feature,
  currentEnvState,
  currentOverrides = [],
  proposedEnvState,
  proposedOverrides = [],
  rolloutPercentage = 100,
  segments = [],
  population = [],
}) {
  const users = []
  let turnedOnCount = 0
  let turnedOffCount = 0
  let valueChangedCount = 0
  let unchangedCount = 0

  // Segment counters
  const segmentStats = {}
  for (const seg of segments) {
    segmentStats[seg.id] = {
      id: seg.id,
      name: seg.name,
      description: seg.description,
      totalUsers: 0,
      turnedOn: 0,
      turnedOff: 0,
      valueChanged: 0,
    }
  }

  // Pre-calculate segment memberships for fast lookup
  const userSegmentMap = new Map()
  for (const user of population) {
    const userSegments = []
    for (const seg of segments) {
      if (identityInSegment(seg, user)) {
        userSegments.push(seg)
        if (segmentStats[seg.id]) {
          segmentStats[seg.id].totalUsers++
        }
      }
    }
    userSegmentMap.set(user.id, userSegments)
  }

  // Evaluate each user
  for (const user of population) {
    const current = evaluateFeature(feature, currentEnvState, currentOverrides, user)
    let proposed = evaluateFeature(feature, proposedEnvState, proposedOverrides, user)

    // Apply staged rollout percentage bucket deterministically when proposed is enabled
    if (proposed.enabled && rolloutPercentage < 100) {
      const bucket = getHashedPercentage(user.id, feature.name)
      if (bucket > rolloutPercentage) {
        proposed = {
          ...proposed,
          enabled: false,
          reason: `Excluded by ${rolloutPercentage}% staged rollout (bucket ${bucket}%)`,
        }
      } else {
        proposed = {
          ...proposed,
          reason: `${proposed.reason} (included in ${rolloutPercentage}% rollout)`,
        }
      }
    }

    let status = 'unchanged'
    if (!current.enabled && proposed.enabled) {
      status = 'turned_on'
      turnedOnCount++
    } else if (current.enabled && !proposed.enabled) {
      status = 'turned_off'
      turnedOffCount++
    } else if (current.value !== proposed.value) {
      status = 'value_changed'
      valueChangedCount++
    } else {
      unchangedCount++
    }

    // Update segment stats for affected users
    const matchedSegs = userSegmentMap.get(user.id) || []
    for (const seg of matchedSegs) {
      if (status === 'turned_on') segmentStats[seg.id].turnedOn++
      if (status === 'turned_off') segmentStats[seg.id].turnedOff++
      if (status === 'value_changed') segmentStats[seg.id].valueChanged++
    }

    users.push({
      id: user.id,
      name: user.name,
      email: user.email,
      traits: user.traits,
      segments: matchedSegs.map((s) => s.name),
      current: {
        enabled: current.enabled,
        value: current.value,
        reason: current.reason,
      },
      proposed: {
        enabled: proposed.enabled,
        value: proposed.value,
        reason: proposed.reason,
      },
      status, // 'turned_on' | 'turned_off' | 'value_changed' | 'unchanged'
    })
  }

  // Compute percentage impact for segments
  const segmentImpact = Object.values(segmentStats).map((stat) => {
    const affected = stat.turnedOn + stat.turnedOff + stat.valueChanged
    const percentage = stat.totalUsers > 0 ? Math.round((affected / stat.totalUsers) * 100) : 0
    return {
      ...stat,
      affected,
      percentage,
    }
  })

  // Rule-based preliminary risk signals
  const totalUsers = population.length
  const totalAffected = turnedOnCount + turnedOffCount + valueChangedCount
  const overallPercentage = totalUsers > 0 ? Math.round((totalAffected / totalUsers) * 100) : 0

  const riskSignals = []
  let riskLevel = 'LOW'

  const payingImpact = segmentImpact.find((s) => s.name === 'paying_customers')
  const euImpact = segmentImpact.find((s) => s.name === 'eu_users')

  if (overallPercentage >= 80) {
    riskSignals.push({
      level: 'HIGH',
      message: `Massive blast radius: ${overallPercentage}% of all users affected in a single rollout.`,
    })
    riskLevel = 'HIGH'
  } else if (overallPercentage >= 35) {
    riskSignals.push({
      level: 'MEDIUM',
      message: `Significant blast radius: ${overallPercentage}% (${totalAffected} users) affected.`,
    })
    if (riskLevel !== 'HIGH') riskLevel = 'MEDIUM'
  }

  if (payingImpact && payingImpact.percentage > 30) {
    riskSignals.push({
      level: 'HIGH',
      message: `High financial risk: ${payingImpact.percentage}% (${payingImpact.affected} paying accounts) impacted.`,
    })
    riskLevel = 'HIGH'
  }

  if (euImpact && euImpact.percentage > 40) {
    riskSignals.push({
      level: 'MEDIUM',
      message: `High regional concentration: ${euImpact.percentage}% of EU users impacted.`,
    })
    if (riskLevel !== 'HIGH') riskLevel = 'MEDIUM'
  }

  if (turnedOffCount > 100) {
    riskSignals.push({
      level: 'HIGH',
      message: `Regression risk: ${turnedOffCount} users are losing access to this feature.`,
    })
    riskLevel = 'HIGH'
  }

  if (riskSignals.length === 0) {
    riskSignals.push({
      level: 'LOW',
      message: `Low impact change affecting ${totalAffected} of ${totalUsers} users (${overallPercentage}%).`,
    })
  }

  return {
    summary: {
      totalUsers,
      totalAffected,
      overallPercentage,
      turnedOnCount,
      turnedOffCount,
      valueChangedCount,
      unchangedCount,
      riskLevel,
      riskSignals,
    },
    segmentImpact,
    users,
  }
}
