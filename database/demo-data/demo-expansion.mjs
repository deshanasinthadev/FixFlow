import { computeDocument } from '../../frontend/connected/src/domain/calculations.ts'
import { hashPassword } from '../../server/authentication/jwt-and-passwords.mjs'
import { demoPassword } from '../../server/demo-environment.mjs'
import { addExpense } from '../../server/services/finance.mjs'
import { audit, expenseCategories, fail, methods, moveStock } from '../../server/services/operations-store.mjs'
import { createPurchase, updatePurchase } from '../../server/services/purchasing.mjs'
import { saveQuote } from '../../server/services/repair-documents.mjs'
import { issueRepairInvoice } from '../../server/services/commerce.mjs'
import { advanceRepair } from '../../server/services/repair-progress.mjs'
import { importCatalog } from '../../server/services/catalog.mjs'
import { checkout, refund } from '../../server/services/retail.mjs'
import { id, insert, scenario, seedRepair } from './demo-fixtures.mjs'

const customers = [
  ['Senuri Abeywickrama', 'Borella'], ['Rizwan Niyas', 'Colombo 13'], ['Nadeesha Liyanage', 'Piliyandala'],
  ['Kavin Balasubramaniam', 'Chunnakam'], ['Chamath Wickramaratne', 'Kottawa'], ['Zainab Jabir', 'Pettah'],
  ['Dineth Karunanayake', 'Malabe'], ['Imesha Thilakaratne', 'Kesbewa'], ['Kavitha Nadarajah', 'Point Pedro'],
  ['Rashan Mendis', 'Kalutara'], ['Taniya Selvarajah', 'Batticaloa'], ['Sandaru Nawaratne', 'Katugastota'],
  ['Dulmini Fonseka', 'Maharagama'], ['Fahad Azeez', 'Gampola'], ['Yasiru Marasinghe', 'Kiribathgoda'],
  ['Lakshika Kodikara', 'Matale'], ['Kaushal Rodrigo', 'Ja-Ela'], ['Rehana Rishad', 'Akurana'],
  ['Apoorva Tharmarajah', 'Nallur'], ['Viduni Kodithuwakku', 'Hambantota'],
]
const technicians = [
  ['Shehan Abeywickrama', ['laptop', 'desktop'], ['storage', 'software', 'data recovery'], 480],
  ['Farzana Razik', ['mobile', 'tablet', 'other'], ['display', 'battery', 'charging', 'electronics'], 540],
]
const products = [
  ['RAM-DDR3-4', 'DDR3 4GB RAM', 'RAM', 2700],
  ['RAM-DDR4-8', 'DDR4 8GB RAM', 'RAM', 6200],
  ['RAM-DDR5-16', 'DDR5 16GB RAM', 'RAM', 14300],
  ['SSD-128S', '128GB SATA SSD', 'Storage', 3450],
  ['SSD-256S', '256GB SATA SSD', 'Storage', 5100],
  ['SSD-512N', '512GB NVMe SSD', 'Storage', 10900],
  ['HDD-1TB', '1TB Hard Drive', 'Storage', 11400],
  ['CHG-LNV65', 'Lenovo Laptop Charger 65W', 'Chargers', 7200],
  ['CHG-DLL90', 'Dell Laptop Charger 90W', 'Chargers', 8500],
  ['CHG-HP65-PIN', 'HP Laptop Charger 65W Blue Pin', 'Chargers', 7600],
  ['BATT-E14', 'ThinkPad E14 Laptop Battery', 'Batteries', 16300],
  ['KEY-VIVO15', 'ASUS VivoBook 15 Laptop Keyboard', 'Spare Parts', 8100],
  ['LCD-156FHD', '15.6-inch FHD Laptop Display', 'Displays', 20300],
  ['USB-MOUSE', 'USB Mouse', 'Accessories', 1150],
  ['WIRELESS-MSE', 'Wireless Mouse with USB Receiver', 'Accessories', 2350],
  ['USB-KBD', 'USB Keyboard', 'Accessories', 1950],
  ['HDMI-3M', 'HDMI Cable 3m', 'Cables', 1700],
  ['USBC-100', 'USB-C Cable 100W', 'Cables', 2100],
  ['THERM-PASTE', 'Thermal Paste 8g', 'Spare Parts', 3200],
  ['FAN-ASUS15', 'ASUS VivoBook Cooling Fan', 'Spare Parts', 5100],
  ['PSU-650', '650W Desktop Power Supply', 'Spare Parts', 17800],
  ['BATT-IP13', 'iPhone 13 Battery', 'Batteries', 15700],
  ['LCD-SAMA34', 'Samsung Galaxy A34 Display', 'Displays', 21600],
  ['PORT-USBC', 'USB-C Charging Port', 'Spare Parts', 2800],
  ['MOSFET-SET', 'Laptop Motherboard MOSFET Kit', 'Spare Parts', 3700],
  ['HDMI-ADAPTER', 'HDMI to USB-C Adapter', 'Accessories', 3800],
  ['SRV-WINDOWS', 'Windows Installation', 'Services', 4800],
  ['SRV-LAPTOP', 'Laptop Full Service', 'Services', 5500],
  ['SRV-DESKTOP', 'Desktop Full Service', 'Services', 5700],
  ['SRV-BOARD', 'Laptop Motherboard Repair', 'Services', 12500],
  ['SRV-RECOVERY', 'Data Recovery', 'Services', 8600],
  ['SRV-VIRUS', 'Virus Removal', 'Services', 3600],
  ['SRV-SOFTWARE', 'Software Installation', 'Services', 3100],
  ['SRV-SSD', 'SSD Installation', 'Services', 3300],
]
const suppliers = ['Maradana Bench Supply', 'Kotte Digital Spares', 'Southern Port Electronics', 'Uva Service Parts', 'Northern Display Supply']
const admin = id(1, 0)
const stockCount = 26
const day = 86_400_000
const date = (at) => at.toISOString().slice(0, 10)

export function writeCatalogExamples(db) {
  return importCatalog(db, admin, {
    filename: 'synthetic-fixflow-counter-products.csv', strategy: 'skip',
    rows: [
      { sku: 'DEMO-CBL-LIGHTNING', name: 'USB-A to Lightning Charging Cable 1 m', category: 'Cables',
        barcode: '2900000001015', priceCents: 195000, costCents: 110000, stockOnHand: 12, minStock: 4, warrantyMonths: 3 },
      { sku: 'DEMO-SRV-RAM-INSTALL', name: 'RAM Installation and Memory Test', category: 'Services',
        priceCents: 240000, costCents: 0, stockOnHand: 0, minStock: 0, isService: true },
    ],
  }, id(40, 0))
}

export async function writeWorkflowExamples(db) {
  const owner = id(3, 0)
  const [[device]] = await db.execute("SELECT id FROM repair_devices WHERE customer_id=? AND category='laptop' ORDER BY id LIMIT 1", [owner])
  const flows = [
    { complaint: 'Demo: charging circuit assessment complete. Customer approval is pending.',
      priority: 'high', finish: ['waiting_for_approval'] },
    { complaint: 'Demo: the display assembly is damaged and a compatible replacement is on order.',
      priority: 'normal', finish: ['waiting_for_parts'] },
    { complaint: 'Demo: the laptop now powers on and has passed the final bench checks.',
      priority: 'urgent', finish: ['repairing', 'testing'] },
  ]
  for (const [index, flow] of flows.entries()) {
    const repair = id(5, 100 + index)
    const actor = { id: admin, role: 'admin' }
    const move = (status) => advanceRepair(db, { repair, status, actor, ownership: '1=1', values: [], error: fail })
    await db.execute('INSERT INTO repair_jobs (id,device_id,complaint,priority) VALUES (?,?,?,?)',
      [repair, device.id, flow.complaint, flow.priority])
    await db.execute("INSERT INTO repair_events (repair_id,actor_id,status) VALUES (?,?,'received')", [repair, admin])
    await move('diagnosing')
    for (const status of flow.finish) await move(status)
    if (index === 0) {
      const quote = await saveQuote(db, admin, { repair, labour: 490000, lines: [] }, { id: id(33, 70) })
      await db.execute("UPDATE operation_quotes SET status='sent' WHERE id=?", [quote])
      await db.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
        [owner, repair, 'Your repair quotation is ready for review.'])
    }
    if (index === 2) {
      await db.execute("INSERT INTO repair_checks (repair_id,actor_id,passed,notes) VALUES (?,?,TRUE,'Demo: repeat start-up and charge tests passed.')",
        [repair, admin])
      await move('completed')
      await move('ready_for_collection')
      await issueRepairInvoice(db, { repairId: repair, actor: admin, labour: 590000, discount: 0 }, fail)
    }
    await audit(db, admin, 'create', 'repair', repair)
  }
}

function workTime(now, age) {
  const today = Date.parse(date(now))
  return new Date(age ? today - age * day + 10 * 3_600_000 : today + Math.floor((now.valueOf() - today) / 2))
}

export async function prepareExpansion(now, mlUrl) {
  const endpoint = new URL('/predict', mlUrl || 'http://127.0.0.1:4191')
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1') throw new Error('Use the local Python demo service.')
  const devices = customers.map((_, index) => ({
    ...scenario(index), id: id(4, 62 + index), owner: id(3, 30 + index),
  }))
  const jobs = Array.from({ length: 30 }, (_, index) => {
    const device = devices[index % devices.length]
    const stage = index < 18 ? 4 : index < 23 ? 1 + index % 3 : 0
    const closingStatus = index < 8 ? 'collected' : index >= 28 ? 'cancelled' : undefined
    const portable = ['mobile', 'tablet', 'other'].includes(device.category)
    const stockedPart = portable ? [21, 22, 23][index % 3] : [5, 11, 12, 19][index % 4]
    const stockPart = stage >= 2 && index % 3 !== 0 ? id(24, stockedPart) : null
    const partsCost = stockPart ? products[stockedPart][3] * 100 : 0
    const last = workTime(now, index < 2 ? 0 : 1 + index * 2)
    const created = new Date(last.valueOf() - (stage ? device.duration * 60_000 : 0))
    const eventTime = (step) => step === 0 ? created : new Date(created.valueOf() + Math.round((last - created) * step / stage))
    const discount = index % 4 === 0 ? 30000 : 0
    const total = computeDocument({ labourCost: device.labour, partsCost, discount }, false).total
    return {
      ...device, id: id(5, 70 + index), index: 70 + index, device, stage, closingStatus, created, eventTime, last,
      assigned: stage ? id(2, index < 18 ? device.staff : portable ? 9 : 8) : null,
      part: null, stockPart, partsCost, total, discount, paymentFraction: [1, 0.4, 0][index % 3],
    }
  })
  for (const job of jobs.filter((entry) => entry.assigned)) {
    const { category, brand, model, symptoms } = job
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category, brand, model, symptoms }),
    }).catch(() => { throw new Error('Start the local Python predictor before seeding new demo diagnoses.') })
    if (!response.ok) throw new Error('The Python predictor could not generate demo diagnoses.')
    const prediction = await response.json()
    if (!prediction.suggestion || !prediction.model_version) throw new Error('The demo predictor did not recognize its synthetic repair cases.')
    job.prediction = { ...prediction, source: 'demo_replay' }
  }
  return { devices, jobs, now }
}

async function seedProfiles(db, devices, at) {
  for (const [index, [name, town]] of customers.entries()) {
    const user = id(3, 30 + index)
    await insert(db, 'accounts', [user, 'customer-' + (31 + index) + '@fixflow.demo', name, await hashPassword(demoPassword), 'customer'])
    await db.execute('INSERT INTO customer_profiles (customer_id,phone,address,notes,created_at) VALUES (?,?,?,?,?)',
      [user, 'DEMO-' + (31 + index), town, 'Fictional demonstration contact.', at])
    const device = devices[index]
    await insert(db, 'repair_devices', [device.id, user, device.category, device.brand, device.model])
  }
  for (const [index, [name, categories, skills, capacity]] of technicians.entries()) {
    const user = id(2, 8 + index)
    await insert(db, 'accounts', [user, 'technician-' + String(9 + index).padStart(2, '0') + '@fixflow.demo',
      name, await hashPassword(demoPassword), 'technician'])
    await insert(db, 'technician_capacity', [user, true, JSON.stringify(categories), JSON.stringify(skills), capacity])
  }
}

async function seedCatalogAndPurchases(db, now) {
  const opening = workTime(now, 89)
  for (const [index, [sku, name, category, price]] of products.entries()) {
    const productId = id(24, index)
    const service = category === 'Services'
    await db.execute('INSERT INTO inventory_parts (id,sku,name,unit_price_minor,reorder_level) VALUES (?,?,?,?,?)',
      [productId, 'DEMO-' + sku, name, price * 100, service ? 0 : 4])
    await db.execute('INSERT INTO product_details (part_id,category,barcode,cost_minor,warranty_months,is_service,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
      [productId, category, '241900000' + String(index + 1).padStart(4, '0'), service ? 0 : price * 65, service ? 0 : 6, service, opening, opening])
    const quantity = index < 24 ? 12 + index % 8 : index === 24 ? 2 : 0
    if (!service && quantity) await moveStock(db, { partId: productId, actor: admin, delta: quantity, source: 'opening', at: opening })
    await audit(db, admin, 'create', 'product', productId, opening)
  }
  for (const [index, name] of suppliers.entries()) {
    await db.execute('INSERT INTO operation_suppliers (id,name,email,phone,address,notes,created_at) VALUES (?,?,?,?,?,?,?)',
      [id(25, index), name, 'demo-supplier-' + (index + 1) + '@example.test', 'SUP-DEMO-' + (index + 11),
        customers[index][1], 'Synthetic demonstration supplier.', opening])
  }
  for (let index = 0; index < 15; index++) {
    const productId = id(24, index)
    const quantity = 10 + index % 5
    const unitCost = products[index][3] * 65
    const at = workTime(now, index < 2 ? 0 : 45 + index * 2)
    const order = await createPurchase(db, admin, { supplierId: id(25, index % suppliers.length),
      supplierInvoiceNumber: 'DEMO-EXPANSION-' + (index + 1), lines: [{ productId, quantity, unitCost }] }, { id: id(26, index), at })
    if (index % 6 === 5) continue
    await updatePurchase(db, admin, order, 'send', {}, at)
    const arrived = index % 4 === 0 ? quantity - 2 : quantity
    await updatePurchase(db, admin, order, 'receive', { requestKey: id(27, index), lines: [{ productId, quantity: arrived }] }, at)
    if (index % 3 === 0) await updatePurchase(db, admin, order, 'pay',
      { amount: arrived * unitCost, method: 'bank_transfer', reference: 'DEMO-SUPPLIER-' + (index + 1) }, at)
  }
}

async function seedTrade(db, now) {
  for (let index = 0; index < 35; index++) {
    const at = workTime(now, index < 3 ? 0 : 2 * index)
    const productId = id(24, index % (stockCount - 2))
    const saleId = await checkout(db, admin, {
      idempotencyKey: id(29, index), customerId: id(3, 30 + index % customers.length),
      lines: [{ productId, quantity: 1 + index % 2 }], discount: index % 3 === 0 ? 15000 : 0,
      paymentMethod: methods[index % methods.length],
    }, { id: id(28, index), invoiceId: id(30, index), at })
    if (index >= 6 && index < 11) {
      const [[sale]] = await db.execute('SELECT total_minor FROM operation_sales WHERE id=?', [saleId])
      await refund(db, admin, saleId, { requestKey: id(32, index), amount: Number(sale.total_minor),
        restoreStock: true, reason: 'Synthetic unopened product return' }, { id: id(31, index), at: new Date(at.valueOf() + 3_600_000) })
    }
  }
  for (let index = 0; index < 8; index++) {
    const category = expenseCategories[index]
    const at = workTime(now, index * 4)
    await addExpense(db, admin, { category, amount: 215000 + 45000 * index, description: 'Demo workshop ' + category + ' ledger entry',
      method: methods[index % methods.length], spentAt: date(at) }, id(34, index), at)
  }
  const yesterday = workTime(now, 1)
  const tillClose = new Date(yesterday.valueOf() + 3_600_000)
  await db.execute('INSERT INTO operation_cash_sessions (id,actor_id,opening_minor,closing_minor,expected_minor,note,opened_at,closed_at) VALUES (?,?,?,?,?,?,?,?)',
    [id(38, 0), admin, 1500000, 1500000, 1500000, 'Synthetic till count from the training counter.', yesterday, tillClose])
  for (let index = 0; index < 3; index++) {
    await db.execute('INSERT INTO operation_held_sales (id,actor_id,customer_id,discount_minor,items,note,created_at) VALUES (?,?,?,?,?,?,?)',
      [id(39, index), admin, id(3, 30 + index), 0, JSON.stringify([{ productId: id(24, index), quantity: 1 }]),
        'Demo customer will collect at the counter.', yesterday])
  }
}

async function seedRepairDocuments(db, jobs) {
  for (const [index, job] of jobs.filter((entry) => !['cancelled'].includes(entry.closingStatus)).slice(0, 23).entries()) {
    const [[invoice]] = await db.execute('SELECT id FROM repair_invoices WHERE repair_id=?', [job.id])
    const quote = await saveQuote(db, admin, { repair: job.id, labour: job.labour, discount: job.discount,
      lines: job.partsCost ? [{ description: 'Replacement part', quantity: 1, unitPrice: job.partsCost }] : [] },
    { id: id(33, index), at: job.created })
    const status = invoice ? 'invoiced' : ['sent', 'approved', 'draft', 'rejected'][index % 4]
    await db.execute('UPDATE operation_quotes SET status=?,invoice_id=?,decided_by=? WHERE id=?',
      [status, invoice?.id ?? null, ['approved', 'rejected', 'invoiced'].includes(status) ? job.device.owner : null, quote])
    if (invoice && index < 13) {
      const starts = date(job.last)
      const expires = date(new Date(job.last.valueOf() + (index < 7 ? 180 : index % 2 ? 7 : 30) * day))
      await db.execute('INSERT INTO operation_warranties (id,invoice_id,actor_id,starts_at,expires_at,terms,created_at) VALUES (?,?,?,?,?,?,?)',
        [id(35, index), invoice.id, admin, starts, expires, 'Synthetic warranty covering the documented repair.', job.last])
    }
  }
}

export async function writeExpansion(db, { devices, jobs, now }) {
  await seedProfiles(db, devices, workTime(now, 89))
  await seedCatalogAndPurchases(db, now)
  for (const job of jobs) await seedRepair(db, job, job.prediction, now)
  await seedRepairDocuments(db, jobs)
  await seedTrade(db, now)
  for (const [index, job] of jobs.slice(0, 10).entries()) {
    const conversation = id(37, index)
    await insert(db, 'copilot_conversations', [conversation, job.device.owner, 'Demo follow-up · ' + job.model, job.last])
    await insert(db, 'copilot_messages', [conversation, 'user', JSON.stringify({ text: 'What is the status of my repair?' }), job.last])
    await insert(db, 'copilot_messages', [conversation, 'assistant',
      JSON.stringify({ text: 'Synthetic saved reply. Your ' + job.model + ' repair is ' + (job.closingStatus ?? 'completed') + '.' }), job.last])
    await insert(db, 'support_messages', [job.id, job.device.owner, 'Is the completed repair ready for pickup?', job.last])
    await insert(db, 'support_messages', [job.id, admin, 'The work is complete. You can review the invoice and collection status in your portal.', job.last])
  }
}

// Keep short reporting periods useful when a demo is opened on a later day.
export async function seedMissingDailyActivity(db, now) {
  const today = date(now)
  const tomorrow = date(new Date(Date.parse(today) + day))
  const ordinal = Math.floor(Date.parse(today) / day)
  const [[activity]] = await db.execute('SELECT EXISTS(SELECT 1 FROM operation_sale_payments WHERE paid_at>=? AND paid_at<?) AS sales, ' +
    'EXISTS(SELECT 1 FROM operation_expenses WHERE spent_at=?) AS expenses', [today, tomorrow, today])
  if (!activity.sales) await checkout(db, admin, {
    idempotencyKey: id(29, ordinal), lines: [{ productId: id(24, 27), quantity: 1 }], paymentMethod: 'cash',
  }, { id: id(28, ordinal), invoiceId: id(30, ordinal), at: now })
  if (!activity.expenses) await addExpense(db, admin, {
    category: 'consumables', amount: 115000, description: 'Demo training counter supplies', method: 'cash', spentAt: today,
  }, id(34, ordinal), now)
}
