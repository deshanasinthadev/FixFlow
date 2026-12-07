import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, issueToken, verifyPassword, verifyToken } from '../authentication/jwt-and-passwords.mjs'

test('Argon2id salts passwords and accepts only the original password', async () => {
  const password = 'fixture password only'
  const encoded = await hashPassword(password)
  assert.notEqual(encoded, await hashPassword(password))
  assert.equal(await verifyPassword(password, encoded), true)
  assert.equal(await verifyPassword(password + ' changed', encoded), false)
})

test('JWT validation checks signature, expiry and canonical token structure', () => {
  const secret = 'test-only-key-not-for-any-deployment'
  const token = issueToken('account-id', secret, 1000)
  assert.equal(verifyToken(token, secret, 1001), 'account-id')
  assert.equal(verifyToken(token, secret, 1900), null)
  assert.equal(verifyToken(token, secret + ' other', 1001), null)
  assert.equal(verifyToken(token + '.extra', secret, 1001), null)
  assert.equal(verifyToken(token.slice(0, -5), secret, 1001), null)
})
