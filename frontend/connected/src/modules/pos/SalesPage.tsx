import { useMemo, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { useDb, useQuery } from '../../db/store'
import { formatLKR } from '../../lib/format'
import { proportionalRefund } from '../../domain/sale-refund'
import type { Sale } from '../../domain/types'

const METHOD_LABEL: Record<string, string> = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  other: 'Other',
}

/**
 * Sales history, receipts and returns (§10, §16).
 *
 * A refund writes a new record against the original sale; it never edits or
 * deletes the sale itself (§28.18), so the day's takings stay reconstructable.
 */
export function SalesPage({ branchId, actorId, canRefund, itemReturns = false }: {
  branchId: string; actorId: string; canRefund: boolean; itemReturns?: boolean
}) {
  const { db, bump } = useDb()
  const { data, loading, error: loadError } = useQuery(
    async (d) => ({
      sales: await d.sales.list({ branchId }),
      refunds: await d.refunds.list(),
    }),
    [branchId],
  )

  const [selectedId, setSelectedId] = useState('')
  const [refunding, setRefunding] = useState(false)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [restoreStock, setRestoreStock] = useState(false)
  const [chooseItems, setChooseItems] = useState(false)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const refundRequest = useRef<{ signature: string; key: string } | undefined>(undefined)

  const sales = data?.sales ?? []
  const visibleSales = sales.filter((sale) => [sale.receiptNumber, sale.invoiceNumber, sale.customerName, sale.paymentMethod]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const refundsBySale = useMemo(() => {
    const map = new Map<string, number>()
    for (const refund of data?.refunds ?? []) {
      map.set(refund.originalSaleId, (map.get(refund.originalSaleId) ?? 0) + refund.amount)
    }
    return map
  }, [data])

  const selected = sales.find((sale) => sale.id === selectedId) ?? null
  const refundedSoFar = selected ? refundsBySale.get(selected.id) ?? 0 : 0
  const refundable = selected ? Math.max(0, selected.amountPaid - refundedSoFar) : 0
  const returnItems = chooseItems ? Object.entries(quantities).filter(([, quantity]) => quantity > 0)
    .map(([productId, quantity]) => ({ productId, quantity })) : undefined
  let refundCredit = 0
  let offset = 0
  if (chooseItems && selected) {
    for (const line of selected.items) {
      refundCredit += proportionalRefund(selected.subtotal, selected.total,
        offset + (line.returnedQuantity ?? 0) * line.unitPrice, (quantities[line.productId] ?? 0) * line.unitPrice)
      offset += line.lineTotal
    }
  }

  const select = (sale: Sale) => {
    setSelectedId(sale.id)
    setRefunding(false)
    setAmount('')
    setReason('')
    setRestoreStock(false)
    setChooseItems(false)
    setQuantities({})
    setError('')
  }

  const submitRefund = async () => {
    if (!selected || !canRefund) return
    setBusy(true)
    setError('')
    try {
      const payload = {
        amount: chooseItems || amount === '' ? undefined : Math.round((Number(amount) || 0) * 100),
        reason,
        approvedBy: actorId,
        restoreStock: !chooseItems && restoreStock,
        returnItems,
      }
      const signature = JSON.stringify([selected.id,payload])
      if (refundRequest.current?.signature !== signature) refundRequest.current = { signature, key: crypto.randomUUID() }
      await db.sales.refund(selected.id, { ...payload, requestKey: refundRequest.current.key })
      refundRequest.current = undefined
      setRefunding(false)
      setAmount('')
      setReason('')
      setQuantities({})
      setChooseItems(false)
      bump()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the refund.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="card"><p className="muted">Loading sales…</p></div>

  return <div className="detail-grid">
    <div className="card table-card">
      <div className="card-head table-title">
        <div><h2>Sales</h2><p>{sales.length} recorded at this branch</p></div>
      </div>
      {loadError && <p role="alert" className="danger-text">{loadError}</p>}
      <label>Search sales<input value={query} onChange={(event) => setQuery(event.target.value)}/></label>
      {visibleSales.length === 0
        ? <p className="muted">No sales match this search.</p>
        : <div className="table-wrap"><table>
            <thead><tr><th>Receipt</th><th>Customer</th><th>Method</th><th>Total</th><th>Refunded</th><th>When</th></tr></thead>
            <tbody>
              {visibleSales.map((sale) => {
                const back = refundsBySale.get(sale.id) ?? 0
                return <tr key={sale.id} className={sale.id === selectedId ? 'row-selected' : ''} onClick={() => select(sale)} style={{ cursor: 'pointer' }}>
                  <td><strong>{sale.receiptNumber}</strong></td>
                  <td>{sale.customerName || 'Walk-in'}</td>
                  <td>{METHOD_LABEL[sale.paymentMethod] ?? sale.paymentMethod}</td>
                  <td>{formatLKR(sale.total)}</td>
                  <td>{back ? formatLKR(back) : '—'}</td>
                  <td>{new Date(sale.createdAt).toLocaleString()}</td>
                </tr>
              })}
            </tbody>
          </table></div>}
    </div>

    <div className="card">
      {!selected ? <>
        <div className="card-head"><div><h2>Receipt</h2><p>Select a sale to view its receipt</p></div></div>
        <p className="muted">Nothing selected.</p>
      </> : <>
        <div className="card-head">
          <div><h2>{selected.receiptNumber}</h2><p>{selected.invoiceNumber && selected.invoiceNumber + ' · '}{new Date(selected.createdAt).toLocaleString()}</p></div>
          <button className="btn secondary" onClick={() => window.print()}><Icon name="receipt" size={16}/><span>Print</span></button>
        </div>

        <div className="receipt" id="receipt-print">
          <div className="info-list">
            <div><span>Customer</span><strong>{selected.customerName || 'Walk-in customer'}</strong></div>
            <div><span>Payment</span><strong>{METHOD_LABEL[selected.paymentMethod] ?? selected.paymentMethod}</strong></div>
            <div><span>Paid</span><strong>{formatLKR(selected.amountPaid)}</strong></div>
          </div>
          <div className="table-wrap"><table>
            <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Line</th></tr></thead>
            <tbody>
              {selected.items.map((item) => <tr key={item.id}>
                <td>{item.productName}</td>
                <td>{item.quantity}</td>
                <td>{formatLKR(item.unitPrice)}</td>
                <td>{formatLKR(item.lineTotal)}</td>
              </tr>)}
            </tbody>
          </table></div>
          <div className="cart-summary">
            <div><span>Subtotal</span><strong>{formatLKR(selected.subtotal)}</strong></div>
            {selected.discount > 0 && <div><span>Discount</span><strong>−{formatLKR(selected.discount)}</strong></div>}
            <div><span>Tax</span><strong>{formatLKR(selected.taxAmount)}</strong></div>
            <div className="total"><span>Total</span><strong>{formatLKR(selected.total)}</strong></div>
            {refundedSoFar > 0 && <div><span>Refunded</span><strong>−{formatLKR(refundedSoFar)}</strong></div>}
          </div>
        </div>

        {canRefund && <div className="form-actions">
          {refunding ? <>
            {itemReturns && <label className="checkbox-row"><input type="checkbox" checked={chooseItems}
              onChange={(event) => { setChooseItems(event.target.checked); setQuantities({}); setRestoreStock(false) }}/>
              <span>Return selected goods to stock</span>
            </label>}
            {chooseItems && <div className="form-grid">
              {selected.items.filter((item) => !item.isService && item.quantity > (item.returnedQuantity ?? 0)).map((item) =>
                <label key={item.productId}>{item.productName}
                  <input type="number" min="0" max={item.quantity - (item.returnedQuantity ?? 0)} step="1"
                    value={quantities[item.productId] ?? 0} onChange={(event) => {
                      const quantity = Number(event.target.value)
                      if (Number.isInteger(quantity) && quantity >= 0 && quantity <= item.quantity - (item.returnedQuantity ?? 0)) {
                        setQuantities((current) => ({ ...current, [item.productId]: quantity }))
                      }
                    }} />
                </label>)}
              <p>Calculated refund <strong>{formatLKR(refundCredit)}</strong></p>
            </div>}
            {!chooseItems && <label>Refund amount (Rs.)
              <div className="input"><input type="number" min="0" step="0.01" value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={(refundable / 100).toFixed(2)}/></div>
            </label>}
            <label>Reason<div className="input"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Faulty, wrong item, customer changed mind…"/></div></label>
            {!chooseItems && <label className="checkbox-row">
              <input type="checkbox" checked={restoreStock} onChange={(e) => setRestoreStock(e.target.checked)}/>
              <span>Return all goods from this sale to stock once</span>
            </label>}
            {error && <p className="danger-text" role="alert">{error}</p>}
            <div className="form-actions">
              <button className="btn primary" onClick={submitRefund}
                disabled={busy || !reason.trim() || (chooseItems && (refundCredit <= 0 || refundCredit > refundable))}>
                <Icon name="transfer" size={16}/><span>{busy ? 'Recording…' : 'Record refund'}</span>
              </button>
              <button className="btn secondary" onClick={() => { setRefunding(false); setError('') }}>Cancel</button>
            </div>
          </> : refundable > 0 ? (
            <button className="btn secondary" onClick={() => { setRefunding(true); setError('') }}>
              <Icon name="transfer" size={16}/><span>Refund up to {formatLKR(refundable)}</span>
            </button>
          ) : (
            <p className="muted">Fully refunded.</p>
          )}
        </div>}
      </>}
    </div>
  </div>
}
