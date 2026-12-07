export const stages = ['received', 'diagnosing', 'repairing', 'testing', 'completed']
export const terminalRepairs = ['completed', 'collected', 'cancelled']

export async function advanceRepair(connection, { repair, status, actor, ownership, values, error }) {
  if (actor.role === 'customer') throw error(403, 'Staff account required.')
  if (![...stages,'collected','cancelled'].includes(status)) throw error(400, 'Unknown repair status.')
  const [[job]] = await connection.execute(`SELECT j.status,d.customer_id FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
    WHERE j.id=? AND ${ownership} FOR UPDATE`, [repair, ...values])
  if (!job) throw error(404, 'Repair not found.')
  if (status === 'cancelled') {
    if (actor.role !== 'admin') throw error(403, 'Administrator account required.')
    if (terminalRepairs.includes(job.status)) throw error(409, 'This repair is already closed.')
    const [[usage]] = await connection.execute('SELECT COUNT(*) AS count FROM inventory_movements WHERE repair_id=?', [repair])
    if (usage.count) throw error(409, 'A repair with fitted parts requires a stock review before cancellation.')
  } else {
    const next = job.status === 'completed' ? 'collected' : stages.indexOf(job.status) >= 0 ? stages[stages.indexOf(job.status) + 1] : null
    if (next !== status) throw error(409, 'Choose the next repair stage.')
  }
  if (status === 'completed') {
    const [[check]] = await connection.execute('SELECT passed FROM repair_checks WHERE repair_id=? ORDER BY id DESC LIMIT 1', [repair])
    if (!check?.passed) throw error(409, 'Record a passing quality check before completion.')
  }
  await connection.execute('UPDATE repair_jobs SET status=? WHERE id=?', [status, repair])
  await connection.execute('INSERT INTO repair_events (repair_id,actor_id,status) VALUES (?,?,?)', [repair, actor.id, status])
  await connection.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
    [job.customer_id, repair, `Repair status updated to ${status}.`])
  return { id: repair, status }
}
