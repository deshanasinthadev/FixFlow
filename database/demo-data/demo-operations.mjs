import { customers } from './demo-catalog.mjs'
import { addExpense } from '../../server/services/finance.mjs'
import { audit, expenseCategories, methods, moveStock } from '../../server/services/operations-store.mjs'
import { createPurchase, updatePurchase } from '../../server/services/purchasing.mjs'
import { saveQuote } from '../../server/services/repair-documents.mjs'
import { checkout, refund } from '../../server/services/retail.mjs'

const fixture = (group, index) => 'dec0f100-' + String(group).padStart(4, '0') + '-4000-8000-' + String(index + 1).padStart(12, '0')
const admin = fixture(1, 0)
const day = 86_400_000
const date = (value) => new Date(value).toISOString().slice(0, 10)

const newProducts = [
  ['ACC-SLEEVE-14','14-inch padded laptop sleeve','Accessories',3400],
  ['ACC-MOUSE-WL','Wireless optical mouse','Accessories',2900],
  ['ACC-HUB-7','USB-C 7-in-1 hub','Accessories',8800],
  ['CBL-USBC-2M','Two metre USB-C charging cable','Cables',1800],
  ['CBL-HDMI-2M','Two metre HDMI cable','Cables',2200],
  ['CBL-ETH-5M','Five metre CAT6 network cable','Cables',1750],
  ['RAM-DDR4-16D','16 GB DDR4 desktop memory','RAM',11800],
  ['SSD-USB-1TB','1 TB portable SSD','Storage',24750],
  ['DSP-T480','ThinkPad T480 14-inch panel','Displays',21300],
  ['BATT-IP11','iPhone 11 replacement battery','Batteries',10300],
  ['CHG-5V20W','20 W USB-C phone adapter','Chargers',3800],
  ['ACC-CLEAN','Screen cleaning kit','Accessories',1450],
  ['SRV-DIAG','Bench diagnostic service','Services',3500],
  ['SRV-OS','Operating system setup','Services',6200],
  ['SRV-BACKUP','Data backup and verification','Services',5100],
  ['ACC-ADPT','USB-A to Ethernet adapter','Accessories',3600],
]
const supplierNames = [
  'Serendib Component Supply', 'Kelani Notebook Parts', 'Hill Country Memory Traders',
  'Pearl Coast Displays', 'Southern Bench Goods', 'Lanka Loop Accessories',
  'Jaffna Mobile Spares', 'Central Storage Partners', 'Cinnamon Power Components', 'Rajagiriya Cable Works',
]

const groupFor = (sku) => {
  if (sku.includes('-RAM-')) return 'RAM'
  if (sku.includes('-SSD-')) return 'Storage'
  if (sku.includes('-CHG-')) return 'Chargers'
  if (sku.includes('-LCD-')) return 'Displays'
  if (sku.includes('-BAT-')) return 'Batteries'
  if (sku.endsWith('-CBL') || sku.includes('-USBC-')) return 'Cables'
  return 'Spare Parts'
}

export async function writeDemoOperations(db, now) {
  const midnight = Date.parse(date(now))
  const withinToday = Math.max(0, now.valueOf() - midnight)
  const time = (age, offset = 0) => new Date(age ? midnight - age * day + (4 + offset % 10) * 3_600_000 :
    midnight + Math.floor(withinToday * (0.35 + (offset % 5) * 0.1)))
  for (const [index, [, town]] of customers.entries()) {
    await db.execute('INSERT IGNORE INTO customer_profiles (customer_id,phone,address,notes,created_at) VALUES (?,?,?,?,?)',
      [fixture(3,index), 'DEMO-' + String(index + 1).padStart(3,'0'), town, 'Fictional demonstration contact.', time(89)])
  }
  const [oldParts] = await db.query("SELECT id,sku,unit_price_minor FROM inventory_parts WHERE id LIKE 'dec0f100-0006-%' ORDER BY id")
  for (const [index, part] of oldParts.entries()) {
    await db.execute(`INSERT IGNORE INTO product_details (part_id,category,barcode,cost_minor,warranty_months,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?)`, [part.id, groupFor(part.sku), '241700000' + String(index + 1).padStart(4, '0'),
      Math.round(part.unit_price_minor * 0.64), 6, time(89), time(89)])
  }
  const sellable = []
  for (const [index, [sku, name, category, price]] of newProducts.entries()) {
    const part = fixture(11, index)
    const service = category === 'Services'
    const created = time(95)
    await db.execute('INSERT INTO inventory_parts (id,sku,name,unit_price_minor,reorder_level) VALUES (?,?,?,?,?)',
      [part, 'DEMO-' + sku, name, price * 100, service ? 0 : 3])
    await db.execute(`INSERT INTO product_details (part_id,category,barcode,cost_minor,warranty_months,is_service,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?)`, [part, category, service ? null : '241800000' + String(index + 1).padStart(4, '0'),
      service ? 0 : price * 64, service ? 0 : 6, service, created, created])
    if (!service) {
      sellable.push(part)
      await moveStock(db, { partId: part, actor: admin, delta: 12 + index, source: 'opening', at: created })
    }
    await audit(db, admin, 'create', 'product', part, created)
  }
  await db.query(`INSERT IGNORE INTO operation_stock_sources (movement_id,source_type,source_id,unit_cost_minor,reason)
    SELECT m.id,IF(m.repair_id IS NULL,'opening','repair'),m.repair_id,d.cost_minor,'Opening demo history'
    FROM inventory_movements m JOIN product_details d ON d.part_id=m.part_id WHERE m.part_id LIKE 'dec0f100-0006-%'`)

  for (const [index, name] of supplierNames.entries()) {
    const supplierId = fixture(12, index)
    await db.execute(`INSERT INTO operation_suppliers (id,name,contact_person,phone,email,address,notes,created_at)
      VALUES (?,?,?,?,?,?,?,?)`, [supplierId, name, customers[(index + 7) % customers.length][0],
      'SUP-DEMO-' + (index + 1), 'supplier-' + (index + 1) + '@example.test', customers[index][1], 'Synthetic training supplier', time(92)])
    await audit(db, admin, 'create', 'supplier', supplierId, time(92))
  }
  for (let index = 0; index < 25; index++) {
    const purchase = fixture(13, index)
    const productId = sellable[index % sellable.length]
    const unitCost = (1400 + (index % 8) * 280) * 100
    const age = index < 3 ? 0 : index * 3
    const at = time(age)
    const quantity = 8 + index % 7
    await createPurchase(db, admin, { supplierId: fixture(12, index % 10), supplierInvoiceNumber: 'SUP-INV-' + (index + 1),
      lines: [{ productId, quantity, unitCost }] }, { id: purchase, at })
    if (index % 6 === 5) continue
    await updatePurchase(db, admin, purchase, 'send', {}, at)
    if (index % 7 === 6) {
      await updatePurchase(db, admin, purchase, 'cancel', { reason: 'Supplier item discontinued.' }, at)
      continue
    }
    const received = index % 4 === 0 ? quantity - 2 : quantity
    await updatePurchase(db, admin, purchase, 'receive', { requestKey: fixture(14, index), lines: [{ productId, quantity: received }] }, at)
    if (index % 3 === 0) await updatePurchase(db, admin, purchase, 'pay',
      { amount: (received - 1) * unitCost, method: 'bank_transfer', reference: 'SIM-PURCHASE-' + (index + 1) }, at)
  }
  const saleTotals = []
  for (let index = 0; index < 40; index++) {
    const saleId = fixture(15, index)
    const age = index < 4 ? 0 : Math.min(88, (index - 3) * 2 + index % 5)
    const at = time(age, index)
    const part = sellable[index % sellable.length]
    const lines = [{ productId: part, quantity: index % 4 === 0 ? 2 : 1 }]
    if (index % 5 === 0) lines.push({ productId: fixture(11, 12), quantity: 1 })
    await checkout(db, admin, { idempotencyKey: fixture(16, index), customerId: index % 5 === 4 ? '' : fixture(3, index % 30),
      lines, discount: index % 3 === 0 ? 15000 : 0, paymentMethod: methods[index % methods.length] },
    { id: saleId, invoiceId: fixture(17, index), at })
    const [[sale]] = await db.execute('SELECT total_minor FROM operation_sales WHERE id=?', [saleId])
    saleTotals.push({ amount: Number(sale.total_minor), part, at })
    if (index >= 5 && index <= 14) {
      const restock = index % 2 === 0
      await refund(db, admin, saleId, { requestKey: fixture(18, index),
        amount: restock ? saleTotals[index].amount : Math.floor(saleTotals[index].amount / 5),
        restoreStock: restock, reason: restock ? 'Returned unopened accessory' : 'Simulated price adjustment' },
      { id: fixture(19, index), at: time(Math.max(0, age - 1), index) })
    }
  }

  const descriptions = {
    rent: 'Workshop rent in Nugegoda', electricity: 'Workshop electricity bill', internet: 'Fibre broadband service',
    transport: 'Courier collection inside Colombo', parts: 'Small consumable connectors used for bench practice',
    salaries: 'Workshop payroll instalment', tools: 'Bench calibration supplies', consumables: 'Packaging and labels',
    maintenance: 'Solder station service', marketing: 'Repair service posters', other: 'Counter stationery and printing',
  }
  for (let index = 0; index < 52; index++) {
    const category = expenseCategories[index % expenseCategories.length]
    const at = time(index < 3 ? 0 : Math.floor(index * 1.7), index)
    await addExpense(db, admin, { category, amount: (1200 + index % 12 * 1170 + (category === 'rent' ? 6000 : 0)) * 100,
      description: descriptions[category], method: methods[index % methods.length], spentAt: date(at) }, fixture(20,index), at)
  }
  const [repairs] = await db.query(`SELECT j.id,j.created_at,i.id AS invoice,i.created_at AS invoiced_at,i.parts_minor,i.labour_minor,i.discount_minor,d.customer_id
    FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id LEFT JOIN repair_invoices i ON i.repair_id=j.id
    WHERE j.id LIKE 'dec0f100-0005-%' ORDER BY j.id LIMIT 45`)
  const quotedRepairs = [...repairs.slice(0, 27), ...repairs.slice(32, 45)]
  for (const [index, job] of quotedRepairs.entries()) {
    const quoteId = fixture(21,index)
    const parts = job.invoice ? Number(job.parts_minor) : (3800 + index * 100) * 100
    await saveQuote(db, admin, { repair: job.id, labour: job.invoice ? Number(job.labour_minor) : 420000,
      discount: job.invoice ? Number(job.discount_minor) : 25000,
      lines: parts ? [{ description: 'Replacement parts and materials', quantity: 1, unitPrice: parts }] : [] },
    { id: quoteId, at: job.created_at })
    const status = job.invoice ? 'invoiced' : ['sent','approved','rejected','draft'][index % 4]
    await db.execute('UPDATE operation_quotes SET status=?,invoice_id=?,decided_by=?,updated_at=? WHERE id=?',
      [status, job.invoice, ['approved','rejected','invoiced'].includes(status) ? job.customer_id : null, job.created_at, quoteId])
  }
  for (let index = 0; index < 27; index++) {
    const warranty = fixture(22,index)
    const retail = index >= 20
    const saleIndex = index - 20
    const job = repairs[index]
    const starts = date(retail ? saleTotals[saleIndex].at : job.invoiced_at)
    const life = index >= 12 && index < 20 ? (index % 2 ? 15 : 55) : 90
    const expires = date(new Date(Date.parse(starts) + life * day))
    await db.execute(`INSERT INTO operation_warranties (id,invoice_id,sale_id,part_id,actor_id,starts_at,expires_at,terms,created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`, [warranty, retail ? null : job.invoice, retail ? fixture(15,saleIndex) : null,
      retail ? saleTotals[saleIndex].part : null, admin, starts, expires,
      'Coverage for the documented repair or product under normal use. Accidental damage excluded.', new Date(starts)])
    if (index < 12) {
      const status = ['submitted','approved','rejected','resolved'][index % 4]
      await db.execute(`INSERT INTO operation_warranty_claims (id,warranty_id,actor_id,issue,findings,status,decided_by,created_at)
        VALUES (?,?,?,?,?,?,?,?)`, [fixture(23,index), warranty, job.customer_id, 'Intermittent fault reported after collection.',
        status === 'submitted' ? '' : 'Bench inspection completed and logged.', status, status === 'submitted' ? null : admin, time(0,index)])
    }
  }
}
