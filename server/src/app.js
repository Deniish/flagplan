import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import {
  summarise,
  getProject,
  createOrGetProject,
  getFullProjectData,
  updateFeatureState,
  buildRolloutSegmentName,
  ensureRolloutSegment,
  restoreSegment,
  deleteSegment,
  updateSegmentOverride,
  deleteSegmentOverride,
} from './flagsmith.js'
import {
  VAULT_COOKIE_NAME,
  VAULT_TTL_MS,
  VAULT_TTL_SECONDS,
  encryptVault,
  decryptVault,
  hashPin,
  verifyPinDigest,
  signSessionToken,
  verifySessionToken,
  runWithRequestContext,
  getRequestContext,
} from './cryptoVault.js'
import { POPULATION } from './population.js'
import { computeSimulationDiff } from './diff.js'
import { evaluateFeature, isFlagPlanRolloutSegment } from './evaluator.js'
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
  LoginBodySchema,
  RegisterBodySchema,
} from './schemas.js'

const SESSION_COOKIE_NAME = 'flagplan_session'

function parseCookies(cookieHeader) {
  const out = {}
  if (!cookieHeader || typeof cookieHeader !== 'string') return out
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const rawVal = part.slice(idx + 1).trim()
    if (!key) continue
    try {
      out[key] = decodeURIComponent(rawVal)
    } catch {
      out[key] = rawVal
    }
  }
  return out
}

function isHttpsRequest(req) {
  return Boolean(req?.secure || req?.headers?.['x-forwarded-proto'] === 'https')
}

function buildSessionCookie(value, maxAgeSeconds = 86_400, secure = false) {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`
}

function buildVaultCookie(value, maxAgeSeconds = VAULT_TTL_SECONDS, secure = false) {
  return `${VAULT_COOKIE_NAME}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`
}

const APP_DIR = import.meta.url ? path.dirname(fileURLToPath(import.meta.url)) : process.cwd()
const DEFAULT_CLIENT_DIST = path.resolve(APP_DIR, '../../client/dist')

function validateZod(schema, source = 'body', { exposeMessage = false } = {}) {
  return (req, res, next) => {
    const target = source === 'query' ? req.query : source === 'params' ? req.params : req.body
    const parsed = schema.safeParse(target)
    if (!parsed.success) {
      return res.status(400).json({
        error: exposeMessage
          ? parsed.error.issues?.[0]?.message || 'Invalid request parameters.'
          : 'Invalid request parameters.',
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
  if (change.type === 'SEGMENT_OVERRIDE' && change.segmentId == null) {
    return 'A target segment is required for a segment override.'
  }
  if (change.type === 'ENV_DEFAULT' && change.segmentId != null) {
    return 'Environment defaults cannot specify a target segment.'
  }
  if (change.enabled && (change.rolloutPercentage < 1 || change.rolloutPercentage > 100)) {
    return 'Rollout percentage must be between 1% and 100%.'
  }
  return null
}

function resolveProposalKind(change) {
  if (change.enabled && change.rolloutPercentage < 100) {
    return 'PARTIAL_ROLLOUT'
  }
  if (change.type === 'SEGMENT_OVERRIDE') {
    return 'SEGMENT_OVERRIDE'
  }
  return 'ENV_DEFAULT'
}

function captureLiveTargetState({ fullData, env, feature, targetSegment, change }) {
  const envStates = fullData.envFeatureStates[env.api_key] || []
  const liveState = envStates.find((s) => s.feature === feature.id)
  const defaultEnabled = liveState ? Boolean(liveState.enabled) : false
  const defaultValue = liveState ? (liveState.feature_state_value ?? null) : null
  const overrides = fullData.envSegmentOverrides?.[env.api_key]?.[feature.id] || []
  const kind = resolveProposalKind(change)

  if (kind === 'ENV_DEFAULT') {
    return {
      kind,
      enabled: defaultEnabled,
      value: defaultValue,
      featureStateId: liveState?.id ?? null,
    }
  }

  if (kind === 'SEGMENT_OVERRIDE') {
    const existing = overrides.find((o) => Number(o.segment?.id) === Number(change.segmentId)) || null
    return {
      kind,
      segmentId: Number(change.segmentId),
      segmentName: targetSegment?.name || existing?.segment?.name || null,
      existed: Boolean(existing),
      enabled: existing ? Boolean(existing.enabled) : defaultEnabled,
      value: existing ? (existing.value ?? null) : null,
      featureStateId: existing?.id ?? null,
      featureSegmentId: existing?.featureSegmentId ?? null,
    }
  }

  const rolloutSegmentName = buildRolloutSegmentName(feature.name, targetSegment?.name || null)
  const existingRolloutSeg =
    (fullData.segments || []).find((s) => s.name === rolloutSegmentName) || null
  const existingOverride = existingRolloutSeg
    ? overrides.find((o) => Number(o.segment?.id) === Number(existingRolloutSeg.id)) || null
    : null

  return {
    kind,
    targetSegmentId: targetSegment?.id ?? null,
    targetSegmentName: targetSegment?.name ?? null,
    rolloutSegmentName,
    rolloutSegmentId: existingRolloutSeg?.id ?? null,
    previousSegmentRules: existingRolloutSeg?.rules ?? null,
    previousSegmentDescription: existingRolloutSeg?.description ?? null,
    existed: Boolean(existingOverride),
    enabled: existingOverride ? Boolean(existingOverride.enabled) : defaultEnabled,
    value: existingOverride ? (existingOverride.value ?? null) : null,
    featureStateId: existingOverride?.id ?? null,
    featureSegmentId: existingOverride?.featureSegmentId ?? null,
  }
}

function hasTargetStateDrifted({ fullData, env, proposal }) {
  const prev = proposal.previousState || {}
  const kind = prev.kind || 'ENV_DEFAULT'
  const envStates = fullData.envFeatureStates[env.api_key] || []
  const liveState = envStates.find((s) => s.feature === proposal.featureId)
  const overrides = fullData.envSegmentOverrides?.[env.api_key]?.[proposal.featureId] || []

  if (kind === 'ENV_DEFAULT') {
    const liveEnabled = liveState ? Boolean(liveState.enabled) : false
    const liveValue = liveState ? (liveState.feature_state_value ?? null) : null
    return (
      liveEnabled !== Boolean(prev.enabled) ||
      JSON.stringify(liveValue) !== JSON.stringify(prev.value ?? null)
    )
  }

  if (kind === 'SEGMENT_OVERRIDE') {
    const liveOverride =
      overrides.find((o) => Number(o.segment?.id) === Number(proposal.change.segmentId)) || null
    if (Boolean(liveOverride) !== Boolean(prev.existed)) return true
    if (
      liveOverride &&
      (Boolean(liveOverride.enabled) !== Boolean(prev.enabled) ||
        JSON.stringify(liveOverride.value ?? null) !== JSON.stringify(prev.value ?? null))
    ) {
      return true
    }
    return false
  }

  const liveRolloutSeg =
    (fullData.segments || []).find((s) => s.name === prev.rolloutSegmentName) || null
  const liveOverride = liveRolloutSeg
    ? overrides.find((o) => Number(o.segment?.id) === Number(liveRolloutSeg.id)) || null
    : null
  if (Boolean(liveOverride) !== Boolean(prev.existed)) return true
  if (liveOverride && Boolean(liveOverride.enabled) !== Boolean(prev.enabled)) return true
  return false
}

function computeStatusBadgeAfter({
  fullData,
  envApiKey,
  featureId,
  defaultEnabled,
  overrideSegmentId = null,
  overrideEnabled = undefined, // boolean | null (null means removed)
  ignoreRolloutOverrides = false,
}) {
  const existingOverrides = fullData?.envSegmentOverrides?.[envApiKey]?.[featureId] || []
  const nextOverrides = existingOverrides.filter((o) => {
    if (overrideSegmentId != null && Number(o.segment?.id) === Number(overrideSegmentId)) return false
    if (ignoreRolloutOverrides && isFlagPlanRolloutSegment(o.segment)) return false
    return true
  })
  if (overrideSegmentId != null && typeof overrideEnabled === 'boolean') {
    nextOverrides.push({ segment: { id: overrideSegmentId }, enabled: overrideEnabled })
  }
  const hasDifferingOverride = nextOverrides.some(
    (o) => Boolean(o.enabled) !== Boolean(defaultEnabled),
  )
  if (hasDifferingOverride) return 'PARTIAL'
  return defaultEnabled ? 'ON' : 'OFF'
}

function getEffectiveDemoMode() {
  const ctx = getRequestContext()
  if (ctx && typeof ctx.demoMode === 'boolean') return ctx.demoMode
  return process.env.DEMO_MODE === 'true'
}

function verifyEffectiveAdminPin(providedPin) {
  const ctx = getRequestContext()
  if (ctx?.adminPinHash) {
    return verifyPinDigest(providedPin, ctx.adminPinHash)
  }
  return verifyAdminPin(providedPin, process.env.ADMIN_PIN)
}

function requireWriteEnabled(req, res, next) {
  if (getEffectiveDemoMode()) {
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
  app.set('trust proxy', true)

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
          formAction: ["'self'"],
        },
      },
    }),
  )

  app.use(express.json({ limit: '50kb' }))

  // Server Proxy context: decrypts AES-256-GCM HttpOnly vault cookie strictly in RAM per request
  app.use((req, _res, next) => {
    const cookies = parseCookies(req.headers.cookie)
    const rawVault = cookies[VAULT_COOKIE_NAME]
    const vault = rawVault ? decryptVault(rawVault) : null
    req.vault = vault
    const ctx = vault
      ? {
          flagsmithToken: vault.flagsmithToken,
          flagsmithApiUrl: vault.flagsmithApiUrl,
          projectName: vault.projectName,
          geminiKey: vault.geminiKey,
          adminPinHash: vault.adminPinHash,
          demoMode: Boolean(vault.demoMode),
          vaultExpiresAt: vault.exp,
        }
      : {}
    runWithRequestContext(ctx, () => next())
  })

  const clientIpKey = (req) =>
    req.headers['x-nf-client-connection-ip'] || req.ip || req.socket?.remoteAddress || '127.0.0.1'

  const generalLimiter = rateLimit({
    windowMs: 60_000,
    max: generalRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKey,
    validate: false,
    skip: (req) => req.path === '/health',
    message: { error: 'Too many requests, please try again shortly.' },
  })

  const aiLimiter = rateLimit({
    windowMs: 60_000,
    max: aiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKey,
    validate: false,
    message: { error: 'AI rate limit reached. Please wait a minute before retrying.' },
  })

  const activeSessions = new Set()
  let isWorkspaceLoggedOut = false

  function isSessionEndedForRequest(req) {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[SESSION_COOKIE_NAME]
    if (token === 'logged_out') return true
    if (token) return !(activeSessions.has(token) || verifySessionToken(token))
    return isWorkspaceLoggedOut
  }

  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKey,
    validate: false,
    message: { error: 'Too many login attempts, please wait a minute before retrying.' },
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

    // When planning a new rollout/toggle, ignore FlagPlan's previously materialized rollout segment
    // so changing 20% -> 50% -> OFF previews cleanly against the user's real segments.
    const proposedOverrides = currentOverrides.filter((o) => !isFlagPlanRolloutSegment(o.segment))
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

  function deriveUserRouteToken(req, { ignoreSessionEnded = false } = {}) {
    if (!ignoreSessionEnded && isSessionEndedForRequest(req)) return null
    if (req.vault?.userToken) return req.vault.userToken
    const projectName = req.vault?.projectName || process.env.FLAGSMITH_PROJECT_NAME || ''
    const apiUrl =
      req.vault?.flagsmithApiUrl ||
      process.env.FLAGSMITH_API_URL ||
      'https://api.flagsmith.com/api/v1'
    if (projectName) {
      return crypto
        .createHash('sha256')
        .update(`flagplan-route-v1:${projectName.trim().toLowerCase()}:${apiUrl.trim().toLowerCase()}`)
        .digest('hex')
        .slice(0, 12)
    }
    if (process.env.FLAGSMITH_MANAGEMENT_TOKEN) {
      return 'workspace'
    }
    return null
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, demoMode: getEffectiveDemoMode() })
  })

  app.get('/api/auth/session', (req, res) => {
    const hasVault = Boolean(req.vault)
    const vaultExpiresAt = req.vault?.exp || null
    const serverConfigured = Boolean(req.vault?.flagsmithToken || process.env.FLAGSMITH_MANAGEMENT_TOKEN)
    const baseMeta = {
      hasVault,
      vaultExpiresAt,
      vaultTtlHours: 24,
      serverConfigured,
      projectNameHint: hasVault ? req.vault.projectName : undefined,
    }

    if (isSessionEndedForRequest(req)) {
      return res.json({
        ...baseMeta,
        userToken: null,
        authenticated: false,
        explicitLogout: true,
        sessionEnded: true,
      })
    }

    const userToken = deriveUserRouteToken(req)
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[SESSION_COOKIE_NAME]
    if (token && (activeSessions.has(token) || verifySessionToken(token))) {
      return res.json({
        ...baseMeta,
        userToken,
        authenticated: true,
        explicitLogout: false,
        sessionEnded: false,
      })
    }
    return res.json({
      ...baseMeta,
      userToken,
      authenticated: true,
      implicitSession: true,
      sessionEnded: false,
    })
  })

  app.post(
    '/api/auth/register',
    authLimiter,
    validateZod(RegisterBodySchema, 'body', { exposeMessage: true }),
    async (req, res) => {
      try {
        const {
          flagsmithToken,
          flagsmithApiUrl,
          projectName,
          geminiKey,
          adminPin,
          demoMode,
          host,
          port,
          seedStarter,
        } = req.validated.body

        const cleanApiUrl = flagsmithApiUrl.replace(/\/$/, '')
        const cleanGemini = geminiKey ? geminiKey.trim() : ''
        const adminPinHash = hashPin(adminPin)

        const tempCtx = {
          flagsmithToken,
          flagsmithApiUrl: cleanApiUrl,
          projectName,
          geminiKey: cleanGemini,
          adminPinHash,
          demoMode: Boolean(demoMode),
        }

        const outcome = await runWithRequestContext(tempCtx, async () => {
          const { project, created, seeded } = await createOrGetProject({
            name: projectName,
            seedStarter: Boolean(seedStarter),
          })
          const full = await getFullProjectData(true)
          return { project, owner: full.owner || null, created, seeded }
        })

        const userToken = crypto.randomBytes(6).toString('hex')
        const vaultToken = encryptVault({
          flagsmithToken,
          flagsmithApiUrl: cleanApiUrl,
          projectName: outcome.project?.name || projectName,
          geminiKey: cleanGemini,
          adminPinHash,
          demoMode: Boolean(demoMode),
          userToken,
          host,
          port,
        })

        const sessionToken = signSessionToken(VAULT_TTL_SECONDS)
        if (activeSessions.size > 500) activeSessions.clear()
        activeSessions.add(sessionToken)
        isWorkspaceLoggedOut = false
        const secure = isHttpsRequest(req)

        res.setHeader('Set-Cookie', [
          buildVaultCookie(vaultToken, VAULT_TTL_SECONDS, secure),
          buildSessionCookie(sessionToken, VAULT_TTL_SECONDS, secure),
        ])

        return res.status(201).json({
          ok: true,
          authenticated: true,
          userToken,
          projectCreated: outcome.created,
          seeded: outcome.seeded,
          project: { id: outcome.project?.id, name: outcome.project?.name || projectName },
          owner: outcome.owner,
          ttlHours: 24,
          vaultExpiresAt: Date.now() + VAULT_TTL_MS,
          redirectTo: `/user=${userToken}/dashboard/plan`,
        })
      } catch (err) {
        console.error(`[${req.id}] Register failed:`, err.message)
        if (err.statusCode === 401 || err.statusCode === 403) {
          return res.status(401).json({
            error:
              'Flagsmith rejected this Management API Token. Check API Access permissions and try again.',
            requestId: req.id,
          })
        }
        if (err.statusCode === 400 || err.statusCode === 404) {
          return res.status(400).json({
            error: err.message || 'Could not configure Flagsmith project.',
            requestId: req.id,
          })
        }
        return res.status(502).json({
          error:
            'Could not reach Flagsmith API at that URL. Verify your Flagsmith API URL and connection.',
          requestId: req.id,
        })
      }
    },
  )

  app.post('/api/auth/login', authLimiter, validateZod(LoginBodySchema, 'body'), async (req, res) => {
    try {
      const { username, adminPin } = req.validated.body
      const ctx = getRequestContext()
      let projectName = ctx?.projectName || process.env.FLAGSMITH_PROJECT_NAME || ''
      let owner = null

      try {
        const data = await getFullProjectData(false)
        projectName = data.project?.name || projectName
        owner = data.owner || null
      } catch {
        try {
          const proj = await getProject()
          projectName = proj?.name || projectName
        } catch {
          // fallback to configured project name when Flagsmith lookup is temporarily unavailable
        }
      }

      const normalizedInput = username.trim().toLowerCase()
      const allowedCandidates = [projectName, owner?.email]
        .filter(Boolean)
        .map((val) => String(val).trim().toLowerCase())

      const usernameOk = allowedCandidates.length > 0 && allowedCandidates.includes(normalizedInput)
      const pinOk = verifyEffectiveAdminPin(adminPin)

      if (!usernameOk || !pinOk) {
        return res.status(401).json({
          error: 'Invalid Flagsmith username or Admin PIN.',
          requestId: req.id,
        })
      }

      const sessionToken = signSessionToken(VAULT_TTL_SECONDS)
      if (activeSessions.size > 500) activeSessions.clear()
      activeSessions.add(sessionToken)
      isWorkspaceLoggedOut = false
      const userToken = deriveUserRouteToken(req, { ignoreSessionEnded: true })

      res.setHeader('Set-Cookie', buildSessionCookie(sessionToken, VAULT_TTL_SECONDS, isHttpsRequest(req)))
      return res.json({
        ok: true,
        authenticated: true,
        userToken,
        projectName,
        owner,
        redirectTo: userToken ? `/user=${userToken}/dashboard/plan` : '/dashboard/plan',
      })
    } catch (err) {
      console.error(`[${req.id}] Login error:`, err)
      return res.status(500).json({ error: 'Authentication failed.', requestId: req.id })
    }
  })

  app.post('/api/auth/logout', validateZod(EmptyBodySchema, 'body'), (req, res) => {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[SESSION_COOKIE_NAME]
    if (token) activeSessions.delete(token)
    isWorkspaceLoggedOut = true
    res.setHeader('Set-Cookie', buildSessionCookie('logged_out', 604_800, isHttpsRequest(req)))
    return res.json({ ok: true, authenticated: false, sessionEnded: true, redirectTo: '/home' })
  })

  app.post('/api/auth/clear-vault', validateZod(EmptyBodySchema, 'body'), (req, res) => {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[SESSION_COOKIE_NAME]
    if (token) activeSessions.delete(token)
    isWorkspaceLoggedOut = true
    const secure = isHttpsRequest(req)
    res.setHeader('Set-Cookie', [
      buildVaultCookie('', 0, secure),
      buildSessionCookie('logged_out', 604_800, secure),
    ])
    return res.json({ ok: true, authenticated: false, sessionEnded: true, hasVault: false })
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
      if (isSessionEndedForRequest(req)) {
        return res.status(401).json({
          error: 'FlagPlan session has ended. Log in to restore access.',
          code: 'SESSION_ENDED',
          requestId: req.id,
        })
      }
      try {
        const refresh = req.validated.query.refresh
        const forceRefresh = refresh === '1' || refresh === 'true'
        const data = await getFullProjectData(forceRefresh)
        res.json({
          ...data,
          demoMode: getEffectiveDemoMode(),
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
    if (isSessionEndedForRequest(req)) {
      return res.status(401).json({
        error: 'FlagPlan session has ended. Log in to restore access.',
        code: 'SESSION_ENDED',
        requestId: req.id,
      })
    }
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
        const fullData = await getFullProjectData(true)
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
    if (isSessionEndedForRequest(req)) {
      return res.status(401).json({
        error: 'FlagPlan session has ended. Log in to restore access.',
        code: 'SESSION_ENDED',
        requestId: req.id,
      })
    }
    try {
      const { userId, featureName, envApiKey } = req.validated.body
      const user = POPULATION.find((u) => u.id === userId)
      if (!user) {
        return res.status(404).json({ error: 'Identity not found.', requestId: req.id })
      }

      const fullData = await getFullProjectData(true)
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
        if (evaluation.partialRollout && !evaluation.partialRollout.matched) {
          const sampleMatch = POPULATION.find(
            (candidate) =>
              evaluateFeature(feat, envDefault, overrides, candidate).enabled !==
              Boolean(envDefault.enabled),
          )
          if (sampleMatch) {
            evaluation.partialRollout = {
              ...evaluation.partialRollout,
              sampleIncludedUserId: sampleMatch.id,
              sampleIncludedUserName: sampleMatch.name,
            }
          }
        }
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

        const fullData = await getFullProjectData(true)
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

        const { fullData, env, feature, targetSegment, diff } = await computeServerSimulation({
          envApiKey,
          featureId,
          proposedEnabled: change.enabled,
          segmentId: change.segmentId,
          rolloutPercentage: change.rolloutPercentage,
          forceRefresh: true,
        })

        const previousState = captureLiveTargetState({
          fullData,
          env,
          feature,
          targetSegment,
          change,
        })

        const proposal = await proposalStore.createProposal({
          envApiKey: env.api_key,
          envName: env.name,
          featureId: feature.id,
          featureName: feature.name,
          change,
          previousState,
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
        if (!verifyEffectiveAdminPin(pin)) {
          return res.status(401).json({ error: 'Invalid or missing x-admin-pin.', requestId: req.id })
        }

        const proposal = await proposalStore.getProposal(req.validated.params.id)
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
          await proposalStore.saveProposal?.(proposal)
          await proposalStore.appendAuditEvent({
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

        if (hasTargetStateDrifted({ fullData, env, proposal })) {
          proposal.status = 'REJECTED'
          await proposalStore.saveProposal?.(proposal)
          await proposalStore.appendAuditEvent({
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

        const kind = proposal.previousState?.kind || resolveProposalKind(proposal.change)
        const liveDefaultEnabled = Boolean(liveState?.enabled)
        const plannedStatusBadge =
          kind === 'PARTIAL_ROLLOUT'
            ? 'PARTIAL'
            : kind === 'SEGMENT_OVERRIDE'
              ? computeStatusBadgeAfter({
                  fullData,
                  envApiKey: proposal.envApiKey,
                  featureId: proposal.featureId,
                  defaultEnabled: liveDefaultEnabled,
                  overrideSegmentId: proposal.change.segmentId,
                  overrideEnabled: proposal.change.enabled,
                })
              : computeStatusBadgeAfter({
                  fullData,
                  envApiKey: proposal.envApiKey,
                  featureId: proposal.featureId,
                  defaultEnabled: proposal.change.enabled,
                  ignoreRolloutOverrides: true,
                })

        await proposalStore.appendAuditEvent({
          eventType: 'approved',
          proposalId: proposal.id,
          featureId: proposal.featureId,
          featureName: proposal.featureName,
          envApiKey: proposal.envApiKey,
          envName: proposal.envName,
          statusBadge: plannedStatusBadge,
          summary: `Human sign-off approved for ${proposal.featureName} in ${proposal.envName}`,
        })

        let result
        let appliedSummary = `Applied ${proposal.change.enabled ? 'ON' : 'OFF'} (${plannedStatusBadge}) to ${proposal.featureName} in ${proposal.envName}`

        if (kind === 'PARTIAL_ROLLOUT') {
          const feature = fullData.features.find((f) => f.id === proposal.featureId) || {
            id: proposal.featureId,
            name: proposal.featureName,
          }
          const targetSegment =
            proposal.change.segmentId != null
              ? fullData.segments.find((s) => Number(s.id) === Number(proposal.change.segmentId)) || null
              : null
          const ensured = await ensureRolloutSegment({
            projectId: fullData.project.id,
            feature,
            targetSegment,
            rolloutPercentage: proposal.change.rolloutPercentage,
          })
          const overrideRes = await updateSegmentOverride({
            env,
            featureId: proposal.featureId,
            segmentId: ensured.segment.id,
            enabled: true,
          })
          result = {
            ...overrideRes,
            rolloutSegmentId: ensured.segment.id,
            rolloutSegmentName: ensured.segment.name,
            rolloutSegmentCreated: ensured.created,
            rolloutPercentage: proposal.change.rolloutPercentage,
          }
          appliedSummary = `Applied PARTIAL (${proposal.change.rolloutPercentage}% of ${targetSegment?.name || 'All users'} via ${ensured.segment.name}) to ${proposal.featureName} in ${proposal.envName}`
        } else if (kind === 'SEGMENT_OVERRIDE') {
          result = await updateSegmentOverride({
            env,
            featureId: proposal.featureId,
            segmentId: proposal.change.segmentId,
            enabled: proposal.change.enabled,
          })
          const segLabel = proposal.previousState?.segmentName || `segment #${proposal.change.segmentId}`
          appliedSummary = `Applied segment override (${segLabel}: ${proposal.change.enabled ? 'ON' : 'OFF'}) on ${proposal.featureName} in ${proposal.envName}`
        } else {
          result = await updateFeatureState({
            env,
            featureId: proposal.featureId,
            featureStateId: liveState?.id ?? proposal.previousState.featureStateId,
            enabled: proposal.change.enabled,
          })
          const activeRolloutOverrides = (
            fullData.envSegmentOverrides?.[env.api_key]?.[proposal.featureId] || []
          ).filter((o) => isFlagPlanRolloutSegment(o.segment))
          if (activeRolloutOverrides.length > 0) {
            const clearedRolloutOverrides = []
            for (const ro of activeRolloutOverrides) {
              await deleteSegmentOverride({
                env,
                featureId: proposal.featureId,
                segmentId: ro.segment.id,
              })
              clearedRolloutOverrides.push({
                segmentId: ro.segment.id,
                enabled: Boolean(ro.enabled),
                priority: ro.priority ?? 0,
              })
            }
            result = { ...result, clearedRolloutOverrides }
          }
        }

        proposal.status = 'APPLIED'
        proposal.appliedAt = new Date().toISOString()
        proposal.applyResult = result
        await proposalStore.saveProposal?.(proposal)

        await proposalStore.appendAuditEvent({
          eventType: 'applied',
          proposalId: proposal.id,
          featureId: proposal.featureId,
          featureName: proposal.featureName,
          envApiKey: proposal.envApiKey,
          envName: proposal.envName,
          statusBadge: plannedStatusBadge,
          summary: appliedSummary,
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
    async (req, res) => {
      const proposal = await proposalStore.getProposal(req.validated.params.id)
      if (!proposal) return res.status(404).json({ error: 'Proposal not found.', requestId: req.id })
      if (proposal.status !== 'PENDING') {
        return res.status(409).json({
          error: `Proposal is already ${proposal.status}.`,
          requestId: req.id,
        })
      }
      proposal.status = 'REJECTED'
      await proposalStore.saveProposal?.(proposal)
      await proposalStore.appendAuditEvent({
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
        if (!verifyEffectiveAdminPin(pin)) {
          return res.status(401).json({ error: 'Invalid or missing x-admin-pin.', requestId: req.id })
        }

        const proposal = await proposalStore.getProposal(req.validated.params.id)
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
        const prev = proposal.previousState || {}
        const kind = prev.kind || resolveProposalKind(proposal.change)

        let result
        let restoredRolloutBadge = null
        let revertSummary = `Reverted ${proposal.featureName} in ${proposal.envName} back to ${prev.enabled ? 'ENABLED' : 'DISABLED'}`

        if (kind === 'PARTIAL_ROLLOUT') {
          const rolloutSegId =
            proposal.applyResult?.rolloutSegmentId ||
            (fullData.segments || []).find((s) => s.name === prev.rolloutSegmentName)?.id ||
            null
          if (rolloutSegId) {
            if (prev.existed) {
              if (prev.previousSegmentRules) {
                await restoreSegment({
                  projectId: fullData.project.id,
                  segmentId: rolloutSegId,
                  name: prev.rolloutSegmentName,
                  description: prev.previousSegmentDescription || '',
                  rules: prev.previousSegmentRules,
                })
              }
              result = await updateSegmentOverride({
                env,
                featureId: proposal.featureId,
                segmentId: rolloutSegId,
                enabled: Boolean(prev.enabled),
              })
            } else {
              result = await deleteSegmentOverride({
                env,
                featureId: proposal.featureId,
                segmentId: rolloutSegId,
              })
              if (proposal.applyResult?.rolloutSegmentCreated && fullData.project?.id) {
                await deleteSegment({
                  projectId: fullData.project.id,
                  segmentId: rolloutSegId,
                }).catch(() => {})
              }
            }
          } else {
            result = { deleted: false }
          }
          revertSummary = `Reverted ${proposal.change.rolloutPercentage}% staged rollout on ${proposal.featureName} in ${proposal.envName}`
        } else if (kind === 'SEGMENT_OVERRIDE') {
          if (prev.existed) {
            result = await updateSegmentOverride({
              env,
              featureId: proposal.featureId,
              segmentId: proposal.change.segmentId,
              enabled: Boolean(prev.enabled),
            })
            revertSummary = `Reverted segment override (${prev.segmentName || proposal.change.segmentId}) on ${proposal.featureName} in ${proposal.envName} back to ${prev.enabled ? 'ENABLED' : 'DISABLED'}`
          } else {
            result = await deleteSegmentOverride({
              env,
              featureId: proposal.featureId,
              segmentId: proposal.change.segmentId,
            })
            revertSummary = `Removed segment override (${prev.segmentName || proposal.change.segmentId}) on ${proposal.featureName} in ${proposal.envName}`
          }
        } else {
          result = await updateFeatureState({
            env,
            featureId: proposal.featureId,
            featureStateId: liveState?.id ?? prev.featureStateId,
            enabled: prev.enabled,
          })
          const clearedList = proposal.applyResult?.clearedRolloutOverrides || []
          for (const ro of clearedList) {
            await updateSegmentOverride({
              env,
              featureId: proposal.featureId,
              segmentId: ro.segmentId,
              enabled: Boolean(ro.enabled),
              priority: ro.priority ?? 0,
            })
          }
          if (clearedList.length > 0) {
            const existingOv = fullData.envSegmentOverrides?.[env.api_key]?.[proposal.featureId] || []
            restoredRolloutBadge =
              existingOv.some((o) => Boolean(o.enabled) !== Boolean(prev.enabled)) ||
              clearedList.some((o) => Boolean(o.enabled) !== Boolean(prev.enabled))
                ? 'PARTIAL'
                : prev.enabled
                  ? 'ON'
                  : 'OFF'
          }
        }

        proposal.status = 'REVERTED'
        proposal.revertedAt = new Date().toISOString()
        await proposalStore.saveProposal?.(proposal)

        const liveDefaultEnabled = Boolean(liveState?.enabled)
        const revertStatusBadge =
          restoredRolloutBadge ||
          (kind === 'PARTIAL_ROLLOUT'
            ? computeStatusBadgeAfter({
                fullData,
                envApiKey: proposal.envApiKey,
                featureId: proposal.featureId,
                defaultEnabled: liveDefaultEnabled,
                overrideSegmentId:
                  proposal.applyResult?.rolloutSegmentId ||
                  (fullData.segments || []).find((s) => s.name === prev.rolloutSegmentName)?.id ||
                  null,
                overrideEnabled: prev.existed ? Boolean(prev.enabled) : null,
              })
            : kind === 'SEGMENT_OVERRIDE'
              ? computeStatusBadgeAfter({
                  fullData,
                  envApiKey: proposal.envApiKey,
                  featureId: proposal.featureId,
                  defaultEnabled: liveDefaultEnabled,
                  overrideSegmentId: proposal.change.segmentId,
                  overrideEnabled: prev.existed ? Boolean(prev.enabled) : null,
                })
              : computeStatusBadgeAfter({
                  fullData,
                  envApiKey: proposal.envApiKey,
                  featureId: proposal.featureId,
                  defaultEnabled: Boolean(prev.enabled),
                }))

        await proposalStore.appendAuditEvent({
          eventType: 'reverted',
          proposalId: proposal.id,
          featureId: proposal.featureId,
          featureName: proposal.featureName,
          envApiKey: proposal.envApiKey,
          envName: proposal.envName,
          statusBadge: revertStatusBadge,
          summary: revertSummary,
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

  app.get('/api/activity', async (_req, res) => {
    const events = await proposalStore.getActivity()
    res.json({ events })
  })

  // Unmatched API routes return JSON 404 (prevents falling through to SPA HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API route not found.', requestId: req.id })
  })

  if (clientDist) {
    app.use(express.static(clientDist))

    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile('index.html', { root: clientDist, dotfiles: 'allow' }, (err) => {
          if (err && !res.headersSent) next(err)
        })
      }
      next()
    })
  }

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
