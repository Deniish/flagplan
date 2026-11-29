import http from 'node:http'
import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { createNetlifyProposalStore } from '../src/proposals.js'
import { signSessionToken, verifySessionToken } from '../src/cryptoVault.js'
import { invokeExpressWithWebRequest } from '../../netlify/functions/api.mjs'

function createMockBlobStore() {
  const kv = new Map()
  return {
    kv,
    async get(key, opts) {
      if (!kv.has(key)) return null
      const raw = kv.get(key)
      return opts?.type === 'json' ? JSON.parse(raw) : raw
    },
    async setJSON(key, value) {
      kv.set(key, JSON.stringify(value))
    },
  }
}

function startMockFlagsmith() {
  const state = {
    enabled: false,
    projects: [{ id: 100, name: 'MockServerlessProj', organisation: 1 }],
  }

  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json')
      const url = (req.url || '/').split('?')[0]
      if (url === '/api/v1/organisations/' && req.method === 'GET') {
        return res.end(JSON.stringify([{ id: 1, name: 'Mock Org' }]))
      }
      if (url === '/api/v1/organisations/1/users/' && req.method === 'GET') {
        return res.end(JSON.stringify([{ id: 1, email: 'owner@mock.dev', first_name: 'Mock', last_name: 'Owner', role: 'ADMIN' }]))
      }
      if (url === '/api/v1/projects/' && req.method === 'GET') {
        return res.end(JSON.stringify(state.projects))
      }
      if (url === '/api/v1/projects/100/user-permissions/' && req.method === 'GET') {
        return res.end(JSON.stringify([]))
      }
      if (url === '/api/v1/environments/' && req.method === 'GET') {
        return res.end(JSON.stringify([{ id: 201, name: 'Production', api_key: 'env_prod_key', use_v2_feature_versioning: false }]))
      }
      if (url === '/api/v1/projects/100/features/' && req.method === 'GET') {
        return res.end(JSON.stringify([{ id: 301, name: 'new_checkout', description: 'Checkout toggle', default_enabled: false }]))
      }
      if (url === '/api/v1/projects/100/segments/' && req.method === 'GET') {
        return res.end(JSON.stringify([]))
      }
      if (url === '/api/v1/environments/env_prod_key/document/' && req.method === 'GET') {
        return res.end(JSON.stringify({ id: 201, api_key: 'env_prod_key', feature_states: [], project: { id: 100, segments: [] } }))
      }
      if (url === '/api/v1/environments/env_prod_key/featurestates/' && req.method === 'GET') {
        return res.end(JSON.stringify([{ id: 401, feature: 301, enabled: state.enabled, feature_state_value: null }]))
      }
      if (url === '/api/v1/environments/env_prod_key/featurestates/401/' && req.method === 'PATCH') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
        state.enabled = Boolean(body.enabled)
        return res.end(JSON.stringify({ id: 401, feature: 301, enabled: state.enabled, feature_state_value: null }))
      }
      res.statusCode = 404
      res.end(JSON.stringify({ error: 'Not mocked: ' + url }))
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, url: `http://127.0.0.1:${addr.port}/api/v1`, state })
    })
  })
}

describe('Serverless Netlify adapter & Blobs persistence', () => {
  let mock
  let prevVaultSecret

  before(async () => {
    prevVaultSecret = process.env.VAULT_SECRET
    process.env.VAULT_SECRET = 'test-netlify-vault-secret-32-chars-ok'
    mock = await startMockFlagsmith()
  })

  after(async () => {
    if (prevVaultSecret === undefined) delete process.env.VAULT_SECRET
    else process.env.VAULT_SECRET = prevVaultSecret
    await new Promise((r) => mock.server.close(r))
  })

  beforeEach(() => {
    mock.state.enabled = false
  })

  it('signs and verifies stateless HMAC session tokens cleanly', () => {
    const valid = signSessionToken(60)
    assert.equal(verifySessionToken(valid), true)
    assert.equal(verifySessionToken(`${valid}tampered`), false)
    assert.equal(verifySessionToken('logged_out'), false)
    const expired = signSessionToken(-5)
    assert.equal(verifySessionToken(expired), false)
  })

  it('persists proposals, approval, activity, and vault cookies across cold-start instances', async () => {
    const blobs = createMockBlobStore()
    const coldStartA = createApp({
      proposalStore: createNetlifyProposalStore(blobs),
      clientDist: null,
    })

    // 1. Health + unconfigured session check via HTTPS Web Request
    const healthRes = await invokeExpressWithWebRequest(
      coldStartA,
      new Request('https://flagplan-demo.netlify.app/api/health'),
      { ip: '203.0.113.5' },
    )
    assert.equal(healthRes.status, 200)
    assert.equal((await healthRes.json()).ok, true)

    // 2. Register BYOK workspace -> sets BOTH Secure HttpOnly cookies
    const regRes = await invokeExpressWithWebRequest(
      coldStartA,
      new Request('https://flagplan-demo.netlify.app/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flagsmithToken: 'token-serverless-test',
          flagsmithApiUrl: mock.url,
          projectName: 'MockServerlessProj',
          geminiKey: '',
          adminPin: '9876',
          confirmAdminPin: '9876',
          demoMode: false,
          host: '127.0.0.1',
          port: 8787,
        }),
      }),
      { ip: '203.0.113.5' },
    )
    assert.equal(regRes.status, 201)
    const setCookies = regRes.headers.getSetCookie ? regRes.headers.getSetCookie() : []
    assert.ok(setCookies.some((c) => c.startsWith('flagplan_vault=') && c.includes('Secure')))
    assert.ok(setCookies.some((c) => c.startsWith('flagplan_session=') && c.includes('Secure')))
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ')

    // 3. Create proposal on instance A
    const createRes = await invokeExpressWithWebRequest(
      coldStartA,
      new Request('https://flagplan-demo.netlify.app/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
        body: JSON.stringify({
          envApiKey: 'env_prod_key',
          featureId: 301,
          change: {
            type: 'ENV_DEFAULT',
            featureId: 301,
            envApiKey: 'env_prod_key',
            enabled: true,
            segmentId: null,
            rolloutPercentage: 100,
          },
        }),
      }),
    )
    assert.equal(createRes.status, 201)
    const { proposal } = await createRes.json()

    // 4. Switch to a brand new cold-start instance B sharing ONLY Blobs + cookies
    const coldStartB = createApp({
      proposalStore: createNetlifyProposalStore(blobs),
      clientDist: null,
    })

    const sessionResB = await invokeExpressWithWebRequest(
      coldStartB,
      new Request('https://flagplan-demo.netlify.app/api/auth/session', {
        headers: { Cookie: cookieHeader },
      }),
    )
    const sessionB = await sessionResB.json()
    assert.equal(sessionB.authenticated, true)
    assert.equal(sessionB.hasVault, true)

    const approveResB = await invokeExpressWithWebRequest(
      coldStartB,
      new Request(`https://flagplan-demo.netlify.app/api/proposals/${proposal.id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'x-admin-pin': '9876',
        },
        body: '{}',
      }),
    )
    assert.equal(approveResB.status, 200)
    assert.equal(mock.state.enabled, true)

    const activityResB = await invokeExpressWithWebRequest(
      coldStartB,
      new Request('https://flagplan-demo.netlify.app/api/activity', {
        headers: { Cookie: cookieHeader },
      }),
    )
    const activityB = await activityResB.json()
    assert.ok(activityB.events.some((e) => e.eventType === 'applied' && e.proposalStatus === 'APPLIED'))

    const revertResB = await invokeExpressWithWebRequest(
      coldStartB,
      new Request(`https://flagplan-demo.netlify.app/api/proposals/${proposal.id}/revert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
          'x-admin-pin': '9876',
        },
        body: '{}',
      }),
    )
    assert.equal(revertResB.status, 200)
    assert.equal(mock.state.enabled, false)
  })
})
