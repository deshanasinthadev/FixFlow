import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { hashPassword } from '../../server/authentication/jwt-and-passwords.mjs'
import { computeDocument } from '../../frontend/connected/src/domain/calculations.ts'
import { cases, customers, parts, supplementalKnowledge, technicians } from './demo-catalog.mjs'
import { demoPassword } from '../../server/demo-environment.mjs'
import { moveStock } from '../../server/services/operations-store.mjs'

export const id = (group, index) => 'dec0f100-' + String(group).padStart(4, '0') + '-4000-8000-' + String(index + 1).padStart(12, '0')
const stages = ['received', 'diagnosing', 'repairing', 'testing', 'completed']
const admin = (index = 0) => id(1, index)
const technician = (index) => id(2, index)
const customer = (index) => id(3, index)
const sku = (index) => 'DEMO-' + parts[index][0]
const minutes = 60_000
const days = 24 * 60 * minutes

export const columns = {
  accounts: 'id,email,display_name,password_hash,role',
  technician_capacity: 'technician_id,available,specializations,skills,capacity_minutes',
  repair_devices: 'id,customer_id,category,brand,model',
  repair_jobs: 'id,device_id,technician_id,complaint,status,created_at',
  repair_events: 'repair_id,actor_id,status,created_at',
  repair_assignments: 'repair_id,technician_id,actor_id,duration_minutes,reason,created_at',
  diagnostic_suggestions: 'id,repair_id,actor_id,result,created_at',
  diagnosis_reviews: 'repair_id,reviewer_id,fault,notes,created_at',
  repair_deadlines: 'repair_id,expected_at,actor_id,updated_at',
  repair_checks: 'repair_id,actor_id,passed,notes,created_at',
  customer_notifications: 'recipient_id,repair_id,message,created_at,read_at',
  support_messages: 'repair_id,sender_id,message,created_at',
  support_message_reads: 'user_id,message_id',
  inventory_parts: 'id,sku,name,unit_price_minor,quantity,reorder_level',
  inventory_movements: 'part_id,actor_id,repair_id,quantity_delta,unit_price_minor,created_at',
  repair_invoices: 'repair_id,actor_id,labour_minor,parts_minor,discount_minor,total_minor,created_at',
  invoice_payments: 'invoice_id,actor_id,amount_minor,method,reference,created_at',
  copilot_knowledge: 'id,source_title,category,excerpt,approved',
  copilot_conversations: 'id,owner_id,title,updated_at',
  copilot_messages: 'conversation_id,speaker,content,created_at',
  copilot_actions: 'id,conversation_id,kind,payload,outcome,expires_at',
}

export function insert(db, table, values) {
  const placeholders = values.map(() => '?').join(',')
  return db.execute('INSERT INTO ' + table + ' (' + columns[table] + ') VALUES (' + placeholders + ')', values)
}

export function scenario(index) {
  const [category, brand, model, fault, symptoms, recommendation, labour, duration, staff, part] = cases[index % cases.length]
  const variation = Math.floor(index / cases.length)
  return {
    category, brand, model, fault, symptoms: symptoms[variation % symptoms.length], recommendation,
    labour: (labour + (variation % 4) * 350) * 100,
    duration: duration + ((variation % 4) - 1) * 10, staff, part,
  }
}

function repairPlan(now) {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const elapsed = now.valueOf() - midnight
  const devices = Array.from({ length: 61 }, (_, index) => {
    const { category, brand, model } = scenario(index)
    return { id: id(4, index), owner: customer(index % customers.length), category, brand, model }
  })
  devices.push({ id: id(4, 61), owner: customer(0), category: 'laptop', brand: 'Dell', model: 'Inspiron 15 (live intake)' })
  const repairs = Array.from({ length: 70 }, (_, index) => {
    const deviceIndex = index < 61 ? index : index - cases.length
    const sample = scenario(index)
    const stage = index < 35 ? 4 : index < 55 ? 1 + index % 3 : 0
    const age = index < 3 ? 0 : index < 35 ? (index - 2) * 3 : index < 55 ? (index - 35) % 10 : (index - 55) % 8
    const last = age === 0 ? midnight + Math.floor(elapsed * (0.35 + (index % 3) * 0.1)) :
      midnight - age * days + (4 * 60 + index * 37 % 540) * minutes
    const span = sample.duration * minutes
    const start = last - span
    const created = new Date(stage ? start : last)
    const eventTime = (step) => step === 0 ? created : new Date(start + Math.round(span * step / stage))
    const labour = sample.labour
    const partsCost = sample.part === null ? 0 : parts[sample.part][2] * 100
    const discount = index % 6 === 0 ? 50000 : index % 6 === 1 ? 25000 : 0
    const total = computeDocument({ labourCost: labour, partsCost, discount }, false).total
    return {
      ...sample, device: devices[deviceIndex], id: id(5, index), index, stage, created, eventTime,
      assigned: stage ? technician(sample.staff) : null, partsCost, discount, total,
      last: new Date(last),
    }
  })
  return { repairs, devices, now }
}

function trainModel(repairs, artifacts) {
  const training = Array.from({ length: cases.length * 6 }, (_, index) => {
    const sample = scenario(index)
    const actual = index < 35 ? repairs[index] : sample
    return {
      repair_id: 'synthetic-' + (index + 1), category: sample.category, brand: sample.brand,
      model: sample.model, symptoms: sample.symptoms, fault: sample.fault, recommendation: sample.recommendation,
      cost_minor: actual.total ?? sample.labour + (sample.part === null ? 0 : parts[sample.part][2] * 100),
      minutes: actual.duration,
    }
  })
  const jobs = repairs.filter((repair) => repair.stage > 0).map(({ category, brand, model, symptoms }) => ({ category, brand, model, symptoms }))
  return new Promise((resolve, reject) => {
    const script = fileURLToPath(new URL('../../ai/train_demo_model.py', import.meta.url))
    const child = spawn(process.env.FIXFLOW_DEMO_PYTHON || (process.platform === 'win32' ? 'py' : 'python3'), ['-B', script],
      { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, signal: AbortSignal.timeout(30_000) })
    let output = ''
    let diagnostics = ''
    child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk })
    child.stderr.setEncoding('utf8').on('data', (chunk) => { diagnostics += chunk })
    child.once('error', reject)
    child.stdin.on('error', reject)
    child.once('close', async (code) => {
      if (code) return reject(new Error('Demo model training failed. ' + diagnostics.trim()))
      try {
        const { results, model_version, model } = JSON.parse(output)
        if (results.length !== jobs.length || results.some((result) => !result.suggestion)) throw new Error('The demo model did not produce all expected suggestions.')
        await mkdir(artifacts, { recursive: true })
        await writeFile(new URL('demo-model.json', artifacts), JSON.stringify(model), 'utf8')
        resolve({ results, model_version, evaluation: model.evaluation })
      } catch (error) { reject(error) }
    })
    child.stdin.end(JSON.stringify({ training, jobs }))
  })
}

export async function prepareDemo(now = new Date(), artifacts = new URL('../../ai/artifacts/', import.meta.url)) {
  const plan = repairPlan(now)
  return { ...plan, ...await trainModel(plan.repairs, artifacts) }
}

async function seedAccounts(db) {
  const roles = {
    admin: ['Malini Wickremaratne', 'Ruwan Pathirana'],
    technician: technicians.map(([name]) => name),
    customer: customers.map(([name]) => name),
  }
  const ids = { admin, technician, customer }
  for (const [role, names] of Object.entries(roles)) {
    const hashes = await Promise.all(names.map(() => hashPassword(demoPassword)))
    for (const [index, name] of names.entries()) {
      const email = role + (index ? '-' + String(index + 1).padStart(2, '0') : '') + '@fixflow.demo'
      await insert(db, 'accounts', [ids[role](index), email, name, hashes[index], role])
    }
  }
  for (const [index, [, categories, skills, available, capacity]] of technicians.entries()) {
    await insert(db, 'technician_capacity', [technician(index), available, JSON.stringify(categories), JSON.stringify(skills), capacity])
  }
}

async function seedInventory(db, { repairs, now }) {
  for (const [index, [, name, rupees]] of parts.entries()) {
    const use = repairs.filter((job) => job.stage >= 2 && job.part === index).length
    const final = use && index > 0 && index % 3 === 0 ? 0 : index % 5 === 0 && index > 0 ? 2 : 8 + index * 7 % 22
    const reorder = 3 + index % 5
    const stocked = final + use
    const firstDelivery = Math.floor(stocked / 2)
    const partId = id(6, index)
    const price = rupees * 100
    await insert(db, 'inventory_parts', [partId, sku(index), name, price, final, reorder])
    await insert(db, 'inventory_movements', [partId, admin(), null, firstDelivery, price, new Date(now - (121 + index % 8) * days)])
    await insert(db, 'inventory_movements', [partId, admin(1), null, stocked - firstDelivery, price, new Date(now - (110 + index % 7) * days)])
  }
}

async function seedChat(db, job) {
  const { id: repair, device, assigned, index, stage, eventTime } = job
  const [, town] = customers[index % customers.length]
  const thread = [
    [device.owner, 'I am coming from ' + town + '. Could you confirm that you received my ' + device.brand + ' device?'],
    [admin(), 'We have checked it in. I will share the estimate after the bench inspection.'],
    [assigned, 'The inspection points to ' + job.fault.toLowerCase() + '. The estimated total is LKR ' + (job.total / 100).toLocaleString('en-LK') + '.'],
    [device.owner, 'The estimate is approved. Please proceed and let me know when testing is finished.'],
    [assigned, stage === 4 ? 'The repair passed its quality check. The device is ready for collection.' : 'The repair is in progress. I will update you after testing.'],
    [device.owner, 'Thank you. Can I collect it on Saturday morning?'],
    [admin(1), stage === 4 ? 'Yes, bring your repair reference to the counter. Your invoice is in the portal.' : 'Please wait for the completion notice before arranging collection.'],
  ]
  for (const [step, [sender, message]] of thread.entries()) {
    const at = eventTime(Math.min(stage, Math.ceil(step / 2)))
    const [{ insertId }] = await insert(db, 'support_messages', [repair, sender, message, at])
    if (step < 4) await insert(db, 'support_message_reads', [sender === device.owner ? assigned : device.owner, insertId])
  }
}

export async function seedRepair(db, job, result, now) {
  const { id: repair, device, assigned, index, stage, eventTime, total } = job
  const actor = admin(index % 2)
  await insert(db, 'repair_jobs', [repair, device.id, assigned, job.symptoms, job.closingStatus ?? stages[stage], job.created])
  for (let step = 0; step <= stage; step++) {
    const time = eventTime(step)
    await insert(db, 'repair_events', [repair, step === 0 ? device.owner : assigned, stages[step], time])
    await insert(db, 'customer_notifications', [device.owner, repair,
      step === 0 ? 'Your repair request was received.' : 'Repair status updated to ' + stages[step] + '.',
      time, (index + step) % 4 === 0 ? null : time])
  }
  if (job.closingStatus) {
    await insert(db, 'repair_events', [repair, actor, job.closingStatus, job.last])
    await insert(db, 'customer_notifications', [device.owner, repair, 'Repair status updated to ' + job.closingStatus + '.', job.last, null])
  }
  if (assigned) {
    await insert(db, 'repair_assignments', [repair, assigned, actor, job.duration, 'Demo bench assignment based on device and fault specialization.', job.created])
    await insert(db, 'diagnostic_suggestions', [id(7, index), repair, assigned, JSON.stringify(result), eventTime(1)])
    const due = stage === 4 ? new Date(job.last.valueOf() + days) : new Date(now.valueOf() + (index % 5 - 1) * days + 4 * 60 * minutes)
    await insert(db, 'repair_deadlines', [repair, due, actor, job.created])
  }
  if (job.stockPart) {
    await moveStock(db, { partId: job.stockPart, actor: assigned, delta: -1, source: 'repair', sourceId: repair, repair, at: eventTime(2) })
  } else if (stage >= 2 && job.part !== null) {
    await insert(db, 'inventory_movements', [id(6, job.part), assigned, repair, -1, job.partsCost, eventTime(2)])
  }
  if (stage >= 3) {
    if (index % 9 === 0) await insert(db, 'repair_checks', [repair, assigned, false, 'Initial verification reproduced the fault; recheck requested.', eventTime(3)])
    await insert(db, 'repair_checks', [repair, assigned, true, 'Functional verification and repeat start-up passed.', eventTime(3)])
  }
  if (stage === 4) {
    await insert(db, 'diagnosis_reviews', [repair, assigned, job.fault,
      job.recommendation + ' Confirmed at the bench. Actual duration ' + job.duration + ' min; final invoice LKR ' + (total / 100) + '.', job.last])
    const [{ insertId }] = await insert(db, 'repair_invoices', [repair, actor, job.labour, job.partsCost, job.discount, total, job.last])
    await insert(db, 'customer_notifications', [device.owner, repair, 'Your repair invoice is available.', job.last, index % 3 === 0 ? null : job.last])
    if (index < 30 || job.paymentFraction > 0) {
      const methods = ['cash', 'card', 'bank_transfer', 'other']
      const first = Math.floor(total * (job.paymentFraction ?? (index < 20 && index % 3 === 0 ? 0.4 : index < 20 ? 1 : 0.35)))
      const record = (amount, indexInInvoice) => insert(db, 'invoice_payments',
        [insertId, actor, amount, methods[(index + indexInInvoice) % methods.length],
          'SIM-' + (index + 1) + '-' + (indexInInvoice + 1), job.last])
      await record(first, 0)
      if (index < 20 && first < total) await record(total - first, 1)
    }
  }
  if (index < 15 || (index >= 35 && index < 40)) await seedChat(db, job)
}

async function seedCopilot(db, { repairs, now }) {
  const knowledge = cases.map(([category, brand, model, fault, , recommendation]) =>
    [category, fault + ' on ' + brand + ' ' + model, recommendation])
  for (const [index, [category, title, excerpt]] of [...knowledge, ...supplementalKnowledge].entries()) {
    await insert(db, 'copilot_knowledge', [id(8, index), title, category, excerpt, true])
  }
  const owners = [admin(), technician(0), customer(0), admin(1), ...technicians.slice(1).map((_, i) => technician(i + 1)),
    ...customers.slice(1, 10).map((_, i) => customer(i + 1))]
  for (const [index, owner] of owners.entries()) {
    const job = repairs.find((repair) => repair.device.owner === owner || repair.assigned === owner) ?? repairs[index]
    const conversation = id(9, index)
    const time = new Date(now.valueOf() - (index + 1) * days)
    const isAdmin = owner === admin() || owner === admin(1)
    const title = isAdmin ? 'Demo shift handover' : 'Demo history · ' + job.device.brand + ' ' + job.device.model
    const question = isAdmin ? 'Show business revenue' : 'Track repair status ' + job.id
    await insert(db, 'copilot_conversations', [conversation, owner, title, time])
    await insert(db, 'copilot_messages', [conversation, 'user', JSON.stringify({ text: question }), time])
    await insert(db, 'copilot_messages', [conversation, 'assistant', JSON.stringify({
      text: isAdmin ? 'Synthetic sample conversation. Ask again to see current receipts and technician workload.' :
        'Synthetic sample conversation. Ask again for the current status of ' + job.device.brand + ' ' + job.device.model + '.',
    }), time])
    if (index < 3) {
      const draft = id(10, index)
      const kind = index === 0 ? 'status' : index === 1 ? 'review' : 'intake'
      const payload = index === 2 ? { category: 'laptop', brand: 'Dell', model: 'Inspiron 15', complaint: 'Intermittent power' } :
        index === 1 ? { repair: job.id, fault: job.fault, notes: job.recommendation } : { repair: repairs[36].id, status: 'testing' }
      await insert(db, 'copilot_actions', [draft, conversation, kind, JSON.stringify(payload), 'cancelled', new Date(time.valueOf() + 10 * minutes)])
      await insert(db, 'copilot_messages', [conversation, 'assistant',
        JSON.stringify({ text: 'Synthetic sample action cancelled during rehearsal.', kind: 'action', action: draft }), time])
    }
  }
}

export async function writeDemo(db, plan) {
  await seedAccounts(db)
  for (const device of plan.devices) await insert(db, 'repair_devices', [device.id, device.owner, device.category, device.brand, device.model])
  await seedInventory(db, plan)
  for (const job of plan.repairs) await seedRepair(db, job, plan.results[job.index], plan.now)
  await seedCopilot(db, plan)
}
