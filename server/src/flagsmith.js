import crypto from 'node:crypto'
import { getRequestContext } from './cryptoVault.js'
import { STARTER_FLAGS, STARTER_SEGMENTS } from './starterDefaults.js'

// Thin Management API client. Server-side only: tokens never reach the browser bundle.
function getBaseUrl() {
  const ctx = getRequestContext()
  const raw = ctx?.flagsmithApiUrl || process.env.FLAGSMITH_API_URL || 'https://api.flagsmith.com/api/v1'
  return raw.replace(/\/$/, '')
}

function getToken() {
  const ctx = getRequestContext()
  return ctx?.flagsmithToken || process.env.FLAGSMITH_MANAGEMENT_TOKEN
}

function getWantedProjectName() {
  const ctx = getRequestContext()
  return ctx?.projectName || process.env.FLAGSMITH_PROJECT_NAME
}

async function call(method, path, body) {
  const token = getToken()
  if (!token) throw new Error('FLAGSMITH_MANAGEMENT_TOKEN is missing. Register credentials or configure server/.env')
  const res = await fetch(`${getBaseUrl()}${path}`, {
    method,
    headers: { Authorization: `Api-Key ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 500)
    const err = new Error(`Flagsmith ${res.status} on ${method} ${path}: ${detail}`)
    err.statusCode = res.status
    throw err
  }
  return res.status === 204 ? null : res.json()
}

export const get = (path) => call('GET', path)
export const post = (path, body) => call('POST', path, body)
export const patch = (path, body) => call('PATCH', path, body)
export const put = (path, body) => call('PUT', path, body)
export const del = (path) => call('DELETE', path)

// List endpoints may be paginated ({results}) or plain arrays depending on version.
export const items = (data) => (Array.isArray(data) ? data : data?.results ?? [])

async function getAllPages(initialPath) {
  const baseUrl = getBaseUrl()
  const baseOrigin = new URL(baseUrl).origin
  const sep = initialPath.includes('?') ? '&' : '?'
  const firstPath = initialPath.includes('page_size=')
    ? initialPath
    : `${initialPath}${sep}page_size=500`
  const firstData = await get(firstPath)
  if (Array.isArray(firstData)) return firstData

  const collected = [...(firstData?.results ?? [])]
  let nextUrl = firstData?.next || null
  let pages = 0

  while (nextUrl && pages < 25) {
    pages++
    let targetPath = nextUrl
    if (nextUrl.startsWith('http://') || nextUrl.startsWith('https://')) {
      const parsed = new URL(nextUrl)
      if (parsed.origin !== baseOrigin) break
      if (nextUrl.startsWith(baseUrl)) {
        targetPath = nextUrl.slice(baseUrl.length)
      } else {
        targetPath = `${parsed.pathname}${parsed.search}`
      }
    }
    const pageData = await get(targetPath)
    collected.push(...items(pageData))
    nextUrl = Array.isArray(pageData) ? null : pageData?.next || null
  }

  return collected
}

export async function getProject() {
  const projects = items(await get('/projects/'))
  const wanted = getWantedProjectName()
  const project = wanted ? projects.find((p) => p.name === wanted) : projects[0]
  if (!project) {
    throw new Error(
      `Project not found. Available: ${projects.map((p) => p.name).join(', ') || 'none'}`,
    )
  }
  return project
}

/**
 * Finds an existing project by name or creates it in the token's first Flagsmith organisation.
 * Optionally seeds starter demo flags & segments when creating a fresh project.
 */
export async function createOrGetProject({ name, seedStarter = false }) {
  const cleanName = String(name || '').trim()
  if (!cleanName) {
    const err = new Error('Flagsmith project name is required.')
    err.statusCode = 400
    throw err
  }

  const projects = items(await get('/projects/'))
  const existing = projects.find((p) => p.name === cleanName)
  if (existing) {
    return { project: existing, created: false, seeded: false }
  }

  const orgs = items(await get('/organisations/'))
  const org = orgs[0]
  if (!org) {
    const err = new Error('No Flagsmith organisation found for this management API key.')
    err.statusCode = 400
    throw err
  }

  const created = await post('/projects/', {
    name: cleanName,
    organisation: org.id,
  })

  if (seedStarter && created?.id) {
    for (const f of STARTER_FLAGS) {
      await post(`/projects/${created.id}/features/`, {
        name: f.name,
        description: f.description,
        default_enabled: false,
      }).catch(() => {})
    }
    for (const s of STARTER_SEGMENTS) {
      await post(`/projects/${created.id}/segments/`, {
        name: s.name,
        description: s.description,
        project: created.id,
        rules: s.rules,
      }).catch(() => {})
    }
  }

  invalidateProjectCache()
  return { project: created, created: true, seeded: Boolean(seedStarter) }
}

export async function summarise() {
  const project = await getProject()
  const [environments, flags, segments] = await Promise.all([
    get(`/environments/?project=${project.id}`),
    get(`/projects/${project.id}/features/`),
    get(`/projects/${project.id}/segments/`),
  ])
  return {
    project: project.name,
    environments: items(environments).length,
    flags: items(flags).length,
    segments: items(segments).length,
  }
}

const projectCacheMap = new Map()
const CACHE_TTL_MS = 60_000

function getCacheKey() {
  return crypto
    .createHash('sha256')
    .update(`${getBaseUrl()}|${getToken() || ''}|${getWantedProjectName() || ''}`)
    .digest('hex')
    .slice(0, 20)
}

export function invalidateProjectCache() {
  projectCacheMap.delete(getCacheKey())
}

/**
 * Normalizes environment default feature states and per-feature segment overrides
 * from a Flagsmith Environment Document (/environments/{api_key}/document/).
 */
function parseEnvironmentDocument(doc, segmentsById) {
  const envStates = (doc.feature_states || [])
    .filter((fs) => !fs.feature_segment)
    .map((fs) => ({
      id: fs.django_id ?? fs.id,
      feature: typeof fs.feature === 'object' ? fs.feature.id : fs.feature,
      enabled: Boolean(fs.enabled),
      feature_state_value: fs.feature_state_value ?? null,
      feature_segment: null,
    }))

  const overridesByFeature = {}
  const docSegments = doc.project?.segments || []

  for (const seg of docSegments) {
    const meta = segmentsById.get(seg.id)
    const normalizedSeg = {
      id: seg.id,
      name: seg.name,
      description: meta?.description || '',
      rules: seg.rules || meta?.rules || [],
    }

    for (const sfs of seg.feature_states || []) {
      const featureId = typeof sfs.feature === 'object' ? sfs.feature.id : sfs.feature
      if (!featureId) continue
      if (!overridesByFeature[featureId]) {
        overridesByFeature[featureId] = []
      }
      overridesByFeature[featureId].push({
        id: sfs.django_id ?? sfs.id ?? null,
        featureSegmentId: sfs.feature_segment?.id ?? null,
        segment: normalizedSeg,
        enabled: Boolean(sfs.enabled),
        value: sfs.feature_state_value ?? null,
        priority: sfs.feature_segment?.priority ?? sfs.priority ?? 0,
      })
    }
  }

  return { envStates, overridesByFeature }
}

/**
 * Fetches current project owner & organisation details from Flagsmith Management API.
 * Fails open to fallback project info for mock or restricted tokens.
 */
async function getProjectOwnerInfo(project) {
  const fallback = {
    name: project?.name || 'Project Owner',
    email: '',
    role: 'Project Owner',
    organisationName: '',
  }

  try {
    const [orgRes, orgUsersRes, permRes] = await Promise.allSettled([
      get('/organisations/'),
      project?.organisation ? get(`/organisations/${project.organisation}/users/`) : Promise.resolve([]),
      project?.id ? get(`/projects/${project.id}/user-permissions/`) : Promise.resolve([]),
    ])

    const orgs = orgRes.status === 'fulfilled' ? items(orgRes.value) : []
    const org = orgs.find((o) => o.id === project?.organisation) || orgs[0] || null
    const orgUsers = orgUsersRes.status === 'fulfilled' ? items(orgUsersRes.value) : []
    const perms = permRes.status === 'fulfilled' ? items(permRes.value) : []

    const adminPerm = perms.find((p) => p?.admin && p?.user) || perms.find((p) => p?.user)
    const adminOrgUser =
      orgUsers.find((u) => String(u?.role || '').toUpperCase() === 'ADMIN') || orgUsers[0]

    const userObj = adminPerm?.user || adminOrgUser || null
    const fullName = [userObj?.first_name, userObj?.last_name].filter(Boolean).join(' ').trim()
    const matchingOrgMember = userObj?.email
      ? orgUsers.find((u) => String(u?.email || '').toLowerCase() === userObj.email.toLowerCase())
      : adminOrgUser

    return {
      name: fullName || userObj?.email || fallback.name,
      email: userObj?.email || '',
      role: matchingOrgMember?.role || (adminPerm?.admin ? 'ADMIN' : 'Project Owner'),
      organisationName: org?.name || '',
    }
  } catch {
    return fallback
  }
}

/**
 * Fetches the entire project snapshot:
 * - project & owner metadata
 * - environments
 * - features
 * - segments with rules
 * - feature states per environment
 * - real segment overrides per feature per environment
 * Uses a 60s in-memory cache so UI switching and FlagTrace lookups are instant.
 */
export async function getFullProjectData(forceRefresh = false) {
  const cacheKey = getCacheKey()
  const cached = projectCacheMap.get(cacheKey)
  if (!forceRefresh && cached && Date.now() - cached.time < CACHE_TTL_MS) {
    return cached.data
  }

  const project = await getProject()
  const [environments, features, segments, owner] = await Promise.all([
    getAllPages(`/environments/?project=${project.id}`),
    getAllPages(`/projects/${project.id}/features/`),
    getAllPages(`/projects/${project.id}/segments/`),
    getProjectOwnerInfo(project),
  ])

  const segmentsById = new Map(segments.map((s) => [Number(s.id), s]))

  // Fetch environment document alongside Postgres /features/featurestates/ so live segment overrides
  // (including freshly published Partial Percentage Rollouts) appear immediately without Edge CDN lag.
  const envEntries = await Promise.all(
    environments.map(async (env) => {
      try {
        const [docResult, liveStatesResult, liveAllStatesResult] = await Promise.allSettled([
          get(`/environments/${env.api_key}/document/`),
          get(`/environments/${env.api_key}/featurestates/`),
          env.id ? getAllPages(`/features/featurestates/?environment=${env.id}`) : Promise.reject(new Error('No env id')),
        ])

        let envStates = []
        let overridesByFeature = {}

        if (docResult.status === 'fulfilled') {
          const parsed = parseEnvironmentDocument(docResult.value, segmentsById)
          envStates = parsed.envStates
          overridesByFeature = parsed.overridesByFeature
        }

        const allLiveDefaults =
          liveStatesResult.status === 'fulfilled' ? items(liveStatesResult.value) : []
        const allPostgresStates =
          liveAllStatesResult.status === 'fulfilled' ? liveAllStatesResult.value : []

        const mgmtDefaults =
          allLiveDefaults.filter((fs) => !fs.feature_segment).length > 0
            ? allLiveDefaults.filter((fs) => !fs.feature_segment)
            : allPostgresStates.filter((fs) => !fs.feature_segment)

        if (mgmtDefaults.length > 0) {
          const byFeatureId = new Map(
            mgmtDefaults.map((fs) => [
              typeof fs.feature === 'object' ? fs.feature.id : fs.feature,
              fs,
            ]),
          )

          if (envStates.length > 0) {
            envStates = envStates.map((st) => {
              const fresh = byFeatureId.get(st.feature)
              return fresh
                ? {
                    ...st,
                    id: fresh.id ?? st.id,
                    enabled: Boolean(fresh.enabled),
                    feature_state_value: fresh.feature_state_value ?? null,
                  }
                : st
            })
          } else {
            envStates = mgmtDefaults
          }
        } else if (docResult.status !== 'fulfilled' && liveStatesResult.status !== 'fulfilled') {
          throw liveStatesResult.reason || docResult.reason
        }

        // Real Flagsmith returns segment overrides from /features/featurestates/?environment={envId}
        // (whereas /environments/{key}/featurestates/ filters feature_segment=None).
        const hasAuthoritativeOverridesFeed = liveAllStatesResult.status === 'fulfilled'
        const mgmtOverrides = hasAuthoritativeOverridesFeed
          ? allPostgresStates.filter((fs) => Boolean(fs.feature_segment))
          : allLiveDefaults.filter((fs) => Boolean(fs.feature_segment))

        const fsSegLookupByFeature = new Map()
        for (const fs of mgmtOverrides) {
          const featId = typeof fs.feature === 'object' ? fs.feature.id : fs.feature
          const fsSegId =
            typeof fs.feature_segment === 'object' ? fs.feature_segment.id : fs.feature_segment
          let segId =
            typeof fs.feature_segment === 'object'
              ? (fs.feature_segment.segment ?? fs.feature_segment.segment_id ?? null)
              : null
          let priority =
            typeof fs.feature_segment === 'object' ? (fs.feature_segment.priority ?? null) : null

          if (!featId) continue
          const existingList = overridesByFeature[featId] || []
          let existing = existingList.find(
            (o) =>
              (segId != null && Number(o.segment?.id) === Number(segId)) ||
              (fsSegId != null &&
                o.featureSegmentId != null &&
                Number(o.featureSegmentId) === Number(fsSegId)),
          )

          if (!existing && segId == null && fsSegId != null && env.id) {
            if (!fsSegLookupByFeature.has(featId)) {
              fsSegLookupByFeature.set(
                featId,
                await resolveFeatureSegmentsMap({ envId: env.id, featureId: featId }),
              )
            }
            const resolvedFsSeg = fsSegLookupByFeature.get(featId)?.get(Number(fsSegId))
            if (resolvedFsSeg) {
              segId = resolvedFsSeg.segment
              if (priority == null) priority = resolvedFsSeg.priority ?? 0
              existing = existingList.find((o) => Number(o.segment?.id) === Number(segId))
            }
          }

          if (segId != null && !segmentsById.has(Number(segId))) {
            try {
              const fetchedSeg = await get(`/projects/${project.id}/segments/${Number(segId)}/`)
              if (fetchedSeg?.id) {
                segmentsById.set(Number(fetchedSeg.id), fetchedSeg)
                segments.push(fetchedSeg)
              }
            } catch {
              // skip unreachable segment detail
            }
          }

          if (existing) {
            existing.id = fs.id ?? existing.id
            if (fsSegId != null) existing.featureSegmentId = fsSegId
            if (priority != null) existing.priority = priority
            existing.enabled = Boolean(fs.enabled)
            existing.value = fs.feature_state_value ?? existing.value ?? null
          } else if (segId != null && segmentsById.has(Number(segId))) {
            if (!overridesByFeature[featId]) overridesByFeature[featId] = []
            const rawSeg = segmentsById.get(Number(segId))
            overridesByFeature[featId].push({
              id: fs.id ?? null,
              featureSegmentId: fsSegId ?? null,
              segment: {
                id: rawSeg.id,
                name: rawSeg.name,
                description: rawSeg.description || '',
                rules: rawSeg.rules || [],
              },
              enabled: Boolean(fs.enabled),
              value: fs.feature_state_value ?? null,
              priority: priority ?? 0,
            })
          }
        }

        // Remove stale Edge CDN overrides only when authoritative Postgres /features/featurestates/ succeeded.
        if (hasAuthoritativeOverridesFeed) {
          const liveOverrideSegIdsByFeat = new Map()
          for (const fs of mgmtOverrides) {
            const fId = Number(typeof fs.feature === 'object' ? fs.feature.id : fs.feature)
            const fSegId =
              typeof fs.feature_segment === 'object' ? fs.feature_segment.id : fs.feature_segment
            let sId =
              typeof fs.feature_segment === 'object'
                ? (fs.feature_segment.segment ?? fs.feature_segment.segment_id ?? null)
                : null
            if (sId == null && fSegId != null) {
              sId = fsSegLookupByFeature.get(fId)?.get(Number(fSegId))?.segment ?? null
            }
            if (!liveOverrideSegIdsByFeat.has(fId)) {
              liveOverrideSegIdsByFeat.set(fId, { segIds: new Set(), fsSegIds: new Set() })
            }
            if (sId != null) liveOverrideSegIdsByFeat.get(fId).segIds.add(Number(sId))
            if (fSegId != null) liveOverrideSegIdsByFeat.get(fId).fsSegIds.add(Number(fSegId))
          }
          for (const [fIdKey, list] of Object.entries(overridesByFeature)) {
            const liveSet = liveOverrideSegIdsByFeat.get(Number(fIdKey))
            overridesByFeature[fIdKey] = list.filter((o) => {
              if (!liveSet) return false
              return (
                (o.segment?.id != null && liveSet.segIds.has(Number(o.segment.id))) ||
                (o.featureSegmentId != null && liveSet.fsSegIds.has(Number(o.featureSegmentId)))
              )
            })
          }
        }

        return { apiKey: env.api_key, envStates, overridesByFeature }
      } catch (err) {
        console.warn(`Could not fetch feature states for env ${env.name}:`, err.message)
        return { apiKey: env.api_key, envStates: [], overridesByFeature: {} }
      }
    }),
  )

  const envFeatureStates = {}
  const envSegmentOverrides = {}
  for (const entry of envEntries) {
    envFeatureStates[entry.apiKey] = entry.envStates
    envSegmentOverrides[entry.apiKey] = entry.overridesByFeature
  }

  const snapshot = {
    project,
    owner,
    environments,
    features,
    segments,
    envFeatureStates,
    envSegmentOverrides,
  }
  if (projectCacheMap.size > 50) projectCacheMap.clear()
  projectCacheMap.set(cacheKey, { data: snapshot, time: Date.now() })
  return snapshot
}

function toV2ValuePayload(value) {
  if (value === undefined || value === null) {
    return { type: 'unicode', string_value: null }
  }
  if (typeof value === 'boolean') {
    return { type: 'bool', boolean_value: value }
  }
  if (typeof value === 'number' && Number.isInteger(value)) {
    return { type: 'int', integer_value: value }
  }
  return {
    type: 'unicode',
    string_value: typeof value === 'object' ? JSON.stringify(value) : String(value),
  }
}

export function buildRolloutSegmentName(featureName, targetSegmentName = null) {
  const safe = (str) =>
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
  const feat = safe(featureName) || 'feature'
  const seg = targetSegmentName ? safe(targetSegmentName) : 'all'
  return `flagplan_${feat}_${seg}_pct`.slice(0, 100)
}

function cloneConditionClean(cond) {
  const prop = cond?.property ?? cond?.property_ ?? null
  return {
    operator: cond.operator,
    property: prop,
    value: cond?.value != null ? String(cond.value) : null,
  }
}

/**
 * Builds valid Flagsmith SegmentSerializer rules combining any target segment
 * rules with a deterministic PERCENTAGE_SPLIT condition.
 */
export function buildRolloutSegmentRules({ targetSegment = null, rolloutPercentage }) {
  const pctCondition = {
    operator: 'PERCENTAGE_SPLIT',
    property: null,
    value: String(rolloutPercentage),
  }

  const subRules = []
  const srcRules = Array.isArray(targetSegment?.rules) ? targetSegment.rules : []
  for (const topGroup of srcRules) {
    if (Array.isArray(topGroup?.conditions) && topGroup.conditions.length > 0) {
      subRules.push({
        type: topGroup.type || 'ALL',
        conditions: topGroup.conditions.map(cloneConditionClean),
      })
    }
    for (const nested of topGroup?.rules || []) {
      if (Array.isArray(nested?.conditions) && nested.conditions.length > 0) {
        subRules.push({
          type: nested.type || 'ALL',
          conditions: nested.conditions.map(cloneConditionClean),
        })
      }
    }
  }

  if (subRules.length === 1 && subRules[0].type === 'ALL') {
    subRules[0] = {
      type: 'ALL',
      conditions: [...subRules[0].conditions, pctCondition],
    }
  } else {
    subRules.push({
      type: 'ALL',
      conditions: [pctCondition],
    })
  }

  return [
    {
      type: 'ALL',
      conditions: [],
      rules: subRules.map((sr) => ({
        type: sr.type,
        conditions: sr.conditions,
        rules: [],
      })),
    },
  ]
}

export async function ensureRolloutSegment({
  projectId,
  feature,
  targetSegment = null,
  rolloutPercentage,
}) {
  const name = buildRolloutSegmentName(feature.name, targetSegment?.name || null)
  const description = targetSegment
    ? `FlagPlan ${rolloutPercentage}% staged rollout of ${feature.name} for ${targetSegment.name}`
    : `FlagPlan ${rolloutPercentage}% staged rollout of ${feature.name} (all users)`
  const rules = buildRolloutSegmentRules({ targetSegment, rolloutPercentage })

  const existingSegments = await getAllPages(`/projects/${projectId}/segments/`)
  const existing = existingSegments.find((s) => s.name === name) || null

  if (existing) {
    const payload = {
      name,
      description,
      project: projectId,
      rules,
    }
    const updated = await put(`/projects/${projectId}/segments/${existing.id}/`, payload)
    invalidateProjectCache()
    return { segment: updated, created: false, previousSegment: existing }
  }

  const created = await post(`/projects/${projectId}/segments/`, {
    name,
    description,
    project: projectId,
    rules,
  })
  invalidateProjectCache()
  return { segment: created, created: true, previousSegment: null }
}

export async function restoreSegment({ projectId, segmentId, name, description = '', rules }) {
  const updated = await put(`/projects/${projectId}/segments/${segmentId}/`, {
    name,
    description,
    project: projectId,
    rules,
  })
  invalidateProjectCache()
  return updated
}

export async function deleteSegment({ projectId, segmentId }) {
  await del(`/projects/${projectId}/segments/${segmentId}/`)
  invalidateProjectCache()
}

function matchVersionSegmentFeatureState(fsList, segmentId, fsSegLookup = new Map()) {
  const wanted = Number(segmentId)
  return fsList.find((s) => {
    if (!s.feature_segment) return false
    if (typeof s.feature_segment === 'object') {
      return Number(s.feature_segment.segment ?? s.feature_segment.segment_id) === wanted
    }
    return Number(fsSegLookup.get(Number(s.feature_segment))) === wanted
  })
}

async function resolveFeatureSegmentsMap({ envId, featureId }) {
  const fsSegLookup = new Map()
  try {
    const res = await get(`/features/feature-segments/?environment=${envId}&feature=${featureId}`)
    for (const fsSeg of items(res)) {
      fsSegLookup.set(Number(fsSeg.id), fsSeg)
    }
  } catch {
    // optional lookup when mocks inline feature_segment objects
  }
  return fsSegLookup
}

/**
 * Updates an environment default feature state in a given environment.
 * Supports both legacy environments and environments with Feature Versioning v2 enabled.
 */
export async function updateFeatureState({ env, featureId, featureStateId, enabled, value }) {
  const envId = env?.id
  const envApiKey = env?.api_key || env
  const isV2 = Boolean(env?.use_v2_feature_versioning)

  if (isV2 && envId && featureId) {
    const draft = await post(`/environments/${envId}/features/${featureId}/versions/`, {
      description: 'Applied via FlagPlan Safe Mode',
    })

    const fsList = items(
      await get(`/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/`),
    )
    const targetState = fsList.find((s) => !s.feature_segment) || fsList[0]
    if (!targetState) {
      throw new Error('No feature state found inside draft version')
    }

    const patchPayload = {}
    if (enabled !== undefined) patchPayload.enabled = enabled
    if (value !== undefined) {
      patchPayload.feature_state_value =
        value === null ? null : typeof value === 'object' ? JSON.stringify(value) : String(value)
    }

    await patch(
      `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/${targetState.id}/`,
      patchPayload,
    )

    const published = await post(
      `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/publish/`,
      {},
    )

    invalidateProjectCache()

    return {
      version: draft.uuid,
      published: true,
      live_from: published.live_from,
    }
  }

  // Fallback for non-v2 environments
  const payload = {}
  if (enabled !== undefined) payload.enabled = enabled
  if (value !== undefined) {
    payload.feature_state_value =
      value === null ? null : typeof value === 'object' ? JSON.stringify(value) : String(value)
  }
  const result = await patch(`/environments/${envApiKey}/featurestates/${featureStateId}/`, payload)
  invalidateProjectCache()
  return result
}

/**
 * Creates or updates a segment override on a feature within an environment.
 * Supports both Feature Versioning v2 environments and legacy non-v2 environments.
 */
export async function updateSegmentOverride({
  env,
  featureId,
  segmentId,
  enabled,
  value = undefined,
  priority = 0,
}) {
  const envId = env?.id
  const envApiKey = env?.api_key || env
  const isV2 = Boolean(env?.use_v2_feature_versioning)

  if (isV2 && envId && featureId) {
    const draft = await post(`/environments/${envId}/features/${featureId}/versions/`, {
      description: 'Applied segment override via FlagPlan Safe Mode',
    })

    const fsList = items(
      await get(`/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/`),
    )
    const fsSegById = await resolveFeatureSegmentsMap({ envId, featureId })
    const segIdByFsSegId = new Map(
      Array.from(fsSegById.entries()).map(([id, obj]) => [id, obj.segment]),
    )

    const targetState = matchVersionSegmentFeatureState(fsList, segmentId, segIdByFsSegId)

    if (targetState) {
      const patchPayload = { enabled: Boolean(enabled) }
      if (value !== undefined) {
        patchPayload.feature_state_value =
          value === null ? null : typeof value === 'object' ? JSON.stringify(value) : String(value)
      }
      await patch(
        `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/${targetState.id}/`,
        patchPayload,
      )
    } else {
      await post(
        `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/`,
        {
          feature_segment: {
            segment: Number(segmentId),
            ...(priority != null ? { priority: Number(priority) } : {}),
          },
          enabled: Boolean(enabled),
          feature_state_value: toV2ValuePayload(value),
        },
      )
    }

    const published = await post(
      `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/publish/`,
      {},
    )

    invalidateProjectCache()
    return {
      version: draft.uuid,
      published: true,
      live_from: published.live_from,
      appliedSegmentId: Number(segmentId),
    }
  }

  // Non-v2 environment override flow
  const fsSegMap = await resolveFeatureSegmentsMap({ envId, featureId })
  let featureSegment =
    Array.from(fsSegMap.values()).find((s) => Number(s.segment) === Number(segmentId)) || null

  let envStates = []
  let usedSimpleEndpoint = false
  if (envId) {
    try {
      envStates = await getAllPages(`/features/featurestates/?environment=${envId}&feature=${featureId}`)
      usedSimpleEndpoint = true
    } catch {
      // legacy test mock fallback
    }
  }
  if (!usedSimpleEndpoint) {
    envStates = items(await get(`/environments/${envApiKey}/featurestates/`))
  }

  const existingFs = envStates.find((fs) => {
    const fId = typeof fs.feature === 'object' ? fs.feature.id : fs.feature
    if (Number(fId) !== Number(featureId) || !fs.feature_segment) return false
    if (typeof fs.feature_segment === 'object') {
      return Number(fs.feature_segment.segment ?? fs.feature_segment.segment_id) === Number(segmentId)
    }
    return featureSegment && Number(fs.feature_segment) === Number(featureSegment.id)
  })

  if (existingFs) {
    const patchPayload = { enabled: Boolean(enabled) }
    if (value !== undefined) {
      patchPayload.feature_state_value =
        value === null ? null : typeof value === 'object' ? JSON.stringify(value) : String(value)
    }
    const result = usedSimpleEndpoint
      ? await patch(`/features/featurestates/${existingFs.id}/`, patchPayload).catch(() =>
          patch(`/environments/${envApiKey}/featurestates/${existingFs.id}/`, patchPayload),
        )
      : await patch(`/environments/${envApiKey}/featurestates/${existingFs.id}/`, patchPayload)
    invalidateProjectCache()
    return {
      ...result,
      appliedSegmentId: Number(segmentId),
      featureSegmentId: featureSegment?.id ?? existingFs.feature_segment?.id ?? existingFs.feature_segment ?? null,
    }
  }

  if (!featureSegment) {
    featureSegment = await post('/features/feature-segments/', {
      feature: Number(featureId),
      segment: Number(segmentId),
      environment: envId,
    })
  }

  const createdFs = await post('/features/featurestates/', {
    enabled: Boolean(enabled),
    feature: Number(featureId),
    environment: envId,
    feature_segment: featureSegment.id,
    ...(value !== undefined ? { feature_state_value: toV2ValuePayload(value) } : {}),
  })

  invalidateProjectCache()
  return {
    ...createdFs,
    appliedSegmentId: Number(segmentId),
    featureSegmentId: featureSegment.id,
  }
}

/**
 * Deletes an existing segment override for (env, feature, segmentId).
 * Used when reverting an override that did not exist prior to approval.
 */
export async function deleteSegmentOverride({ env, featureId, segmentId }) {
  const envId = env?.id
  const envApiKey = env?.api_key || env
  const isV2 = Boolean(env?.use_v2_feature_versioning)

  if (isV2 && envId && featureId) {
    const draft = await post(`/environments/${envId}/features/${featureId}/versions/`, {
      description: 'Reverted segment override via FlagPlan Safe Mode',
    })

    const fsList = items(
      await get(`/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/`),
    )
    const fsSegById = await resolveFeatureSegmentsMap({ envId, featureId })
    const segIdByFsSegId = new Map(
      Array.from(fsSegById.entries()).map(([id, obj]) => [id, obj.segment]),
    )
    const targetState = matchVersionSegmentFeatureState(fsList, segmentId, segIdByFsSegId)

    if (!targetState) {
      invalidateProjectCache()
      return { deleted: false, segmentId: Number(segmentId) }
    }

    await del(
      `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/${targetState.id}/`,
    )

    const published = await post(
      `/environments/${envId}/features/${featureId}/versions/${draft.uuid}/publish/`,
      {},
    )
    invalidateProjectCache()
    return {
      deleted: true,
      version: draft.uuid,
      published: true,
      live_from: published.live_from,
      segmentId: Number(segmentId),
    }
  }

  const fsSegMap = await resolveFeatureSegmentsMap({ envId, featureId })
  const featureSegment = Array.from(fsSegMap.values()).find(
    (s) => Number(s.segment) === Number(segmentId),
  )

  if (!featureSegment) {
    // Check live featurestates as fallback in case feature_segment id is embedded
    const envStates = envId
      ? await getAllPages(`/features/featurestates/?environment=${envId}&feature=${featureId}`).catch(() =>
          items(get(`/environments/${envApiKey}/featurestates/`)),
        )
      : items(await get(`/environments/${envApiKey}/featurestates/`))
    const resolvedStates = await envStates
    const match = resolvedStates.find(
      (fs) =>
        (typeof fs.feature === 'object' ? fs.feature.id : fs.feature) === Number(featureId) &&
        typeof fs.feature_segment === 'object' &&
        Number(fs.feature_segment?.segment) === Number(segmentId),
    )
    if (match?.feature_segment?.id) {
      await del(`/features/feature-segments/${match.feature_segment.id}/`)
      invalidateProjectCache()
      return { deleted: true, segmentId: Number(segmentId) }
    }
    return { deleted: false, segmentId: Number(segmentId) }
  }

  await del(`/features/feature-segments/${featureSegment.id}/`)
  invalidateProjectCache()
  return { deleted: true, segmentId: Number(segmentId) }
}
