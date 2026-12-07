import { useEffect, useState } from 'react'
import type { ConnectedApi } from './connected-data'
import { downloadFile, uploadFile } from './expenseReceipts'

type Photo = { id: string; fileName: string }

export default function RepairPhotos({ api, repairId, enabled, closed }: {
  api: ConnectedApi; repairId: string; enabled: boolean; closed: boolean
}) {
  const path = '/api/repairs/' + repairId + '/photos'
  const [photos, setPhotos] = useState<Photo[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    void api<Photo[]>(path, undefined, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setPhotos(rows) })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [api, enabled, path])

  async function run(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not access the photo.')
    } finally {
      setBusy(false)
    }
  }

  return <section>
    <h3>Device photos</h3>
    {!enabled && <p>Device photo storage is unavailable.</p>}
    {enabled && <>
      {photos?.length === 0 && <p>No photos attached.</p>}
      {photos?.map((photo) => <button className="btn secondary" type="button" key={photo.id} disabled={busy}
        onClick={() => void run(() => downloadFile(api, path + '/' + photo.id))}>{photo.fileName}</button>)}
      {!closed && <label>Attach device photo (PNG or JPEG, up to 2 MB)
        <input type="file" accept="image/png,image/jpeg" disabled={busy} onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void run(async () => {
            await uploadFile(api, path, file)
            setPhotos(await api<Photo[]>(path))
          })
        }} />
      </label>}
      {error && <p role="alert" className="danger-text">{error}</p>}
    </>}
  </section>
}
