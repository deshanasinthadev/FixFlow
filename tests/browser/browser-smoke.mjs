import { spawn } from "node:child_process"
import { mkdtemp, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import assert from "node:assert/strict"
import { runOperationsAudit } from "./connected-operations.mjs"
import { runNextDemoAudit } from "./next-demo.mjs"
import { verifyDemoVisibility } from "./demo-visibility.mjs"
const base = new URL(process.argv[2] ?? "http://127.0.0.1:4179/")
const visibility = process.argv.some((value) => value === "--connected-visible" || value === "--next-visible")
const nextDemo = process.argv.includes("--next-demo") || process.argv.includes("--next-visible")
assert(
  ["127.0.0.1", ...(nextDemo ? ["localhost"] : [])].includes(base.hostname),
  "Smoke tests must use a local FixFlow instance",
)
const profile = await mkdtemp(join(tmpdir(), "fixflow-audit-"))
const chrome = spawn(
  process.env.FIXFLOW_CHROME_PATH ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  [
    "--headless=new",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--no-first-run",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { windowsHide: true, stdio: process.env.FIXFLOW_CHROME_DEBUG ? "inherit" : "ignore" },
)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(check, message) {
  for (let i = 0; i < 150; i++) {
    const result = await check()
    if (result) return result
    await sleep(100)
  }
  throw new Error(message)
}
const keepAlive = setInterval(() => {}, 1000)
let socket
try {
  const port = await until(
    async () =>
      (
        await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(
          () => "",
        )
      ).split(/\r?\n/)[0],
    "Chrome debugging port unavailable",
  )
  const tabs = await fetch("http://127.0.0.1:" + port + "/json/list").then(
    (r) => r.json(),
  )
  socket = new WebSocket(
    tabs.find((t) => t.type === "page").webSocketDebuggerUrl,
  )
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = (event) => reject(new Error(event.message || "Could not connect to Chrome DevTools"))
  })
  let id = 0
  const pending = new Map()
  const errors = []
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) pending.get(message.id)?.(message)
    if (message.method === "Runtime.exceptionThrown")
      errors.push(
        message.params.exceptionDetails.exception?.description ??
          message.params.exceptionDetails.text,
      )
    if (process.argv.some((arg) => ["--demo", "--audit-operations", "--next-demo"].includes(arg)) && message.method === "Runtime.consoleAPICalled" && message.params.type === "error")
      errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "))
    if (message.method === "Network.responseReceived") {
      const { status, url } = message.params.response
      if (url.includes("/api/") && (status === 404 || status >= 500))
        errors.push(`API response ${status} from ${new URL(url).pathname}`)
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id
      pending.set(key, (message) => {
        pending.delete(key)
        if (message.error) reject(new Error(message.error.message))
        else resolve(message.result)
      })
      socket.send(JSON.stringify({ id: key, method, params }))
      setTimeout(() => {
        if (pending.delete(key)) reject(new Error(method + ` timed out`))
      }, nextDemo || visibility ? 25000 : 8000).unref()
    })
  const run = async (expression) => {
    const response = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (response.exceptionDetails)
      throw new Error(
        expression + " => " + response.exceptionDetails.exception?.description,
      )
    return response.result.value
  }
  const has = (value) =>
    until(
      () =>
        run("document.body?.innerText.includes(" + JSON.stringify(value) + ")"),
      value,
    )
  const button = async (label) =>
    until(
      () => run(`(() => {
        const match = [...document.querySelectorAll("button")].find(b => !b.disabled && b.textContent.trim() === ${JSON.stringify(label)})
        if (!match) return false
        match.click()
        return true
      })()`),
      label,
    )
  const login = async (role) => {
    await has("Prototype demo accounts")
    await run(
      'Array.from(document.querySelectorAll(".demo-roles button")).find(b=>b.querySelector("strong").textContent===' +
        JSON.stringify(role) +
        ").click()",
    )
    await button("Sign In")
    await until(() => run('!!document.querySelector(".topbar .profile")'), role)
  }
  const logout = async () => {
    await run('document.querySelector(".topbar .profile").click()')
    await button("Logout")
    await has("Sign in to FixFlow")
  }
  const input = (selector, value) =>
    run(
      "(()=>{const input=document.querySelector(" +
        JSON.stringify(selector) +
        '); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,' +
        JSON.stringify(value) +
        ');input.dispatchEvent(new Event("input",{bubbles:true}));})()',
    )
  const prototypeCatalog = []
  const collectPrototypeControls = async (role, page) => {
    if (!process.env.FIXFLOW_PROTOTYPE_EVIDENCE) return
    const controls = await run(`[...document.querySelectorAll('main :is(button,input,select,textarea,summary,a[href],[role=button])')]
      .filter(el => el.getClientRects().length).map(el => ({
        kind: el.tagName.toLowerCase(), label: el.getAttribute('aria-label') || el.title ||
          el.labels?.[0]?.childNodes[0]?.textContent?.trim() || el.placeholder || el.textContent.trim(),
        disabled: !!el.disabled
      }))`)
    prototypeCatalog.push({ role, page, controls })
  }
  const sweepNavigation = async (role) => {
    const links = await run(
      'Array.from(document.querySelectorAll(".sidebar nav button")).map(button => button.title)',
    )
    await collectPrototypeControls(role, "Dashboard")
    for (const title of links) {
      if (title === "Dashboard") continue
      await run(
        'Array.from(document.querySelectorAll(".sidebar nav button")).find(button => button.title === ' +
          JSON.stringify(title) +
          ").click()",
      )
      await until(
        () =>
          run(
            'document.querySelector("main h1")?.textContent === ' +
              JSON.stringify(title),
          ),
        title,
      )
      assert(
        await run('!document.querySelector("main [role=alert]")'),
        `Unexpected alert on ${title}`,
      )
      if (process.env.FIXFLOW_PROTOTYPE_EVIDENCE) await new Promise((resolve) => setTimeout(resolve, 100))
      await collectPrototypeControls(role, title)
    }
    return links.length
  }
  await send("Page.enable")
  await send("Runtime.enable")
  if (nextDemo || visibility || process.argv.some((arg) => ["--demo", "--audit-operations"].includes(arg))) await send("Network.enable")
  const startupAt = performance.now()
  await send("Page.navigate", { url: base.href })
  await has(nextDemo ? "Welcome back" : "Sign in to FixFlow")
  const startupMs = performance.now() - startupAt
  if (visibility) {
    await verifyDemoVisibility({ run, send, has, until, button, input, errors, next: nextDemo })
  } else if (nextDemo) {
    assert.equal(process.env.FIXFLOW_DEMO_BROWSER_TEST, "isolated", "Use a separate seeded Next.js demo instance")
    await runNextDemoAudit({ run, send, has, until, button, input, errors, base })
  } else if (process.argv.includes("--audit-operations")) {
    assert.equal(process.env.FIXFLOW_DEMO_BROWSER_TEST, "isolated", "Use a separate seeded rehearsal database")
    await runOperationsAudit({ run, send, has, until, button, input, errors })
  } else if (process.argv.includes("--demo")) {
    assert.equal(process.env.FIXFLOW_DEMO_BROWSER_TEST, "isolated", "Use a separate seeded rehearsal database")
    await has("Demo Mode")
    const signIn = async (role, name) => {
      await has("Sign in to FixFlow")
      await input('input[name="email"]', role + "@fixflow.demo")
      await input('input[name="password"]', "FixFlow@123")
      await button("Sign in")
      await has(name + " · " + role)
    }
    const signOut = async () => {
      await button("Sign out")
      await has("Sign in to FixFlow")
    }
    const setField = (selector, value, fieldType) => run(`(() => {
      const field = document.querySelector(${JSON.stringify(selector)});
      const prototype = ${fieldType === "select" ? "HTMLSelectElement" : "HTMLTextAreaElement"}.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, ${JSON.stringify(value)});
      field.dispatchEvent(new Event('${fieldType === "select" ? "change" : "input"}', { bubbles: true }));
    })()`)
    const selectOption = async (selector, label) => {
      const value = await until(() => run(`Array.from(document.querySelector(${JSON.stringify(selector)})?.options ?? [])
        .find(option => option.textContent.includes(${JSON.stringify(label)}))?.value`), label)
      await setField(selector, value, "select")
    }
    const filterRepair = async (reference, status) => {
      await input('input[type="search"]', reference)
      await button(`Dell Inspiron 15 (live intake) · ${status}`)
      await has("Repair ID " + reference)
    }
    const chat = async (text, response) => {
      const previous = await run('document.querySelectorAll(".copilot-message.assistant").length')
      await setField(".copilot-input textarea", text, "textarea")
      await button("Send")
      await until(() => run(`(() => {
        const replies = document.querySelectorAll(".copilot-message.assistant")
        return replies.length > ${previous} && replies[replies.length - 1].textContent.includes(${JSON.stringify(response)})
      })()`), text + " → " + response)
    }
    await signIn("customer", "Nethmi Wijesinghe")
    await has("Your repair invoice is available.")
    await selectOption('select[name="deviceId"]', "Inspiron 15 (live intake)")
    await setField('textarea[name="complaint"]', "Laptop not turning on. No charging light with a compatible charger.", "textarea")
    await setField('select[name="priority"]', "high", "select")
    await button("Submit repair")
    const reference = await until(
      () => run('document.querySelector("main").innerText.match(/Repair ID ([a-f0-9-]{36})/)?.[1]'),
      "new repair reference",
    )
    await has("Your repair request was received.")
    await has("Priority high")
    await button("Sign out")

    await signIn("admin", "Malini Wickremaratne")
    await has("Weekly receipts in the last 90 days")
    await has("Technician workload")
    await button("Custom")
    const today = new Date().toISOString().slice(0, 10)
    await input('input[name="from"]', today)
    await input('input[name="through"]', today)
    await button("Apply dates")
    await has(today + " to " + today + " · UTC")
    const reportPeriod = 'label:has(select option[value="all"]) select'
    await setField(reportPeriod, "all", "select")
    await has("Repairs opened in period")
    await send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: profile })
    await button("Export report")
    const csv = await until(() => readFile(join(profile, "fixflow-report-all.csv"), "utf8").catch(() => ""), "downloaded report")
    assert.match(csv, /Recorded payments in LKR cents/)
    assert.match(csv, /Receipts .* LKR cents/)
    await input('label:has(input) input:where([value=""]):not([name]):not([type="search"])', "DEMO-DC-INSP15")
    await has("DEMO-DC-INSP15")
    await filterRepair(reference, "received")
    await button("Request diagnosis suggestion")
    await has("Live prediction for technician review")
    await has("DC input failure")
    await has("Estimated cost")
    await has("Estimated duration")
    await input('input[name="duration"]', "75")
    await input('input[name="skills"]', "motherboard, power")
    await button("Assign")
    await has("Assigned technician Dinuka Rathnayake")
    await button("FixFlow Copilot")
    await button("History")
    await has("Demo shift handover")
    await button("Demo shift handover")
    await has("Synthetic sample conversation.")
    await button("New chat")
    await chat("What is today's revenue?", "Measured business records")
    await chat("Which products sold the most this month?", "Top-selling products this month")
    await chat("Which repairs are taking too long?", "Overdue repairs visible to your account")
    await chat("Show all pending repairs.", "Repairs visible to your account")
    await chat("Which technician is available?", "Available technicians with remaining capacity")
    await chat("Show today's business summary.", "Measured business records")
    await chat("Which spare parts are low in stock?", "Matching inventory records")
    await chat("Ada revenue eka kiyada?", "Select karapu period eke business records")
    await chat("Stock adu products monawada?", "Match wena stock records")
    await chat("Recommend the best technician for a motherboard repair", "Recommended technician for a 75-minute laptop job")
    await button("Close")
    await signOut()

    await signIn("technician", "Dinuka Rathnayake")
    await has("Available for new repairs")
    assert.equal(await run('document.querySelector("input[name=capacity]").value'), "720")
    await button("FixFlow Copilot")
    await chat("What is my current workload?", "Your workload is")
    await button("Close")
    await filterRepair(reference, "received")
    await button("Move to diagnosing")
    await has("Move to repairing")
    await selectOption('select[name="part_id"]', "Dell Inspiron 15 DC-in jack")
    await input('input[name="quantity"]', "1")
    await button("Record part usage")
    await has("Part usage recorded.")
    await input('input[name="fault"]', "DC input failure")
    await setField('textarea[name="notes"]', "Confirmed faulty jack on the bench.", "textarea")
    await button("Save diagnosis review")
    await has("Confirmed faulty jack on the bench.")
    await button("Move to repairing")
    await has("Move to testing")
    await button("Move to testing")
    await has("Record quality check")
    await setField('form:has(select[name="result"]) textarea[name="notes"]', "Power and repeat charging verified.", "textarea")
    await button("Record quality check")
    await has("Passed · Power and repeat charging verified.")
    await button("Move to completed")
    await has("Dell Inspiron 15 (live intake) · completed")
    await setField('textarea[name="message"]', "Your laptop passed testing and is ready for collection.", "textarea")
    await button("Send message")
    await has("Your laptop passed testing and is ready for collection.")
    await signOut()

    await signIn("admin", "Malini Wickremaratne")
    await filterRepair(reference, "completed")
    await until(() => run('!!document.querySelector("input[name=labour_minor]")'), "invoice form")
    await input('input[name="labour_minor"]', "400000")
    await input('input[name="discount_minor"]', "20000")
    await button("Issue invoice")
    await has("Rs. 7,000")
    await input('input[name="amount_minor"]', "250000")
    await input('input[name="reference"]', "SIM-BROWSER-" + reference)
    await button("Record payment")
    await has("Rs. 4,500")
    const invoice = await run('[...document.querySelectorAll("main h4")].map(node=>node.textContent).find(text=>text.startsWith("Invoice #"))?.split("#")[1]')
    assert(invoice, 'Persisted repair invoice number')
    await button("Move to ready for collection")
    await has("Dell Inspiron 15 (live intake) · ready for collection")
    await button("Warranty")
    await button("Issue warranty")
    const invoiceOption = `select:has(option[value="${invoice}"])`
    await until(() => run(`Boolean(document.querySelector(${JSON.stringify(invoiceOption)}))`), "repair invoice available for warranty")
    await setField(invoiceOption, invoice, "select")
    await input('input[name="expiry"]', new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10))
    const terms = "QA coverage for the fitted charging jack " + reference
    await setField('textarea[name="terms"]', terms, "textarea")
    await button("Save warranty")
    await has("Warranty issued.")
    await has(terms)
    const warranty = await until(() => run('document.querySelector("main h3")?.textContent?.startsWith("WAR-") && document.querySelector("main h3").textContent'), 'issued warranty detail')
    await signOut()

    await signIn("customer", "Nethmi Wijesinghe")
    await filterRepair(reference, "ready for collection")
    await has("Rs. 4,500")
    await has("Your laptop passed testing and is ready for collection.")
    assert(await run('!document.querySelector("input[name=amount_minor]")'))
    await button("Mark as read")
    await button("Warranty")
    await until(() => run(`(() => {
      const row = [...document.querySelectorAll("main button")].find((el) => el.textContent.startsWith(${JSON.stringify(warranty)}))
      if (!row) return false
      row.click()
      return true
    })()`), "customer can open the issued warranty")
    await has(terms)
    await button("FixFlow Copilot")
    await button("History")
    await has("Demo history")
    await run('Array.from(document.querySelectorAll(".copilot-history button")).find(b => b.textContent.startsWith("Demo history")).click()')
    await has("Synthetic sample conversation.")
    await button("New chat")
    await chat("මගේ අලුත්වැඩියා තත්ත්වය", "ඔබගේ ගිණුමට පෙනෙන අලුත්වැඩියා.")
    await chat("mage repair eka hadalada", "Oyage account ekata penena repairs.")
    await chat("What is the status of my repair?", "Oyage account ekata penena repairs.")
    await selectOption(".copilot label select", "English")
    await chat("Show business revenue", "Your account cannot use that capability.")
    await button("New chat")
    await chat("My laptop is not turning on. What could be the problem?", "brand and model")
    await chat("Dell Inspiron 15", "What happens with a known compatible charger")
    await chat("The charging LED stays off.", "Preliminary suggestion.")
    await has("DC input failure")
    await chat("How much will the repair cost?", "Estimated cost")
    await chat("How long will the repair take?", "Estimated duration")
    await button("New chat")
    await selectOption(".copilot label select", "Auto")
    await chat("Mage laptop eka on wenne na.", "brand eka saha model eka")
    assert.equal(await run('document.querySelectorAll("[role=alert]").length'), 0)
    assert.deepEqual(errors, [])
    console.log("PASS Demo Mode and all three roles, registered intake, live Python diagnosis, smart allocation, status and checks, stock use, review, support, notifications, invoice, payment, filters, dashboard and CSV, English/Sinhala/Singlish Copilot and customer access boundaries.")
  } else if (process.argv.includes("--copilot")) {
    assert.equal(process.env.FIXFLOW_COPILOT_E2E, "isolated", "Use a fresh local test database")
    await button("Register as a customer")
    await has("Create a customer account")
    await input('input[name="name"]', 'Copilot QA')
    await input('input[name="email"]', `copilot-${Date.now()}@example.test`)
    await input('input[name="password"]', crypto.randomUUID())
    await button("Register")
    await has("FixFlow Copilot")
    await button("FixFlow Copilot")
    await has("Diagnose my device")
    await button("Create a repair request")
    const reply = async (text, expected) => {
      await run(`(() => {
        const input = document.querySelector('.copilot-input textarea');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,${JSON.stringify(text)});
        input.dispatchEvent(new Event('input',{bubbles:true}));
      })()`)
      await button("Send")
      await has(expected)
    }
    await has("What type of device")
    await reply("laptop", "brand and model")
    await reply("QA Fixture", "Describe the problem")
    await reply("Does not turn on", "compatible charger")
    await reply("No charging light", "Review this repair request")
    await button("Confirm")
    await has("Repair request submitted.")
    await button("New chat")
    await button("Track my repair")
    await has("Repairs visible to your account.")
    await has("QA Fixture")
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    assert.equal(await run("document.querySelector('.copilot').getBoundingClientRect().width <= window.innerWidth"), true)
    await button("Close")
    assert.deepEqual(errors, [])
    console.log("PASS Copilot customer registration, multistep draft, confirmation, scoped repair list and narrow viewport.")
    process.exitCode = 0
  } else {
  await button("Sign In")
  await has("Invalid email or password.")
  await login("Admin")
  await until(
    () => run('!!document.querySelector("select.branch-select")'),
    "branch selector",
  )
  const adminPages = await sweepNavigation("Admin")
  await button("Repairs")
  const first = await until(
    () =>
      run(
        'document.querySelector("button.more-btn")?.getAttribute("aria-label").slice(12)',
      ),
    "repair list",
  )
  await run('document.querySelector("button.more-btn").click()')
  await has("Repair workflow")
  assert((await run("location.hash")).endsWith(first))
  await send("Page.reload")
  await has("Repair workflow")
  await run('document.querySelector(".global-search").click()')
  await input(".command-input input", first)
  await until(
    () =>
      run(
        '!!document.querySelector(".search-section button small")?.textContent.includes(' +
          JSON.stringify(first) +
          ")",
      ),
    "search result",
  )
  await run('document.querySelector(".search-section button").click()')
  assert((await run("location.hash")).endsWith(first))
  await button("POS")
  await has("Current sale")
  assert.equal(await run("location.hash"), "#/admin/pos")
  await send("Page.reload")
  await until(
    () => run('!!document.querySelector(".cart-panel")'),
    "POS reload",
  )
  assert.equal(await run("location.hash"), "#/admin/pos")
  const sku = await until(
    () =>
      run(
        'document.querySelector(".product-card:has(button:not(:disabled)) p")?.textContent',
      ),
    "in-stock SKU",
  )
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "F2" })
  assert.equal(
    await run(
      'document.activeElement === document.querySelector(".pos-search input")',
    ),
    true,
  )
  await input(".pos-search input", sku)
  await until(
    () => run('document.querySelector(".pos-search input").value.length > 0'),
    "SKU entry",
  )
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter" })
  await has("1 item")
  await button("Card")
  const checkoutAt = performance.now()
  await run(
    'Array.from(document.querySelectorAll(".cart-panel button")).find(b=>b.textContent.trim().startsWith("Complete sale")).click()',
  )
  const receipt = await until(
    () =>
      run(
        'document.querySelector(".cart-panel [role=status]")?.textContent.match(/POS-[A-Z]+-[0-9]+-[0-9]+/)?.[0]',
      ),
    "completed sale receipt",
  )
  const checkoutMs = performance.now() - checkoutAt
  await button("Sales")
  await has(receipt)
  await send("Page.reload")
  await has(receipt)
  await button("AI Diagnosis")
  await has("No external AI service is connected")
  await run(
    '(()=>{const field=document.querySelector(".ai-form textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,"battery drains quickly and does not charge"); field.dispatchEvent(new Event("input",{bubbles:true}));})()',
  )
  await button("Analyze symptoms")
  await has("Recommended inspection")
  await logout()
  await login("Technician")
  const technicianPages = await sweepNavigation("Technician")
  await button("My Repairs")
  const assigned = await until(
    () =>
      run(
        'document.querySelector("button.more-btn")?.getAttribute("aria-label").slice(12)',
      ),
    "assigned repair",
  )
  await run('document.querySelector("button.more-btn").click()')
  await has("Repair workflow")
  assert((await run("location.hash")).endsWith(assigned))
  await logout()
  await login("Manager")
  const managerPages = await sweepNavigation("Manager")
  await logout()
  await login("Cashier")
  const cashierPages = await sweepNavigation("Cashier")
  await logout()
  await login("Customer")
  const customerPages = await sweepNavigation("Customer")
  await button("My Repairs")
  await has("Track repair")
  await run('document.querySelector(".portal-repair-card button").click()')
  await has("Your repair journey")
  await run('location.hash="#/customer/my-repair-details/unknown-job"')
  await has("No repair matches this reference")
  await run('location.hash="#/admin/repairs"')
  await has("Welcome back")
  for (const width of [1280, 768, 390]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await until(() => run("window.innerWidth===" + width), "viewport width")
    assert(
      await run("document.documentElement.scrollWidth <= window.innerWidth+1"),
      "horizontal overflow at " + width,
    )
  }
  assert(
    await run(
      'getComputedStyle(document.querySelector(".topbar .profile")).display !== "none"',
    ),
  )
  await logout()
  assert.deepEqual(errors, [])
  if (process.env.FIXFLOW_PROTOTYPE_EVIDENCE)
    await writeFile(process.env.FIXFLOW_PROTOTYPE_EVIDENCE, JSON.stringify(prototypeCatalog, null, 2))
  console.log(
    "PASS invalid login, admin repair list/detail/reload/search, POS route reload and SKU checkout with persisted receipt, local diagnostic suggestions, technician assigned detail, customer detail and missing record, role route fallback, three viewport widths, logout, no uncaught errors.",
  )
  console.log(
    `Opened sidebar pages for Admin (${adminPages}), Manager (${managerPages}), Cashier (${cashierPages}), Technician (${technicianPages}) and Customer (${customerPages}), including their dashboards.`,
  )
  console.log(
    `Local sample timings: sign-in screen ${Math.round(startupMs)} ms, POS receipt ${Math.round(checkoutMs)} ms.`,
  )
  }
} finally {
  clearInterval(keepAlive)
  socket?.close()
  chrome.kill()
}
