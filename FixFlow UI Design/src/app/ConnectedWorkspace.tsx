import { useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { formatLKR } from '../lib/format'
import ConnectedCommerce from './ConnectedCommerce'
import Copilot from './Copilot'

type Session = { token: string; name: string; role: 'customer' | 'admin' | 'technician' }
const stages = ['received', 'diagnosing', 'repairing', 'testing', 'completed']
const categories = ['laptop', 'desktop', 'mobile', 'tablet', 'other']
type Repair = { id: string; status: string; category: string; brand: string; model: string; complaint: string }
type History = { status: string; created_at: string }
type Technician = { id: string; display_name: string }
type Notification = { id: string; message: string; read_at: string | null }
type Message = { id: string; message: string; display_name: string; created_at: string; unread: boolean }
type Check = { id: number; passed: boolean; notes: string }
type Review = { id: number; fault: string; notes: string }
type Diagnosis = { currency: string; suggestion: null | {
  fault: string; estimated_cost_minor: number; estimated_minutes: number; recommendations: string[]
} }

export default function ConnectedWorkspace({ base }: { base: string }) {
  const [session, setSession] = useState<Session>()
  const [register, setRegister] = useState(false)
  const [repairs, setRepairs] = useState<Repair[]>([])
  const [selected, setSelected] = useState('')
  const [history, setHistory] = useState<History[]>([])
  const [technicians, setTechnicians] = useState<Technician[]>([])
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [checks, setChecks] = useState<Check[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [diagnosis, setDiagnosis] = useState<Diagnosis>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const job = repairs.find((repair) => repair.id === selected)

  async function api<T>(path: string, payload?: object, signal?: AbortSignal): Promise<T> {
    const response = await fetch(new URL(path, base), {
      method: payload ? 'POST' : 'GET', signal,
      headers: {
        ...(payload && { 'Content-Type': 'application/json' }),
        ...(session && { Authorization: `Bearer ${session.token}` }),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    })
    const value = await response.json()
    if (!response.ok) {
      if (response.status === 401 && session) logout()
      throw new Error(value.error ?? 'The server could not complete that operation.')
    }
    return value as T
  }

  function logout() {
    setSession(undefined); setRepairs([]); setSelected(''); setHistory([]); setDiagnosis(undefined)
    setTechnicians([])
    setNotifications([]); setMessages([])
    setChecks([]); setReviews([])
  }

  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    let refreshing = false
    const refresh = async () => {
      if (refreshing) return
      refreshing = true
      try {
        const [records, alerts] = await Promise.all([
          api<Repair[]>('/api/repairs', undefined, controller.signal),
          api<Notification[]>('/api/notifications', undefined, controller.signal),
        ])
        const visible = records.some((repair) => repair.id === selected)
        const [events, conversation, inspections, reviewed] = visible ? await Promise.all([
          api<History[]>(`/api/repairs/${selected}/history`, undefined, controller.signal),
          api<Message[]>(`/api/repairs/${selected}/messages`, undefined, controller.signal),
          api<Check[]>(`/api/repairs/${selected}/checks`, undefined, controller.signal),
          api<Review[]>(`/api/repairs/${selected}/diagnosis`, undefined, controller.signal),
        ]) : [[], [], [], []]
        if (!controller.signal.aborted) {
          setRepairs(records); setHistory(events); setMessages(conversation); setNotifications(alerts); setChecks(inspections); setReviews(reviewed)
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not refresh repairs.')
      } finally {
        refreshing = false
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 5000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [base, session, selected, revision])

  useEffect(() => {
    if (session?.role !== 'admin') return
    const controller = new AbortController()
    void api<Technician[]>('/api/technicians', undefined, controller.signal)
      .then(setTechnicians).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [base, session])

  async function run(operation: () => Promise<void>) {
    setBusy(true); setError('')
    try { await operation() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Request failed.') }
    finally { setBusy(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>, operation: (payload: object) => Promise<void>) {
    event.preventDefault()
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form))
    void run(async () => { await operation(payload); form.reset() })
  }

  if (!session) return <div className="app auth-page">
    <div className="auth-brand-panel"><div className="auth-brand">
      <div className="brand"><div className="logo"><Icon name="tool" /></div><strong>FixFlow</strong></div>
      <div className="auth-message"><h1>Manage and track device repairs</h1></div>
    </div></div>
    <div className="auth-form-panel"><form className="card login-card" onSubmit={(event) =>
      submit(event, async (payload) => setSession(await api<Session>(register ? '/api/register' : '/api/login', payload)))}>
      <h1>{register ? 'Create a customer account' : 'Sign in to FixFlow'}</h1>
      {register && <label>Name<input name="name" required maxLength={100} /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={12} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {error && <p role="alert" className="danger-text">{error}</p>}
      <button className="btn primary" disabled={busy}>{register ? 'Register' : 'Sign in'}</button>
      <button className="btn secondary" type="button" onClick={() => { setRegister(!register); setError('') }}>{register ? 'Use an existing account' : 'Register as a customer'}</button>
    </form></div>
  </div>

  const next = job && stages[stages.indexOf(job.status) + 1]
  return <div className="app"><div className="shell">
    <header className="topbar"><strong>FixFlow</strong><span>{session.name}</span><button className="btn secondary" onClick={logout}>Sign out</button></header>
    <main><h1>Repairs</h1>
      {error && <p role="alert" className="danger-text">{error}</p>}
      {session.role === 'technician' && <form className="card form-grid" onSubmit={(event) =>
        submit(event, async (payload) => { await api('/api/availability', payload) })}>
        <label><input type="checkbox" name="available" /> Available for new repairs</label>
        <label>Specializations (comma separated)<input name="specializations" placeholder="laptop, mobile" required /></label>
        <label>Skills (comma separated)<input name="skills" /></label>
        <label>Capacity in minutes<input name="capacity" type="number" min="1" max="1440" required /></label>
        <button className="btn primary" disabled={busy}>Save availability</button>
      </form>}
      {session.role === 'customer' && <form className="card form-grid" onSubmit={(event) =>
        submit(event, async (payload) => { const result = await api<{ id: string }>('/api/repairs', payload); setSelected(result.id); setRevision(revision + 1) })}>
        <label>Device category<select name="category">{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Brand<input name="brand" required maxLength={80} /></label>
        <label>Model<input name="model" required maxLength={100} /></label>
        <label>Reported fault<textarea name="complaint" required maxLength={2000} /></label>
        <button className="btn primary" disabled={busy}>Submit repair</button>
      </form>}
      <div className="detail-grid"><section className="card">
        <h2>Repair requests</h2>
        {job && <button className="btn secondary" onClick={() => { setSelected(''); setDiagnosis(undefined) }}>Close repair</button>}
        {repairs.length === 0 && <p>No repairs to display.</p>}
        {repairs.map((repair) => <button key={repair.id} className="btn secondary" onClick={() => {
          setSelected(repair.id); setHistory([]); setMessages([]); setChecks([]); setReviews([]); setDiagnosis(undefined); setError('')
        }}>{repair.brand} {repair.model} · {repair.status}</button>)}
        {session.role === 'customer' && <section><h2>Notifications</h2>
          {notifications.length === 0 && <p>No notifications yet.</p>}
          {notifications.map((notification) => <div key={notification.id}>
            <p>{notification.message}</p>
            {!notification.read_at && <button className="btn secondary" disabled={busy} onClick={() =>
              void run(async () => { await api(`/api/notifications/${notification.id}/read`, {}); setRevision(revision + 1) })}>Mark as read</button>}
          </div>)}
        </section>}
      </section>
      {job && <section className="card">
        <h2>{job.brand} {job.model}</h2><p>{job.complaint}</p><p>Repair ID {job.id}</p>
        <ol>{history.map((entry, index) => <li key={index}>{entry.status} · {new Date(entry.created_at).toLocaleString()}</li>)}</ol>
        {session.role !== 'customer' && next && <button disabled={busy} className="btn primary" onClick={() =>
          void run(async () => { await api(`/api/repairs/${job.id}/history`, { status: next }); setRevision(revision + 1) })}>Move to {next}</button>}
        {(checks.length > 0 || job.status === 'testing') && <section><h3>Quality checks</h3>
          {checks.map((check) => <p key={check.id}>{check.passed ? 'Passed' : 'Failed'} · {check.notes}</p>)}
          {session.role !== 'customer' && job.status === 'testing' && <form onSubmit={(event) => submit(event, async (payload) => {
            await api(`/api/repairs/${job.id}/checks`, payload); setRevision(revision + 1)
          })}>
            <label>Result<select name="result"><option value="pass">Pass</option><option value="fail">Fail</option></select></label>
            <label>Test notes<textarea required name="notes" maxLength={1000} /></label>
            <button className="btn secondary" disabled={busy}>Record quality check</button>
          </form>}
        </section>}
        {session.role === 'admin' && job.status !== 'completed' && <form onSubmit={(event) =>
          submit(event, async (payload) => { await api(`/api/repairs/${job.id}/assignment`, payload); setRevision(revision + 1) })}>
          <label>Technician<select name="technicianId"><option value="">Choose automatically</option>
            {technicians.map((technician) => <option key={technician.id} value={technician.id}>{technician.display_name}</option>)}
          </select></label>
          <label>Estimated duration in minutes<input name="duration" type="number" min="1" max="1440" required /></label>
          <label>Required skills (comma separated)<input name="skills" /></label>
          <button className="btn secondary" disabled={busy}>Assign</button>
        </form>}
        {session.role !== 'customer' && <button className="btn secondary" disabled={busy} onClick={() =>
          void run(async () => setDiagnosis(await api<Diagnosis>(`/api/repairs/${job.id}/diagnosis`, {})))}>Request diagnosis suggestion</button>}
        {session.role === 'admin' && job.status !== 'completed' && <form onSubmit={(event) => submit(event, async (payload) => {
          const { deadline } = payload as { deadline: string }
          await api(`/api/repairs/${job.id}/deadline`, { expectedAt: new Date(deadline).toISOString() })
          setRevision((current) => current + 1)
        })}>
          <label>Expected completion<input type="datetime-local" name="deadline" required /></label>
          <button className="btn secondary" disabled={busy}>Save expected completion</button>
        </form>}
        {diagnosis && (diagnosis.suggestion ? <section>
          <h3>Suggestion for technician review</h3><p>{diagnosis.suggestion.fault}</p>
          <p>Estimated cost {diagnosis.currency === 'LKR' ? formatLKR(diagnosis.suggestion.estimated_cost_minor) :
            `${diagnosis.currency} ${(diagnosis.suggestion.estimated_cost_minor / 100).toFixed(2)}`}</p>
          <p>Estimated duration {diagnosis.suggestion.estimated_minutes} minutes</p>
          <ul>{diagnosis.suggestion.recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}</ul>
        </section> : <p>The model had insufficient matching evidence.</p>)}
        {(reviews.length > 0 || session.role !== 'customer') && <section><h3>Reviewed diagnoses</h3>
          {reviews.map((review) => <p key={review.id}><strong>{review.fault}</strong> · {review.notes}</p>)}
          {session.role !== 'customer' && <form key={diagnosis?.suggestion?.fault ?? 'manual'} onSubmit={(event) => submit(event, async (payload) => {
            await api(`/api/repairs/${job.id}/diagnosis-review`, payload); setRevision(revision + 1)
          })}>
            <label>Confirmed fault<input name="fault" maxLength={100} required defaultValue={diagnosis?.suggestion?.fault} /></label>
            <label>Review notes<textarea name="notes" maxLength={1500} required /></label>
            <button className="btn secondary" disabled={busy}>Save diagnosis review</button>
          </form>}
        </section>}
        <section><h3>Support messages</h3>
          {messages.length === 0 && <p>No messages yet.</p>}
          {messages.map((message) => <p key={message.id}><strong>{message.display_name}</strong> · {new Date(message.created_at).toLocaleString()}
            {message.unread && <small> · New</small>}<br/>{message.message}</p>)}
          <form onSubmit={(event) => submit(event, async (payload) => {
            await api(`/api/repairs/${job.id}/messages`, payload); setRevision(revision + 1)
          })}>
            <label>Message<textarea name="message" maxLength={2000} required /></label>
            <button className="btn secondary" disabled={busy}>Send message</button>
          </form>
        </section>
      </section>}</div>
      {job ? <ConnectedCommerce key={job.id} api={api} role={session.role} repair={job} /> :
        <ConnectedCommerce key="inventory" api={api} role={session.role} />}
    </main>
    <Copilot api={api} role={session.role} onAction={() => setRevision((current) => current + 1)} />
  </div></div>
}
