import { argon2, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(argon2)
const parameters = { parallelism: 1, memory: 19456, passes: 2, tagLength: 32 }

export async function hashPassword(password, salt = randomBytes(16)) {
  const hash = await derive('argon2id', { ...parameters, message: password, nonce: salt })
  return `${salt.toString('hex')}:${hash.toString('hex')}`
}

export async function verifyPassword(password, stored) {
  if (!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored)) return false
  const actual = await hashPassword(password, Buffer.from(stored.slice(0, 32), 'hex'))
  return timingSafeEqual(Buffer.from(actual), Buffer.from(stored))
}

const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
const sign = (value, secret) => createHmac('sha256', secret).update(value).digest('base64url')

export function issueToken(id, secret, now = Math.floor(Date.now() / 1000)) {
  const claims = Buffer.from(JSON.stringify({ sub: id, jti: randomUUID(), iss: 'fixflow', aud: 'fixflow-web', exp: now + 900 })).toString('base64url')
  const message = `${header}.${claims}`
  return `${message}.${sign(message, secret)}`
}

export function verifyToken(token, secret, now = Math.floor(Date.now() / 1000)) {
  return verifyTokenClaims(token, secret, now)?.sub ?? null
}

export const tokenDigest = (token) => createHash('sha256').update(token).digest()

export function verifyTokenClaims(token, secret, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 2048) return null
  const [head, body, signature, extra] = token.split('.')
  if (extra !== undefined || head !== header || !body || !/^[\w-]{43}$/.test(signature ?? '')) return null
  if (!timingSafeEqual(Buffer.from(sign(`${head}.${body}`, secret)), Buffer.from(signature))) return null
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url'))
    return claims.iss === 'fixflow' && claims.aud === 'fixflow-web' && typeof claims.sub === 'string'
      && Number.isSafeInteger(claims.exp) && claims.exp > now ? claims : null
  } catch {
    return null
  }
}
