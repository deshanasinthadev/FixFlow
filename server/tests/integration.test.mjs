import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { hashPassword } from '../authentication/jwt-and-passwords.mjs'
import { connect } from '../config/mysql-connection.mjs'
import { expenseReceipts } from '../services/expense-receipts.mjs'
import { repairPhotos } from '../services/repair-photos.mjs'

const database = process.env.FIXFLOW_TEST_MYSQL_DATABASE

test('connected repair, stock, quality check, notification, chat, invoice and payment workflow', {
  skip: !database && 'Set FIXFLOW_TEST_MYSQL_DATABASE to an isolated test schema',
  timeout: 60_000,
}, async (t) => {
  assert.match(database, /^fixflow_test(?:_[a-z0-9]+)?$/)
  const port = Number(process.env.FIXFLOW_TEST_PORT ?? 14190)
  const base = `http://127.0.0.1:${port}`
  const env = {
    ...process.env, PORT: String(port), MYSQL_DATABASE: database, ML_ORIGIN: '', FIXFLOW_DEMO_MODE: '', FIXFLOW_STORAGE_BUCKET: '',
    JWT_SECRET: randomUUID() + randomUUID(), FRONTEND_ORIGIN: 'http://127.0.0.1:4179',
  }
  const child = spawn(process.execPath, ['index.mjs'], {
    cwd: new URL('..', import.meta.url), env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  })
  let log = ''
  child.stdout.on('data', (chunk) => { log += chunk })
  child.stderr.on('data', (chunk) => { log += chunk })
  t.after(() => child.kill())
  for (let attempt = 0; attempt < 150 && !log.includes('listening on loopback'); attempt++) {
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
  const receiptedExpense = await request('/api/expenses', admin.token, {
    amount: 25000, category: 'rent', description: 'QA receipt fixture', method: 'cash', spentAt: '2026-01-01',
  }, 201)
  const receiptPath = '/api/expenses/' + receiptedExpense.id + '/receipt'
  await request(receiptPath, technician.token, null, 403)
  await request(receiptPath, admin.token, null, 503)
  const objects = new Map()
  const receiptStorage = {
    upload: async (key, bytes) => { objects.set(key, bytes) },
    download: async (key) => objects.get(key),
  }
  const attach = async (method, payload) => {
    let result
    await expenseReceipts({
      db, user: admin, path: receiptPath, method, receiptStorage, readReceiptBody: async () => payload,
      send: (status, value) => { result = { status, value } },
    })
    return result
  }
  const pdf = { fileName: 'QA receipt.pdf', contentType: 'application/pdf', base64: Buffer.from('%PDF-1.4').toString('base64') }
  await assert.rejects(attach('POST', { ...pdf, contentType: 'image/jpeg' }), { status: 415 })
  assert.equal(objects.size, 0)
  assert.equal((await attach('POST', pdf)).status, 201)
  assert.deepEqual(await attach('GET'), { status: 200, value: pdf })
  await assert.rejects(attach('POST', pdf), { status: 409 })
  assert.equal(objects.size, 1)
  assert.equal((await request('/api/expenses', admin.token)).find((row) => row.id === receiptedExpense.id).attachmentUrl, receiptPath)

  const repair = await request('/api/repairs', customer.token, {
    category: 'laptop', brand: 'QA', model: 'Fixture', complaint: 'Does not power on', priority: 'urgent',
  }, 201)
  const path = `/api/repairs/${repair.id}`
  await request(path + '/history', outsider.token, null, 404)
  await request(path + '/photos', outsider.token, null, 404)
  await request(path + '/photos', customer.token, null, 503)
  const photoRequest = async (method, path, payload, user = customer, scopeValues = [customer.id]) => {
    let result
    await repairPhotos({
      db, user, path, method, receiptStorage, readReceiptBody: async () => payload, scopeValues,
      ownership: 'd.customer_id=?',
      send: (status, value) => { result = { status, value } },
    })
    return result
  }
  await assert.rejects(photoRequest('POST', path + '/photos', pdf), { status: 415 })
  const png = { fileName: 'QA bench photo.png', contentType: 'image/png', base64: 'iVBORw0KGgo=' }
  const photo = (await photoRequest('POST', path + '/photos', png)).value
  assert.equal((await photoRequest('GET', path + '/photos')).value[0].id, photo.id)
  assert.deepEqual((await photoRequest('GET', path + '/photos/' + photo.id)).value, png)
  await assert.rejects(photoRequest('GET', path + '/photos/' + photo.id, null, outsider, [outsider.id]), { status: 404 })
  await request(path + '/messages', outsider.token, { message: 'Unrelated request' }, 404)
  await request('/api/availability', technician.token, { specializations: 'laptop', skills: nonce, capacity: 480 })
  await request(path + '/assignment', admin.token, { duration: 45, skills: nonce }, 409)
  await request('/api/availability', technician.token, { available: 'on', specializations: 'laptop', skills: nonce, capacity: 480 })
  await request(path + '/assignment', admin.token, { duration: 481, skills: nonce }, 409)
  await request(path + '/assignment', admin.token, { duration: 45, skills: nonce })
  const assigned = (await request('/api/repairs', technician.token)).find((row) => row.id === repair.id)
  assert.equal(assigned.priority, 'urgent')
  assert.match(assigned.assignment_reason, /45 of 480 minutes/)
  await request(path + '/diagnosis', technician.token, {}, 503)
  const part = await request('/api/inventory', admin.token, {
    sku: nonce, name: 'QA power jack', unit_price_minor: 22000, reorder_level: 1,
  }, 201)
  await request(`/api/inventory/${part.id}/stock`, admin.token, { quantity: 2 })
  await request(path + '/history', technician.token, { status: 'diagnosing' }, 201)
  await request(path + '/history', technician.token, { status: 'waiting_for_approval' }, 201)
  await request(path + '/history', technician.token, { status: 'repairing' }, 409)
  const approval = await request('/api/quotes', admin.token, { repair: repair.id, lines: [], labour: 10000 }, 201)
  await request('/api/quotes/' + approval.id + '/send', admin.token, {})
  await request('/api/quotes/' + approval.id + '/approve', customer.token, {})
  await request(path + '/history', technician.token, { status: 'waiting_for_parts' }, 201)
  await request(path + '/history', technician.token, { status: 'repairing' }, 201)
  await request(path + '/parts', technician.token, { part_id: part.id, quantity: 3 }, 409)
  await request(path + '/parts', technician.token, { part_id: part.id, quantity: 1 }, 201)
  assert.equal((await request('/api/inventory', admin.token)).find((row) => row.id === part.id).quantity, 1)
  await request(path + '/messages', customer.token, { message: 'Please let me know when it is ready.' }, 201)
  assert.equal((await request(path + '/messages', technician.token)).length, 1)
  await request(path + '/history', technician.token, { status: 'testing' }, 201)
  await request(path + '/history', technician.token, { status: 'completed' }, 409)
  await request(path + '/checks', technician.token, { result: 'pass', notes: 'Power up verified' }, 201)
  await request(path + '/history', technician.token, { status: 'completed' }, 201)
  await request(path + '/history', technician.token, { status: 'ready_for_collection' }, 201)
  await request(path + '/invoice', admin.token, { labour_minor: 10000, discount_minor: 2000 }, 201)
  await request(path + '/payments', admin.token, { amount_minor: 10000, method: 'cash', reference: nonce }, 201)
  const invoice = await request(path + '/invoice', customer.token)
  assert.equal(Number(invoice.total_minor), 30000)
  assert.equal(invoice.due_minor, 20000)
  const report = await request('/api/reports?range=month', admin.token)
  assert.ok(report.repairs.some((row) => row.status === 'ready_for_collection'))
  assert.ok(report.categories.some((row) => row.category === 'laptop'))
  assert.ok(report.workload.some((row) => Number(row.completed_jobs) >= 1))
  assert.ok(report.trend.some((row) => Number(row.total_minor) >= 10000))
  assert.ok(Number(report.business.outstanding_minor) >= 20000)
  await request(path + '/payments', admin.token, { amount_minor: 10000, method: 'cash', reference: nonce }, 409)
  const alerts = await request('/api/notifications', customer.token)
  assert.ok(alerts.some((alert) => alert.message.includes('invoice')))
  await request(`/api/notifications/${alerts[0].id}/read`, customer.token, {})
  const stocked = await request('/api/catalog', admin.token, {
    sku: 'OPS-' + nonce, name: 'QA USB hub', category: 'Accessories',
    barcode: nonce, stockOnHand: 4, priceCents: 50000, costCents: 24000, minStock: 2,
  }, 201)
  await request('/api/catalog', customer.token, null, 403)
  const search = await request('/api/search?q=' + nonce, admin.token)
  assert.ok(search.some((row) => row.kind === 'Product' && row.id === stocked.id))
  assert.deepEqual(await request('/api/search?q=' + nonce, customer.token), [])
  await request('/api/catalog/' + stocked.id + '/adjust', admin.token, { qty: -5, reason: 'QA safeguard' }, 409)

  const saleInput = { idempotencyKey: randomUUID(), lines: [{ productId: stocked.id, quantity: 2 }], discount: 1000, paymentMethod: 'cash' }
  const sale = await request('/api/sales', admin.token, saleInput, 201)
  assert.equal(sale.total, 99000)
  assert.equal((await request('/api/sales', admin.token, saleInput, 201)).id, sale.id)
  assert.equal((await request('/api/catalog/' + stocked.id, admin.token)).stockOnHand, 2)
  await request('/api/sales/' + sale.id, customer.token, null, 404)
  const returnInput = { requestKey: randomUUID(), amount: 99000, restoreStock: true, reason: 'QA return' }
  const returned = await request('/api/sales/' + sale.id + '/refund', admin.token, returnInput, 201)
  assert.equal((await request('/api/sales/' + sale.id + '/refund', admin.token, returnInput, 201)).id, returned.id)
  await request('/api/sales/' + sale.id + '/refund', admin.token, { ...returnInput, requestKey: randomUUID() }, 409)
  assert.equal((await request('/api/catalog/' + stocked.id, admin.token)).stockOnHand, 4)

  const separateSale = await request('/api/sales', admin.token, {
    ...saleInput, idempotencyKey: randomUUID(), lines: [{ productId: stocked.id, quantity: 3 }], discount: 1001,
  }, 201)
  const selectedReturn = { requestKey: randomUUID(), reason: 'Two of three goods returned',
    returnItems: [{ productId: stocked.id, quantity: 2 }] }
  const firstReturn = await request('/api/sales/' + separateSale.id + '/refund', admin.token, selectedReturn, 201)
  assert.equal((await request('/api/sales/' + separateSale.id + '/refund', admin.token, selectedReturn, 201)).id, firstReturn.id)
  await request('/api/sales/' + separateSale.id + '/refund', admin.token, { ...selectedReturn, requestKey: randomUUID() }, 409)
  assert.equal((await request('/api/catalog/' + stocked.id, admin.token)).stockOnHand, 3)
  const remainingSale = await request('/api/sales/' + separateSale.id, admin.token)
  assert.equal(remainingSale.items[0].returnedQuantity, 2)
  assert.equal(remainingSale.refunded, 99332)
  await request('/api/sales/' + separateSale.id + '/refund', admin.token, { ...selectedReturn, requestKey: randomUUID(),
    returnItems: [{ productId: stocked.id, quantity: 1 }] }, 201)
  assert.equal((await request('/api/sales/' + separateSale.id, admin.token)).refunded, separateSale.total)
  assert.equal((await request('/api/catalog/' + stocked.id, admin.token)).stockOnHand, 4)

  const supplier = await request('/api/suppliers', admin.token, { name: 'QA ' + nonce }, 201)
  const purchase = await request('/api/purchases', admin.token, {
    supplierId: supplier.id, lines: [{ productId: stocked.id, quantity: 8, unitCost: 22000 }],
  }, 201)
  await request('/api/purchases/' + purchase.id + '/send', admin.token, {})
  const delivery = { requestKey: randomUUID(), lines: [{ productId: stocked.id, quantity: 3 }] }
  assert.equal((await request('/api/purchases/' + purchase.id + '/receive', admin.token, delivery)).due, 66000)
  assert.equal((await request('/api/purchases/' + purchase.id + '/receive', admin.token, delivery)).due, 66000)
  assert.equal((await request('/api/catalog/' + stocked.id, admin.token)).stockOnHand, 7)
  await request('/api/purchases/' + purchase.id + '/pay', admin.token, { amount: 67000, method: 'cash', reference: nonce }, 409)
  assert.equal((await request('/api/purchases/' + purchase.id + '/pay', admin.token, { amount: 33000, method: 'cash', reference: nonce })).due, 33000)
  const movements = await request('/api/stock-movements?part=' + stocked.id, admin.token)
  assert.equal(movements[0].after, 7)
  assert.equal(movements.reduce((sum, row) => sum + row.qty, 0), 7)

  const today = new Date().toISOString().slice(0,10)
  const expense = await request('/api/expenses', admin.token, { category: 'marketing', amount: 190000, description: nonce, method: 'cash', spentAt: today }, 201)
  await request('/api/expenses/' + expense.id + '/correct', admin.token, {
    category: 'marketing', amount: 175000, description: nonce, method: 'cash', spentAt: today, reason: 'QA correction'
  })
  await request('/api/expenses/' + expense.id + '/reverse', admin.token, { reason: 'Duplicate' }, 409)
  const expenses = await request('/api/expenses?category=marketing&from=' + today, admin.token)
  assert.equal(expenses.filter((row) => row.description === nonce || row.reversalOf === expense.id).reduce((sum, row) => sum + row.amount, 0), 175000)
  const profit = await request('/api/financial-report?range=today', admin.token)
  const sameDay = await request('/api/financial-report?range=custom&from=' + today + '&through=' + today, admin.token)
  assert.deepEqual(sameDay.total, profit.total)
  await request('/api/financial-report?range=custom&from=2025-02-31&through=' + today, admin.token, null, 400)
  assert.equal(profit.total.profit, profit.total.sales + profit.total.repairs - profit.total.refunds - profit.total.cost - profit.total.expenses)

  const quote = await request('/api/quotes', admin.token, { repair: repair.id, lines: [], labour: 5000, discount: 0 }, 201)
  assert.ok(!(await request('/api/quotes', customer.token)).some((row) => row.id === quote.id))
  await request('/api/quotes/' + approval.id + '/revise', admin.token, { lines: [], labour: 15500 })
  await request('/api/quotes/' + quote.id + '/send', admin.token, {})
  await request('/api/quotes/' + quote.id + '/approve', outsider.token, {}, 404)
  await request('/api/quotes/' + quote.id + '/approve', customer.token, {})
  const warranty = await request('/api/warranties', admin.token, { invoiceId: invoice.id, start: today, expiry: today, terms: 'QA coverage' }, 201)
  assert.ok((await request('/api/warranties', customer.token)).some((row) => row.id === warranty.id))
  await request('/api/warranties/' + warranty.id + '/claim', outsider.token, { issue: 'Unrelated device' }, 404)
  const claim = await request('/api/warranties/' + warranty.id + '/claim', customer.token, { issue: 'Intermittent power' })
  await request('/api/warranty-claims/' + claim.id, admin.token, { status: 'approved', findings: 'Verified power input' })
  await request(path + '/history', technician.token, { status: 'collected' }, 201)
  await assert.rejects(photoRequest('POST', path + '/photos', png), { status: 409 })
  assert.equal((await request(path + '/history', customer.token)).at(-1).status, 'collected')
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
  await request('/api/logout', customer.token, {})
  await request('/api/session', customer.token, null, 401)
  const signedInAgain = await request('/api/login', null, { email: `a-${nonce}@example.test`, password })
  assert.notEqual(signedInAgain.token, customer.token)
  assert.equal((await request('/api/session', signedInAgain.token)).id, customer.id)
  const staffChat = await request('/api/copilot/conversations', admin.token, {}, 201)
  const staffConversation = `/api/copilot/conversations/${staffChat.id}`
  const summary = await request(staffConversation + '/messages', admin.token, { text: 'Show today’s revenue' })
  assert.equal(summary.messages.at(-1).content.totals.revenue, profit.total.revenue)
  const stock = await request(staffConversation + '/messages', admin.token, { text: 'Which spare parts are low stock?' })
  assert.ok(stock.messages.at(-1).content.rows.some((item) => item.sku === nonce))
  const availability = await request(staffConversation + '/messages', admin.token, { text: 'Which technician is available?' })
  assert.ok(availability.messages.at(-1).content.rows.some((item) => item.source_title === 'technician' && item.excerpt === '480 minutes remaining'))
  const review = (await request(staffConversation + '/messages', admin.token, {
    text: `add diagnosis ${repair.id} | QA power fault | Verified manually`,
  })).messages.at(-1).content
  assert.equal(review.kind, 'action')
  await request(staffConversation + '/action', admin.token, { id: review.action, decision: 'confirm' })
  assert.equal((await request(path + '/diagnosis', admin.token))[0].fault, 'QA power fault')
  await request(conversation + '/delete', signedInAgain.token, {})
  await request(conversation, signedInAgain.token, null, 404)
})
