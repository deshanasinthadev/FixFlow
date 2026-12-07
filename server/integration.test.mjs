import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { hashPassword } from './auth.mjs'
import { connect } from './database.mjs'

const database = process.env.FIXFLOW_TEST_MYSQL_DATABASE

test('connected repair, stock, quality check, notification, chat, invoice and payment workflow', {
  skip: !database && 'Set FIXFLOW_TEST_MYSQL_DATABASE to an isolated test schema',
  timeout: 30_000,
}, async (t) => {
  assert.match(database, /^fixflow_test(?:_[a-z0-9]+)?$/)
  const port = Number(process.env.FIXFLOW_TEST_PORT ?? 14190)
  const base = `http://127.0.0.1:${port}`
  const env = {
    ...process.env, PORT: String(port), MYSQL_DATABASE: database, ML_ORIGIN: '',
    JWT_SECRET: randomUUID() + randomUUID(), FRONTEND_ORIGIN: 'http://127.0.0.1:4179',
  }
  const child = spawn(process.execPath, ['index.mjs'], {
    cwd: new URL('.', import.meta.url), env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  })
  let log = ''
  child.stdout.on('data', (chunk) => { log += chunk })
  child.stderr.on('data', (chunk) => { log += chunk })
  t.after(() => child.kill())
  for (let attempt = 0; attempt < 50 && !log.includes('listening on loopback'); attempt++) {
    if (child.exitCode !== null) break
    await delay(100)
  }
  assert.match(log, /FixFlow API listening on loopback/)

  const password = randomUUID()
  const nonce = randomUUID()
  async function request(path, token, payload, expected = 200) {
    const response = await fetch(base + path, {
      method: payload ? 'POST' : 'GET',
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(payload && { 'Content-Type': 'application/json' }) },
      body: payload ? JSON.stringify(payload) : undefined,
    })
    const result = await response.json()
    assert.equal(response.status, expected, `${path} ${JSON.stringify(result)}`)
    return result
  }
  const db = connect(env)
  t.after(() => db.end())
  async function staff(role) {
    const email = `${role}-${nonce}@example.test`
    await db.execute('INSERT INTO accounts (id,email,display_name,password_hash,role) VALUES (?,?,?,?,?)',
      [randomUUID(), email, role, await hashPassword(password), role])
    return request('/api/login', null, { email, password })
  }

  await request('/api/health')
  await request('/api/repairs', null, null, 401)
  const customer = await request('/api/register', null, { email: `a-${nonce}@example.test`, name: 'QA customer', password }, 201)
  const outsider = await request('/api/register', null, { email: `b-${nonce}@example.test`, name: 'QA outsider', password }, 201)
  const admin = await staff('admin')
  const technician = await staff('technician')
  const repair = await request('/api/repairs', customer.token, {
    category: 'laptop', brand: 'QA', model: 'Fixture', complaint: 'Does not power on',
  }, 201)
  const path = `/api/repairs/${repair.id}`
  await request(path + '/history', outsider.token, null, 404)
  await request(path + '/messages', outsider.token, { message: 'Unrelated request' }, 404)
  await request('/api/availability', technician.token, { available: 'on', specializations: 'laptop', skills: nonce, capacity: 480 })
  await request(path + '/assignment', admin.token, { duration: 45, skills: nonce })
  assert.ok((await request('/api/repairs', technician.token)).some((row) => row.id === repair.id))
  await request(path + '/diagnosis', technician.token, {}, 503)
  const part = await request('/api/inventory', admin.token, {
    sku: nonce, name: 'QA power jack', unit_price_minor: 22000, reorder_level: 1,
  }, 201)
  await request(`/api/inventory/${part.id}/stock`, admin.token, { quantity: 2 })
  await request(path + '/history', technician.token, { status: 'diagnosing' }, 201)
  await request(path + '/parts', technician.token, { part_id: part.id, quantity: 3 }, 409)
  await request(path + '/parts', technician.token, { part_id: part.id, quantity: 1 }, 201)
  assert.equal((await request('/api/inventory', admin.token)).find((row) => row.id === part.id).quantity, 1)
  await request(path + '/messages', customer.token, { message: 'Please let me know when it is ready.' }, 201)
  assert.equal((await request(path + '/messages', technician.token)).length, 1)
  await request(path + '/history', technician.token, { status: 'repairing' }, 201)
  await request(path + '/history', technician.token, { status: 'testing' }, 201)
  await request(path + '/history', technician.token, { status: 'completed' }, 409)
  await request(path + '/checks', technician.token, { result: 'pass', notes: 'Power up verified' }, 201)
  await request(path + '/history', technician.token, { status: 'completed' }, 201)
  await request(path + '/invoice', admin.token, { labour_minor: 10000, discount_minor: 2000 }, 201)
  await request(path + '/payments', admin.token, { amount_minor: 10000, method: 'cash', reference: nonce }, 201)
  const invoice = await request(path + '/invoice', customer.token)
  assert.equal(Number(invoice.total_minor), 30000)
  assert.equal(invoice.due_minor, 20000)
  await request(path + '/payments', admin.token, { amount_minor: 10000, method: 'cash', reference: nonce }, 409)
  const alerts = await request('/api/notifications', customer.token)
  assert.ok(alerts.some((alert) => alert.message.includes('invoice')))
  await request(`/api/notifications/${alerts[0].id}/read`, customer.token, {})
  const chat = await request('/api/copilot/conversations', customer.token, {}, 201)
  const conversation = `/api/copilot/conversations/${chat.id}`
  await request(conversation, outsider.token, null, 404)
  const send = (text) => request(conversation + '/messages', customer.token, { text, language: 'en' })
  const tracked = await send(`Track repair status ${repair.id}`)
  assert.equal(tracked.messages.at(-1).content.rows[0].id, repair.id)
  const denied = await send('Show business revenue')
  assert.equal(denied.messages.at(-1).content.totals, undefined)
  const before = (await request('/api/repairs', customer.token)).length
  for (const message of ['Create a repair request', 'tablet', 'QA Tab', 'Damaged screen']) await send(message)
  const proposal = (await send('Touch still works')).messages.at(-1).content
  assert.equal(proposal.kind, 'action')
  assert.equal((await request('/api/repairs', customer.token)).length, before)
  await request(conversation + '/action', outsider.token, { id: proposal.action, decision: 'confirm' }, 404)
  await request(conversation + '/action', customer.token, { id: proposal.action, decision: 'confirm' })
  assert.equal((await request('/api/repairs', customer.token)).length, before + 1)
  await request(conversation + '/action', customer.token, { id: proposal.action, decision: 'confirm' }, 409)
  const staffChat = await request('/api/copilot/conversations', admin.token, {}, 201)
  const staffConversation = `/api/copilot/conversations/${staffChat.id}`
  const summary = await request(staffConversation + '/messages', admin.token, { text: 'Show today’s revenue' })
  assert.ok(Number(summary.messages.at(-1).content.totals.revenue) >= 10000)
  const stock = await request(staffConversation + '/messages', admin.token, { text: 'Which spare parts are low stock?' })
  assert.ok(stock.messages.at(-1).content.rows.some((item) => item.sku === nonce))
  const review = (await request(staffConversation + '/messages', admin.token, {
    text: `add diagnosis ${repair.id} | QA power fault | Verified manually`,
  })).messages.at(-1).content
  assert.equal(review.kind, 'action')
  await request(staffConversation + '/action', admin.token, { id: review.action, decision: 'confirm' })
  assert.equal((await request(path + '/diagnosis', admin.token))[0].fault, 'QA power fault')
  await request(conversation + '/delete', customer.token, {})
  await request(conversation, customer.token, null, 404)
})
