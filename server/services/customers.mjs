import { randomUUID } from 'node:crypto'
import { hashPassword } from '../authentication/jwt-and-passwords.mjs'
import { transaction } from '../config/mysql-connection.mjs'
import { audit, fail, id, identifier, string } from './operations-store.mjs'
import { readSales } from './retail.mjs'

const customerProjection = `a.id,a.display_name AS fullName,a.email,a.active,
  COALESCE(p.phone,'') AS phone,COALESCE(p.address,'') AS address,COALESCE(p.notes,'') AS notes,p.created_at AS createdAt`

async function customers(db, search, customerId = null) {
  const [rows] = await db.execute(`SELECT ${customerProjection} FROM accounts a LEFT JOIN customer_profiles p ON p.customer_id=a.id
    WHERE a.role='customer' AND (? IS NULL OR a.id=?) AND
    LOCATE(LOWER(?),LOWER(CONCAT_WS(' ',a.display_name,a.email,p.phone,a.id)))>0
    ORDER BY a.active DESC,a.display_name,a.id LIMIT 400`, [customerId, customerId, search])
  return rows
}

async function customerHistory(db, customerId) {
  const [customer] = await customers(db, '', customerId)
  if (!customer) throw fail(404, 'Customer not found.')
  const [[devices], [repairs], [invoices], [payments], [warranties], [sales]] = await Promise.all([
    db.execute('SELECT id,category,brand,model FROM repair_devices WHERE customer_id=? ORDER BY brand,model', [customerId]),
    db.execute(`SELECT j.id,j.status,j.created_at,d.brand,d.model,deadline.expected_at FROM repair_jobs j
      JOIN repair_devices d ON d.id=j.device_id LEFT JOIN repair_deadlines deadline ON deadline.repair_id=j.id
      WHERE d.customer_id=? ORDER BY j.created_at DESC LIMIT 100`, [customerId]),
    db.execute(`SELECT i.id,i.repair_id,i.total_minor,i.created_at,
        i.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM invoice_payments p WHERE p.invoice_id=i.id),0) AS balance
      FROM repair_invoices i JOIN repair_jobs j ON j.id=i.repair_id JOIN repair_devices d ON d.id=j.device_id
      WHERE d.customer_id=? ORDER BY i.created_at DESC LIMIT 100`, [customerId]),
    db.execute(`SELECT p.id,p.invoice_id,p.amount_minor,p.method,p.created_at FROM invoice_payments p
      JOIN repair_invoices i ON i.id=p.invoice_id JOIN repair_jobs j ON j.id=i.repair_id JOIN repair_devices d ON d.id=j.device_id
      WHERE d.customer_id=? ORDER BY p.created_at DESC LIMIT 100`, [customerId]),
    db.execute(`SELECT w.id,DATE_FORMAT(w.expires_at,'%Y-%m-%d') AS expiresAt,w.terms,w.voided_at
      FROM operation_warranties w LEFT JOIN operation_sales s ON s.id=w.sale_id
      LEFT JOIN repair_invoices i ON i.id=w.invoice_id LEFT JOIN repair_jobs j ON j.id=i.repair_id
      LEFT JOIN repair_devices d ON d.id=j.device_id WHERE COALESCE(s.customer_id,d.customer_id)=?
      ORDER BY w.expires_at DESC LIMIT 100`, [customerId]),
    readSales(db, { customerId }).then((rows) => [rows]),
  ])
  return { customer, devices, repairs, invoices, payments, warranties, sales }
}

async function saveCustomer(db, admin, customerId, input) {
  const name = string(input.fullName, 100, 'the customer name')
  const email = string(input.email, 254, 'the email address').toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'Enter a valid email address.')
  const phone = string(input.phone, 60, 'the phone number', false)
  const address = string(input.address, 300, 'the address', false)
  const notes = string(input.notes, 500, 'the notes', false)
  const nextId = customerId ?? id()
  const password = string(input.password, 128, 'the portal password', false)
  if (password && password.length < 12) throw fail(400, 'Use at least 12 characters for a portal password.')
  const passwordHash = !customerId || password ? await hashPassword(password || randomUUID()) : null
  await transaction(db, async (connection) => {
    if (customerId) {
      const [[target]] = await connection.execute("SELECT id,email FROM accounts WHERE role='customer' AND id=? FOR UPDATE", [customerId])
      if (!target) throw fail(404, 'Customer not found.')
      if (email.endsWith('@fixflow.demo') && target.email !== email) throw fail(400, 'That domain is reserved for demo accounts.')
      await connection.execute('UPDATE accounts SET display_name=?,email=?,password_hash=COALESCE(?,password_hash) WHERE id=?', [name, email, passwordHash, customerId])
    } else {
      if (email.endsWith('@fixflow.demo')) throw fail(400, 'That domain is reserved for demo accounts.')
      await connection.execute("INSERT INTO accounts (id,email,display_name,password_hash,role) VALUES (?,?,?,?,'customer')", [nextId, email, name, passwordHash])
    }
    await connection.execute(`INSERT INTO customer_profiles (customer_id,phone,address,notes) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE phone=?,address=?,notes=?`, [nextId, phone, address, notes, phone, address, notes])
    await audit(connection, admin, customerId ? 'update' : 'create', 'customer', nextId)
  })
  return nextId
}

export async function directory({ db, user, path, search, method, readBody, send, ownership, scopeValues }) {
  if (path === '/api/search' && method === 'GET') {
    const term = string(search.get('q'), 100, 'the search term', false)
    if (term.length < 2) { send(200, []); return true }
    const [[repairs], [invoices], [directory], [products]] = await Promise.all([
      db.execute(`SELECT j.id,d.brand,d.model,j.status FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
        JOIN accounts a ON a.id=d.customer_id WHERE ${ownership}
        AND LOCATE(LOWER(?),LOWER(CONCAT_WS(' ',j.id,d.brand,d.model,j.complaint,${user.role === 'admin' ? 'a.display_name' : 'NULL'})))>0
        ORDER BY j.created_at DESC LIMIT 12`, [...scopeValues, term]),
      db.execute(`SELECT i.id,j.id AS repair_id,d.brand,d.model FROM repair_invoices i JOIN repair_jobs j ON j.id=i.repair_id
        JOIN repair_devices d ON d.id=j.device_id WHERE ${ownership}
        AND LOCATE(LOWER(?),LOWER(CONCAT_WS(' ',CONCAT('INV-',i.id),d.brand,d.model,j.id)))>0
        ORDER BY i.created_at DESC LIMIT 8`, [...scopeValues, term]),
      user.role === 'admin' ? customers(db, term).then((rows) => [rows.slice(0, 8)]) : [[]],
      user.role !== 'customer' ? db.execute(`SELECT p.id,p.name,p.sku FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
        WHERE COALESCE(d.archived,FALSE)=FALSE AND LOCATE(LOWER(?),LOWER(CONCAT_WS(' ',p.sku,p.name,d.category,d.barcode)))>0
        ORDER BY p.name LIMIT 8`, [term]) : [[]],
    ])
    send(200, [
      ...repairs.map((row) => ({ kind: 'Repair', id: row.id, repairId: row.id, label: row.brand + ' ' + row.model, detail: row.status })),
      ...invoices.map((row) => ({ kind: 'Invoice', id: String(row.id), repairId: row.repair_id,
        label: 'INV-' + row.id, detail: row.brand + ' ' + row.model })),
      ...directory.map((row) => ({ kind: 'Customer', id: row.id, label: row.fullName, detail: row.email })),
      ...products.map((row) => ({ kind: 'Product', id: row.id, label: row.name, detail: row.sku })),
    ])
    return true
  }
  if (!/^\/api\/customers(?:\/|$)/.test(path)) return false
  if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
  if (path === '/api/customers' && method === 'GET') {
    send(200, await customers(db, string(search.get('q'), 100, 'the search term', false)))
    return true
  }
  if (path === '/api/customers' && method === 'POST') {
    const customerId = await saveCustomer(db, user.id, null, await readBody())
    send(201, { id: customerId })
    return true
  }
  const match = path.match(/^\/api\/customers\/([a-f0-9-]{36})(?:\/(archive|restore))?$/)
  if (match) {
    const customerId = identifier(match[1])
    if (!match[2] && method === 'GET') {
      send(200, await customerHistory(db, customerId))
      return true
    }
    if (method === 'POST') {
      if (match[2]) {
        await transaction(db, async (connection) => {
          const [[customer]] = await connection.execute("SELECT id FROM accounts WHERE id=? AND role='customer' FOR UPDATE", [customerId])
          if (!customer) throw fail(404, 'Customer not found.')
          await connection.execute('UPDATE accounts SET active=? WHERE id=?', [match[2] === 'restore', customerId])
          await audit(connection, user.id, match[2], 'customer', customerId)
        })
      } else {
        await saveCustomer(db, user.id, customerId, await readBody())
      }
      send(200, { id: customerId })
      return true
    }
  }
  throw fail(404, 'Customer endpoint not found.')
}
