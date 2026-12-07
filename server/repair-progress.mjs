export const stages = ['received', 'diagnosing', 'repairing', 'testing', 'completed']

export async function advanceRepair(connection, { repair, status, actor, ownership, values, error }) {
  if (actor.role === 'customer') throw error(403, 'Staff account required.')
  if (!stages.includes(status)) throw error(400, 'Unknown repair status.')
  const [[job]] = await connection.execute(`SELECT j.status,d.customer_id FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id
    WHERE j.id=? AND ${ownership} FOR UPDATE`, [repair, ...values])
  if (!job) throw error(404, 'Repair not found.')
  if (stages[stages.indexOf(job.status) + 1] !== status) throw error(409, 'Choose the next repair stage.')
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
