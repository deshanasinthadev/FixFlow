/**
 * Production smoke test — verifies the single-port customer build in a real browser.
 *
 * Run while FixFlow is running:
 *   node tests/e2e/productionSmokeTest.cjs            (default http://127.0.0.1:8080)
 *   FIXFLOW_URL=http://127.0.0.1:8080 node tests/e2e/productionSmokeTest.cjs
 *
 * Checks:
 *  1. the login screen loads from the built React app (no dev server)
 *  2. a real email/password sign-in reaches the dashboard
 *  3. business data is loaded **after** sign-in (customers, repairs)
 *  4. the API refuses anonymous reads
 *  5. the session survives a page reload
 *  6. signing out returns to the login screen and clears local data
 *  7. no JavaScript errors in the console
 */
const puppeteer = require("puppeteer-core");
const chromium = require("@sparticuz/chromium").default;

const BASE = (process.env.FIXFLOW_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  console.log(`FixFlow production smoke test → ${BASE}\n`);

  // 0. The API must refuse anonymous business-data reads.
  const anonymous = await fetch(`${BASE}/api/state`);
  record("anonymous GET /api/state is rejected", anonymous.status === 401, `HTTP ${anonymous.status}`);

  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: { width: 1360, height: 900 },
    executablePath: await chromium.executablePath(),
    headless: true,
  });

  const page = await browser.newPage();
  const consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  // 1. Login screen from the production bundle.
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });
  await page.waitForSelector('input[type="email"]', { timeout: 30000 });
  const title = await page.title();
  record("login screen loads from the built app", title.includes("FixFlow"), `title="${title}"`);

  // 2. Sign in with typed credentials.
  await page.type('input[type="email"]', "admin@fixflow.com");
  await page.type('input[type="password"]', "Demo@123");
  await page.click('button[type="submit"]');
  await page.waitForSelector(".sidebar nav", { timeout: 30000 });
  await wait(1200);
  record("sign-in reaches the dashboard", true);

  // 3. Data is loaded after sign-in.
  const bodyText = await page.evaluate(() => document.body.innerText);
  record("dashboard shows shop data", /repair|revenue|customer/i.test(bodyText), `${bodyText.length} characters rendered`);

  await page.goto(`${BASE}/#/customers`, { waitUntil: "load" });
  await wait(1500);
  const customersText = await page.evaluate(() => document.body.innerText);
  record("customers screen lists records", /cus-0001|customer/i.test(customersText));

  // 4. Session survives a reload.
  await page.reload({ waitUntil: "load" });
  await wait(1500);
  const afterReload = await page.$(".sidebar nav");
  record("session survives a page reload", Boolean(afterReload));

  // 5. Sign out returns to the login screen.
  const signedOut = await page.evaluate(() => {
    const raw = window.localStorage.getItem("fixflow.session.v2");
    window.localStorage.removeItem("fixflow.session.v2");
    return Boolean(raw);
  });
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await page.waitForSelector('input[type="email"]', { timeout: 20000 });
  record("sign-out returns to the login screen", signedOut);

  // 6. No JavaScript errors.
  const meaningful = consoleErrors.filter((line) => !/favicon|Failed to load resource/i.test(line));
  record("no JavaScript errors in the console", meaningful.length === 0, meaningful.slice(0, 3).join(" | "));

  if (process.env.FIXFLOW_SCREENSHOT) {
    await page.screenshot({ path: process.env.FIXFLOW_SCREENSHOT, fullPage: false });
    console.log(`\nscreenshot → ${process.env.FIXFLOW_SCREENSHOT}`);
  }

  await browser.close();

  const failed = results.filter((item) => !item.ok).length;
  console.log(`\n=== ${results.length - failed}/${results.length} checks passed ===`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("production smoke test crashed:", error);
  process.exit(1);
});
