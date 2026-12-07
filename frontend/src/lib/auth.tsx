import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "../domain/types.js";
import { fnCall, loginRequest, meRequest } from "../services/api.js";

/**
 * Authentication against the FixFlow backend (MySQL users table).
 *
 * The signed-in session (including the API token) is kept in localStorage so a
 * page refresh stays signed in. Business data is NOT stored here — it always
 * comes from the MySQL-backed /api/state endpoint.
 */

export type AuthSession = Session & { name?: string; token?: string };

export const SESSION_STORAGE_KEY = "fixflow.session.v2";

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshToken: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.userId || !parsed?.token) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  try {
    if (session) window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* storage disabled — session stays in memory only */
  }
}

export function currentToken(): string | undefined {
  return readStoredSession()?.token;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore the session on boot and validate it against the API.
  useEffect(() => {
    const stored = readStoredSession();
    if (!stored?.token) {
      setLoading(false);
      return;
    }
    meRequest(stored.token)
      .then((result) => {
        if (result.ok && result.session) {
          const next: AuthSession = { ...result.session, token: stored.token };
          writeStoredSession(next);
          setSession(next);
        } else {
          writeStoredSession(null);
          setSession(null);
        }
      })
      .catch(() => {
        // Backend unreachable: keep the stored session so the app still opens,
        // the data layer will surface the connectivity error.
        setSession(stored);
      })
      .finally(() => setLoading(false));
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const result = await loginRequest(email, password);
      if (result.ok && result.session) {
        writeStoredSession(result.session);
        setSession(result.session);
        return { ok: true };
      }
      return { ok: false, error: "error" in result ? result.error : "Sign in failed" };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Sign in failed" };
    }
  }, []);

  const signOut = useCallback(async () => {
    writeStoredSession(null);
    setSession(null);
  }, []);

  const refreshToken = useCallback(async () => {
    const stored = readStoredSession();
    if (!stored?.token) return;
    try {
      const result = await meRequest(stored.token);
      if (result.ok && result.session) {
        const next: AuthSession = { ...result.session, token: stored.token };
        writeStoredSession(next);
        setSession(next);
      }
    } catch {
      /* keep the current session */
    }
  }, []);

  return (
    <AuthContext.Provider value={{ session, loading, signIn, signOut, refreshToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

export function useSession(): AuthSession | null {
  return useAuth().session;
}

export function useAuthLoading(): boolean {
  return useAuth().loading;
}

/**
 * Backend "function" call (kept name and shape from the Cloud Functions era so
 * pages work unchanged). Routed by name to the API, which talks to the Python
 * AI service and MySQL persistence.
 */
export async function callFunction<T>(name: string, data: unknown): Promise<T> {
  return fnCall<T>(name, data, currentToken());
}
