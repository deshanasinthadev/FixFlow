import { spawn } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { get } from 'node:http'
import { createConnection } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'

const root = new URL('../../', import.meta.url)
const node = process.execPath
const processes = new Set()
let stopping = false

function stop() {
  stopping = true
  for (const child of processes) child.kill()
}

function launch(command, args, folder, env) {
  const child = spawn(command, args, { cwd: new URL(folder, root), env, stdio: 'inherit', windowsHide: true })
  processes.add(child)
  const done = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => stopping || code === 0 ? resolve() : reject(new Error(args[0] + ' exited (' + (signal ?? code) + ').')))
  }).finally(() => processes.delete(child))
  // A readiness probe can be in progress when a child fails.
  done.catch(() => {})
  return done
}

function loopback(value, label) {
  const url = new URL(value)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.href !== url.origin + '/') {
    throw new Error(label + ' must be a root HTTP URL on 127.0.0.1.')
  }
  return url
}

async function loadSettings(path) {
  try {
    return { ...process.env, ...parseEnv(await readFile(new URL(path, root), 'utf8')) }
  } catch (cause) {
    throw new Error('Create ' + path + ' using its example file. See STARTUP_GUIDE.md.', { cause })
  }
}

async function verifyDatabase(pool, schema) {
  try {
    const [[row]] = await pool.query('SELECT DATABASE() AS schema_name, @@port AS port')
    if (row.schema_name !== schema) throw new Error('Unexpected demo database name.')
    console.log('MySQL ready on port ' + row.port + ' for ' + schema)
    return Number(row.port)
  } catch (cause) {
    throw new Error('Cannot open MySQL schema ' + schema + '. Start the configured MySQL instance and check the demo environment file (' +
      (cause.code ?? cause.message) + ').')
  } finally {
    await pool.end()
  }
}

function verifyFreePort(url) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: url.hostname, port: Number(url.port || 80) })
    socket.once('connect', () => { socket.destroy(); reject(new Error('Port already in use at ' + url.origin + '. Close that service or use its running demo.')) })
    socket.once('error', (error) => error.code === 'ECONNREFUSED' ? resolve() : reject(error))
    socket.setTimeout(2000, () => { socket.destroy(); reject(new Error('Timed out checking ' + url.origin)) })
  })
}

async function waitFor(url, check, service) {
  const until = Date.now() + 60_000
  while (!stopping && Date.now() < until) {
    try {
      // Node's Fetch implementation blocks port 4190. Probe the known local services directly.
      const payload = await new Promise((resolve, reject) => {
        const request = get(url, { timeout: 3000 }, (response) => {
          let body = ''
          response.setEncoding('utf8')
          response.on('data', (chunk) => { body += chunk })
          response.on('error', reject)
          response.on('end', () => resolve(response.statusCode === 200 ? body : null))
        })
        request.once('timeout', () => request.destroy(new Error('Health probe timed out.')))
        request.once('error', reject)
      })
      if (payload !== null && check(payload)) return
    } catch { /* The process may still be starting. */ }
    await delay(300)
  }
  throw new Error(service + ' did not become ready at ' + url)
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

try {
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Use Node.js 24 or later.')
  const connected = await loadSettings('server/.env.demo')
  const next = await loadSettings('frontend/.env.local')
  const { requireDemoEnvironment } = await import(new URL('server/demo-environment.mjs', root))
  requireDemoEnvironment(connected)
  const api = loopback('http://127.0.0.1:' + (connected.PORT ?? 4190), 'API port')
  const frontend = loopback(connected.FRONTEND_ORIGIN, 'FRONTEND_ORIGIN')
  const predictor = loopback(connected.ML_ORIGIN || 'http://127.0.0.1:4191', 'ML_ORIGIN')
  const nextSite = loopback('http://127.0.0.1:' + (process.env.FIXFLOW_NEXT_PORT || 3001), 'Next demo port')
  if (next.FIXFLOW_ML_URL && loopback(next.FIXFLOW_ML_URL, 'FIXFLOW_ML_URL').origin !== predictor.origin) {
    throw new Error('Use the same Python URL in server/.env.demo and frontend/.env.local.')
  }
  if (new Set([api.origin, frontend.origin, predictor.origin, nextSite.origin]).size !== 4) {
    throw new Error('Assign a separate local port to each FixFlow process.')
  }
  await Promise.all([api, frontend, predictor, nextSite].map(verifyFreePort))
  Object.assign(connected, { FIXFLOW_STORAGE_BUCKET: '', ML_ORIGIN: predictor.origin,
    FIXFLOW_DEMO_PYTHON: connected.FIXFLOW_DEMO_PYTHON || 'py' })
  next.FIXFLOW_ML_URL = predictor.origin

  const { connect } = await import(new URL('server/config/mysql-connection.mjs', root))
  const { createDemoPool } = await import(new URL('frontend/src/server/database/demo-connection.ts', root))
  await verifyDatabase(connect(connected), connected.MYSQL_DATABASE)
  const nextMysqlPort = await verifyDatabase(createDemoPool(next), 'fixflow_demo_next')
  const model = new URL('ai/artifacts/demo-model.json', root)
  if (!await access(model).then(() => true, () => false)) {
    await launch(node, ['scripts/setup/train-demo-model.mjs'], './', connected)
  }
  const python = connected.FIXFLOW_DEMO_PYTHON
  const ml = launch(python, ['-B', '-u', 'ai/prediction_api.py', fileURLToPath(model), '--port', predictor.port || '80'], './', connected)
  const live = async (url, condition, name, child) => Promise.race([
    waitFor(url, condition, name), child.then(() => { throw new Error(name + ' stopped before becoming ready.') }),
  ])
  await live(new URL('/health', predictor), (body) => Boolean(JSON.parse(body).model_version), 'Python predictor', ml)
  await launch(node, ['demo-seed.mjs', 'seed'], 'server/', connected)
  await launch(node, ['scripts/seed-demo-database.mjs'], 'frontend/', next)

  const backend = launch(node, ['index.mjs'], 'server/', connected)
  await live(new URL('/api/health', api), (body) => JSON.parse(body).demoMode === true, 'Connected API', backend)
  const vite = launch(node, ['node_modules/vite/bin/vite.js', '--host', frontend.hostname, '--port', frontend.port || '80', '--strictPort'],
    'frontend/connected/', { ...process.env, VITE_FIXFLOW_API: api.origin })
  const nextApp = launch(node, ['node_modules/next/dist/bin/next', 'dev', '--webpack', '--hostname', nextSite.hostname, '--port', nextSite.port || '80'],
    'frontend/', next)
  await Promise.all([
    live(frontend, (body) => body.includes('/src/main.tsx'), 'Connected frontend', vite),
    live(new URL('/api/health', nextSite), (body) => {
      const health = JSON.parse(body)
      return health.connection?.database_name === 'fixflow_demo_next' && health.connection.mysql_port === nextMysqlPort
    }, 'Next.js demo', nextApp),
  ])
  console.log('\nConnected FixFlow demo  ' + frontend.origin + '/')
  console.log('Next.js FixFlow demo    ' + nextSite.origin + '/')
  console.log('Keep this window open. Press Ctrl+C to stop the demo applications.')
  await Promise.race([ml, backend, vite, nextApp])
} catch (error) {
  if (!stopping) {
    console.error('FixFlow demo startup failed. ' + error.message)
    process.exitCode = 1
  }
} finally {
  stop()
}
