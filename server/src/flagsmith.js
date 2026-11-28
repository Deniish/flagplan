// Thin Management API client. Server-side only: the token must never reach the browser.
function getBaseUrl() {
  return process.env.FLAGSMITH_API_URL || 'https://api.flagsmith.com/api/v1'
}

async function call(method, path, body) {
  const token = process.env.FLAGSMITH_MANAGEMENT_TOKEN
  if (!token) throw new Error('FLAGSMITH_MANAGEMENT_TOKEN is missing. Add it to server/.env')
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
 * Fetches the entire project snapshot:
 * - environments
 * - features
 * - segments with rules
 * - feature states per environment
 * - real segment overrides per feature per environment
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

  projectCache = {
    project,
    environments,
    features,
    segments,
    envFeatureStates,
    envSegmentOverrides,
  }
  projectCacheTime = Date.now()
  return projectCache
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
