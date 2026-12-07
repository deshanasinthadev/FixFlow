import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { getTableConfig, MySqlDialect } from 'drizzle-orm/mysql-core'
import { createDemoPool } from '../src/server/database/demo-connection.ts'
import * as s from '../src/server/database/schema.ts'
import { seedMissingRepairStatus, seedRecentActivity, seedRecords } from './seed-demo-records.mjs'

const pool = createDemoPool(process.env)
const db = drizzle(pool)
const tables = [
  s.seedState, s.users, s.customers, s.suppliers, s.products, s.devices, s.repairs, s.repairParts,
  s.repairActivity, s.quotations, s.stockMovements, s.purchases, s.invoices, s.payments,
  s.expenses, s.warranties, s.warrantyClaims, s.returns, s.messages, s.notifications, s.auditLogs,
  s.aiDiagnostics, s.aiConversations,
]
const links = {
  products: { supplier_id: 'suppliers' },
  devices: { customer_id: 'customers' },
  repairs: { customer_id: 'customers', technician_id: 'users' },
  repair_parts: { repair_id: 'repairs', product_id: 'products' },
  repair_activity: { repair_id: 'repairs' },
  quotations: { customer_id: 'customers', repair_id: 'repairs' },
  stock_movements: { product_id: 'products' },
  purchases: { supplier_id: 'suppliers' },
  invoices: { customer_id: 'customers', repair_id: 'repairs' },
  payments: { customer_id: 'customers', invoice_id: 'invoices' },
  warranties: { customer_id: 'customers', invoice_id: 'invoices' },
  warranty_claims: { customer_id: 'customers', warranty_id: 'warranties' },
  returns_table: { customer_id: 'customers', invoice_id: 'invoices' },
  messages: { customer_id: 'customers' },
  ai_diagnostics: { repair_id: 'repairs' },
}
const unique = { products: ['sku','barcode'], invoices: ['invoice_no'], payments: ['payment_id'], repairs: ['job_id'] }
const dialect = new MySqlDialect()
const quote = (value) => '`' + value.replaceAll('`', '``') + '`'
function createTable(table) {
  const { name, columns } = getTableConfig(table)
  const fields = columns.map((column) => {
    const value = column.default
    const defaultValue = value === undefined ? '' : ' DEFAULT ' + (
      typeof value === 'object' ? dialect.sqlToQuery(value).sql : pool.escape(value)
    )
    return quote(column.name) + ' ' + column.getSQLType() + (column.notNull ? ' NOT NULL' : '') +
      (column.autoIncrement ? ' AUTO_INCREMENT' : '') + (column.primary ? ' PRIMARY KEY' : '') + defaultValue
  })
  const constraints = Object.entries(links[name] ?? {}).map(([field, parent]) =>
    'FOREIGN KEY (' + quote(field) + ') REFERENCES ' + quote(parent) + ' (' + quote('id') + ')')
  for (const field of unique[name] ?? []) constraints.push('UNIQUE (' + quote(field) + ')')
  return 'CREATE TABLE IF NOT EXISTS ' + quote(name) + ' (' + [...fields,...constraints].join(',') + ') ENGINE=InnoDB'
}

const lock = await pool.getConnection()
try {
  const checkOnly = process.argv[2] === '--check'
  if (!checkOnly) {
    const [[result]] = await lock.query("SELECT GET_LOCK('fixflow-next-demo-seed', 10) AS acquired")
    if (result.acquired !== 1) throw new Error('A demo seed is already running.')
  }
  const [[identity]] = await lock.query('SELECT DATABASE() AS schema_name, @@port AS mysql_port')
  const [existing] = await lock.query('SHOW TABLES')
  const names = existing.map((row) => Object.values(row)[0])
  const allowed = new Set(tables.map((table) => getTableConfig(table).name))
  if (names.some((name) => !allowed.has(name)) || (names.length && !names.includes('demo_seed_state')))
    throw new Error('The target is not an owned FixFlow Next demo schema. Existing tables were preserved.')
  if (!checkOnly) {
    for (const table of tables) await lock.query(createTable(table))
    const [state] = await db.select().from(s.seedState)
    if (state && (state.id !== 1 || ![1, 2].includes(state.version))) throw new Error('Unrecognized demo seed version.')
    const now = new Date()
    await db.transaction(async (tx) => {
      if (!state) {
        await seedRecords(tx)
        await tx.insert(s.seedState).values({ id: 1, version: 2 })
      } else if (state.version === 1) {
        await tx.update(s.seedState).set({ version: 2 }).where(eq(s.seedState.id, 1))
      }
      if (state?.version !== 2) await seedMissingRepairStatus(tx, now)
      await seedRecentActivity(tx, now)
    })
    console.log('Checked the FixFlow Next fixture version and daily ledger.')
  }
  const counts = {}
  for (const name of allowed) {
    const [[result]] = await lock.query('SELECT COUNT(*) AS count FROM ' + quote(name))
    counts[name] = Number(result.count)
  }
  const [[reconciliation]] = await lock.query(`SELECT
    (SELECT COUNT(*) FROM products p WHERE p.stock <> (SELECT COALESCE(SUM(m.qty),0) FROM stock_movements m WHERE m.product_id=p.id)) AS stock_mismatches,
    (SELECT COUNT(*) FROM invoices i WHERE i.paid <> (SELECT COALESCE(SUM(p.amount),0) FROM payments p WHERE p.invoice_id=i.id)
      OR i.balance <> i.total-i.paid) AS invoice_mismatches`)
  console.log(JSON.stringify({ ...identity, counts, reconciliation }, null, 2))
  if (Object.values(reconciliation).some(Number)) process.exitCode = 1
} finally {
  lock.destroy()
  await pool.end()
}
