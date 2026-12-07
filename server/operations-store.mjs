import { randomUUID } from 'node:crypto'

export const methods = ['cash', 'card', 'bank_transfer', 'other']
export const expenseCategories = ['rent', 'electricity', 'internet', 'transport', 'parts', 'salaries', 'tools', 'consumables', 'maintenance', 'marketing', 'other']
export const operationTables = [
  'product_details', 'customer_profiles', 'operation_expenses', 'operation_suppliers', 'operation_purchases',
  'operation_purchase_lines', 'operation_purchase_payments', 'operation_purchase_receipts', 'operation_sales', 'operation_sale_lines',
  'operation_sale_invoices', 'operation_sale_payments', 'operation_refunds',
  'operation_stock_sources', 'operation_quotes', 'operation_quote_lines', 'operation_warranties', 'operation_warranty_claims',
  'operation_audit', 'operation_imports', 'operation_held_sales', 'operation_cash_sessions',
]

export const fail = (status, message) => Object.assign(new Error(message), { status })
export function wholeNumber(value, min, max, error) {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
    (typeof value === 'string' && !/^\d+$/.test(value))) throw error(400, 'Enter a whole number.')
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < min || number > max) throw error(400, 'Number is out of range.')
  return number
}
export const integer = (value, min = 0, max = 1_000_000_000) => wholeNumber(value, min, max, fail)
export const identifier = (value) => {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) throw fail(400, 'Choose a valid record.')
  return value.toLowerCase()
}
export const string = (value, maxlength, label, required = true) => {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || value.trim().length > maxlength || (required && !value.trim())) throw fail(400, 'Check ' + label + '.')
  return value.trim()
}
export const choice = (value, options, label) => {
  if (!options.includes(value)) throw fail(400, 'Choose a valid ' + label + '.')
  return value
}
export const calendarDate = (value) => {
  const input = string(value, 10, 'the date')
  const date = new Date(input + 'T00:00:00.000Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== input ||
    input < '2000-01-01' || input > '2100-12-31') throw fail(400, 'Choose a valid date.')
  return input
}
export const id = () => randomUUID()
export const audit = (db, actor, action, kind, target, at = new Date()) => db.execute(
  'INSERT INTO operation_audit (actor_id,action,target_kind,target_id,created_at) VALUES (?,?,?,?,?)', [actor, action, kind, target, at])

export async function moveStock(db, { partId, actor, delta, source, sourceId = null, reason = '', repair = null, at = new Date() }) {
  const [[part]] = await db.execute(`SELECT p.*,d.cost_minor,COALESCE(d.is_service,FALSE) AS is_service,
    COALESCE(d.archived,FALSE) AS archived FROM inventory_parts p
    LEFT JOIN product_details d ON d.part_id=p.id WHERE p.id=? FOR UPDATE`, [partId])
  if (!part || part.is_service || (part.archived && source !== 'refund')) throw fail(409, 'That product is unavailable for stock movement.')
  const before = part.quantity
  const after = before + delta
  if (after < 0) throw fail(409, 'Insufficient stock for ' + part.name + '.')
  if (after > 1_000_000_000) throw fail(409, 'Stock limit exceeded.')
  await db.execute('UPDATE inventory_parts SET quantity=? WHERE id=?', [after, partId])
  const [{ insertId }] = await db.execute(`INSERT INTO inventory_movements
    (part_id,actor_id,repair_id,quantity_delta,unit_price_minor,created_at) VALUES (?,?,?,?,?,?)`, [partId, actor, repair, delta, part.unit_price_minor, at])
  await db.execute('INSERT INTO operation_stock_sources (movement_id,source_type,source_id,unit_cost_minor,reason) VALUES (?,?,?,?,?)',
    [insertId, source, sourceId, part.cost_minor, reason])
  return { id: String(insertId), part, before, after, delta, at }
}

export function itemLines(value, priceKey) {
  if (!Array.isArray(value) || !value.length || value.length > 30) throw fail(400, 'Enter 1 to 30 line items.')
  const items = value.map((entry) => {
    if (!entry || typeof entry !== 'object') throw fail(400, 'Check the line items.')
    return { part: identifier(entry.productId), qty: integer(entry.quantity, 1, 1000),
      ...(priceKey && { price: integer(entry[priceKey], 0, 10_000_000) }) }
  }).sort((left, right) => left.part.localeCompare(right.part))
  if (new Set(items.map((item) => item.part)).size !== items.length) throw fail(400, 'Combine quantities for duplicate products.')
  return items
}
