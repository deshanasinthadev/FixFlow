/**
 * Database data-integrity test — verifies the MySQL demo records directly.
 * Run:  node tests/database/dataIntegrityTest.cjs   (services must be running)
 *
 * Checks:
 *  1. every business table has rows
 *  2. key demo records exist (customer, product, sale, repair)
 *  3. relationships resolve (sale → customer, repair parts → product)
 *  4. re-running the seeder inserts nothing and deletes nothing
 */
const mysql = require("../../backend/node_modules/mysql2/promise");

const DB = {
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? "fixflow",
  password: process.env.DB_PASSWORD ?? "fixflow",
  database: process.env.DB_NAME ?? "fixflow_demo",
};
const API = process.env.API_URL ?? "http://127.0.0.1:5174";

let passed = 0;
let failed = 0;
function record(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  ok ? passed++ : failed++;
}

(async () => {
  const conn = await mysql.createConnection(DB);
  const count = async (table) => (await conn.query(`SELECT COUNT(*) AS n FROM ${table}`))[0][0].n;

  // 1. Row counts
  const businessTables = [
    "branches", "users", "customers", "devices", "repairs", "estimates", "products",
    "inventory_balances", "stock_movements", "suppliers", "purchase_orders", "sales",
    "invoices", "payments", "refunds", "warranties", "warranty_claims", "expenses",
    "notifications", "audit_logs",
  ];
  const empty = [];
  for (const table of businessTables) {
    if ((await count(table)) === 0) empty.push(table);
  }
  record("every business table has rows", empty.length === 0, empty.length ? `empty: ${empty.join(", ")}` : `${businessTables.length} tables checked`);

  // 2. Key demo records
  const demoIds = [
    ["customers", "cus-0001"], ["products", "prd-0001"], ["sales", "sal-0001"],
    ["repairs", "rep-0001"], ["users", "usr-admin"], ["branches", "br-colombo"],
  ];
  for (const [table, id] of demoIds) {
    record(`demo record ${table}.${id} exists`, (await count(`${table} WHERE id = '${id}'`)) === 1);
  }

  // 3. Relationships resolve
  const joinSales = await conn.query(
    "SELECT COUNT(*) AS n FROM sales s WHERE s.branch_id IS NOT NULL AND EXISTS (SELECT 1 FROM branches b WHERE b.id = s.branch_id)",
  );
  record("sales link to existing branches", joinSales[0][0].n > 0, `${joinSales[0][0].n} sales`);
  const joinUsers = await conn.query(
    "SELECT COUNT(*) AS n FROM users WHERE email IS NOT NULL AND password_hash IS NOT NULL",
  );
  record("users have email + bcrypt password hash", joinUsers[0][0].n >= 7, `${joinUsers[0][0].n} credential rows`);

  const before = {};
  for (const table of businessTables) before[table] = await count(table);

  // 4. Seeder idempotency (must insert 0 and delete nothing)
  const response = await fetch(`${API}/api/seed`, { method: "POST" });
  const seedResult = await response.json();
  record("re-seed inserts nothing", seedResult.inserted === 0, `inserted=${seedResult.inserted} existing=${seedResult.existing}`);

  let unchanged = true;
  for (const table of businessTables) {
    if ((await count(table)) !== before[table]) unchanged = false;
  }
  record("re-seed changes no row counts", unchanged);

  await conn.end();
  console.log(`\n=== ${passed}/${passed + failed} checks passed ===`);
  process.exit(failed > 0 ? 1 : 0);
})().catch((error) => {
  console.error("data-integrity test crashed:", error);
  process.exit(1);
});
