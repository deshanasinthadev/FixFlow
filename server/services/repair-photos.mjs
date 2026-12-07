import { randomUUID } from 'node:crypto'
import { transaction } from '../config/mysql-connection.mjs'
import { closedRepairStatuses } from '../../frontend/connected/src/domain/connected-repair.ts'
import { parseUpload } from './file-uploads.mjs'
import { audit, fail } from './operations-store.mjs'

export async function repairPhotos({ db, user, path, method, readReceiptBody, receiptStorage, send, ownership, scopeValues }) {
  const match = path.match(/^\/api\/repairs\/([a-f0-9-]{36})\/photos(?:\/([a-f0-9-]{36}))?$/)
  if (!match) return false
  const [, repairId, photoId] = match
  const visible = `SELECT j.id,j.status FROM repair_jobs j JOIN repair_devices d ON d.id=j.device_id WHERE j.id=? AND ${ownership}`
  const values = [repairId, ...scopeValues]
  const [[repair]] = await db.execute(visible, values)
  if (!repair) throw fail(404, 'Repair not found.')
  if (!receiptStorage) throw fail(503, 'Device photo storage is unavailable.')

  if (method === 'GET' && !photoId) {
    const [photos] = await db.execute('SELECT id,file_name AS fileName,created_at FROM repair_photos WHERE repair_id=? ORDER BY created_at,id', [repairId])
    send(200, photos)
    return true
  }
  if (method === 'GET') {
    const [[photo]] = await db.execute('SELECT object_key,file_name,content_type FROM repair_photos WHERE repair_id=? AND id=?', [repairId, photoId])
    if (!photo) throw fail(404, 'Device photo not found.')
    const bytes = await receiptStorage.download(photo.object_key)
    send(200, { fileName: photo.file_name, contentType: photo.content_type, base64: bytes.toString('base64') })
    return true
  }
  if (method !== 'POST' || photoId) throw fail(405, 'Use GET or POST for device photos.')
  const { fileName, contentType, bytes } = parseUpload(await readReceiptBody(), ['image/png', 'image/jpeg'])
  const id = randomUUID()
  const objectKey = `repair-photos/${repairId}/${id}`
  await transaction(db, async (connection) => {
    const [[current]] = await connection.execute(visible + ' FOR UPDATE', values)
    if (!current) throw fail(404, 'Repair not found.')
    if (closedRepairStatuses.includes(current.status)) throw fail(409, 'This repair is closed for photo uploads.')
    const [[{ count }]] = await connection.execute('SELECT COUNT(*) AS count FROM repair_photos WHERE repair_id=?', [repairId])
    if (count >= 8) throw fail(409, 'This repair already has eight photos.')
    await connection.execute('INSERT INTO repair_photos (id,repair_id,object_key,file_name,content_type,actor_id) VALUES (?,?,?,?,?,?)',
      [id, repairId, objectKey, fileName, contentType, user.id])
    await audit(connection, user.id, 'attach', 'repair', repairId)
    await receiptStorage.upload(objectKey, bytes, contentType)
  })
  send(201, { id, fileName })
  return true
}
