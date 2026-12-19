#!/usr/bin/env node
/**
 * Builds the customer release: a folder (and a zip) that runs FixFlow on a
 * shop PC with one double-click.
 *
 *   node scripts/package-release.mjs                 # folder + zip, Windows wheels
 *   node scripts/package-release.mjs --no-wheels     # smaller, downloads Python packages on install
 *   node scripts/package-release.mjs --no-zip        # folder only
 *
 * Output:
 *   release/FixFlow-<version>/            the deployable folder
 *   release/FixFlow-<version>-win64.zip   hand this file to the customer
 *
 * What goes inside:
 *   • frontend/dist          the built React app (no dev server, no npm install)
 *   • backend/dist           the bundled API (two .mjs files) + production node_modules
 *   • ai/                    FastAPI service, trained models, requirements
 *   • scripts/               service manager + bundled database engine
 *   • FixFlow.bat            double-click launcher (Windows)
 *   • FixFlow.sh             launcher for Linux/macOS
 *   • docs/                  installation guide (English + Sinhala)
 *   • wheels/                (optional) offline Python packages for Windows
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const withWheels = !args.includes("--no-wheels");
const makeZip = !args.includes("--no-zip");
const isWin = process.platform === "win32";

const version = JSON.parse(fs.readFileSync(path.join(root, "backend", "package.json"), "utf8")).version;
const releaseRoot = path.join(root, "release");
const appDir = path.join(releaseRoot, `FixFlow-${version}`);

const step = (text) => console.log(`\n\u001b[1m== ${text}\u001b[0m`);
const ok = (text) => console.log(`   \u001b[32m✓\u001b[0m ${text}`);
const warn = (text) => console.log(`   \u001b[33m!\u001b[0m ${text}`);

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd: options.cwd ?? root,
    stdio: options.quiet ? "ignore" : "inherit",
    shell: isWin && command.endsWith(".cmd"),
    env: options.env ?? process.env,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${commandArgs.join(" ")} failed (exit ${result.status})`);
  }
}

function copy(from, to, filter) {
  const source = path.join(root, from);
  if (!fs.existsSync(source)) {
    warn(`missing ${from} — skipped`);
    return;
  }
  const destination = path.join(appDir, to ?? from);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true, filter });
}

// ---------------------------------------------------------------------------
// 1. Build the app
// ---------------------------------------------------------------------------
step("Building the React app");
if (!fs.existsSync(path.join(root, "frontend", "node_modules"))) {
  throw new Error("frontend/node_modules is missing — run `npm install` in frontend/ first");
}
// The customer build hides the one-click demo logins (starter credentials are
// documented in README-FIRST.txt instead of being shown on the sign-in screen).
run(isWin ? "npm.cmd" : "npm", ["run", "build"], {
  cwd: path.join(root, "frontend"),
  env: { ...process.env, VITE_HIDE_DEMO_ACCOUNTS: "true" },
});
ok("frontend/dist built (customer sign-in screen)");

step("Building the API bundle");
run(isWin ? "npm.cmd" : "npm", ["run", "build"], { cwd: path.join(root, "backend") });
ok("backend/dist built");

// ---------------------------------------------------------------------------
// 2. Assemble the folder
// ---------------------------------------------------------------------------
step(`Creating release/FixFlow-${version}`);
fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });

for (const file of ["FixFlow.bat", "Stop FixFlow.bat", "Setup FixFlow.bat", "FixFlow.sh", "README-FIRST.txt", "README.md"]) {
  if (fs.existsSync(path.join(root, file))) fs.copyFileSync(path.join(root, file), path.join(appDir, file));
}
if (!isWin) fs.chmodSync(path.join(appDir, "FixFlow.sh"), 0o755);

copy("backend/src", "backend/src");
for (const file of ["package.json", "package-lock.json", "tsconfig.json", ".env.example"]) {
  fs.copyFileSync(path.join(root, "backend", file), path.join(appDir, "backend", file));
}
copy("backend/dist", "backend/dist");
copy("frontend/dist", "frontend/dist");
copy("database", "database");
copy("ai", "ai", (source) => {
  const name = path.basename(source);
  if (name === ".venv" || name === "__pycache__" || name === ".pytest_cache") return false;
  return true;
});
copy("scripts/fixflow.mjs", "scripts/fixflow.mjs");
copy("scripts/database", "scripts/database");
copy("scripts/windows-shortcut.ps1", "scripts/windows-shortcut.ps1");
copy("scripts/package-release.mjs", "scripts/package-release.mjs");
copy("tests", "tests", (source) => {
  const name = path.basename(source);
  return name !== "node_modules" && name !== "package-lock.json";
});

for (const doc of [
  "DEPLOYMENT_GUIDE.md",
  "CUSTOMER_GUIDE_SI.md",
  "STARTUP_GUIDE.md",
  "DATABASE_GUIDE.md",
  "AI_IMPLEMENTATION_GUIDE.md",
]) {
  const from = path.join(root, "docs", doc);
  if (!fs.existsSync(from)) continue;
  fs.mkdirSync(path.join(appDir, "docs"), { recursive: true });
  fs.copyFileSync(from, path.join(appDir, "docs", doc));
}
ok("application files copied");

// Production dependencies only — no build tools, no platform-specific binaries.
step("Installing production dependencies (backend)");
run(isWin ? "npm.cmd" : "npm", ["ci", "--omit=dev", "--no-audit", "--no-fund"], {
  cwd: path.join(appDir, "backend"),
  quiet: true,
});
ok(`backend/node_modules (${fs.readdirSync(path.join(appDir, "backend", "node_modules")).length} packages)`);

// ---------------------------------------------------------------------------
// 3. Offline Python packages (optional but recommended for Windows)
// ---------------------------------------------------------------------------
const requirements = ["ai/requirements.txt", "ai/requirements-embedded.txt"];
if (withWheels) {
  step("Downloading Python packages for offline install (Windows, 64-bit)");
  const wheelDir = path.join(appDir, "wheels");
  fs.mkdirSync(wheelDir, { recursive: true });
  const python = process.env.FIXFLOW_PYTHON || "python3";
  const wheelArgs = [
    "-m", "pip", "download",
    "--only-binary=:all:",
    "--platform", "win_amd64",
    "--python-version", "3.11",
    "--implementation", "cp",
    "--dest", wheelDir,
  ];
  for (const file of requirements) wheelArgs.push("-r", path.join(appDir, file));
  try {
    run(python, wheelArgs, { quiet: false });
    const size = fs.readdirSync(wheelDir).reduce((sum, name) => sum + fs.statSync(path.join(wheelDir, name)).size, 0);
    ok(`${fs.readdirSync(wheelDir).length} packages (${(size / 1024 / 1024).toFixed(0)} MB) — installer works without internet`);
  } catch (error) {
    warn(`could not download the offline packages (${error.message.split("\n")[0]})`);
    warn("the release still works, but the installer will need internet access");
    fs.rmSync(wheelDir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// 4. Extra files for the customer
// ---------------------------------------------------------------------------
step("Writing release information");
const info = [
  `FixFlow ${version}`,
  `Built: ${new Date().toISOString()}`,
  `Built on: ${process.platform} ${process.arch}`,
  `Node.js: ${process.version}`,
  `Offline Python packages: ${fs.existsSync(path.join(appDir, "wheels")) ? "yes (Windows 64-bit)" : "no — internet needed on first run"}`,
  "",
  "Start: double-click FixFlow.bat (Windows) or ./FixFlow.sh (Linux/macOS).",
  "",
].join("\n");
fs.writeFileSync(path.join(appDir, "BUILD-INFO.txt"), info);
ok("BUILD-INFO.txt");

const sizeOf = (dir) => {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? sizeOf(full) : fs.statSync(full).size;
  }
  return total;
};
ok(`folder size ${(sizeOf(appDir) / 1024 / 1024).toFixed(1)} MB`);

// ---------------------------------------------------------------------------
// 5. Zip
// ---------------------------------------------------------------------------
if (makeZip) {
  step("Creating the zip file");
  const zipName = `FixFlow-${version}${withWheels ? "-win64" : ""}.zip`;
  const zipPath = path.join(releaseRoot, zipName);
  fs.rmSync(zipPath, { force: true });

  if (isWin) {
    run("powershell", [
      "-NoProfile",
      "-Command",
      `Compress-Archive -Path '${appDir}' -DestinationPath '${zipPath}' -Force`,
    ]);
  } else {
    run("zip", ["-r", "-q", zipPath, path.basename(appDir)], { cwd: releaseRoot });
  }
  ok(`${zipName} (${(fs.statSync(zipPath).size / 1024 / 1024).toFixed(1)} MB)`);
}

console.log(`\n\u001b[32mRelease ready:\u001b[0m ${path.relative(root, appDir)}`);
console.log("Give the customer the folder (or the zip), then follow docs/DEPLOYMENT_GUIDE.md.\n");
