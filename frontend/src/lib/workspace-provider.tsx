"use client";
import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export type Role = "Admin" | "Manager" | "Technician" | "Cashier" | "Inventory Manager";

interface AppState {
  user: { name: string; role: Role; email: string } | null;
  login: (role: Role) => void;
  logout: () => void;
  route: string;
  go: (r: string, param?: string | number | null) => void;
  param: string | number | null;
  data: Record<string, any[]>;
  loading: boolean;
  loadError: string | null;
  refresh: (entity?: string) => Promise<void>;
  save: (entity: string, record: any) => Promise<any>;
  update: (entity: string, id: number, record: any) => Promise<any>;
  remove: (entity: string, id: number) => Promise<void>;
  dashboard: any | null;
  toasts: { id: number; msg: string; kind: string }[];
  toast: (msg: string, kind?: string) => void;
  search: string;
  setSearch: (s: string) => void;
}

const Ctx = createContext<AppState | null>(null);

const ENTITIES = ["users","customers","devices","repairs","repairParts","repairActivity","quotations","products","stockMovements","suppliers","purchases","invoices","payments","expenses","warranties","warrantyClaims","returns","messages","notifications","auditLogs","aiDiagnostics","aiConversations"];

export async function readResponse(response: Response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status})`);
  return result;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppState["user"]>(null);
  const [route, setRoute] = useState("dashboard");
  const [param, setParam] = useState<string | number | null>(null);
  const [data, setData] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [toasts, setToasts] = useState<AppState["toasts"]>([]);
  const [search, setSearch] = useState("");

  const toast = useCallback((msg: string, kind = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [records, metrics] = await Promise.all([
        Promise.all(ENTITIES.map(async (entity) => {
          const result = await fetch(`/api/data?entity=${entity}`, { cache: "no-store" }).then(readResponse);
          if (!Array.isArray(result.data)) throw new Error(`Could not load ${entity}`);
          return [entity, result.data];
        })),
        fetch("/api/dashboard", { cache: "no-store" }).then(readResponse),
      ]);
      setData(Object.fromEntries(records));
      setDashboard(metrics);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Database connection failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const start = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem("fixflow-user");
        if (saved) setUser(JSON.parse(saved));
      } catch { /* The demo can run without browser storage. */ }
      void refresh();
    }, 0);
    return () => window.clearTimeout(start);
  }, [refresh]);

  const login = (role: Role) => {
    const account = data.users?.find((member) => member.role === role && member.active);
    if (!account) { toast("The demo account could not be loaded", "err"); return; }
    const u = { name: account.name, role, email: account.email };
    setUser(u);
    localStorage.setItem("fixflow-user", JSON.stringify(u));
    setRoute(role === "Technician" ? "tech" : role === "Cashier" ? "pos" : "dashboard");
  };
  const logout = () => { setUser(null); localStorage.removeItem("fixflow-user"); };

  const go = (r: string, p: string | number | null = null) => { setRoute(r); setParam(p); window.scrollTo({ top: 0 }); };

  const mutate = async (url: string, options: RequestInit) => {
    try {
      const result = await fetch(url, options).then(readResponse);
      await refresh();
      return result.data;
    } catch (error) {
      toast(error instanceof Error ? error.message : "Database write failed", "err");
      throw error;
    }
  };
  const save = async (entity: string, record: any) => {
    return mutate("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity, record }) });
  };
  const update = async (entity: string, id: number, record: any) => {
    return mutate("/api/data", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity, id, record }) });
  };
  const remove = async (entity: string, id: number) => {
    await mutate(`/api/data?entity=${entity}&id=${id}`, { method: "DELETE" });
  };

  return <Ctx.Provider value={{ user, login, logout, route, go, param, data, loading, loadError, refresh, save, update, remove, dashboard, toasts, toast, search, setSearch }}>{children}</Ctx.Provider>;
}

export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("no provider");
  return c;
};
