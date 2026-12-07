import { randomUUID } from 'node:crypto'
import { transaction } from '../config/mysql-connection.mjs'
import { createRepair, validateIntake } from './repair-intake.mjs'
import { detectLanguage, deviceCategory, diagnosticPrompt, diagnosticTurn, intent, say } from './copilot-language.mjs'
import { advanceRepair } from './repair-progress.mjs'
import { connectedRepairTransitions } from '../../frontend/connected/src/domain/connected-repair.ts'
import { rankedTechnicians } from './technician-allocation.mjs'
import { financialReport } from './finance.mjs'

const json = (value) => typeof value === 'string' ? JSON.parse(value) : value
const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
const conversationPath = new RegExp(`^/api/copilot/conversations/(${uuid})(?:/(messages|delete|action))?$`)
const messages = async (db, id) => {
  const [rows] = await db.execute('SELECT id,speaker,content FROM copilot_messages WHERE conversation_id=? ORDER BY id DESC LIMIT 80', [id])
  const [pending] = await db.execute(`SELECT id FROM copilot_actions
    WHERE conversation_id=? AND outcome='pending' AND expires_at>CURRENT_TIMESTAMP(3)`, [id])
  const active = new Set(pending.map((item) => item.id))
  return rows.reverse().map((row) => {
    const content = json(row.content)
    if (content.kind === 'action' && !active.has(content.action)) return { ...row, content: { text: content.text } }
    return { ...row, content }
  })
}

export async function predictDevice(origin, device, fetcher = fetch) {
  if (!origin) return { status: 'unavailable' }
  try {
    const response = await fetcher(new URL('/predict', origin), {
      signal: AbortSignal.timeout(4000), method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: device.category, brand: device.brand, model: device.model, symptoms: device.symptoms }),
    })
    if (!response.ok) return { status: 'unavailable' }
    const { suggestion, currency, model_version: version } = await response.json()
    if (suggestion === null) return { status: 'abstained' }
    if (typeof suggestion?.fault !== 'string' || !Number.isSafeInteger(suggestion.estimated_cost_minor)
      || suggestion.estimated_cost_minor < 0 || !Number.isSafeInteger(suggestion.estimated_minutes)
      || suggestion.estimated_minutes < 1 || !Array.isArray(suggestion.recommendations)
      || !suggestion.recommendations.every((item) => typeof item === 'string') || !/^[A-Z]{3}$/.test(currency ?? '')) {
      return { status: 'unavailable' }
    }
    const observed = suggestion.observed_cost_range_minor
    const range = Array.isArray(observed) && observed.length === 2 &&
      observed.every((amount) => Number.isSafeInteger(amount) && amount >= 0) && observed[0] <= observed[1] ? observed : undefined
    return {
      status: 'suggestion', currency, version, fault: suggestion.fault.slice(0, 100),
      cost: suggestion.estimated_cost_minor, minutes: suggestion.estimated_minutes, range,
      steps: suggestion.recommendations.slice(0, 3).map((step) => step.slice(0, 1000)),
    }
  } catch {
    return { status: 'unavailable' }
  }
}

async function readCopilot(connection, request, language, role, ownership, values) {
  const activity = intent(request)
  if (activity === 'allocation') {
    if (role !== 'admin') return { text: say('forbidden', language) }
    const category = deviceCategory(request) ?? 'laptop'
    const skills = ['motherboard', 'power', 'charging', 'display', 'software', 'data recovery'].filter((skill) =>
      request.toLowerCase().includes(skill))
    const minutes = Number(request.match(/\b([1-9][0-9]{0,3})\s*(?:minutes?|mins?)\b/i)?.[1] ?? 75)
    if (minutes > 1440) return { text: 'Enter an estimate from 1 to 1440 minutes.' }
    const [selected] = await rankedTechnicians(connection, { category, skills, minutes })
    const description = minutes + '-minute ' + category + ' job' + (skills.length ? ' requiring ' + skills.join(', ') : '')
    return { kind: 'allocation', text: selected ?
      'Recommended technician for a ' + description + ': ' + selected.name + '. Projected load: ' + selected.projected + ' of ' + selected.capacity + ' minutes.' :
      'No available technician has matching skills and capacity for a ' + description + '.' }
  }
  if (activity === 'sales-rank') {
    if (role !== 'admin') return { text: say('forbidden', language) }
    const [rows] = await connection.query(`SELECT l.name AS source_title,
      CONCAT(l.sku,' · ',SUM(l.quantity-COALESCE(back.quantity,0)),' units sold') AS excerpt
      FROM operation_sale_lines l JOIN operation_sales s ON s.id=l.sale_id
      LEFT JOIN (
        SELECT r.sale_id,m.part_id,SUM(m.quantity_delta) AS quantity FROM operation_refunds r
        JOIN operation_stock_sources src ON src.source_type='refund' AND src.source_id=r.id
        JOIN inventory_movements m ON m.id=src.movement_id GROUP BY r.sale_id,m.part_id
      ) back ON back.sale_id=l.sale_id AND back.part_id=l.part_id
      WHERE s.created_at>=DATE_FORMAT(UTC_DATE(),'%Y-%m-01') AND s.created_at<UTC_DATE()+INTERVAL 1 DAY AND l.is_service=FALSE
      GROUP BY l.part_id,l.name,l.sku HAVING SUM(l.quantity-COALESCE(back.quantity,0))>0
      ORDER BY SUM(l.quantity-COALESCE(back.quantity,0)) DESC,l.name LIMIT 10`)
    return { text: 'Top-selling products this month (UTC), after stock returns.', kind: 'sales-rank', rows }
  }
  if (activity === 'technician-availability') {
    if (role !== 'admin') return { text: say('forbidden', language) }
    const [rows] = await connection.query(`SELECT a.display_name AS source_title,
      CONCAT(c.capacity_minutes-SUM(CASE WHEN j.id IS NOT NULL THEN COALESCE(latest.duration_minutes,60) ELSE 0 END),' minutes remaining') AS excerpt
      FROM accounts a JOIN technician_capacity c ON c.technician_id=a.id
      LEFT JOIN repair_jobs j ON j.technician_id=a.id AND j.status NOT IN ('completed','ready_for_collection','collected','cancelled')
      LEFT JOIN repair_assignments latest ON latest.id=(SELECT MAX(r.id) FROM repair_assignments r WHERE r.repair_id=j.id)
      WHERE a.role='technician' AND a.active=TRUE AND c.available=TRUE
      GROUP BY a.id,a.display_name,c.capacity_minutes
      HAVING c.capacity_minutes>SUM(CASE WHEN j.id IS NOT NULL THEN COALESCE(latest.duration_minutes,60) ELSE 0 END)
      ORDER BY a.display_name`)
    return { text: 'Available technicians with remaining capacity.', kind: 'technician-availability', rows }
  }
  if (activity === 'repairs' || activity === 'overdue-repairs') {
    const overdue = activity === 'overdue-repairs'
    const reference = request.match(new RegExp(uuid, 'i'))?.[0]
    const pending = /pending repairs/i.test(request)
    const similar = /similar completed repairs/i.test(request)
    const similarCategory = similar ? deviceCategory(request) : null
    const [rows] = await connection.execute(`SELECT j.id,j.status,d.brand,d.model,
      a.display_name AS technician,deadline.expected_at,(SELECT MAX(e.created_at) FROM repair_events e WHERE e.repair_id=j.id) AS latest_update,
      i.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM invoice_payments p WHERE p.invoice_id=i.id),0) AS outstanding_minor
      FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id LEFT JOIN accounts a ON a.id=j.technician_id
      LEFT JOIN repair_invoices i ON i.repair_id=j.id
      LEFT JOIN repair_deadlines deadline ON deadline.repair_id=j.id
      WHERE ${ownership}${reference ? ' AND j.id=?' : ''}${similarCategory ? ' AND d.category=?' : ''}
      ${pending ? "AND j.status IN ('received','waiting_for_approval','waiting_for_parts')" : ''}
      ${similar ? "AND j.status IN ('completed','ready_for_collection','collected')" : ''}
      ${overdue ? "AND j.status NOT IN ('completed','ready_for_collection','collected','cancelled') AND deadline.expected_at<UTC_TIMESTAMP(3)" : ''}
      ORDER BY ${overdue ? 'deadline.expected_at' : 'j.created_at DESC'} LIMIT ${pending ? 100 : 10}`,
    [...values, ...(reference ? [reference] : []), ...(similarCategory ? [similarCategory] : [])])
    const ids = rows.map((row) => row.id)
    const [events] = ids.length ? await connection.execute(`SELECT repair_id,status,created_at FROM repair_events
      WHERE repair_id IN (${ids.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 100`, ids) : [[]]
    return {
      text: overdue ? 'Overdue repairs visible to your account.' : say('repairs', language), kind: 'repairs',
      rows: rows.map(({ technician, ...row }) => ({
        ...row, ...(role !== 'customer' && { technician }),
        timeline: events.filter((event) => event.repair_id === row.id).reverse(),
      })),
    }
  }
  if (activity === 'inventory') {
    if (role === 'customer') return { text: say('forbidden', language) }
    const low = /low(?:\s+in)?[ -]stock|restock|reorder|stock adu|adu stock|තොග.*අඩු|අඩු.*තොග/i.test(request)
    const phrase = request.replace(/^(?:find (?:a )?spare part|(?:part|stock|inventory)[: ]*|do we have)\s*/i, '')
      .replace(/\s+in stock[?. ]*$/i, '').trim().slice(0, 100)
    const [rows] = await connection.execute(`SELECT p.sku,p.name,p.quantity,p.reorder_level,p.unit_price_minor
      FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
      WHERE COALESCE(d.archived,FALSE)=FALSE AND COALESCE(d.is_service,FALSE)=FALSE AND
      ${low ? 'p.quantity<=p.reorder_level ORDER BY p.quantity,p.name' :
        "LOCATE(LOWER(?),LOWER(CONCAT_WS(' ',p.sku,p.name,d.barcode)))>0 ORDER BY p.name"} LIMIT 15`, low ? [] : [phrase === request ? '' : phrase])
    return { text: say('inventory', language), kind: 'inventory', rows }
  }
  if (activity === 'report') {
    if (role === 'technician' && /workload/i.test(request) && !/business|revenue/i.test(request)) {
      const [[load]] = await connection.execute(`SELECT COUNT(*) AS active_jobs,COALESCE(SUM(COALESCE(a.duration_minutes,60)),0) AS estimated_minutes
        FROM repair_jobs j LEFT JOIN repair_assignments a
          ON a.id=(SELECT MAX(recent.id) FROM repair_assignments recent WHERE recent.repair_id=j.id)
        WHERE j.technician_id=? AND j.status NOT IN ('completed','ready_for_collection','collected','cancelled')`, values)
      const jobs = await readCopilot(connection, 'Show assigned repair jobs', language, role, ownership, values)
      return { ...jobs, text: 'Your workload is ' + load.active_jobs + ' active jobs with ' + load.estimated_minutes + ' estimated minutes.' }
    }
    if (role !== 'admin') return { text: say('forbidden', language) }
    const period = /year/i.test(request) ? 'year' : /month/i.test(request) ? 'month' : /week/i.test(request) ? 'week' : 'today'
    const financial = await financialReport(connection, period)
    const [[totals]] = await connection.execute(`SELECT
      (SELECT COUNT(*) FROM repair_jobs WHERE created_at>=?) AS received,
      (SELECT COUNT(DISTINCT repair_id) FROM repair_events WHERE status='completed' AND created_at>=?) AS completed,
      (SELECT COUNT(*) FROM repair_jobs WHERE status IN ('received','waiting_for_approval','waiting_for_parts')) AS pending,
      (SELECT COUNT(*) FROM repair_deadlines d JOIN repair_jobs j ON j.id=d.repair_id
        WHERE j.status NOT IN ('completed','ready_for_collection','collected','cancelled') AND d.expected_at<UTC_TIMESTAMP(3)) AS overdue,
      (SELECT COUNT(*) FROM inventory_parts p LEFT JOIN product_details d ON d.part_id=p.id
        WHERE p.quantity<=p.reorder_level AND COALESCE(d.is_service,FALSE)=FALSE AND COALESCE(d.archived,FALSE)=FALSE) AS low_stock`,
    [financial.from, financial.from])
    const [workload] = await connection.query(`SELECT a.display_name,COUNT(j.id) AS active_jobs,COALESCE(c.available,FALSE) AS available
      FROM accounts a LEFT JOIN repair_jobs j ON j.technician_id=a.id AND j.status NOT IN ('completed','ready_for_collection','collected','cancelled')
      LEFT JOIN technician_capacity c ON c.technician_id=a.id
      WHERE a.active=TRUE AND a.role='technician' GROUP BY a.id,a.display_name,c.available ORDER BY active_jobs DESC LIMIT 15`)
    return { text: say('report', language), kind: 'report', period, workload,
      totals: { ...totals, revenue: financial.total.revenue, outstanding: financial.outstanding,
        expenses: financial.total.expenses, profit: financial.total.profit } }
  }
  if (activity === 'knowledge') {
    const [sources] = await connection.execute(`SELECT source_title,excerpt FROM copilot_knowledge
      WHERE approved=TRUE AND MATCH(source_title,excerpt) AGAINST (? IN NATURAL LANGUAGE MODE) LIMIT 5`, [request])
    return { text: say('knowledge', language), kind: 'knowledge', rows: sources }
  }
  return { text: say('help', language) }
}

export async function handleCopilot({ db, user, url, method, readBody, field, error, send, ownership, values, mlOrigin, copilotProvider }) {
  const base = '/api/copilot/conversations'
  if (!url.pathname.startsWith('/api/copilot/')) return false
  if (url.pathname === base && method === 'GET') {
    const phrase = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
    const [rows] = await db.execute(`SELECT id,title FROM copilot_conversations
      WHERE owner_id=? AND LOCATE(LOWER(?),LOWER(title))>0 ORDER BY updated_at DESC LIMIT 50`, [user.id, phrase])
    send(200, rows)
    return true
  }
  if (url.pathname === base && method === 'POST') {
    const input = await readBody()
    const id = randomUUID()
    await transaction(db, async (connection) => {
      await connection.execute('SELECT id FROM accounts WHERE id=? FOR UPDATE', [user.id])
      const [[row]] = await connection.execute('SELECT COUNT(*) AS total FROM copilot_conversations WHERE owner_id=?', [user.id])
      if (row.total >= 50) throw error(409, 'Delete an old conversation before starting another.')
      await connection.execute('INSERT INTO copilot_conversations (id,owner_id,title) VALUES (?,?,?)',
        [id, user.id, input.title ? field(input.title, 100) : 'New conversation'])
    })
    send(201, { id })
    return true
  }

  const match = url.pathname.match(conversationPath)
  if (!match) throw error(404, 'Copilot endpoint not found.')
  const [, id, operation] = match
  if (method === 'GET' && !operation) {
    const [[chat]] = await db.execute('SELECT id,title FROM copilot_conversations WHERE id=? AND owner_id=?', [id, user.id])
    if (!chat) throw error(404, 'Conversation not found.')
    send(200, { ...chat, messages: await messages(db, id) })
    return true
  }
  if (method !== 'POST' || !['messages', 'delete', 'action'].includes(operation)) throw error(404, 'Copilot endpoint not found.')
  const input = await readBody()
  const result = await transaction(db, async (connection) => {
    // Serialize this owner's turns and action resolutions, including across tabs.
    const [[actor]] = await connection.execute('SELECT id,role FROM accounts WHERE id=? AND active=TRUE FOR UPDATE', [user.id])
    if (!actor || actor.role !== user.role) throw error(403, 'Sign in again to continue.')
    const [[chat]] = await connection.execute('SELECT title,context FROM copilot_conversations WHERE id=? AND owner_id=? FOR UPDATE', [id, user.id])
    if (!chat) throw error(404, 'Conversation not found.')
    if (operation === 'delete') {
      await connection.execute('DELETE FROM copilot_conversations WHERE id=? AND owner_id=?', [id, user.id])
      return { deleted: true }
    }
    const add = (speaker, content) => connection.execute('INSERT INTO copilot_messages (conversation_id,speaker,content) VALUES (?,?,?)',
      [id, speaker, JSON.stringify(content)])
    const prepare = async (kind, fields) => {
      await connection.execute("UPDATE copilot_actions SET outcome='cancelled' WHERE conversation_id=? AND outcome='pending'", [id])
      const action = randomUUID()
      await connection.execute('INSERT INTO copilot_actions (id,conversation_id,kind,payload,expires_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP(3)+INTERVAL 10 MINUTE)',
        [action, id, kind, JSON.stringify(fields)])
      return action
    }
    if (operation === 'action') {
      if (!['confirm', 'cancel'].includes(input.decision)) throw error(400, 'Choose confirm or cancel.')
      const [[action]] = await connection.execute(`SELECT id,kind,payload FROM copilot_actions
        WHERE id=? AND conversation_id=? AND outcome='pending' AND expires_at>CURRENT_TIMESTAMP(3) FOR UPDATE`, [field(input.id, 36), id])
      if (!action || !['intake', 'status', 'review'].includes(action.kind)) throw error(409, 'This action is unavailable or has already been resolved.')
      if ((action.kind === 'intake') !== (user.role === 'customer')) throw error(403, 'This account cannot use that action.')
      const fields = json(action.payload)
      let result = null
      if (input.decision === 'confirm') {
        if (action.kind === 'intake') result = await createRepair(connection, user.id, validateIntake(fields, field, error))
        else if (action.kind === 'status') result = await advanceRepair(connection, { ...fields, actor: user, ownership, values, error })
        else {
          const [[job]] = await connection.execute(`SELECT j.id,j.status FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
            WHERE j.id=? AND ${ownership} FOR UPDATE`, [fields.repair, ...values])
          if (!job) throw error(404, 'Repair not found.')
          await connection.execute('INSERT INTO diagnosis_reviews (repair_id,reviewer_id,fault,notes) VALUES (?,?,?,?)',
            [job.id, user.id, field(fields.fault, 100), field(fields.notes, 750)])
          result = { id: job.id, status: job.status }
        }
      }
      await connection.execute('UPDATE copilot_actions SET outcome=? WHERE id=?', [result ? 'confirmed' : 'cancelled', action.id])
      const confirmation = { intake: 'Repair request submitted.', status: 'Repair updated.', review: 'Diagnostic review recorded.' }
      await add('assistant', result ? { text: confirmation[action.kind], kind: 'submitted', repair: result } : { text: 'Action cancelled.' })
      return { messages: await messages(connection, id) }
    }
    const [[recent]] = await connection.execute(`SELECT COUNT(*) AS total FROM copilot_messages m JOIN copilot_conversations c
      ON c.id=m.conversation_id WHERE c.owner_id=? AND m.speaker='user' AND m.created_at>=CURRENT_TIMESTAMP(3)-INTERVAL 1 MINUTE`, [user.id])
    const [[count]] = await connection.execute('SELECT COUNT(*) AS total FROM copilot_messages WHERE conversation_id=?', [id])
    if (recent.total >= 12) throw error(429, 'Please wait before sending another message.')
    if (count.total >= 150) throw error(409, 'Start a new conversation to continue.')
    const request = field(input.text, 1000)
    const context = json(chat.context) ?? {}
    const detected = detectLanguage(request)
    const language = ['en', 'si', 'singlish'].includes(input.language) ? input.language : detected === 'en' ? context.language ?? 'en' : detected
    const activity = intent(request)
    let next = context
    let reply
    const statusMatch = request.match(new RegExp(`^update status (${uuid}) (diagnosing|repairing|testing|completed|waiting_for_approval|waiting_for_parts|ready_for_collection|collected)$`, 'i'))
    const reviewMatch = request.match(new RegExp(`^add diagnosis (${uuid})\\s*\\|\\s*([^|]+)\\|\\s*([\\s\\S]+)$`, 'i'))
    if (reviewMatch) {
      if (user.role === 'customer') reply = { text: say('forbidden', language) }
      else {
        const [, repair, rawFault, rawNotes] = reviewMatch
        const [[job]] = await connection.execute(`SELECT j.id FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
          WHERE j.id=? AND ${ownership}`, [repair, ...values])
        if (!job) throw error(404, 'Repair not found.')
        const fault = field(rawFault, 100)
        const notes = field(rawNotes, 750)
        const action = await prepare('review', { repair, fault, notes })
        reply = { text: `Confirm diagnostic review for ${repair}: ${fault}\n${notes}`, kind: 'action', action }
      }
    } else if (statusMatch) {
      if (user.role === 'customer') reply = { text: say('forbidden', language) }
      else {
        const [, repair, requestedStatus] = statusMatch
        const [[job]] = await connection.execute(`SELECT j.status FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
          WHERE j.id=? AND ${ownership}`, [repair, ...values])
        if (!job) throw error(404, 'Repair not found.')
        const status = requestedStatus.toLowerCase()
        if (!connectedRepairTransitions[job.status]?.includes(status)) throw error(409, 'Choose the next repair stage.')
        const action = await prepare('status', { repair, status })
        reply = { text: `Confirm moving repair ${repair} to ${status}.`, kind: 'action', action }
      }
    } else if (activity === 'intake' && user.role !== 'customer') reply = { text: say('forbidden', language) }
    else if (activity === 'estimate' && context.step) reply = { text: diagnosticPrompt(context, language) }
    else if (activity === 'estimate' && context.lastDiagnosis) {
      const { device, prediction } = context.lastDiagnosis
      const key = prediction.status === 'suggestion' ? 'suggestion' : prediction.status === 'abstained' ? 'abstain' : 'unavailable'
      reply = { text: say(key, language), kind: 'diagnosis', device, prediction }
    }
    else if (context.step || ['intake', 'diagnose', 'estimate'].includes(activity)) {
      const turn = diagnosticTurn(context.step ? context : {}, request, language, activity === 'estimate' ? 'diagnose' : activity)
      next = turn.context
      if (!turn.complete) reply = { text: turn.text }
      else if (next.mode === 'intake') {
        const payload = validateIntake({ ...next, complaint: next.symptoms }, field, error)
        const action = await prepare('intake', payload)
        reply = { text: say('draft', language), kind: 'action', action, payload }
      } else {
        const prediction = await predictDevice(mlOrigin, next)
        const key = prediction.status === 'suggestion' ? 'suggestion' : prediction.status === 'abstained' ? 'abstain' : 'unavailable'
        const { category, brand, model, symptoms } = next
        const device = { category, brand, model, symptoms }
        if (prediction.status !== 'unavailable') next = { ...next, lastDiagnosis: { device, prediction } }
        reply = { text: say(key, language), kind: 'diagnosis', device, prediction }
      }
    } else if (copilotProvider && /^general guidance:\s*\S/i.test(request)) {
      const answer = await copilotProvider(request.slice(request.indexOf(':') + 1).trim(), language)
      reply = answer ? { text: answer, kind: 'provider' } : { text: say('unavailable', language) }
    } else reply = await readCopilot(connection, request, language, user.role, ownership, values)
    await add('user', { text: request })
    const live = ['repairs', 'inventory', 'report', 'knowledge', 'allocation', 'sales-rank', 'technician-availability'].includes(reply.kind)
    await add('assistant', live ? { text: reply.kind === 'allocation' ? 'Ask again to refresh the technician recommendation.' : reply.text } : reply)
    await connection.execute('UPDATE copilot_conversations SET context=?,title=?,updated_at=CURRENT_TIMESTAMP(3) WHERE id=?',
      [JSON.stringify({ ...next, language }), chat.title === 'New conversation' ? Array.from(request).slice(0, 95).join('') : chat.title, id])
    const transcript = await messages(connection, id)
    if (live) transcript.at(-1).content = reply
    return { messages: transcript }
  })
  send(200, result)
  return true
}
