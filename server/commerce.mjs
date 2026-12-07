import { randomUUID } from 'node:crypto'
import { computeDocument } from '../FixFlow UI Design/src/domain/calculations.ts'
import { transaction } from './database.mjs'

export function wholeNumber(value, min, max, error) {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !/^\d+$/.test(value))) throw error(400, 'Enter a whole number.')
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < min || number > max) throw error(400, 'Number is out of range.')
  return number
}

export async function commerce({ db, user, path, search, method, readBody, field, error, send, ownership, scopeValues }) {
  const requireAdmin = () => {
    if (user.role !== 'admin') throw error(403, 'Administrator account required.')
  }
  const amount = (value) => wholeNumber(value, 0, 1_000_000_000, error)
  const quantity = (value) => wholeNumber(value, 1, 1_000_000, error)
  async function findRepair(connection, repairId, lock = false) {
    const [[repair]] = await connection.execute(`SELECT j.id,j.status FROM repair_jobs j
      JOIN repair_devices d ON d.id = j.device_id WHERE j.id = ? AND ${ownership}${lock ? ' FOR UPDATE' : ''}`,
    [repairId, ...scopeValues])
    if (!repair) throw error(404, 'Repair not found.')
    return repair
  }

  if (path === '/api/inventory' && method === 'GET') {
    if (user.role === 'customer') throw error(403, 'Staff account required.')
    const [rows] = await db.query('SELECT * FROM inventory_parts ORDER BY name LIMIT 500')
    send(200, rows)
    return true
  }
  if (path === '/api/inventory' && method === 'POST') {
    requireAdmin()
    const input = await readBody()
    const id = randomUUID()
    await db.execute('INSERT INTO inventory_parts (id,sku,name,unit_price_minor,reorder_level) VALUES (?,?,?,?,?)',
      [id, field(input.sku, 48), field(input.name, 100), amount(input.unit_price_minor), amount(input.reorder_level)])
    send(201, { id })
    return true
  }

  const stockId = path.match(/^\/api\/inventory\/([a-f0-9-]{36})\/stock$/)?.[1]
  if (stockId && method === 'POST') {
    requireAdmin()
    const delta = quantity((await readBody()).quantity)
    await transaction(db, async (connection) => {
      const [[part]] = await connection.execute('SELECT quantity,unit_price_minor FROM inventory_parts WHERE id=? FOR UPDATE', [stockId])
      if (!part) throw error(404, 'Part not found.')
      const next = part.quantity + delta
      if (next > 1_000_000_000) throw error(409, 'Stock limit exceeded.')
      await connection.execute('UPDATE inventory_parts SET quantity=? WHERE id=?', [next, stockId])
      await connection.execute('INSERT INTO inventory_movements (part_id,actor_id,quantity_delta,unit_price_minor) VALUES (?,?,?,?)',
        [stockId, user.id, delta, part.unit_price_minor])
    })
    send(200, { adjusted: true })
    return true
  }

  const repairId = path.match(/^\/api\/repairs\/([a-f0-9-]{36})\/(?:parts|invoice|payments)$/)?.[1]
  if (repairId && path.endsWith('/parts') && method === 'GET') {
    await findRepair(db, repairId)
    const [rows] = await db.execute(`SELECT m.id,p.name,-m.quantity_delta AS quantity,m.unit_price_minor
      FROM inventory_movements m JOIN inventory_parts p ON p.id=m.part_id WHERE m.repair_id=? ORDER BY m.id`, [repairId])
    send(200, rows)
    return true
  }
  if (repairId && path.endsWith('/parts') && method === 'POST') {
    if (user.role === 'customer') throw error(403, 'Staff account required.')
    const input = await readBody()
    const id = field(input.part_id, 36)
    const used = quantity(input.quantity)
    await transaction(db, async (connection) => {
      const repair = await findRepair(connection, repairId, true)
      if (!['diagnosing', 'repairing', 'testing'].includes(repair.status)) throw error(409, 'Parts can be used during diagnosis, repair or testing.')
      const [[part]] = await connection.execute('SELECT quantity,unit_price_minor FROM inventory_parts WHERE id=? FOR UPDATE', [id])
      if (!part || part.quantity < used) throw error(409, 'Insufficient stock.')
      await connection.execute('UPDATE inventory_parts SET quantity=quantity-? WHERE id=?', [used, id])
      await connection.execute('INSERT INTO inventory_movements (part_id,actor_id,repair_id,quantity_delta,unit_price_minor) VALUES (?,?,?,?,?)',
        [id, user.id, repairId, -used, part.unit_price_minor])
    })
    send(201, { recorded: true })
    return true
  }
  if (repairId && path.endsWith('/invoice') && method === 'POST') {
    requireAdmin()
    const input = await readBody()
    const labour = amount(input.labour_minor)
    const discount = amount(input.discount_minor)
    const id = await transaction(db, async (connection) => {
      const repair = await findRepair(connection, repairId, true)
      if (repair.status !== 'completed') throw error(409, 'Complete the repair before invoicing.')
      const [[usage]] = await connection.execute(`SELECT COALESCE(SUM(-quantity_delta * unit_price_minor),0) AS total
        FROM inventory_movements WHERE repair_id=?`, [repairId])
      const parts = amount(usage.total)
      if (discount > parts + labour) throw error(400, 'Discount exceeds labour and parts.')
      const total = computeDocument({ labourCost: labour, partsCost: parts, discount }, false).total
      const [result] = await connection.execute('INSERT INTO repair_invoices (repair_id,actor_id,labour_minor,parts_minor,discount_minor,total_minor) VALUES (?,?,?,?,?,?)',
        [repairId, user.id, labour, parts, discount, total])
      const [[owner]] = await connection.execute('SELECT d.customer_id FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id WHERE j.id=?', [repairId])
      await connection.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
        [owner.customer_id, repairId, 'Your repair invoice is available.'])
      return result.insertId
    })
    send(201, { id })
    return true
  }
  if (repairId && path.endsWith('/invoice') && method === 'GET') {
    await findRepair(db, repairId)
    const [[invoice]] = await db.execute('SELECT id,labour_minor,parts_minor,discount_minor,total_minor,created_at FROM repair_invoices WHERE repair_id=?', [repairId])
    const [payments] = invoice ? await db.execute('SELECT id,method,amount_minor,created_at FROM invoice_payments WHERE invoice_id=? ORDER BY id', [invoice.id]) : [[]]
    send(200, invoice ? { ...invoice, payments, due_minor: Number(invoice.total_minor) - payments.reduce((sum, payment) => sum + Number(payment.amount_minor), 0) } : null)
    return true
  }
  if (repairId && path.endsWith('/payments') && method === 'POST') {
    requireAdmin()
    const input = await readBody()
    const paid = wholeNumber(input.amount_minor, 1, 2_000_000_000, error)
    const reference = field(input.reference, 100)
    if (!['cash', 'card', 'bank_transfer', 'other'].includes(input.method)) throw error(400, 'Unknown payment method.')
    await transaction(db, async (connection) => {
      const [[invoice]] = await connection.execute('SELECT id,total_minor FROM repair_invoices WHERE repair_id=? FOR UPDATE', [repairId])
      if (!invoice) throw error(404, 'Invoice not found.')
      const [[previous]] = await connection.execute('SELECT COALESCE(SUM(amount_minor),0) AS paid FROM invoice_payments WHERE invoice_id=?', [invoice.id])
      if (paid > Number(invoice.total_minor) - Number(previous.paid)) throw error(409, 'Payment exceeds the outstanding balance.')
      await connection.execute('INSERT INTO invoice_payments (invoice_id,actor_id,amount_minor,method,reference) VALUES (?,?,?,?,?)',
        [invoice.id, user.id, paid, input.method, reference])
    })
    send(201, { recorded: true })
    return true
  }
  if (path === '/api/reports' && method === 'GET') {
    requireAdmin()
    const range = search.get('range') ?? 'today'
    const start = { today: 'UTC_DATE()', week: 'UTC_DATE() - INTERVAL 6 DAY', all: "'1970-01-01'" }[range]
    if (!['today', 'week', 'all'].includes(range)) throw error(400, 'Unknown report range.')
    const [[repairs], [payments], [stock], [workload]] = await Promise.all([
      db.query(`SELECT status, COUNT(*) AS count FROM repair_jobs WHERE created_at >= ${start} GROUP BY status`),
      db.query(`SELECT COALESCE(SUM(amount_minor),0) AS collected_minor FROM invoice_payments WHERE created_at >= ${start}`),
      db.query('SELECT COUNT(*) AS low_stock FROM inventory_parts WHERE quantity <= reorder_level'),
      db.query(`SELECT a.display_name,COUNT(j.id) AS active_jobs FROM accounts a
        LEFT JOIN repair_jobs j ON j.technician_id=a.id AND j.status <> 'completed'
        WHERE a.role='technician' AND a.active=TRUE GROUP BY a.id,a.display_name ORDER BY a.display_name`),
    ]).then((rows) => rows.map(([data]) => data))
    send(200, { repairs, collected_minor: payments.collected_minor, low_stock: stock.low_stock, workload })
    return true
  }
  return false
}
