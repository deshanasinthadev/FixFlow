import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { downloadText } from '../lib/download'
import { formatLKR, shortDocumentReference } from '../lib/format'
import type { Sale } from '../domain/types'
import type { ConnectedApi } from './connected-data'

type Repair = { id: string; brand: string; model: string; status: string }
type Customer = { id: string; fullName: string; email: string; phone: string; address: string; notes: string; active: boolean }
type CustomerDetails = { customer: Customer; repairs: Repair[]; devices: Repair[];
  invoices: Array<{ id: number; repair_id: string; total_minor: number; balance: number }>;
  payments: Array<{ id: number; amount_minor: number; method: string }>;
  warranties: Array<{ id: string; expiresAt: string; terms: string }>; sales: Sale[] }
type Line = { description: string; quantity: number; unit_price_minor: number }
type Quote = { id: string; number: string; repair_id: string; brand: string; model: string; status: string; labour_minor: number;
  discount_minor: number; total_minor: number; decision_note: string; lines: Line[] }
type Claim = { id: string; issue: string; findings: string; status: string }
type Warranty = { id: string; number: string; start: string; expiry: string; status: string; expiring: number; terms: string;
  repair_id?: string; customerName?: string; deviceName: string; claims: Claim[] }
type Invoice = { reference: string | number; repairId?: string; saleId?: string; label: string; total: number; balance: number; at: string }

function useRecords<T>(api: ConnectedApi, path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    void api<T>(path, undefined, controller.signal).then((result) => {
      if (!controller.signal.aborted) setData(result)
    }).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [api, path, revision])
  const refresh = () => setRevision((current) => current + 1)
  async function run(action: () => Promise<void>, confirmation: string) {
    setError(''); setMessage(''); setPending(true)
    try { await action(); setMessage(confirmation); refresh() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The operation failed.') }
    finally { setPending(false) }
  }
  return { data, pending, refresh, run,
    feedback: <>{error && <p role="alert" className="danger-text">{error}</p>}{message && <p role="status">{message}</p>}</> }
}

const payload = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  return Object.fromEntries(new FormData(event.currentTarget))
}
const plainDocument = (name: string, lines: string[]) => downloadText(name + '.txt', lines.join('\n'), 'text/plain;charset=utf-8')

type Staff = { id: string; display_name: string; email: string; available: number; capacity_minutes: number;
  specializations?: string[]; skills?: string[]; active_jobs: number; completed_jobs: number }

export function ConnectedTechnicians({ api }: { api: ConnectedApi }) {
  const data = useRecords<Staff[]>(api, '/api/staff')
  const [editing, setEditing] = useState<Staff | 'new'>()
  const form = editing === 'new' ? undefined : editing
  return <section className="card">
    <div className="card-head"><h2>Technician team</h2><button className="btn primary" onClick={() => setEditing('new')}>Add technician</button></div>
    {data.feedback}
    {editing && <form className="form-grid" key={form?.id ?? 'new'} onSubmit={(event) => {
      const fields = payload(event)
      void data.run(async () => { await api('/api/staff' + (form ? '/' + form.id : ''), fields); setEditing(undefined) },'Technician saved.')
    }}>
      <label>Name<input name="name" defaultValue={form?.display_name} required maxLength={100} /></label>
      <label>Email<input name="email" defaultValue={form?.email} required type="email" /></label>
      <label>Password<input name="password" type="password" autoComplete="new-password" minLength={12} required={!form} /></label>
      <label>Specializations<input name="specializations" required defaultValue={form?.specializations?.join(', ')} placeholder="laptop, mobile" /></label>
      <label>Skills<input name="skills" defaultValue={form?.skills?.join(', ')} /></label>
      <label>Capacity in minutes<input name="capacity" type="number" min="1" max="1440" defaultValue={form?.capacity_minutes ?? 480} required /></label>
      <label><input type="checkbox" name="available" defaultChecked={Boolean(form?.available ?? true)} /> Available</label>
      <button className="btn primary" disabled={data.pending}>Save technician</button>
      <button className="btn secondary" type="button" onClick={() => setEditing(undefined)}>Cancel</button>
    </form>}
    <div className="table-wrap"><table><thead><tr><th>Technician</th><th>Skills</th><th>Availability</th><th>Active</th><th>Completed</th><th /></tr></thead>
      <tbody>{data.data?.map((staff) => <tr key={staff.id}><td>{staff.display_name}</td>
        <td>{staff.skills?.join(', ')}</td><td>{staff.available ? 'Available' : 'Unavailable'}</td>
        <td>{staff.active_jobs}</td><td>{staff.completed_jobs}</td>
        <td><button className="btn ghost" onClick={() => setEditing(staff)}>View or edit</button></td></tr>)}</tbody></table></div>
  </section>
}

export function ConnectedCustomers({ api, initialId, openRepair }: { api: ConnectedApi; initialId: string; openRepair: (id: string) => void }) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(initialId)
  const [editing, setEditing] = useState<'new' | Customer>()
  const records = useRecords<Customer[]>(api, '/api/customers?q=' + encodeURIComponent(search))
  const profile = useRecords<CustomerDetails>(api, selected ? '/api/customers/' + selected : '')
  const details = profile.data?.customer.id === selected ? profile.data : undefined
  const save = (event: FormEvent<HTMLFormElement>) => {
    const fields = payload(event)
    void records.run(async () => {
      const result = await api<{ id: string }>('/api/customers' + (editing && editing !== 'new' ? '/' + editing.id : ''), fields)
      setSelected(result.id); setEditing(undefined); profile.refresh()
    }, 'Customer saved.')
  }
  const form = editing === 'new' ? undefined : editing
  return <div className="detail-grid">
    <section className="card">
      <div className="card-head"><h2>Customer directory</h2><button className="btn primary" onClick={() => setEditing('new')}>Add customer</button></div>
      <label>Search customers<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {records.feedback}
      <div className="table-wrap"><table><thead><tr><th>Name</th><th>Contact</th><th>Status</th></tr></thead><tbody>
        {records.data?.map((customer) => <tr key={customer.id}><td><button className="btn ghost" onClick={() => { setSelected(customer.id); setEditing(undefined) }}>{customer.fullName}</button></td>
          <td>{customer.email}</td><td>{customer.active ? 'Active' : 'Archived'}</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="card">
      {profile.feedback}
      {editing && <form className="form-grid" key={editing === 'new' ? 'new' : editing.id} onSubmit={save}>
        <h2>{editing === 'new' ? 'Add customer' : 'Edit customer'}</h2>
        <label>Full name<input name="fullName" required maxLength={100} defaultValue={form?.fullName} /></label>
        <label>Email<input name="email" type="email" required defaultValue={form?.email} /></label>
        <label>Phone<input name="phone" maxLength={60} defaultValue={form?.phone} /></label>
        <label>Address<input name="address" maxLength={300} defaultValue={form?.address} /></label>
        <label>Notes<textarea name="notes" maxLength={500} defaultValue={form?.notes} /></label>
        <label>Portal password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} /></label>
        <button className="btn primary" disabled={records.pending}>Save customer</button>
        <button type="button" className="btn secondary" onClick={() => setEditing(undefined)}>Cancel</button>
      </form>}
      {!editing && details && <>
        <h2>{details.customer.fullName}</h2><p>{details.customer.email} · {details.customer.phone} · {details.customer.address}</p>
        <div className="form-actions">
          <button className="btn secondary" onClick={() => setEditing(details.customer)}>Edit customer</button>
          <button className="btn secondary" disabled={records.pending} onClick={() => {
            const action = details.customer.active ? 'archive' : 'restore'
            if (action === 'archive' && !window.confirm('Archive this customer and revoke portal access?')) return
            void records.run(async () => { await api('/api/customers/' + selected + '/' + action, {}); profile.refresh() }, 'Customer status updated.')
          }}>{details.customer.active ? 'Archive customer' : 'Restore customer'}</button>
        </div>
        <h3>Registered devices</h3>{details.devices.map((device) => <p key={device.id}>{device.brand} {device.model}</p>)}
        <h3>Repair history</h3>{details.repairs.map((repair) => <button className="btn ghost" key={repair.id} onClick={() => openRepair(repair.id)}>{repair.brand} {repair.model} · {repair.status}</button>)}
        <h3>Invoices</h3>{details.invoices.map((invoice) => <p key={invoice.id}><button className="btn ghost" onClick={() => openRepair(invoice.repair_id)}>INV-{invoice.id}</button> · {formatLKR(invoice.total_minor)} · {formatLKR(invoice.balance)} due</p>)}
        <h3>Payments</h3>{details.payments.map((payment) => <p key={payment.id}>{payment.method} · {formatLKR(payment.amount_minor)}</p>)}
        <h3>Counter sales</h3>{details.sales.map((sale) => <p key={sale.id}>{sale.receiptNumber} · {formatLKR(sale.total)}</p>)}
        <h3>Warranty history</h3>{details.warranties.map((warranty) => <p key={warranty.id}>{warranty.expiresAt} · {warranty.terms}</p>)}
      </>}
      {!editing && !selected && <p>Select a customer to view their account history.</p>}
    </section>
  </div>
}

export function ConnectedInvoices({ api, initialFilter, openRepair }: { api: ConnectedApi; initialFilter: string; openRepair: (id: string) => void }) {
  const data = useRecords<Invoice[]>(api, '/api/invoices')
  const [filter, setFilter] = useState(initialFilter)
  const [search, setSearch] = useState('')
  const [retail, setRetail] = useState<Sale & { invoiceNumber?: string }>()
  const rows = data.data?.filter((row) => (filter !== 'outstanding' || Number(row.balance) > 0) &&
    (filter !== 'paid' || Number(row.balance) === 0) && (row.label + ' ' + row.reference).toLowerCase().includes(search.trim().toLowerCase()))
  return <section className="card">
    <h2>Invoices and payments</h2>{data.feedback}
    <div className="form-actions">
      <label>Search invoices<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Payment status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All invoices</option>
        <option value="outstanding">Outstanding</option><option value="paid">Paid</option></select></label>
      <button className="btn secondary" onClick={data.refresh}>Refresh invoices</button>
    </div>
    {retail && <div className="info-list"><h3>{retail.invoiceNumber} · {retail.receiptNumber}</h3>
      {retail.items.map((item) => <div key={item.id}>{item.productName} × {item.quantity}<strong>{formatLKR(item.lineTotal)}</strong></div>)}
      <p>Paid {formatLKR(retail.amountPaid)} · {retail.paymentMethod}</p>
      <button className="btn secondary" onClick={() => plainDocument(retail.invoiceNumber ?? retail.receiptNumber,
        [retail.invoiceNumber ?? retail.receiptNumber, ...retail.items.map((line) => line.productName + ' × ' + line.quantity), 'Paid ' + formatLKR(retail.amountPaid)])}>Download receipt</button>
      <button className="btn secondary" onClick={() => window.print()}>Print counter invoice</button>
      <button className="btn secondary" onClick={() => setRetail(undefined)}>Close invoice</button></div>}
    <div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Device or customer</th><th>Total</th><th>Balance</th><th>Date</th></tr></thead>
      <tbody>{rows?.map((row) => <tr key={row.reference}><td><button className="btn ghost" onClick={() => {
        if (row.repairId) openRepair(row.repairId)
        else void data.run(async () => setRetail(await api('/api/sales/' + row.saleId)), '')
      }}>INV-{typeof row.reference === 'string' && row.reference.length === 36 ? shortDocumentReference(row.reference) : row.reference}</button></td>
        <td>{row.label}</td><td>{formatLKR(row.total)}</td><td>{formatLKR(row.balance)}</td><td>{new Date(row.at).toLocaleDateString()}</td></tr>)}</tbody></table></div>
    {rows?.length === 0 && <p>No invoices match these filters.</p>}
  </section>
}

export function ConnectedQuotes({ api, role, jobs }: { api: ConnectedApi; role: string; jobs: Repair[] }) {
  const data = useRecords<Quote[]>(api, '/api/quotes')
  const [selected, setSelected] = useState('')
  const [editing, setEditing] = useState<'new' | 'edit' | 'revise'>()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [items, setItems] = useState<Line[]>([])
  const quote = data.data?.find((row) => row.id === selected)
  const rows = data.data?.filter((row) => (!status || row.status === status) &&
    [row.number,row.brand,row.model].join(' ').toLowerCase().includes(search.toLowerCase()))
  const lines = (value: Quote) => [value.number + ' · ' + value.brand + ' ' + value.model,
    ...value.lines.map((line) => line.description + ' × ' + line.quantity + ' · ' + formatLKR(line.unit_price_minor)),
    'Labour ' + formatLKR(value.labour_minor), 'Discount ' + formatLKR(value.discount_minor), 'Total ' + formatLKR(value.total_minor)]
  const action = (operation: string, confirmation: string) => {
    const note = operation === 'reject' ? window.prompt('Reason for rejecting this quotation') : ''
    if (note !== null) void data.run(async () => { await api('/api/quotes/' + selected + '/' + operation, { note }) }, confirmation)
  }
  return <div className="detail-grid">
    <section className="card"><div className="card-head"><h2>Quotations</h2>
      {role === 'admin' && <button className="btn primary" onClick={() => { setEditing('new'); setItems([]) }}>New quotation</button>}</div>
      <label>Search quotations<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Quotation status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>
        {['draft','sent','approved','rejected','superseded','invoiced'].map((value) => <option key={value}>{value}</option>)}</select></label>
      {rows?.map((row) => <p key={row.id}><button className="btn ghost" onClick={() => { setSelected(row.id); setEditing(undefined) }}>{row.number} · {row.brand} {row.model} · {row.status}</button></p>)}
    </section>
    <section className="card">{data.feedback}
      {editing && <form className="form-grid" key={editing + selected} onSubmit={(event) => {
        const form = payload(event)
        void data.run(async () => {
          const response = await api<{ id: string }>(editing === 'new' ? '/api/quotes' : '/api/quotes/' + selected + '/' + editing,
            { ...form, lines: items.map((line) => ({ description: line.description, quantity: line.quantity, unitPrice: line.unit_price_minor })) })
          setSelected(response.id); setEditing(undefined)
        }, 'Quotation saved.')
      }}>
        <h3>{editing === 'new' ? 'Create quotation' : editing === 'edit' ? 'Edit draft' : 'Revise quotation'}</h3>
        {editing === 'new' && <label>Repair<select name="repair" required><option value="">Choose a repair</option>
          {jobs.map((job) => <option key={job.id} value={job.id}>{job.brand} {job.model} · {job.id.slice(-8)}</option>)}</select></label>}
        <label>Labour in cents<input name="labour" type="number" min="0" required defaultValue={editing === 'new' ? 0 : quote?.labour_minor} /></label>
        <label>Discount in cents<input name="discount" type="number" min="0" required defaultValue={editing === 'new' ? 0 : quote?.discount_minor} /></label>
        {items.map((line, index) => <fieldset key={index} className="form-grid"><legend>Item {index + 1}</legend>
          <label>Description<input required value={line.description} onChange={(event) => setItems(items.map((row, at) => at === index ? { ...row, description: event.target.value } : row))} /></label>
          <label>Quantity<input required type="number" min="1" value={line.quantity || ''} onChange={(event) => setItems(items.map((row, at) => at === index ? { ...row, quantity: Number(event.target.value) } : row))} /></label>
          <label>Unit price in cents<input required type="number" min="0" value={line.unit_price_minor} onChange={(event) => setItems(items.map((row, at) => at === index ? { ...row, unit_price_minor: Number(event.target.value) } : row))} /></label>
          <button type="button" className="btn secondary" onClick={() => setItems(items.filter((_, at) => at !== index))}>Remove item</button></fieldset>)}
        <button type="button" className="btn secondary" onClick={() => setItems([...items,{ description: '', quantity: 1, unit_price_minor: 0 }])}>Add item</button>
        <button className="btn primary" disabled={data.pending}>Save quotation</button>
        <button type="button" className="btn secondary" onClick={() => setEditing(undefined)}>Cancel</button>
      </form>}
      {!editing && quote && <><h3>{quote.number}</h3><p>{quote.brand} {quote.model} · {quote.status}</p>
        {lines(quote).slice(1).map((line, index) => <p key={index}>{line}</p>)}
        {quote.decision_note && <p>{quote.decision_note}</p>}
        <div className="form-actions">
          {role === 'admin' && quote.status === 'draft' && <><button className="btn secondary" onClick={() => { setItems(quote.lines); setEditing('edit') }}>Edit quotation</button>
            <button className="btn primary" disabled={data.pending} onClick={() => action('send','Quotation sent in-app.')}>Send quotation</button></>}
          {role !== 'technician' && quote.status === 'sent' && <><button className="btn primary" disabled={data.pending} onClick={() => action('approve','Quotation approved.')}>Approve</button>
            <button className="btn secondary" disabled={data.pending} onClick={() => action('reject','Quotation rejected.')}>Reject</button></>}
          {role === 'admin' && ['sent','approved','rejected'].includes(quote.status) && <button className="btn secondary" onClick={() => { setItems(quote.lines); setEditing('revise') }}>Revise quotation</button>}
          {role === 'admin' && quote.status === 'approved' && <button className="btn primary" disabled={data.pending} onClick={() => action('invoice','Invoice issued from quotation.')}>Convert to invoice</button>}
          <button className="btn secondary" onClick={() => plainDocument(quote.number, lines(quote))}>Download quotation</button>
          <button className="btn secondary" onClick={() => window.print()}>Print quotation</button>
        </div>
      </>}
      {!editing && !quote && <p>Select a quotation to see its charges and actions.</p>}
    </section>
  </div>
}

export function ConnectedWarranties({ api, role }: { api: ConnectedApi; role: string }) {
  const data = useRecords<Warranty[]>(api, '/api/warranties')
  const invoices = useRecords<Invoice[]>(api, role === 'admin' ? '/api/invoices' : '')
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [sale, setSale] = useState<Sale>()
  const [invoice, setInvoice] = useState('')
  const [issue, setIssue] = useState('')
  const counts = useMemo(() => {
    const rows = data.data ?? []
    return [rows.length, rows.filter((row) => row.status === 'active').length,
      rows.filter((row) => row.expiring).length, rows.filter((row) => row.status === 'expired').length,
      rows.reduce((total, row) => total + row.claims.length, 0)]
  }, [data.data])
  const warranty = data.data?.find((row) => row.id === selected)
  const selectedInvoice = invoices.data?.find((row) => String(row.reference) === invoice)
  const chooseInvoice = (reference: string) => {
    setInvoice(reference); setSale(undefined)
    const next = invoices.data?.find((item) => String(item.reference) === reference)
    if (next?.saleId) void data.run(async () => setSale(await api('/api/sales/' + next.saleId)), '')
  }
  return <div className="detail-grid">
    <section className="card"><div className="card-head"><h2>Warranty records</h2>
      {role === 'admin' && <button className="btn primary" onClick={() => { setSelected(''); setIssuing(true) }}>Issue warranty</button>}</div>
      <div className="info-list">{['Total','Active','Expiring soon','Expired','Claims'].map((label, index) => <div key={label}>{label}<strong>{counts[index]}</strong></div>)}</div>
      <label>Search warranty records<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {data.data?.filter((row) => [row.number,row.customerName,row.deviceName].join(' ').toLowerCase().includes(search.toLowerCase()))
        .map((row) => <p key={row.id}><button className="btn ghost" onClick={() => { setSelected(row.id); setIssuing(false) }}>{row.number} · {row.deviceName} · {row.status}</button></p>)}
    </section>
    <section className="card">{data.feedback}
      {issuing && <form className="form-grid" onSubmit={(event) => {
        const fields = payload(event)
        void data.run(async () => {
          const result = await api<{ id: string }>('/api/warranties', { ...fields,
            ...(selectedInvoice?.saleId ? { saleId: selectedInvoice.saleId } : { invoiceId: invoice }) })
          setSelected(result.id); setIssuing(false)
        }, 'Warranty issued.')
      }}>
        <label>Invoice<select value={invoice} onChange={(event) => chooseInvoice(event.target.value)} required><option value="">Choose an invoice</option>
          {invoices.data?.map((row) => <option key={row.reference} value={row.reference}>INV-{shortDocumentReference(String(row.reference))} · {row.label}</option>)}</select></label>
        {selectedInvoice?.saleId && <label>Covered product<select name="partId" required><option value="">Choose a product</option>
          {sale?.items.map((line) => <option key={line.id} value={line.productId}>{line.productName}</option>)}</select></label>}
        <label>Warranty start<input name="start" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
        <label>Warranty expiry<input name="expiry" type="date" required /></label>
        <label>Coverage terms<textarea name="terms" required maxLength={500} /></label>
        <button className="btn primary" disabled={data.pending}>Save warranty</button>
        <button type="button" className="btn secondary" onClick={() => setIssuing(false)}>Cancel</button>
      </form>}
      {!issuing && warranty && <><h3>{warranty.number}</h3><p>{warranty.customerName} · {warranty.deviceName}</p>
        <p>{warranty.start} to {warranty.expiry} · {warranty.status}</p><p>{warranty.terms}</p>
        <button className="btn secondary" onClick={() => window.print()}>Print warranty</button>
        {role === 'admin' && warranty.status !== 'void' && <button className="btn secondary" disabled={data.pending} onClick={() => {
          const reason = window.prompt('Reason for withdrawing this warranty')
          if (reason) void data.run(async () => { await api('/api/warranties/' + selected + '/void',{ reason }) },'Warranty withdrawn.')
        }}>Withdraw warranty</button>}
        <h3>Warranty claims</h3>
        {warranty.claims.map((claim) => <div key={claim.id}><p>{claim.status} · {claim.issue}</p><p>{claim.findings}</p>
          {role === 'admin' && (claim.status === 'submitted' || claim.status === 'approved') &&
            (claim.status === 'submitted' ? ['approved','rejected'] : ['resolved']).map((status) => <button key={status} className="btn secondary"
              disabled={data.pending} onClick={() => {
                const findings = window.prompt('Record inspection findings and resolution')
                if (findings) void data.run(async () => { await api('/api/warranty-claims/' + claim.id,{ status, findings }) },'Claim updated.')
              }}>{status === 'approved' ? 'Approve claim' : status === 'rejected' ? 'Reject claim' : 'Resolve claim'}</button>)}</div>)}
        {warranty.status === 'active' && !warranty.claims.some((claim) => ['submitted','approved'].includes(claim.status)) &&
          <form className="form-grid" onSubmit={(event) => {
            event.preventDefault()
            void data.run(async () => { await api('/api/warranties/' + selected + '/claim',{ issue }); setIssue('') },'Claim submitted.')
          }}><label>Reported issue<textarea value={issue} onChange={(event) => setIssue(event.target.value)} required maxLength={500} /></label>
            <button className="btn primary" disabled={data.pending}>Submit claim</button></form>}
      </>}
      {!issuing && !warranty && <p>Select a warranty to see coverage and claims.</p>}
    </section>
  </div>
}
