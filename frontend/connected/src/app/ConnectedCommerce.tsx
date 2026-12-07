import { useEffect, useState } from 'react'
import { formatLKR } from '../lib/format'
import { downloadText } from '../lib/download'
import { toCsv } from '../csv/pipeline'
import { finishedRepairStatuses, type ConnectedRepairStatus } from '../domain/connected-repair'

type Part = { id: string; sku: string; name: string; quantity: number; reorder_level: number; unit_price_minor: number }
type Usage = { id: number; name: string; quantity: number; unit_price_minor: number }
type Invoice = {
  id: number; labour_minor: number; parts_minor: number; discount_minor: number; total_minor: number; due_minor: number
  payments: Array<{ id: number; method: string; amount_minor: number; created_at: string }>
}
type Reports = {
  repairs: Array<{ status: string; count: number }>; collected_minor: number; low_stock: number
  workload: Array<{ id: string; display_name: string; active_jobs: number; completed_jobs: number }>
  business: {
    customers: number; jobs: number; pending: number; active: number; completed: number
    inventory_parts: number; outstanding_minor: number; average_minutes: number | null
  }
  categories: Array<{ category: string; count: number }>
  trend: Array<{ week: string; total_minor: number }>
}
type Api = <T>(path: string, payload?: object, signal?: AbortSignal) => Promise<T>

export default function ConnectedCommerce({ api, role, repair, openLowStock }: {
  api: Api; role: string; repair?: { id: string; status: ConnectedRepairStatus }; openLowStock?: () => void
}) {
  const [parts, setParts] = useState<Part[]>([])
  const [usage, setUsage] = useState<Usage[]>([])
  const [invoice, setInvoice] = useState<Invoice | null>()
  const [report, setReport] = useState<Reports>()
  const [range, setRange] = useState('today')
  const [filter, setFilter] = useState('')
  const [stockId, setStockId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const path = repair ? `/api/repairs/${repair.id}` : ''

  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const [stock, fitted, bill, summary] = await Promise.all([
          role !== 'customer' ? api<Part[]>('/api/inventory', undefined, controller.signal) : [],
          path ? api<Usage[]>(`${path}/parts`, undefined, controller.signal) : [],
          path ? api<Invoice | null>(`${path}/invoice`, undefined, controller.signal) : null,
          role === 'admin' && !path ? api<Reports>(`/api/reports?range=${range}`, undefined, controller.signal) : undefined,
        ])
        if (controller.signal.aborted) return
        setParts(stock); setUsage(fitted); setInvoice(bill); setReport(summary)
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load records.')
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 10000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [path, role, version, range])

  function form(endpoint: string, confirmation: string) {
    return async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const target = event.currentTarget
      const payload = Object.fromEntries(new FormData(target))
      setBusy(true); setError(''); setMessage('')
      try {
        await api(endpoint, payload)
        target.reset()
        setMessage(confirmation)
        setVersion((current) => current + 1)
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Request failed.')
      } finally {
        setBusy(false)
      }
    }
  }

  const feedback = <>{error && <p role="alert" className="danger-text">{error}</p>}{message && <p role="status">{message}</p>}</>
  if (repair) return <section className="card">
    <h3>Parts and billing</h3>{feedback}
    {usage.map((part) => <p key={part.id}>{part.quantity} × {part.name} · {formatLKR(part.unit_price_minor)} each</p>)}
    {role !== 'customer' && ['diagnosing', 'repairing', 'testing'].includes(repair.status) && <form className="form-grid" onSubmit={form(`${path}/parts`, 'Part usage recorded.')}>
      <label>Part<select name="part_id" required><option value="">Choose…</option>
        {parts.filter((part) => part.quantity > 0).map((part) => <option key={part.id} value={part.id}>{part.name} · {part.quantity} in stock</option>)}
      </select></label>
      <label>Quantity<input name="quantity" type="number" min="1" required /></label>
      <button className="btn secondary" disabled={busy}>Record part usage</button>
    </form>}
    {role === 'admin' && finishedRepairStatuses.some((status) => status === repair.status) && invoice === null && <form className="form-grid" onSubmit={form(`${path}/invoice`, 'Invoice issued.')}>
      <label>Labour (LKR cents)<input name="labour_minor" type="number" min="0" required /></label>
      <label>Discount (LKR cents)<input name="discount_minor" type="number" min="0" defaultValue={0} required /></label>
      <button className="btn primary" disabled={busy}>Issue invoice</button>
    </form>}
    {invoice && <div>
      <h4>Invoice #{invoice.id}</h4>
      <div className="info-list">
        <div>Labour <strong>{formatLKR(invoice.labour_minor)}</strong></div>
        <div>Parts <strong>{formatLKR(invoice.parts_minor)}</strong></div>
        <div>Discount <strong>{formatLKR(invoice.discount_minor)}</strong></div>
        <div>Total <strong>{formatLKR(invoice.total_minor)}</strong></div>
        <div>Outstanding <strong>{formatLKR(invoice.due_minor)}</strong></div>
      </div>
      <button className="btn secondary" onClick={() => window.print()}>Print invoice</button>
      <button className="btn secondary" onClick={() => downloadText(`fixflow-invoice-${invoice.id}.txt`,
        [`FixFlow invoice #${invoice.id}`, `Repair ${repair.id}`, `Labour ${formatLKR(invoice.labour_minor)}`,
          `Parts ${formatLKR(invoice.parts_minor)}`, `Discount ${formatLKR(invoice.discount_minor)}`,
          `Total ${formatLKR(invoice.total_minor)}`, `Outstanding ${formatLKR(invoice.due_minor)}`].join('\n'), 'text/plain;charset=utf-8')}>Download invoice</button>
      {invoice.payments.map((payment) => <p key={payment.id}>{formatLKR(payment.amount_minor)} · {payment.method} · {new Date(payment.created_at).toLocaleString()}
        <button className="btn ghost" onClick={() => downloadText(`fixflow-payment-${payment.id}.txt`,
          [`FixFlow payment #${payment.id}`, `Invoice #${invoice.id}`, formatLKR(payment.amount_minor), payment.method, payment.created_at]
            .join('\n'), 'text/plain;charset=utf-8')}>Download payment receipt</button></p>)}
      {role === 'admin' && invoice.due_minor > 0 && <form className="form-grid" onSubmit={form(`${path}/payments`, 'Payment recorded.')}>
        <label>Payment amount (LKR cents)<input name="amount_minor" type="number" min="1" max={invoice.due_minor} required /></label>
        <label>Method<select name="method"><option value="cash">Cash</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label>
        <label>Receipt or payment reference<input name="reference" maxLength={100} required /></label>
        <button className="btn primary" disabled={busy}>Record payment</button>
      </form>}
    </div>}
  </section>

  if (role !== 'admin') return null
  const view = parts.filter((part) => `${part.name} ${part.sku}`.toLowerCase().includes(filter.toLowerCase()))
  const peak = Math.max(1, ...(report?.trend.map((row) => Number(row.total_minor)) ?? []))
  return <section className="card">
    <h2>Inventory and reporting</h2>{feedback}
    <label>Report period<select value={range} onChange={(event) => { setReport(undefined); setRange(event.target.value) }}>
      <option value="today">Today</option><option value="week">Last seven days</option><option value="month">This month</option><option value="all">All time</option>
    </select></label>
    {report && <div className="info-list">
      <div>Payments in period <strong>{formatLKR(report.collected_minor)}</strong></div>
      <div>Customers <strong>{report.business.customers}</strong></div>
      <div>Repair jobs <strong>{report.business.jobs}</strong></div>
      <div>Pending intake <strong>{report.business.pending}</strong></div>
      <div>Active repairs <strong>{report.business.active}</strong></div>
      <div>Completed repairs <strong>{report.business.completed}</strong></div>
      <div>Average time from intake to completion <strong>{report.business.average_minutes ?? '—'} min</strong></div>
      <div>Outstanding payments <strong>{formatLKR(report.business.outstanding_minor)}</strong></div>
      <div>{openLowStock ? <button className="btn ghost" onClick={openLowStock}>Parts at or below reorder level</button> : 'Parts at or below reorder level'}
        <strong>{report.low_stock} / {report.business.inventory_parts}</strong></div>
      <h3>Repairs opened in period</h3>
      {report.repairs.map((row) => <div key={row.status}>{row.status} <strong>{row.count}</strong></div>)}
      {report.categories.map((row) => <div key={row.category}>{row.category} <strong>{row.count}</strong></div>)}
      <h3>Technician workload</h3>
      {report.workload.map((row) => <div key={row.id}>{row.display_name} <strong>{row.active_jobs} active · {row.completed_jobs} completed</strong></div>)}
      <h3>Weekly receipts in the last 90 days</h3>
      {report.trend.length ? report.trend.map((row) => <div key={row.week}>
        <span>{row.week} <meter min={0} max={peak} value={Number(row.total_minor)} aria-label={`Receipts for ${row.week}`} /></span>
        <strong>{formatLKR(row.total_minor)}</strong>
      </div>) : <p>No payments in the last 90 days.</p>}
      <button className="btn secondary" onClick={() => downloadText(`fixflow-report-${range}.csv`, toCsv(['Metric', 'Value'], [
        { Metric: 'Recorded payments in LKR cents', Value: report.collected_minor },
        { Metric: 'Parts at or below reorder level', Value: report.low_stock },
        { Metric: 'Outstanding LKR cents', Value: report.business.outstanding_minor },
        { Metric: 'Total customers', Value: report.business.customers },
        { Metric: 'Average minutes from intake to completion', Value: report.business.average_minutes ?? '' },
        ...report.repairs.map((row) => ({ Metric: `Repairs ${row.status}`, Value: row.count })),
        ...report.categories.map((row) => ({ Metric: `Category ${row.category}`, Value: row.count })),
        ...report.workload.map((row) => ({ Metric: `Active jobs for ${row.display_name}`, Value: row.active_jobs })),
        ...report.trend.map((row) => ({ Metric: `Receipts ${row.week} in LKR cents`, Value: row.total_minor })),
      ]))}>Export report</button>
    </div>}
    <form className="form-grid" onSubmit={form('/api/inventory', 'Part added.')}>
      <label>SKU<input name="sku" maxLength={48} required /></label>
      <label>Name<input name="name" maxLength={100} required /></label>
      <label>Unit price (LKR cents)<input name="unit_price_minor" type="number" min="0" required /></label>
      <label>Reorder level<input name="reorder_level" type="number" min="0" required /></label>
      <button className="btn primary" disabled={busy}>Add spare part</button>
    </form>
    <label>Search inventory<input value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
    <ul>{view.map((part) => <li key={part.id}>{part.sku} · {part.name} · {part.quantity} units{part.quantity <= part.reorder_level ? ' · Low stock' : ''}</li>)}</ul>
    <form className="form-grid" onSubmit={form(`/api/inventory/${stockId}/stock`, 'Stock added.')}>
      <label>Part to replenish<select value={stockId} onChange={(event) => setStockId(event.target.value)} required><option value="">Choose…</option>
        {parts.map((part) => <option key={part.id} value={part.id}>{part.name}</option>)}
      </select></label>
      <label>Units received<input name="quantity" type="number" min="1" required /></label>
      <button className="btn secondary" disabled={busy || !stockId}>Add stock</button>
    </form>
  </section>
}
