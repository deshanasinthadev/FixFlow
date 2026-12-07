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

function portInUse(url) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: url.hostname, port: Number(url.port || 80) })
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('error', (error) => error.code === 'ECONNREFUSED' ? resolve(false) : reject(error))
    socket.setTimeout(2000, () => { socket.destroy(); reject(new Error('Timed out checking ' + url.origin)) })
  })
}

async function healthy(url, check) {
  try {
    // Node's Fetch implementation blocks port 4190.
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
    return payload !== null && check(payload)
  } catch {
    return false
  }
}

async function waitFor({ url, check, service }) {
  const until = Date.now() + 60_000
  while (!stopping && Date.now() < until) {
    if (await healthy(url, check)) return
    await delay(300)
  }
  throw new Error(service + ' did not become ready at ' + url)
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

async function start() {
  const args = process.argv.slice(2)
  if (args.length && (args.length !== 1 || args[0] !== '--demo')) throw new Error('Usage: START_FIXFLOW.bat [--demo]')
  const seed = args.includes('--demo')
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Use Node.js 24 or later.')
  const connected = await loadSettings('server/.env.demo')
  const { requireDemoEnvironment } = await import(new URL('server/demo-environment.mjs', root))
  requireDemoEnvironment(connected)
  const api = loopback('http://127.0.0.1:' + (connected.PORT ?? 4190), 'API port')
  const frontend = loopback(connected.FRONTEND_ORIGIN, 'FRONTEND_ORIGIN')
  const predictor = loopback(connected.ML_ORIGIN || 'http://127.0.0.1:4191', 'ML_ORIGIN')
  if (new Set([api.origin, frontend.origin, predictor.origin]).size !== 3) {
    throw new Error('Assign a separate local port to each FixFlow process.')
  }
  const model = new URL('ai/artifacts/demo-model.json', root)
  const readModel = async () => JSON.parse(await readFile(model, 'utf8'))
  let modelVersion
  const predictorHealth = { url: new URL('/health', predictor), service: 'Python predictor',
    check: (body) => JSON.parse(body).model_version === modelVersion && Boolean(modelVersion) }
  const apiHealth = { url: new URL('/api/health', api), service: 'Connected API', check: (body) => {
    const health = JSON.parse(body)
    return health.demoMode === true && health.database === connected.MYSQL_DATABASE &&
      health.frontend === frontend.origin && health.predictor === predictor.origin
  } }
  const frontendHealth = { url: new URL('/src/main.tsx', frontend), service: 'Connected React frontend',
    check: (body) => body.includes('ConnectedWorkspace') && body.includes(JSON.stringify(api.origin)) }
  const ports = [predictor, api, frontend]
  const used = await Promise.all(ports.map(portInUse))
  if (used.some(Boolean)) {
    if (used.every(Boolean)) {
      modelVersion = (await readModel().catch(() => ({}))).version
      const checks = await Promise.all([predictorHealth, apiHealth, frontendHealth].map(({ url, check }) => healthy(url, check)))
      if (checks.every(Boolean)) {
        console.log('Connected FixFlow is already running at ' + frontend.origin + '/')
        return
      }
    }
    throw new Error('Port already in use at ' + ports.filter((_, index) => used[index]).map((url) => url.origin).join(', ') +
      '. Stop the service you own or configure separate ports.')
  }
  Object.assign(connected, { ML_ORIGIN: predictor.origin, FRONTEND_ORIGIN: frontend.origin,
    FIXFLOW_DEMO_PYTHON: connected.FIXFLOW_DEMO_PYTHON || 'py' })

  const { connect } = await import(new URL('server/config/mysql-connection.mjs', root))
  await verifyDatabase(connect(connected), connected.MYSQL_DATABASE)
  const python = connected.FIXFLOW_DEMO_PYTHON
  await launch(python, ['-c', 'import sys; sys.exit(0) if sys.version_info >= (3, 10) else sys.exit("Use Python 3.10 or later.")'], './', connected)
    .catch((cause) => { throw new Error('Python 3.10+ is required. Check FIXFLOW_DEMO_PYTHON. ' + cause.message) })
  if (!await access(model).then(() => true, () => false)) {
    await launch(node, ['scripts/setup/train-demo-model.mjs'], './', connected)
  }
  modelVersion = (await readModel()).version
  const ml = launch(python, ['-B', '-u', 'ai/prediction_api.py', fileURLToPath(model), '--port', predictor.port || '80'], './', connected)
  const live = async (health, child) => Promise.race([
    waitFor(health), child.then(() => { throw new Error(health.service + ' stopped before becoming ready.') }),
  ])
  await live(predictorHealth, ml)
  await launch(node, ['demo-seed.mjs', seed ? 'seed' : 'check'], 'server/', connected)
    .catch((cause) => { throw new Error(seed ? cause.message : 'Demo data check failed. For a new demo, start with START_FIXFLOW.bat --demo.') })

  const backend = launch(node, ['index.mjs'], 'server/', connected)
  await live(apiHealth, backend)
  const vite = launch(node, ['node_modules/vite/bin/vite.js', '--host', frontend.hostname, '--port', frontend.port || '80', '--strictPort'],
    'frontend/connected/', { ...process.env, VITE_FIXFLOW_API: api.origin })
  await live(frontendHealth, vite)
  console.log('\nConnected FixFlow demo  ' + frontend.origin + '/')
  console.log('Keep this window open. Press Ctrl+C to stop FixFlow.')
  await Promise.race([ml, backend, vite])
}

try {
  await start()
} catch (error) {
  if (!stopping) {
    console.error('FixFlow demo startup failed. ' + error.message)
    process.exitCode = 1
  }
} finally {
  stop()
}
