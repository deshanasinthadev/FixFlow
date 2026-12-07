import { randomUUID } from 'node:crypto'

export function validateIntake(input, field, error) {
  if (input.deviceId) {
    const deviceId = field(input.deviceId, 36)
    if (!/^[a-f0-9-]{36}$/.test(deviceId)) throw error(400, 'Choose a registered device.')
    return { deviceId, complaint: field(input.complaint, 2000) }
  }
  const category = field(input.category, 20)
  if (!['laptop', 'desktop', 'mobile', 'tablet', 'other'].includes(category)) throw error(400, 'Choose a device category.')
  return { category, brand: field(input.brand, 80), model: field(input.model, 100), complaint: field(input.complaint, 2000) }
}

export async function createRepair(connection, owner, fields) {
  // The caller's transaction keeps the device, repair and first timeline event together.
  const device = fields.deviceId ?? randomUUID()
  const repair = randomUUID()
  if (fields.deviceId) {
    const [[registered]] = await connection.execute('SELECT id FROM repair_devices WHERE id=? AND customer_id=?', [device, owner])
    if (!registered) throw Object.assign(new Error('Registered device not found.'), { status: 404 })
  } else {
    await connection.execute('INSERT INTO repair_devices (id,customer_id,category,brand,model) VALUES (?,?,?,?,?)',
      [device, owner, fields.category, fields.brand, fields.model])
  }
  await connection.execute('INSERT INTO repair_jobs (id,device_id,complaint) VALUES (?,?,?)', [repair, device, fields.complaint])
  await connection.execute('INSERT INTO repair_events (repair_id,actor_id,status) VALUES (?,?,?)', [repair, owner, 'received'])
  await connection.execute('INSERT INTO customer_notifications (recipient_id,repair_id,message) VALUES (?,?,?)',
    [owner, repair, 'Your repair request was received.'])
  return { id: repair, status: 'received' }
}
