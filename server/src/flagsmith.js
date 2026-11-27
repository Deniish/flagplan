// Thin Management API client. Server-side only: the token must never reach the browser.
const BASE = process.env.FLAGSMITH_API_URL || 'https://api.flagsmith.com/api/v1'

async function call(method, path, body) {
  const token = process.env.FLAGSMITH_MANAGEMENT_TOKEN
  if (!token) throw new Error('FLAGSMITH_MANAGEMENT_TOKEN is missing. Add it to server/.env')
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Api-Key ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 500)
    throw new Error(`Flagsmith ${res.status} on ${method} ${path}: ${detail}`)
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
  const wanted = process.env.FLAGSMITH_PROJECT_NAME
  const project = wanted ? projects.find((p) => p.name === wanted) : projects[0]
  if (!project) {
    throw new Error(
      `Project not found. Available: ${projects.map((p) => p.name).join(', ') || 'none'}`,
    )
  }
  return project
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

let projectCache = null
let projectCacheTime = 0
const CACHE_TTL_MS = 60_000

export function invalidateProjectCache() {
  projectCache = null
  projectCacheTime = 0
}

/**
 * Fetches the entire project snapshot:
 * - environments
 * - features
 * - segments with rules
 * - feature states per environment
 * Uses a 60s in-memory cache so UI switching and FlagTrace lookups are instant.
 */
export async function getFullProjectData(forceRefresh = false) {
  if (!forceRefresh && projectCache && Date.now() - projectCacheTime < CACHE_TTL_MS) {
    return projectCache
  }

  const project = await getProject()
  const [envData, featureData, segmentData] = await Promise.all([
    get(`/environments/?project=${project.id}`),
    get(`/projects/${project.id}/features/`),
    get(`/projects/${project.id}/segments/`),
  ])

  const environments = items(envData)
  const features = items(featureData)
  const segments = items(segmentData)

  // Fetch feature states across all environments in parallel
  const envStatesEntries = await Promise.all(
    environments.map(async (env) => {
      try {
        const states = items(await get(`/environments/${env.api_key}/featurestates/`))
        return [env.api_key, states]
      } catch (err) {
        console.warn(`Could not fetch feature states for env ${env.name}:`, err.message)
        return [env.api_key, []]
      }
    }),
  )

  const envFeatureStates = Object.fromEntries(envStatesEntries)

  projectCache = {
    project,
    environments,
    features,
    segments,
    envFeatureStates,
  }
  projectCacheTime = Date.now()
  return projectCache
}

/**
 * Updates a feature state in a given environment.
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

    // 2. Fetch the draft feature state
    const fsList = items(
      await get(`/environments/${envId}/features/${featureId}/versions/${draft.uuid}/featurestates/`),
    )
    const targetState = fsList[0]
    if (!targetState) {
      throw new Error('No feature state found inside draft version')
    }

    // 3. Update the state in the draft
    const patchPayload = {}
    if (enabled !== undefined) patchPayload.enabled = enabled
    if (value !== undefined) {
      patchPayload.feature_state_value = typeof value === 'object' ? JSON.stringify(value) : String(value)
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
    payload.feature_state_value = typeof value === 'object' ? JSON.stringify(value) : String(value)
  }
  const result = await patch(`/environments/${envApiKey}/featurestates/${featureStateId}/`, payload)
  invalidateProjectCache()
  return result
}
