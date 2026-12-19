import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { permissionsForRole, type Actor, type Permission } from "../domain/permissions";
import type { Database, Role, Session } from "../domain/types";
import { useAuth } from "../lib/auth";
import { currentToken } from "../lib/auth";
import { loadState, saveState, seedDemo } from "../services/api";
import type { Result } from "../services/repairService";

/**
 * Application store.
 *
 * The database is LOADED FROM MySQL through the backend API on startup and
 * every mutation is PERSISTED BACK to MySQL (upsert-only). Nothing about the
 * business data lives only in browser memory or localStorage: restarting the
 * frontend, the backend or the database server keeps every record.
 */

export type Toast = { id: string; tone: "success" | "error" | "info"; message: string };

type StoreValue = {
  db: Database;
  session: Session | null;
  actor: Actor | null;
  can: (permission: Permission) => boolean;
  /** Runs a business mutation and persists the result to MySQL. */
  run: <T>(fn: (db: Database, actor: Actor) => Result<T> | Promise<Result<T>>) => Promise<Result<T>>;
  toasts: Toast[];
  pushToast: (tone: Toast["tone"], message: string) => void;
  dismissToast: (id: string) => void;
  setActiveBranch: (branchId: string | "all") => void;
  resetDemo: () => void;
  logout: () => void;
};

const StoreContext = createContext<StoreValue | null>(null);

const EMPTY_BUSINESS = {
  name: "FixFlow Repair",
  tagline: "One connected workflow",
  address: "",
  phone: "",
  email: "",
  registrationNo: "",
  currency: "LKR" as const,
  currencySymbol: "Rs",
  locale: "en-LK",
  timezone: "Asia/Colombo",
  taxEnabled: false,
  taxLabel: "VAT",
  taxRatePercent: 15,
  receiptFooter: "Thank you for your business!",
  defaultWarranty: { repairMonths: 3, productMonths: 12, partMonths: 6 },
  numbering: { repair: "FX", estimate: "EST", invoice: "INV", sale: "POS", payment: "PAY", purchaseOrder: "PO", warranty: "WAR", claim: "CLM" },
  paymentMethods: [
    { id: "cash" as const, label: "Cash", enabled: true },
    { id: "card" as const, label: "Card", enabled: true },
    { id: "bank" as const, label: "Bank Transfer", enabled: true },
    { id: "other" as const, label: "Other", enabled: true },
  ],
};

function emptyDatabase(): Database {
  return {
    business: EMPTY_BUSINESS,
    branches: [],
    users: [],
    customers: [],
    devices: [],
    repairs: [],
    repairParts: [],
    repairEvents: [],
    diagnoses: [],
    estimates: [],
    approvals: [],
    categories: [],
    products: [],
    inventory: [],
    stockMovements: [],
    stockReservations: [],
    suppliers: [],
    purchaseOrders: [],
    goodsReceipts: [],
    sales: [],
    invoices: [],
    payments: [],
    refunds: [],
    warranties: [],
    warrantyClaims: [],
    expenses: [],
    cashSessions: [],
    notifications: [],
    attachments: [],
    auditLogs: [],
    sequences: {},
  };
}

function buildActor(db: Database, session: Session): Actor {
  const user = db.users.find((item) => item.id === session.userId);
  const role: Role = user?.role ?? session.role;
  return {
    userId: session.userId,
    name: user?.name ?? "Unknown user",
    role,
    branchId: session.branchId === "all" ? session.activeBranchId : session.branchId,
    permissions: permissionsForRole(role),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [db, setDb] = useState<Database>(emptyDatabase);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeBranch, setActiveBranchState] = useState<string | "all">("all");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dbRef = useRef<Database>(db);
  dbRef.current = db;
  const syncTimer = useRef<number | undefined>(undefined);
  const pendingSync = useRef<Database | null>(null);

  const pushToast = useCallback((tone: Toast["tone"], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((current) => [...current, { id, tone, message }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  /** Loads the authoritative state from MySQL (requires a signed-in session). */
  const reload = useCallback(async () => {
    try {
      const state = await loadState(currentToken());
      setDb(state.db as Database);
      setLoadError(null);
      if (state.autoSeed?.seeded) {
        pushToast("info", "Demo records were missing and have been restored from the seeder.");
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load data from the backend.");
    } finally {
      setReady(true);
    }
  }, [pushToast]);

  // Business data is only loaded for a signed-in user: the API rejects
  // anonymous reads, so the login screen never exposes customer records.
  const signedIn = Boolean(auth.session?.userId);
  useEffect(() => {
    if (!signedIn) {
      setDb(emptyDatabase());
      setLoadError(null);
      setReady(true);
      return;
    }
    setReady(false);
    void reload();
  }, [signedIn, reload]);

  /** Persists the latest state to MySQL (debounced; upsert-only on the server). */
  const scheduleSync = useCallback((next: Database) => {
    pendingSync.current = next;
    if (syncTimer.current !== undefined) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      const payload = pendingSync.current;
      pendingSync.current = null;
      if (!payload) return;
      saveState(payload, currentToken()).catch((error) => {
        console.error("[FixFlow] Could not persist changes to MySQL:", error);
      });
    }, 400);
  }, []);

  // Flush pending writes when the page unloads.
  useEffect(() => {
    const flush = () => {
      if (syncTimer.current !== undefined) window.clearTimeout(syncTimer.current);
      const payload = pendingSync.current;
      pendingSync.current = null;
      if (!payload) return;
      const token = currentToken();
      void fetch("/api/state", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ db: payload }),
        keepalive: true,
      }).catch(() => undefined);
    };
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  // Session mirrors the auth session, with the admin branch filter applied.
  const session = useMemo<Session | null>(() => {
    if (!auth.session) return null;
    const base: Session = {
      userId: auth.session.userId,
      role: auth.session.role,
      branchId: auth.session.branchId,
      activeBranchId: auth.session.activeBranchId,
      customerId: auth.session.customerId,
      loggedInAt: auth.session.loggedInAt,
    };
    if (base.role === "admin") base.activeBranchId = activeBranch;
    return base;
  }, [auth.session, activeBranch]);

  const actor = useMemo(() => (session ? buildActor(db, session) : null), [db, session]);

  const can = useCallback(
    (permission: Permission) => (actor ? actor.permissions.has(permission) : false),
    [actor],
  );

  const run = useCallback(
    <T,>(fn: (db: Database, actor: Actor) => Result<T> | Promise<Result<T>>): Promise<Result<T>> => {
      const currentSession = session;
      if (!currentSession) return Promise.resolve({ ok: false, error: "You are not signed in." });
      const currentActor = buildActor(dbRef.current, currentSession);
      let draft: Database;
      try {
        draft = structuredClone(dbRef.current);
      } catch {
        draft = dbRef.current;
      }
      try {
        return Promise.resolve(fn(draft, currentActor)).then((result) => {
          if (result.ok) {
            setDb(draft);
            scheduleSync(draft);
          }
          return result;
        });
      } catch (error) {
        return Promise.resolve({ ok: false, error: error instanceof Error ? error.message : "Something went wrong." });
      }
    },
    [session, scheduleSync],
  );

  const setActiveBranch = useCallback((branchId: string | "all") => {
    setActiveBranchState(branchId);
  }, []);

  /**
   * Restores any missing demo records (idempotent — never deletes or
   * overwrites existing rows) and reloads from MySQL.
   */
  const resetDemo = useCallback(() => {
    void (async () => {
      try {
        const result = await seedDemo(currentToken());
        pushToast("success", `Demo data restored — ${result.inserted} records added, ${result.existing} already present.`);
        await reload();
      } catch (error) {
        pushToast("error", error instanceof Error ? error.message : "Could not restore demo data.");
      }
    })();
  }, [pushToast, reload]);

  const logout = useCallback(() => {
    void auth.signOut();
  }, [auth]);

  const value = useMemo<StoreValue>(
    () => ({
      db,
      session,
      actor,
      can,
      run,
      toasts,
      pushToast,
      dismissToast,
      setActiveBranch,
      resetDemo,
      logout,
    }),
    [db, session, actor, can, run, toasts, pushToast, dismissToast, setActiveBranch, resetDemo, logout],
  );

  if (!ready) {
    return (
      <div className="app" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
        <div style={{ textAlign: "center" }}>
          <div className="spinner" style={{ width: 32, height: 32, margin: "0 auto 16px", borderWidth: 3 }} />
          <p>Loading FixFlow data…</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="app" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 24 }}>
        <div className="card" style={{ maxWidth: 520, padding: 28, textAlign: "center" }}>
          <h2 style={{ marginTop: 0 }}>Cannot reach the FixFlow backend</h2>
          <p style={{ color: "var(--muted)", fontSize: 13, lineHeight: 1.7 }}>{loadError}</p>
          <p style={{ color: "var(--muted)", fontSize: 12, lineHeight: 1.7 }}>
            Start FixFlow with the <strong>FixFlow</strong> shortcut (or <strong>FixFlow.bat</strong> / <strong>./FixFlow.sh</strong>),
            then press Retry. If the services were stopped, the database keeps every record.
          </p>
          <button type="button" className="btn primary" onClick={() => { setReady(false); void reload(); }}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside <StoreProvider>.");
  return value;
}

export function useDatabase(): Database {
  return useStore().db;
}

export function useSession(): Session | null {
  return useStore().session;
}

export function useActor(): Actor | null {
  return useStore().actor;
}

export function useCan(): (permission: Permission) => boolean {
  return useStore().can;
}
