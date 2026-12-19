/**
 * HTTP client for the FixFlow backend API (server/).
 *
 * All requests use relative URLs by default so they flow through the Vite dev
 * proxy (or any reverse proxy) — the browser never needs to reach a backend
 * host directly, which keeps the app working behind preview hostnames.
 *
 * Set VITE_API_BASE_URL to talk to a backend on another origin.
 */

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
export const API_BASE = RAW_BASE.replace(/\/$/, "") || "/api";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    throw new ApiError(
      `Cannot reach the FixFlow API (${error instanceof Error ? error.message : "network error"}). Is the backend running?`,
    );
  }
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(`Unexpected response from the API (HTTP ${response.status}).`, response.status);
  }
  if (!response.ok || body?.ok === false) {
    throw new ApiError(body?.error ?? `Request failed (HTTP ${response.status}).`, response.status);
  }
  return body as T;
}

export function apiGet<T>(path: string, token?: string): Promise<T> {
  return request<T>(path, {
    method: "GET",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

export function apiPost<T>(path: string, body: unknown, token?: string): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: JSON.stringify(body ?? {}),
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

/** Loads the full application state (assembled from the MySQL tables). */
export function loadState(token?: string): Promise<{ ok: boolean; schemaVersion: number; db: any; autoSeed?: { seeded: boolean; reason: string } }> {
  return apiGet("/state", token);
}

/** Persists state changes (upsert-only — never deletes rows). */
export function saveState(db: unknown, token?: string): Promise<{ ok: boolean; inserted: number; updated: number; unchanged: number }> {
  return apiPost("/state", { db }, token);
}

/** Runs the idempotent demo seeder (inserts missing records only). */
export function seedDemo(token?: string): Promise<{ ok: boolean; inserted: number; existing: number }> {
  return apiPost("/seed", {}, token);
}

export function health(): Promise<any> {
  return apiGet("/health");
}

export function counts(): Promise<{ ok: boolean; database: string; counts: Record<string, number> }> {
  return apiGet("/stats/counts");
}

export function loginRequest(email: string, password: string): Promise<{ ok: true; session: any } | { ok: false; error: string }> {
  return apiPost("/auth/login", { email, password });
}

export function meRequest(token: string): Promise<{ ok: boolean; session?: any }> {
  return apiPost("/auth/me", {}, token);
}

/** Cloud-Functions-style call, routed by name on the backend. */
export function fnCall<T>(name: string, data: unknown, token?: string): Promise<T> {
  return apiPost(`/fn/${name}`, data, token);
}
