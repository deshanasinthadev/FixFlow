import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const rows = 'document.querySelectorAll("main tbody tr").length'
const body = 'document.querySelector("main")?.innerText'
const hasText = (text) => body + '?.includes(' + JSON.stringify(text) + ')'
const connectedEvidence = {
  Dashboard: hasText('Net revenue'),
  Repairs: 'Array.from(document.querySelectorAll("main .detail-grid button")).some(b => / · (received|diagnosing|completed|collected)$/.test(b.textContent))',
  Customers: rows + ' >= 20',
  Team: rows + ' >= 10',
  POS: 'document.querySelectorAll(".product-grid .product-card").length > 50',
  Sales: rows + ' > 20',
  'Cash Register': hasText('Synthetic till count') + ' || (' + rows + ' > 0)',
  Inventory: rows + ' > 5',
  'Stock Adjustments': rows + ' > 0',
  Purchases: rows + ' > 0',
  Quotations: hasText('QT-'),
  Invoices: rows + ' > 0',
  Expenses: rows + ' > 0',
  Reports: hasText('Net profit'),
  Warranty: hasText('WAR-'),
  'Audit Log': rows + ' > 0',
  Profile: 'Boolean(document.querySelector("main input[name=name]")?.value)',
  Notifications: hasText('Your repair') + ' || ' + hasText('Repair status updated'),
  Support: 'Array.from(document.querySelectorAll("main .detail-grid button")).some(b => / · (received|diagnosing|completed|collected)$/.test(b.textContent))',
}

const nextEvidence = {
  Dashboard: '!!document.querySelector("[data-testid=dashboard-range-total]")',
  POS: 'document.querySelectorAll("[data-testid=pos-product]").length >= 100',
  'Returns & Refunds': hasText('RTN-D'),
  Suppliers: hasText('Demo Components'),
  'Active Warranties': rows + ' > 0',
  'Warranty Claims': hasText('CLM-D'),
  'AI Diagnosis': '/Diagnosis history \\([1-9]/.test(' + body + ')',
  'AI Business Assistant': '/Conversation history \\([1-9]/.test(' + body + ')',
  'Stock Forecast': rows + ' > 20',
  'Customer Messages': hasText('Demo only') + ' || document.querySelectorAll("main .card .border-b").length > 10',
  Notifications: 'document.querySelectorAll("main .card").length > 20',
  'Customer Portal': body + "?.toLowerCase().includes('latest repair') && " + hasText('INV-') + ' && ' + hasText('Repair History'),
  'Financial Reports': hasText('Reports Center'),
  'Sales Reports': hasText('Reports Center'),
  'Profit & Loss': hasText('Profit'),
  'Barcode / QR': hasText('DDR3 4GB RAM'),
  Settings: hasText('FixFlow University Demo'),
  Technicians: 'document.querySelectorAll("main .card").length > 10',
  'Staff Performance': rows + ' > 5',
}

export async function verifyDemoVisibility({ run, send, has, until, button, input, errors, next }) {
  const evidence = []
  const directory = process.env.FIXFLOW_DEMO_SCREENSHOTS
  if (directory) await mkdir(directory, { recursive: true })
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  const capture = async (label) => {
    if (!directory) return
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(directory, (next ? 'next-' : 'connected-') + label.replaceAll(/[^a-z0-9]+/gi, '-').toLowerCase() + '.png'),
      Buffer.from(data, 'base64'))
  }
  const connectedNavigation = '.sidebar nav button'
  const nextNavigation = 'aside .nav-item'
  const navigate = async (label) => {
    const selector = JSON.stringify(next ? nextNavigation : connectedNavigation)
    const name = JSON.stringify(label)
    await until(() => run('(() => { const item=[...document.querySelectorAll(' + selector + ')].find(b=> ' +
      (next ? 'b.textContent.trim()' : 'b.title') + '===' + name + '); if (!item) return false; item.click(); return true })()'), label)
    await until(() => run(next
      ? 'document.querySelector("aside .nav-item.active")?.textContent.trim()===' + name
      : 'document.querySelector("main h1")?.textContent===' + name), label + ' page')
  }
  const signIn = async (role) => {
    if (next) {
      await until(() => run('[...document.querySelectorAll("button")].some(b=>b.textContent.includes("Sign In") && !b.disabled)'), 'Next demo login enabled')
      await button('Sign In →')
      await has('Demo workspace')
      return
    }
    await has('Demo Mode')
    await input('input[name=email]', role + '@fixflow.demo')
    await input('input[name=password]', 'FixFlow@123')
    await button('Sign in')
    await has(' · ' + role)
  }
  const verifyPages = async (role, screenshots) => {
    const pages = await run(next
      ? '[...document.querySelectorAll("aside .nav-item")].map(b=>b.textContent.trim()).filter(text=>text!=="Help & Support")'
      : '[...document.querySelectorAll(".sidebar nav button")].map(b=>b.title)')
    assert(pages.length > 0)
    for (const label of pages) {
      await navigate(label)
      if (next && label === 'Barcode / QR') {
        await input('input[aria-label="Barcode or SKU"]', 'DEMO-0001')
        await button('Lookup')
      }
      const value = (next ? nextEvidence : connectedEvidence)[label] ?? rows + ' > 0'
      await until(() => run(value), role + ' ' + label + ' demo content')
      assert(await run('!document.querySelector("main .danger-text[role=alert], main > [role=alert]")'), label)
      evidence.push(role + ' ' + label)
      if (screenshots.includes(label)) await capture(role + ' ' + label)
    }
  }

  await signIn('admin')
  await verifyPages('admin', next
    ? ['Dashboard', 'POS', 'Products', 'Customer Portal', 'Quotations', 'AI Business Assistant']
    : ['Dashboard', 'POS', 'Inventory', 'Team', 'Purchases', 'Warranty'])
  if (next) {
    await navigate('Barcode / QR')
    await button('Generate Barcode')
    await until(() => run(`document.querySelectorAll('[aria-label^="EAN-13 "] [aria-hidden] span').length === 95`), '95-module EAN-13 barcode')
    await run('window.print = () => { window.demoBarcodePrint = true }')
    await button('Print Barcode')
    assert.equal(await run('window.demoBarcodePrint'), true)
    evidence.push('admin EAN-13 barcode and print action')
    await button('Repair QR')
    await has('Public QR tracking is disabled in this local demo.')
    evidence.push('admin QR unavailable state')
    await run('setTimeout(() => location.reload(), 0); true')
    await has('Demo workspace')
    await verifyPages('admin after refresh', [])
  } else {
    await navigate('Quotations')
    await until(() => run(hasText('QT-')), 'Printable quotation')
    await run('[...document.querySelectorAll("main button")].find(b=>b.textContent.trim().startsWith("QT-")).click()')
    await has('Print quotation')
    await run('window.print = () => { window.demoPrintCount = (window.demoPrintCount || 0) + 1 }')
    await button('Print quotation')
    assert.equal(await run('window.demoPrintCount'), 1)
    evidence.push('admin quotation print action')
    await button('Sign out')
    await has('Sign in to FixFlow')
    await signIn('technician')
    await verifyPages('technician', ['Repairs'])
    await button('Sign out')
    await has('Sign in to FixFlow')
    await signIn('customer')
    await verifyPages('customer', ['Repairs', 'Invoices', 'Notifications'])
    await run('setTimeout(() => location.reload(), 0); true')
    await has(' · customer')
    await verifyPages('customer after refresh', [])
    await button('Sign out')
    await has('Sign in to FixFlow')
    await signIn('admin')
    await verifyPages('admin after sign-in', [])
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ pageChecks: evidence.length, evidence }, null, 2))
}
