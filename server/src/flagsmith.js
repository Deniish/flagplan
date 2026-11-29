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

// List endpoints may be paginated ({results}) or plain arrays depending on version.
export const items = (data) => (Array.isArray(data) ? data : data.results ?? [])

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
  const [envData, featureData, segmentData, owner] = await Promise.all([
    get(`/environments/?project=${project.id}`),
    get(`/projects/${project.id}/features/`),
    get(`/projects/${project.id}/segments/`),
    getProjectOwnerInfo(project),
  ])

  const environments = items(envData)
  const features = items(featureData)
  const segments = items(segmentData)
  const segmentsById = new Map(segments.map((s) => [s.id, s]))

  // Fetch environment document (segments + overrides) alongside authoritative management /featurestates/
  const envEntries = await Promise.all(
    environments.map(async (env) => {
      try {
        const [docResult, liveStatesResult] = await Promise.allSettled([
          get(`/environments/${env.api_key}/document/`),
          get(`/environments/${env.api_key}/featurestates/`),
        ])

        let envStates = []
        let overridesByFeature = {}

        if (docResult.status === 'fulfilled') {
          const parsed = parseEnvironmentDocument(docResult.value, segmentsById)
          envStates = parsed.envStates
          overridesByFeature = parsed.overridesByFeature
        }

        // /featurestates/ reflects Feature Versioning v2 publishes immediately without Edge CDN lag
        if (liveStatesResult.status === 'fulfilled') {
          const mgmtDefaults = items(liveStatesResult.value).filter((fs) => !fs.feature_segment)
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
          }
        } else if (docResult.status !== 'fulfilled') {
          throw docResult.reason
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

/**
 * Updates an environment default feature state in a given environment.
 * Supports both legacy environments and environments with Feature Versioning v2 enabled.
 */
export async function updateFeatureState({ env, featureId, featureStateId, enabled, value }) {
  const envId = env?.id
  const envApiKey = env?.api_key || env
  const isV2 = Boolean(env?.use_v2_feature_versioning)

  if (isV2 && envId && featureId) {
    // 1. Create a draft version
    const draft = await post(`/environments/${envId}/features/${featureId}/versions/`, {
      description: 'Applied via FlagPlan Safe Mode',
    })

    // 2. Fetch the draft feature states and pick the environment default (feature_segment === null)
    const fsList = items(
      await get(`/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/`),
    )
    const targetState = fsList.find((s) => !s.feature_segment) || fsList[0]
    if (!targetState) {
      throw new Error('No feature state found inside draft version')
    }

    // 3. Update the state in the draft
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

    // 4. Publish the draft live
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
