import assert from 'node:assert/strict'
import { connect, migrate } from './config/mysql-connection.mjs'
import { demoEmail, demoMarker, demoPassword, requireDemoEnvironment, requireSeededDemo } from './demo-environment.mjs'
import { columns, prepareDemo, writeDemo } from '../database/demo-data/demo-fixtures.mjs'
import { verifyPassword } from './authentication/jwt-and-passwords.mjs'
import { operationTables } from './services/operations-store.mjs'
import { writeDemoOperations } from '../database/demo-data/demo-operations.mjs'
import { prepareExpansion, seedMissingDailyActivity, writeCatalogExamples, writeExpansion, writeWorkflowExamples } from '../database/demo-data/demo-expansion.mjs'

const env = process.env
const [command, confirmation, ...extra] = process.argv.slice(2)
const reset = command === 'reset'
requireDemoEnvironment(env)
if (!['seed', 'reset', 'check'].includes(command) || extra.length ||
  (reset ? confirmation !== '--confirm=' + env.MYSQL_DATABASE : confirmation !== undefined)) {
  throw new Error('Use seed, check, or reset --confirm=' + env.MYSQL_DATABASE + '. Reset replaces all synthetic data and rehearsal changes in the owned sandbox.')
}

const coreTables = Object.keys(columns)
const tables = [...coreTables, ...operationTables]
const markerTable = 'fixflow_demo_state'
const receiptTable = 'operation_expense_receipts'
const photoTable = 'repair_photos'
const revocationTable = 'auth_revocations'
const batchTable = 'fixflow_demo_batches'
const expansion = 'coverage-v1'
const workflows = 'repair-workflows-v1'
const catalogExamples = 'catalog-import-v1'
const db = connect(env)
const connection = await db.getConnection()
const lock = 'fixflow-demo:' + env.MYSQL_DATABASE

async function count(table) {
  const [[row]] = await connection.query('SELECT COUNT(*) AS records FROM ' + table)
  return Number(row.records)
}

async function hasBatch(name) {
  const [available] = await connection.execute('SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?', [batchTable])
  if (!available.length) return false
  const [rows] = await connection.execute('SELECT 1 FROM ' + batchTable + ' WHERE name=?', [name])
  return rows.length > 0
}

async function check() {
  await requireSeededDemo(connection)
  const expanded = await hasBatch(expansion)
  const workflowExamples = await hasBatch(workflows)
  const counts = Object.fromEntries(await Promise.all(tables.map(async (table) => [table, await count(table)])))
  const [[roles], [stages], [money], [stock], [history], [integrity]] = await Promise.all([
    connection.query('SELECT role, COUNT(*) AS records FROM accounts GROUP BY role'),
    connection.query('SELECT status, COUNT(*) AS records FROM repair_jobs GROUP BY status'),
    connection.query(`SELECT SUM(paid=0) AS unpaid, SUM(paid>0 AND paid<total_minor) AS partial,
      SUM(paid=total_minor) AS paid, SUM(total_minor-paid) AS outstanding_lkr_cents
      FROM (SELECT i.total_minor, COALESCE(SUM(p.amount_minor),0) AS paid FROM repair_invoices i
      LEFT JOIN invoice_payments p ON p.invoice_id=i.id GROUP BY i.id) AS bills`),
    connection.query(`SELECT SUM(p.quantity=0) AS out_of_stock, SUM(p.quantity BETWEEN 1 AND p.reorder_level) AS low_stock,
      SUM(p.quantity>p.reorder_level) AS healthy_stock FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
      WHERE COALESCE(d.is_service,FALSE)=FALSE AND COALESCE(d.archived,FALSE)=FALSE`),
    connection.query(`SELECT (SELECT DATEDIFF(MAX(created_at),MIN(created_at)) FROM repair_jobs) AS repair_history_days,
      (SELECT COUNT(DISTINCT repair_id) FROM support_messages) AS support_threads,
      (SELECT COUNT(*) FROM customer_notifications WHERE read_at IS NULL) AS unread_notifications,
      (SELECT COALESCE(SUM(amount_minor),0) FROM invoice_payments WHERE created_at>=UTC_DATE()) AS today_lkr_cents`),
    connection.query(`SELECT
      (SELECT COUNT(*) FROM inventory_parts part WHERE part.quantity<>COALESCE(
        (SELECT SUM(quantity_delta) FROM inventory_movements m WHERE m.part_id=part.id),0)) AS stock_errors,
      (SELECT COUNT(*) FROM repair_invoices i WHERE i.total_minor<>i.labour_minor+i.parts_minor-i.discount_minor
        OR i.parts_minor<>COALESCE((SELECT SUM(-quantity_delta*unit_price_minor) FROM inventory_movements WHERE repair_id=i.repair_id),0)
        OR i.total_minor<COALESCE((SELECT SUM(amount_minor) FROM invoice_payments WHERE invoice_id=i.id),0)) AS billing_errors,
      (SELECT COUNT(*) FROM repair_jobs j WHERE j.status<>COALESCE(
        (SELECT e.status FROM repair_events e WHERE e.repair_id=j.id ORDER BY e.id DESC LIMIT 1),'')
        OR (j.status IN ('completed','ready_for_collection','collected') AND COALESCE(
          (SELECT passed FROM repair_checks c WHERE c.repair_id=j.id ORDER BY c.id DESC LIMIT 1),FALSE)=FALSE)) AS workflow_errors,
      (SELECT COUNT(*) FROM operation_sales s LEFT JOIN operation_sale_invoices i ON i.sale_id=s.id
        LEFT JOIN operation_sale_payments p ON p.invoice_id=i.id
        WHERE i.id IS NULL OR p.id IS NULL OR p.amount_minor<>s.total_minor OR s.subtotal_minor-s.discount_minor<>s.total_minor
        OR s.subtotal_minor<>(SELECT COALESCE(SUM(l.quantity*l.unit_price_minor),0) FROM operation_sale_lines l WHERE l.sale_id=s.id)
        OR s.total_minor<(SELECT COALESCE(SUM(r.amount_minor),0) FROM operation_refunds r WHERE r.sale_id=s.id)) AS retail_errors,
      (SELECT COUNT(*) FROM operation_purchases o WHERE EXISTS (
        SELECT 1 FROM operation_purchase_lines l WHERE l.purchase_id=o.id AND l.received>l.quantity)
        OR (SELECT COALESCE(SUM(p.amount_minor),0) FROM operation_purchase_payments p WHERE p.purchase_id=o.id)>
          (SELECT COALESCE(SUM(l.received*l.unit_cost_minor),0) FROM operation_purchase_lines l WHERE l.purchase_id=o.id)) AS purchasing_errors,
      (SELECT COUNT(*) FROM operation_quotes q WHERE q.labour_minor+
        (SELECT COALESCE(SUM(l.quantity*l.unit_price_minor),0) FROM operation_quote_lines l WHERE l.quote_id=q.id)<>q.total_minor+q.discount_minor) AS quotation_errors`),
  ])
  for (const value of Object.values(integrity[0])) assert.equal(Number(value), 0, 'Demo ledger or workflow reconciliation failed.')
  const [accounts] = await connection.query("SELECT email,password_hash,active FROM accounts WHERE id LIKE 'dec0f100-%'")
  const authenticated = await Promise.all(accounts.map(async ({ active, email, password_hash }) =>
    Boolean(active) && demoEmail.test(email) && await verifyPassword(demoPassword, password_hash)))
  assert.equal(authenticated.filter(Boolean).length, expanded ? 62 : 40, 'Seeded role credentials failed verification.')
  const [[marker]] = await connection.query('SELECT seeded_at,business_seeded_at,model_version FROM fixflow_demo_state WHERE id=1')
  console.log(JSON.stringify({ database: env.MYSQL_DATABASE, ...marker, expanded, workflowExamples, counts, roles, stages,
    billing: money[0], inventory: stock[0], history: history[0], integrity: integrity[0],
    credential_hashes_verified: authenticated.length }, null, 2))
}

try {
  await connection.query("SET SESSION time_zone = '+00:00'")
  if (command === 'check') {
    await check()
  } else {
    const [[{ acquired }]] = await connection.execute('SELECT GET_LOCK(?,0) AS acquired', [lock])
    if (!acquired) throw new Error('Stop the connected demo API and any other demo seed process before writing fixtures.')
    const [schema] = await connection.query('SHOW FULL TABLES')
    const existing = schema.map((entry) => Object.values(entry))
    if (existing.some(([name, type]) => type !== 'BASE TABLE' || ![...tables, markerTable, receiptTable, photoTable, revocationTable, batchTable].includes(name))) {
      throw new Error('The demo schema contains unrelated objects. Use a new empty dedicated schema.')
    }
    const marked = existing.some(([name]) => name === markerTable)
    if (!marked) {
      if (reset) throw new Error('Reset requires a previously seeded demo-owned schema.')
      for (const [table] of existing) {
        if (await count(table)) throw new Error('Existing records found. Use a new empty dedicated schema.')
      }
      await migrate(connection)
      await connection.query(`CREATE TABLE ${markerTable} (
        id TINYINT PRIMARY KEY, marker VARCHAR(100) NOT NULL,
        seeded_at DATETIME(3), model_version VARCHAR(32), business_seeded_at DATETIME(3)
      ) ENGINE=InnoDB`)
      await connection.execute('INSERT INTO ' + markerTable + ' (id,marker) VALUES (1,?)', [demoMarker])
    }
    const [[state]] = await connection.query('SELECT * FROM ' + markerTable + ' WHERE id=1')
    if (state?.marker !== demoMarker || (reset && !state.seeded_at)) throw new Error('Demo ownership could not be verified.')
    await migrate(connection)
    if (reset && (await count(receiptTable) || await count(photoTable))) throw new Error('This demo has stored files. Existing files and records were preserved.')
    if (reset && await hasBatch(expansion)) throw new Error('This demo has permanent fixtures. Create a separate empty demo schema for a new rehearsal.')
    if (!Object.hasOwn(state, 'business_seeded_at')) await connection.query('ALTER TABLE fixflow_demo_state ADD COLUMN business_seeded_at DATETIME(3)')
    if (!reset && state.seeded_at && state.business_seeded_at) {
      console.log('The demo schema is already seeded. Existing records were preserved.')
    } else {
      const plan = reset || !state.seeded_at ? await prepareDemo() : null
      await connection.beginTransaction()
      try {
        if (reset) {
          await connection.query('DELETE FROM operation_expenses WHERE reversal_of IS NOT NULL')
          await connection.query('UPDATE operation_quotes SET previous_id=NULL WHERE previous_id IS NOT NULL')
          for (const table of [...tables].reverse()) await connection.query('DELETE FROM ' + table)
        } else if (plan) {
          for (const table of tables) assert.equal(await count(table), 0, 'The unseeded schema contains existing records.')
        } else {
          for (const table of operationTables) assert.equal(await count(table), 0, 'New business tables contain existing records. They were preserved.')
        }
        if (plan) {
          await writeDemo(connection, plan)
          await connection.execute('UPDATE ' + markerTable + ' SET seeded_at=?,model_version=? WHERE id=1', [plan.now, plan.model_version])
        }
        const now = plan?.now ?? new Date()
        await writeDemoOperations(connection, now)
        await connection.execute('UPDATE ' + markerTable + ' SET business_seeded_at=? WHERE id=1', [now])
        await connection.commit()
      } catch (error) {
        await connection.rollback()
        throw error
      }
    }
    if (!reset) {
      await connection.query('CREATE TABLE IF NOT EXISTS ' + batchTable +
        ' (name VARCHAR(80) PRIMARY KEY, seeded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB')
      const now = new Date()
      const plan = await hasBatch(expansion) ? null : await prepareExpansion(now, env.ML_ORIGIN)
      const needsWorkflows = !await hasBatch(workflows)
      const needsCatalog = !await hasBatch(catalogExamples)
      await connection.beginTransaction()
      try {
        if (plan) {
          await writeExpansion(connection, plan)
          await connection.execute('INSERT INTO ' + batchTable + ' (name) VALUES (?)', [expansion])
        }
        if (needsWorkflows) {
          await writeWorkflowExamples(connection)
          await connection.execute('INSERT INTO ' + batchTable + ' (name) VALUES (?)', [workflows])
        }
        if (needsCatalog) {
          await writeCatalogExamples(connection)
          await connection.execute('INSERT INTO ' + batchTable + ' (name) VALUES (?)', [catalogExamples])
        }
        await seedMissingDailyActivity(connection, now)
        await connection.commit()
      } catch (error) {
        await connection.rollback()
        throw error
      }
    }
    await check()
  }
} finally {
  // Close the connection holding the advisory lock rather than returning it to the pool.
  connection.destroy()
  await db.end()
}
