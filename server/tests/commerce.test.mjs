import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wholeNumber } from '../services/commerce.mjs'
import { computeDocument } from '../../frontend/connected/src/domain/calculations.ts'

const badRequest = (status, message) => Object.assign(new Error(message), { status })

test('money input rejects empty, fractional, negative and unsafe amounts', () => {
  assert.equal(wholeNumber('123', 1, 1000, badRequest), 123)
  for (const value of ['', ' ', '12.75', '1e3', -1, 1_000_001, null, true, Infinity]) {
    assert.throws(() => wholeNumber(value, 1, 1000, badRequest), { status: 400 })
  }
})

test('connected invoice uses the existing calculation with integer minor units', () => {
  const invoice = computeDocument({ labourCost: 4050, partsCost: 1250, discount: 400 }, false)
  assert.equal(invoice.total, 4900)
  assert.equal(invoice.taxAmount, 0)
})
