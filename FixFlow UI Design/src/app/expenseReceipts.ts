import { downloadBlob } from '../lib/download'
import type { ConnectedApi } from './connected-data'

export function expenseReceipts(api: ConnectedApi) {
  return {
    async upload(id: string, file: File) {
      if (file.size > 2 * 1024 * 1024) throw new Error('Receipts must be at most 2 MB.')
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = () => reject(new Error('Could not read the receipt.'))
        reader.readAsDataURL(file)
      })
      await api('/api/expenses/' + id + '/receipt', { fileName: file.name, contentType: file.type, base64 })
    },
    async download(path: string) {
      const receipt = await api<{ fileName: string; contentType: string; base64: string }>(path)
      const bytes = Uint8Array.from(atob(receipt.base64), (char) => char.charCodeAt(0))
      downloadBlob(receipt.fileName, new Blob([bytes], { type: receipt.contentType }))
    },
  }
}
