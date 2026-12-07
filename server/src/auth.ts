import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { config } from "./config.js";
import { q } from "./db.js";

export interface AppSession {
  userId: string;
  name: string;
  role: "admin" | "manager" | "technician" | "cashier" | "customer";
  branchId: string;
  activeBranchId: string;
  customerId?: string;
  token: string;
  loggedInAt: string;
}

function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", config.tokenSecret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken(token: string | undefined | null): { userId: string } | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", config.tokenSecret).update(body).digest("base64url");
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof payload?.exp === "number" && payload.exp < Date.now()) return null;
    return { userId: String(payload.userId) };
  } catch {
    return null;
  }
}

/**
 * Demo authentication against the MySQL `users` table.
 * Passwords are verified against the bcrypt hash stored per user row
 * (fallback: the demoPassword recorded in the user's JSON document).
 */
export async function login(email: string, password: string): Promise<{ ok: true; session: AppSession } | { ok: false; error: string }> {
  const rows = await q("SELECT id, data, password_hash FROM users WHERE email = ?", [String(email).trim().toLowerCase()]);
  if (rows.length === 0) return { ok: false, error: "Incorrect email or password." };
  const row = rows[0];
  const data = JSON.parse(row.data);
  if (data.isActive === false) return { ok: false, error: "This account has been deactivated." };

  const hashOk = row.password_hash ? bcrypt.compareSync(password, row.password_hash) : false;
  const demoOk = typeof data.demoPassword === "string" && data.demoPassword === password;
  if (!hashOk && !demoOk) return { ok: false, error: "Incorrect email or password." };

  // Customer portal users (usr-cus-0001 …) map to their customer record.
  let customerId: string | undefined;
  if (data.role === "customer") {
    const customerRows = await q("SELECT id, data FROM customers");
    const match = customerRows
      .map((r) => ({ id: r.id as string, data: JSON.parse(r.data) }))
      .find((c) => c.data.portalUserId === row.id || c.data.portalUserId === data.id);
    customerId = match?.id;
  }

  const branchId = String(data.branchId ?? "all");
  const session: AppSession = {
    userId: String(data.id ?? row.id),
    name: String(data.name ?? "User"),
    role: data.role,
    branchId,
    activeBranchId: data.role === "admin" ? "all" : branchId,
    customerId,
    token: sign({ userId: data.id ?? row.id }),
    loggedInAt: new Date().toISOString(),
  };
  return { ok: true, session };
}

export async function sessionForToken(token: string): Promise<AppSession | null> {
  const claims = verifyToken(token);
  if (!claims) return null;
  const rows = await q("SELECT id, data FROM users WHERE id = ?", [claims.userId]);
  if (rows.length === 0) return null;
  const data = JSON.parse(rows[0].data);
  const branchId = String(data.branchId ?? "all");
  return {
    userId: claims.userId,
    name: String(data.name ?? "User"),
    role: data.role,
    branchId,
    activeBranchId: data.role === "admin" ? "all" : branchId,
    token,
    loggedInAt: new Date().toISOString(),
  };
}
