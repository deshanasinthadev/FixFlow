import { randomUUID } from 'node:crypto'
import { computeDocument } from '../../frontend/connected/src/domain/calculations.ts'
import { transaction } from '../config/mysql-connection.mjs'
import { moveStock, wholeNumber } from './operations-store.mjs'
import { finishedRepairStatuses } from '../../frontend/connected/src/domain/connected-repair.ts'

export { wholeNumber } from './operations-store.mjs'

export async function issueRepairInvoice(connection, { repairId, actor, labour, discount, expectedParts }, error) {
  const [[job]] = await connection.execute(`SELECT j.status,d.customer_id FROM repair_jobs j
    JOIN repair_devices d ON d.id=j.device_id WHERE j.id=? FOR UPDATE`, [repairId])
  if (!job) throw error(404, 'Repair not found.')
  if (!finishedRepairStatuses.includes(job.status)) throw error(409, 'Complete the repair before invoicing.')
  const [[usage]] = await connection.execute(`SELECT COALESCE(SUM(-quantity_delta * unit_price_minor),0) AS total
    FROM inventory_movements WHERE repair_id=?`, [repairId])
  const parts = wholeNumber(usage.total, 0, 1_000_000_000, error)
  if (expectedParts !== undefined && expectedParts !== parts) throw error(409, 'The quoted parts amount differs from fitted parts. Review the quotation before issuing an invoice.')
  if (discount > parts + labour) throw error(400, 'Discount exceeds labour and parts.')
  const total = computeDocument({ labourCost: labour, partsCost: parts, discount }, false).total
  const [result] = await connection.execute('INSERT INTO repair_invoices (repair_id,actor_id,labour_minor,parts_minor,discount_minor,total_minor) VALUES (?,?,?,?,?,?)',
    [repairId, actor, labour, parts, discount, total])
  await connection.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
    [job.customer_id, repairId, 'Your repair invoice is available.'])
  return result.insertId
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

  if (path === '/api/invoices' && method === 'GET') {
    const [repairs] = await db.execute(`SELECT i.id AS reference,j.id AS repairId,CONCAT_WS(' ',d.brand,d.model) AS label,
      i.total_minor AS total,i.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM invoice_payments p WHERE p.invoice_id=i.id),0) AS balance,
      i.created_at AS at FROM repair_invoices i JOIN repair_jobs j ON j.id=i.repair_id JOIN repair_devices d ON d.id=j.device_id
      WHERE ${ownership} ORDER BY i.created_at DESC LIMIT 400`, scopeValues)
    const [sales] = user.role === 'technician' ? [[]] : await db.execute(`SELECT i.id AS reference,i.sale_id AS saleId,
      COALESCE(a.display_name,'Walk-in sale') AS label,s.total_minor AS total,0 AS balance,i.issued_at AS at
      FROM operation_sale_invoices i JOIN operation_sales s ON s.id=i.sale_id LEFT JOIN accounts a ON a.id=s.customer_id
      WHERE (?='admin' OR s.customer_id=?) ORDER BY i.issued_at DESC LIMIT 400`, [user.role, user.id])
    send(200, [...repairs, ...sales].sort((a, b) => b.at - a.at))
    return true
  }
  if (path === '/api/inventory' && method === 'GET') {
    if (user.role === 'customer') throw error(403, 'Staff account required.')
    const [rows] = await db.query(`SELECT p.* FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
      WHERE COALESCE(d.archived,FALSE)=FALSE AND COALESCE(d.is_service,FALSE)=FALSE ORDER BY p.name LIMIT 500`)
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
    await transaction(db, (connection) => moveStock(connection,
      { partId: stockId, actor: user.id, delta, source: 'adjustment', reason: 'Stock added' }))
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
      await moveStock(connection, { partId: id, actor: user.id, delta: -used, source: 'repair', sourceId: repairId, repair: repairId })
    })
    send(201, { recorded: true })
    return true
  }
  if (repairId && path.endsWith('/invoice') && method === 'POST') {
    requireAdmin()
    const input = await readBody()
    const labour = amount(input.labour_minor)
    const discount = amount(input.discount_minor)
    const id = await transaction(db, (connection) => issueRepairInvoice(connection, { repairId, actor: user.id, labour, discount }, error))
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
    const starts = { today: 'UTC_DATE()', week: 'UTC_DATE() - INTERVAL 6 DAY', month: 'DATE_FORMAT(UTC_DATE(),\'%Y-%m-01\')', all: "'1970-01-01'" }
    if (!Object.hasOwn(starts, range)) throw error(400, 'Unknown report range.')
    const start = starts[range]
    const [[repairs], [[payments]], [[stock]], [workload], [[business]], [categories], [trend]] = await Promise.all([
      db.query(`SELECT status, COUNT(*) AS count FROM repair_jobs WHERE created_at >= ${start} GROUP BY status`),
      db.query(`SELECT COALESCE(SUM(amount_minor),0) AS collected_minor FROM invoice_payments WHERE created_at >= ${start}`),
      db.query(`SELECT COUNT(*) AS low_stock FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
        WHERE p.quantity<=p.reorder_level AND COALESCE(d.is_service,FALSE)=FALSE AND COALESCE(d.archived,FALSE)=FALSE`),
      db.query(`SELECT a.id,a.display_name,COUNT(CASE WHEN j.status NOT IN ('completed','ready_for_collection','collected','cancelled') THEN 1 END) AS active_jobs,
        COUNT(CASE WHEN j.status IN ('completed','ready_for_collection','collected') THEN 1 END) AS completed_jobs FROM accounts a
        LEFT JOIN repair_jobs j ON j.technician_id=a.id
        WHERE a.role='technician' AND a.active=TRUE GROUP BY a.id,a.display_name ORDER BY a.display_name`),
      db.query(`SELECT
        (SELECT COUNT(*) FROM accounts WHERE role='customer') AS customers,
        (SELECT COUNT(*) FROM repair_jobs) AS jobs,
        (SELECT COUNT(*) FROM repair_jobs WHERE status IN ('received','waiting_for_approval','waiting_for_parts')) AS pending,
        (SELECT COUNT(*) FROM repair_jobs WHERE status IN ('diagnosing','repairing','testing')) AS active,
        (SELECT COUNT(*) FROM repair_jobs WHERE status IN ('completed','ready_for_collection','collected')) AS completed,
        (SELECT COUNT(*) FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
          WHERE COALESCE(d.archived,FALSE)=FALSE) AS inventory_parts,
        (SELECT COALESCE(SUM(i.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM invoice_payments p WHERE p.invoice_id=i.id),0)),0)
          FROM repair_invoices i) AS outstanding_minor,
        (SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE,j.created_at,e.completed_at))) FROM repair_jobs j
          JOIN (SELECT repair_id,MAX(created_at) AS completed_at FROM repair_events WHERE status='completed' GROUP BY repair_id) e
          ON e.repair_id=j.id) AS average_minutes`),
      db.query(`SELECT d.category, COUNT(*) AS count FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
        WHERE j.created_at>=${start} GROUP BY d.category ORDER BY count DESC,d.category`),
      db.query(`SELECT DATE_FORMAT(created_at, '%x-W%v') AS week, SUM(amount_minor) AS total_minor
        FROM invoice_payments WHERE created_at>=UTC_DATE()-INTERVAL 89 DAY GROUP BY week ORDER BY week`),
    ])
    send(200, { repairs, collected_minor: payments.collected_minor, low_stock: stock.low_stock, workload,
      business, categories, trend })
    return true
  }
  return false
}
