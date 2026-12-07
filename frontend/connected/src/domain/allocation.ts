export interface AllocationCandidate {
  id: string
  available: boolean
  specializations: string[]
  skills: string[]
  remainingMinutes: number
  capacityMinutes: number
}

export function rankTechnicians(
  candidates: AllocationCandidate[],
  job: { category: string; skills: string[]; minutes: number },
) {
  if (!Number.isSafeInteger(job.minutes) || job.minutes <= 0) {
    throw new Error('Enter a positive estimated duration in whole minutes.')
  }
  return candidates.flatMap((candidate) => {
    if (!candidate.available || !candidate.specializations.includes(job.category)) return []
    if (!job.skills.every((skill) => candidate.skills.includes(skill))) return []
    const projected = candidate.remainingMinutes + job.minutes
    if (projected > candidate.capacityMinutes) return []
    const utilization = projected / candidate.capacityMinutes
    return [{ id: candidate.id, utilization, projected, capacity: candidate.capacityMinutes }]
  }).sort((a, b) => a.utilization - b.utilization || a.projected - b.projected || a.id.localeCompare(b.id))
}
