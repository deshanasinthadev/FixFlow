import { transaction } from '../config/mysql-connection.mjs'
import { shortDocumentReference } from '../../frontend/connected/src/lib/format.ts'
import { branchId } from './catalog.mjs'
import { audit, choice, fail, id, identifier, integer, itemLines, methods, moveStock, string } from './operations-store.mjs'

async function orders(db, orderId = null) {
  const [orders] = await db.execute(`SELECT o.*,s.name AS supplierName,
    COALESCE((SELECT SUM(p.amount_minor) FROM operation_purchase_payments p WHERE p.purchase_id=o.id),0) AS paid
    FROM operation_purchases o JOIN operation_suppliers s ON s.id=o.supplier_id
    ${orderId ? 'WHERE o.id=?' : ''} ORDER BY o.created_at DESC,o.id LIMIT 300`, orderId ? [orderId] : [])
  if (!orders.length) return []
  const [lines] = await db.query(`SELECT l.*,p.name FROM operation_purchase_lines l JOIN inventory_parts p ON p.id=l.part_id
    WHERE purchase_id IN (?) ORDER BY l.part_id`, [orders.map((order) => order.id)])
  return orders.map((order) => {
    const rows = lines.filter((line) => line.purchase_id === order.id)
    const total = rows.reduce((sum, line) => sum + line.quantity * line.unit_cost_minor, 0)
    const received = rows.reduce((sum, line) => sum + line.received * line.unit_cost_minor, 0)
    return { id: order.id, poNumber: 'PO-' + shortDocumentReference(order.id), branchId, supplierId: order.supplier_id,
      supplierName: order.supplierName, status: order.status, supplierInvoiceNumber: order.supplier_reference,
      createdAt: order.created_at, receivedAt: ['received', 'partially_received'].includes(order.status) ? order.updated_at : '',
      total, received, paid: Number(order.paid), due: received - Number(order.paid),
      items: rows.map((line) => ({ id: line.part_id, productId: line.part_id, productName: line.name,
        quantityOrdered: line.quantity, quantityReceived: line.received, unitCost: line.unit_cost_minor })) }
  })
}

export async function createPurchase(db, actor, input, options = {}) {
  const supplierId = identifier(input.supplierId)
  const [[supplier]] = await db.execute('SELECT archived FROM operation_suppliers WHERE id=? FOR UPDATE', [supplierId])
  if (!supplier || supplier.archived) throw fail(400, 'Choose an active supplier.')
  const lines = itemLines(input.lines, 'unitCost')
  const orderId = options.id ?? id()
  const at = options.at ?? new Date()
  await db.execute(`INSERT INTO operation_purchases (id,supplier_id,actor_id,supplier_reference,created_at,updated_at)
    VALUES (?,?,?,?,?,?)`, [orderId, supplierId, actor, string(input.supplierInvoiceNumber, 100, 'the supplier reference', false), at, at])
  for (const line of lines) {
    const [[part]] = await db.execute(`SELECT p.id,d.archived,d.is_service FROM inventory_parts p
      LEFT JOIN product_details d ON d.part_id=p.id WHERE p.id=?`, [line.part])
    if (!part || part.archived || part.is_service) throw fail(400, 'Choose an active stock product.')
    await db.execute('INSERT INTO operation_purchase_lines (purchase_id,part_id,quantity,unit_cost_minor) VALUES (?,?,?,?)',
      [orderId, line.part, line.qty, line.price])
  }
  await audit(db, actor, 'create', 'purchase', orderId, at)
  return orderId
}

export async function updatePurchase(db, actor, orderId, action, input, at = new Date()) {
  const [[order]] = await db.execute('SELECT * FROM operation_purchases WHERE id=? FOR UPDATE', [orderId])
  if (!order) throw fail(404, 'Purchase order not found.')
  if (action === 'send' && order.status === 'draft') {
    await db.execute("UPDATE operation_purchases SET status='sent',updated_at=? WHERE id=?", [at, orderId])
  } else if (action === 'cancel' && ['draft', 'sent'].includes(order.status)) {
    await db.execute("UPDATE operation_purchases SET status='cancelled',cancellation_reason=?,updated_at=? WHERE id=?",
      [string(input.reason, 500, 'the reason'), at, orderId])
  } else if (action === 'receive') {
    const key = identifier(input.requestKey)
    const [[previous]] = await db.execute('SELECT purchase_id FROM operation_purchase_receipts WHERE purchase_id=? AND request_key=?', [orderId, key])
    if (previous) return
    if (!['sent', 'partially_received'].includes(order.status)) throw fail(409, 'This purchase order cannot receive stock.')
    const received = itemLines(input.lines)
    const [remaining] = await db.execute('SELECT part_id,quantity,received FROM operation_purchase_lines WHERE purchase_id=?', [orderId])
    for (const delivery of received) {
      const line = remaining.find((entry) => entry.part_id === delivery.part)
      if (!line || delivery.qty > line.quantity - line.received) throw fail(409, 'The delivery exceeds the outstanding order quantity.')
      await moveStock(db, { partId: delivery.part, actor, delta: delivery.qty, source: 'purchase', sourceId: orderId, at })
      line.received += delivery.qty
      await db.execute('UPDATE operation_purchase_lines SET received=? WHERE purchase_id=? AND part_id=?', [line.received, orderId, delivery.part])
    }
    const status = remaining.every((line) => line.received === line.quantity) ? 'received' : 'partially_received'
    const reference = string(input.supplierInvoiceNumber, 100, 'the supplier reference', false) || order.supplier_reference
    await db.execute('UPDATE operation_purchases SET status=?,supplier_reference=?,updated_at=? WHERE id=?', [status, reference, at, orderId])
    await db.execute('INSERT INTO operation_purchase_receipts (purchase_id,request_key,actor_id,created_at) VALUES (?,?,?,?)', [orderId, key, actor, at])
  } else if (action === 'pay') {
    const amount = integer(input.amount, 1)
    const method = choice(input.method, methods, 'payment method')
    const reference = string(input.reference, 100, 'the payment reference')
    const [[received]] = await db.execute('SELECT COALESCE(SUM(received*unit_cost_minor),0) AS total FROM operation_purchase_lines WHERE purchase_id=?', [orderId])
    const [[paid]] = await db.execute('SELECT COALESCE(SUM(amount_minor),0) AS total FROM operation_purchase_payments WHERE purchase_id=?', [orderId])
    if (amount > Number(received.total) - Number(paid.total)) throw fail(409, 'Payment exceeds the received balance.')
    await db.execute('INSERT INTO operation_purchase_payments (id,purchase_id,actor_id,amount_minor,method,reference,created_at) VALUES (?,?,?,?,?,?,?)',
      [id(), orderId, actor, amount, method, reference, at])
  } else {
    throw fail(409, 'This action is unavailable for the current purchase status.')
  }
  await audit(db, actor, action, 'purchase', orderId, at)
}

const supplierFields = (input) => [
  string(input.name, 100, 'the supplier name'), string(input.contactPerson, 100, 'the contact person', false),
  string(input.phone, 60, 'the phone number', false), string(input.email, 254, 'the email address', false),
  string(input.address, 300, 'the address', false), string(input.notes, 500, 'the notes', false),
]

export async function purchasing({ db, user, path, method, readBody, send }) {
  if (!/^\/api\/(?:suppliers|purchases)(?:\/|$)/.test(path)) return false
  if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
  if (path === '/api/suppliers' && method === 'GET') {
    const [rows] = await db.query(`SELECT s.id,s.name,s.contact_person AS contactPerson,s.phone,s.email,s.address,s.notes,
      s.archived,s.created_at AS createdAt,
      COALESCE((SELECT SUM(l.received*l.unit_cost_minor) FROM operation_purchases o JOIN operation_purchase_lines l ON l.purchase_id=o.id WHERE o.supplier_id=s.id),0) -
      COALESCE((SELECT SUM(p.amount_minor) FROM operation_purchases o JOIN operation_purchase_payments p ON p.purchase_id=o.id WHERE o.supplier_id=s.id),0) AS balancePayable
      FROM operation_suppliers s ORDER BY s.archived,s.name`)
    send(200, rows.map((row) => ({ ...row, balancePayable: Number(row.balancePayable) })))
    return true
  }
  if (path === '/api/suppliers' && method === 'POST') {
    const supplierId = id()
    const input = await readBody()
    await transaction(db, async (connection) => {
      await connection.execute('INSERT INTO operation_suppliers (id,name,contact_person,phone,email,address,notes) VALUES (?,?,?,?,?,?,?)',
        [supplierId, ...supplierFields(input)])
      await audit(connection, user.id, 'create', 'supplier', supplierId)
    })
    send(201, { id: supplierId })
    return true
  }
  const supplier = path.match(/^\/api\/suppliers\/([a-f0-9-]{36})(?:\/(archive))?$/)
  if (supplier && method === 'POST') {
    const input = await readBody()
    await transaction(db, async (connection) => {
      const [[record]] = await connection.execute('SELECT id FROM operation_suppliers WHERE id=? FOR UPDATE', [supplier[1]])
      if (!record) throw fail(404, 'Supplier not found.')
      if (supplier[2]) {
        const [[open]] = await connection.execute("SELECT COUNT(*) AS total FROM operation_purchases WHERE supplier_id=? AND status IN ('draft','sent','partially_received')", [record.id])
        if (open.total) throw fail(409, 'Close the supplier’s open orders before archiving.')
        await connection.execute('UPDATE operation_suppliers SET archived=TRUE WHERE id=?', [record.id])
      } else {
        await connection.execute('UPDATE operation_suppliers SET name=?,contact_person=?,phone=?,email=?,address=?,notes=? WHERE id=?',
          [...supplierFields(input), record.id])
      }
      await audit(connection, user.id, supplier[2] || 'update', 'supplier', record.id)
    })
    send(200, { id: supplier[1] })
    return true
  }
  if (path === '/api/purchases' && method === 'GET') {
    send(200, await orders(db))
    return true
  }
  if (path === '/api/purchases' && method === 'POST') {
    const input = await readBody()
    const order = await transaction(db, (connection) => createPurchase(connection, user.id, input))
    send(201, (await orders(db, order))[0])
    return true
  }
  const purchase = path.match(/^\/api\/purchases\/([a-f0-9-]{36})\/(send|receive|cancel|pay)$/)
  if (purchase && method === 'POST') {
    const input = await readBody()
    await transaction(db, (connection) => updatePurchase(connection, user.id, purchase[1], purchase[2], input))
    send(200, (await orders(db, purchase[1]))[0])
    return true
  }
  throw fail(404, 'Purchasing endpoint not found.')
}
