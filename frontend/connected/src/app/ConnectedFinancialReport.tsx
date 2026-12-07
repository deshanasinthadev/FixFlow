import { useEffect, useState } from 'react'
import { toCsv } from '../csv/pipeline'
import { downloadText } from '../lib/download'
import { formatLKR, formatLKRCompact } from '../lib/format'
import type { ConnectedApi } from './connected-data'

type Figures = {
  sales: number; repairs: number; refunds: number; expenses: number; revenue: number; cost: number
  gross: number; profit: number; saleCount: number
}
type Point = Figures & { period: string }
type Report = { from: string; through: string; total: Figures; series: Point[]; outstanding: number; unpricedRepairMovements: number }
const ranges = { today: 'Today', week: 'This Week', month: 'This Month', year: 'This Year', custom: 'Custom' }
const measures = [
  ['Sales receipts', 'sales'], ['Repair receipts', 'repairs'], ['Refunds', 'refunds'], ['Net revenue', 'revenue'],
  ['Cost of goods', 'cost'], ['Gross profit', 'gross'], ['Operating expenses', 'expenses'], ['Net profit', 'profit'],
] as const

function Trend({ points }: { points: Point[] }) {
  const lines = [
    { name: 'Revenue', key: 'revenue', color: '#8b5cf6' },
    { name: 'Expenses', key: 'expenses', color: '#38bdf8' },
    { name: 'Profit', key: 'profit', color: '#34d399' },
  ] as const
  const values = points.flatMap((point) => lines.map((line) => point[line.key]))
  const top = Math.max(1, ...values)
  const bottom = Math.min(0, ...values)
  const width = 620
  const height = 164
  const x = (index: number) => points.length < 2 ? width / 2 : 8 + index * (width - 16) / (points.length - 1)
  const y = (value: number) => 8 + (top - value) * (height - 16) / (top - bottom)
  return <div className="line-chart">
    <div className="y-labels">
      {[1, .75, .5, .25, 0].map((scale) => <span key={scale}>{formatLKRCompact(Math.round(bottom + scale * (top - bottom)))}</span>)}
    </div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Revenue, expenses and net profit chart">
      <line x1="0" x2={width} y1={y(0)} y2={y(0)} stroke="currentColor" opacity=".25"/>
      {lines.map((line) => <g key={line.key} aria-label={line.name}>
        <polyline points={points.map((point, index) => `${x(index)},${y(point[line.key])}`).join(' ')}
          fill="none" stroke={line.color} strokeWidth="2.5" />
        {points.map((point, index) => <circle key={point.period} cx={x(index)} cy={y(point[line.key])} r={points.length < 2 ? 5 : 2.6} fill={line.color}>
          <title>{point.period} · {line.name} {formatLKR(point[line.key])}</title>
        </circle>)}
      </g>)}
    </svg>
    <div className="x-labels">{points.filter((_, index) => index % Math.ceil(points.length / 7) === 0 || index === points.length - 1)
      .map((point) => <span key={point.period}>{point.period.slice(5)}</span>)}</div>
  </div>
}

export default function ConnectedFinancialReport({ api, navigate, compact = false, refresh = 0 }: {
  api: ConnectedApi; navigate: (page: string, param?: string) => void; compact?: boolean; refresh?: number
}) {
  const [range, setRange] = useState<keyof typeof ranges>('week')
  const [customRange, setCustomRange] = useState('')
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (range === 'custom' && !customRange) return
    const controller = new AbortController()
    void api<Report>('/api/financial-report?range=' + range + (range === 'custom' ? '&' + customRange : ''), undefined, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setError(''); setReport(result) } })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [range, customRange, revision, refresh, api])
  const exportReport = () => {
    if (!report) return
    downloadText('fixflow-financial-' + range + '.csv', toCsv(['Period','Revenue (LKR cents)','Expenses (LKR cents)','Net profit (LKR cents)'],
      report.series.map((point) => ({ Period: point.period, 'Revenue (LKR cents)': point.revenue, 'Expenses (LKR cents)': point.expenses, 'Net profit (LKR cents)': point.profit }))))
  }
  return <section className="card sales-chart">
    <div className="card-head"><div><h2>{compact ? 'Revenue Analytics' : 'Profit and loss'}</h2>
      {report && <p>{report.from} to {report.through} · UTC</p>}</div>
      <div className="chart-toggle">
        {Object.entries(ranges).map(([key, label]) => <button key={key} type="button" aria-pressed={range === key}
          className={range === key ? 'active' : ''} onClick={() => {
            if (range !== key) { setError(''); setReport(undefined); setRange(key as keyof typeof ranges) }
          }}>{label}</button>)}
      </div>
    </div>
    {range === 'custom' && <form className="form-grid" onSubmit={(event) => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      const query = new URLSearchParams({ from: String(values.get('from')), through: String(values.get('through')) }).toString()
      if (query !== customRange) {
        setError('')
        setReport(undefined)
        setCustomRange(query)
      }
    }}>
      <label>From<input name="from" type="date" required defaultValue={new URLSearchParams(customRange).get('from') ?? ''} /></label>
      <label>Through<input name="through" type="date" required defaultValue={new URLSearchParams(customRange).get('through') ?? ''} /></label>
      <button className="btn secondary">Apply dates</button>
    </form>}
    {error && <p role="alert" className="danger-text">{error}</p>}
    {!error && !report && (range !== 'custom' || customRange) && <p role="status">Loading financial records…</p>}
    {report && <>
      <div className="info-list">
        <div><button className="btn ghost" onClick={() => navigate('Sales')}>Sales receipts ({report.total.saleCount})</button><strong>{formatLKR(report.total.sales)}</strong></div>
        <div><button className="btn ghost" onClick={() => navigate('Expenses')}>Operating expenses</button><strong>{formatLKR(report.total.expenses)}</strong></div>
        <div><button className="btn ghost" onClick={() => navigate('Invoices', 'outstanding')}>Outstanding repair payments</button><strong>{formatLKR(report.outstanding)}</strong></div>
        <div>Net revenue <strong>{formatLKR(report.total.revenue)}</strong></div>
        <div>Net profit <strong>{formatLKR(report.total.profit)}</strong></div>
      </div>
      <Trend points={report.series} />
      {!compact && <>
        <dl className="info-list">{measures.map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{formatLKR(report.total[key])}</dd></div>)}</dl>
        <p>Net revenue includes recorded sales and repair receipts less refunds. Profit deducts recorded stock costs and operating expenses.</p>
        {report.unpricedRepairMovements > 0 && <p>{report.unpricedRepairMovements} historical repair movements have no recorded purchase cost.</p>}
      </>}
      <div className="form-actions">
        <button className="btn secondary" onClick={exportReport}>Export financial CSV</button>
        <button className="btn secondary" onClick={() => window.print()}>Print financial report</button>
        <button className="btn secondary" onClick={() => setRevision((current) => current + 1)}>Refresh financial report</button>
      </div>
    </>}
  </section>
}
