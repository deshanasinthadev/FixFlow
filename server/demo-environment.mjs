export const demoPassword = 'FixFlow@123'
export const demoEmail = /^(?:admin(?:-02)?|technician(?:-0[2-9]|-10)?|customer(?:-(?:0[2-9]|[1-4][0-9]|50))?)@fixflow\.demo$/
const demoDatabase = /^fixflow_demo(?:_[a-z0-9]+)?$/
export const demoMarker = 'fixflow-university-synthetic-only-v1'

export function requireDemoEnvironment(env) {
  if (env.FIXFLOW_DEMO_MODE !== '1' || env.NODE_ENV === 'production' ||
    env.MYSQL_HOST !== '127.0.0.1' || !demoDatabase.test(env.MYSQL_DATABASE ?? '') ||
    !env.MYSQL_USER || !env.MYSQL_PASSWORD) {
    throw new Error('Demo requires FIXFLOW_DEMO_MODE=1, a password-protected loopback MySQL account and a dedicated fixflow_demo schema outside production.')
  }
}

export async function requireSeededDemo(db) {
  const [[state]] = await db.query('SELECT marker, seeded_at FROM fixflow_demo_state WHERE id=1')
  if (state?.marker !== demoMarker || !state.seeded_at) throw new Error('Seed the isolated demonstration database before starting the API.')
}

export function isDemoDatabase(env) {
  return demoDatabase.test(env.MYSQL_DATABASE ?? '')
}
