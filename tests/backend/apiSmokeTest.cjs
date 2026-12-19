/**
 * Backend API smoke test — verifies the Node.js REST API and JWT auth.
 * Run:  node tests/backend/apiSmokeTest.cjs   (services must be running)
 */
/** Works against the production build (:8080) or the development API (:5174). */
async function resolveBase() {
  if (process.env.API_URL) return process.env.API_URL;
  for (const candidate of ["http://127.0.0.1:8080", "http://127.0.0.1:5174"]) {
    try {
      const response = await fetch(`${candidate}/api/health`);
      if (response.ok) return candidate;
    } catch {
      /* try the next candidate */
    }
  }
  return "http://127.0.0.1:5174";
}
const BASE_PROMISE = resolveBase();
let BASE = "http://127.0.0.1:5174";

let passed = 0;
let failed = 0;
function record(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  ok ? passed++ : failed++;
}

async function json(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    ...options,
  });
  return { status: response.status, body: await response.json() };
}

(async () => {
  BASE = await BASE_PROMISE;

  // 1. Health
  const health = await json("/api/health");
  record("GET /api/health", health.body.ok === true && health.body.database?.name === "fixflow_demo");

  // 2. Login returns a JWT
  const login = await json("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@fixflow.com", password: "Demo@123" }),
  });
  const token = login.body.session?.token;
  record("POST /api/auth/login returns session + token", login.status === 200 && Boolean(token));

  // 3. JWT shape: header.payload.signature
  const parts = String(token).split(".");
  record("token is a standard JWT (3 parts)", parts.length === 3);
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
  record("JWT algorithm is HS256", header.alg === "HS256", `alg=${header.alg}`);

  // 4. Protected route works with the token
  const me = await json("/api/auth/me", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  record("POST /api/auth/me accepts the JWT", me.body.session?.role === "admin");

  // 5. Protected route rejects missing/invalid tokens
  const noAuth = await json("/api/state", { method: "POST", body: JSON.stringify({ db: {} }) });
  record("POST /api/state without token → 401", noAuth.status === 401);
  const badAuth = await json("/api/state", {
    method: "POST",
    headers: { Authorization: "Bearer not-a-real-token" },
    body: JSON.stringify({ db: {} }),
  });
  record("POST /api/state with invalid token → 401", badAuth.status === 401);

  // 6. Business data requires a signed-in user
  const anonymous = await json("/api/state");
  record("GET /api/state without token → 401", anonymous.status === 401);
  const anonymousSeed = await json("/api/seed", { method: "POST", body: "{}" });
  record("POST /api/seed without token → 401", anonymousSeed.status === 401);

  // 7. State round trip (read only, with the token)
  const state = await json("/api/state", { headers: { Authorization: `Bearer ${token}` } });
  record(
    "GET /api/state returns every collection",
    Array.isArray(state.body.db?.customers) && Array.isArray(state.body.db?.sales),
    `${Object.keys(state.body.db ?? {}).length} keys, autoSeed=${JSON.stringify(state.body.autoSeed)}`,
  );

  // 8. Unknown business function → 404
  const unknown = await json("/api/fn/doesNotExist", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({}) });
  record("POST /api/fn/:name unknown → 404", unknown.status === 404);

  // 9. ML predictions through the backend → Python service
  const cost = await json("/api/ai/predict/cost", {
    method: "POST",
    body: JSON.stringify({ deviceType: "laptop", faultCategory: "battery", brandTier: "standard", deviceAgeYears: 3 }),
  });
  record("POST /api/ai/predict/cost returns LKR estimate", cost.body.ok === true && cost.body.estimated_cost_lkr > 0, `${cost.body.estimated_cost_lkr} LKR`);

  console.log(`\n=== ${passed}/${passed + failed} checks passed ===`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((error) => {
  console.error("smoke test crashed:", error);
  process.exit(1);
});
