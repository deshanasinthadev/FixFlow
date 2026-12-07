import { describe, expect, it } from 'vitest'
import { rankTechnicians, type AllocationCandidate } from './allocation'

const candidate = (id: string, overrides: Partial<AllocationCandidate> = {}): AllocationCandidate =>
  ({ id, available: true, specializations: ['laptop'], skills: ['soldering'], capacityMinutes: 480, remainingMinutes: 0, ...overrides })

describe('technician allocation', () => {
  const job = { category: 'laptop', skills: ['soldering'], minutes: 100 }

  it('filters unavailable, unqualified and over-capacity technicians before ranking', () => {
    const ranked = rankTechnicians([
      candidate('unavailable', { available: false }),
      candidate('specialist', { specializations: ['mobile'] }),
      candidate('untrained', { skills: [] }),
      candidate('busy', { remainingMinutes: 400 }),
      candidate('b', { remainingMinutes: 200 }),
      candidate('a', { remainingMinutes: 30 }),
    ], job)
    expect(ranked.map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(ranked[0].projected).toBe(130)
  })

  it('uses duration to compare projected utilization across capacities', () => {
    const candidates = [
      candidate('a', { capacityMinutes: 120 }),
      candidate('b', { capacityMinutes: 480, remainingMinutes: 220 }),
    ]
    expect(rankTechnicians(candidates, { ...job, minutes: 10 })[0].id).toBe('a')
    expect(rankTechnicians(candidates, { ...job, minutes: 100 })[0].id).toBe('b')
    expect(rankTechnicians(candidates, { ...job, minutes: 300 })).toEqual([])
  })

  it('uses a deterministic tie break and validates durations', () => {
    expect(rankTechnicians([candidate('b'), candidate('a')], job)[0].id).toBe('a')
    expect(() => rankTechnicians([], { ...job, minutes: -1 })).toThrow()
  })
})
