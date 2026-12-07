import { randomUUID } from 'node:crypto'
import { fail } from './operations-store.mjs'

const maxBytes = 2 * 1024 * 1024
export const maxReceiptBody = Math.ceil(maxBytes / 3) * 4 + 1024
const signatures = {
  'application/pdf': Buffer.from('%PDF-'),
  'image/png': Buffer.from('89504e470d0a1a0a', 'hex'),
  'image/jpeg': Buffer.from('ffd8ff', 'hex'),
}

function parseReceipt({ fileName, contentType, base64 }) {
  if (typeof fileName !== 'string' || !fileName.trim() || fileName.length > 120) {
    throw fail(400, 'Use a receipt filename of up to 120 characters.')
  }
  if (typeof base64 !== 'string' || base64.length > Math.ceil(maxBytes / 3) * 4) {
    throw fail(413, 'Receipts must be at most 2 MB.')
  }
  const bytes = Buffer.from(base64, 'base64')
  const signature = typeof contentType === 'string' && Object.hasOwn(signatures, contentType) ? signatures[contentType] : null
  if (bytes.length > maxBytes) throw fail(413, 'Receipts must be at most 2 MB.')
  if (!signature || !bytes.subarray(0, signature.length).equals(signature) || bytes.toString('base64') !== base64) {
    throw fail(415, 'Choose a PDF, PNG or JPEG receipt.')
  }
  return { fileName: fileName.replace(/[/\\\x00-\x1f\x7f]/g, '_').trim(), contentType, bytes }
}

export async function expenseReceipts({ db, user, path, method, readReceiptBody, send, receiptStorage }) {
  const expenseId = path.match(/^\/api\/expenses\/([a-f0-9-]{36})\/receipt$/)?.[1]
  if (!expenseId) return false
  if (user.role !== 'admin') throw fail(403, 'Administrator account required.')
  if (!receiptStorage) throw fail(503, 'Receipt storage is unavailable.')

  const [[receipt]] = await db.execute(
    'SELECT object_key, file_name, content_type FROM operation_expense_receipts WHERE expense_id=?', [expenseId],
  )
  if (method === 'GET') {
    if (!receipt) throw fail(404, 'Receipt not found.')
    const bytes = await receiptStorage.download(receipt.object_key)
    send(200, { fileName: receipt.file_name, contentType: receipt.content_type, base64: bytes.toString('base64') })
    return true
  }
  if (method !== 'POST') throw fail(405, 'Use GET or POST for a receipt.')
  if (receipt) throw fail(409, 'This expense already has a receipt.')
  const [[expense]] = await db.execute('SELECT reversal_of FROM operation_expenses WHERE id=?', [expenseId])
  if (!expense) throw fail(404, 'Expense not found.')
  if (expense.reversal_of) throw fail(409, 'Attach the receipt to the original expense.')

  const { bytes, fileName, contentType } = parseReceipt(await readReceiptBody())
  const objectKey = 'expense-receipts/' + expenseId + '/' + randomUUID()
  await receiptStorage.upload(objectKey, bytes, contentType)
  try {
    await db.execute(
      'INSERT INTO operation_expense_receipts (expense_id, object_key, file_name, content_type, actor_id) VALUES (?, ?, ?, ?, ?)',
      [expenseId, objectKey, fileName, contentType, user.id],
    )
  } catch (error) {
    // A competing request may have attached its own receipt. Remove only this request's object.
    if (error.code === 'ER_DUP_ENTRY') {
      await receiptStorage.remove(objectKey).catch(() => console.error('Receipt cleanup failed', objectKey))
      throw fail(409, 'This expense already has a receipt.')
    }
    // Keep the object if the database connection drops before confirming the insert.
    console.error('Could not confirm receipt metadata', objectKey)
    throw error
  }
  send(201, { fileName, contentType })
  return true
}
