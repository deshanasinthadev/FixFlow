// Authentication & authorization (JWT + bcrypt + role-based access).
//
// Tokens are standard JSON Web Tokens (JWT, HS256) signed with a server-side
// secret and expiring after 7 days. Passwords are bcrypt-hashed in the
// `users` table. Role checks live in the frontend domain/permissions module
// and are enforced per-request here through the session role.
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type express from "express";
import { config } from "../config/appConfig.js";
import { q } from "../database/connection.js";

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

// Payload stored inside the JWT.
interface TokenClaims {
  userId: string;
}

const TOKEN_LIFETIME = "7d";

/** Creates a signed JWT for a logged-in user. */
function sign(payload: TokenClaims): string {
  return jwt.sign(payload, config.tokenSecret, { algorithm: "HS256", expiresIn: TOKEN_LIFETIME });
}

/** Verifies a JWT's signature and expiration; returns its claims or null. */
export function verifyToken(token: string | undefined | null): TokenClaims | null {
  if (!token) return null;
  try {
    return jwt.verify(token, config.tokenSecret, { algorithms: ["HS256"] }) as TokenClaims;
  } catch {
    return null;
  }
}

/** Extracts the Bearer token from an Authorization header. */
export function bearer(req: express.Request): string | undefined {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : undefined;
}

/** Express middleware — rejects requests without a valid JWT. */
export function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!verifyToken(bearer(req))) {
    res.status(401).json({ ok: false, error: "Not signed in." });
    return;
  }
  next();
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
