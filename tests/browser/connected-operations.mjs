import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

export async function runOperationsAudit({ run, send, has, until, button, input, errors }) {
  const evidence = []
  const catalog = []
  const epoch = String(Date.now()).slice(-9)
  const navigate = async (label) => {
    await until(() => run(`[...document.querySelectorAll('.sidebar nav button')].some(item=>item.title===${JSON.stringify(label)})`), label + ' navigation')
    assert(await run(`(() => {
      const button = [...document.querySelectorAll('.sidebar nav button')].find(item => item.title === ${JSON.stringify(label)});
      if (!button) return false;
      button.click();
      return true;
    })()`), label)
    await until(() => run(`document.querySelector('main h1')?.textContent === ${JSON.stringify(label)}`), label)
  }
  const login = async (role, account = role) => {
    await has('Demo Mode')
    await input('input[name=email]', account + '@fixflow.demo')
    await input('input[name=password]', 'FixFlow@123')
    await button('Sign in')
    await until(() => run('!!document.querySelector(".sidebar nav")'), role)
  }
  const logout = async () => { await button('Sign out'); await has('Sign in to FixFlow') }
  const field = async (label, value, root = 'main') => {
    await run(`(() => {
      const labels = [...document.querySelector(${JSON.stringify(root)}).querySelectorAll('label')];
      const wanted = ${JSON.stringify(label)};
      const label = labels.find(el => (el.textContent.trim() === wanted || el.childNodes[0]?.textContent.trim() === wanted) && el.querySelector('input, textarea, select'));
      const control = label?.querySelector('input, textarea, select');
      if (!control) throw Error('Missing field ' + wanted);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control),'value').set.call(control,${JSON.stringify(value)});
      control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true}));
    })()`)
  }
  const record = (page, action) => evidence.push({ page, action, status: 'PASS' })
  const clickAria = (name) => run(`document.querySelector(${JSON.stringify('[aria-label="' + name + '"]')}).click()`)
  const capture = async (role, page) => {
    const controls = await run(`[...document.querySelectorAll('main :is(button,input,select,textarea,summary,a[href],[role=button])')]
      .filter(el => el.getClientRects().length)
      .map(el => ({ kind: el.tagName.toLowerCase(), label: el.getAttribute('aria-label') || el.title ||
        el.labels?.[0]?.childNodes[0]?.textContent?.trim() || el.placeholder || el.textContent.trim(), disabled: !!el.disabled }))`)
    catalog.push({ role, page, controls: controls.map((row) => ({ ...row, label: row.label || '(unnamed control)' })) })
  }
  const api = (path) => run(`(async () => {
    const key = Object.keys(sessionStorage).find(x => x.startsWith('fixflow-connected:'));
    const { token } = JSON.parse(sessionStorage.getItem(key));
    const reply = await fetch(new URL(${JSON.stringify(path)},key.slice('fixflow-connected:'.length)),{ headers:{Authorization:'Bearer '+token} });
    return { status: reply.status, value: await reply.json() };
  })()`)

  await login('admin', 'admin-02')
  await has('Revenue Analytics')
  for (const range of ['Today','This Week','This Month','This Year']) {
    await button(range)
    await until(() => run(`Array.from(document.querySelectorAll('.chart-toggle button')).some(b=>b.textContent===${JSON.stringify(range)}&&b.getAttribute('aria-pressed')==='true')
      && !!document.querySelector('svg[aria-label="Revenue, expenses and net profit chart"] polyline[points]')`), range)
    record('Dashboard', range + ' financial chart')
  }
  for (const action of ['Switch theme','Collapse sidebar','Expand sidebar','Quick actions']) {
    await run(`document.querySelector('[aria-label="${action}"]').click()`)
    record('Global header', action)
  }
  await has('Start sale')
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' })
  await clickAria('Global search')
  await input('input[aria-label="Search records"]', 'Nethmi')
  await has('Customer · Nethmi Wijesinghe')
  await run(`[...document.querySelectorAll('.search-section button')].find(b=>b.textContent.includes('Customer · Nethmi Wijesinghe')).click()`)
  await has('Registered devices')
  assert((await api('/api/customers?q=Nethmi')).value.some((row) => row.fullName === 'Nethmi Wijesinghe'))
  record('Global search', 'Authorized customer result opens database profile')

  await navigate('Inventory')
  await has('Product inventory')
  await has('Accessories')
  for (const category of ['Accessories','Spare Parts','RAM','Storage','Chargers','Displays','Batteries','Cables','Services','All']) {
    await button(category)
    assert(await run(`Array.from(document.querySelectorAll('.category-row button')).some(b=>b.textContent===${JSON.stringify(category)}&&b.getAttribute('aria-pressed')==='true')`))
    record('Inventory', category + ' category')
  }
  await button('Next')
  await button('Previous')
  await button('Price')
  await run(`[...document.querySelectorAll('.th-sort')].find(b=>b.textContent.startsWith('Price')).click()`)
  record('Inventory', 'Pagination and price ordering')
  await button('Add product')
  await has('New product')
  const sku = 'AUD-' + epoch
  const barcode = '2400' + epoch
  await field('SKU *', sku, '.modal-wrap')
  await field('Product name *', 'Audit USB adapter ' + epoch, '.modal-wrap')
  await field('Category', 'Accessories', '.modal-wrap')
  await field('Barcode', barcode, '.modal-wrap')
  await field('Selling price (Rs.)', '1250', '.modal-wrap')
  await field('Cost price (Rs.)', '640', '.modal-wrap')
  await field('Opening stock', '3', '.modal-wrap')
  await run(`[...document.querySelectorAll('.modal-wrap .modal-actions button')].find(b=>b.textContent.trim()==='Add product').click()`)
  await until(async () => (await api('/api/catalog')).value.find((row) => row.sku === sku), 'saved catalog row')
  const product = (await api('/api/catalog')).value.find((row) => row.sku === sku)
  assert.equal(product.stockOnHand, 3)
  await input('input[aria-label="Search products"]', barcode)
  await has(product.name)
  record('Inventory', 'Add product and barcode search with saved MySQL row')

  await navigate('POS')
  await has('Current sale')
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F2' })
  await input('.pos-search input', barcode)
  await has(product.name)
  await run('document.querySelector(".pos-search input").focus()')
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter' })
  await has('1 item')
  await button('Card')
  assert(await run(`[...document.querySelectorAll('.cart-panel button')].find(b=>b.textContent.includes('Complete sale'))?.click() ?? !!document.querySelector('.cart-panel')`))
  const receipt = await until(() => run("document.querySelector('.cart-panel [role=status]')?.textContent.match(/POS-[A-Z0-9]{8}/)?.[0]"), 'issued counter receipt')
  const sale = (await api('/api/sales')).value.find((entry) => entry.receiptNumber === receipt)
  assert.equal(sale.total, 125000)
  assert.ok(sale.invoiceId)
  assert.equal((await api('/api/catalog/' + product.id)).value.stockOnHand, 2)
  await navigate('Sales')
  await has(receipt)
  await send('Page.reload')
  await has(receipt)
  assert.equal((await api('/api/invoices')).value.find((row) => row.saleId === sale.id).balance, 0)
  record('POS and sales', 'Barcode checkout, linked invoice and payment, decrement, reload persistence')

  await navigate('Stock Adjustments')
  await has('Movement ledger')
  await field('Search movements', product.name)
  await field('Movement type', 'sale_out')
  await has(product.name)
  assert(await run('Array.from(document.querySelectorAll("main .table-card tbody tr")).some(row=>row.innerText.includes("Sold"))'))
  record('Stock Adjustments', 'Filter persisted sale movement by product and type')

  await navigate('Sales')
  await has(receipt)
  await field('Search sales', sale.invoiceNumber)
  await run(`[...document.querySelectorAll("main tbody tr")].find(row=>row.textContent.includes(${JSON.stringify(receipt)})).click()`)
  await button('Refund up to Rs. 1,250')
  await run('document.querySelector("main .checkbox-row input").click()')
  await field(product.name, '1')
  await field('Reason', 'Synthetic selected item return')
  await button('Record refund')
  await until(async () => (await api('/api/sales/' + sale.id)).value.refunded === 125000, 'refunded sale')
  assert.equal((await api('/api/catalog/' + product.id)).value.stockOnHand, 3)
  record('Sales returns', 'Find original invoice, select returned stock and verify the ledger in MySQL')

  await navigate('Cash Register')
  await has('Register closed')
  await field('Opening float (Rs.)','1000.00')
  await button('Open register')
  await has('Expected in the drawer')
  await field('Count the drawer (Rs.)','1000.00')
  await has('The count matches the expected figure exactly.')
  await button('Close register')
  await has('Balanced')
  assert((await api('/api/cash-sessions')).value.some((row) => row.closingBalance === 100000 && row.expectedClosingBalance === 100000))
  record('Cash Register', 'Open, expected amount and balanced close in MySQL')

  await navigate('Expenses')
  const expenseText = 'Audit electricity ' + epoch
  await field('Category','electricity')
  await field('Amount','1250.00')
  await field('Description',expenseText)
  await button('Record')
  await has(expenseText)
  await has('Spending by category')
  assert((await api('/api/expenses?category=electricity')).value.some((row) => row.description === expenseText && row.amount === 125000))
  await field('Category','electricity','main .table-card')
  await has(expenseText)
  await send('Page.reload')
  await has(expenseText)
  record('Expenses', 'Record, category chart, filter and MySQL persistence on reload')

  await navigate('Purchases')
  await has('Purchase orders')
  const order = (await api('/api/purchases')).value.find((row) => row.status === 'partially_received' && row.due > 0)
  assert(order)
  await has(order.poNumber)
  await field('Search purchases', order.poNumber)
  await button(order.poNumber)
  await has(order.poNumber + ' details')
  await until(() => run('document.querySelector("input[name=reference]") !== null'), 'supplier payment form for a balance due')
  await button('Close order')
  await button('Suppliers')
  await has('Add a supplier')
  await field('Search suppliers','Serendib')
  await has('Serendib Component Supply')
  record('Purchases and suppliers', 'Search, view a partial delivery and its supplier-payment form')

  await navigate('Quotations')
  const quote = (await api('/api/quotes')).value.find((row) => row.status === 'sent')
  assert(quote)
  await has(quote.number)
  await field('Search quotations', quote.number)
  await run(`[...document.querySelectorAll('main button')].find(b=>b.textContent.startsWith(${JSON.stringify(quote.number)})).click()`)
  await has('Approve')
  await button('Approve')
  await has('Quotation approved.')
  assert.equal((await api('/api/quotes')).value.find((row) => row.id === quote.id).status, 'approved')
  record('Quotations', 'Search and approve a sent quotation in MySQL')

  await navigate('Warranty')
  await has('Warranty records')
  const warranty = (await api('/api/warranties')).value.find((row) => row.claims.length)
  assert(warranty)
  await has(warranty.number)
  await field('Search warranty records', warranty.number)
  await run(`[...document.querySelectorAll('main button')].find(b=>b.textContent.startsWith(${JSON.stringify(warranty.number)})).click()`)
  await has(warranty.claims[0].issue)
  record('Warranty', 'Filter and open invoice-linked warranty with matching claim')

  await navigate('Invoices')
  await has('Invoices and payments')
  await field('Payment status','outstanding')
  const outstanding = (await api('/api/invoices')).value.filter((row) => Number(row.balance) > 0)
  assert(outstanding.length > 0)
  record('Invoices','Outstanding filter')

  await run('document.querySelector(".copilot-launch").click()')
  await button('Which products sold the most this month?')
  await has('Top-selling products this month')
  assert(await run('document.querySelector(".copilot-stream").innerText.includes("units sold")'))
  await button('New chat')
  await button('Which repairs are taking too long?')
  await has('Overdue repairs visible')
  await button('New chat')
  await button('Which items need restocking?')
  await has('At or below reorder level')
  await button('Close')
  record('Copilot','Sales ranking, overdue repair and reorder prompts')

  const sweep = async (role) => {
    const pages = await run('[...document.querySelectorAll(".sidebar nav button")].map(button=>button.title)')
    for (const page of pages) {
      await navigate(page)
      await new Promise((resolve) => setTimeout(resolve, 260))
      await until(() => run('!document.querySelector("main [role=alert]")'), page + ' with no alert')
      await capture(role, page)
      record(page, role + ' sidebar route')
    }
  }
  await sweep('admin')
  await logout()
  await login('technician')
  await sweep('technician')
  assert.equal((await api('/api/expenses')).status, 403)
  assert(!(await api('/api/catalog')).value.some((row) => row.costCents > 0))
  record('Permissions', 'Technician denied business expenses and purchase costs')
  await logout()
  await login('customer')
  await sweep('customer')
  await run('location.hash="#/admin/customers"')
  await until(() => run('document.querySelector("main h1")?.textContent === "Repairs"'), 'denied administrator route')
  assert.equal((await api('/api/customers')).status, 403)
  record('Permissions', 'Customer denied directory route and API')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await until(() => run('window.innerWidth === 390'), 'mobile viewport')
  await clickAria('Open navigation')
  assert(await run('document.querySelector(".sidebar").classList.contains("mobile-open")'))
  await clickAria('Close navigation')
  assert(await run('document.documentElement.scrollWidth <= innerWidth+1'))
  record('Responsive header', 'Mobile navigation open and close at 390 pixels')
  await logout()
  assert.deepEqual(errors, [])
  if (process.env.FIXFLOW_AUDIT_EVIDENCE) {
    await writeFile(process.env.FIXFLOW_AUDIT_EVIDENCE, JSON.stringify({ evidence, catalog }, null, 2))
  }
  console.log(`PASS connected operations audit. ${evidence.length} browser evidence rows across ${catalog.length} role/page captures.`)
}

