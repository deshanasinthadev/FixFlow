import { randomUUID } from 'node:crypto'

export function validateIntake(input, field, error) {
  const category = field(input.category, 20)
  if (!['laptop', 'desktop', 'mobile', 'tablet', 'other'].includes(category)) throw error(400, 'Choose a device category.')
  return { category, brand: field(input.brand, 80), model: field(input.model, 100), complaint: field(input.complaint, 2000) }
}

export async function createRepair(connection, owner, fields) {
  const device = randomUUID()
  const repair = randomUUID()
  await connection.execute('INSERT INTO repair_devices (id,customer_id,category,brand,model) VALUES (?,?,?,?,?)',
    [device, owner, fields.category, fields.brand, fields.model])
  await connection.execute('INSERT INTO repair_jobs (id,device_id,complaint) VALUES (?,?,?)', [repair, device, fields.complaint])
  await connection.execute('INSERT INTO repair_events (repair_id,actor_id,status) VALUES (?,?,?)', [repair, owner, 'received'])
  await connection.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
    [owner, repair, 'Your repair request was received.'])
  return { id: repair, status: 'received' }
}
