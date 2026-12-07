export const connectedRepairTransitions = {
  received: ['diagnosing'],
  diagnosing: ['repairing', 'waiting_for_approval', 'waiting_for_parts'],
  waiting_for_approval: ['repairing', 'waiting_for_parts'],
  waiting_for_parts: ['repairing', 'waiting_for_approval'],
  repairing: ['testing', 'waiting_for_parts'],
  testing: ['completed', 'repairing'],
  completed: ['collected', 'ready_for_collection'],
  ready_for_collection: ['collected'],
  collected: [],
  cancelled: [],
} as const

export type ConnectedRepairStatus = keyof typeof connectedRepairTransitions
export const connectedRepairStatuses = Object.keys(connectedRepairTransitions) as ConnectedRepairStatus[]
export const finishedRepairStatuses = ['completed', 'ready_for_collection', 'collected'] as const
export const closedRepairStatuses: readonly ConnectedRepairStatus[] = [...finishedRepairStatuses, 'cancelled']
export const connectedRepairPriorities = ['low', 'normal', 'high', 'urgent'] as const
