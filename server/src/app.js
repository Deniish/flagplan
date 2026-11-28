import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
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
import {
  OverviewQuerySchema,
  IdentitiesQuerySchema,
  AgentPromptBodySchema,
  SimulateBodySchema,
  AiReviewBodySchema,
  TraceBodySchema,
  TraceExplainBodySchema,
  ProposalCreateBodySchema,
  ProposalIdParamSchema,
  EmptyBodySchema,
} from './schemas.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist')

function validateZod(schema, source = 'body') {
  return (req, res, next) => {
    const target = source === 'query' ? req.query : source === 'params' ? req.params : req.body
    const parsed = schema.safeParse(target)
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid request parameters.',
        requestId: req.id,
      })
    }
    req.validated = req.validated || {}
    req.validated[source] = parsed.data
    next()
  }
}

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
  return null
}

function requireWriteEnabled(req, res, next) {
  if (process.env.DEMO_MODE === 'true') {
    return res.status(403).json({
      error: 'Demo mode is read-only. Write operations are disabled.',
      requestId: req.id,
    })
  }
  next()
}

export function createApp({
  proposalStore = createProposalStore(),
  clientDist = DEFAULT_CLIENT_DIST,
  generalRateLimitMax = 360,
  aiRateLimitMax = 10,
} = {}) {
  const app = express()
  app.disable('x-powered-by')

  app.use((req, res, next) => {
    req.id = crypto.randomUUID()
    res.setHeader('X-Request-Id', req.id)
    next()
  })

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", 'https://fonts.googleapis.com'],
          styleSrcAttr: ["'unsafe-inline'"],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
        },
      },
    }),
  )

  app.use(express.json({ limit: '50kb' }))

  const generalLimiter = rateLimit({
    windowMs: 60_000,
    max: generalRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    message: { error: 'Too many requests, please try again shortly.' },
  })

  const aiLimiter = rateLimit({
    windowMs: 60_000,
    max: aiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI rate limit reached. Please wait a minute before retrying.' },
  })

  app.use('/api', generalLimiter)

  async function computeServerSimulation({
    envApiKey,
    featureId,
    proposedEnabled,
    segmentId,
    rolloutPercentage,
    forceRefresh = false,
  }) {
    const fullData = await getFullProjectData(forceRefresh)
    const env = fullData.environments.find((e) => e.api_key === envApiKey)
    const feature = fullData.features.find((f) => f.id === Number(featureId))
    if (!env || !feature) {
      const err = new Error('Environment or feature not found.')
      err.statusCode = 404
      throw err
    }

    let targetSegment = null
    if (segmentId != null) {
      targetSegment = fullData.segments.find((s) => s.id === Number(segmentId))
      if (!targetSegment) {
        const err = new Error('Target segment not found.')
        err.statusCode = 404
        throw err
      }
    }

    const envStates = fullData.envFeatureStates[env.api_key] || []
    const liveState = envStates.find((s) => s.feature === feature.id)
    const currentEnvState = {
      enabled: liveState ? Boolean(liveState.enabled) : false,
      value: liveState ? liveState.feature_state_value ?? null : null,
    }
    const currentOverrides = fullData.envSegmentOverrides?.[env.api_key]?.[feature.id] || []

    const proposedOverrides = [...currentOverrides]
    if (targetSegment) {
      const idx = proposedOverrides.findIndex((o) => o.segment?.id === targetSegment.id)
      const overrideObj = {
        segment: targetSegment,
        enabled: proposedEnabled,
        value: null,
        priority: 0,
      }
      if (idx >= 0) proposedOverrides[idx] = overrideObj
      else proposedOverrides.unshift(overrideObj)
    }

    const proposedEnvState = {
      enabled: targetSegment ? currentEnvState.enabled : proposedEnabled,
      value: currentEnvState.value,
    }

    const effectiveRollout = proposedEnabled ? rolloutPercentage : 0

    const diff = computeSimulationDiff({
      feature,
      currentEnvState,
      currentOverrides,
      proposedEnvState,
      proposedOverrides,
      rolloutPercentage: effectiveRollout,
      segments: fullData.segments || [],
      population: POPULATION,
    })

    return {
      fullData,
      env,
      feature,
      liveState,
      targetSegment,
      currentEnvState,
      proposedEnvState,
      proposedOverrides,
      diff,
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, demoMode: process.env.DEMO_MODE === 'true' })
  })

  app.get('/api/flagsmith/verify', async (req, res) => {
    try {
      res.json(await summarise())
    } catch (err) {
      console.error(`[${req.id}] Verify failed:`, err)
      res.status(502).json({
        error: 'Failed to connect to Flagsmith API. Check server configuration.',
        requestId: req.id,
      })
    }
  })

  app.get(
    '/api/flagsmith/overview',
    validateZod(OverviewQuerySchema, 'query'),
    async (req, res) => {
      try {
        const refresh = req.validated.query.refresh
        const forceRefresh = refresh === '1' || refresh === 'true'
        const data = await getFullProjectData(forceRefresh)
        res.json({
          ...data,
          demoMode: process.env.DEMO_MODE === 'true',
        })
      } catch (err) {
        console.error(`[${req.id}] Overview failed:`, err)
        res.status(502).json({
          error: 'Could not load project data from Flagsmith.',
          requestId: req.id,
        })
      }
    },
  )

  app.get('/api/identities', validateZod(IdentitiesQuerySchema, 'query'), (req, res) => {
    const query = (req.validated.query.q || '').toLowerCase()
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

  app.post(
    '/api/agent/prompt',
    aiLimiter,
    validateZod(AgentPromptBodySchema, 'body'),
    async (req, res) => {
      try {
        const { prompt } = req.validated.body
        const fullData = await getFullProjectData()
        const parsed = await parseRolloutPrompt({
          prompt,
          features: fullData.features,
          segments: fullData.segments,
        })
        res.json(parsed)
      } catch (err) {
        console.error(`[${req.id}] Agent prompt failed:`, err)
        const status = err.statusCode === 422 ? 422 : 500
        res.status(status).json({
          error: status === 422 ? err.message : 'Agent could not process rollout prompt.',
          requestId: req.id,
        })
      }
    },
  )

  app.post('/api/simulate', validateZod(SimulateBodySchema, 'body'), async (req, res) => {
    try {
      const { envApiKey, featureId, proposedEnabled, segmentId, rolloutPercentage } =
        req.validated.body

      const { diff } = await computeServerSimulation({
        envApiKey,
        featureId,
        proposedEnabled,
        segmentId,
        rolloutPercentage,
      })

      res.json({
        summary: diff.summary,
        segmentImpact: diff.segmentImpact,
        dots: diff.users.map((u, i) => ({
          id: u.id,
          name: u.name,
          index: i,
          status: u.status,
          plan: u.traits.plan,
          region: u.traits.region,
          current: u.current.enabled,
          proposed: u.proposed.enabled,
        })),
      })
    } catch (err) {
      console.error(`[${req.id}] Simulation failed:`, err)
      const status = err.statusCode === 404 ? 404 : 500
      res.status(status).json({
        error: status === 404 ? err.message : 'Simulation failed.',
        requestId: req.id,
      })
    }
  })

  app.post(
    '/api/ai-review',
    aiLimiter,
    validateZod(AiReviewBodySchema, 'body'),
    async (req, res) => {
      try {
        const { envApiKey, featureId, proposedEnabled, segmentId, rolloutPercentage } =
          req.validated.body

        const { env, feature, currentEnvState, proposedEnvState, proposedOverrides, diff } =
          await computeServerSimulation({
            envApiKey,
            featureId,
            proposedEnabled,
            segmentId,
            rolloutPercentage,
          })

        const aiReview = await assessRiskAndPlan({
          featureName: feature.name,
          envName: env.name,
          diffSummary: diff.summary,
          segmentImpact: diff.segmentImpact,
          proposedChange: {
            from: currentEnvState,
            to: proposedEnvState,
            rolloutPercentage,
            overridesCount: proposedOverrides.length,
          },
        })

        res.json({ aiReview, aiSource: aiReview.aiSource })
      } catch (err) {
        console.error(`[${req.id}] AI review failed:`, err)
        const status = err.statusCode === 404 ? 404 : 500
        res.status(status).json({
          error: status === 404 ? err.message : 'AI safety review failed.',
          requestId: req.id,
        })
      }
    },
  )

  app.post('/api/trace', validateZod(TraceBodySchema, 'body'), async (req, res) => {
    try {
      const { userId, featureName, envApiKey } = req.validated.body
      const user = POPULATION.find((u) => u.id === userId)
      if (!user) {
        return res.status(404).json({ error: 'Identity not found.', requestId: req.id })
      }

      const fullData = await getFullProjectData()
      const targetEnv =
        (envApiKey && fullData.environments.find((e) => e.api_key === envApiKey)) ||
        fullData.environments[0]
      if (!targetEnv) {
        return res.status(404).json({ error: 'Environment not found.', requestId: req.id })
      }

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

      const targetEval =
        (featureName && evaluations.find((e) => e.featureName === featureName)) || evaluations[0]

      res.json({
        user,
        envName: targetEnv.name,
        evaluations,
        selectedTrace: targetEval,
      })
    } catch (err) {
      console.error(`[${req.id}] Trace failed:`, err)
      res.status(502).json({
        error: 'Could not evaluate identity trace.',
        requestId: req.id,
      })
    }
  })

  app.post(
    '/api/trace/explain',
    aiLimiter,
    validateZod(TraceExplainBodySchema, 'body'),
    async (req, res) => {
      try {
        const { userId, featureName, envApiKey } = req.validated.body
        const user = POPULATION.find((u) => u.id === userId)
        if (!user) {
          return res.status(404).json({ error: 'Identity not found.', requestId: req.id })
        }

        const fullData = await getFullProjectData()
        const targetEnv =
          (envApiKey && fullData.environments.find((e) => e.api_key === envApiKey)) ||
          fullData.environments[0]
        const feat = fullData.features.find((f) => f.name === featureName)
        if (!targetEnv || !feat) {
          return res.status(404).json({ error: 'Feature or environment not found.', requestId: req.id })
        }

        const envStates = fullData.envFeatureStates[targetEnv.api_key] || []
        const state = envStates.find((s) => s.feature === feat.id)
        const envDefault = {
          enabled: state ? state.enabled : false,
          value: state ? state.feature_state_value : null,
        }
        const overrides = fullData.envSegmentOverrides?.[targetEnv.api_key]?.[feat.id] || []
        const evaluation = evaluateFeature(feat, envDefault, overrides, user)

        const aiTrace = await explainFlagTrace({
          user,
          feature: { name: feat.name },
          evaluation,
        })

        res.json({
          aiExplanation: aiTrace.explanation,
          ruleChain: aiTrace.ruleChain,
          aiSource: aiTrace.aiSource,
        })
      } catch (err) {
        console.error(`[${req.id}] Trace explain failed:`, err)
        res.status(500).json({
          error: 'Could not generate trace explanation.',
          requestId: req.id,
        })
      }
    },
  )

  app.post(
    '/api/proposals',
    requireWriteEnabled,
    validateZod(ProposalCreateBodySchema, 'body'),
    async (req, res) => {
      try {
        const { envApiKey, featureId, change } = req.validated.body
        const rejection = validateApplyableChange(change)
        if (rejection) {
          return res.status(400).json({ error: rejection, requestId: req.id })
        }
        if (change.envApiKey !== envApiKey || Number(change.featureId) !== Number(featureId)) {
          return res.status(400).json({
            error: 'Proposal envApiKey and featureId must match change.',
            requestId: req.id,
          })
        }

        const { env, feature, liveState, currentEnvState, diff } = await computeServerSimulation({
          envApiKey,
          featureId,
          proposedEnabled: change.enabled,
          segmentId: change.segmentId,
          rolloutPercentage: change.rolloutPercentage,
          forceRefresh: true,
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
        console.error(`[${req.id}] Create proposal failed:`, err)
        const status = err.statusCode === 404 ? 404 : 502
        res.status(status).json({
          error: status === 404 ? err.message : 'Failed to create proposal.',
          requestId: req.id,
        })
      }
    },
  )

  app.post(
    '/api/proposals/:id/approve',
    requireWriteEnabled,
    validateZod(ProposalIdParamSchema, 'params'),
    validateZod(EmptyBodySchema, 'body'),
    async (req, res) => {
      try {
        const pin = req.get('x-admin-pin')
        if (!verifyAdminPin(pin, process.env.ADMIN_PIN)) {
          return res.status(401).json({ error: 'Invalid or missing x-admin-pin.', requestId: req.id })
        }

        const proposal = proposalStore.getProposal(req.validated.params.id)
        if (!proposal) {
          return res.status(404).json({ error: 'Proposal not found.', requestId: req.id })
        }

        if (proposal.status !== 'PENDING') {
          return res.status(409).json({
            error: `Proposal cannot be applied (status is ${proposal.status}).`,
            requestId: req.id,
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
          return res.status(410).json({
            error: 'Proposal expired. Please re-simulate.',
            requestId: req.id,
          })
        }

        const fullData = await getFullProjectData(true)
        const env = fullData.environments.find((e) => e.api_key === proposal.envApiKey)
        if (!env) {
          return res.status(404).json({
            error: 'Target environment no longer exists.',
            requestId: req.id,
          })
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
            summary: `Conflict: ${proposal.featureName} changed externally in Flagsmith; re-simulate required`,
          })
          return res.status(409).json({
            error: 'Live state in Flagsmith changed since this proposal was created. Please re-simulate.',
            requestId: req.id,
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
        console.error(`[${req.id}] Approve proposal failed:`, err)
        res.status(502).json({
          error: 'Could not apply change to Flagsmith.',
          requestId: req.id,
        })
      }
    },
  )

  app.post(
    '/api/proposals/:id/reject',
    requireWriteEnabled,
    validateZod(ProposalIdParamSchema, 'params'),
    validateZod(EmptyBodySchema, 'body'),
    (req, res) => {
      const proposal = proposalStore.getProposal(req.validated.params.id)
      if (!proposal) return res.status(404).json({ error: 'Proposal not found.', requestId: req.id })
      if (proposal.status !== 'PENDING') {
        return res.status(409).json({
          error: `Proposal is already ${proposal.status}.`,
          requestId: req.id,
        })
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
    },
  )

  app.post(
    '/api/proposals/:id/revert',
    requireWriteEnabled,
    validateZod(ProposalIdParamSchema, 'params'),
    validateZod(EmptyBodySchema, 'body'),
    async (req, res) => {
      try {
        const pin = req.get('x-admin-pin')
        if (!verifyAdminPin(pin, process.env.ADMIN_PIN)) {
          return res.status(401).json({ error: 'Invalid or missing x-admin-pin.', requestId: req.id })
        }

        const proposal = proposalStore.getProposal(req.validated.params.id)
        if (!proposal) {
          return res.status(404).json({ error: 'Proposal not found.', requestId: req.id })
        }
        if (proposal.status !== 'APPLIED') {
          return res.status(409).json({
            error: `Only APPLIED proposals can be reverted (status is ${proposal.status}).`,
            requestId: req.id,
          })
        }

        const fullData = await getFullProjectData(true)
        const env = fullData.environments.find((e) => e.api_key === proposal.envApiKey)
        if (!env) {
          return res.status(404).json({ error: 'Target environment not found.', requestId: req.id })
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
        console.error(`[${req.id}] Revert proposal failed:`, err)
        res.status(502).json({
          error: 'Could not revert flag in Flagsmith.',
          requestId: req.id,
        })
      }
    },
  )

  app.get('/api/activity', (_req, res) => {
    res.json({ events: proposalStore.getActivity() })
  })

  // Unmatched API routes return JSON 404 (prevents falling through to SPA HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API route not found.', requestId: req.id })
  })

  app.use(express.static(clientDist))

  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(clientDist, 'index.html'))
    }
    next()
  })

  // Safe global error handler (handles 413 payload too large, invalid JSON, etc. without leaks)
  app.use((err, req, res, _next) => {
    console.error(`[${req.id}] Unhandled error:`, err)
    if (err.type === 'entity.too.large' || err.status === 413) {
      return res.status(413).json({ error: 'Request payload too large.', requestId: req.id })
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON body.', requestId: req.id })
    }
    res.status(500).json({ error: 'Internal server error.', requestId: req.id })
  })

  return app
}
