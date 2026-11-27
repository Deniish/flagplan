import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_AUDIT_PATH = path.resolve(__dirname, '../data/audit.json')
const DEFAULT_TTL_MS = 10 * 60 * 1000 // 10 minutes

export function verifyAdminPin(providedPin, expectedPin) {
  if (!expectedPin || !providedPin || typeof providedPin !== 'string') {
    return false
  }
  const a = crypto.createHash('sha256').update(providedPin).digest()
  const b = crypto.createHash('sha256').update(String(expectedPin)).digest()
  return crypto.timingSafeEqual(a, b)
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
      summary: `Proposed ${proposal.change.enabled ? 'ENABLE' : 'DISABLE'} on ${proposal.featureName} (${simulationSummary.overallPercentage}% blast radius)`,
    })

    return proposal
  }

  function getProposal(id) {
    return proposals.get(id) || null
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
    listProposals,
    appendAuditEvent,
    readAuditLog,
    getActivity,
  }
}
