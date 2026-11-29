import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.join(__dirname, 'dist')

const PORT = Number(process.env.VITE_PORT) || 5174
const HOST = process.env.HOST || '127.0.0.1'
const API_PREFIX = process.env.VITE_API_PREFIX || '/api'
const FLAGPLAN_API_URL = (process.env.VITE_FLAGPLAN_API_URL || 'http://127.0.0.1:8787').replace(/\/$/, '')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

async function proxyToFlagplan(req, res) {
  try {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined

    const headers = {}
    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type']
    if (req.headers.cookie) headers.cookie = req.headers.cookie

    const targetUrl = `${FLAGPLAN_API_URL}${req.url}`
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? body : undefined,
    })

    const resBuf = Buffer.from(await upstream.arrayBuffer())
    const outHeaders = {
      'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    }
    const upstreamSetCookies = upstream.headers.getSetCookie ? upstream.headers.getSetCookie() : []
    if (upstreamSetCookies.length > 0) {
      outHeaders['set-cookie'] = upstreamSetCookies
    }
    res.writeHead(upstream.status, outHeaders)
    res.end(resBuf)
  } catch {
    res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'FlagPlan backend is unreachable.' }))
  }
}

async function serveStatic(req, res) {
  const reqPath = (req.url || '/').split('?')[0]
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '')
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath)

  try {
    const stat = await fs.stat(filePath)
    if (stat.isDirectory()) filePath = path.join(filePath, 'index.html')
    const data = await fs.readFile(filePath)
    const ext = path.extname(filePath)
    res.writeHead(200, { 'content-type': MIME_TYPES[ext] || 'application/octet-stream' })
    res.end(data)
  } catch {
    try {
      const indexHtml = await fs.readFile(path.join(DIST_DIR, 'index.html'))
      res.writeHead(200, { 'content-type': MIME_TYPES['.html'] })
      res.end(indexHtml)
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('Build not found. Run npm run build first.')
    }
  }
}

const server = http.createServer((req, res) => {
  if ((req.url || '').startsWith(API_PREFIX)) {
    return void proxyToFlagplan(req, res)
  }
  return void serveStatic(req, res)
})

server.listen(PORT, HOST, () => {
  console.log(`Atelier Studio storefront listening on http://${HOST}:${PORT}`)
})
