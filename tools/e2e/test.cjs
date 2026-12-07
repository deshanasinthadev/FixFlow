/**
 * FixFlow end-to-end browser test (puppeteer-core + Chromium from npm).
 *
 * Usage:
 *   node test.cjs main    — full walkthrough, creates demo records, screenshots
 *   node test.cjs verify  — after service restarts: verify records survived
 *
 * Screenshots land in docs/evidence/. Results print as a PASS/FAIL summary.
 */
const puppeteer = require("puppeteer-core");
const chromium = require("@sparticuz/chromium").default;
const fs = require("fs");
const path = require("path");

const BASE = process.env.FIXFLOW_URL || "http://127.0.0.1:8443";
const SHOTS = path.join(__dirname, "..", "..", "docs", "evidence");
const CHECKPOINT = path.join(__dirname, "..", "..", ".data", "e2e-checkpoint.json");
const VIEW = { width: 1360, height: 900 };

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  console.log(`      screenshot: docs/evidence/${name}.png`);
}

async function clickByText(page, selector, text) {
  const clicked = await page.evaluate(
    (sel, label) => {
      const nodes = [...document.querySelectorAll(sel)];
      const node = nodes.find((el) => el.textContent.trim().includes(label));
      if (node) {
        node.click();
        return true;
      }
      return false;
    },
    selector,
    text,
  );
  return clicked;
}

async function field(page, labelText) {
  const handle = await page.evaluateHandle((label) => {
    const labels = [...document.querySelectorAll("label.field")];
    const match = labels.find((el) => el.querySelector(".field-label")?.textContent.trim().startsWith(label));
    return match ? match.querySelector("input, textarea, select") : null;
  }, labelText);
  return handle.asElement();
}

async function fillField(page, labelText, value) {
  const el = await field(page, labelText);
  if (!el) throw new Error(`field not found: ${labelText}`);
  await el.click();
  await el.type(value);
}

async function setSelect(page, labelText, value) {
  const el = await field(page, labelText);
  if (!el) throw new Error(`select not found: ${labelText}`);
  await el.evaluate((node, v) => {
    node.value = v;
    node.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

async function navTo(page, label) {
  const ok = await clickByText(page, ".nav-item", label);
  if (!ok) throw new Error(`nav item not found: ${label}`);
  await new Promise((r) => setTimeout(r, 600));
}

async function mainText(page) {
  return page.evaluate(() => document.querySelector("main")?.innerText ?? document.body.innerText);
}

async function login(page, demoRoleIndex) {
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });
  await page.waitForSelector(".demo-roles button, .sidebar nav", { timeout: 30000 });
  const alreadyIn = await page.$(".sidebar nav");
  if (alreadyIn) return;
  if (demoRoleIndex !== undefined) {
    await page.waitForSelector(".demo-roles button");
    await page.evaluate((index) => {
      const buttons = [...document.querySelectorAll(".demo-roles button")];
      buttons[index]?.click();
    }, demoRoleIndex);
  }
  await page.click('button[type="submit"]');
  await page.waitForSelector(".sidebar nav", { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 800));
}

async function logout(page) {
  await page.evaluate(() => {
    window.localStorage.removeItem("fixflow.session.v2");
  });
}

async function walkAllPages(page) {
  const items = await page.evaluate(() => [...document.querySelectorAll(".nav-item")].map((el) => el.title));
  const pages = [];
  for (const label of items) {
    try {
      await navTo(page, label);
      const text = await mainText(page);
      const populated =
        !text.includes("still to be built") &&
        !text.includes("Page not found") &&
        text.trim().length > 80;
      pages.push({ label, populated, sample: text.trim().slice(0, 90).replace(/\n/g, " ") });
      record(`page renders with data: ${label}`, populated, populated ? "" : "empty or placeholder");
    } catch (error) {
      pages.push({ label, populated: false, sample: String(error) });
      record(`page renders with data: ${label}`, false, String(error));
    }
  }
  return pages;
}

async function runMain(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (err) => record("no browser console errors", false, String(err)));

  // --- login screen ---
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await page.waitForSelector(".demo-roles button");
  await shot(page, "01-login-screen");

  // --- admin login ---
  await login(page, 0);
  record("admin login", true);
  await shot(page, "02-dashboard");

  // --- walk every sidebar page ---
  const pages = await walkAllPages(page);

  // --- screenshots of key populated pages ---
  await navTo(page, "Repairs");
  await shot(page, "03-repairs");
  await navTo(page, "POS");
  await shot(page, "04-pos");

  // --- create a new customer through the UI ---
  const stamp = String(Date.now()).slice(-8);
  const customerName = `E2E Test Customer ${stamp}`;
  const customerPhone = `+94 77 ${stamp}`;
  await navTo(page, "Customers");
  const clickedNew = await clickByText(page, "button", "New Customer");
  record("customers: open create dialog", clickedNew);
  await page.waitForSelector(".modal");
  await fillField(page, "Full name", customerName);
  await fillField(page, "Phone", customerPhone);
  await fillField(page, "Email", `e2e.${stamp}@test.lk`);
  await fillField(page, "Address", "12 Galle Road, Colombo 03");
  await shot(page, "05-new-customer-dialog");
  await clickByText(page, "button", "Save customer");
  await new Promise((r) => setTimeout(r, 900));
  const customerText = await mainText(page);
  record("customer created and listed", customerText.includes(customerName), customerName);
  await shot(page, "06-customers-after-create");

  // --- create a new repair through the UI ---
  const repairCustomer = `E2E Repair Cust ${stamp}`;
  await navTo(page, "New Repair");
  await fillField(page, "Customer name", repairCustomer);
  await fillField(page, "Phone number", `+94 71 ${stamp}`);
  await setSelect(page, "Branch", "br-colombo");
  await clickByText(page, "button", "Continue");
  await new Promise((r) => setTimeout(r, 400));
  await fillField(page, "Brand", "Asus");
  await fillField(page, "Model", "Zenbook 14");
  await fillField(page, "Serial / IMEI", `E2E-${stamp}`);
  await clickByText(page, "button", "Continue");
  await new Promise((r) => setTimeout(r, 400));
  await fillField(page, "Customer-reported issue", "E2E test: laptop overheats and shuts down under load.");
  await clickByText(page, "button", "Continue");
  await new Promise((r) => setTimeout(r, 400));
  await shot(page, "07-new-repair-review");
  await clickByText(page, "button", "Create repair");
  await new Promise((r) => setTimeout(r, 1200));
  const repairsText = await mainText(page);
  record("repair created and listed", repairsText.includes(repairCustomer), repairCustomer);
  await shot(page, "08-repairs-after-create");

  // --- complete a POS sale ---
  await navTo(page, "POS");
  await page.waitForSelector("main button.card");
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll("main button.card")].filter((el) => !el.disabled);
    cards[0]?.click();
    cards[1]?.click();
  });
  await new Promise((r) => setTimeout(r, 300));
  await shot(page, "09-pos-cart");
  await clickByText(page, "button", "Complete sale");
  await new Promise((r) => setTimeout(r, 1200));
  const saleModalText = await page.evaluate(() => document.querySelector(".modal")?.innerText ?? "");
  const saleMatch = saleModalText.match(/POS-\d{4}-\d+/);
  record("POS sale completed", Boolean(saleMatch), saleMatch ? saleMatch[0] : saleModalText.slice(0, 80));
  await shot(page, "10-pos-sale-complete");
  await clickByText(page, ".modal button", "Close").catch(() => undefined);

  // --- AI diagnosis ---
  await navTo(page, "AI Diagnosis");
  await fillField(page, "Device Type", "laptop");
  await fillField(page, "Brand", "Dell");
  await fillField(page, "Model", "Latitude 5420");
  await fillField(page, "Customer Complaint", "Battery drains fast and shuts down unexpectedly.");
  await clickByText(page, "button", "Run AI Diagnosis");
  await new Promise((r) => setTimeout(r, 1500));
  const aiText = await mainText(page);
  record("AI diagnosis produced causes", aiText.includes("Battery end of life") || aiText.toLowerCase().includes("likely"), "");
  await shot(page, "11-ai-diagnosis");

  // --- finance / reports screenshots ---
  await navTo(page, "Finance");
  await shot(page, "12-finance-pnl");
  await navTo(page, "Invoices");
  await shot(page, "13-invoices");
  await navTo(page, "Inventory");
  await shot(page, "14-inventory");
  await navTo(page, "Warranties");
  await shot(page, "15-warranties");
  await navTo(page, "Reports");
  await shot(page, "16-reports");
  await navTo(page, "Notifications");
  await shot(page, "17-notifications");
  await navTo(page, "Audit Logs");
  await shot(page, "18-audit");

  // --- refresh persistence (same browser) ---
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(".sidebar nav", { timeout: 20000 });
  await navTo(page, "Customers");
  const afterRefresh = await mainText(page);
  record("records survive page refresh", afterRefresh.includes(customerName), customerName);

  // --- logout / login persistence ---
  await logout(page);
  await login(page, 0);
  await navTo(page, "Customers");
  const afterLogin = await mainText(page);
  record("records survive logout/login", afterLogin.includes(customerName), customerName);
  await navTo(page, "Sales History");
  const salesText = await mainText(page);
  record("POS sale visible in Sales History", salesText.includes(saleMatch?.[0] ?? "POS-"), saleMatch?.[0] ?? "");
  await shot(page, "19-sales-history");

  // --- customer portal ---
  await logout(page);
  await login(page, 4);
  const portalText = await mainText(page);
  record("customer portal loads for customer account", portalText.length > 80);
  await shot(page, "20-customer-portal");

  fs.mkdirSync(path.dirname(CHECKPOINT), { recursive: true });
  fs.writeFileSync(
    CHECKPOINT,
    JSON.stringify({ customerName, customerPhone, repairCustomer, saleNumber: saleMatch?.[0] ?? "", pages }, null, 2),
  );
  return { customerName, saleNumber: saleMatch?.[0] ?? "" };
}

async function runVerify(browser) {
  const checkpoint = JSON.parse(fs.readFileSync(CHECKPOINT, "utf8"));
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  await login(page, 0);
  record("admin login after restart", true);

  await navTo(page, "Dashboard");
  await shot(page, "21-after-restart-dashboard");
  await navTo(page, "Customers");
  const customersText = await mainText(page);
  record("customer record survived service restart", customersText.includes(checkpoint.customerName), checkpoint.customerName);
  await shot(page, "22-after-restart-customers");
  await navTo(page, "Sales History");
  const salesText = await mainText(page);
  record("POS sale survived service restart", salesText.includes(checkpoint.saleNumber), checkpoint.saleNumber);
  await shot(page, "23-after-restart-sales");
  await navTo(page, "Repairs");
  const repairsText = await mainText(page);
  record("repair survived service restart", repairsText.includes(checkpoint.repairCustomer), checkpoint.repairCustomer);
  await shot(page, "24-after-restart-repairs");
}

(async () => {
  const phase = process.argv[2] ?? "main";
  // Extract the bundled NSS/NSPR shared libraries and make them visible.
  const sparticuz = require("@sparticuz/chromium");
  await chromium.executablePath();
  await sparticuz
    .inflate(path.join(__dirname, "node_modules", "@sparticuz", "chromium", "bin", "al2023.tar.br"))
    .catch(() => undefined);
  const extraLib = "/tmp/al2023/lib";
  process.env.LD_LIBRARY_PATH = `${extraLib}${process.env.LD_LIBRARY_PATH ? `:${process.env.LD_LIBRARY_PATH}` : ""}`;

  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: VIEW,
    executablePath: await chromium.executablePath(),
    headless: true,
  });
  try {
    if (phase === "verify") await runVerify(browser);
    else await runMain(browser);
  } catch (error) {
    record(`phase ${phase} completed`, false, error instanceof Error ? error.stack : String(error));
  } finally {
    await browser.close();
    const failed = results.filter((item) => !item.ok);
    console.log(`\n=== ${results.length - failed.length}/${results.length} checks passed ===`);
    if (failed.length > 0) {
      failed.forEach((item) => console.log(`  FAILED: ${item.name} ${item.detail}`));
      process.exit(1);
    }
  }
})();
