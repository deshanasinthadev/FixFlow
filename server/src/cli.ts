/**
 * CLI used by START_DEMO.bat / start_demo.sh and by tests:
 *   npm run migrate     — create database + tables (idempotent, additive only)
 *   npm run seed        — insert missing demo records (never overwrites/deletes)
 *   npm run seed:check  — report whether demo records are present
 *   npm run counts      — per-table row counts (evidence)
 */
import { migrate, ping, closePool } from "./db.js";
import { tableCounts } from "./state.js";
import { isDatabaseEmpty, seedDemoData, SEED_VERSION } from "./seed.js";
import { config } from "./config.js";

const command = process.argv[2] ?? "help";

function printCounts(counts: Record<string, number>): void {
  const rows = Object.entries(counts);
  const width = Math.max(...rows.map(([name]) => name.length));
  console.log(`table${" ".repeat(width - 5)}  rows`);
  console.log("-".repeat(width + 8));
  for (const [name, n] of rows) console.log(`${name.padEnd(width)}  ${String(n).padStart(5)}`);
  console.log("-".repeat(width + 8));
  const total = rows.reduce((sum, [, n]) => sum + Math.max(0, n), 0);
  console.log(`${"TOTAL".padEnd(width)}  ${String(total).padStart(5)}`);
}

async function main(): Promise<void> {
  switch (command) {
    case "migrate": {
      const result = await migrate();
      console.log(`migrate ok — database "${result.database}", ${result.tables.length} tables`);
      break;
    }
    case "seed": {
      if (config.db.name !== config.demoDbName) {
        console.error(`refusing to seed "${config.db.name}" — not the configured demo database "${config.demoDbName}"`);
        process.exitCode = 1;
        break;
      }
      const result = await seedDemoData();
      console.log(`seed ok (seed version ${SEED_VERSION}) — inserted ${result.inserted}, already present ${result.existing}`);
      printCounts(result.counts);
      break;
    }
    case "seed-check": {
      const empty = await isDatabaseEmpty();
      const counts = await tableCounts();
      const total = Object.values(counts).reduce((sum, n) => sum + Math.max(0, n), 0);
      console.log(`database: ${config.db.name}`);
      console.log(`demo data: ${empty ? "MISSING" : "present"} (total rows: ${total})`);
      printCounts(counts);
      process.exitCode = empty ? 2 : 0;
      break;
    }
    case "counts": {
      printCounts(await tableCounts());
      break;
    }
    case "ping": {
      const result = await ping();
      console.log(result.ok ? `mysql ok (${result.version})` : `mysql FAILED: ${result.error}`);
      process.exitCode = result.ok ? 0 : 1;
      break;
    }
    default:
      console.log("usage: tsx src/cli.ts <migrate|seed|seed-check|counts|ping>");
      process.exitCode = 2;
  }
  await closePool();
}

main().catch((error) => {
  console.error("cli failed:", error);
  process.exit(1);
});
