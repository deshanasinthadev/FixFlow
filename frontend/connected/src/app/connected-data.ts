import type { Db } from '../db/repository'
import type { Customer } from '../domain/types'

export type ConnectedApi = <T>(path: string, payload?: object, signal?: AbortSignal) => Promise<T>
export const connectedBranch = 'br_colombo'

type DirectoryCustomer = Omit<Customer, 'code' | 'portalToken' | 'status'> & { active: boolean }

export function connectedData(api: ConnectedApi): Db {
  const repository = {
    ready: async () => {},
    products: {
      list: () => api('/api/catalog'),
      get: (id) => api('/api/catalog/' + id),
      create: (input) => api('/api/catalog', input),
      update: (id, input) => api('/api/catalog/' + id, input),
      remove: async (id) => { await api('/api/catalog/' + id + '/archive', {}) },
      adjustStock: (input) => api('/api/catalog/' + input.productId + '/adjust', input),
    } satisfies Partial<Db['products']>,
    movements: {
      forProduct: (id) => api('/api/stock-movements?part=' + encodeURIComponent(id)),
      recent: (limit) => api('/api/stock-movements?limit=' + (limit ?? 120)),
    } satisfies Db['movements'],
    imports: {
      products: (rows, { strategy, filename }) => api('/api/catalog-imports', { rows, strategy, filename }),
      undo: async (id) => { await api('/api/catalog-imports/' + id + '/undo', {}) },
    } satisfies Partial<Db['imports']>,
    expenses: {
      list: ({ category, from, to } = {}) => {
        const search = new URLSearchParams()
        if (category) search.set('category', category)
        if (from) search.set('from', from.slice(0, 10))
        if (to) search.set('to', to.slice(0, 10))
        return api('/api/expenses?' + search)
      },
      create: (input) => api('/api/expenses', input),
      reverse: (id, _actor, reason) => api('/api/expenses/' + id + '/reverse', { reason }),
    } satisfies Partial<Db['expenses']>,
    customers: {
      list: async () => (await api<DirectoryCustomer[]>('/api/customers')).filter((row) => row.active)
        .map((row) => ({ ...row, code: row.id, portalToken: '', status: 'active' })),
    } satisfies Partial<Db['customers']>,
    suppliers: {
      list: () => api('/api/suppliers'),
      create: (input) => api('/api/suppliers', input),
    } satisfies Partial<Db['suppliers']>,
    purchaseOrders: {
      list: () => api('/api/purchases'),
      create: (input) => api('/api/purchases', input),
      send: (id) => api('/api/purchases/' + id + '/send', {}),
      receiveGoods: (id, input) => api('/api/purchases/' + id + '/receive', { ...input, requestKey: input.requestKey ?? crypto.randomUUID() }),
      cancel: (id, _actor, reason) => api('/api/purchases/' + id + '/cancel', { reason }),
    } satisfies Partial<Db['purchaseOrders']>,
    heldSales: {
      list: () => api('/api/held-sales'),
      hold: (input) => api('/api/held-sales', input),
      discard: async (id) => { await api('/api/held-sales/' + id + '/discard', {}) },
    } satisfies Partial<Db['heldSales']>,
    sales: {
      list: () => api('/api/sales'),
      get: (id) => api('/api/sales/' + id),
      checkout: (input) => api('/api/sales', input),
      refund: (id, input) => api('/api/sales/' + id + '/refund', { ...input, requestKey: input.requestKey ?? crypto.randomUUID() }),
    } satisfies Partial<Db['sales']>,
    refunds: { list: () => api('/api/refunds') } satisfies Partial<Db['refunds']>,
    cashSessions: {
      list: () => api('/api/cash-sessions'),
      open: (input) => api('/api/cash-sessions', input),
      close: (id, input) => api('/api/cash-sessions/' + id + '/close', input),
      expectedCash: (id) => api('/api/cash-sessions/' + id + '/expected'),
    } satisfies Partial<Db['cashSessions']>,
    audit: {
      list: async ({ action, targetType } = {}) => {
        const rows = await api<Awaited<ReturnType<Db['audit']['list']>>>('/api/audit-log')
        return rows.filter((row) => (!action || row.action === action) && (!targetType || row.targetType === targetType))
      },
    } satisfies Partial<Db['audit']>,
  }
  // Only the existing modules mounted in the connected workspace use this repository.
  // An uncovered method does not fall back to browser-local data.
  return repository as unknown as Db
}
