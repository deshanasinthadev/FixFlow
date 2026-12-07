import { useState } from 'react'
import { useDb, useQuery } from '../../db/store'
import type { RepairJob } from '../../domain/types'

export function TechnicianAvailability({ id }: { id: string }) {
  const { db, bump } = useDb()
  const { data, loading } = useQuery((repository) => repository.users.get(id), [id])
  const [message, setMessage] = useState('')
  if (loading || !data) return null
  const profile = data.allocation
  return <form className="card form-actions" onSubmit={async (event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    try {
      await db.users.saveAllocationProfile(id, {
        available: fields.has('available'),
        capacityMinutes: Number(fields.get('capacity')),
        specializations: String(fields.get('categories')).split(','),
        skills: String(fields.get('skills')).split(','),
      })
      setMessage('Availability saved.')
      bump()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save availability.')
    }
  }}>
    <label><input type="checkbox" name="available" defaultChecked={profile?.available} /> Available for new work</label>
    <label>Specializations (laptop, desktop, mobile, tablet, other)<input name="categories" defaultValue={profile?.specializations.join(', ')} /></label>
    <label>Skills (comma separated)<input name="skills" defaultValue={profile?.skills.join(', ')} /></label>
    <label>Capacity in minutes<input name="capacity" type="number" min="1" max="1440" required defaultValue={profile?.capacityMinutes ?? 480} /></label>
    <button className="btn">Save availability</button>
    {message && <p role="status">{message}</p>}
  </form>
}

export function RepairAllocation({ repair, actorId }: { repair: RepairJob; actorId: string }) {
  const { db, bump } = useDb()
  const { data: technicians } = useQuery((repository) => repository.users.technicians(repair.branchId), [repair.branchId])
  const [manual, setManual] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <form className="card form-actions" onSubmit={async (event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setError('')
    setBusy(true)
    try {
      if (manual) await db.repairs.assignTechnician(repair.id, manual, actorId)
      else await db.repairs.autoAssign(repair.id, actorId, Number(fields.get('minutes')), String(fields.get('skills')).split(','))
      bump()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Assignment failed.')
    } finally {
      setBusy(false)
    }
  }}>
    <label>Technician<select value={manual} onChange={(event) => setManual(event.target.value)}>
      <option value="">{repair.technicianId ? 'Select for manual reassignment' : 'Choose automatically'}</option>
      {technicians?.map((technician) => <option key={technician.id} value={technician.id}>{technician.fullName}</option>)}
    </select></label>
    {!manual && !repair.technicianId && <>
      <label>Estimated duration in minutes<input name="minutes" type="number" min="1" required defaultValue={repair.estimatedMinutes} /></label>
      <label>Required skills (comma separated)<input name="skills" /></label>
    </>}
    <button className="btn" disabled={busy || (!manual && !!repair.technicianId)}>{manual ? 'Assign technician' : 'Assign automatically'}</button>
    {error && <p role="alert">{error}</p>}
  </form>
}
