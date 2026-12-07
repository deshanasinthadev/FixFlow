import { spawn } from "node:child_process"
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import assert from "node:assert/strict"
const base = new URL(process.argv[2] ?? "http://127.0.0.1:4179/")
assert.equal(
  base.hostname,
  "127.0.0.1",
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
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(check, message) {
  for (let i = 0; i < 100; i++) {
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
    socket.onerror = reject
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
      }, 8000).unref()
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
    assert(
      await run(
        'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()===' +
          JSON.stringify(label) +
          ')?.click() ?? Array.from(document.querySelectorAll("button")).some(b=>b.textContent.trim()===' +
          JSON.stringify(label) +
          ")",
      ),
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
  const sweepNavigation = async () => {
    const links = await run(
      'Array.from(document.querySelectorAll(".sidebar nav button")).map(button => button.title)',
    )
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
    }
    return links.length
  }
  await send("Page.enable")
  await send("Runtime.enable")
  const startupAt = performance.now()
  await send("Page.navigate", { url: base.href })
  await has("Sign in to FixFlow")
  const startupMs = performance.now() - startupAt
  if (process.argv.includes("--copilot")) {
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
  const adminPages = await sweepNavigation()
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
  const managerPages = await sweepNavigation()
  await logout()
  await login("Cashier")
  const cashierPages = await sweepNavigation()
  await logout()
  await login("Customer")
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
  console.log(
    "PASS invalid login, admin repair list/detail/reload/search, POS route reload and SKU checkout with persisted receipt, local diagnostic suggestions, technician assigned detail, customer detail and missing record, role route fallback, three viewport widths, logout, no uncaught errors.",
  )
  console.log(
    `Opened sidebar pages for Admin (${adminPages}), Manager (${managerPages}) and Cashier (${cashierPages}), including their dashboards.`,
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
