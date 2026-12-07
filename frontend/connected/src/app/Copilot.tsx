import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { formatLKR } from '../lib/format'
import './copilot.css'

type Api = <T>(path: string, payload?: object, signal?: AbortSignal) => Promise<T>
type Role = 'customer' | 'technician' | 'admin'
type Chat = { id: string; title: string }
type Card = {
  text: string; kind?: string; action?: string
  payload?: { category: string; brand: string; model: string; complaint: string }
  device?: { brand: string; model: string; symptoms: string }
  prediction?: { status: string; fault?: string; cost?: number; minutes?: number; range?: [number, number]; steps?: string[]; currency?: string; version?: string }
  rows?: Array<{ id?: string; status?: string; name?: string; brand?: string; model?: string; sku?: string
    quantity?: number; reorder_level?: number; unit_price_minor?: number; outstanding_minor?: number | null
    technician?: string; latest_update?: string; expected_at?: string; source_title?: string; excerpt?: string
    timeline?: Array<{ status: string; created_at: string }> }>
  period?: string
  totals?: { received: number; completed: number; pending: number; overdue: number; revenue: number; outstanding: number; low_stock: number; expenses?: number; profit?: number }
  workload?: Array<{ display_name: string; active_jobs: number; available: boolean }>
  repair?: { id: string; status: string }
}
type Message = { id: string; speaker: 'user' | 'assistant'; content: Card }
type Transcript = { messages: Message[] }
type SpeechRecognition = {
  lang: string; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null; onend: (() => void) | null; start(): void; abort(): void
}

const root = '/api/copilot/conversations'
const prompts: Record<Role, string[]> = {
  customer: ['Diagnose my device', 'Track my repair', 'View my invoices', 'Create a repair request'],
  technician: ['Analyze a device fault', 'Find a spare part: DDR4', 'Show my assigned jobs', 'Find a troubleshooting guide'],
  admin: ["Show today's revenue", 'Which products sold the most this month?', 'Which repairs are taking too long?', 'Which items need restocking?', 'Analyze technician workload'],
}
const welcome: Record<Role, string> = {
  customer: 'Describe a device problem, track a repair or prepare a repair request.',
  technician: 'Review assigned work, check parts availability or start a diagnosis.',
  admin: 'Ask about repair activity, payments, stock or technician workload.',
}

function Reply({ card, busy, resolve }: { card: Card; busy: boolean; resolve: (id: string, decision: string) => void }) {
  const prediction = card.prediction
  const price = (amount: number) => prediction?.currency === 'LKR' ? formatLKR(amount) : `${prediction?.currency} ${(amount / 100).toFixed(2)}`
  return <>
    {card.kind === 'provider' && <small>General guidance from a language model</small>}
    <p>{card.text}</p>
    {card.device && <section className="copilot-data"><strong>{card.device.brand} {card.device.model}</strong>
      <p>{card.device.symptoms}</p>
      {prediction?.status === 'suggestion' && <>
        <p>Possible fault · {prediction.fault}</p>
        {prediction.cost != null && <p>Estimated cost · {price(prediction.cost)}</p>}
        {prediction.range && <p>Cost range in matching records · {prediction.range.map(price).join(' to ')}</p>}
        <p>Estimated duration · {prediction.minutes} minutes</p>
        <ul>{prediction.steps?.map((step) => <li key={step}>{step}</li>)}</ul>
        {prediction.version && <small>Model {prediction.version}</small>}
      </>}
    </section>}
    {card.rows?.length === 0 && <p>No matching records.</p>}
    {card.rows?.map((row, index) => <section className="copilot-data" key={row.id ?? row.sku ?? index}>
      {row.id && <><strong>{row.brand} {row.model} · {row.status}</strong><p>{row.id}</p>
        {row.technician && <p>Technician · {row.technician}</p>}
        {row.latest_update && <p>Latest update · {new Date(row.latest_update).toLocaleString()}</p>}
        {row.expected_at && <p>Expected completion · {new Date(row.expected_at).toLocaleString()}</p>}
        {row.outstanding_minor != null && <p>Outstanding · {formatLKR(Number(row.outstanding_minor))}</p>}
        {!!row.timeline?.length && <ol>{row.timeline.map((entry, index) => <li key={index}>{entry.status} · {new Date(entry.created_at).toLocaleString()}</li>)}</ol>}
      </>}
      {row.sku && <><strong>{row.name}</strong><p>{row.sku} · {row.quantity} available · {formatLKR(row.unit_price_minor ?? 0)}</p>
        {(row.quantity ?? 0) <= (row.reorder_level ?? -1) && <p>At or below reorder level</p>}</>}
      {row.source_title && <><strong>{row.source_title}</strong><p>{row.excerpt}</p></>}
    </section>)}
    {card.totals && <section className="copilot-data"><strong>{card.period} · UTC</strong>
      <p>Received {card.totals.received} · Completed {card.totals.completed} · Currently pending {card.totals.pending}</p>
      <p>Overdue with a recorded deadline · {card.totals.overdue}</p>
      <p>Net revenue {formatLKR(Number(card.totals.revenue))} · Outstanding {formatLKR(Number(card.totals.outstanding))}</p>
      {card.totals.expenses != null && <p>Expenses {formatLKR(card.totals.expenses)} · Profit {formatLKR(card.totals.profit ?? 0)}</p>}
      <p>Low-stock parts {card.totals.low_stock}</p>
      {card.workload?.map((row, index) => <p key={index}>{row.display_name} · {row.active_jobs} active · {row.available ? 'Available' : 'Not available'}</p>)}
      {card.totals.low_stock > 0 && <p>Suggested next step · Review the low-stock list before scheduling parts-dependent work.</p>}
    </section>}
    {card.action && <section className="copilot-data">
      {card.payload && <><strong>{card.payload.brand} {card.payload.model}</strong><p>{card.payload.complaint}</p></>}
      <button className="btn primary" disabled={busy} onClick={() => resolve(card.action!, 'confirm')}>Confirm</button>
      <button className="btn secondary" disabled={busy} onClick={() => resolve(card.action!, 'cancel')}>Cancel</button>
    </section>}
    {card.repair && <p>Repair ID · {card.repair.id}</p>}
  </>
}

export default function Copilot({ api, role, onAction }: { api: Api; role: Role; onAction: () => void }) {
  const [open, setOpen] = useState(false)
  const [wide, setWide] = useState(false)
  const [dark, setDark] = useState(false)
  const [history, setHistory] = useState(false)
  const [language, setLanguage] = useState('auto')
  const [search, setSearch] = useState('')
  const [chats, setChats] = useState<Chat[]>([])
  const [selected, setSelected] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [listVersion, setListVersion] = useState(0)
  const [listening, setListening] = useState(false)
  const recognition = useRef<SpeechRecognition | undefined>(undefined)
  const stream = useRef<HTMLDivElement>(null)
  const host = window as Window & { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition }
  const Recognition = host.SpeechRecognition ?? host.webkitSpeechRecognition

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void api<Chat[]>(`${root}?q=${encodeURIComponent(search)}`, undefined, controller.signal)
        .then(setChats).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    }, 200)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [open, search, listVersion])
  useEffect(() => {
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight
  }, [messages, busy])
  useEffect(() => () => recognition.current?.abort(), [])

  async function run(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await operation() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Copilot could not complete the request.') }
    finally { setBusy(false) }
  }

  function send(request: string) {
    if (!request.trim() || busy) return
    void run(async () => {
      const id = selected || (await api<Chat>(root, {})).id
      setSelected(id)
      const result = await api<Transcript>(`${root}/${id}/messages`, { text: request, language })
      setMessages(result.messages)
      setText('')
      setListVersion((version) => version + 1)
    })
  }

  function dictation() {
    if (listening) { recognition.current?.abort(); return }
    if (!Recognition) return
    const speech = new Recognition()
    speech.lang = language === 'si' ? 'si-LK' : 'en-LK'
    speech.onresult = (event) => setText(event.results[0][0].transcript.slice(0, 1000))
    speech.onend = () => setListening(false)
    speech.onerror = () => { setError('Dictation is unavailable. You can type your message.'); setListening(false) }
    recognition.current = speech
    try { speech.start(); setListening(true) }
    catch { setError('Could not start dictation.') }
  }

  if (!open) return <button className="btn primary copilot-launch" onClick={() => setOpen(true)}><Icon name="spark" /> FixFlow Copilot</button>
  return <section className={`app copilot ${wide ? 'copilot-wide' : ''} ${dark ? 'dark' : ''}`} aria-label="FixFlow Copilot">
    <header className="copilot-header">
      <strong><Icon name="spark" /> FixFlow Copilot</strong>
      <div>
        <button onClick={() => setDark(!dark)} aria-label={dark ? 'Use light theme' : 'Use dark theme'}><Icon name={dark ? 'sun' : 'moon'} /></button>
        <button onClick={() => setWide(!wide)}>{wide ? 'Minimize' : 'Expand'}</button>
        <button onClick={() => { recognition.current?.abort(); setOpen(false) }}>Close</button>
      </div>
    </header>
    <div className="copilot-toolbar">
      <button className="btn secondary" disabled={busy} onClick={() => { setSelected(''); setMessages([]); setText(''); setError('') }}>New chat</button>
      <button className="btn secondary" onClick={() => setHistory(!history)} aria-expanded={history}>History</button>
      <label>Language <select value={language} onChange={(event) => setLanguage(event.target.value)}>
        <option value="auto">Auto</option><option value="en">English</option><option value="si">සිංහල</option><option value="singlish">Singlish</option>
      </select></label>
    </div>
    {history && <aside className="copilot-history" aria-label="Conversation history">
      <label>Search conversations<input value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
      {chats.length === 0 && <p>No conversations found.</p>}
      {chats.map((chat) => <button key={chat.id} disabled={busy} onClick={() => void run(async () => {
        const result = await api<Transcript>(`${root}/${chat.id}`)
        setSelected(chat.id); setMessages(result.messages); setHistory(false)
      })}>{chat.title}</button>)}
      {selected && <button disabled={busy} onClick={() => {
        if (!window.confirm('Delete this conversation and its messages?')) return
        void run(async () => {
          await api(`${root}/${selected}/delete`, {})
          setSelected(''); setMessages([]); setListVersion((version) => version + 1)
        })
      }}>Delete open conversation</button>}
    </aside>}
    <div className="copilot-stream" ref={stream} role="log" aria-label="Chat messages">
      {messages.length === 0 && <><p>{welcome[role]}</p>
        <div className="copilot-prompts">{prompts[role].map((prompt) => <button className="btn secondary" key={prompt} disabled={busy} onClick={() => send(prompt)}>{prompt}</button>)}</div>
      </>}
      {messages.map((message) => <article className={`copilot-message ${message.speaker}`} key={message.id}>
        <small>{message.speaker === 'user' ? 'You' : 'Copilot'}</small>
        <Reply card={message.content} busy={busy} resolve={(action, decision) => void run(async () => {
          const result = await api<Transcript>(`${root}/${selected}/action`, { id: action, decision })
          setMessages(result.messages)
          if (decision === 'confirm') onAction()
        })} />
        {message.speaker === 'assistant' && navigator.clipboard && <button onClick={() => {
          void navigator.clipboard.writeText(message.content.text).catch(() => setError('Could not copy this response.'))
        }}>Copy</button>}
      </article>)}
      {busy && <p role="status">Copilot is working…</p>}
    </div>
    {error && <p className="copilot-error" role="alert">{error}</p>}
    <form className="copilot-input" onSubmit={(event) => { event.preventDefault(); send(text) }}>
      <textarea aria-label="Message Copilot" rows={2} value={text} maxLength={1000} onChange={(event) => setText(event.target.value)} />
      {Recognition && <button type="button" className="btn secondary" onClick={dictation}>{listening ? 'Stop mic' : 'Dictate'}</button>}
      <button className="btn primary" disabled={busy || !text.trim()}>Send</button>
    </form>
  </section>
}
