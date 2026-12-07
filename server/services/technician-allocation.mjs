import { rankTechnicians } from '../../frontend/connected/src/domain/allocation.ts'

export async function rankedTechnicians(connection, { repairId = null, category, skills, minutes }) {
  // Add the estimated minutes for each technician's active jobs before ranking.
  const [profiles] = await connection.query(`SELECT c.*,a.display_name FROM technician_capacity c
    JOIN accounts a ON a.id=c.technician_id WHERE a.role='technician' AND a.active=TRUE`)
  const [work] = await connection.execute(`SELECT j.technician_id,SUM(COALESCE(a.duration_minutes,60)) AS minutes
    FROM repair_jobs j LEFT JOIN repair_assignments a
      ON a.id=(SELECT MAX(recent.id) FROM repair_assignments recent WHERE recent.repair_id=j.id)
    WHERE j.status NOT IN ('completed','ready_for_collection','collected','cancelled') AND (? IS NULL OR j.id<>?) AND j.technician_id IS NOT NULL
    GROUP BY j.technician_id`, [repairId, repairId])
  const loads = new Map(work.map((row) => [row.technician_id, Number(row.minutes)]))
  const names = new Map(profiles.map((profile) => [profile.technician_id, profile.display_name]))
  const parse = (value) => typeof value === 'string' ? JSON.parse(value) : value
  const candidates = profiles.map((profile) => ({
    id: profile.technician_id, available: Boolean(profile.available), specializations: parse(profile.specializations),
    skills: parse(profile.skills), capacityMinutes: profile.capacity_minutes, remainingMinutes: loads.get(profile.technician_id) ?? 0,
  }))
  return rankTechnicians(candidates, { category, skills, minutes }).map((item) => ({ ...item, name: names.get(item.id) }))
}
