import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { db } from './dexie'
import type { Db } from './repository'

type Store = {
  db: Db
  /** False until the IndexedDB schema is open and seed data is in place. */
  ready: boolean
  error: string | null
  /** Bumped after any write so subscribers refetch. */
  version: number
  bump: () => void
}

const StoreContext = createContext<Store | null>(null)

export function DbProvider({ children, database = db }: { children: ReactNode; database?: Db }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const bump = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    database.ready()
      .then(() => {
        if (!cancelled) setReady(true)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [database])

  return (
    <StoreContext.Provider value={{ db: database, ready, error, version, bump }}>
      {children}
    </StoreContext.Provider>
  )
}

export function useDb(): Store {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDb must be used inside <DbProvider>')
  return ctx
}

/**
 * Read a list from the repository and refetch whenever `version` changes.
 * Deliberately tiny — swap for TanStack Query later if caching gets hairy.
 */
export function useQuery<T>(load: (db: Db) => Promise<T>, deps: unknown[] = []) {
  const { db: database, ready, version, error: storeError } = useDb()
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // If the database never opens (IndexedDB blocked in a sandboxed iframe,
    // private browsing, quota exceeded) the query would otherwise spin on
    // "Loading…" forever with no explanation. Fail loudly instead.
    if (storeError || !ready) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (cancelled) return
      setLoading(true)
      return load(database)
    })
      .then((result) => {
        if (!cancelled && result !== undefined) {
          setData(result)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, storeError, version, ...deps])

  return { data, loading: !storeError && loading, error: storeError ?? error }
}
