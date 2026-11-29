import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PROPOSALS_DIR = import.meta.url ? path.dirname(fileURLToPath(import.meta.url)) : process.cwd()
const DEFAULT_AUDIT_PATH = path.resolve(PROPOSALS_DIR, '../data/audit.json')
const DEFAULT_TTL_MS = 10 * 60 * 1000 // 10 minutes

export function verifyAdminPin(providedPin, expectedPin) {
  if (!expectedPin || !providedPin || typeof providedPin !== 'string') {
    return false
  }
  const a = crypto.createHash('sha256').update(providedPin).digest()
  const b = crypto.createHash('sha256').update(String(expectedPin)).digest()
  return crypto.timingSafeEqual(a, b)
}

function resolveProposedStatusBadge(change, previousState) {
  const kind = previousState?.kind
  if (kind === 'PARTIAL_ROLLOUT' || (change?.enabled && Number(change?.rolloutPercentage) < 100)) {
    return 'PARTIAL'
  }
  if (kind === 'SEGMENT_OVERRIDE' || change?.type === 'SEGMENT_OVERRIDE') {
    return 'PARTIAL'
  }
  return change?.enabled ? 'ON' : 'OFF'
}

function buildCreatedAuditSummary({ change, featureName, previousState, simulationSummary }) {
  const pct = simulationSummary?.overallPercentage ?? 0
  if (change?.enabled && Number(change?.rolloutPercentage) < 100) {
    const scope = previousState?.targetSegmentName || 'All users'
    return `Proposed PARTIAL (${change.rolloutPercentage}% of ${scope}) on ${featureName} (${pct}% blast radius)`
  }
  if (change?.type === 'SEGMENT_OVERRIDE') {
    const segLabel = previousState?.segmentName || `segment #${change.segmentId}`
    return `Proposed ${change.enabled ? 'ON' : 'OFF'} override (${segLabel}) on ${featureName} (${pct}% blast radius)`
  }
  return `Proposed ${change?.enabled ? 'ON' : 'OFF'} on ${featureName} (${pct}% blast radius)`
}

export function createProposalStore({
  auditFilePath = process.env.AUDIT_LOG_PATH || DEFAULT_AUDIT_PATH,
  ttlMs = DEFAULT_TTL_MS,
} = {}) {
  const proposals = new Map()

  function ensureAuditDir() {
    fs.mkdirSync(path.dirname(auditFilePath), { recursive: true })
  }

  function readAuditLog() {
    try {
      if (!fs.existsSync(auditFilePath)) return []
      const raw = fs.readFileSync(auditFilePath, 'utf8').trim()
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  function appendAuditEvent({
    eventType,
    proposalId,
    featureId,
    featureName,
    envApiKey,
    envName,
    statusBadge = null,
    summary,
  }) {
    ensureAuditDir()
    const events = readAuditLog()
    const entry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      eventType, // 'created' | 'approved' | 'applied' | 'reverted' | 'rejected' | 'expired'
      proposalId,
      featureId,
      featureName,
      envApiKey,
      envName,
      statusBadge,
      summary,
    }
    events.push(entry)
    fs.writeFileSync(auditFilePath, JSON.stringify(events, null, 2), 'utf8')
    return entry
  }

  function createProposal({
    envApiKey,
    envName,
    featureId,
    featureName,
    change,
    previousState,
    simulationSummary,
  }) {
    const now = Date.now()
    const proposal = {
      id: crypto.randomUUID(),
      createdAt: new Date(now).toISOString(),
      expiresAt: now + ttlMs,
      expiresAtIso: new Date(now + ttlMs).toISOString(),
      envApiKey,
      envName,
      featureId: Number(featureId),
      featureName,
      change: { ...change },
      previousState: { ...previousState },
      simulationSummary,
      status: 'PENDING',
    }
    proposals.set(proposal.id, proposal)

    appendAuditEvent({
      eventType: 'created',
      proposalId: proposal.id,
      featureId: proposal.featureId,
      featureName: proposal.featureName,
      envApiKey: proposal.envApiKey,
      envName: proposal.envName,
      statusBadge: resolveProposedStatusBadge(proposal.change, proposal.previousState),
      summary: buildCreatedAuditSummary({
        change: proposal.change,
        featureName: proposal.featureName,
        previousState: proposal.previousState,
        simulationSummary,
      }),
    })

    return proposal
  }

  function getProposal(id) {
    return proposals.get(id) || null
  }

  function saveProposal(proposal) {
    if (proposal?.id) proposals.set(proposal.id, proposal)
    return proposal
  }

  function listProposals() {
    return Array.from(proposals.values())
  }

  function getActivity() {
    const events = readAuditLog()
    return events
      .slice()
      .reverse()
      .map((ev) => {
        const proposal = proposals.get(ev.proposalId)
        return {
          ...ev,
          proposalStatus: proposal?.status || null,
        }
      })
  }

  return {
    createProposal,
    getProposal,
    saveProposal,
    listProposals,
    appendAuditEvent,
    readAuditLog,
    getActivity,
  }
}

/**
 * Durable proposal & audit store backed by a Netlify Blobs store handle
 * (`getStore({ name: 'flagplan-state', consistency: 'strong' })`).
 */
export function createNetlifyProposalStore(blobStore, { ttlMs = DEFAULT_TTL_MS } = {}) {
  const AUDIT_KEY = 'audit/events.json'
  const proposalKey = (id) => `proposals/${id}.json`

  async function readAuditLog() {
    try {
      const parsed = await blobStore.get(AUDIT_KEY, { type: 'json' })
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  async function appendAuditEvent({
    eventType,
    proposalId,
    featureId,
    featureName,
    envApiKey,
    envName,
    statusBadge = null,
    summary,
  }) {
    const events = await readAuditLog()
    const entry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      eventType,
      proposalId,
      featureId,
      featureName,
      envApiKey,
      envName,
      statusBadge,
      summary,
    }
    events.push(entry)
    // Retain most recent 500 events cleanly in blob JSON
    const trimmed = events.slice(-500)
    await blobStore.setJSON(AUDIT_KEY, trimmed)
    return entry
  }

  async function createProposal({
    envApiKey,
    envName,
    featureId,
    featureName,
    change,
    previousState,
    simulationSummary,
  }) {
    const now = Date.now()
    const proposal = {
      id: crypto.randomUUID(),
      createdAt: new Date(now).toISOString(),
      expiresAt: now + ttlMs,
      expiresAtIso: new Date(now + ttlMs).toISOString(),
      envApiKey,
      envName,
      featureId: Number(featureId),
      featureName,
      change: { ...change },
      previousState: { ...previousState },
      simulationSummary,
      status: 'PENDING',
    }
    await blobStore.setJSON(proposalKey(proposal.id), proposal)
    await appendAuditEvent({
      eventType: 'created',
      proposalId: proposal.id,
      featureId: proposal.featureId,
      featureName: proposal.featureName,
      envApiKey: proposal.envApiKey,
      envName: proposal.envName,
      statusBadge: resolveProposedStatusBadge(proposal.change, proposal.previousState),
      summary: buildCreatedAuditSummary({
        change: proposal.change,
        featureName: proposal.featureName,
        previousState: proposal.previousState,
        simulationSummary,
      }),
    })
    return proposal
  }

  async function getProposal(id) {
    try {
      return await blobStore.get(proposalKey(id), { type: 'json' })
    } catch {
      return null
    }
  }

  async function saveProposal(proposal) {
    if (proposal?.id) {
      await blobStore.setJSON(proposalKey(proposal.id), proposal)
    }
    return proposal
  }

  async function getActivity() {
    const events = await readAuditLog()
    const recent = events.slice(-100).reverse()
    const statusMap = new Map()
    await Promise.all(
      [...new Set(recent.map((e) => e.proposalId).filter(Boolean))].map(async (pid) => {
        const p = await getProposal(pid)
        if (p?.status) statusMap.set(pid, p.status)
      }),
    )
    return recent.map((ev) => ({
      ...ev,
      proposalStatus: statusMap.get(ev.proposalId) || null,
    }))
  }

  return {
    createProposal,
    getProposal,
    saveProposal,
    appendAuditEvent,
    readAuditLog,
    getActivity,
  }
}
