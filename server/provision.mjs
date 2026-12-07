import { randomUUID } from 'node:crypto'
import { hashPassword } from './authentication/jwt-and-passwords.mjs'
import { connect, migrate } from './config/mysql-connection.mjs'

const { FIXFLOW_STAFF_EMAIL: email, FIXFLOW_STAFF_NAME: name, FIXFLOW_STAFF_PASSWORD: password,
  FIXFLOW_STAFF_ROLE: role } = process.env
if (!email || !name || !password || !['admin', 'technician'].includes(role) ||
    email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !name.trim() || name.length > 100 || password.length < 12 || password.length > 128) {
  throw new Error('Supply a valid staff email, name, password and role through environment variables.')
}
const db = connect(process.env)
try {
  await migrate(db)
  await db.execute('INSERT INTO accounts (id,email,display_name,password_hash,role) VALUES (?,?,?,?,?)',
    [randomUUID(), email.toLowerCase(), name.trim(), await hashPassword(password), role])
  console.log('Staff account created.')
} finally {
  await db.end()
}
