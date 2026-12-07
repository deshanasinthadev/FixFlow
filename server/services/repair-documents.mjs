import { transaction } from '../config/mysql-connection.mjs'
import { shortDocumentReference } from '../../frontend/connected/src/lib/format.ts'
import { issueRepairInvoice } from './commerce.mjs'
import { audit, calendarDate, choice, fail, id, identifier, integer, string } from './operations-store.mjs'

async function quotes(db, ownership, values, role) {
  const [rows] = await db.execute(`SELECT q.*,d.brand,d.model FROM operation_quotes q
    JOIN repair_jobs j ON j.id=q.repair_id JOIN repair_devices d ON d.id=j.device_id
    WHERE ${ownership} ${role === 'customer' ? "AND q.status<>'draft'" : ''} ORDER BY q.created_at DESC,q.id LIMIT 300`, values)
  if (!rows.length) return []
  const [lines] = await db.query('SELECT * FROM operation_quote_lines WHERE quote_id IN (?) ORDER BY seq', [rows.map((row) => row.id)])
  return rows.map((quote) => ({ ...quote, number: 'QT-' + shortDocumentReference(quote.id), labour_minor: Number(quote.labour_minor),
    discount_minor: Number(quote.discount_minor), total_minor: Number(quote.total_minor),
    lines: lines.filter((line) => line.quote_id === quote.id) }))
}

export async function saveQuote(db, actor, input, options = {}) {
  const repair = identifier(input.repair)
  const [[job]] = await db.execute('SELECT id FROM repair_jobs WHERE id=? FOR UPDATE', [repair])
  if (!job) throw fail(404, 'Repair not found.')
  if (!Array.isArray(input.lines) || input.lines.length > 20) throw fail(400, 'Enter up to 20 quotation lines.')
  const lines = input.lines.map((line) => ({
    description: string(line?.description, 150, 'the line description'),
    quantity: integer(line?.quantity, 1, 1000), price: integer(line?.unitPrice, 0, 10_000_000),
  }))
  const labour = integer(input.labour ?? 0)
  const discount = integer(input.discount ?? 0)
  const parts = lines.reduce((sum, line) => sum + line.quantity * line.price, 0)
  const total = parts + labour - discount
  if (total < 0 || total > 2_000_000_000) throw fail(400, 'Check the quotation amount and discount.')
  const quote = options.id ?? id()
  const at = options.at ?? new Date()
  if (options.edit) {
    await db.execute('UPDATE operation_quotes SET labour_minor=?,discount_minor=?,total_minor=? WHERE id=?', [labour, discount, total, quote])
    await db.execute('DELETE FROM operation_quote_lines WHERE quote_id=?', [quote])
  } else {
    await db.execute(`INSERT INTO operation_quotes (id,repair_id,actor_id,previous_id,labour_minor,discount_minor,total_minor,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`, [quote, repair, actor, options.previous ?? null, labour, discount, total, at, at])
  }
  for (const [index, line] of lines.entries()) {
    await db.execute('INSERT INTO operation_quote_lines (quote_id,seq,description,quantity,unit_price_minor) VALUES (?,?,?,?,?)',
      [quote, index + 1, line.description, line.quantity, line.price])
  }
  await audit(db, actor, options.edit ? 'edit' : 'create', 'quotation', quote, at)
  return quote
}

async function warranties(db, role, userId) {
  const [rows] = await db.execute(`SELECT w.id,w.invoice_id,w.sale_id,w.part_id,w.terms,w.voided_at,w.created_at,
    COALESCE(d.customer_id,s.customer_id) AS customer_id,a.display_name AS customerName,
    COALESCE(CONCAT_WS(' ',d.brand,d.model),l.name) AS deviceName,
    j.id AS repair_id,DATE_FORMAT(w.starts_at,'%Y-%m-%d') AS start,DATE_FORMAT(w.expires_at,'%Y-%m-%d') AS expiry,
    CASE WHEN w.voided_at IS NOT NULL THEN 'void'
      WHEN w.starts_at>UTC_DATE() THEN 'upcoming' WHEN w.expires_at<UTC_DATE() THEN 'expired' ELSE 'active' END AS status,
    w.voided_at IS NULL AND w.starts_at<=UTC_DATE() AND w.expires_at BETWEEN UTC_DATE() AND UTC_DATE()+INTERVAL 30 DAY AS expiring
    FROM operation_warranties w LEFT JOIN repair_invoices i ON i.id=w.invoice_id LEFT JOIN repair_jobs j ON j.id=i.repair_id
    LEFT JOIN repair_devices d ON d.id=j.device_id LEFT JOIN operation_sales s ON s.id=w.sale_id
    LEFT JOIN operation_sale_lines l ON l.sale_id=w.sale_id AND l.part_id=w.part_id
    LEFT JOIN accounts a ON a.id=COALESCE(d.customer_id,s.customer_id)
    WHERE (?='admin' OR COALESCE(d.customer_id,s.customer_id)=?) ORDER BY w.expires_at DESC,w.id LIMIT 300`, [role, userId])
  if (!rows.length) return []
  const [claims] = await db.query('SELECT id,warranty_id,issue,findings,status,created_at FROM operation_warranty_claims WHERE warranty_id IN (?) ORDER BY created_at DESC', [rows.map((row) => row.id)])
  return rows.map((row) => ({ ...row, number: 'WAR-' + shortDocumentReference(row.id),
    deviceName: row.deviceName || (row.sale_id ? 'Counter purchase' : 'Repair'),
    claims: claims.filter((claim) => claim.warranty_id === row.id) }))
}

async function updateQuote(db, user, quoteId, action, input, ownership, values) {
  const [[visible]] = await db.execute(`SELECT j.id FROM operation_quotes q JOIN repair_jobs j ON j.id=q.repair_id
    JOIN repair_devices d ON d.id=j.device_id WHERE q.id=? AND ${ownership}`, [quoteId, ...values])
  if (!visible) throw fail(404, 'Quotation not found.')
  const [[job]] = await db.execute(`SELECT j.status,d.customer_id FROM repair_jobs j
    JOIN repair_devices d ON d.id=j.device_id WHERE j.id=? FOR UPDATE`, [visible.id])
  const [[q]] = await db.execute('SELECT * FROM operation_quotes WHERE id=? FOR UPDATE', [quoteId])
  if (user.role === 'customer' && !['approve','reject'].includes(action)) throw fail(403, 'Administrator account required.')
  if (user.role === 'technician') throw fail(403, 'Administrator or owning customer account required.')
  if (action === 'edit' && q.status === 'draft') return saveQuote(db, user.id, { ...input, repair: q.repair_id }, { id: quoteId, edit: true })
  if (action === 'revise' && ['sent','rejected','approved'].includes(q.status)) {
    await db.execute("UPDATE operation_quotes SET status='superseded' WHERE id=?", [quoteId])
    return saveQuote(db, user.id, { ...input, repair: q.repair_id }, { previous: quoteId })
  }
  if (action === 'send' && q.status === 'draft') {
    const [[open]] = await db.execute("SELECT id FROM operation_quotes WHERE repair_id=? AND status IN ('sent','approved','invoiced') LIMIT 1", [q.repair_id])
    if (open) throw fail(409, 'Revise the existing quotation before sending another one.')
    await db.execute("UPDATE operation_quotes SET status='sent' WHERE id=?", [quoteId])
    await db.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
      [job.customer_id, q.repair_id, 'Your repair quotation is ready for review.'])
  } else if (['approve','reject'].includes(action) && q.status === 'sent') {
    const status = action === 'approve' ? 'approved' : 'rejected'
    await db.execute('UPDATE operation_quotes SET status=?,decision_note=?,decided_by=? WHERE id=?',
      [status, string(input.note, 500, 'the decision note', false), user.id, quoteId])
  } else if (action === 'invoice' && q.status === 'approved') {
    const labour = Number(q.labour_minor)
    const discount = Number(q.discount_minor)
    const invoice = await issueRepairInvoice(db, { repairId: q.repair_id, actor: user.id, labour, discount,
      expectedParts: Number(q.total_minor) - labour + discount }, fail)
    await db.execute("UPDATE operation_quotes SET status='invoiced',invoice_id=? WHERE id=?", [invoice, quoteId])
  } else {
    throw fail(409, 'This action is unavailable for the current quotation status.')
  }
  await audit(db, user.id, action, 'quotation', quoteId)
  return quoteId
}

export async function repairDocuments({ db, user, path, method, readBody, send, ownership, scopeValues }) {
  if (!/^\/api\/(?:quotes|warranties|warranty-claims)(?:\/|$)/.test(path)) return false
  if (path === '/api/quotes' && method === 'GET') {
    send(200, await quotes(db, ownership, scopeValues, user.role))
    return true
  }
  if (path === '/api/quotes' && method === 'POST') {
    if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
    const input = await readBody()
    const quote = await transaction(db, (connection) => saveQuote(connection, user.id, input))
    send(201, { id: quote })
    return true
  }
  const quote = path.match(/^\/api\/quotes\/([a-f0-9-]{36})\/(edit|revise|send|approve|reject|invoice)$/)
  if (quote && method === 'POST') {
    const input = await readBody()
    const updated = await transaction(db, (connection) => updateQuote(connection, user, quote[1], quote[2], input, ownership, scopeValues))
    send(200, { id: updated })
    return true
  }
  if (user.role === 'technician') throw fail(403, 'Administrator or owning customer account required.')
  if (path === '/api/warranties' && method === 'GET') {
    send(200, await warranties(db, user.role, user.id))
    return true
  }
  if (path === '/api/warranties' && method === 'POST') {
    if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
    const input = await readBody()
    const start = calendarDate(input.start)
    const expiry = calendarDate(input.expiry)
    if (expiry < start) throw fail(400, 'Warranty expiry must be on or after its start.')
    const warranty = id()
    const invoice = input.invoiceId ? integer(input.invoiceId, 1, Number.MAX_SAFE_INTEGER) : null
    const sale = input.saleId ? identifier(input.saleId) : null
    const part = input.partId ? identifier(input.partId) : null
    if (invoice ? (sale || part) : (!sale || !part)) throw fail(400, 'Choose a repair invoice or a product on a counter sale.')
    await transaction(db, async (connection) => {
      const [[original]] = invoice ? await connection.execute("SELECT DATE_FORMAT(created_at,'%Y-%m-%d') AS issued FROM repair_invoices WHERE id=?", [invoice]) :
        await connection.execute(`SELECT DATE_FORMAT(s.created_at,'%Y-%m-%d') AS issued FROM operation_sales s
          JOIN operation_sale_lines l ON l.sale_id=s.id WHERE s.id=? AND l.part_id=?`, [sale, part])
      if (!original || start < original.issued) throw fail(400, 'Warranty must refer to an issued invoice or sold item, and start on or after issue.')
      await connection.execute(`INSERT INTO operation_warranties (id,invoice_id,sale_id,part_id,actor_id,starts_at,expires_at,terms)
        VALUES (?,?,?,?,?,?,?,?)`, [warranty, invoice, sale, part, user.id, start, expiry, string(input.terms, 500, 'the terms')])
      await audit(connection, user.id, 'issue', 'warranty', warranty)
    })
    send(201, { id: warranty })
    return true
  }
  const warranty = path.match(/^\/api\/warranties\/([a-f0-9-]{36})\/(claim|void)$/)
  if (warranty && method === 'POST') {
    const input = await readBody()
    const target = await transaction(db, async (connection) => {
      const [[record]] = await connection.execute(`SELECT w.id,w.voided_at,
        UTC_DATE() BETWEEN w.starts_at AND w.expires_at AS covered,COALESCE(s.customer_id,d.customer_id) AS owner
        FROM operation_warranties w LEFT JOIN operation_sales s ON s.id=w.sale_id LEFT JOIN repair_invoices i ON i.id=w.invoice_id
        LEFT JOIN repair_jobs j ON j.id=i.repair_id LEFT JOIN repair_devices d ON d.id=j.device_id WHERE w.id=? FOR UPDATE`, [warranty[1]])
      if (!record || (user.role !== 'admin' && record.owner !== user.id)) throw fail(404, 'Warranty not found.')
      if (record.voided_at) throw fail(409, 'The warranty was withdrawn.')
      if (warranty[2] === 'void') {
        if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
        await connection.execute('UPDATE operation_warranties SET voided_at=CURRENT_TIMESTAMP(3),void_reason=? WHERE id=?',
          [string(input.reason, 500, 'the withdrawal reason'), record.id])
        await audit(connection, user.id, 'void', 'warranty', record.id)
        return record.id
      }
      if (!record.covered) throw fail(409, 'The warranty is outside its coverage period.')
      const [[open]] = await connection.execute("SELECT id FROM operation_warranty_claims WHERE warranty_id=? AND status IN ('submitted','approved') LIMIT 1", [record.id])
      if (open) throw fail(409, 'This warranty already has an open claim.')
      const claim = id()
      await connection.execute('INSERT INTO operation_warranty_claims (id,warranty_id,actor_id,issue) VALUES (?,?,?,?)',
        [claim, record.id, user.id, string(input.issue, 500, 'the reported issue')])
      await audit(connection, user.id, 'submit', 'warranty claim', claim)
      return claim
    })
    send(200, { id: target })
    return true
  }
  const claim = path.match(/^\/api\/warranty-claims\/([a-f0-9-]{36})$/)
  if (claim && method === 'POST') {
    if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
    const input = await readBody()
    const status = choice(input.status, ['approved','rejected','resolved'], 'claim decision')
    const findings = string(input.findings, 500, 'the inspection findings')
    await transaction(db, async (connection) => {
      const [[current]] = await connection.execute('SELECT status FROM operation_warranty_claims WHERE id=? FOR UPDATE', [claim[1]])
      if (!current) throw fail(404, 'Claim not found.')
      if ((status === 'resolved' && current.status !== 'approved') || (status !== 'resolved' && current.status !== 'submitted'))
        throw fail(409, 'This claim has already been decided.')
      await connection.execute('UPDATE operation_warranty_claims SET status=?,findings=?,decided_by=? WHERE id=?', [status, findings, user.id, claim[1]])
      await audit(connection, user.id, status, 'warranty claim', claim[1])
    })
    send(200, { id: claim[1] })
    return true
  }
  throw fail(404, 'Repair document endpoint not found.')
}
