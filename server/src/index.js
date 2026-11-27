import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  summarise,
  getFullProjectData,
  updateFeatureState,
} from './flagsmith.js'
import { POPULATION } from './population.js'
import { computeSimulationDiff } from './diff.js'
import { evaluateFeature } from './evaluator.js'
import { assessRiskAndPlan, explainFlagTrace, parseRolloutPrompt } from './gemini.js'
import { createProposalStore, verifyAdminPin } from './proposals.js'

const proposalStore = createProposalStore()

const app = express()
app.use(express.json())

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.get('/api/flagsmith/verify', async (_req, res) => {
  try {
    res.json(await summarise())
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

// Full project data: environments, features, segments, and current states
app.get('/api/flagsmith/overview', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true'
    const data = await getFullProjectData(forceRefresh)
    res.json(data)
  } catch (err) {
    res.status(502).json({ error: err.message })
  }
})

// Synthetic population list (with optional query filter)
app.get('/api/identities', (req, res) => {
  const query = (req.query.q || '').toLowerCase()
  if (!query) {
    return res.json({ total: POPULATION.length, identities: POPULATION.slice(0, 100) })
  }
  const filtered = POPULATION.filter(
    (u) =>
      u.id.toLowerCase().includes(query) ||
      u.name.toLowerCase().includes(query) ||
      u.traits.region.toLowerCase().includes(query) ||
      u.traits.plan.toLowerCase().includes(query),
  )
  res.json({ total: filtered.length, identities: filtered.slice(0, 100) })
})

// Track 02: Turn a feature request or prompt into a flagged rollout plan
app.post('/api/agent/prompt', async (req, res) => {
  try {
    const { prompt } = req.body
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' })

    const fullData = await getFullProjectData()
    const parsed = await parseRolloutPrompt({
      prompt,
      features: fullData.features,
      segments: fullData.segments,
    })

    res.json(parsed)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Blast-radius simulator (Pure fast computation from cached project snapshot)
app.post('/api/simulate', async (req, res) => {
  try {
    const {
      envApiKey,
      featureId,
      feature: reqFeature,
      currentEnvState: reqCurrentEnvState,
      currentOverrides: reqCurrentOverrides,
      proposedEnvState,
      proposedOverrides = [],
      rolloutPercentage = 100,
      segments: reqSegments,
    } = req.body

    const resolvedFeatureId = Number(featureId ?? reqFeature?.id)
    const fullData = await getFullProjectData()
    const feature =
      fullData.features.find((f) => f.id === resolvedFeatureId) || reqFeature

    if (!feature) {
      return res.status(400).json({ error: 'Valid featureId or feature is required' })
    }

    const targetEnv =
      fullData.environments.find((e) => e.api_key === envApiKey) || fullData.environments[0]
    const envStates = fullData.envFeatureStates[targetEnv?.api_key] || []
    const liveState = envStates.find((s) => s.feature === feature.id)

    const currentEnvState = liveState
      ? { enabled: liveState.enabled, value: liveState.feature_state_value }
      : reqCurrentEnvState || { enabled: false, value: null }

    const currentOverrides =
      fullData.envSegmentOverrides?.[targetEnv?.api_key]?.[feature.id] ||
      reqCurrentOverrides ||
      []

    // Merge any proposed segment override with existing live overrides
    const mergedProposedOverrides = [...currentOverrides]
    for (const po of proposedOverrides) {
      const idx = mergedProposedOverrides.findIndex((c) => c.segment?.id === po.segment?.id)
      if (idx >= 0) mergedProposedOverrides[idx] = po
      else mergedProposedOverrides.unshift(po)
    }

    const segments = fullData.segments || reqSegments || []

    const diff = computeSimulationDiff({
      feature,
      currentEnvState,
      currentOverrides,
      proposedEnvState: proposedEnvState || { enabled: false, value: null },
      proposedOverrides: mergedProposedOverrides,
      rolloutPercentage,
      segments,
      population: POPULATION,
    })

    res.json({
      summary: diff.summary,
      segmentImpact: diff.segmentImpact,
      // Return 1,200 compact dots for high-performance canvas rendering
      dots: diff.users.map((u, i) => ({
        id: u.id,
        name: u.name,
        index: i,
        status: u.status, // 'turned_on' | 'turned_off' | 'value_changed' | 'unchanged'
        plan: u.traits.plan,
        region: u.traits.region,
        current: u.current.enabled,
        proposed: u.proposed.enabled,
      })),
    })
  } catch (err) {
    console.error('Simulation error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Asynchronous Gemini Safety Review (runs independently so dot matrix stays instant)
app.post('/api/ai-review', async (req, res) => {
  try {
    const { featureName, envName = 'Production', summary, segmentImpact, proposedChange } = req.body
    if (!featureName || !summary) {
      return res.status(400).json({ error: 'featureName and summary are required' })
    }

    const aiReview = await assessRiskAndPlan({
      featureName,
      envName,
      diffSummary: summary,
      segmentImpact: segmentImpact || [],
      proposedChange: proposedChange || {},
    })

    res.json({ aiReview })
  } catch (err) {
    console.error('AI review error:', err)
    res.status(500).json({ error: err.message })
  }
})

// FlagTrace: Fast local evaluation across all flags for a user (uses cached project data)
app.post('/api/trace', async (req, res) => {
  try {
    const { userId, featureName, envApiKey } = req.body
    const user = POPULATION.find((u) => u.id === userId) || POPULATION[0]

    const fullData = await getFullProjectData()
    const targetEnv =
      fullData.environments.find((e) => e.api_key === envApiKey) || fullData.environments[0]
    const envStates = fullData.envFeatureStates[targetEnv.api_key] || []

    const evaluations = []

    for (const feat of fullData.features) {
      const state = envStates.find((s) => s.feature === feat.id)
      const envDefault = {
        enabled: state ? state.enabled : false,
        value: state ? state.feature_state_value : null,
      }
      const overrides = fullData.envSegmentOverrides?.[targetEnv.api_key]?.[feat.id] || []

      const evaluation = evaluateFeature(feat, envDefault, overrides, user)
      evaluations.push({
        featureId: feat.id,
        featureName: feat.name,
        description: feat.description,
        ...evaluation,
      })
    }

    const targetEval = evaluations.find((e) => e.featureName === featureName) || evaluations[0]

    res.json({
      user,
      envName: targetEnv.name,
      evaluations,
      selectedTrace: targetEval,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// FlagTrace: Asynchronous Gemini explanation for selected flag & identity
app.post('/api/trace/explain', async (req, res) => {
  try {
    const { user, featureName, evaluation } = req.body
    if (!user || !evaluation) {
      return res.status(400).json({ error: 'user and evaluation are required' })
    }

    const aiTrace = await explainFlagTrace({
      user,
      feature: { name: featureName || evaluation.featureName },
      evaluation,
    })

    res.json({
      aiExplanation: aiTrace.explanation,
      ruleChain: aiTrace.ruleChain,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

function validateApplyableChange(change) {
  if (!change || typeof change !== 'object') {
    return 'A structured Change object is required.'
  }
  if (change.type !== 'ENV_DEFAULT' || change.segmentId != null) {
    return 'Segment overrides are preview-only for now.'
  }
  if (change.rolloutPercentage !== 100) {
    return 'Partial rollouts are preview-only for now.'
  }
  if (typeof change.enabled !== 'boolean') {
    return 'change.enabled must be a boolean.'
  }
  if (!change.envApiKey || !change.featureId) {
    return 'change.envApiKey and change.featureId are required.'
  }
  return null
}

// Step 3: Create a server-side proposal (loads live state itself, never trusts client state)
app.post('/api/proposals', async (req, res) => {
  try {
    const { envApiKey, featureId, change } = req.body
    const rejection = validateApplyableChange(change)
    if (rejection) {
      return res.status(400).json({ error: rejection })
    }
    if (change.envApiKey !== envApiKey || Number(change.featureId) !== Number(featureId)) {
      return res.status(400).json({ error: 'Proposal envApiKey and featureId must match change.' })
    }

    const fullData = await getFullProjectData(true)
    const env = fullData.environments.find((e) => e.api_key === envApiKey)
    const feature = fullData.features.find((f) => f.id === Number(featureId))
    if (!env || !feature) {
      return res.status(404).json({ error: 'Environment or feature not found in Flagsmith.' })
    }

    const envStates = fullData.envFeatureStates[env.api_key] || []
    const liveState = envStates.find((s) => s.feature === feature.id)
    const currentEnvState = {
      enabled: liveState ? Boolean(liveState.enabled) : false,
      value: liveState ? liveState.feature_state_value : null,
    }
    const currentOverrides = fullData.envSegmentOverrides?.[env.api_key]?.[feature.id] || []

    const diff = computeSimulationDiff({
      feature,
      currentEnvState,
      currentOverrides,
      proposedEnvState: { enabled: change.enabled, value: currentEnvState.value },
      proposedOverrides: currentOverrides,
      rolloutPercentage: change.rolloutPercentage,
      segments: fullData.segments || [],
      population: POPULATION,
    })

    const proposal = proposalStore.createProposal({
      envApiKey: env.api_key,
      envName: env.name,
      featureId: feature.id,
      featureName: feature.name,
      change,
      previousState: {
        enabled: currentEnvState.enabled,
        value: currentEnvState.value,
        featureStateId: liveState?.id ?? null,
      },
      simulationSummary: diff.summary,
    })

    res.status(201).json({ proposal })
  } catch (err) {
    console.error('Create proposal error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Step 3: Approve & apply a stored proposal (uses stored change only, enforces PIN, expiry & 409 conflict check)
app.post('/api/proposals/:id/approve', async (req, res) => {
  try {
    const pin = req.get('x-admin-pin')
    if (!verifyAdminPin(pin, process.env.ADMIN_PIN)) {
      return res.status(401).json({ error: 'Invalid or missing x-admin-pin.' })
    }

    const proposal = proposalStore.getProposal(req.params.id)
    if (!proposal) {
      return res.status(404).json({ error: 'Proposal not found.' })
    }

    if (proposal.status !== 'PENDING') {
      return res.status(409).json({
        error: `Proposal cannot be applied (status is ${proposal.status}).`,
      })
    }

    if (Date.now() > proposal.expiresAt) {
      proposal.status = 'EXPIRED'
      proposalStore.appendAuditEvent({
        eventType: 'expired',
        proposalId: proposal.id,
        featureId: proposal.featureId,
        featureName: proposal.featureName,
        envApiKey: proposal.envApiKey,
        envName: proposal.envName,
        summary: `Proposal expired before approval for ${proposal.featureName}`,
      })
      return res.status(410).json({ error: 'Proposal expired. Please create a new simulation.' })
    }

    // Re-fetch live state to detect external changes before applying
    const fullData = await getFullProjectData(true)
    const env = fullData.environments.find((e) => e.api_key === proposal.envApiKey)
    if (!env) {
      return res.status(404).json({ error: 'Target environment no longer exists.' })
    }
    const envStates = fullData.envFeatureStates[env.api_key] || []
    const liveState = envStates.find((s) => s.feature === proposal.featureId)
    const liveEnabled = liveState ? Boolean(liveState.enabled) : false
    const liveValue = liveState ? liveState.feature_state_value ?? null : null

    if (
      liveEnabled !== proposal.previousState.enabled ||
      JSON.stringify(liveValue) !== JSON.stringify(proposal.previousState.value ?? null)
    ) {
      proposal.status = 'REJECTED'
      proposalStore.appendAuditEvent({
        eventType: 'rejected',
        proposalId: proposal.id,
        featureId: proposal.featureId,
        featureName: proposal.featureName,
        envApiKey: proposal.envApiKey,
        envName: proposal.envName,
        summary: `Conflict: ${proposal.featureName} changed externally in Flagsmith; please re-simulate`,
      })
      return res.status(409).json({
        error: 'Live state in Flagsmith changed since this proposal was created. Please re-simulate.',
      })
    }

    proposalStore.appendAuditEvent({
      eventType: 'approved',
      proposalId: proposal.id,
      featureId: proposal.featureId,
      featureName: proposal.featureName,
      envApiKey: proposal.envApiKey,
      envName: proposal.envName,
      summary: `Human sign-off approved for ${proposal.featureName} in ${proposal.envName}`,
    })

    const result = await updateFeatureState({
      env,
      featureId: proposal.featureId,
      featureStateId: liveState?.id ?? proposal.previousState.featureStateId,
      enabled: proposal.change.enabled,
    })

    proposal.status = 'APPLIED'
    proposal.appliedAt = new Date().toISOString()
    proposal.applyResult = result

    proposalStore.appendAuditEvent({
      eventType: 'applied',
      proposalId: proposal.id,
      featureId: proposal.featureId,
      featureName: proposal.featureName,
      envApiKey: proposal.envApiKey,
      envName: proposal.envName,
      summary: `Applied ${proposal.change.enabled ? 'ENABLED' : 'DISABLED'} to ${proposal.featureName} in ${proposal.envName}`,
    })

    res.json({
      ok: true,
      message: 'Proposal approved and applied to Flagsmith.',
      appliedAt: proposal.appliedAt,
      proposal,
      result,
    })
  } catch (err) {
    console.error('Approve proposal error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Step 3: Reject a pending proposal explicitly
app.post('/api/proposals/:id/reject', (req, res) => {
  const proposal = proposalStore.getProposal(req.params.id)
  if (!proposal) return res.status(404).json({ error: 'Proposal not found.' })
  if (proposal.status !== 'PENDING') {
    return res.status(409).json({ error: `Proposal is already ${proposal.status}.` })
  }
  proposal.status = 'REJECTED'
  proposalStore.appendAuditEvent({
    eventType: 'rejected',
    proposalId: proposal.id,
    featureId: proposal.featureId,
    featureName: proposal.featureName,
    envApiKey: proposal.envApiKey,
    envName: proposal.envName,
    summary: `Proposal rejected by reviewer for ${proposal.featureName}`,
  })
  res.json({ ok: true, proposal })
})

// Step 3: Revert an applied proposal back to previousState
app.post('/api/proposals/:id/revert', async (req, res) => {
  try {
    const pin = req.get('x-admin-pin')
    if (!verifyAdminPin(pin, process.env.ADMIN_PIN)) {
      return res.status(401).json({ error: 'Invalid or missing x-admin-pin.' })
    }

    const proposal = proposalStore.getProposal(req.params.id)
    if (!proposal) {
      return res.status(404).json({ error: 'Proposal not found.' })
    }
    if (proposal.status !== 'APPLIED') {
      return res.status(409).json({
        error: `Only APPLIED proposals can be reverted (status is ${proposal.status}).`,
      })
    }

    const fullData = await getFullProjectData(true)
    const env = fullData.environments.find((e) => e.api_key === proposal.envApiKey)
    if (!env) {
      return res.status(404).json({ error: 'Target environment not found.' })
    }
    const envStates = fullData.envFeatureStates[env.api_key] || []
    const liveState = envStates.find((s) => s.feature === proposal.featureId)

    const result = await updateFeatureState({
      env,
      featureId: proposal.featureId,
      featureStateId: liveState?.id ?? proposal.previousState.featureStateId,
      enabled: proposal.previousState.enabled,
    })

    proposal.status = 'REVERTED'
    proposal.revertedAt = new Date().toISOString()

    proposalStore.appendAuditEvent({
      eventType: 'reverted',
      proposalId: proposal.id,
      featureId: proposal.featureId,
      featureName: proposal.featureName,
      envApiKey: proposal.envApiKey,
      envName: proposal.envName,
      summary: `Reverted ${proposal.featureName} in ${proposal.envName} back to ${proposal.previousState.enabled ? 'ENABLED' : 'DISABLED'}`,
    })

    res.json({
      ok: true,
      message: 'Reverted flag to previous state.',
      revertedAt: proposal.revertedAt,
      proposal,
      result,
    })
  } catch (err) {
    console.error('Revert proposal error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Step 3: Activity / audit log feed
app.get('/api/activity', (_req, res) => {
  res.json({ events: proposalStore.getActivity() })
})

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientDist = path.resolve(__dirname, '../../client/dist')
app.use(express.static(clientDist))

app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(clientDist, 'index.html'))
  }
  next()
})

const port = process.env.PORT || 8787
app.listen(port, () => console.log(`FlagPlan server on http://localhost:${port}`))
