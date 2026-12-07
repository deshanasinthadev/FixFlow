import { downloadBlob } from '../lib/download'
import type { ConnectedApi } from './connected-data'

export async function uploadFile(api: ConnectedApi, path: string, file: File) {
  if (file.size > 2 * 1024 * 1024) throw new Error('Files must be at most 2 MB.')
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(new Error('Could not read the file.'))
    reader.readAsDataURL(file)
  })
  await api(path, { fileName: file.name, contentType: file.type, base64 })
}

export async function downloadFile(api: ConnectedApi, path: string) {
  const file = await api<{ fileName: string; contentType: string; base64: string }>(path)
  const bytes = Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0))
  downloadBlob(file.fileName, new Blob([bytes], { type: file.contentType }))
}

export function expenseReceipts(api: ConnectedApi) {
  return {
    upload: (id: string, file: File) => uploadFile(api, '/api/expenses/' + id + '/receipt', file),
    download: (path: string) => downloadFile(api, path),
  }
}
