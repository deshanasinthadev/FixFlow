#!/usr/bin/env node
/**
 * FixFlow service manager — one command runs the whole system on a shop PC.
 *
 *   node scripts/fixflow.mjs setup            first-time install (idempotent)
 *   node scripts/fixflow.mjs start            start database + AI + web app
 *   node scripts/fixflow.mjs stop             stop everything that was started
 *   node scripts/fixflow.mjs status           show what is running
 *   node scripts/fixflow.mjs backup [file]    full JSON backup
 *   node scripts/fixflow.mjs restore <file>   restore a JSON backup
 *   node scripts/fixflow.mjs reset            clear business records (keeps users)
 *   node scripts/fixflow.mjs set-password <email> <password>
 *
 * The system it starts:
 *   1. database   — a local MySQL 8 server if one is reachable, otherwise the
 *                   bundled MySQL-protocol engine (mysql-mimic + DuckDB) so the
 *                   shop PC needs no database installation.
 *   2. AI service — Python FastAPI + scikit-learn models on port 8090.
 *   3. web app    — Node.js API **and** the built React app on APP_PORT (8080).
 *
 * Everything is logged to .data/logs/. Closing the window stops all services.
 */
import { spawn, spawnSync } from "node:child_process";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const dataDir = path.join(root, ".data");
const logDir = path.join(dataDir, "logs");
const pidFile = path.join(dataDir, "running.json");
const envPath = path.join(root, "backend", ".env");
const envExamplePath = path.join(root, "backend", ".env.example");

const COLORS = process.stdout.isTTY && !isWin;
const paint = (code, text) => (COLORS ? `\u001b[${code}m${text}\u001b[0m` : text);
const ok = (text) => console.log(paint("32", `[OK] ${text}`));
const info = (text) => console.log(paint("36", `[..] ${text}`));
const warn = (text) => console.log(paint("33", `[!]  ${text}`));
const fail = (text) => console.error(paint("31", `[ERROR] ${text}`));

const log = (name, line) => {
  fs.mkdirSync(logDir, { recursive: true });
  fs.appendFileSync(path.join(logDir, `${name}.log`), `${line}\n`);
};

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

function readEnvFile(file) {
  const values = {};
  if (!fs.existsSync(file)) return values;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

/** Environment for the services: backend/.env wins over the shell. */
function serviceEnv() {
  const fileEnv = readEnvFile(envPath);
  const merged = { ...process.env, ...fileEnv };
  merged.FIXFLOW_ROOT = root;
  merged.NODE_ENV = merged.NODE_ENV || "production";
  return merged;
}

function settings() {
  const env = serviceEnv();
  return {
    db: {
      host: env.DB_HOST || "127.0.0.1",
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USER || "fixflow",
      password: env.DB_PASSWORD || "fixflow",
      name: env.DB_NAME || "fixflow_demo",
    },
    dbMode: (env.DB_MODE || "auto").toLowerCase(), // auto | embedded | external
    appPort: Number(env.APP_PORT || 8080),
    apiPort: Number(env.API_PORT || 5174),
    aiPort: Number(env.AI_PORT || new URL(env.AI_URL || "http://127.0.0.1:8090").port || 8090),
    ai: (env.AI_ENABLED || "true").toLowerCase() !== "false",
    open: (env.OPEN_BROWSER || "true").toLowerCase() !== "false",
  };
}

const cfg = settings();

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function portOpen(host, port, timeout = 700) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeout);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function waitFor(label, check, { timeoutMs = 90000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await sleep(intervalMs);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function httpOk(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function npmCommand() {
  return isWin ? "npm.cmd" : "npm";
}

function pythonInVenv() {
  const venv = path.join(root, "ai", ".venv");
  const candidate = isWin ? path.join(venv, "Scripts", "python.exe") : path.join(venv, "bin", "python");
  return fs.existsSync(candidate) ? candidate : null;
}

/** Finds a Python 3 interpreter for creating the AI virtual environment. */
function systemPython() {
  if (process.env.FIXFLOW_PYTHON) return { cmd: process.env.FIXFLOW_PYTHON, args: [] };
  const candidates = isWin ? [["py", ["-3"]], ["python", []], ["python3", []]] : [["python3", []], ["python", []]];
  for (const [cmd, args] of candidates) {
    try {
      const result = spawnSyncQuiet(cmd, [...args, "--version"]);
      if (result.status === 0) return { cmd, args };
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

function spawnSyncQuiet(cmd, args) {
  return spawnSync(cmd, args, { stdio: "ignore", shell: isWin, windowsHide: true });
}

const children = [];

/** Spawns a service, mirroring its output to the console and to .data/logs. */
function spawnService(name, command, args, options = {}) {
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, `${name}.log`);
  fs.appendFileSync(logFile, `\n===== ${new Date().toISOString()} starting: ${command} ${args.join(" ")} =====\n`);

  const child = spawn(command, args, {
    cwd: options.cwd ?? root,
    env: options.env ?? serviceEnv(),
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin && command.endsWith(".cmd"),
    windowsHide: true,
  });
  children.push({ name, child });

  const forward = (stream, target, prefix) => {
    let buffer = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        log(name, line);
        if (!options.quiet) target.write(`${prefix}${line}\n`);
      }
    });
    stream.on("end", () => {
      if (buffer) {
        log(name, buffer);
        if (!options.quiet) target.write(`${prefix}${buffer}\n`);
      }
    });
  };
  forward(child.stdout, process.stdout, "");
  forward(child.stderr, process.stderr, "");

  child.on("exit", (code, signal) => {
    log(name, `===== exited (code ${code}, signal ${signal}) =====`);
    if (!shuttingDown) {
      warn(`${name} stopped (code ${code ?? signal}). See .data/logs/${name}.log`);
    }
  });

  return child;
}

let shuttingDown = false;

function saveRunning(pids) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(pidFile, JSON.stringify({ startedAt: new Date().toISOString(), pids }, null, 2));
}

function readRunning() {
  try {
    return JSON.parse(fs.readFileSync(pidFile, "utf8"));
  } catch {
    return null;
  }
}

function killProcess(pid) {
  try {
    if (isWin) spawnSyncQuiet("taskkill", ["/PID", String(pid), "/T", "/F"]);
    else process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      /* already gone */
    }
  }
}

function openBrowser(url) {
  const command = isWin ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open";
  const args = isWin ? ["/c", "start", "", url] : [url];
  try {
    spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
  } catch {
    warn(`could not open a browser automatically — open ${url} manually`);
  }
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function ensureEnvFile() {
  fs.mkdirSync(path.join(root, "backend"), { recursive: true });
  if (!fs.existsSync(envPath)) {
    fs.copyFileSync(envExamplePath, envPath);
    ok("created backend/.env from backend/.env.example");
  }
  let text = fs.readFileSync(envPath, "utf8");
  const secretLine = /^TOKEN_SECRET=(.*)$/m;
  const current = secretLine.exec(text)?.[1]?.trim();
  if (!current || current.includes("change-me")) {
    const secret = crypto.randomBytes(32).toString("hex");
    text = secretLine.test(text)
      ? text.replace(secretLine, `TOKEN_SECRET=${secret}`)
      : `${text.trimEnd()}\nTOKEN_SECRET=${secret}\n`;
    fs.writeFileSync(envPath, text);
    ok("generated a unique TOKEN_SECRET (JWT signing key)");
  }
}

function runStep(label, command, args, options = {}) {
  return new Promise((resolve, reject) => {
    info(label);
    const child = spawn(command, args, {
      cwd: options.cwd ?? root,
      env: options.env ?? serviceEnv(),
      stdio: "inherit",
      shell: isWin && command.endsWith(".cmd"),
      windowsHide: true,
    });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${label} failed (exit code ${code})`))));
  });
}

async function ensureBackendDependencies() {
  if (fs.existsSync(path.join(root, "backend", "node_modules"))) return;
  await runStep("installing backend dependencies (npm install)…", npmCommand(), ["install", "--no-audit", "--no-fund"], {
    cwd: path.join(root, "backend"),
  });
}

/** Newest modification time in a folder (recursive) — used to detect stale builds. */
function newestMtime(target) {
  if (!fs.existsSync(target)) return 0;
  const stat = fs.statSync(target);
  if (stat.isFile()) return stat.mtimeMs;
  return fs
    .readdirSync(target, { withFileTypes: true })
    .reduce((max, entry) => Math.max(max, newestMtime(path.join(target, entry.name))), stat.mtimeMs);
}

async function ensureBackendBuild() {
  const built = path.join(root, "backend", "dist", "server.mjs");
  const sourcesNewer =
    newestMtime(path.join(root, "backend", "src")) > newestMtime(built) ||
    newestMtime(path.join(root, "database", "demo-data")) > newestMtime(built);

  if (fs.existsSync(built) && !sourcesNewer) return;

  const hasEsbuild = fs.existsSync(path.join(root, "backend", "node_modules", "esbuild"));
  if (!hasEsbuild) {
    if (!fs.existsSync(built)) {
      warn("backend is not built and esbuild is missing — the API will run from TypeScript sources (slower).");
    }
    return;
  }
  await runStep("building the API…", npmCommand(), ["run", "build"], { cwd: path.join(root, "backend") });
}

async function ensureFrontendBuild() {
  const built = path.join(root, "frontend", "dist", "index.html");
  if (fs.existsSync(built)) return;
  if (!fs.existsSync(path.join(root, "frontend", "node_modules"))) {
    warn("frontend is not built and frontend/node_modules is missing — run `npm install` in frontend/ then `npm run build`.");
    return;
  }
  await runStep("building the web app…", npmCommand(), ["run", "build"], { cwd: path.join(root, "frontend") });
}

async function ensurePythonEnvironment() {
  let python = pythonInVenv();
  if (!python) {
    const system = systemPython();
    if (!system) {
      throw new Error(
        "Python 3.10+ is required for the AI service (and for the bundled database). Install it from https://python.org and run setup again.",
      );
    }
    await runStep("creating the Python environment (ai/.venv)…", system.cmd, [...system.args, "-m", "venv", path.join(root, "ai", ".venv")]);
    python = pythonInVenv();
    if (!python) throw new Error("could not create ai/.venv");
  }

  const marker = path.join(dataDir, "python-deps.json");
  const requirements = [path.join(root, "ai", "requirements.txt"), path.join(root, "ai", "requirements-embedded.txt")].filter((file) =>
    fs.existsSync(file),
  );
  const fingerprint = requirements.map((file) => `${file}:${fs.statSync(file).mtimeMs}`).join("|");

  if (fs.existsSync(marker) && JSON.parse(fs.readFileSync(marker, "utf8")).fingerprint === fingerprint) {
    return;
  }

  const wheelDir = path.join(root, "wheels");
  const wheelVersion = (() => {
    const result = spawnSync(python, ["-c", "import sys;print('%d%d' % sys.version_info[:2])"], { encoding: "utf8" });
    return (result.stdout || "").trim();
  })();
  // The bundled wheels are built for Windows x64 + Python 3.11. Any other
  // combination simply installs from the internet instead.
  const hasWheels = fs.existsSync(wheelDir) && fs.readdirSync(wheelDir).some((name) => name.endsWith(".whl"));
  const canUseWheels = hasWheels && isWin && wheelVersion === "311";

  const install = (extraArgs) =>
    Promise.all(
      requirements.map((file) =>
        runStep(`installing Python packages from ${path.basename(file)}…`, python, ["-m", "pip", "install", "--disable-pip-version-check", "-q", ...extraArgs, "-r", file]),
      ),
    );

  if (canUseWheels) {
    try {
      await install(["--no-index", "--find-links", wheelDir]);
    } catch {
      warn("the bundled Python packages do not fit this Python version — installing from the internet instead.");
      await install([]);
    }
  } else {
    if (hasWheels && !canUseWheels) {
      info("bundled packages are for Windows + Python 3.11 — installing from the internet.");
    }
    await install([]);
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(marker, JSON.stringify({ fingerprint, installedAt: new Date().toISOString() }, null, 2));
}

async function ensureDatabase() {
  if (await portOpen(cfg.db.host, cfg.db.port)) return "external";
  if (cfg.dbMode === "external") {
    throw new Error(
      `MySQL is not reachable at ${cfg.db.host}:${cfg.db.port}. Start the MySQL service or set DB_MODE=embedded in backend/.env.`,
    );
  }
  if (cfg.dbMode === "embedded" || cfg.dbMode === "auto") {
    const python = pythonInVenv() ?? systemPython();
    if (!python) throw new Error("Python is required to run the bundled database engine.");
    const script = path.join(root, "scripts", "database", "mysql_server.py");
    if (!fs.existsSync(script)) throw new Error(`bundled database engine not found: ${script}`);
    info(`starting the bundled MySQL-compatible database on port ${cfg.db.port}…`);
    const pythonCmd = python.cmd ?? python;
    const pythonArgs = python.args ?? [];
    spawnService("database", pythonCmd, [
      ...pythonArgs,
      script,
      "--host",
      "127.0.0.1",
      "--port",
      String(cfg.db.port),
      "--data-dir",
      path.join(dataDir, "duckdb"),
    ], { quiet: true });
    await waitFor(
      `database on ${cfg.db.port}`,
      () => portOpen(cfg.db.host, cfg.db.port),
      { timeoutMs: 60000 },
    );
    ok("database ready (bundled MySQL-compatible engine, data in .data/duckdb)");
    return "embedded";
  }
  throw new Error(`unknown DB_MODE "${cfg.dbMode}" (use auto, embedded or external)`);
}

/**
 * Builds the command that runs the backend admin CLI. The production bundle is
 * used when it exists; otherwise the TypeScript sources run through tsx.
 */
function backendCliArgs(command) {
  const built = path.join(root, "backend", "dist", "cli.mjs");
  if (fs.existsSync(built)) return { cmd: process.execPath, args: [built, command], cwd: root, viaNpm: false };
  return {
    cmd: npmCommand(),
    args: ["exec", "--yes", "--", "tsx", "src/cli.ts", command],
    cwd: path.join(root, "backend"),
    viaNpm: true,
  };
}

async function runBackendCli(command) {
  const cli = backendCliArgs(command);
  await runStep(`database: ${command}`, cli.cmd, cli.args, { cwd: cli.cwd });
}

/** Runs `seed-check`: exit code 2 means the database has no demo records yet. */
function seedState() {
  const cli = backendCliArgs("seed-check");
  return new Promise((resolve) => {
    const child = spawn(cli.cmd, cli.args, {
      cwd: cli.cwd,
      env: serviceEnv(),
      stdio: "ignore",
      shell: isWin && cli.cmd.endsWith(".cmd"),
      windowsHide: true,
    });
    child.on("exit", (code) => resolve(code));
    child.on("error", () => resolve(1));
  });
}

async function prepareDatabase() {
  await runBackendCli("migrate");
  const code = await seedState();
  if (code === 2) {
    info("no records yet — inserting the starter dataset (never deletes existing data)…");
    await runBackendCli("seed");
  }
}

async function setup({ quiet = false } = {}) {
  console.log(paint("1", "\n=== FixFlow setup ==="));
  ensureEnvFile();

  const major = Number(process.versions.node.split(".")[0]);
  if (major < 18) throw new Error(`Node.js 18 or newer is required (found ${process.version}).`);

  await ensureBackendDependencies();
  await ensureBackendBuild();
  await ensureFrontendBuild();
  await ensurePythonEnvironment();
  await ensureDatabase();
  await prepareDatabase();

  // Remember the installed version (used by the launcher to detect upgrades).
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(
    path.join(dataDir, "install.json"),
    JSON.stringify({ installedAt: new Date().toISOString(), node: process.version, platform: process.platform }, null, 2),
  );
  if (!quiet) ok("setup complete");
}

// ---------------------------------------------------------------------------
// Start / stop
// ---------------------------------------------------------------------------

async function start({ browser } = {}) {
  console.log(paint("1", "\n=== FixFlow ==="));
  if (!fs.existsSync(path.join(dataDir, "install.json"))) {
    info("first run — preparing FixFlow (this takes a few minutes)…");
    await setup({ quiet: true });
  }

  const apiPort = fs.existsSync(path.join(root, "frontend", "dist", "index.html")) ? cfg.appPort : cfg.apiPort;
  const webUrl = `http://localhost:${apiPort}`;

  // Starting twice would leave two API processes fighting for the same port.
  if (await httpOk(`${webUrl}/api/health`)) {
    ok(`FixFlow is already running at ${webUrl}`);
    if (browser !== false && cfg.open) openBrowser(webUrl);
    return;
  }

  const dbKind = await ensureDatabase();

  // AI service (optional — the app still works without it, AI buttons show an error).
  let aiStarted = false;
  if (cfg.ai && !(await httpOk(`http://127.0.0.1:${cfg.aiPort}/health`))) {
    const python = pythonInVenv();
    if (python) {
      info(`starting the AI service on port ${cfg.aiPort}…`);
      spawnService("ai", python, ["-m", "uvicorn", "app:app", "--app-dir", "ai", "--host", "127.0.0.1", "--port", String(cfg.aiPort)]);
      aiStarted = true;
    } else {
      warn("Python environment missing — AI features are disabled until setup is run.");
    }
  }

  await prepareDatabase();

  info(`starting the web app on port ${apiPort}…`);
  const built = path.join(root, "backend", "dist", "server.mjs");
  const apiEnv = { ...serviceEnv(), APP_PORT: String(cfg.appPort), API_PORT: String(cfg.apiPort), AI_URL: `http://127.0.0.1:${cfg.aiPort}` };
  const apiChild = fs.existsSync(built)
    ? spawnService("api", process.execPath, [built], { env: apiEnv })
    : spawnService("api", npmCommand(), ["run", "dev"], { cwd: path.join(root, "backend"), env: apiEnv });

  await waitFor("the web app", () => httpOk(`${webUrl}/api/health`), { timeoutMs: 120000 });

  const health = await fetch(`${webUrl}/api/health`).then((r) => r.json()).catch(() => null);
  const pids = children.map(({ name, child }) => ({ name, pid: child.pid }));
  saveRunning(pids);

  ok(`database: ${dbKind === "external" ? "MySQL (external server)" : "bundled MySQL-compatible engine"}`);
  ok(`AI service: ${health?.ai?.ok ? "ready" : aiStarted ? "starting" : "not running"}`);
  ok(`web app: ${webUrl}`);

  if (browser !== false && cfg.open) openBrowser(webUrl);

  console.log("");
  console.log("  Demo accounts (password Demo@123):");
  console.log("    admin@fixflow.com     manager@fixflow.com");
  console.log("    technician@fixflow.com  cashier@fixflow.com");
  console.log("");
  console.log(`  Logs: .data/logs/     Stop: "Stop FixFlow" (or Ctrl+C)`);
  console.log(`  Keep this window open while you use FixFlow.`);
  console.log("");

  // Keep the process alive; Ctrl+C (or closing the window) stops the services.
  await new Promise((resolve) => {
    const shutdown = () => resolve();
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    apiChild.on("exit", () => {
      if (!shuttingDown) {
        warn("the web app stopped unexpectedly — see .data/logs/api.log");
        resolve();
      }
    });
  });

  await stop();
  process.exit(0);
}

/**
 * Stops only the services this process started. Used by short commands
 * (backup, reset, set-password) so they never touch a running FixFlow.
 */
async function stopOwn() {
  shuttingDown = true;
  for (const { child } of children) if (child.pid) killProcess(child.pid);
}

async function stop({ silent = false } = {}) {
  shuttingDown = true;
  const running = readRunning();
  const pids = new Set((running?.pids ?? []).map((entry) => entry.pid).filter(Boolean));
  for (const { child } of children) if (child.pid) pids.add(child.pid);

  if (pids.size === 0) {
    if (!silent) info("nothing is running");
  } else {
    for (const pid of pids) killProcess(pid);
    if (!silent) ok("stopped all FixFlow services");
  }
  try {
    fs.rmSync(pidFile, { force: true });
  } catch {
    /* ignore */
  }
}

async function status() {
  const dbUp = await portOpen(cfg.db.host, cfg.db.port);
  const aiUp = await httpOk(`http://127.0.0.1:${cfg.aiPort}/health`);
  const appPort = fs.existsSync(path.join(root, "frontend", "dist", "index.html")) ? cfg.appPort : cfg.apiPort;
  const appUp = await httpOk(`http://127.0.0.1:${appPort}/api/health`);
  console.log(`database  ${dbUp ? "running" : "stopped"}   (${cfg.db.host}:${cfg.db.port})`);
  console.log(`AI service ${aiUp ? "running" : "stopped"}   (port ${cfg.aiPort})`);
  console.log(`web app    ${appUp ? "running" : "stopped"}   (http://localhost:${appPort})`);
  if (appUp) {
    const health = await fetch(`http://127.0.0.1:${appPort}/api/health`).then((r) => r.json()).catch(() => null);
    if (health) {
      console.log(`database   ${health.database?.ok ? "connected" : "unavailable"} (${health.database?.name})`);
      console.log(`AI model   ${health.ai?.ok ? "ready" : "unavailable"}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

async function main() {
  const [command = "start", ...rest] = process.argv.slice(2);
  const flags = new Set(rest.filter((item) => item.startsWith("--")));
  const positional = rest.filter((item) => !item.startsWith("--"));

  switch (command) {
    case "setup":
      await setup();
      break;
    case "start":
      await start({ browser: !flags.has("--no-browser") });
      break;
    case "stop":
      await stop();
      break;
    case "restart":
      await stop({ silent: true });
      await sleep(800);
      await start({ browser: !flags.has("--no-browser") });
      break;
    case "status":
      await status();
      break;
    case "backup": {
      const target = positional[0];
      if (!(await portOpen(cfg.db.host, cfg.db.port))) {
        warn("database is not running — starting it for the backup…");
        await ensureDatabase();
      }
      const cli = backendCliArgs("backup");
      await runStep("creating backup", cli.cmd, target ? [...cli.args, target] : cli.args, { cwd: cli.cwd });
      break;
    }
    case "restore": {
      if (!positional[0]) throw new Error("usage: fixflow.mjs restore <backup-file.json>");
      if (!(await portOpen(cfg.db.host, cfg.db.port))) await ensureDatabase();
      const cli = backendCliArgs("restore");
      await runStep("restoring backup", cli.cmd, [...cli.args, positional[0]], { cwd: cli.cwd });
      break;
    }
    case "reset": {
      if (!flags.has("--yes")) {
        console.log("This deletes every business record (customers, repairs, sales, stock…) but keeps user accounts,");
        console.log("branches and business settings. Run again with --yes to confirm:");
        console.log("  node scripts/fixflow.mjs reset --yes");
        break;
      }
      if (!(await portOpen(cfg.db.host, cfg.db.port))) await ensureDatabase();
      const cli = backendCliArgs("reset-business");
      await runStep("clearing business records", cli.cmd, [...cli.args, "--yes"], { cwd: cli.cwd });
      break;
    }
    case "set-password": {
      const [email, password] = positional;
      if (!email || !password) throw new Error('usage: fixflow.mjs set-password <email> "<new password>"');
      if (!(await portOpen(cfg.db.host, cfg.db.port))) await ensureDatabase();
      const cli = backendCliArgs("set-password");
      await runStep("updating password", cli.cmd, [...cli.args, email, password], { cwd: cli.cwd });
      break;
    }
    case "url":
      console.log(`http://localhost:${cfg.appPort}`);
      break;
    default:
      console.log(`unknown command "${command}"`);
      console.log("usage: fixflow.mjs <setup|start|stop|restart|status|backup|restore|reset|set-password|url>");
      process.exitCode = 2;
  }
}

// Short commands (setup, backup, reset…) must not leave service processes
// behind if the user presses Ctrl+C.
if (!["start", "restart"].includes(process.argv[2] ?? "start")) {
  process.on("SIGINT", () => {
    void stopOwn().finally(() => process.exit(130));
  });
}

main()
  .then(async () => {
    // "start" keeps running (it waits for Ctrl+C); every other command stops
    // any service it started and exits cleanly.
    const command = process.argv[2] ?? "start";
    if (command !== "start" && command !== "restart") {
      await stopOwn();
      process.exit(0);
    }
  })
  .catch(async (error) => {
    fail(error instanceof Error ? error.message : String(error));
    await stopOwn();
    process.exit(1);
  });
