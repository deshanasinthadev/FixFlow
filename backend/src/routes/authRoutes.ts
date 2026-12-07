// Authentication routes — login and current-session lookup.
import { Router } from "express";
import { bearer, login, sessionForToken } from "../authentication/authService.js";

export const authRouter = Router();

/** POST /api/auth/login { email, password } → { ok, session } with a JWT. */
authRouter.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  const result = await login(String(email ?? ""), String(password ?? ""));
  if (result.ok) res.json({ ok: true, session: result.session });
  else res.status(401).json(result);
});

/** POST /api/auth/me — returns the session for the request's JWT. */
authRouter.post("/api/auth/me", async (req, res) => {
  const session = await sessionForToken(bearer(req) ?? "");
  if (session) res.json({ ok: true, session });
  else res.status(401).json({ ok: false, error: "Session expired." });
});
