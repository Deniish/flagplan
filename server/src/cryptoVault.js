import crypto from 'node:crypto'
import { AsyncLocalStorage } from 'node:async_hooks'

export const VAULT_COOKIE_NAME = 'flagplan_vault'
export const VAULT_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours
export const VAULT_TTL_SECONDS = Math.floor(VAULT_TTL_MS / 1000)

const VAULT_AAD = Buffer.from('flagplan-vault-v1', 'utf8')
const EPHEMERAL_MASTER_SECRET = crypto.randomBytes(32)
const requestContextStorage = new AsyncLocalStorage()

function getMasterKey() {
  const configured = process.env.VAULT_SECRET
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest()
  }
  return EPHEMERAL_MASTER_SECRET
}

export function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin)).digest('hex')
}

export function verifyPinDigest(providedPin, expectedHex) {
  if (!providedPin || typeof providedPin !== 'string' || !expectedHex) {
    return false
  }
  const actualBuf = Buffer.from(hashPin(providedPin), 'hex')
  const expectedBuf = Buffer.from(String(expectedHex), 'hex')
  if (actualBuf.length !== expectedBuf.length) return false
  return crypto.timingSafeEqual(actualBuf, expectedBuf)
}

/**
 * Encrypts user BYOK credentials inside an AES-256-GCM authenticated envelope.
 * Never persists secrets to disk; enforces strict expiration inside AEAD payload.
 */
export function encryptVault(data) {
  const key = getMasterKey()
  const iv = crypto.randomBytes(12)
  const payload = {
    ...data,
    iat: Date.now(),
    exp: Date.now() + VAULT_TTL_MS,
  }
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(VAULT_AAD)
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`
}

/**
 * Decrypts and authenticates an AES-256-GCM vault cookie envelope.
 * Returns null if tampered, expired, or rotated after server restart.
 */
export function decryptVault(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null

  try {
    const iv = Buffer.from(parts[0], 'base64url')
    const authTag = Buffer.from(parts[1], 'base64url')
    const ciphertext = Buffer.from(parts[2], 'base64url')
    if (iv.length !== 12 || authTag.length !== 16) return null

    const decipher = crypto.createDecipheriv('aes-256-gcm', getMasterKey(), iv)
    decipher.setAAD(VAULT_AAD)
    decipher.setAuthTag(authTag)
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    const parsed = JSON.parse(decrypted.toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || !parsed.exp || Date.now() > parsed.exp) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function runWithRequestContext(context, fn) {
  return requestContextStorage.run(context || {}, fn)
}

export function getRequestContext() {
  return requestContextStorage.getStore() || {}
}


/**
 * Signs a stateless session token with HMAC-SHA256 so sessions validate across
 * serverless function cold starts when sharing VAULT_SECRET.
 */
export function signSessionToken(ttlSeconds = VAULT_TTL_SECONDS) {
  const exp = Date.now() + ttlSeconds * 1000
  const nonce = crypto.randomBytes(12).toString('hex')
  const body = `active.${exp}.${nonce}`
  const sig = crypto.createHmac('sha256', getMasterKey()).update(body).digest('base64url')
  return `${body}.${sig}`
}

/**
 * Validates a signed session token envelope and enforces expiration.
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false
  const parts = token.split('.')
  if (parts.length !== 4 || parts[0] !== 'active') return false
  const exp = Number(parts[1])
  if (!Number.isFinite(exp) || Date.now() > exp) return false
  const body = `${parts[0]}.${parts[1]}.${parts[2]}`
  const expectedSig = crypto.createHmac('sha256', getMasterKey()).update(body).digest('base64url')
  const actualBuf = Buffer.from(parts[3], 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (actualBuf.length !== expectedBuf.length) return false
  return crypto.timingSafeEqual(actualBuf, expectedBuf)
}
