import { transaction } from '../config/mysql-connection.mjs'
import { shortDocumentReference } from '../../frontend/connected/src/lib/format.ts'
import { proportionalRefund } from '../../frontend/connected/src/domain/sale-refund.ts'
import { branchId } from './catalog.mjs'
import { audit, choice, fail, id, identifier, integer, itemLines, methods, moveStock, string } from './operations-store.mjs'

async function saleLines(db, saleIds) {
  const [lines] = await db.query(`SELECT l.*,COALESCE(returned.quantity,0) AS returned
    FROM operation_sale_lines l LEFT JOIN (
      SELECT r.sale_id,m.part_id,SUM(m.quantity_delta) AS quantity
      FROM operation_refunds r JOIN operation_stock_sources src ON src.source_id=r.id AND src.source_type='refund'
      JOIN inventory_movements m ON m.id=src.movement_id
      WHERE r.sale_id IN (?) GROUP BY r.sale_id,m.part_id
    ) returned ON returned.sale_id=l.sale_id AND returned.part_id=l.part_id
    WHERE l.sale_id IN (?) ORDER BY l.part_id`, [saleIds, saleIds])
  return lines
}

export async function readSales(db, { saleId = null, customerId = null } = {}) {
  const [rows] = await db.execute(`SELECT s.*,a.display_name AS customerName,i.id AS invoiceId,
      COALESCE((SELECT SUM(r.amount_minor) FROM operation_refunds r WHERE r.sale_id=s.id),0) AS refunded
    FROM operation_sales s LEFT JOIN accounts a ON a.id=s.customer_id
    JOIN operation_sale_invoices i ON i.sale_id=s.id
    WHERE (? IS NULL OR s.id=?) AND (? IS NULL OR s.customer_id=?) ORDER BY s.created_at DESC,s.id LIMIT 400`,
  [saleId, saleId, customerId, customerId])
  if (!rows.length) return []
  const lines = await saleLines(db, rows.map((row) => row.id))
  return rows.map((sale) => ({
    id: sale.id, branchId, receiptNumber: 'POS-' + shortDocumentReference(sale.id),
    invoiceId: sale.invoiceId, invoiceNumber: 'INV-' + shortDocumentReference(sale.invoiceId),
    customerId: sale.customer_id ?? '', customerName: sale.customerName ?? '', cashierId: sale.actor_id,
    createdAt: sale.created_at, subtotal: Number(sale.subtotal_minor), discount: Number(sale.discount_minor),
    total: Number(sale.total_minor), taxRate: 0, taxAmount: 0, paymentMethod: sale.method,
    amountPaid: Number(sale.total_minor), tendered: Number(sale.received_minor),
    refunded: Number(sale.refunded), idempotencyKey: sale.request_key, refundedFromSaleId: '',
    items: lines.filter((line) => line.sale_id === sale.id).map((line) => ({
      id: line.part_id, productId: line.part_id, productName: line.name, sku: line.sku,
      quantity: line.quantity, unitPrice: line.unit_price_minor, unitCost: line.unit_cost_minor,
      lineTotal: line.quantity * line.unit_price_minor, isService: Boolean(line.is_service), returnedQuantity: Number(line.returned),
    })),
  }))
}

export async function checkout(db, actor, input, options = {}) {
  const key = identifier(input.idempotencyKey)
  await db.execute('SELECT id FROM accounts WHERE id=? FOR UPDATE', [actor])
  const [[existing]] = await db.execute('SELECT id FROM operation_sales WHERE actor_id=? AND request_key=?', [actor, key])
  if (existing) return existing.id
  const requested = itemLines(input.lines)
  const customer = input.customerId ? identifier(input.customerId) : null
  if (customer) {
    const [[owner]] = await db.execute("SELECT id FROM accounts WHERE id=? AND role='customer' AND active=TRUE", [customer])
    if (!owner) throw fail(400, 'Choose an active customer.')
  }
  const method = choice(input.paymentMethod, methods, 'payment method')
  const discount = integer(input.discount ?? 0)
  const lines = []
  let subtotal = 0
  for (const item of requested) {
    const [[part]] = await db.execute(`SELECT p.*,COALESCE(d.cost_minor,0) AS cost_minor,d.is_service,d.archived
      FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id WHERE p.id=? FOR UPDATE`, [item.part])
    if (!part || part.archived || (!part.is_service && part.quantity < item.qty)) throw fail(409, 'Insufficient stock or unavailable product.')
    subtotal += item.qty * part.unit_price_minor
    lines.push({ part, qty: item.qty })
  }
  if (discount > subtotal) throw fail(400, 'Discount exceeds the subtotal.')
  const total = subtotal - discount
  const received = input.amountPaid == null ? total : integer(input.amountPaid, total, 20_000_000_000)
  if (method !== 'cash' && received !== total) throw fail(400, 'Recorded non-cash payment must match the sale total.')
  const saleId = options.id ?? id()
  const invoiceId = options.invoiceId ?? id()
  const at = options.at ?? new Date()
  await db.execute(`INSERT INTO operation_sales (id,actor_id,customer_id,request_key,subtotal_minor,discount_minor,total_minor,received_minor,method,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`, [saleId, actor, customer, key, subtotal, discount, total, received, method, at])
  for (const { part, qty } of lines) {
    await db.execute(`INSERT INTO operation_sale_lines (sale_id,part_id,name,sku,quantity,unit_price_minor,unit_cost_minor,is_service)
      VALUES (?,?,?,?,?,?,?,?)`, [saleId, part.id, part.name, part.sku, qty, part.unit_price_minor, part.cost_minor, Boolean(part.is_service)])
    if (!part.is_service) await moveStock(db, { partId: part.id, actor, delta: -qty, source: 'sale', sourceId: saleId, at })
  }
  await db.execute('INSERT INTO operation_sale_invoices (id,sale_id,issued_at) VALUES (?,?,?)', [invoiceId, saleId, at])
  await db.execute('INSERT INTO operation_sale_payments (id,invoice_id,amount_minor,method,paid_at) VALUES (?,?,?,?,?)', [id(), invoiceId, total, method, at])
  await audit(db, actor, 'checkout', 'sale', saleId, at)
  return saleId
}

export async function refund(db, actor, saleId, input, options = {}) {
  const key = identifier(input.requestKey)
  await db.execute('SELECT id FROM accounts WHERE id=? FOR UPDATE', [actor])
  const [[sale]] = await db.execute('SELECT subtotal_minor,total_minor FROM operation_sales WHERE id=? FOR UPDATE', [saleId])
  if (!sale) throw fail(404, 'Sale not found.')
  const [[duplicate]] = await db.execute('SELECT id FROM operation_refunds WHERE sale_id=? AND request_key=?', [saleId, key])
  if (duplicate) return duplicate.id
  const [[paid]] = await db.execute('SELECT COALESCE(SUM(amount_minor),0) AS total FROM operation_refunds WHERE sale_id=?', [saleId])
  const available = Number(sale.total_minor) - Number(paid.total)
  const restoreAll = input.restoreStock === true
  const requested = input.returnItems === undefined ? [] : itemLines(input.returnItems)
  if (requested.length && restoreAll) throw fail(400, 'Choose selected quantities or return all goods.')
  const lines = restoreAll || requested.length ? await saleLines(db, [saleId]) : []
  const selected = new Map(requested.map(({ part, qty }) => [part, qty]))
  const returnedLines = []
  let offset = 0
  let credit = 0
  for (const line of lines) {
    const returned = Number(line.returned)
    const qty = selected.get(line.part_id) ?? 0
    if (qty) {
      if (line.is_service || qty > line.quantity - returned) throw fail(409, 'A selected quantity exceeds the goods still eligible for return.')
      selected.delete(line.part_id)
      credit += proportionalRefund(Number(sale.subtotal_minor), Number(sale.total_minor),
        offset + returned * line.unit_price_minor, qty * line.unit_price_minor)
      returnedLines.push({ part: line.part_id, qty })
    } else if (restoreAll && !line.is_service && returned < line.quantity) {
      returnedLines.push({ part: line.part_id, qty: line.quantity - returned })
    }
    offset += line.quantity * line.unit_price_minor
  }
  if (selected.size) throw fail(400, 'Choose items on the original sale.')
  const amount = integer(requested.length ? credit : input.amount ?? available, 1, 20_000_000_000)
  if (amount > available) throw fail(409, 'Refund exceeds the sale’s remaining balance.')
  if (restoreAll && amount !== Number(sale.total_minor)) throw fail(400, 'Returning all stock requires a full refund.')
  const reason = string(input.reason, 500, 'the reason')
  const refundId = options.id ?? id()
  const at = options.at ?? new Date()
  await db.execute(`INSERT INTO operation_refunds (id,sale_id,actor_id,amount_minor,reason,restocked,request_key,created_at)
    VALUES (?,?,?,?,?,?,?,?)`, [refundId, saleId, actor, amount, reason, returnedLines.length > 0, key, at])
  for (const line of returnedLines) await moveStock(db, { partId: line.part, actor, delta: line.qty, source: 'refund', sourceId: refundId, reason, at })
  await audit(db, actor, 'refund', 'sale', saleId, at)
  return refundId
}

const drawerDto = (row) => ({ id: row.id, branchId, cashierId: row.actor_id, openingBalance: Number(row.opening_minor),
  closingBalance: row.closing_minor === null ? null : Number(row.closing_minor),
  expectedClosingBalance: row.expected_minor === null ? null : Number(row.expected_minor), note: row.note,
  openedAt: row.opened_at, closedAt: row.closed_at ?? '' })

async function drawerExpected(db, session) {
  if (session.closed_at) return Number(session.expected_minor)
  const [[amounts]] = await db.execute(`SELECT
    (SELECT COALESCE(SUM(total_minor),0) FROM operation_sales WHERE actor_id=? AND method='cash' AND created_at>=?) AS sales,
    (SELECT COALESCE(SUM(r.amount_minor),0) FROM operation_refunds r JOIN operation_sales s ON s.id=r.sale_id
      WHERE r.actor_id=? AND s.method='cash' AND r.created_at>=?) AS refunds`,
  [session.actor_id, session.opened_at, session.actor_id, session.opened_at])
  return Number(session.opening_minor) + Number(amounts.sales) - Number(amounts.refunds)
}

export async function retail({ db, user, path, method, readBody, send }) {
  if (!/^\/api\/(?:sales|refunds|held-sales|cash-sessions)(?:\/|$)/.test(path)) return false
  const saleId = path.match(/^\/api\/sales\/([a-f0-9-]{36})$/)?.[1]
  if (saleId && method === 'GET' && user.role !== 'technician') {
    const [record] = await readSales(db, { saleId, customerId: user.role === 'customer' ? user.id : null })
    if (!record) throw fail(404, 'Sale not found.')
    send(200, record)
    return true
  }
  if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
  if (path === '/api/cash-sessions' && method === 'GET') {
    const [rows] = await db.execute('SELECT * FROM operation_cash_sessions WHERE actor_id=? ORDER BY opened_at DESC LIMIT 200', [user.id])
    send(200, rows.map(drawerDto))
    return true
  }
  if (path === '/api/cash-sessions' && method === 'POST') {
    const input = await readBody()
    const register = id()
    await transaction(db, async (connection) => {
      await connection.execute('SELECT id FROM accounts WHERE id=? FOR UPDATE', [user.id])
      const [[open]] = await connection.execute('SELECT id FROM operation_cash_sessions WHERE actor_id=? AND closed_at IS NULL', [user.id])
      if (open) throw fail(409, 'This register already has an open session.')
      await connection.execute('INSERT INTO operation_cash_sessions (id,actor_id,opening_minor,note) VALUES (?,?,?,?)',
        [register, user.id, integer(input.openingBalance), string(input.note, 300, 'the register note', false)])
      await audit(connection, user.id, 'open', 'cash register', register)
    })
    const [[saved]] = await db.execute('SELECT * FROM operation_cash_sessions WHERE id=?', [register])
    send(201, drawerDto(saved))
    return true
  }
  const register = path.match(/^\/api\/cash-sessions\/([a-f0-9-]{36})\/(expected|close)$/)
  if (register?.[2] === 'expected' && method === 'GET') {
    const [[row]] = await db.execute('SELECT * FROM operation_cash_sessions WHERE id=? AND actor_id=?', [register[1], user.id])
    if (!row) throw fail(404, 'Register session not found.')
    send(200, await drawerExpected(db, row))
    return true
  }
  if (register?.[2] === 'close' && method === 'POST') {
    const input = await readBody()
    const counted = integer(input.countedCash)
    await transaction(db, async (connection) => {
      await connection.execute('SELECT id FROM accounts WHERE id=? FOR UPDATE', [user.id])
      const [[row]] = await connection.execute('SELECT * FROM operation_cash_sessions WHERE id=? AND actor_id=? FOR UPDATE', [register[1], user.id])
      if (!row || row.closed_at) throw fail(409, 'The register session is unavailable or already closed.')
      const expected = await drawerExpected(connection, row)
      await connection.execute('UPDATE operation_cash_sessions SET closing_minor=?,expected_minor=?,note=?,closed_at=CURRENT_TIMESTAMP(3) WHERE id=?',
        [counted, expected, string(input.note, 300, 'the register note', false) || row.note, row.id])
      await audit(connection, user.id, 'close', 'cash register', row.id)
    })
    const [[saved]] = await db.execute('SELECT * FROM operation_cash_sessions WHERE id=?', [register[1]])
    send(200, drawerDto(saved))
    return true
  }
  if (path === '/api/held-sales' && method === 'GET') {
    const [rows] = await db.execute(`SELECT h.*,a.display_name FROM operation_held_sales h LEFT JOIN accounts a ON a.id=h.customer_id
      WHERE h.actor_id=? ORDER BY h.created_at DESC LIMIT 100`, [user.id])
    send(200, rows.map((row) => ({ id: row.id, branchId, cashierId: row.actor_id, customerId: row.customer_id ?? '',
      customerName: row.display_name ?? '', items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
      discount: row.discount_minor, note: row.note, createdAt: row.created_at })))
    return true
  }
  if (path === '/api/held-sales' && method === 'POST') {
    const input = await readBody()
    const items = itemLines(input.items).map(({ part, qty }) => ({ productId: part, quantity: qty }))
    const customer = input.customerId ? identifier(input.customerId) : null
    if (customer) {
      const [[record]] = await db.execute("SELECT id FROM accounts WHERE id=? AND role='customer' AND active=TRUE", [customer])
      if (!record) throw fail(400, 'Choose an active customer.')
    }
    const cart = id()
    await db.execute(`INSERT INTO operation_held_sales (id,actor_id,customer_id,discount_minor,items,note) VALUES (?,?,?,?,?,?)`,
      [cart, user.id, customer, integer(input.discount ?? 0), JSON.stringify(items), string(input.note, 300, 'the note', false)])
    send(201, { id: cart })
    return true
  }
  const held = path.match(/^\/api\/held-sales\/([a-f0-9-]{36})\/discard$/)?.[1]
  if (held && method === 'POST') {
    const [removed] = await db.execute('DELETE FROM operation_held_sales WHERE id=? AND actor_id=?', [held, user.id])
    if (!removed.affectedRows) throw fail(404, 'Held cart not found.')
    send(200, { discarded: true })
    return true
  }
  if (path === '/api/sales' && method === 'GET') {
    send(200, await readSales(db))
    return true
  }
  if (path === '/api/sales' && method === 'POST') {
    const input = await readBody()
    const reference = await transaction(db, (connection) => checkout(connection, user.id, input))
    send(201, (await readSales(db, { saleId: reference }))[0])
    return true
  }
  if (path === '/api/refunds' && method === 'GET') {
    const [rows] = await db.query(`SELECT r.id,r.sale_id AS originalSaleId,i.id AS invoiceId,r.amount_minor AS amount,
      r.reason,r.restocked,r.actor_id AS approvedBy,r.created_at AS createdAt FROM operation_refunds r
      JOIN operation_sale_invoices i ON i.sale_id=r.sale_id ORDER BY r.created_at DESC LIMIT 400`)
    send(200, rows.map((row) => ({ ...row, amount: Number(row.amount) })))
    return true
  }
  const sale = path.match(/^\/api\/sales\/([a-f0-9-]{36})(?:\/(refund))?$/)
  if (sale?.[2] && method === 'POST') {
    const input = await readBody()
    const reference = await transaction(db, (connection) => refund(connection, user.id, sale[1], input))
    send(201, { id: reference })
    return true
  }
  throw fail(404, 'Retail endpoint not found.')
}
