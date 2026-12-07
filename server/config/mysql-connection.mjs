import mysql from 'mysql2/promise'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'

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
  for (const file of ['001-core.sql', '002-operations.sql', '003-expense-receipts.sql']) {
    const migration = await readFile(new URL('../../database/migrations/' + file, import.meta.url), 'utf8')
    for (const statement of migration.split(';').map((part) => part.trim()).filter(Boolean)) {
      await db.query(statement)
    }
  }
  const states = "ENUM('received','diagnosing','repairing','testing','completed','collected','cancelled')"
  for (const [table, options] of [['repair_jobs', " DEFAULT 'received'"], ['repair_events', '']]) {
    const [[status]] = await db.query("SHOW COLUMNS FROM " + table + " LIKE 'status'")
    if (!status.Type.includes("'cancelled'")) {
      await db.query('ALTER TABLE ' + table + ' MODIFY status ' + states + ' NOT NULL' + options)
    }
  }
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
