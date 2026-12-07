import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectLanguage, deviceCategory, diagnosticTurn, intent } from '../services/copilot-language.mjs'
import { predictDevice } from '../services/copilot.mjs'
import { configureCopilotProvider } from '../services/copilot-provider.mjs'

test('recognizes English, Sinhala, Singlish and mixed-language input', () => {
  for (const [message, language] of [
    ['My laptop is not turning on.', 'en'],
    ['මගේ ලැප්ටොප් එක ඔන් වෙන්නේ නැහැ.', 'si'],
    ['Mage laptop eka on wenne na.', 'singlish'],
    ['Laptop එක charge වෙන්නේ නැහැ', 'si'],
  ]) {
    assert.equal(detectLanguage(message), language)
    assert.equal(deviceCategory(message), 'laptop')
    assert.equal(intent(message), 'diagnose')
  }
  assert.equal(intent('Mage phone eka hadalada?'), 'repairs')
  assert.equal(intent('Ada repair tika kochcharak complete da?'), 'report')
})

test('diagnosis collects device identity and a power-specific follow-up before prediction', () => {
  const first = diagnosticTurn({}, 'My laptop is not turning on.', 'en', 'diagnose')
  assert.match(first.text, /brand and model/)
  const second = diagnosticTurn(first.context, 'Dell Latitude 5420', 'en', 'diagnose')
  assert.match(second.text, /compatible charger/)
  const complete = diagnosticTurn(second.context, 'No lights with a compatible charger', 'en', 'diagnose')
  assert.equal(complete.complete, true)
  assert.equal(complete.context.model, 'Latitude 5420')
  assert.match(complete.context.symptoms, /No lights/)
})

test('intake preparation collects details before creating a draft', () => {
  let context = {}
  let result
  for (const message of ['Create a repair request', 'phone', 'Apple iPhone', 'Screen is cracked', 'Touch still works']) {
    result = diagnosticTurn(context, message, 'en', 'intake')
    context = result.context
  }
  assert.equal(result.complete, true)
  assert.equal(context.mode, 'intake')
  assert.equal(context.category, 'mobile')
})

test('predictor distinguishes unavailable, abstention, and validated advisory response', async () => {
  const record = { category: 'laptop', brand: 'Test', model: 'Fixture', symptoms: 'Power issue', private: 'discard' }
  assert.deepEqual(await predictDevice(null, record), { status: 'unavailable' })
  const origin = new URL('http://127.0.0.1:4191')
  assert.deepEqual(await predictDevice(origin, record, async () => new Response(null, { status: 503 })), { status: 'unavailable' })
  assert.deepEqual(await predictDevice(origin, record, async () => Response.json({ suggestion: null })), { status: 'abstained' })
  assert.deepEqual(await predictDevice(origin, record, async () => Response.json({ suggestion: { fault: 'test' } })), { status: 'unavailable' })
  const output = await predictDevice(origin, record, async (_, options) => {
    assert.deepEqual(Object.keys(JSON.parse(options.body)), ['category', 'brand', 'model', 'symptoms'])
    return Response.json({ model_version: 'test-version', currency: 'LKR',
      suggestion: { fault: 'Test category', estimated_cost_minor: 50, estimated_minutes: 30, recommendations: ['Bench check'] } })
  })
  assert.equal(output.status, 'suggestion')
  assert.equal(output.version, 'test-version')
  assert.equal(output.minutes, 30)
})

test('optional guidance provider stays on loopback and never receives tools or stored records', async () => {
  assert.equal(configureCopilotProvider({}), null)
  assert.throws(() => configureCopilotProvider({ COPILOT_OLLAMA_ORIGIN: 'https://example.test', COPILOT_OLLAMA_MODEL: 'fixture' }), /loopback/)
  const guide = configureCopilotProvider({ COPILOT_OLLAMA_MODEL: 'fixture' }, async (url, options) => {
    assert.equal(url.href, 'http://127.0.0.1:11434/api/chat')
    const body = JSON.parse(options.body)
    assert.equal(body.tools, undefined)
    assert.deepEqual(body.messages.map((message) => message.role), ['system', 'user'])
    assert.equal(body.messages[1].content, 'Generic advice')
    return Response.json({ message: { content: 'Inspect safely.' } })
  })
  assert.equal(await guide('Generic advice', 'en'), 'Inspect safely.')
  const offline = configureCopilotProvider({ COPILOT_OLLAMA_MODEL: 'fixture' }, async () => {
    throw new Error('offline')
  })
  assert.equal(await offline('Generic advice', 'en'), null)
})
