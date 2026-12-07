import mysql from 'mysql2/promise'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { connectedRepairStatuses, connectedRepairPriorities } from '../../frontend/connected/src/domain/connected-repair.ts'

export function connect(env) {
  if (env.MYSQL_SERVER_PUBLIC_KEY_FILE && !['127.0.0.1', 'localhost', '::1'].includes(env.MYSQL_HOST)) {
    throw new Error('Use TLS for a remote MySQL connection.')
  }
  return mysql.createPool({
    host: env.MYSQL_HOST, port: Number(env.MYSQL_PORT ?? 3306), user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD, database: env.MYSQL_DATABASE, connectionLimit: 8, timezone: 'Z',
    ...(env.MYSQL_SSL_CA_FILE && { ssl: { ca: readFileSync(env.MYSQL_SSL_CA_FILE, 'utf8'), rejectUnauthorized: true, verifyIdentity: true } }),
    ...(env.MYSQL_SERVER_PUBLIC_KEY_FILE && { serverPublicKey: readFileSync(env.MYSQL_SERVER_PUBLIC_KEY_FILE, 'utf8') }),
  })
}

export async function migrate(db) {
  // Apply additive migrations in dependency order before serving requests.
  for (const file of ['001-core.sql', '002-operations.sql', '003-expense-receipts.sql', '004-repair-photos.sql', '005-auth-revocations.sql']) {
    const migration = await readFile(new URL('../../database/migrations/' + file, import.meta.url), 'utf8')
    for (const statement of migration.split(';').map((part) => part.trim()).filter(Boolean)) {
      await db.query(statement)
    }
  }
  const enumType = (values) => "ENUM('" + values.join("','") + "')"
  for (const [table, options] of [['repair_jobs', " DEFAULT 'received'"], ['repair_events', '']]) {
    const [[status]] = await db.query("SHOW COLUMNS FROM " + table + " LIKE 'status'")
    if (!connectedRepairStatuses.every((stage) => status.Type.includes("'" + stage + "'"))) {
      // Preserve the old enum ordinals and append only the missing stages.
      const known = [...status.Type.matchAll(/'([^']+)'/g)].map((match) => match[1])
      const stages = [...new Set([...known, ...connectedRepairStatuses])]
      await db.query('ALTER TABLE ' + table + ' MODIFY status ' + enumType(stages) + ' NOT NULL' + options)
    }
  }
  const [[priority]] = await db.query("SHOW COLUMNS FROM repair_jobs LIKE 'priority'")
  if (!priority) await db.query("ALTER TABLE repair_jobs ADD COLUMN priority " + enumType(connectedRepairPriorities) + " NOT NULL DEFAULT 'normal'")
}

export async function transaction(db, operation) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const result = await operation(connection)
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}
