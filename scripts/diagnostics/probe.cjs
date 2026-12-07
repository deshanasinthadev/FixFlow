// Quick connectivity probe: connect via the MySQL protocol, write, read, restart-durability.
const mysql = require("mysql2/promise");

(async () => {
  const conn = await mysql.createConnection({
    host: "127.0.0.1",
    port: 3306,
    user: "fixflow",
    password: "fixflow",
    database: "fixflow_demo",
  });
  console.log("connected:", (await conn.query("SELECT 1 AS ok"))[0]);
  await conn.query("CREATE TABLE IF NOT EXISTS probe (id VARCHAR(32) PRIMARY KEY, payload TEXT, created_at VARCHAR(32))");
  await conn.query("INSERT INTO probe (id, payload, created_at) VALUES (?, ?, ?)", ["p1", JSON.stringify({ hello: "world" }), new Date().toISOString()]);
  const [rows] = await conn.query("SELECT * FROM probe WHERE id = ?", ["p1"]);
  console.log("rows:", rows);
  const [cnt] = await conn.query("SELECT COUNT(*) AS n FROM probe");
  console.log("count:", cnt);
  await conn.end();
  console.log("PROBE_OK");
})().catch((e) => {
  console.error("PROBE_FAIL", e.message);
  process.exit(1);
});
