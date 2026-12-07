import { transaction } from '../config/mysql-connection.mjs'
import { audit, choice, fail, id, identifier, integer, moveStock, string } from './operations-store.mjs'

export const branchId = 'br_colombo'
const projection = `p.id,p.sku,p.name,p.quantity AS stockOnHand,p.unit_price_minor AS priceCents,
  p.reorder_level AS minStock,COALESCE(d.category,'Uncategorised') AS category,d.barcode,
  COALESCE(d.cost_minor,0) AS costCents,COALESCE(d.tax_rate,0) AS taxRate,
  COALESCE(d.warranty_months,0) AS warrantyMonths,COALESCE(d.is_service,FALSE) AS isService,
  COALESCE(d.archived,FALSE) AS archived,COALESCE(d.created_at,UTC_TIMESTAMP(3)) AS createdAt,
  COALESCE(d.updated_at,UTC_TIMESTAMP(3)) AS updatedAt`
const dto = (row) => ({ ...row, barcode: row.barcode ?? '', taxRate: Number(row.taxRate),
  isService: Boolean(row.isService), archived: Boolean(row.archived), branchId, reserved: 0 })

async function getProduct(db, productId, lock = false) {
  const [[row]] = await db.execute(`SELECT ${projection} FROM inventory_parts p
    LEFT JOIN product_details d ON d.part_id=p.id WHERE p.id=?${lock ? ' FOR UPDATE' : ''}`, [productId])
  return row && dto(row)
}

async function saveProduct(db, actor, input, current, options = {}) {
  const product = { ...current, ...input }
  const productId = current?.id ?? id()
  const sku = string(product.sku, 48, 'the SKU')
  const name = string(product.name, 100, 'the name')
  const category = string(product.category || 'Uncategorised', 80, 'the category')
  const barcode = string(product.barcode, 80, 'the barcode', false) || null
  const price = integer(product.priceCents)
  const cost = integer(product.costCents ?? 0)
  const tax = Number(product.taxRate ?? 0)
  if (!Number.isFinite(tax) || tax < 0 || tax > 100) throw fail(400, 'Check the VAT rate.')
  const threshold = integer(product.minStock ?? 0, 0, 1_000_000)
  const warranty = integer(product.warrantyMonths ?? 0, 0, 120)
  if (product.isService !== undefined && typeof product.isService !== 'boolean') throw fail(400, 'Check the product type.')
  const isService = Boolean(product.isService)
  const stock = integer(product.stockOnHand ?? 0, 0, 1_000_000)
  if (isService && (stock || current?.stockOnHand)) throw fail(409, 'Set stock to zero before changing an item to a service.')
  if (current) await db.execute('UPDATE inventory_parts SET sku=?,name=?,unit_price_minor=?,reorder_level=? WHERE id=?', [sku, name, price, threshold, productId])
  else await db.execute('INSERT INTO inventory_parts (id,sku,name,unit_price_minor,reorder_level) VALUES (?,?,?,?,?)', [productId, sku, name, price, threshold])
  await db.execute(`INSERT INTO product_details (part_id,category,barcode,cost_minor,tax_rate,warranty_months,is_service,archived)
    VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE category=?,barcode=?,cost_minor=?,tax_rate=?,warranty_months=?,is_service=?,archived=?`,
  [productId, category, barcode, cost, tax, warranty, isService, Boolean(options.archived),
    category, barcode, cost, tax, warranty, isService, Boolean(options.archived)])
  const delta = stock - (current?.stockOnHand ?? 0)
  if (delta && (!current || options.importId)) await moveStock(db, { partId: productId, actor, delta,
    source: options.importId ? 'import' : 'opening', sourceId: options.importId ?? null, reason: options.reason ?? 'Opening stock' })
  await audit(db, actor, current ? 'update' : 'create', 'product', productId)
  return getProduct(db, productId)
}

const historyType = { purchase: 'purchase_in', sale: 'sale_out', refund: 'adjustment', repair: 'repair_use', opening: 'opening', import: 'adjustment', adjustment: 'adjustment' }

const movementDto = (row) => ({
  id: String(row.id), productId: row.part_id, branchId, type: historyType[row.source_type] ?? (row.repair_id ? 'repair_use' : 'purchase_in'),
  qty: row.quantity_delta, before: Number(row.balance) - row.quantity_delta, after: Number(row.balance),
  reason: row.reason, refId: row.source_id ?? row.repair_id ?? '', actorId: row.actor_id, at: row.created_at,
})

export async function catalog({ db, user, path, search, method, readBody, send }) {
  if (path === '/api/catalog' && method === 'GET') {
    if (user.role === 'customer') throw fail(403, 'Staff account required.')
    const [rows] = await db.query(`SELECT ${projection} FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
      WHERE COALESCE(d.archived,FALSE)=FALSE ORDER BY p.name,p.id LIMIT 1000`)
    send(200, rows.map((row) => dto(user.role === 'admin' ? row : { ...row, costCents: 0 })))
    return true
  }
  if (!/^\/api\/(?:catalog|stock-movements|catalog-imports)(?:\/|$)/.test(path)) return false
  if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
  if (path === '/api/catalog' && method === 'POST') {
    const input = await readBody()
    send(201, await transaction(db, (connection) => saveProduct(connection, user.id, input)))
    return true
  }
  const match = path.match(/^\/api\/catalog\/([a-f0-9-]{36})(?:\/(archive|adjust))?$/)
  if (match) {
    const productId = identifier(match[1])
    if (method === 'GET' && !match[2]) {
      const row = await getProduct(db, productId)
      if (!row) throw fail(404, 'Product not found.')
      send(200, row)
      return true
    }
    if (method === 'POST') {
      const input = await readBody()
      const result = await transaction(db, async (connection) => {
        const current = await getProduct(connection, productId, true)
        if (!current || current.archived) throw fail(404, 'Active product not found.')
        if (match[2] === 'archive') {
          if (current.stockOnHand) throw fail(409, 'Adjust the remaining stock to zero before archiving this product.')
          await saveProduct(connection, user.id, {}, current, { archived: true })
          return { archived: true }
        }
        if (match[2] === 'adjust') {
          if (typeof input.qty !== 'number' || !Number.isSafeInteger(input.qty) || !input.qty || Math.abs(input.qty) > 1_000_000)
            throw fail(400, 'Enter a nonzero whole-number adjustment.')
          const reason = string(input.reason, 500, 'the adjustment reason')
          const movement = await moveStock(connection, { partId: productId, actor: user.id, delta: input.qty, source: 'adjustment', reason })
          await audit(connection, user.id, 'adjust', 'product', productId)
          return { id: movement.id, productId, before: movement.before, after: movement.after, qty: movement.delta,
            type: 'adjustment', branchId, reason, refId: '', actorId: user.id, at: movement.at }
        }
        return saveProduct(connection, user.id, { ...input, stockOnHand: current.stockOnHand }, current)
      })
      send(200, result)
      return true
    }
  }
  if (path === '/api/stock-movements' && method === 'GET') {
    const part = search.get('part')
    const limit = integer(search.get('limit') ?? '120', 1, 500)
    const [rows] = await db.query(`SELECT m.*,s.reason,s.source_type,s.source_id,
      SUM(m.quantity_delta) OVER(PARTITION BY m.part_id ORDER BY m.id ROWS UNBOUNDED PRECEDING) AS balance
      FROM inventory_movements m LEFT JOIN operation_stock_sources s ON s.movement_id=m.id
      ${part ? 'WHERE m.part_id=?' : ''} ORDER BY m.id DESC LIMIT ?`, part ? [identifier(part), limit] : [limit])
    send(200, rows.map(movementDto))
    return true
  }
  if (path === '/api/catalog-imports' && method === 'POST') {
    const input = await readBody()
    const strategy = choice(input.strategy, ['skip', 'update'], 'duplicate policy')
    const filename = string(input.filename, 150, 'the filename')
    if (!Array.isArray(input.rows) || !input.rows.length || input.rows.length > 200) throw fail(400, 'Import 1 to 200 rows at a time.')
    const batchId = id()
    const result = await transaction(db, async (connection) => {
      const records = []
      let skipped = 0
      for (const raw of input.rows) {
        if (!raw || typeof raw !== 'object') throw fail(400, 'Check the imported products.')
        const sku = string(raw.sku, 48, 'the SKU')
        const [[existing]] = await connection.execute('SELECT id FROM inventory_parts WHERE sku=? FOR UPDATE', [sku])
        if (existing && strategy === 'skip') { skipped++; continue }
        if (records.some((record) => record.after.sku.toLowerCase() === sku.toLowerCase())) throw fail(400, 'The import contains duplicate SKU ' + sku + '.')
        const before = existing ? await getProduct(connection, existing.id, true) : null
        if (before?.archived) throw fail(409, 'Restore the archived SKU before importing it.')
        const after = await saveProduct(connection, user.id, raw, before, { importId: batchId, reason: 'CSV import' })
        const [[last]] = await connection.execute('SELECT MAX(id) AS id FROM inventory_movements WHERE part_id=?', [after.id])
        records.push({ before, after, movementId: last.id })
      }
      await connection.execute('INSERT INTO operation_imports (id,actor_id,filename,records) VALUES (?,?,?,?)',
        [batchId, user.id, filename, JSON.stringify(records)])
      return { batchId, created: records.filter((record) => !record.before).length,
        updated: records.filter((record) => record.before).length, skipped }
    })
    send(201, result)
    return true
  }
  const undo = path.match(/^\/api\/catalog-imports\/([a-f0-9-]{36})\/undo$/)?.[1]
  if (undo && method === 'POST') {
    await transaction(db, async (connection) => {
      const [[batch]] = await connection.execute('SELECT records,undone_at FROM operation_imports WHERE id=? FOR UPDATE', [undo])
      if (!batch || batch.undone_at) throw fail(409, 'This import has already been undone or does not exist.')
      for (const { before, after, movementId } of (typeof batch.records === 'string' ? JSON.parse(batch.records) : batch.records)) {
        const current = await getProduct(connection, after.id, true)
        const [[last]] = await connection.execute('SELECT MAX(id) AS id FROM inventory_movements WHERE part_id=?', [after.id])
        if (!current || Object.keys(after).some((key) => JSON.stringify(current[key]) !== JSON.stringify(after[key])) || last.id !== movementId)
          throw fail(409, 'An imported product has changed since this batch. Review its history before adjusting it.')
        const target = before ?? { ...after, stockOnHand: 0 }
        await saveProduct(connection, user.id, target, current, { importId: undo, reason: 'CSV import reversed' })
        if (!before) await connection.execute('UPDATE product_details SET archived=TRUE WHERE part_id=?', [after.id])
      }
      await connection.execute('UPDATE operation_imports SET undone_at=CURRENT_TIMESTAMP(3) WHERE id=?', [undo])
      await audit(connection, user.id, 'undo', 'import', undo)
    })
    send(200, { undone: true })
    return true
  }
  throw fail(404, 'Catalog endpoint not found.')
}
