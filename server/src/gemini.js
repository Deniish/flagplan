// Gemini Agent for FlagPlan (Track 02: AI Agents & Feature Flags)
// Uses the official @google/genai SDK (Interactions API) with Gemini 3.5 Flash-Lite.
// Reads GEMINI_API_KEY strictly from server environment (.env); never exposed to client.
// Gracefully falls back to heuristic engine if GEMINI_API_KEY is missing or request fails.
import { GoogleGenAI } from '@google/genai'

const MODEL = 'gemini-3.5-flash-lite'

let cachedClient = null
let cachedKey = null

function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey })
    cachedKey = apiKey
  }
  return cachedClient
}

async function callGeminiStructured(input, schema) {
  const ai = getGenAIClient()
  if (!ai) return null

  try {
    const response = await ai.interactions.create({
      model: MODEL,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    })

    const text = response?.output_text
    return text ? JSON.parse(text) : null
  } catch (err) {
    console.warn('Gemini call failed, using heuristic fallback:', err.message)
    return null
  }
}

export async function assessRiskAndPlan({
  featureName,
  envName,
  diffSummary,
  segmentImpact,
  proposedChange,
}) {
  const prompt = `
You are FlagPlan AI, an autonomous Release Safety Agent reviewing a proposed feature flag rollout in Flagsmith.
Assess the blast radius, identify operational risks, and recommend a safe, phased rollout strategy.

CONTEXT:
- Feature Flag: "${featureName}"
- Target Environment: "${envName}"
- Proposed Change: ${JSON.stringify(proposedChange)}
- Total Population: ${diffSummary.totalUsers} users
- Total Users Affected: ${diffSummary.totalAffected} (${diffSummary.overallPercentage}%)
- Users Turning ON: ${diffSummary.turnedOnCount}
- Users Turning OFF (Regressions): ${diffSummary.turnedOffCount}
- Segment Breakdown:
${segmentImpact.map((s) => `  * ${s.name}: ${s.affected} of ${s.totalUsers} affected (${s.percentage}%)`).join('\n')}
`

  const schema = {
    type: 'object',
    properties: {
      riskLevel: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
      riskScore: { type: 'integer' },
      verdictTitle: { type: 'string' },
      executiveVerdict: { type: 'string' },
      hazards: { type: 'array', items: { type: 'string' } },
      recommendedPhases: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            phase: { type: 'integer' },
            target: { type: 'string' },
            duration: { type: 'string' },
            metric: { type: 'string' },
          },
          required: ['phase', 'target', 'duration', 'metric'],
        },
      },
      agentRecommendation: { type: 'string', enum: ['APPROVE', 'HOLD_FOR_REVIEW', 'REJECT'] },
      safeModeReason: { type: 'string' },
    },
    required: [
      'riskLevel',
      'riskScore',
      'verdictTitle',
      'executiveVerdict',
      'hazards',
      'recommendedPhases',
      'agentRecommendation',
      'safeModeReason',
    ],
  }

  const parsed = await callGeminiStructured(prompt, schema)
  return (
    parsed ||
    generateHeuristicVerdict({ featureName, diffSummary, segmentImpact, proposedChange })
  )
}

/**
 * FlagTrace: Explains why a user sees their current flag value.
 */
export async function explainFlagTrace({ user, feature, evaluation }) {
  const prompt = `
Explain in 2 clear, concise sentences why this user received this feature flag value for support / QA debugging.
User: ${user.name} (${user.id})
Traits: ${JSON.stringify(user.traits)}
Feature: ${feature.name}
Evaluated State: ${evaluation.enabled ? 'ENABLED (ON)' : 'DISABLED (OFF)'}
Decision Reason: ${evaluation.reason}
Rule Type: ${evaluation.ruleType}
Matched Segment: ${evaluation.matchedSegment ? evaluation.matchedSegment.name : 'None'}
`

  const schema = {
    type: 'object',
    properties: {
      explanation: { type: 'string' },
      ruleChain: { type: 'array', items: { type: 'string' } },
    },
    required: ['explanation', 'ruleChain'],
  }

  const parsed = await callGeminiStructured(prompt, schema)
  if (parsed) return parsed

  return {
    explanation: `${user.name} has this feature ${evaluation.enabled ? 'enabled' : 'disabled'} due to: ${evaluation.reason}.`,
    ruleChain: [evaluation.reason],
  }
}

/**
 * Track 02: Turn a feature request or rollout prompt into a structured Flagsmith rollout plan.
 */
export async function parseRolloutPrompt({ prompt, features = [], segments = [] }) {
  const featureNames = features.map((f) => f.name)
  const segmentNames = segments.map((s) => s.name)

  const systemPrompt = `
You are FlagPlan Agent, an autonomous release engineering agent for Flagsmith.
Translate the user's plain-English rollout or experiment request into a concrete Flagsmith configuration.

AVAILABLE FEATURES: ${featureNames.join(', ')}
AVAILABLE SEGMENTS: ${segmentNames.join(', ')}

USER PROMPT: "${prompt}"

Set targetSegment to an empty string "" if the rollout targets all users.
`

  const schema = {
    type: 'object',
    properties: {
      targetFeature: { type: 'string' },
      proposedEnabled: { type: 'boolean' },
      targetSegment: { type: 'string' },
      rolloutPercentage: { type: 'integer' },
      agentThought: { type: 'string' },
      experimentHypothesis: { type: 'string' },
    },
    required: [
      'targetFeature',
      'proposedEnabled',
      'targetSegment',
      'rolloutPercentage',
      'agentThought',
      'experimentHypothesis',
    ],
  }

  const parsed = await callGeminiStructured(systemPrompt, schema)
  return parsed || heuristicParsePrompt({ prompt, featureNames, segmentNames })
}

function heuristicParsePrompt({ prompt, featureNames, segmentNames }) {
  const lower = prompt.toLowerCase()
  let targetFeature = featureNames[0] || 'new_checkout'
  for (const f of featureNames) {
    if (lower.includes(f.toLowerCase()) || lower.includes(f.replace(/_/g, ' '))) {
      targetFeature = f
      break
    }
  }

  let targetSegment = ''
  for (const s of segmentNames) {
    if (lower.includes(s.toLowerCase()) || lower.includes(s.replace(/_/g, ' '))) {
      targetSegment = s
      break
    }
  }

  const pctMatch = lower.match(/(\d+)\s*%/)?.[1]
  const rolloutPercentage = pctMatch ? parseInt(pctMatch, 10) : 50
  const proposedEnabled =
    !lower.includes('disable') && !lower.includes('turn off') && !lower.includes('kill')

  return {
    targetFeature,
    proposedEnabled,
    targetSegment,
    rolloutPercentage,
    agentThought: `Interpreted request to ${proposedEnabled ? 'enable' : 'disable'} flag "${targetFeature}"${targetSegment ? ` for segment "${targetSegment}"` : ' across general traffic'}.`,
    experimentHypothesis: `Phased rollout targeting ${rolloutPercentage}% to balance adoption with operational risk.`,
  }
}

function generateHeuristicVerdict({ featureName, diffSummary, segmentImpact }) {
  const pct = diffSummary.overallPercentage
  const paying = segmentImpact.find((s) => s.name === 'paying_customers')
  const eu = segmentImpact.find((s) => s.name === 'eu_users')

  let riskLevel = diffSummary.riskLevel || 'LOW'
  let riskScore = Math.min(100, Math.max(10, pct))
  if (paying && paying.percentage > 30) riskScore = Math.max(riskScore, 75)
  if (diffSummary.turnedOffCount > 50) riskScore = Math.max(riskScore, 85)

  if (riskScore >= 75) riskLevel = 'HIGH'
  else if (riskScore >= 40) riskLevel = 'MEDIUM'
  else riskLevel = 'LOW'

  const hazards = []
  if (pct >= 50) {
    hazards.push(`High blast radius: ${pct}% of total population affected simultaneously.`)
  }
  if (paying && paying.percentage > 20) {
    hazards.push(`Financial impact: ${paying.percentage}% of paying customers touched.`)
  }
  if (diffSummary.turnedOffCount > 0) {
    hazards.push(`Potential regression: ${diffSummary.turnedOffCount} users lose feature access.`)
  }
  if (eu && eu.percentage > 30) {
    hazards.push('EU regional concentration: check GDPR and peak timezone constraints.')
  }
  if (hazards.length === 0) {
    hazards.push('Low blast radius change with minor operational footprint.')
  }

  return {
    riskLevel,
    riskScore,
    verdictTitle: `${riskLevel} Risk: ${pct}% Population Blast Radius`,
    executiveVerdict: `This proposed change to "${featureName}" will affect ${diffSummary.totalAffected} users (${pct}% of the simulated base). ${paying && paying.percentage > 25 ? `Caution: ${paying.percentage}% of paying subscribers are directly impacted.` : 'Impact is predominantly distributed across non-critical cohorts.'}`,
    hazards,
    recommendedPhases: [
      {
        phase: 1,
        target: '10% Beta Testers',
        duration: '24 hours',
        metric: 'Telemetry error rate < 0.05%',
      },
      {
        phase: 2,
        target: '25% General Traffic',
        duration: '48 hours',
        metric: 'Zero support ticket spikes',
      },
      {
        phase: 3,
        target: '100% Full Rollout',
        duration: 'Standard',
        metric: 'All traffic migrated',
      },
    ],
    agentRecommendation: riskLevel === 'HIGH' ? 'HOLD_FOR_REVIEW' : 'APPROVE',
    safeModeReason:
      riskLevel === 'HIGH'
        ? 'High blast radius on paying tiers requires mandatory human sign-off before modifying Flagsmith.'
        : 'Safe Mode enabled: Review diff visualization before applying to live Flagsmith.',
  }
}
