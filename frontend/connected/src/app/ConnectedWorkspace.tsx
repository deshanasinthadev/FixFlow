import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { formatLKR } from '../lib/format'
import { downloadText } from '../lib/download'
import { DbProvider } from '../db/store'
import { POS } from '../App'
import { ProductsPage } from '../modules/products/ProductsPage'
import { StockAdjustmentsPage } from '../modules/inventory/StockAdjustmentsPage'
import { ExpensesPage } from '../modules/finance/ExpensesPage'
import { expenseReceipts } from './expenseReceipts'
import { PurchasingPage } from '../modules/purchasing/PurchasingPage'
import { SalesPage } from '../modules/pos/SalesPage'
import { CashRegisterPage } from '../modules/pos/CashRegisterPage'
import { AuditLogPage } from '../modules/audit/AuditLogPage'
import ConnectedCommerce from './ConnectedCommerce'
import ConnectedFinancialReport from './ConnectedFinancialReport'
import { ConnectedCustomers, ConnectedInvoices, ConnectedQuotes, ConnectedTechnicians, ConnectedWarranties } from './ConnectedRecords'
import { connectedBranch, connectedData } from './connected-data'
import Copilot from './Copilot'
import RepairPhotos from './RepairPhotos'
import { buildHash, readHash, slugify, writeHash } from './routes'
import { closedRepairStatuses, connectedRepairPriorities, connectedRepairStatuses, connectedRepairTransitions, type ConnectedRepairStatus } from '../domain/connected-repair'

type Session = { id: string; token: string; name: string; email?: string; role: 'customer' | 'admin' | 'technician' }
const nav: Record<Session['role'], Array<[string, IconName]>> = {
  admin: [['Dashboard','grid'],['Repairs','tool'],['Customers','users'],['Team','team'],['POS','cart'],['Sales','sale'],['Cash Register','cash'],
    ['Inventory','box'],['Stock Adjustments','package'],['Purchases','truck'],['Quotations','file'],['Invoices','file'],
    ['Expenses','receipt'],['Reports','chart'],['Warranty','shield'],['Audit Log','file'],['Profile','team']],
  technician: [['Repairs','tool'],['Inventory','box'],['Quotations','file'],['Profile','team']],
  customer: [['Repairs','tool'],['Quotations','file'],['Invoices','file'],['Warranty','shield'],['Notifications','bell'],['Support','phone'],['Profile','team']],
}
const home = (role: Session['role']) => role === 'admin' ? 'Dashboard' : 'Repairs'
type SearchResult = { kind: string; id: string; repairId?: string; label: string; detail: string }
const categories = ['laptop', 'desktop', 'mobile', 'tablet', 'other']
type Device = { id: string; category: string; brand: string; model: string }
type Repair = Device & { status: ConnectedRepairStatus; priority: string; complaint: string; technician: string | null;
  assignment_reason: string | null; expected_at: string | null }
type History = { status: string; created_at: string }
type Technician = { id: string; display_name: string }
type Notification = { id: string; message: string; read_at: string | null }
type Message = { id: string; message: string; display_name: string; created_at: string; unread: boolean }
type Check = { id: number; passed: boolean; notes: string }
type Review = { id: number; fault: string; notes: string }
type Diagnosis = { currency: string; source?: 'demo_replay' | 'live_prediction'; suggestion: null | {
  fault: string; estimated_cost_minor: number; estimated_minutes: number; recommendations: string[]
} }
type SavedDiagnosis = { id: string; result: Diagnosis; created_at: string }
type Availability = { available: boolean; specializations: string[]; skills: string[]; capacity_minutes: number }

function DiagnosisResult({ diagnosis }: { diagnosis: Diagnosis }) {
  if (!diagnosis.suggestion) return <p>The model had insufficient matching evidence. A technician should inspect the device.</p>
  const suggestion = diagnosis.suggestion
  return <>
    <p><strong>{suggestion.fault}</strong></p>
    <p>Estimated cost {diagnosis.currency === 'LKR' ? formatLKR(suggestion.estimated_cost_minor) :
      `${diagnosis.currency} ${(suggestion.estimated_cost_minor / 100).toFixed(2)}`}</p>
    <p>Estimated duration {suggestion.estimated_minutes} minutes</p>
    <ul>{suggestion.recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}</ul>
  </>
}

function RepairPriority({ value = 'normal' }: { value?: string }) {
  return <label>Priority<select name="priority" defaultValue={value}>
    {connectedRepairPriorities.map((priority) => <option key={priority}>{priority}</option>)}
  </select></label>
}

export default function ConnectedWorkspace({ base }: { base: string }) {
  const sessionKey = 'fixflow-connected:' + base
  const [session, setSession] = useState<Session | undefined>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(sessionKey) ?? 'null')
      return saved?.id && saved?.token && Object.hasOwn(nav, saved.role) ? saved : undefined
    } catch { return undefined }
  })
  const [register, setRegister] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [receiptsEnabled, setReceiptsEnabled] = useState(false)
  const [photosEnabled, setPhotosEnabled] = useState(false)
  const [healthError, setHealthError] = useState('')
  const [healthAttempt, setHealthAttempt] = useState(0)
  const [devices, setDevices] = useState<Device[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [availability, setAvailability] = useState<Availability | null>()
  const [repairs, setRepairs] = useState<Repair[]>([])
  const [now, setNow] = useState(Date.now)
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [selected, setSelected] = useState('')
  const [history, setHistory] = useState<History[]>([])
  const [technicians, setTechnicians] = useState<Technician[]>([])
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [checks, setChecks] = useState<Check[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [suggestions, setSuggestions] = useState<SavedDiagnosis[]>([])
  const [diagnosis, setDiagnosis] = useState<Diagnosis>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [view, setView] = useState(session ? home(session.role) : 'Repairs')
  const [viewParam, setViewParam] = useState('')
  const [dark, setDark] = useState(true)
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [menu, setMenu] = useState('')
  const [globalSearch, setGlobalSearch] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [searchError, setSearchError] = useState('')
  const [editRepair, setEditRepair] = useState(false)
  const [intake, setIntake] = useState(false)
  const [intakeCustomer, setIntakeCustomer] = useState('')
  const [intakeDevices, setIntakeDevices] = useState<Device[]>([])
  const [cart, setCart] = useState<Record<string, number>>({})
  const [customers, setCustomers] = useState<Array<{ id: string; fullName: string; active: boolean }>>([])
  const job = repairs.find((repair) => repair.id === selected)
  const token = session?.token
  const visibleRepairs = repairs.filter((repair) => (!stageFilter || repair.status === stageFilter) &&
    [repair.brand, repair.model, repair.complaint, repair.id, repair.technician].join(' ').toLowerCase().includes(search.trim().toLowerCase()))

  useEffect(() => {
    const controller = new AbortController()
    void fetch(new URL('/api/health', base), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('FixFlow API is unavailable.')
        return response.json()
      })
      .then((health) => {
        if (controller.signal.aborted) return
        setHealthError('')
        setDemoMode(health?.demoMode === true)
        setReceiptsEnabled(health?.expenseReceipts === true)
        setPhotosEnabled(health?.repairPhotos === true)
      })
      .catch(() => { if (!controller.signal.aborted) setHealthError('The FixFlow API is unavailable. Check that the connected service is running.') })
    return () => controller.abort()
  }, [base, healthAttempt])

  const logout = useCallback(() => {
    try { sessionStorage.removeItem(sessionKey) } catch { /* storage may be unavailable */ }
    setSession(undefined); setRepairs([]); setSelected(''); setHistory([]); setDiagnosis(undefined)
    setTechnicians([]); setCustomers([]); setCart({}); setMenu(''); setIntake(false); setEditRepair(false)
    setNotifications([]); setMessages([])
    setChecks([]); setReviews([]); setSuggestions([])
    setDevices([]); setDeviceId(''); setIntakeCustomer(''); setIntakeDevices([])
    setAvailability(undefined); setSearch(''); setStageFilter(''); setError('')
    writeHash('#/login', true)
  }, [sessionKey])

  const api = useCallback(async function request<T>(path: string, payload?: object, signal?: AbortSignal): Promise<T> {
    const response = await fetch(new URL(path, base), {
      method: payload ? 'POST' : 'GET', signal,
      headers: {
        ...(payload && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    })
    const value = await response.json()
    if (!response.ok) {
      if (response.status === 401 && token && !signal?.aborted) logout()
      throw new Error(value.error ?? 'The server could not complete that operation.')
    }
    return value as T
  }, [base, token, logout])
  const repository = useMemo(() => connectedData(api), [api])

  function applySession(value: Session) {
    try { sessionStorage.setItem(sessionKey, JSON.stringify(value)) } catch { /* in-memory login is still available */ }
    setSession(value)
  }

  function navigate(page: string, param = '') {
    if (!session) return
    setSelected(''); setDiagnosis(undefined); setSearch(''); setStageFilter(''); setEditRepair(false)
    setView(page); setViewParam(param); setMenu(''); setMobile(false)
    writeHash(buildHash(session.role, page, param))
  }

  function openRepair(repair: string) {
    if (!session) return
    navigate('Repairs', repair)
    setSelected(repair)
  }

  function updateSearch(value: string) {
    setGlobalSearch(value)
    setSearchResults([])
    setSearchError('')
  }

  useEffect(() => {
    const role = session?.role
    if (!role) return
    const sync = () => {
      const target = readHash()
      const page = target?.role === role && nav[role].find(([label]) => slugify(label) === slugify(target.page))?.[0]
      if (!page) {
        setView(home(role)); setViewParam(''); setSelected('')
        writeHash(buildHash(role, home(role)), true)
        return
      }
      setView(page); setViewParam(target?.param ?? '')
      if (page === 'Repairs' && target?.param && /^[a-f0-9-]{36}$/.test(target.param)) setSelected(target.param)
      else setSelected('')
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [session?.role])

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenu(''); setMobile(false) }
      if (token && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); updateSearch(''); setMenu('search')
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [token])

  useEffect(() => {
    if (menu !== 'search' || globalSearch.trim().length < 2) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void api<SearchResult[]>('/api/search?q=' + encodeURIComponent(globalSearch), undefined, controller.signal)
        .then((rows) => { if (!controller.signal.aborted) setSearchResults(rows) })
        .catch((failure: Error) => { if (!controller.signal.aborted) setSearchError(failure.message) })
    }, 200)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [menu, globalSearch, api])

  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    let refreshing = false
    const refresh = async () => {
      if (refreshing) return
      refreshing = true
      try {
        const [records, alerts, registered] = await Promise.all([
          api<Repair[]>('/api/repairs', undefined, controller.signal),
          api<Notification[]>('/api/notifications', undefined, controller.signal),
          session.role === 'customer' ? api<Device[]>('/api/devices', undefined, controller.signal) : [],
        ])
        const visible = records.some((repair) => repair.id === selected)
        const [events, conversation, inspections, reviewed, predictions] = visible ? await Promise.all([
          api<History[]>(`/api/repairs/${selected}/history`, undefined, controller.signal),
          api<Message[]>(`/api/repairs/${selected}/messages`, undefined, controller.signal),
          api<Check[]>(`/api/repairs/${selected}/checks`, undefined, controller.signal),
          api<Review[]>(`/api/repairs/${selected}/diagnosis`, undefined, controller.signal),
          session.role !== 'customer' ? api<SavedDiagnosis[]>(`/api/repairs/${selected}/diagnostic-suggestions`, undefined, controller.signal) : [],
        ]) : [[], [], [], [], []]
        if (!controller.signal.aborted) {
          setNow(Date.now())
          setRepairs(records); setHistory(events); setMessages(conversation); setNotifications(alerts); setChecks(inspections); setReviews(reviewed)
          setDevices(registered); setSuggestions(predictions)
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
  }, [api, session, selected, revision])

  useEffect(() => {
    if (session?.role !== 'admin') return
    const controller = new AbortController()
    // The API callback changes session state only after an asynchronous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void api<Technician[]>('/api/technicians', undefined, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setTechnicians(rows) })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    if (intake) void api<typeof customers>('/api/customers', undefined, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setCustomers(rows.filter((row) => row.active)) })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [api, session, intake, view])

  useEffect(() => {
    if (!intake || !intakeCustomer || session?.role !== 'admin') return
    const controller = new AbortController()
    // The API callback changes session state only after an asynchronous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void api<Device[]>('/api/devices?customer=' + encodeURIComponent(intakeCustomer), undefined, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setIntakeDevices(rows) })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [api, session?.role, intake, intakeCustomer])

  useEffect(() => {
    if (session?.role !== 'technician') return
    const controller = new AbortController()
    // The API callback changes session state only after an asynchronous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void api<Availability | null>('/api/availability', undefined, controller.signal)
      .then((profile) => { if (!controller.signal.aborted) setAvailability(profile) })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [api, session])

  async function run(operation: () => Promise<void>) {
    setBusy(true); setError('')
    try { await operation() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Request failed.') }
    finally { setBusy(false) }
  }

  const signOut = () => void run(async () => { await api('/api/logout', {}); logout() })

  function submit(event: FormEvent<HTMLFormElement>, operation: (payload: object) => Promise<void>) {
    event.preventDefault()
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form))
    void run(async () => { await operation(payload); form.reset() })
  }

  if (!session) return <div className={`app auth-page ${dark ? 'dark' : ''}`}>
    <div className="auth-brand-panel"><div className="auth-brand">
      <div className="brand"><div className="logo"><Icon name="tool" /></div><strong>FixFlow</strong></div>
      <div className="auth-message"><h1>Manage and track device repairs</h1></div>
    </div></div>
    <div className="auth-form-panel"><form className="card login-card" onSubmit={(event) =>
      submit(event, async (payload) => applySession(await api<Session>(register ? '/api/register' : '/api/login', payload)))}>
      <h1>{register ? 'Create a customer account' : 'Sign in to FixFlow'}</h1>
      {demoMode && <p><strong>Demo Mode</strong> · Synthetic records and simulated payments</p>}
      {healthError && <div role="alert" className="danger-text">{healthError}{' '}
        <button className="btn secondary" type="button" onClick={() => { setHealthError(''); setHealthAttempt((attempt) => attempt + 1) }}>Retry connection</button>
      </div>}
      {register && <label>Name<input name="name" required maxLength={100} /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={demoMode && !register ? 11 : 12} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {error && <p role="alert" className="danger-text">{error}</p>}
      <button className="btn primary" disabled={busy}>{register ? 'Register' : 'Sign in'}</button>
      <button className="btn secondary" type="button" onClick={() => { setRegister(!register); setError('') }}>{register ? 'Use an existing account' : 'Register as a customer'}</button>
    </form></div>
  </div>

  const nextStages = job ? connectedRepairTransitions[job.status] ?? [] : []
  const closed = job && closedRepairStatuses.includes(job.status)
  const registeredDevices = session.role === 'customer' ? devices : intakeDevices
  const repairView = view === 'Dashboard' || view === 'Repairs' || view === 'Support'
  const notices = <section className="card"><h2>Notifications</h2>
    {notifications.length === 0 && <p>No notifications yet.</p>}
    {notifications.map((notification) => <div key={notification.id}>
      <p>{notification.message}</p>
      {!notification.read_at && <button className="btn secondary" disabled={busy} onClick={() =>
        void run(async () => { await api(`/api/notifications/${notification.id}/read`, {}); setRevision((value) => value + 1) })}>Mark as read</button>}
    </div>)}
  </section>
  const openCopilot = () => { document.querySelector<HTMLButtonElement>('.copilot-launch')?.click(); setMenu('') }
  return <div className={`app connected-workspace ${dark ? 'dark' : ''}`}>
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobile ? 'mobile-open' : ''}`}>
      <div className="brand"><div className="logo"><Icon name="tool" /></div>{!collapsed && <div><strong>FixFlow</strong><small>{demoMode ? 'Demo Mode' : 'Repair management'}</small></div>}
        <button className="mobile-close" aria-label="Close navigation" onClick={() => setMobile(false)}><Icon name="close"/></button></div>
      <nav aria-label="Workspace navigation">{nav[session.role].map(([page, icon]) =>
        <button key={page} title={page} className={`nav-item ${view === page ? 'active' : ''}`} aria-current={view === page ? 'page' : undefined}
          onClick={() => navigate(page)}><Icon name={icon}/>{!collapsed && <span>{page}</span>}</button>)}</nav>
      <button className="collapse-btn" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
        <Icon name="chevron"/>{!collapsed && 'Collapse sidebar'}</button>
    </aside>
    {mobile && <button className="scrim" aria-label="Dismiss navigation" onClick={() => setMobile(false)} />}
    <div className="shell">
    <header className="topbar">
      <button className="icon-btn mobile-menu" aria-label="Open navigation" onClick={() => setMobile(true)}><Icon name="menu"/></button>
      <button className="global-search" aria-label="Global search" onClick={() => { updateSearch(''); setMenu('search') }}><Icon name="search"/><span>Search workspace</span><kbd>Ctrl K</kbd></button>
      <div className="top-actions">
        <button className="icon-btn" aria-label="Quick actions" onClick={() => setMenu(menu === 'quick' ? '' : 'quick')}><Icon name="plus"/></button>
        <button className="icon-btn" aria-label="Switch theme" onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'}/></button>
        <button className="icon-btn notification" aria-label="Notification bell" onClick={() => session.role === 'customer' ? navigate('Notifications') : setMenu(menu === 'notifications' ? '' : 'notifications')}>
          <Icon name="bell"/>{notifications.some((entry) => !entry.read_at) && <span/>}</button>
        <button className="icon-btn" aria-label="Help and support" onClick={() => session.role === 'customer' ? navigate('Support') : setMenu(menu === 'help' ? '' : 'help')}><Icon name="alert"/></button>
        <button className="profile connected-profile" aria-label="Profile menu" onClick={() => setMenu(menu === 'profile' ? '' : 'profile')}><Icon name="team"/><strong>{session.name} · {session.role}</strong></button>
        <button className="btn secondary" disabled={busy} onClick={signOut}>Sign out</button>
      </div>
      {menu === 'profile' && <div className="profile-menu"><button onClick={() => navigate('Profile')}>Account settings</button><button disabled={busy} onClick={signOut}>Logout</button></div>}
      {menu === 'quick' && <div className="profile-menu">
        {session.role === 'admin' && <><button onClick={() => { navigate('Repairs'); setIntake(true) }}>New repair</button>
          <button onClick={() => navigate('POS')}>Start sale</button><button onClick={() => navigate('Expenses')}>Record expense</button></>}
        {session.role === 'customer' && <button onClick={() => navigate('Repairs')}>New repair request</button>}
        <button onClick={openCopilot}>Ask AI Assistant</button>
      </div>}
      {menu === 'help' && <div className="profile-menu"><button onClick={() => { navigate('Repairs'); setMenu('') }}>Repair support threads</button>
        <button onClick={openCopilot}>Ask FixFlow Copilot</button></div>}
    </header>
    {menu === 'search' && <div className="modal-wrap" onMouseDown={() => setMenu('')}><section className="search-modal" role="dialog" aria-label="Search workspace" onMouseDown={(event) => event.stopPropagation()}>
      <div className="command-input"><Icon name="search"/><input aria-label="Search records" autoFocus value={globalSearch} onChange={(event) => updateSearch(event.target.value)}/>
        <button className="btn secondary" onClick={() => setMenu('')}>Close search</button></div>
      {searchError && <p role="alert">{searchError}</p>}
      <div className="search-section">{searchResults.map((row) => <button key={row.kind + row.id} onClick={() => {
        if (row.repairId) openRepair(row.repairId)
        else if (row.kind === 'Customer') navigate('Customers', row.id)
        else navigate('Inventory', row.label)
      }}><strong>{row.kind} · {row.label}</strong><small>{row.detail}</small></button>)}</div>
      {!searchResults.length && globalSearch.trim().length >= 2 && <p>No matching records.</p>}
    </section></div>}
    <main>
      <div className="page-head"><div><div className="eyebrow">{demoMode ? 'Demo Mode' : session.role + ' workspace'}</div>
        <h1>{view}</h1>{session.role === 'customer' && view === 'Repairs' && <p>Welcome, {session.name}</p>}</div></div>
      {error && <p role="alert" className="danger-text">{error}</p>}
      {menu === 'notifications' && notices}
      {view === 'Notifications' && notices}
      {view === 'Profile' && <form className="card form-grid" onSubmit={(event) => {
        event.preventDefault()
        const input = Object.fromEntries(new FormData(event.currentTarget))
        void run(async () => applySession({ ...session, ...await api<Omit<Session, 'token'>>('/api/session', input) }))
      }}><h2>Account settings</h2><label>Display name<input name="name" required maxLength={100} defaultValue={session.name} /></label>
        <p>Signed in as {session.role}.</p><button className="btn primary" disabled={busy}>Save profile</button></form>}
      {view === 'Dashboard' && <ConnectedFinancialReport api={api} compact navigate={navigate} refresh={revision}/>}
      {view === 'Reports' && <ConnectedFinancialReport api={api} navigate={navigate}/>}
      {view === 'Customers' && <ConnectedCustomers key={viewParam} api={api} initialId={viewParam} openRepair={openRepair}/>}
      {view === 'Team' && <ConnectedTechnicians api={api}/>}
      {view === 'Quotations' && <ConnectedQuotes api={api} role={session.role} jobs={repairs}/>}
      {view === 'Invoices' && <ConnectedInvoices key={viewParam} api={api} initialFilter={viewParam} openRepair={openRepair}/>}
      {view === 'Warranty' && <ConnectedWarranties api={api} role={session.role}/>}
      {view === 'Inventory' && session.role === 'technician' && <DbProvider database={repository} key={viewParam}>
        <ProductsPage branchId={connectedBranch} initialQuery={viewParam} readOnly/>
      </DbProvider>}
      {session.role === 'admin' && ['Inventory','Stock Adjustments','POS','Sales','Cash Register','Purchases','Expenses','Audit Log'].includes(view) &&
        <DbProvider database={repository} key={view + viewParam}>
          {view === 'Inventory' && <ProductsPage branchId={connectedBranch} initialQuery={viewParam === 'low' ? '' : viewParam}
            initialLowOnly={viewParam === 'low'} archive/>}
          {view === 'Stock Adjustments' && <StockAdjustmentsPage branchId={connectedBranch} actorId={session.id}/>}
          {view === 'Purchases' && <PurchasingPage branchId={connectedBranch} actorId={session.id} api={api}/>}
          {view === 'POS' && <POS cart={cart} setCart={setCart} actor={{ id: session.id, branchId: connectedBranch }}/>}
          {view === 'Sales' && <SalesPage branchId={connectedBranch} actorId={session.id} canRefund itemReturns/>}
          {view === 'Cash Register' && <CashRegisterPage branchId={connectedBranch} cashierId={session.id}/>}
          {view === 'Expenses' && <>{!receiptsEnabled && <p>Expense receipt storage is unavailable.</p>}
            <ExpensesPage branchId={connectedBranch} actorId={session.id}
            receipts={receiptsEnabled ? expenseReceipts(api) : undefined}
            correct={(id, input) => api('/api/expenses/' + id + '/correct', input)}/></>}
          {view === 'Audit Log' && <AuditLogPage branchId={connectedBranch} canSeeAll/>}
        </DbProvider>}
      {repairView && <>
      {session.role === 'technician' && availability !== undefined && <form className="card form-grid" onSubmit={(event) => {
        event.preventDefault()
        const payload = Object.fromEntries(new FormData(event.currentTarget))
        void run(async () => { await api('/api/availability', payload); setAvailability(await api<Availability>('/api/availability')) })
      }}>
        <label><input type="checkbox" name="available" defaultChecked={Boolean(availability?.available)} /> Available for new repairs</label>
        <label>Specializations (comma separated)<input name="specializations" placeholder="laptop, mobile" required defaultValue={availability?.specializations.join(', ')} /></label>
        <label>Skills (comma separated)<input name="skills" defaultValue={availability?.skills.join(', ')} /></label>
        <label>Capacity in minutes<input name="capacity" type="number" min="1" max="1440" required defaultValue={availability?.capacity_minutes} /></label>
        <button className="btn primary" disabled={busy}>Save availability</button>
      </form>}
      {session.role === 'admin' && !intake && <button className="btn primary" onClick={() => setIntake(true)}>New repair</button>}
      {(session.role === 'customer' || (session.role === 'admin' && intake)) && <form className="card form-grid" onSubmit={(event) =>
        submit(event, async (payload) => {
          const result = await api<{ id: string }>('/api/repairs', payload)
          openRepair(result.id); setIntake(false); setDeviceId(''); setIntakeCustomer(''); setIntakeDevices([])
          setRevision((current) => current + 1)
        })}>
        {session.role === 'admin' && <label>Customer<select name="customerId" required value={intakeCustomer} onChange={(event) => {
          setIntakeCustomer(event.target.value); setIntakeDevices([]); setDeviceId('')
        }}><option value="">Choose a customer</option>
          {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName}</option>)}</select></label>}
        {registeredDevices.length > 0 && <label>Registered device<select name="deviceId" value={deviceId} onChange={(event) => setDeviceId(event.target.value)}>
          <option value="">Enter a new device</option>
          {registeredDevices.map((device) => <option key={device.id} value={device.id}>{device.brand} {device.model}</option>)}
        </select></label>}
        {!deviceId && <><label>Device category<select name="category">{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Brand<input name="brand" required maxLength={80} /></label>
        <label>Model<input name="model" required maxLength={100} /></label></>}
        <label>Reported fault<textarea name="complaint" required maxLength={2000} /></label>
        <RepairPriority />
        <button className="btn primary" disabled={busy}>Submit repair</button>
        {session.role === 'admin' && <button type="button" className="btn secondary" onClick={() => {
          setIntake(false); setIntakeCustomer(''); setIntakeDevices([]); setDeviceId('')
        }}>Cancel intake</button>}
      </form>}
      <div className="detail-grid"><section className="card">
        <h2>Repair requests</h2>
        <label>Search repairs<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Repair status<select value={stageFilter} onChange={(event) => setStageFilter(event.target.value)}>
          <option value="">All statuses</option>{connectedRepairStatuses.map((stage) => <option key={stage} value={stage}>{stage.replaceAll('_', ' ')}</option>)}
        </select></label>
        {job && <button className="btn secondary" onClick={() => {
          setSelected(''); setDiagnosis(undefined); setEditRepair(false)
          if (view === 'Repairs') writeHash(buildHash(session.role, view), true)
        }}>Close repair</button>}
        {visibleRepairs.length === 0 && <p>No repairs to display.</p>}
        {visibleRepairs.map((repair) => <button key={repair.id} className="btn secondary" onClick={() => {
          setSelected(repair.id); setHistory([]); setMessages([]); setChecks([]); setReviews([]); setSuggestions([]); setDiagnosis(undefined); setError(''); setEditRepair(false)
          if (view === 'Repairs') writeHash(buildHash(session.role, view, repair.id), true)
        }}>{repair.brand} {repair.model} · {repair.status.replaceAll('_', ' ')}</button>)}
        {session.role === 'customer' && notices}
      </section>
      {job && <section className="card">
        <h2>{job.brand} {job.model}</h2><p>{job.complaint}</p><p>Repair ID {job.id}</p><p>Priority <strong>{job.priority}</strong></p>
        {job.technician && <p>Assigned technician <strong>{job.technician}</strong></p>}
        {job.assignment_reason && <p>{job.assignment_reason}</p>}
        {job.expected_at && !closed && <p>Expected completion <strong>{new Date(job.expected_at).toLocaleString()}</strong>
          {Date.parse(job.expected_at) < now && <span className="danger-text"> · Overdue</span>}</p>}
        <div className="form-actions">
          {!closed && (session.role !== 'customer' || job.status === 'received') && <button className="btn secondary" onClick={() => setEditRepair(!editRepair)}>{editRepair ? 'Cancel edit' : 'Edit repair'}</button>}
          <button className="btn secondary" onClick={() => window.print()}>Print job sheet</button>
          <button className="btn secondary" onClick={() => downloadText('fixflow-job-' + job.id + '.txt',
            [job.brand + ' ' + job.model, job.id, job.status, job.complaint].join('\n'), 'text/plain;charset=utf-8')}>Download job sheet</button>
          {session.role === 'admin' && !closed && <button className="btn secondary" disabled={busy} onClick={() => {
            if (window.confirm('Cancel this repair?')) void run(async () => {
              await api(`/api/repairs/${job.id}/history`, { status: 'cancelled' })
              setRevision((value) => value + 1)
            })
          }}>Cancel repair</button>}
          {session.role === 'customer' && <button className="btn secondary" onClick={() => {
            document.querySelector<HTMLTextAreaElement>('#repair-support textarea')?.focus()
          }}>Contact shop</button>}
        </div>
        {editRepair && <form className="form-grid" onSubmit={(event) => submit(event, async (fields) => {
          await api(`/api/repairs/${job.id}/details`, fields); setEditRepair(false); setRevision((value) => value + 1)
        })}><label>Reported fault<textarea name="complaint" defaultValue={job.complaint} required maxLength={2000}/></label>
          <RepairPriority value={job.priority} />
          <button className="btn primary" disabled={busy}>Save repair</button></form>}
        <ol>{history.map((entry, index) => <li key={index}>{entry.status.replaceAll('_', ' ')} · {new Date(entry.created_at).toLocaleString()}</li>)}</ol>
        {session.role !== 'customer' && nextStages.map((status, index) => <button key={status} disabled={busy}
          className={index === 0 ? 'btn primary' : 'btn secondary'} onClick={() => void run(async () => {
            await api(`/api/repairs/${job.id}/history`, { status }); setRevision((current) => current + 1)
          })}>Move to {status.replaceAll('_', ' ')}</button>)}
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
        {session.role === 'admin' && !closed && <form onSubmit={(event) =>
          submit(event, async (payload) => { await api(`/api/repairs/${job.id}/assignment`, payload); setRevision(revision + 1) })}>
          <label>Technician<select name="technicianId"><option value="">Choose automatically</option>
            {technicians.map((technician) => <option key={technician.id} value={technician.id}>{technician.display_name}</option>)}
          </select></label>
          <label>Estimated duration in minutes<input name="duration" type="number" min="1" max="1440" required /></label>
          <label>Required skills (comma separated)<input name="skills" /></label>
          <button className="btn secondary" disabled={busy}>Assign</button>
        </form>}
        {session.role !== 'customer' && <button className="btn secondary" disabled={busy} onClick={() =>
          void run(async () => {
            setDiagnosis(await api<Diagnosis>(`/api/repairs/${job.id}/diagnosis`, {}))
            setRevision((current) => current + 1)
          })}>Request diagnosis suggestion</button>}
        {session.role === 'admin' && !closed && <form onSubmit={(event) => submit(event, async (payload) => {
          const { deadline } = payload as { deadline: string }
          await api(`/api/repairs/${job.id}/deadline`, { expectedAt: new Date(deadline).toISOString() })
          setRevision((current) => current + 1)
        })}>
          <label>Expected completion<input type="datetime-local" name="deadline" required /></label>
          <button className="btn secondary" disabled={busy}>Save expected completion</button>
        </form>}
        {diagnosis && <section aria-live="polite">
          <h3>Live prediction for technician review</h3><DiagnosisResult diagnosis={diagnosis} />
        </section>}
        {suggestions.length > 0 && <details>
          <summary>Saved diagnostic suggestions ({suggestions.length})</summary>
          {suggestions.map(({ id, result, created_at }) => <section key={id}>
            <h3>{result.source === 'demo_replay' ? 'Pre-generated demo prediction' : 'Saved prediction'}</h3>
            <time dateTime={created_at}>{new Date(created_at).toLocaleString()}</time>
            <DiagnosisResult diagnosis={result} />
          </section>)}
        </details>}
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
        <RepairPhotos key={job.id} api={api} repairId={job.id} enabled={photosEnabled} closed={Boolean(closed)} />
        <section id="repair-support"><h3>Support messages</h3>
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
        <ConnectedCommerce key="inventory" api={api} role={session.role} openLowStock={() => navigate('Inventory', 'low')} />}
      </>}
    </main>
    <Copilot api={api} role={session.role} onAction={() => setRevision((current) => current + 1)} />
  </div></div>
}
