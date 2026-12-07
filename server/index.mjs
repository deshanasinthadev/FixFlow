import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { issueToken, tokenDigest, verifyTokenClaims, hashPassword, verifyPassword } from './authentication/jwt-and-passwords.mjs'
import { connect, migrate, transaction } from './config/mysql-connection.mjs'
import { rankedTechnicians } from './services/technician-allocation.mjs'
import { commerce } from './services/commerce.mjs'
import { handleCopilot } from './services/copilot.mjs'
import { createRepair, repairPriority, validateIntake } from './services/repair-intake.mjs'
import { advanceRepair, terminalRepairs } from './services/repair-progress.mjs'
import { configureCopilotProvider } from './services/copilot-provider.mjs'
import { demoEmail, demoPassword, isDemoDatabase, requireDemoEnvironment, requireSeededDemo } from './demo-environment.mjs'
import { catalog } from './services/catalog.mjs'
import { directory } from './services/customers.mjs'
import { finance } from './services/finance.mjs'
import { purchasing } from './services/purchasing.mjs'
import { repairDocuments } from './services/repair-documents.mjs'
import { retail } from './services/retail.mjs'
import { configureCloudStorage } from './config/cloud-storage.mjs'
import { expenseReceipts } from './services/expense-receipts.mjs'
import { maxUploadBody } from './services/file-uploads.mjs'
import { repairPhotos } from './services/repair-photos.mjs'

const env = process.env
for (const key of ['MYSQL_HOST', 'MYSQL_USER', 'MYSQL_DATABASE', 'FRONTEND_ORIGIN']) {
  if (!env[key]) throw new Error(`Set ${key} before starting FixFlow API.`)
}
if (Buffer.byteLength(env.JWT_SECRET ?? '') < 32) throw new Error('JWT_SECRET requires at least 32 bytes.')
const demoMode = env.FIXFLOW_DEMO_MODE === '1'
if (demoMode) requireDemoEnvironment(env)
if (!demoMode && isDemoDatabase(env)) throw new Error('Start the demo database in Demo Mode.')
const db = connect(env)
const receiptStorage = configureCloudStorage(env.FIXFLOW_STORAGE_BUCKET)
const mlOrigin = env.ML_ORIGIN ? new URL(env.ML_ORIGIN) : null
const copilotProvider = configureCopilotProvider(demoMode ? {} : env)
if (mlOrigin && (mlOrigin.protocol !== 'http:' || mlOrigin.hostname !== '127.0.0.1')) {
  throw new Error('ML_ORIGIN must be a loopback HTTP origin.')
}
if (demoMode) {
  const reservation = await db.getConnection()
  const [[{ acquired }]] = await reservation.execute('SELECT GET_LOCK(?,0) AS acquired', ['fixflow-demo:' + env.MYSQL_DATABASE])
  if (!acquired) throw new Error('The demo schema is in use by another API or seed process.')
  await requireSeededDemo(reservation)
  await migrate(db)
  reservation.on('error', () => process.exit(1))
} else {
  await migrate(db)
}

const categories = ['laptop', 'desktop', 'mobile', 'tablet', 'other']
const dummyPassword = await hashPassword(randomUUID())
const attempts = new Map()
setInterval(() => {
  for (const [ip, attempt] of attempts) if (attempt.expires <= Date.now()) attempts.delete(ip)
}, 60_000).unref()

function error(status, message) {
  return Object.assign(new Error(message), { status })
}

async function body(request, maximum = 8192) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw error(415, 'Send JSON.')
  const chunks = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > maximum) throw error(413, 'Request is too large.')
    chunks.push(chunk)
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks))
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error()
    return value
  } catch {
    throw error(400, 'Invalid JSON object.')
  }
}

function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw error(400, 'Check the required fields and their lengths.')
  return value.trim()
}

function terms(value) {
  return [...new Set(field(value || ' ', 500).split(',').map((term) => term.trim().toLowerCase()).filter(Boolean))]
}

function minutes(value) {
  const result = Number(value)
  if (!Number.isInteger(result) || result < 1 || result > 1440) throw error(400, 'Enter 1 to 1440 minutes.')
  return result
}

function limitAuth(request) {
  const ip = request.socket.remoteAddress
  const now = Date.now()
  const current = attempts.get(ip)
  const attempt = current?.expires > now ? current : { count: 0, expires: now + 60_000 }
  if (attempt.count >= 8 || (!current && attempts.size >= 4096)) throw error(429, 'Try again in one minute.')
  attempt.count++
  attempts.set(ip, attempt)
}

function scope(user) {
  // Customers see their own devices. Technicians see jobs assigned to their account.
  if (user.role === 'admin') return ['1=1', []]
  if (user.role === 'technician') return ['j.technician_id = ?', [user.id]]
  return ['d.customer_id = ?', [user.id]]
}

async function route(request, url, send) {
  const method = request.method
  const pathname = url.pathname
  if (pathname === '/api/health' && method === 'GET') {
    await db.query('SELECT 1')
    return send(200, { status: 'ready', ...(demoMode && {
      demoMode: true, database: env.MYSQL_DATABASE, frontend: env.FRONTEND_ORIGIN, predictor: mlOrigin?.origin,
    }), ...(receiptStorage && { expenseReceipts: true, repairPhotos: true }) })
  }
  if (method === 'POST' && ['/api/register', '/api/login'].includes(pathname)) {
    limitAuth(request)
    const input = await body(request)
    const email = field(input.email, 254).toLowerCase()
    const password = input.password
    const demoLogin = pathname === '/api/login' && demoMode && demoEmail.test(email) && password?.length === demoPassword.length
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || (!demoLogin && password.length < 12) || password.length > 128) {
      throw error(400, 'Enter a valid email and a password of 12 to 128 characters.')
    }
    if (pathname === '/api/register') {
      if (email.endsWith('@fixflow.demo')) throw error(400, 'Use a different email domain for registration.')
      const id = randomUUID()
      const name = field(input.name, 100)
      await db.execute('INSERT INTO accounts (id,email,display_name,password_hash,role) VALUES (?,?,?,?,?)', [
        id, email, name, await hashPassword(password), 'customer',
      ])
      return send(201, { id, token: issueToken(id, env.JWT_SECRET), name, role: 'customer' })
    }
    const [[account]] = await db.execute('SELECT id, display_name, role, password_hash, active FROM accounts WHERE email = ?', [email])
    const valid = await verifyPassword(password, account?.password_hash ?? dummyPassword)
    if (!valid || !account?.active) throw error(401, 'Email or password was incorrect.')
    return send(200, { id: account.id, token: issueToken(account.id, env.JWT_SECRET), name: account.display_name, role: account.role })
  }

  const token = request.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  const claims = verifyTokenClaims(token, env.JWT_SECRET)
  if (!claims) throw error(401, 'Sign in to continue.')
  const id = claims.sub
  const digest = tokenDigest(token)
  if (pathname === '/api/logout' && method === 'POST') {
    await db.query('DELETE FROM auth_revocations WHERE expires_at <= UTC_TIMESTAMP()')
    await db.execute('INSERT IGNORE INTO auth_revocations (token_digest,expires_at) VALUES (?,?)', [digest, new Date(claims.exp * 1000)])
    return send(200, { signedOut: true })
  }
  const [[user]] = await db.execute(`SELECT id,role,email,display_name FROM accounts WHERE id=? AND active=TRUE
    AND NOT EXISTS (SELECT 1 FROM auth_revocations WHERE token_digest=?)`, [id, digest])
  if (!user) throw error(401, 'Sign in to continue.')
  const [ownership, values] = scope(user)
  if (pathname === '/api/session' && method === 'GET') return send(200, { id, role: user.role, name: user.display_name, email: user.email })
  if (pathname === '/api/session' && method === 'POST') {
    const name = field((await body(request)).name, 100)
    await db.execute('UPDATE accounts SET display_name=? WHERE id=?', [name, id])
    return send(200, { id, role: user.role, name, email: user.email })
  }
  if (await handleCopilot({ db, user, url, method, readBody: () => body(request), field, error, send, ownership, values, mlOrigin, copilotProvider })) return
  const context = { db, user, path: pathname, search: url.searchParams, method,
    readBody: () => body(request, pathname === '/api/catalog-imports' ? 96_000 : 8192),
    readReceiptBody: () => body(request, maxUploadBody), receiptStorage, field, error, send, ownership, scopeValues: values }
  for (const handle of [commerce, catalog, directory, expenseReceipts, repairPhotos, finance, purchasing, retail, repairDocuments]) {
    if (await handle(context)) return
  }
  if (pathname === '/api/repairs' && method === 'GET') {
    const [rows] = await db.execute(`SELECT j.id,j.status,j.complaint,j.priority,j.created_at,d.category,d.brand,d.model,
      ${user.role === 'customer' ? 'NULL' : 'a.display_name'} AS technician,
      ${user.role === 'customer' ? 'NULL' : 'assignment.reason'} AS assignment_reason,deadline.expected_at
      FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id
      LEFT JOIN accounts a ON a.id=j.technician_id LEFT JOIN repair_deadlines deadline ON deadline.repair_id=j.id
      LEFT JOIN repair_assignments assignment ON assignment.id=(SELECT MAX(r.id) FROM repair_assignments r WHERE r.repair_id=j.id)
      WHERE ${ownership}
      ORDER BY j.created_at DESC,j.id DESC LIMIT ?`, [...values, demoMode ? 1000 : 100])
    return send(200, rows)
  }
  if (pathname === '/api/repairs' && method === 'POST') {
    if (user.role !== 'customer' && user.role !== 'admin') throw error(403, 'Customer or administrator account required.')
    const supplied = await body(request)
    const input = validateIntake(supplied, field, error)
    const result = await transaction(db, async (connection) => {
      const customer = user.role === 'customer' ? id : field(supplied.customerId, 36)
      if (user.role === 'admin') {
        const [[active]] = await connection.execute("SELECT id FROM accounts WHERE id=? AND role='customer' AND active=TRUE FOR UPDATE", [customer])
        if (!active) throw error(400, 'Choose an active customer.')
      }
      return createRepair(connection, customer, input)
    })
    return send(201, result)
  }
  if (pathname === '/api/devices' && method === 'GET') {
    if (user.role === 'technician') throw error(403, 'Customer or administrator account required.')
    const customer = user.role === 'admin' ? field(url.searchParams.get('customer'), 36) : id
    const [devices] = await db.execute('SELECT id,category,brand,model FROM repair_devices WHERE customer_id=? ORDER BY brand,model,id', [customer])
    return send(200, devices)
  }
  const detailsId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/details$/)?.[1]
  if (detailsId && method === 'POST') {
    const input = await body(request)
    const complaint = field(input.complaint, 2000)
    const priority = input.priority === undefined ? null : repairPriority(input.priority, error)
    await transaction(db, async (connection) => {
      const [[job]] = await connection.execute(`SELECT j.status FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
        WHERE j.id=? AND ${ownership} FOR UPDATE`, [detailsId, ...values])
      if (!job) throw error(404, 'Repair not found.')
      if (terminalRepairs.includes(job.status) || (user.role === 'customer' && job.status !== 'received'))
        throw error(409, 'This repair can no longer be edited.')
      await connection.execute('UPDATE repair_jobs SET complaint=?,priority=COALESCE(?,priority) WHERE id=?', [complaint, priority, detailsId])
      await connection.execute('INSERT INTO operation_audit (actor_id,action,target_kind,target_id) VALUES (?,\'edit\',\'repair\',?)', [id, detailsId])
    })
    return send(200, { updated: true })
  }
  const deadlineId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/deadline$/)?.[1]
  if (deadlineId && method === 'POST') {
    if (user.role !== 'admin') throw error(403, 'Administrator account required.')
    const value = field((await body(request)).expectedAt, 24)
    const expected = new Date(value)
    if (!Number.isFinite(expected.valueOf()) || expected.toISOString() !== value || expected.getUTCFullYear() < 1970) {
      throw error(400, 'Choose a valid expected completion date.')
    }
    await transaction(db, async (connection) => {
      const [[job]] = await connection.execute('SELECT status FROM repair_jobs WHERE id=? FOR UPDATE', [deadlineId])
      if (!job) throw error(404, 'Repair not found.')
      if (terminalRepairs.includes(job.status)) throw error(409, 'The repair is closed.')
      await connection.execute(`INSERT INTO repair_deadlines (repair_id,expected_at,actor_id) VALUES (?,?,?)
        ON DUPLICATE KEY UPDATE expected_at=?,actor_id=?`, [deadlineId, expected, id, expected, id])
    })
    return send(200, { expectedAt: value })
  }
  if (pathname === '/api/notifications' && method === 'GET') {
    const [rows] = await db.execute(`SELECT id,repair_id,message,created_at,read_at FROM customer_notifications
      WHERE recipient_id = ? ORDER BY id DESC LIMIT 100`, [id])
    return send(200, rows)
  }
  const notification = pathname.match(/^\/api\/notifications\/([0-9]{1,18})\/read$/)?.[1]
  if (notification && method === 'POST') {
    const [result] = await db.execute('UPDATE customer_notifications SET read_at = COALESCE(read_at,CURRENT_TIMESTAMP(3)) WHERE id = ? AND recipient_id = ?', [notification, id])
    if (!result.affectedRows) throw error(404, 'Notification not found.')
    return send(200, { read: true })
  }
  const chat = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/messages$/)?.[1]
  if (chat && ['GET', 'POST'].includes(method)) {
    const [[visible]] = await db.execute(`SELECT j.id FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id
      WHERE j.id = ? AND ${ownership}`, [chat, ...values])
    if (!visible) throw error(404, 'Repair not found.')
    if (method === 'POST') {
      const { message } = await body(request)
      await db.execute('INSERT INTO support_messages (repair_id,sender_id,message) VALUES (?,?,?)', [chat, id, field(message, 2000)])
      return send(201, { sent: true })
    }
    const [rows] = await db.execute(`SELECT m.id,m.message,m.created_at,a.display_name,
      (m.sender_id <> ? AND r.message_id IS NULL) AS unread FROM support_messages m
      JOIN accounts a ON a.id = m.sender_id LEFT JOIN support_message_reads r ON r.message_id = m.id AND r.user_id = ?
      WHERE m.repair_id = ? ORDER BY m.id DESC LIMIT 100`, [id, id, chat])
    const unread = rows.filter((row) => row.unread)
    if (unread.length) {
      const values = unread.flatMap((row) => [id, row.id])
      await db.execute(`INSERT IGNORE INTO support_message_reads (user_id,message_id) VALUES ${unread.map(() => '(?,?)').join(',')}`, values)
    }
    return send(200, rows.reverse())
  }
  if (pathname === '/api/technicians' && method === 'GET') {
    if (user.role !== 'admin') throw error(403, 'Administrator account required.')
    const [rows] = await db.execute("SELECT id,display_name FROM accounts WHERE role = 'technician' AND active = TRUE ORDER BY display_name")
    return send(200, rows)
  }
  if ((pathname === '/api/staff' || pathname.startsWith('/api/staff/')) && user.role !== 'admin')
    throw error(403, 'Administrator account required.')
  if (pathname === '/api/staff' && method === 'GET') {
    const [rows] = await db.query(`SELECT a.id,a.display_name,a.email,a.active,c.available,c.capacity_minutes,c.specializations,c.skills,
      COUNT(CASE WHEN j.status NOT IN ('completed','ready_for_collection','collected','cancelled') THEN 1 END) AS active_jobs,
      COUNT(CASE WHEN j.status IN ('completed','ready_for_collection','collected') THEN 1 END) AS completed_jobs
      FROM accounts a LEFT JOIN technician_capacity c ON c.technician_id=a.id LEFT JOIN repair_jobs j ON j.technician_id=a.id
      WHERE a.role='technician' GROUP BY a.id,c.technician_id ORDER BY a.display_name`)
    return send(200, rows)
  }
  const staffId = pathname.match(/^\/api\/staff\/([a-f0-9-]{36})$/)?.[1]
  if (method === 'POST' && (pathname === '/api/staff' || staffId)) {
    const input = await body(request)
    const email = field(input.email, 254).toLowerCase()
    const name = field(input.name, 100)
    const password = input.password || ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' ||
      ((!staffId || password) && (password.length < 12 || password.length > 128))) throw error(400, 'Enter a valid email and use a 12-character or longer password for new credentials.')
    const specializations = terms(input.specializations)
    if (specializations.some((category) => !categories.includes(category))) throw error(400, 'Unknown device category.')
    const skills = input.skills ? terms(input.skills) : []
    const capacity = minutes(input.capacity)
    const technician = staffId ?? randomUUID()
    const hash = password ? await hashPassword(password) : null
    await transaction(db, async (connection) => {
      if (staffId) {
        const [[existing]] = await connection.execute("SELECT email FROM accounts WHERE id=? AND role='technician' FOR UPDATE", [staffId])
        if (!existing) throw error(404, 'Technician not found.')
        if (email.endsWith('@fixflow.demo') && existing.email !== email) throw error(400, 'The demo email domain is reserved.')
        await connection.execute('UPDATE accounts SET display_name=?,email=?,password_hash=COALESCE(?,password_hash) WHERE id=?', [name,email,hash,staffId])
      } else {
        if (email.endsWith('@fixflow.demo')) throw error(400, 'The demo email domain is reserved.')
        await connection.execute("INSERT INTO accounts (id,email,display_name,password_hash,role) VALUES (?,?,?,?,'technician')", [technician,email,name,hash])
      }
      const profile = [input.available === 'on', JSON.stringify(specializations), JSON.stringify(skills), capacity]
      await connection.execute(`INSERT INTO technician_capacity (technician_id,available,specializations,skills,capacity_minutes)
        VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE available=?,specializations=?,skills=?,capacity_minutes=?`, [technician,...profile,...profile])
      await connection.execute('INSERT INTO operation_audit (actor_id,action,target_kind,target_id) VALUES (?,?,\'technician\',?)',
        [id, staffId ? 'update' : 'create', technician])
    })
    return send(staffId ? 200 : 201, { id: technician })
  }
  if (pathname === '/api/availability' && method === 'GET') {
    if (user.role !== 'technician') throw error(403, 'Technician account required.')
    const [[profile]] = await db.execute('SELECT available,specializations,skills,capacity_minutes FROM technician_capacity WHERE technician_id=?', [id])
    return send(200, profile ?? null)
  }
  if (pathname === '/api/availability' && method === 'POST') {
    if (user.role !== 'technician') throw error(403, 'Technician account required.')
    const input = await body(request)
    const specializations = terms(input.specializations)
    if (specializations.some((category) => !categories.includes(category))) throw error(400, 'Unknown device category.')
    const skills = input.skills ? terms(input.skills) : []
    const capacity = minutes(input.capacity)
    const values = [input.available === 'on', JSON.stringify(specializations), JSON.stringify(skills), capacity]
    await db.execute(`INSERT INTO technician_capacity (technician_id,available,specializations,skills,capacity_minutes)
      VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE available=?,specializations=?,skills=?,capacity_minutes=?`, [id, ...values, ...values])
    return send(200, { updated: true })
  }
  const assignId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/assignment$/)?.[1]
  if (assignId && method === 'POST') {
    if (user.role !== 'admin') throw error(403, 'Administrator account required.')
    const input = await body(request)
    const duration = minutes(input.duration)
    const technicianId = await transaction(db, async (connection) => {
      // Lock capacity rows before reading workload so concurrent allocations use committed assignments.
      await connection.query('SELECT technician_id FROM technician_capacity ORDER BY technician_id FOR UPDATE')
      const [[job]] = await connection.execute(`SELECT j.status,d.category FROM repair_jobs j
        JOIN repair_devices d ON d.id = j.device_id WHERE j.id = ? FOR UPDATE`, [assignId])
      if (!job) throw error(404, 'Repair not found.')
      if (terminalRepairs.includes(job.status)) throw error(409, 'The repair is closed.')
      let technicianId = input.technicianId
      let reason = 'Manual administrator assignment'
      if (!technicianId) {
        const [selected] = await rankedTechnicians(connection, {
          repairId: assignId, category: job.category, skills: input.skills ? terms(input.skills) : [], minutes: duration,
        })
        if (!selected) throw error(409, 'No suitable technician has sufficient capacity.')
        technicianId = selected.id
        reason = `Matched specialization and skills; projected ${selected.projected} of ${selected.capacity} minutes.`
      }
      const [[technician]] = await connection.execute("SELECT id FROM accounts WHERE id = ? AND role = 'technician' AND active = TRUE", [field(technicianId, 36)])
      if (!technician) throw error(400, 'Choose an active technician.')
      await connection.execute('UPDATE repair_jobs SET technician_id = ? WHERE id = ?', [technicianId, assignId])
      await connection.execute('INSERT INTO repair_assignments (repair_id,technician_id,actor_id,duration_minutes,reason) VALUES (?,?,?,?,?)',
        [assignId, technicianId, id, duration, reason])
      await connection.execute('INSERT INTO repair_events (repair_id,actor_id,status) VALUES (?,?,?)', [assignId, id, job.status])
      return technicianId
    })
    return send(200, { technicianId })
  }
  const repair = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/history$/)?.[1]
  const checkId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/checks$/)?.[1]
  if (checkId && ['GET', 'POST'].includes(method)) {
    if (method === 'POST' && user.role === 'customer') throw error(403, 'Staff account required.')
    const input = method === 'POST' ? await body(request) : null
    const checks = await transaction(db, async (connection) => {
      const [[job]] = await connection.execute(`SELECT j.status FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id
        WHERE j.id = ? AND ${ownership} FOR UPDATE`, [checkId, ...values])
      if (!job) throw error(404, 'Repair not found.')
      if (input) {
        if (job.status !== 'testing') throw error(409, 'Move the repair to testing first.')
        if (!['pass', 'fail'].includes(input.result)) throw error(400, 'Choose a test result.')
        await connection.execute('INSERT INTO repair_checks (repair_id,actor_id,passed,notes) VALUES (?,?,?,?)',
          [checkId, id, input.result === 'pass', field(input.notes, 1000)])
      }
      const [rows] = await connection.execute('SELECT id,passed,notes,created_at FROM repair_checks WHERE repair_id=? ORDER BY id DESC', [checkId])
      if (user.role === 'customer') return rows.map((row) => ({ ...row, notes: '' }))
      return rows
    })
    return send(method === 'POST' ? 201 : 200, checks)
  }
  const diagnosisId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/diagnosis$/)?.[1]
  const suggestionsId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/diagnostic-suggestions$/)?.[1]
  if (suggestionsId && method === 'GET') {
    if (user.role === 'customer') throw error(403, 'Staff account required.')
    const [[job]] = await db.execute(`SELECT j.id FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
      WHERE j.id=? AND ${ownership}`, [suggestionsId, ...values])
    if (!job) throw error(404, 'Repair not found.')
    const [rows] = await db.execute('SELECT id,result,created_at FROM diagnostic_suggestions WHERE repair_id=? ORDER BY created_at DESC,id DESC LIMIT 20', [suggestionsId])
    return send(200, rows)
  }
  if (diagnosisId && method === 'GET') {
    const [[job]] = await db.execute(`SELECT j.id FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id
      WHERE j.id = ? AND ${ownership}`, [diagnosisId, ...values])
    if (!job) throw error(404, 'Repair not found.')
    const [reviews] = await db.execute('SELECT id,fault,notes,created_at FROM diagnosis_reviews WHERE repair_id=? ORDER BY id DESC LIMIT 50', [diagnosisId])
    send(200, user.role === 'customer' ? reviews.map((row) => ({ ...row, notes: '' })) : reviews)
    return
  }
  const reviewId = pathname.match(/^\/api\/repairs\/([a-f0-9-]{36})\/diagnosis-review$/)?.[1]
  if (reviewId && method === 'POST') {
    if (user.role === 'customer') throw error(403, 'Staff account required.')
    const input = await body(request)
    await transaction(db, async (connection) => {
      const [[job]] = await connection.execute(`SELECT j.id FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id
        WHERE j.id = ? AND ${ownership} FOR UPDATE`, [reviewId, ...values])
      if (!job) throw error(404, 'Repair not found.')
      await connection.execute('INSERT INTO diagnosis_reviews (repair_id,reviewer_id,fault,notes) VALUES (?,?,?,?)',
        [reviewId, id, field(input.fault, 100), field(input.notes, 1500)])
    })
    return send(201, { recorded: true })
  }
  if (diagnosisId && method === 'POST') {
    if (user.role === 'customer') throw error(403, 'Staff account required.')
    const [[job]] = await db.execute(`SELECT d.category,d.brand,d.model,j.complaint
      FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id WHERE j.id = ? AND ${ownership}`, [diagnosisId, ...values])
    if (!job) throw error(404, 'Repair not found.')
    if (!mlOrigin) throw error(503, 'Diagnostic service is not configured.')
    let result
    try {
      const reply = await fetch(new URL('/predict', mlOrigin), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ category: job.category, brand: job.brand, model: job.model, symptoms: job.complaint }),
      })
      if (!reply.ok) throw Error()
      result = await reply.json()
      result.source = 'live_prediction'
    } catch {
      throw error(503, 'Diagnostic service is unavailable.')
    }
    if (result.suggestion) {
      await db.execute('INSERT INTO diagnostic_suggestions (id,repair_id,actor_id,result) VALUES (?,?,?,?)',
        [randomUUID(), diagnosisId, id, JSON.stringify(result)])
    }
    return send(200, result)
  }
  if (repair && method === 'GET') {
    const [[visible]] = await db.execute(`SELECT j.id FROM repair_jobs j JOIN repair_devices d ON d.id = j.device_id
      WHERE j.id = ? AND ${ownership}`, [repair, ...values])
    if (!visible) throw error(404, 'Repair not found.')
    const [rows] = await db.execute('SELECT status,created_at FROM repair_events WHERE repair_id = ? ORDER BY id', [repair])
    return send(200, rows)
  }
  if (repair && method === 'POST') {
    const { status } = await body(request)
    await transaction(db, (connection) => advanceRepair(connection, { repair, status, actor: user, ownership, values, error }))
    return send(201, { status })
  }
  throw error(404, 'Endpoint not found.')
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Cache-Control', 'no-store')
  const send = (status, value) => {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    response.end(JSON.stringify(value))
  }
  const origin = request.headers.origin
  if (origin && origin !== env.FRONTEND_ORIGIN) return send(403, { error: 'Origin not allowed.' })
  if (origin) response.setHeader('Access-Control-Allow-Origin', origin)
  response.setHeader('Vary', 'Origin')
  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    return response.writeHead(204).end()
  }
  try {
    await route(request, new URL(request.url, 'http://localhost'), send)
  } catch (failure) {
    if (failure.code === 'ER_DUP_ENTRY') return send(409, { error: 'A record with that identifier already exists.' })
    if (!failure.status) console.error('FixFlow API operation failed', failure.code ?? failure.name)
    return send(failure.status ?? 500, { error: failure.status ? failure.message : 'Server operation failed.' })
  }
})
server.requestTimeout = 15_000
server.listen(Number(env.PORT ?? 4190), '127.0.0.1', () => console.log('FixFlow API listening on loopback'))
