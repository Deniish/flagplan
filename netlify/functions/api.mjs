import { EventEmitter } from 'node:events'
import { IncomingMessage } from 'node:http'
import { Duplex } from 'node:stream'
import { getStore } from '@netlify/blobs'
import { createApp } from '../../server/src/app.js'
import { createNetlifyProposalStore } from '../../server/src/proposals.js'

/**
 * Bridges Web Request/Response objects to an Express application instance so
 * Helmet, express.json, rate limiting, and multi-Set-Cookie responses behave
 * identically on Netlify Functions and local Node servers.
 */
export async function invokeExpressWithWebRequest(app, webReq, context = {}) {
  const urlObj = new URL(webReq.url)
  const method = (webReq.method || 'GET').toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const rawBody = hasBody ? Buffer.from(await webReq.arrayBuffer()) : Buffer.alloc(0)

  const reqHeaders = {}
  for (const [k, v] of webReq.headers.entries()) {
    reqHeaders[k.toLowerCase()] = v
  }
  if (rawBody.length > 0 && !reqHeaders['content-length']) {
    reqHeaders['content-length'] = String(rawBody.length)
  }
  if (reqHeaders['content-length']) {
    delete reqHeaders['transfer-encoding']
  }
  if (!reqHeaders['x-forwarded-proto']) {
    reqHeaders['x-forwarded-proto'] = urlObj.protocol.replace(':', '')
  }

  const remoteIp =
    context?.ip || reqHeaders['x-nf-client-connection-ip'] || reqHeaders['x-forwarded-for'] || '127.0.0.1'

  const sock = new Duplex({
    read() {},
    write(_chunk, _encoding, cb) {
      cb()
    },
  })
  sock.remoteAddress = String(remoteIp).split(',')[0].trim()
  sock.encrypted = urlObj.protocol === 'https:'
  sock.setTimeout = () => sock

  const nodeReq = new IncomingMessage(sock)
  nodeReq._read = () => {}
  nodeReq.url = `${urlObj.pathname}${urlObj.search}`
  nodeReq.originalUrl = nodeReq.url
  nodeReq.method = method
  nodeReq.headers = reqHeaders
  nodeReq.httpVersion = '1.1'
  nodeReq.httpVersionMajor = 1
  nodeReq.httpVersionMinor = 1
  nodeReq.connection = sock

  if (rawBody.length > 0) {
    nodeReq.push(rawBody)
  }
  nodeReq.push(null)

  return await new Promise((resolve, reject) => {
    const res = new EventEmitter()
    const headerStore = new Map()
    const chunks = []
    let statusCode = 200
    let finished = false

    res.locals = {}
    res.headersSent = false
    res.finished = false
    res.writableEnded = false
    res.req = nodeReq

    Object.defineProperty(res, 'statusCode', {
      get() {
        return statusCode
      },
      set(code) {
        statusCode = Number(code) || 200
      },
    })

    res.setHeader = (name, value) => {
      const key = String(name).toLowerCase()
      headerStore.set(key, { name: String(name), value })
      return res
    }

    res.appendHeader = (name, value) => {
      const key = String(name).toLowerCase()
      const prev = headerStore.get(key)?.value
      if (prev === undefined) {
        return res.setHeader(name, value)
      }
      const combined = Array.isArray(prev)
        ? [...prev, ...(Array.isArray(value) ? value : [value])]
        : [prev, ...(Array.isArray(value) ? value : [value])]
      headerStore.set(key, { name: String(name), value: combined })
      return res
    }

    res.getHeader = (name) => headerStore.get(String(name).toLowerCase())?.value
    res.hasHeader = (name) => headerStore.has(String(name).toLowerCase())
    res.removeHeader = (name) => {
      headerStore.delete(String(name).toLowerCase())
    }
    res.getHeaderNames = () => Array.from(headerStore.keys())
    res.getHeaders = () => {
      const out = {}
      for (const [k, v] of headerStore.entries()) out[k] = v.value
      return out
    }

    res.writeHead = (code, statusMsgOrHeaders, maybeHeaders) => {
      statusCode = Number(code) || 200
      const hdrs =
        typeof statusMsgOrHeaders === 'object' && statusMsgOrHeaders !== null
          ? statusMsgOrHeaders
          : maybeHeaders
      if (hdrs && typeof hdrs === 'object') {
        for (const [k, v] of Object.entries(hdrs)) {
          res.setHeader(k, v)
        }
      }
      res.headersSent = true
      return res
    }

    res.write = (chunk, encoding) => {
      if (finished) return false
      res.headersSent = true
      if (chunk != null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding || 'utf8'))
      }
      return true
    }

    res.end = (chunk, encoding) => {
      if (finished) return res
      if (chunk != null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding || 'utf8'))
      }
      finished = true
      res.headersSent = true
      res.finished = true
      res.writableEnded = true
      res.emit('finish')

      const webHeaders = new Headers()
      for (const { name, value } of headerStore.values()) {
        if (Array.isArray(value)) {
          for (const item of value) {
            webHeaders.append(name, String(item))
          }
        } else if (value !== undefined) {
          webHeaders.set(name, String(value))
        }
      }

      const bodyBuffer = chunks.length > 0 ? Buffer.concat(chunks) : null
      resolve(
        new Response(method === 'HEAD' ? null : bodyBuffer, {
          status: statusCode,
          headers: webHeaders,
        }),
      )
      return res
    }

    app.handle(nodeReq, res, (err) => {
      if (err) {
        if (!finished) reject(err)
        return
      }
      if (!finished) {
        res.statusCode = 404
        res.end('Not found')
      }
    })
  })
}

let cachedApp = null

function getServerlessApp() {
  if (cachedApp) return cachedApp
  const blobStore = getStore({ name: 'flagplan-state', consistency: 'strong' })
  const proposalStore = createNetlifyProposalStore(blobStore)
  cachedApp = createApp({ proposalStore, clientDist: null })
  return cachedApp
}

export default async (req, context) => {
  const app = getServerlessApp()
  return invokeExpressWithWebRequest(app, req, context)
}

export const config = {
  path: '/api/*',
}
