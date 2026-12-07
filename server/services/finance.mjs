import { transaction } from '../config/mysql-connection.mjs'
import { branchId } from './catalog.mjs'
import { audit, calendarDate, choice, expenseCategories, fail, id, integer, methods, string } from './operations-store.mjs'

const dateKey = (date) => date.toISOString().slice(0, 10)
export function reportingWindow(range, now = new Date(), custom = {}) {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const oneDay = 86_400_000
  const starts = {
    today: day,
    week: day - ((now.getUTCDay() + 6) % 7) * oneDay,
    month: Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    year: Date.UTC(now.getUTCFullYear(), 0, 1),
  }
  if (range !== 'custom' && !Object.hasOwn(starts, range)) throw fail(400, 'Choose a reporting period.')
  const start = range === 'custom' ? Date.parse(calendarDate(custom.from)) : starts[range]
  const end = range === 'custom' ? Date.parse(calendarDate(custom.through)) : day
  if (end < start || end - start >= 366 * oneDay) throw fail(400, 'Choose a date range of up to 366 days.')
  const points = []
  for (let at = start; at <= end; at += oneDay) {
    const date = dateKey(new Date(at))
    const key = range === 'year' ? date.slice(0, 7) : date
    if (points.at(-1) !== key) points.push(key)
  }
  return { from: dateKey(new Date(start)), to: dateKey(new Date(end + oneDay)), through: dateKey(new Date(end)), points }
}

export async function financialReport(db, range, custom) {
  const window = reportingWindow(range, new Date(), custom)
  const [rows] = await db.query(`SELECT DATE_FORMAT(x.at,'%Y-%m-%d') AS day,x.kind,SUM(x.amount) AS amount,COUNT(*) AS entries FROM (
    SELECT paid_at AS at,'sales' AS kind,amount_minor AS amount FROM operation_sale_payments
    UNION ALL SELECT created_at,'repairs',amount_minor FROM invoice_payments
    UNION ALL SELECT created_at,'refunds',amount_minor FROM operation_refunds
    UNION ALL SELECT spent_at,'expenses',amount_minor FROM operation_expenses
    UNION ALL SELECT s.created_at,'saleCost',SUM(l.unit_cost_minor*l.quantity) FROM operation_sales s
      JOIN operation_sale_lines l ON l.sale_id=s.id GROUP BY s.id
    UNION ALL SELECT r.created_at,'refundCost',SUM(l.unit_cost_minor*m.quantity_delta) FROM operation_refunds r
      JOIN operation_stock_sources src ON src.source_type='refund' AND src.source_id=r.id
      JOIN inventory_movements m ON m.id=src.movement_id
      JOIN operation_sale_lines l ON l.sale_id=r.sale_id AND l.part_id=m.part_id GROUP BY r.id
    UNION ALL SELECT i.created_at,'repairCost',SUM(COALESCE(src.unit_cost_minor,0)*-m.quantity_delta)
      FROM repair_invoices i JOIN inventory_movements m ON m.repair_id=i.repair_id
      LEFT JOIN operation_stock_sources src ON src.movement_id=m.id GROUP BY i.id
  ) x WHERE x.at>=? AND x.at<? GROUP BY day,x.kind`, [window.from, window.to])
  const [[unpriced]] = await db.execute(`SELECT COUNT(*) AS count FROM repair_invoices i
    JOIN inventory_movements m ON m.repair_id=i.repair_id LEFT JOIN operation_stock_sources s ON s.movement_id=m.id
    WHERE i.created_at>=? AND i.created_at<? AND s.unit_cost_minor IS NULL`, [window.from, window.to])
  const [[receivables]] = await db.query(`SELECT COALESCE(SUM(i.total_minor-COALESCE(
    (SELECT SUM(p.amount_minor) FROM invoice_payments p WHERE p.invoice_id=i.id),0)),0) AS amount FROM repair_invoices i`)
  const empty = () => ({ sales: 0, repairs: 0, refunds: 0, expenses: 0, saleCost: 0, refundCost: 0, repairCost: 0, saleCount: 0 })
  const totals = empty()
  const series = new Map(window.points.map((key) => [key, empty()]))
  for (const row of rows) {
    const period = series.get(range === 'year' ? row.day.slice(0, 7) : row.day)
    const amount = Number(row.amount)
    period[row.kind] += amount
    totals[row.kind] += amount
    if (row.kind === 'sales') { period.saleCount += row.entries; totals.saleCount += row.entries }
  }
  const figures = (data) => {
    const revenue = data.sales + data.repairs - data.refunds
    const cost = data.saleCost + data.repairCost - data.refundCost
    return { ...data, revenue, cost, gross: revenue - cost, profit: revenue - cost - data.expenses }
  }
  return { range, from: window.from, through: window.through,
    total: figures(totals), series: [...series].map(([period, data]) => ({ period, ...figures(data) })),
    outstanding: Number(receivables.amount), unpricedRepairMovements: unpriced.count }
}

const expenseDto = (row) => ({
  id: row.id, branchId, category: row.category, amount: Number(row.amount_minor), description: row.description,
  method: row.method, attachmentUrl: row.hasReceipt ? '/api/expenses/' + row.id + '/receipt' : '',
  recordedBy: row.recordedBy, spentAt: row.spentAt + 'T00:00:00.000Z',
  createdAt: row.created_at, reversalOf: row.reversal_of, reversed: Boolean(row.reversed),
})
const expenseSelect = `SELECT e.*,DATE_FORMAT(e.spent_at,'%Y-%m-%d') AS spentAt,a.display_name AS recordedBy,
  EXISTS(SELECT 1 FROM operation_expenses r WHERE r.reversal_of=e.id) AS reversed,
  EXISTS(SELECT 1 FROM operation_expense_receipts r WHERE r.expense_id=e.id) AS hasReceipt
  FROM operation_expenses e JOIN accounts a ON a.id=e.actor_id`

export async function addExpense(db, actor, input, expenseId = id(), at = new Date()) {
  await db.execute(`INSERT INTO operation_expenses (id,actor_id,category,amount_minor,description,method,spent_at,created_at)
    VALUES (?,?,?,?,?,?,?,?)`, [expenseId, actor, choice(input.category, expenseCategories, 'expense category'),
    integer(input.amount, 1), string(input.description, 500, 'the expense description'), choice(input.method, methods, 'payment method'),
    calendarDate(String(input.spentAt ?? '').slice(0, 10)), at])
  await audit(db, actor, 'create', 'expense', expenseId, at)
  return expenseId
}

async function reverseExpense(db, actor, expenseId, reason) {
  const [[old]] = await db.execute("SELECT e.*,DATE_FORMAT(spent_at,'%Y-%m-%d') AS spent FROM operation_expenses e WHERE id=? FOR UPDATE", [expenseId])
  if (!old || old.reversal_of) throw fail(409, 'Only an original expense can be reversed.')
  const [[previous]] = await db.execute('SELECT id FROM operation_expenses WHERE reversal_of=?', [expenseId])
  if (previous) throw fail(409, 'This expense was already reversed.')
  await db.execute(`INSERT INTO operation_expenses (id,actor_id,category,amount_minor,description,method,spent_at,reversal_of)
    VALUES (?,?,?,?,?,?,?,?)`, [id(), actor, old.category, -Number(old.amount_minor), reason, old.method, old.spent, expenseId])
  await audit(db, actor, 'reverse', 'expense', expenseId)
}

export async function finance({ db, user, path, search, method, readBody, send }) {
  if (!/^\/api\/(?:expenses|financial-report|audit-log)(?:\/|$)/.test(path)) return false
  if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
  if (path === '/api/financial-report' && method === 'GET') {
    send(200, await financialReport(db, search.get('range') ?? 'week', { from: search.get('from'), through: search.get('through') }))
    return true
  }
  if (path === '/api/audit-log' && method === 'GET') {
    const [rows] = await db.query(`SELECT l.id,l.actor_id AS actorId,a.display_name AS actorName,l.action,l.target_kind AS targetType,
      l.target_id AS targetId,l.created_at AS at FROM operation_audit l JOIN accounts a ON a.id=l.actor_id ORDER BY l.id DESC LIMIT 500`)
    send(200, rows.map((row) => ({ ...row, id: String(row.id), branchId, detail: '' })))
    return true
  }
  if (path === '/api/expenses' && method === 'GET') {
    const category = search.get('category')
    const from = search.get('from')
    const to = search.get('to')
    const [rows] = await db.execute(expenseSelect + ` WHERE (? IS NULL OR e.category=?) AND (? IS NULL OR e.spent_at>=?)
      AND (? IS NULL OR e.spent_at<=?) ORDER BY e.spent_at DESC,e.created_at DESC,e.id LIMIT 1000`,
    [category, category && choice(category, expenseCategories, 'category'), from, from && calendarDate(from), to, to && calendarDate(to)])
    send(200, rows.map(expenseDto))
    return true
  }
  if (path === '/api/expenses' && method === 'POST') {
    const input = await readBody()
    const reference = await transaction(db, (connection) => addExpense(connection, user.id, input))
    const [[record]] = await db.execute(expenseSelect + ' WHERE e.id=?', [reference])
    send(201, expenseDto(record))
    return true
  }
  const adjust = path.match(/^\/api\/expenses\/([a-f0-9-]{36})\/(reverse|correct)$/)
  if (adjust && method === 'POST') {
    const input = await readBody()
    const reference = await transaction(db, async (connection) => {
      await reverseExpense(connection, user.id, adjust[1], string(input.reason, 500, 'the correction reason'))
      return adjust[2] === 'correct' ? addExpense(connection, user.id, input) : adjust[1]
    })
    send(200, { id: reference })
    return true
  }
  throw fail(404, 'Finance endpoint not found.')
}
